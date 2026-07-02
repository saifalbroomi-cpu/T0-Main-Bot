const mongoose = require('mongoose');

const securityConfigSchema = new mongoose.Schema({
  guildId: { type: String, required: true, unique: true },
  enabled: { type: Boolean, default: true },
  logChannelId: { type: String, default: null },
  antiRaid: {
    enabled: { type: Boolean, default: true },
    joinLimit: { type: Number, default: 6 },
    windowSeconds: { type: Number, default: 30 },
    action: { type: String, default: 'lockdown', enum: ['log', 'lockdown'] },
  },
  antiNuke: {
    enabled: { type: Boolean, default: true },
    maxActions: { type: Number, default: 3 },
    windowSeconds: { type: Number, default: 20 },
    action: { type: String, default: 'lockdown', enum: ['log', 'lockdown'] },
    watchChannels: { type: Boolean, default: true },
    watchRoles: { type: Boolean, default: true },
    watchBans: { type: Boolean, default: true },
    watchWebhooks: { type: Boolean, default: true },
    ignoredUserIds: { type: [String], default: [] },
    ignoredRoleIds: { type: [String], default: [] },
  },
  quarantine: {
    enabled: { type: Boolean, default: true },
    roleId: { type: String, default: null },
    roleName: { type: String, default: 'Quarantined' },
    dmUser: { type: Boolean, default: true },
  },
  lockdown: {
    active: { type: Boolean, default: false },
    reason: { type: String, default: null },
    startedBy: { type: String, default: null },
    startedAt: { type: Date, default: null },
  },
}, { timestamps: true });

module.exports = mongoose.model('SecurityConfig', securityConfigSchema);
