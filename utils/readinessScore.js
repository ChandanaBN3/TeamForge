/**
 * Team Readiness Score (0–100)
 *
 * Weights:
 * - Team size completeness  30%  — current members vs membersRequired
 * - Skill coverage          30%  — required skills covered by at least one member
 * - Role diversity          20%  — share of members with distinct roles
 * - Project idea filled     10%  — projectIdea present and substantive (e.g. ≥20 chars)
 * - Availability compat     10%  — share of members matching requiredAvailability
 *
 * @param {Object} team - Team doc with members populated (skills, role, availability)
 * @returns {{ total: number, breakdown: Object }}
 */
function calculateReadinessScore(team) {
  const weights = {
    size: 0.30,
    skills: 0.30,
    roles: 0.20,
    idea: 0.10,
    availability: 0.10
  };

  const members = team.members && team.members.length ? team.members : [];
  const membersRequired = Math.max(Number(team.membersRequired) || 0, 1);
  const requiredSkills = Array.isArray(team.requiredSkills) ? team.requiredSkills.filter(Boolean) : [];
  const requiredAvailability = (team.requiredAvailability || "").trim().toLowerCase();

  // 1) Team size completeness (30%): current / required, cap 100%
  const sizeScore = members.length >= membersRequired
    ? 100
    : Math.round((members.length / membersRequired) * 100);

  // 2) Skill coverage (30%): % of required skills present in at least one member
  let skillsScore = 100;
  if (requiredSkills.length > 0) {
    const memberSkills = new Set();
    members.forEach(m => {
      (m.skills || []).forEach(s => memberSkills.add((s || "").trim().toLowerCase()));
    });
    const covered = requiredSkills.filter(s => memberSkills.has((s || "").trim().toLowerCase())).length;
    skillsScore = Math.round((covered / requiredSkills.length) * 100);
  }

  // 3) Role diversity (20%): unique roles / members (100% when every member has a distinct role)
  let rolesScore = 0;
  if (members.length > 0) {
    const roles = members.map(m => (m.role || "").trim().toLowerCase()).filter(Boolean);
    const uniqueRoles = new Set(roles).size;
    rolesScore = Math.round((uniqueRoles / members.length) * 100);
  }

  // 4) Project idea filled (10%): 100 if non-empty and ≥20 chars, else 0
  const ideaStr = (team.projectIdea || "").trim();
  const ideaScore = ideaStr.length >= 20 ? 100 : 0;

  // 5) Availability compatibility (10%): % of members matching required availability
  let availabilityScore = 0;
  if (members.length > 0 && requiredAvailability) {
    const matching = members.filter(m =>
      (m.availability || "").trim().toLowerCase() === requiredAvailability
    ).length;
    availabilityScore = Math.round((matching / members.length) * 100);
  } else if (members.length === 0 || !requiredAvailability) {
    availabilityScore = 100; // no requirement or no members: full marks for this slice
  }

  const breakdown = {
    size: sizeScore,
    skills: skillsScore,
    roles: rolesScore,
    idea: ideaScore,
    availability: availabilityScore
  };

  const total = Math.round(
    sizeScore * weights.size +
    skillsScore * weights.skills +
    rolesScore * weights.roles +
    ideaScore * weights.idea +
    availabilityScore * weights.availability
  );

  return {
    total: Math.min(100, Math.max(0, total)),
    breakdown
  };
}

/**
 * Load team with populated members, calculate readiness score, save to team, return result.
 * @param {import('mongoose').Model} TeamModel - Team model
 * @param {string|Object} teamIdOrDoc - Team _id or team document (will be populated if id)
 * @returns {Promise<{ total: number, breakdown: Object }>}
 */
async function calculateAndSaveReadinessScore(TeamModel, teamIdOrDoc) {
  const id = typeof teamIdOrDoc === "object" && teamIdOrDoc._id ? teamIdOrDoc._id : teamIdOrDoc;
  const team = await TeamModel.findById(id)
    .populate("members", "skills role availability")
    .lean();
  if (!team) return null;
  const { total, breakdown } = calculateReadinessScore(team);
  await TeamModel.updateOne({ _id: id }, { readinessScore: total });
  return { total, breakdown };
}

module.exports = { calculateReadinessScore, calculateAndSaveReadinessScore };
