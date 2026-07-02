const mongoose = require('mongoose');

const modCaseSchema = new mongoose.Schema({
  guildId: { type: String, required: true, index: true },
  caseNumber: { type: Number, required: true },
  action: { type: String, required: true },
  targetId: { type: String, required: true, index: true },
  targetTag: { type: String, default: 'Unknown User' },
  moderatorId: { type: String, required: true },
  moderatorTag: { type: String, default: 'Unknown Moderator' },
  reason: { type: String, default: 'No reason provided' },
  durationMs: { type: Number, default: null },
  active: { type: Boolean, default: true },
  metadata: { type: Object, default: {} },
}, { timestamps: true });

modCaseSchema.index({ guildId: 1, caseNumber: 1 }, { unique: true });
modCaseSchema.index({ guildId: 1, targetId: 1, createdAt: -1 });

module.exports = mongoose.model('ModCase', modCaseSchema);
