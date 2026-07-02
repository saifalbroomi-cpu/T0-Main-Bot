const mongoose = require('mongoose');

const arkCategorySchema = new mongoose.Schema({
  guildId: { type: String, required: true, index: true },
  categoryId: { type: String, required: true },
  name: { type: String, required: true },
  emoji: { type: String, default: '📚' },
  description: { type: String, default: '' },
  visible: { type: Boolean, default: true },
  sortOrder: { type: Number, default: 0 },
}, { timestamps: true });

arkCategorySchema.index({ guildId: 1, categoryId: 1 }, { unique: true });

module.exports = mongoose.model('ArkCategory', arkCategorySchema);
