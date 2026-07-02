const mongoose = require('mongoose');

const suggestionSchema = new mongoose.Schema({
  guildId: { type: String, required: true, index: true },
  channelId: { type: String, required: true },
  messageId: { type: String, default: null },
  number: { type: Number, required: true },
  userId: { type: String, required: true },
  idea: { type: String, required: true },
  anonymous: { type: Boolean, default: false },
  status: { type: String, default: 'pending', enum: ['pending', 'approved', 'denied'] },
  reviewedBy: { type: String, default: null },
  reviewedAt: { type: Date, default: null },
}, { timestamps: true });

suggestionSchema.index({ guildId: 1, number: 1 }, { unique: true });

module.exports = mongoose.model('Suggestion', suggestionSchema);
