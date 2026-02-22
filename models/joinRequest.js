const mongoose = require("mongoose");

const joinRequestSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: "Users", required: true },
  team: { type: mongoose.Schema.Types.ObjectId, ref: "Team", required: true },
  status: { type: String, enum: ["pending", "approved", "rejected"], default: "pending" }
}, { timestamps: true });

module.exports = mongoose.model("JoinRequest", joinRequestSchema);
