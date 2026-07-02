const mongoose = require('mongoose');

const countingConfigSchema = new mongoose.Schema({
  guildId: { type: String, required: true, unique: true },
  enabled: { type: Boolean, default: false },
  channelId: { type: String, default: null },
  currentNumber: { type: Number, default: 0 },
  highScore: { type: Number, default: 0 },
  lastUserId: { type: String, default: null },
  lastMessageId: { type: String, default: null },
  deleteWrong: { type: Boolean, default: true },
  resetOnWrong: { type: Boolean, default: false },
  allowSameUserTwice: { type: Boolean, default: false },
  successEmoji: { type: String, default: '✅' },
}, { timestamps: true });

module.exports = mongoose.model('CountingConfig', countingConfigSchema);
