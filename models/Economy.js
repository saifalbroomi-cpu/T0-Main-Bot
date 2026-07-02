const mongoose = require('mongoose');

const economySchema = new mongoose.Schema({
  userId: { type: String, required: true },
  guildId: { type: String, required: true },
  balance: { type: Number, default: 0 },
  bank: { type: Number, default: 0 },
  lastDaily: { type: Date, default: null },
  lastWork: { type: Date, default: null },
  lastRob: { type: Date, default: null },
  job: { type: String, default: null },
  investments: [
    {
      name: { type: String },
      amount: { type: Number },
      returnRate: { type: Number },
      investedAt: { type: Date, default: Date.now },
      maturesAt: { type: Date },
    }
  ],
  inventory: [
    {
      itemId: String,
      name: String,
      emoji: String,
      quantity: { type: Number, default: 1 },
    }
  ],
}, { timestamps: true });

economySchema.index({ userId: 1, guildId: 1 }, { unique: true });

module.exports = mongoose.model('Economy', economySchema);
