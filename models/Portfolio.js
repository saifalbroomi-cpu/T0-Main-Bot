const mongoose = require('mongoose');

const portfolioSchema = new mongoose.Schema({
  userId: { type: String, required: true },
  guildId: { type: String, required: true },
  holdings: [
    {
      symbol: { type: String, required: true },
      shares: { type: Number, required: true },
      avgBuyPrice: { type: Number, required: true },
    }
  ],
}, { timestamps: true });

portfolioSchema.index({ userId: 1, guildId: 1 }, { unique: true });

module.exports = mongoose.model('Portfolio', portfolioSchema);
