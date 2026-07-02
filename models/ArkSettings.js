const mongoose = require('mongoose');

const arkSettingsSchema = new mongoose.Schema({
  guildId: { type: String, required: true, unique: true },
  enabled: { type: Boolean, default: false },
  defaultVisibility: { type: String, default: 'ephemeral', enum: ['ephemeral', 'public'] },
  allowedChannelIds: [{ type: String }],
  allowedRoleIds: [{ type: String }],
  embedColor: { type: String, default: '#5865F2' },
  moduleTitle: { type: String, default: 'T-0 ARK Database' },
  moduleDescription: { type: String, default: 'Select a category below to view ARK guides.' },
  panelChannelId: { type: String, default: null },
  panelMessageId: { type: String, default: null },
  panelPrivateResponses: { type: Boolean, default: true },
}, { timestamps: true });

module.exports = mongoose.model('ArkSettings', arkSettingsSchema);
