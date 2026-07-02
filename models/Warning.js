const mongoose = require('mongoose');

const warningSchema = new mongoose.Schema({
  userId: { type: String, required: true },
  guildId: { type: String, required: true },
  moderatorId: { type: String, required: true },
  reason: { type: String, default: 'No reason provided' },
  automod: { type: Boolean, default: false },
}, { timestamps: true });

warningSchema.index({ userId: 1, guildId: 1 });

module.exports = mongoose.model('Warning', warningSchema);
