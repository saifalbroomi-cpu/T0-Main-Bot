const mongoose = require('mongoose');

const stockSchema = new mongoose.Schema({
  guildId: { type: String, required: true },
  symbol: { type: String, required: true },
  name: { type: String, required: true },
  emoji: { type: String, required: true },
  sector: { type: String, default: 'General' },
  price: { type: Number, required: true },
  previousPrice: { type: Number, required: true },
  startPrice: { type: Number, default: null },
  lastChange: { type: Number, default: 0 },
  lastPctChange: { type: Number, default: 0 },
  lastUpdatedAt: { type: Date, default: null },
  lastEvent: { type: String, default: null },
  historyMessageId: { type: String, default: null },
  trend: { type: String, default: 'neutral', enum: ['bull', 'bear', 'neutral'] },
  history: [
    {
      price: Number,
      previousPrice: Number,
      change: Number,
      pctChange: Number,
      event: String,
      timestamp: { type: Date, default: Date.now },
    }
  ],
  volatility: { type: Number, default: 0.05 },
  volatilityRating: { type: String, default: 'Medium', enum: ['Low', 'Medium', 'High', 'Extreme'] },
  isCustom: { type: Boolean, default: false },
  active: { type: Boolean, default: true },
}, { timestamps: true });

stockSchema.index({ guildId: 1, symbol: 1 }, { unique: true });

module.exports = mongoose.model('Stock', stockSchema);
