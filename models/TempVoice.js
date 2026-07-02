const mongoose = require('mongoose');

const tempVoiceSchema = new mongoose.Schema({
  guildId: { type: String, required: true },
  channelId: { type: String, required: true },
  ownerId: { type: String, required: true },
  locked: { type: Boolean, default: false },
  limit: { type: Number, default: 0 },
}, { timestamps: true });

tempVoiceSchema.index({ guildId: 1, channelId: 1 }, { unique: true });

module.exports = mongoose.model('TempVoice', tempVoiceSchema);
