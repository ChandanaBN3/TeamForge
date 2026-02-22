const mongoose = require("mongoose");
const { calculateAndSaveReadinessScore } = require("../utils/readinessScore");

const teamSchema = new mongoose.Schema({
  teamName: String,
  projectIdea: String,
  projectDomain: String,
  requiredSkills: [String],
  requiredAvailability: String,
  membersRequired: Number,
  members: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: "Users"
  }],
  createdBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Users"
  },
  readinessScore: { type: Number, min: 0, max: 100, default: null }
});

// Recalc readiness when team doc is saved (create, member join/leave, any field change).
teamSchema.post("save", function () {
  const Team = this.constructor;
  calculateAndSaveReadinessScore(Team, this._id).catch(() => {});
});

// Recalc when team is updated via findOneAndUpdate/findByIdAndUpdate (e.g. edit project idea/skills).
teamSchema.post("findOneAndUpdate", function (result) {
  if (result && result._id) {
    const Team = this.model;
    calculateAndSaveReadinessScore(Team, result._id).catch(() => {});
  }
});

module.exports = mongoose.model("Team", teamSchema);