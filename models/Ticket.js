const mongoose = require('mongoose');

const ticketSchema = new mongoose.Schema({
  guildId: { type: String, required: true },
  channelId: { type: String, required: true },
  userId: { type: String, required: true },
  ticketNumber: { type: Number, required: true },
  category: { type: String, default: 'support' },
  status: { type: String, default: 'open', enum: ['open', 'closed'] },
  claimedBy: { type: String, default: null },
  transcript: [
    {
      author: String,
      content: String,
      timestamp: Date,
    }
  ],
}, { timestamps: true });

module.exports = mongoose.model('Ticket', ticketSchema);
