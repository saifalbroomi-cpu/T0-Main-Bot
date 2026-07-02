const mongoose = require('mongoose');

const quarantineCaseSchema = new mongoose.Schema({
  guildId: { type: String, required: true, index: true },
  userId: { type: String, required: true, index: true },
  userTag: { type: String, default: 'Unknown User' },
  moderatorId: { type: String, required: true },
  moderatorTag: { type: String, default: 'Unknown Moderator' },
  reason: { type: String, default: 'No reason provided' },
  roleId: { type: String, required: true },
  removedRoleIds: { type: [String], default: [] },
  active: { type: Boolean, default: true },
  releasedBy: { type: String, default: null },
  releasedAt: { type: Date, default: null },
  releaseReason: { type: String, default: null },
}, { timestamps: true });

quarantineCaseSchema.index({ guildId: 1, userId: 1, active: 1 });

module.exports = mongoose.model('QuarantineCase', quarantineCaseSchema);
