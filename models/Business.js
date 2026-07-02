const mongoose = require('mongoose');

const ownedBusinessSchema = new mongoose.Schema({
  businessId: { type: String, required: true },
  name: { type: String, required: true },
  emoji: { type: String, required: true },
  level: { type: Number, default: 1 },
  purchasedAt: { type: Date, default: Date.now },
  lastCollected: { type: Date, default: Date.now },
}, { _id: false });

const businessSchema = new mongoose.Schema({
  userId: { type: String, required: true },
  guildId: { type: String, required: true },
  businesses: [ownedBusinessSchema],
}, { timestamps: true });

businessSchema.index({ userId: 1, guildId: 1 }, { unique: true });

module.exports = mongoose.model('Business', businessSchema);
