const Users = require("../models/user");
const Teams = require("../models/teams");
const Invite = require("../models/invite");
const JoinRequest = require("../models/joinRequest");
const { calculateReadinessScore, calculateAndSaveReadinessScore } = require("../utils/readinessScore");

function parseArrayParam(val) {
  if (!val) return [];
  return (Array.isArray(val) ? val : [val].flatMap(v => String(v).split(",")))
    .map(s => s.trim())
    .filter(Boolean);
}

function parseStringParam(val) {
  return val ? String(val).trim() : "";
}

function escapeRegex(s) {
  return String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

async function getCommunityMembers(filters = {}) {
  const memberIds = await Teams.distinct("members");
  const query = { _id: { $nin: memberIds } };

  // Search: matches name, email, skills, role — case-insensitive, partial
  const searchText = parseStringParam(filters.search || filters.name);
  if (searchText) {
    const re = new RegExp(escapeRegex(searchText), "i");
    query.$and = query.$and || [];
    query.$and.push({
      $or: [
        { name: re },
        { email: re },
        { skills: re },
        { role: re }
      ]
    });
  }

  // Filters (AND logic)
  if (filters.skills && filters.skills.length) {
    query.skills = { $in: filters.skills };
  }
  if (filters.role) {
    query.role = new RegExp(escapeRegex(filters.role), "i");
  }
  if (filters.availability) {
    query.availability = new RegExp("^" + escapeRegex(filters.availability) + "$", "i");
  }
  if (filters.experience) {
    query.experience = new RegExp(escapeRegex(filters.experience), "i");
  }

  return Users.find(query).select("name skills experience availability role interestedDomains").lean();
}

async function getCommunityTeams(filters = {}) {
  const query = {};
  if (filters.skills && filters.skills.length) {
    query.requiredSkills = { $in: filters.skills };
  }
  if (filters.availability) {
    query.requiredAvailability = new RegExp("^" + escapeRegex(filters.availability) + "$", "i");
  }
  const teams = await Teams.find(query)
    .populate("members", "skills role availability")
    .sort({ readinessScore: -1, createdAt: -1 })
    .lean();
  for (const team of teams) {
    if (team.readinessScore == null) {
      const { total } = calculateReadinessScore(team);
      team.readinessScore = total;
      calculateAndSaveReadinessScore(Teams, team._id).catch(() => {});
    }
  }
  const min = (filters.readinessMin != null && filters.readinessMin !== "") ? Math.max(0, Math.min(100, parseInt(filters.readinessMin, 10) || 0)) : null;
  const max = (filters.readinessMax != null && filters.readinessMax !== "") ? Math.min(100, Math.max(0, parseInt(filters.readinessMax, 10) || 100)) : null;
  if (min != null || max != null) {
    return teams.filter(t => {
      const s = t.readinessScore != null ? Number(t.readinessScore) : 0;
      if (min != null && s < min) return false;
      if (max != null && s > max) return false;
      return true;
    });
  }
  return teams;
}

async function getCommunityPage(req, res) {
  const q = req.query;
  const memberFilters = {
    search: parseStringParam(q.member_search || q.member_name || q.name || q.q),
    name: parseStringParam(q.member_search || q.member_name || q.name || q.q),
    skills: parseArrayParam(q.member_skills || q.skills),
    role: parseStringParam(q.member_role || q.role),
    availability: parseStringParam(q.member_availability || q.availability),
    experience: parseStringParam(q.member_experience || q.experience)
  };
  const teamFilters = {
    skills: parseArrayParam(q.team_skills),
    availability: parseStringParam(q.team_availability),
    readinessMin: q.readiness_min,
    readinessMax: q.readiness_max
  };

  const [members, ownedTeamsRaw, allTeams] = await Promise.all([
    getCommunityMembers(memberFilters),
    req.user ? Teams.find({ createdBy: req.user._id }).select("_id teamName").lean() : [],
    getCommunityTeams(teamFilters)
  ]);

  let ownedTeams = ownedTeamsRaw || [];
  let pendingJoinTeamIds = [];
  if (req.user) {
    const pending = await JoinRequest.find({ user: req.user._id, status: "pending" }).select("team");
    pendingJoinTeamIds = pending.map(r => r.team.toString());
  }

  const [allSkills, allRoles, userAvail, teamAvail, allExperiences] = await Promise.all([
    Users.distinct("skills"),
    Users.distinct("role"),
    Users.distinct("availability"),
    Teams.distinct("requiredAvailability"),
    Users.distinct("experience")
  ]);
  const allAvailabilities = [...new Set([...(userAvail || []), ...(teamAvail || [])])].filter(Boolean).sort();

  res.render("users/community.ejs", {
    members: members || [],
    allTeams: allTeams || [],
    ownedTeams,
    pendingJoinTeamIds,
    currentUser: req.user,
    allSkills: (allSkills || []).filter(Boolean).sort(),
    allRoles: (allRoles || []).filter(Boolean).sort(),
    allAvailabilities: (allAvailabilities || []).filter(Boolean).sort(),
    allExperiences: (allExperiences || []).filter(Boolean).sort(),
    memberFilters,
    teamFilters
  });
}

async function getCommunityApi(req, res) {
  const q = req.query;
  const memberFilters = {
    search: parseStringParam(q.member_search || q.member_name || q.name || q.q),
    name: parseStringParam(q.member_search || q.member_name || q.name || q.q),
    skills: parseArrayParam(q.member_skills || q.skills),
    role: parseStringParam(q.member_role || q.role),
    availability: parseStringParam(q.member_availability || q.availability),
    experience: parseStringParam(q.member_experience || q.experience)
  };
  const members = await getCommunityMembers(memberFilters);
  res.json(members);
}

async function createInvite(req, res) {
  if (!req.isAuthenticated()) return res.status(401).json({ success: false, error: "login_required" });
  const { teamId } = req.params;
  const userId = req.body.userId || req.body.user;
  if (!userId) return res.status(400).json({ success: false, error: "user_id_required" });
  const team = await Teams.findById(teamId);
  if (!team) return res.status(404).json({ success: false, error: "team_not_found" });
  if (team.createdBy.toString() !== req.user._id.toString()) return res.status(403).json({ success: false, error: "not_owner" });
  const alreadyMember = team.members.some(m => m.toString() === userId);
  if (alreadyMember) return res.status(400).json({ success: false, error: "already_member" });
  const existing = await Invite.findOne({ team: teamId, user: userId, status: "pending" });
  if (existing) return res.status(400).json({ success: false, error: "invite_exists" });
  await Invite.create({ team: teamId, user: userId, status: "pending" });
  res.status(201).json({ success: true });
}

async function getMyInvitesPage(req, res) {
  if (!req.isAuthenticated()) return res.redirect("/login");
  const invites = await Invite.find({ user: req.user._id, status: "pending" })
    .populate("team", "teamName projectDomain projectIdea")
    .sort({ createdAt: -1 })
    .lean();
  res.render("users/invites.ejs", { invites });
}

async function getMyInvitesApi(req, res) {
  if (!req.isAuthenticated()) return res.status(401).json({ error: "login_required" });
  const invites = await Invite.find({ user: req.user._id, status: "pending" })
    .populate("team", "teamName projectDomain projectIdea")
    .sort({ createdAt: -1 })
    .lean();
  res.json(invites);
}

async function acceptInvite(req, res) {
  if (!req.isAuthenticated()) return res.status(401).json({ success: false, error: "login_required" });
  const { inviteId } = req.params;
  const invite = await Invite.findById(inviteId).populate("team");
  if (!invite || invite.status !== "pending") return res.status(404).json({ success: false, error: "invite_not_found" });
  if (invite.user.toString() !== req.user._id.toString()) return res.status(403).json({ success: false, error: "not_your_invite" });
  const inAnotherTeam = await Teams.findOne({ _id: { $ne: invite.team._id }, members: req.user._id });
  if (inAnotherTeam) return res.status(400).json({ success: false, error: "already_in_team" });
  const team = await Teams.findById(invite.team._id);
  if (!team) return res.status(404).json({ success: false, error: "team_not_found" });
  if (team.members.some(m => m.toString() === req.user._id.toString())) {
    invite.status = "accepted";
    await invite.save();
    return res.json({ success: true, alreadyMember: true });
  }
  team.members.push(req.user._id);
  await team.save();
  invite.status = "accepted";
  await invite.save();
  res.json({ success: true });
}

async function rejectInvite(req, res) {
  if (!req.isAuthenticated()) return res.status(401).json({ success: false, error: "login_required" });
  const { inviteId } = req.params;
  const invite = await Invite.findById(inviteId);
  if (!invite || invite.status !== "pending") return res.status(404).json({ success: false, error: "invite_not_found" });
  if (invite.user.toString() !== req.user._id.toString()) return res.status(403).json({ success: false, error: "not_your_invite" });
  invite.status = "rejected";
  await invite.save();
  res.json({ success: true });
}

async function getNotificationsApi(req, res) {
  if (!req.isAuthenticated()) return res.status(401).json({ error: "login_required" });
  const inviteCount = await Invite.countDocuments({ user: req.user._id, status: "pending" });
  const ownedTeamIds = await Teams.find({ createdBy: req.user._id }).distinct("_id");
  const joinRequestCount = await JoinRequest.countDocuments({ team: { $in: ownedTeamIds }, status: "pending" });
  res.json({ inviteCount, joinRequestCount });
}

module.exports = { getCommunityPage, getCommunityApi, createInvite, getMyInvitesPage, getMyInvitesApi, acceptInvite, rejectInvite, getNotificationsApi };
