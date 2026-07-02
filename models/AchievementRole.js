const mongoose = require('mongoose');

const achievementRoleSchema = new mongoose.Schema({
  guildId: { type: String, required: true },
  type: {
    type: String,
    required: true,
    enum: ['level', 'economy', 'chat', 'gambling', 'investing', 'voice', 'tickets_opened', 'tickets_helped'],
  },
  requirement: { type: Number, required: true, min: 1 },
  roleId: { type: String, required: true },
  name: { type: String, required: true },
}, { timestamps: true });

achievementRoleSchema.index({ guildId: 1, type: 1, requirement: 1, roleId: 1 }, { unique: true });

module.exports = mongoose.model('AchievementRole', achievementRoleSchema);
