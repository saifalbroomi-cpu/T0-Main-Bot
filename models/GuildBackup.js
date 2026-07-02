const mongoose = require('mongoose');

const guildBackupSchema = new mongoose.Schema({
  guildId: { type: String, required: true, index: true },
  name: { type: String, required: true, trim: true, maxlength: 64 },
  createdBy: { type: String, required: true },
  notes: { type: String, default: null, maxlength: 300 },
  snapshotVersion: { type: Number, default: 1 },
  snapshot: { type: mongoose.Schema.Types.Mixed, required: true },
  summary: {
    customBusinesses: { type: Number, default: 0 },
    activeStocks: { type: Number, default: 0 },
    optionalCollections: { type: Number, default: 0 },
  },
}, { timestamps: true });

guildBackupSchema.index({ guildId: 1, createdAt: -1 });
guildBackupSchema.index({ guildId: 1, name: 1 });

module.exports = mongoose.model('GuildBackup', guildBackupSchema);
