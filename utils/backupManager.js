const path = require('path');
const GuildConfig = require('../models/GuildConfig');
const GuildBackup = require('../models/GuildBackup');
const BusinessType = require('../models/BusinessType');
const Stock = require('../models/Stock');

const OPTIONAL_MODEL_FILES = [
  'AchievementRoleConfig',
  'AchievementRole',
  'ReactionRole',
  'CountingConfig',
  'SecurityConfig',
  'CustomCommand',
  'AutoModConfig',
];

function toPlain(doc) {
  if (!doc) return null;
  const plain = typeof doc.toObject === 'function' ? doc.toObject({ depopulate: true }) : { ...doc };
  delete plain._id;
  delete plain.__v;
  delete plain.createdAt;
  delete plain.updatedAt;
  return plain;
}

function stripGuildId(item) {
  const plain = toPlain(item);
  if (!plain) return null;
  delete plain.guildId;
  return plain;
}

function requireOptionalModel(modelFile) {
  try {
    return require(path.join('..', 'models', modelFile));
  } catch (error) {
    if (error.code === 'MODULE_NOT_FOUND') return null;
    throw error;
  }
}

function buildName(name) {
  const trimmed = String(name || '').trim();
  if (trimmed) return trimmed.slice(0, 64);
  return `Backup ${new Date().toISOString().slice(0, 16).replace('T', ' ')}`;
}

async function createSettingsSnapshot(guildId) {
  const guildConfig = await GuildConfig.findOne({ guildId });
  const customBusinesses = await BusinessType.find({ guildId }).sort({ businessId: 1 });
  const stocks = await Stock.find({ guildId, active: { $ne: false } }).sort({ symbol: 1 });

  const optional = {};
  for (const modelFile of OPTIONAL_MODEL_FILES) {
    const Model = requireOptionalModel(modelFile);
    if (!Model) continue;
    const docs = await Model.find({ guildId }).sort({ createdAt: 1 }).catch(() => []);
    if (docs.length) optional[modelFile] = docs.map(stripGuildId).filter(Boolean);
  }

  return {
    guildConfig: stripGuildId(guildConfig) || {},
    customBusinesses: customBusinesses.map(stripGuildId).filter(Boolean),
    stocks: stocks.map(stripGuildId).filter(Boolean),
    optional,
  };
}

async function createBackup({ guildId, name, createdBy, notes }) {
  const snapshot = await createSettingsSnapshot(guildId);
  const backup = new GuildBackup({
    guildId,
    name: buildName(name),
    createdBy,
    notes: notes || null,
    snapshot,
    summary: {
      customBusinesses: snapshot.customBusinesses.length,
      activeStocks: snapshot.stocks.length,
      optionalCollections: Object.keys(snapshot.optional).length,
    },
  });
  await backup.save();
  return backup;
}

async function restoreBackup({ guildId, backupId }) {
  const backup = await GuildBackup.findOne({ _id: backupId, guildId });
  if (!backup) throw new Error('Backup not found.');

  const snapshot = backup.snapshot || {};
  const guildConfigData = snapshot.guildConfig || {};
  await GuildConfig.findOneAndUpdate(
    { guildId },
    { ...guildConfigData, guildId },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );

  await BusinessType.deleteMany({ guildId });
  if (Array.isArray(snapshot.customBusinesses) && snapshot.customBusinesses.length) {
    await BusinessType.insertMany(snapshot.customBusinesses.map(item => ({ ...item, guildId })));
  }

  await Stock.deleteMany({ guildId });
  if (Array.isArray(snapshot.stocks) && snapshot.stocks.length) {
    await Stock.insertMany(snapshot.stocks.map(item => ({ ...item, guildId })));
  }

  const optional = snapshot.optional || {};
  for (const [modelFile, docs] of Object.entries(optional)) {
    const Model = requireOptionalModel(modelFile);
    if (!Model || !Array.isArray(docs)) continue;
    await Model.deleteMany({ guildId });
    if (docs.length) await Model.insertMany(docs.map(item => ({ ...item, guildId })));
  }

  return backup;
}

module.exports = {
  createBackup,
  restoreBackup,
};
