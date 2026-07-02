const mongoose = require('mongoose');

const stockTradeSchema = new mongoose.Schema({
  guildId: { type: String, required: true, index: true },
  userId: { type: String, required: true, index: true },
  username: { type: String, default: 'Unknown' },
  type: { type: String, required: true, enum: ['buy', 'sell'] },
  symbol: { type: String, required: true, index: true },
  companyName: { type: String, required: true },
  shares: { type: Number, required: true },
  price: { type: Number, required: true },
  total: { type: Number, required: true },
  profit: { type: Number, default: null },
}, { timestamps: true });

stockTradeSchema.index({ guildId: 1, createdAt: -1 });

module.exports = mongoose.model('StockTrade', stockTradeSchema);
