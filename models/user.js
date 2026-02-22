const mongoose = require("mongoose");
const passportLocalMongoose = require("passport-local-mongoose");

const userSchema = new mongoose.Schema({
  name: {
    type: String,
    required: true
  },
  email: {
    type: String,
    required: true,
    unique: true
  },
  skills: [String],
  interestedDomains: [String],
  availability: String,
  experience: String,
  role: String
});

userSchema.plugin(passportLocalMongoose, {
  usernameField: "email"
});

// When skills/role/availability change, recalc readiness for every team this user is in.
userSchema.post("save", function () {
  if (!this.isModified("skills") && !this.isModified("role") && !this.isModified("availability")) return;
  const Teams = mongoose.model("Team");
  const { calculateAndSaveReadinessScore } = require("../utils/readinessScore");
  Teams.find({ members: this._id }, { _id: 1 })
    .lean()
    .then((teams) => {
      teams.forEach((t) => calculateAndSaveReadinessScore(Teams, t._id).catch(() => {}));
    })
    .catch(() => {});
});

module.exports = mongoose.model("Users", userSchema);