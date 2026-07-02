const mongoose = require('mongoose');

const userAchievementRoleSchema = new mongoose.Schema({
  userId: { type: String, required: true },
  guildId: { type: String, required: true },
  achievementRoleId: { type: mongoose.Schema.Types.ObjectId, ref: 'AchievementRole', required: true },
  roleId: { type: String, required: true },
  awardedAt: { type: Date, default: Date.now },
}, { timestamps: true });

userAchievementRoleSchema.index({ userId: 1, guildId: 1, achievementRoleId: 1 }, { unique: true });

module.exports = mongoose.model('UserAchievementRole', userAchievementRoleSchema);
