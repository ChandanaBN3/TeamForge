const JoinRequest = require("../models/joinRequest");
const Teams = require("../models/teams");

function wantsJson(req) {
  return req.xhr || (req.headers.accept && req.headers.accept.includes("application/json"));
}

const SESSION_MSG = "Session expired. Please log in again.";

async function createRequest(req, res) {
  if (!req.isAuthenticated()) {
    if (wantsJson(req)) return res.status(401).json({ success: false, error: "login_required", message: SESSION_MSG });
    return res.redirect("/login?reason=session_expired");
  }
  const { teamId } = req.params;
  const team = await Teams.findById(teamId);
  if (!team) {
    if (wantsJson(req)) return res.status(404).json({ success: false, error: "team_not_found", message: "Team not found or no longer exists." });
    return res.status(404).redirect("/teamforge?error=team_not_found");
  }
  const required = Math.max(0, Number(team.membersRequired) || 0);
  if (required > 0 && team.members.length >= required) {
    if (wantsJson(req)) return res.status(400).json({ success: false, error: "team_full", message: "This team is full." });
    return res.redirect("/teamforge?error=team_full");
  }
  const userId = req.user._id;
  const alreadyMember = team.members.some(m => m.toString() === userId.toString());
  if (alreadyMember) {
    if (wantsJson(req)) return res.status(400).json({ success: false, error: "already_member" });
    return res.redirect("/teamforge");
  }
  const inAnotherTeam = await Teams.findOne({ members: userId });
  if (inAnotherTeam) {
    if (wantsJson(req)) return res.status(400).json({ success: false, error: "already_in_team" });
    return res.redirect("/teamforge");
  }
  const existing = await JoinRequest.findOne({ user: userId, team: teamId, status: "pending" });
  if (existing) {
    if (wantsJson(req)) return res.json({ success: true, alreadyRequested: true });
    return res.redirect("/teamforge");
  }
  await JoinRequest.create({ user: userId, team: teamId, status: "pending" });
  if (wantsJson(req)) return res.json({ success: true });
  res.redirect("/teamforge");
}

async function listRequests(req, res) {
  if (!req.isAuthenticated()) {
    if (wantsJson(req)) return res.status(401).json({ error: "login_required", message: SESSION_MSG });
    return res.redirect("/login?reason=session_expired");
  }
  const { teamId } = req.params;
  const team = await Teams.findById(teamId);
  if (!team) {
    if (wantsJson(req)) return res.status(404).json({ error: "team_not_found", message: "Team not found or no longer exists." });
    return res.status(404).redirect("/teamforge");
  }
  if (team.createdBy.toString() !== req.user._id.toString()) {
    if (wantsJson(req)) return res.status(403).json({ error: "not_owner" });
    return res.status(403).redirect("/teamforge");
  }
  const requests = await JoinRequest.find({ team: teamId, status: "pending" }).populate("user", "name email skills");
  res.json(requests);
}

async function approveRequest(req, res) {
  if (!req.isAuthenticated()) {
    if (wantsJson(req)) return res.status(401).json({ success: false, error: "login_required", message: SESSION_MSG });
    return res.redirect("/login?reason=session_expired");
  }
  const { teamId, requestId } = req.params;
  const team = await Teams.findById(teamId);
  if (!team) {
    if (wantsJson(req)) return res.status(404).json({ success: false, error: "team_not_found", message: "Team not found or no longer exists." });
    return res.status(404).redirect("/teamforge?error=team_not_found");
  }
  if (team.createdBy.toString() !== req.user._id.toString()) {
    if (wantsJson(req)) return res.status(403).json({ success: false, error: "not_owner" });
    return res.status(403).redirect("/teamforge");
  }
  const required = Math.max(0, Number(team.membersRequired) || 0);
  if (required > 0 && team.members.length >= required) {
    if (wantsJson(req)) return res.status(400).json({ success: false, error: "team_full", message: "This team is full." });
    return res.redirect("/teams/" + teamId + "/requests?error=team_full");
  }
  const joinReq = await JoinRequest.findOne({ _id: requestId, team: teamId, status: "pending" });
  if (!joinReq) {
    if (wantsJson(req)) return res.json({ success: true, alreadyProcessed: true });
    return res.redirect("/teams/" + teamId + "/requests?done=already");
  }
  const userId = joinReq.user;
  const inAnotherTeam = await Teams.findOne({ _id: { $ne: teamId }, members: userId });
  if (inAnotherTeam) {
    if (wantsJson(req)) return res.status(400).json({ success: false, error: "user_in_other_team" });
    return res.redirect("/teams/" + teamId + "/requests?error=user_in_other_team");
  }
  team.members.push(userId);
  await team.save();
  joinReq.status = "approved";
  await joinReq.save();
  await JoinRequest.updateMany({ user: userId, status: "pending" }, { status: "rejected" });
  const back = req.query.back || req.get("Referrer");
  res.redirect(back && back.includes("/teams/") && back.includes("/requests") ? back : "/teams/" + teamId + "/requests");
}

async function rejectRequest(req, res) {
  if (!req.isAuthenticated()) {
    if (wantsJson(req)) return res.status(401).json({ success: false, error: "login_required" });
    return res.redirect("/login");
  }
  const { teamId, requestId } = req.params;
  const team = await Teams.findById(teamId);
  if (!team) {
    if (wantsJson(req)) return res.status(404).json({ success: false, error: "team_not_found" });
    return res.status(404).redirect("/teamforge");
  }
  if (team.createdBy.toString() !== req.user._id.toString()) {
    if (wantsJson(req)) return res.status(403).json({ success: false, error: "not_owner" });
    return res.status(403).redirect("/teamforge");
  }
  const joinReq = await JoinRequest.findOne({ _id: requestId, team: teamId, status: "pending" });
  if (!joinReq) return res.status(404).redirect("/teamforge");
  joinReq.status = "rejected";
  await joinReq.save();
  const back = req.query.back || req.get("Referrer");
  res.redirect(back && back.includes("/teams/") && back.includes("/requests") ? back : "/teams/" + teamId + "/requests");
}

async function getJoinRequestsPage(req, res) {
  if (!req.isAuthenticated()) return res.redirect("/login");
  const isOwner = await Teams.findOne({ createdBy: req.user._id }).select("_id").lean();
  if (!isOwner) return res.status(403).redirect("/teamforge");
  const teams = await Teams.find({ createdBy: req.user._id }).select("_id teamName").lean();
  const counts = await JoinRequest.aggregate([
    { $match: { status: "pending", team: { $in: teams.map(t => t._id) } } },
    { $group: { _id: "$team", count: { $sum: 1 } } }
  ]);
  const countByTeam = Object.fromEntries(counts.map(c => [c._id.toString(), c.count]));
  const teamsWithCount = teams.map(t => ({ ...t, pendingCount: countByTeam[t._id.toString()] || 0 })).filter(t => t.pendingCount > 0);
  res.render("users/joinRequests.ejs", { teamsWithCount });
}

async function getTeamRequestsPage(req, res) {
  if (!req.isAuthenticated()) return res.redirect("/login");
  const { teamId } = req.params;
  const team = await Teams.findById(teamId);
  if (!team) return res.status(404).redirect("/join-requests");
  if (team.createdBy.toString() !== req.user._id.toString()) return res.status(403).redirect("/teamforge");
  const requests = await JoinRequest.find({ team: teamId, status: "pending" }).populate("user", "name email skills").lean();
  res.render("users/teamRequests.ejs", { team, requests });
}

module.exports = { createRequest, listRequests, approveRequest, rejectRequest, getJoinRequestsPage, getTeamRequestsPage };
