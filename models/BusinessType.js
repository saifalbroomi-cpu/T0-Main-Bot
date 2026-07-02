const mongoose = require('mongoose');

const businessTypeSchema = new mongoose.Schema({
  guildId: { type: String, required: true },
  businessId: { type: String, required: true },
  name: { type: String, required: true },
  emoji: { type: String, default: '🏦' },
  price: { type: Number, required: true, min: 1 },
  incomePerHour: { type: Number, required: true, min: 1 },
  storageHours: { type: Number, required: true, min: 1 },
  description: { type: String, default: 'A custom server business.' },
  createdBy: { type: String, required: true },
}, { timestamps: true });

businessTypeSchema.index({ guildId: 1, businessId: 1 }, { unique: true });

module.exports = mongoose.model('BusinessType', businessTypeSchema);
