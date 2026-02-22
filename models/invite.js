const mongoose = require("mongoose");

const inviteSchema = new mongoose.Schema({
  team: { type: mongoose.Schema.Types.ObjectId, ref: "Team", required: true },
  user: { type: mongoose.Schema.Types.ObjectId, ref: "Users", required: true },
  status: { type: String, enum: ["pending", "accepted", "rejected"], default: "pending" }
}, { timestamps: true });

module.exports = mongoose.model("Invite", inviteSchema);
