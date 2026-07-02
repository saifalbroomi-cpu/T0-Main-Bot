const mongoose = require('mongoose');

const suggestionConfigSchema = new mongoose.Schema({
  guildId: { type: String, required: true, unique: true },
  enabled: { type: Boolean, default: true },
  channelId: { type: String, default: null },
  logChannelId: { type: String, default: null },
  allowAnonymous: { type: Boolean, default: true },
}, { timestamps: true });

module.exports = mongoose.model('SuggestionConfig', suggestionConfigSchema);
