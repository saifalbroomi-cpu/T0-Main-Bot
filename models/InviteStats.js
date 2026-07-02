const mongoose = require('mongoose');

const inviteStatsSchema = new mongoose.Schema({
  guildId: { type: String, required: true },
  userId: { type: String, required: true },
  total: { type: Number, default: 0 },
  real: { type: Number, default: 0 },
  fake: { type: Number, default: 0 },
  left: { type: Number, default: 0 },
  bonus: { type: Number, default: 0 },
  invitedUsers: [{
    userId: String,
    inviteCode: String,
    joinedAt: { type: Date, default: Date.now },
    leftAt: { type: Date, default: null },
    fake: { type: Boolean, default: false },
  }],
}, { timestamps: true });

inviteStatsSchema.index({ guildId: 1, userId: 1 }, { unique: true });
inviteStatsSchema.index({ guildId: 1, real: -1 });

module.exports = mongoose.model('InviteStats', inviteStatsSchema);
