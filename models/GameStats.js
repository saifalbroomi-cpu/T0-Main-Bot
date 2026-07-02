const mongoose = require('mongoose');

const gameStatsSchema = new mongoose.Schema({
  userId: { type: String, required: true },
  guildId: { type: String, required: true },
  played: { type: Number, default: 0 },
  wins: { type: Number, default: 0 },
  losses: { type: Number, default: 0 },
  draws: { type: Number, default: 0 },
  triviaCorrect: { type: Number, default: 0 },
  streak: { type: Number, default: 0 },
  bestStreak: { type: Number, default: 0 },
  coinsEarned: { type: Number, default: 0 },
}, { timestamps: true });

gameStatsSchema.index({ userId: 1, guildId: 1 }, { unique: true });

module.exports = mongoose.model('GameStats', gameStatsSchema);
