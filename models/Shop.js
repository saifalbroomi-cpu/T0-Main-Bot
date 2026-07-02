const mongoose = require('mongoose');

const shopSchema = new mongoose.Schema({
  guildId: { type: String, required: true },
  itemId: { type: String, required: true },
  name: { type: String, required: true },
  description: { type: String, default: 'No description' },
  price: { type: Number, required: true },
  emoji: { type: String, default: '🎁' },
  roleId: { type: String, default: null },
  stock: { type: Number, default: -1 },
  unlimited: { type: Boolean, default: true },
}, { timestamps: true });

shopSchema.index({ guildId: 1, itemId: 1 }, { unique: true });

module.exports = mongoose.model('Shop', shopSchema);
