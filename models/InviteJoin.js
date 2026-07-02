const mongoose = require('mongoose');

const inviteJoinSchema = new mongoose.Schema({
  guildId: { type: String, required: true },
  userId: { type: String, required: true },
  inviterId: { type: String, default: null },
  inviteCode: { type: String, default: null },
  joinedAt: { type: Date, default: Date.now },
  leftAt: { type: Date, default: null },
  fake: { type: Boolean, default: false },
}, { timestamps: true });

inviteJoinSchema.index({ guildId: 1, userId: 1, leftAt: 1 });
inviteJoinSchema.index({ guildId: 1, inviterId: 1 });

module.exports = mongoose.model('InviteJoin', inviteJoinSchema);
