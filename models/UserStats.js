const mongoose = require('mongoose');

const userStatsSchema = new mongoose.Schema({
  userId: { type: String, required: true },
  guildId: { type: String, required: true },
  messages: { type: Number, default: 0 },
  voiceMinutes: { type: Number, default: 0 },
  gamblingPlays: { type: Number, default: 0 },
  investingTrades: { type: Number, default: 0 },
  ticketsOpened: { type: Number, default: 0 },
  ticketsHelped: { type: Number, default: 0 },
  highestBalance: { type: Number, default: 0 },
  highestLevel: { type: Number, default: 0 },
}, { timestamps: true });

userStatsSchema.index({ userId: 1, guildId: 1 }, { unique: true });

module.exports = mongoose.model('UserStats', userStatsSchema);
