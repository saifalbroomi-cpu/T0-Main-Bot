const mongoose = require('mongoose');

const customCommandSchema = new mongoose.Schema({
  guildId: { type: String, required: true },
  name: { type: String, required: true },
  description: { type: String, default: 'Custom server command' },
  enabled: { type: Boolean, default: true },
  triggerMode: { type: String, default: 'slash', enum: ['slash', 'prefix', 'both'] },
  prefix: { type: String, default: '!' },
  responseType: { type: String, default: 'text', enum: ['text', 'embed'] },
  response: { type: String, default: '' },
  embed: {
    title: { type: String, default: '' },
    description: { type: String, default: '' },
    color: { type: String, default: '#5865F2' },
    imageUrl: { type: String, default: '' },
    footer: { type: String, default: '' },
  },
  allowedRoleIds: [{ type: String }],
  allowedChannelIds: [{ type: String }],
  cooldownSeconds: { type: Number, default: 5 },
  uses: { type: Number, default: 0 },
  createdBy: { type: String, default: null },
  updatedBy: { type: String, default: null },
}, { timestamps: true });

customCommandSchema.index({ guildId: 1, name: 1 }, { unique: true });
customCommandSchema.index({ guildId: 1, enabled: 1 });

module.exports = mongoose.model('CustomCommand', customCommandSchema);
