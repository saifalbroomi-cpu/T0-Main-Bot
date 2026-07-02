const mongoose = require('mongoose');

const giveawaySchema = new mongoose.Schema({
  guildId: { type: String, required: true },
  channelId: { type: String, required: true },
  messageId: { type: String, default: null },
  prize: { type: String, required: true },
  winners: { type: Number, default: 1 },
  hostedBy: { type: String, required: true },
  endsAt: { type: Date, required: true },
  ended: { type: Boolean, default: false },
  participants: [{ type: String }],
  winnerIds: [{ type: String }],
}, { timestamps: true });

module.exports = mongoose.model('Giveaway', giveawaySchema);
