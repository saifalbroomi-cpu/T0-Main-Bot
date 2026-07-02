const {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  EmbedBuilder,
  StringSelectMenuBuilder,
} = require('discord.js');
const crypto = require('crypto');
const ArkSettings = require('../models/ArkSettings');
const ArkCategory = require('../models/ArkCategory');
const ArkGuide = require('../models/ArkGuide');

const DEFAULT_COLOR = '#5865F2';
const DEFAULT_TITLE = 'T-0 ARK Database';
const DEFAULT_DESCRIPTION = 'Select a category below to view ARK guides.';
const CUSTOM_ID_PREFIX = 'arkdb';

const STARTER_CATEGORIES = [
  { name: 'Farm Locations', emoji: '🪨', description: 'Resource farming spots and routes.' },
  { name: 'Server Settings', emoji: '⚙️', description: 'Server rules, rates, and setup values.' },
  { name: 'INI Settings', emoji: '📄', description: 'Useful ARK INI snippets and config notes.' },
  { name: 'Boss Guides', emoji: '👑', description: 'Boss prep, tributes, and fight notes.' },
  { name: 'Dino Roles', emoji: '🦖', description: 'Dino jobs, utility, and team roles.' },
];

function createId(prefix) {
  return `${prefix}_${crypto.randomBytes(5).toString('hex')}`;
}

function normalizeHexColor(value) {
  const color = String(value || '').trim();
  if (/^#[0-9a-fA-F]{6}$/.test(color)) return color;
  return DEFAULT_COLOR;
}

function parseColor(value) {
  return Number.parseInt(normalizeHexColor(value).slice(1), 16);
}

function safeText(value, max = 1000) {
  return String(value || '').trim().slice(0, max);
}

function cleanSnowflakeList(value) {
  if (Array.isArray(value)) return value.map(item => String(item || '').replace(/[^0-9]/g, '')).filter(Boolean);
  return String(value || '')
    .split(/[\s,]+/)
    .map(item => item.replace(/[^0-9]/g, ''))
    .filter(Boolean);
}

function cleanTips(value) {
  if (Array.isArray(value)) return value.map(item => safeText(item, 220)).filter(Boolean).slice(0, 12);
  return String(value || '')
    .split('\n')
    .map(item => safeText(item.replace(/^[-•]\s*/, ''), 220))
    .filter(Boolean)
    .slice(0, 12);
}

function cleanExtraFields(value) {
  if (!Array.isArray(value)) return [];
  return value
    .map(item => ({
      name: safeText(item.name, 80),
      value: safeText(item.value, 900),
      inline: item.inline !== false,
    }))
    .filter(item => item.name && item.value)
    .slice(0, 12);
}

function isValidHttpUrl(value) {
  if (!value) return false;
  try {
    const url = new URL(value);
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch {
    return false;
  }
}

function normalizeSettingsInput(body = {}) {
  return {
    enabled: Boolean(body.enabled),
    defaultVisibility: body.defaultVisibility === 'public' ? 'public' : 'ephemeral',
    allowedChannelIds: cleanSnowflakeList(body.allowedChannelIds),
    allowedRoleIds: cleanSnowflakeList(body.allowedRoleIds),
    embedColor: normalizeHexColor(body.embedColor),
    moduleTitle: safeText(body.moduleTitle, 120) || DEFAULT_TITLE,
    moduleDescription: safeText(body.moduleDescription, 1000) || DEFAULT_DESCRIPTION,
    panelChannelId: cleanSnowflakeList(body.panelChannelId)[0] || null,
    panelMessageId: cleanSnowflakeList(body.panelMessageId)[0] || null,
    panelPrivateResponses: body.panelPrivateResponses !== false,
  };
}

function normalizeCategoryInput(body = {}, fallbackOrder = 0) {
  return {
    name: safeText(body.name, 80),
    emoji: safeText(body.emoji, 24) || '📚',
    description: safeText(body.description, 100),
    visible: body.visible !== false,
    sortOrder: Number.isFinite(Number(body.sortOrder)) ? Number(body.sortOrder) : fallbackOrder,
  };
}

function normalizeGuideInput(body = {}, fallbackOrder = 0) {
  const guide = {
    categoryId: safeText(body.categoryId, 60),
    title: safeText(body.title, 180),
    subtitle: safeText(body.subtitle, 180),
    questionText: safeText(body.questionText, 180),
    mapName: safeText(body.mapName, 120),
    locationName: safeText(body.locationName, 120),
    coordinates: safeText(body.coordinates, 80),
    description: safeText(body.description, 2000),
    recommendedDino: safeText(body.recommendedDino, 160),
    recommendedTool: safeText(body.recommendedTool, 160),
    dangerLevel: safeText(body.dangerLevel, 80),
    tips: cleanTips(body.tips),
    codeBlock: safeText(body.codeBlock, 1400),
    codeLanguage: safeText(body.codeLanguage, 20).replace(/[^a-zA-Z0-9_-]/g, ''),
    imageUrl: isValidHttpUrl(body.imageUrl) ? safeText(body.imageUrl, 500) : '',
    thumbnailUrl: isValidHttpUrl(body.thumbnailUrl) ? safeText(body.thumbnailUrl, 500) : '',
    footerText: safeText(body.footerText, 180),
    buttonLabel: safeText(body.buttonLabel, 80),
    extraFields: cleanExtraFields(body.extraFields),
    visible: body.visible !== false,
    sortOrder: Number.isFinite(Number(body.sortOrder)) ? Number(body.sortOrder) : fallbackOrder,
  };
  return guide;
}

async function getOrCreateArkSettings(guildId) {
  let settings = await ArkSettings.findOne({ guildId });
  if (!settings) settings = await ArkSettings.create({ guildId });
  return settings;
}

async function seedStarterCategories(guildId) {
  const count = await ArkCategory.countDocuments({ guildId });
  if (count > 0) return;

  await ArkCategory.insertMany(STARTER_CATEGORIES.map((category, index) => ({
    guildId,
    categoryId: createId('cat'),
    ...category,
    visible: true,
    sortOrder: index,
  })));
}

async function enableArkDatabase(guildId, settingsPatch = {}) {
  const settings = await ArkSettings.findOneAndUpdate(
    { guildId },
    { $set: { guildId, ...normalizeSettingsInput({ ...settingsPatch, enabled: true }) } },
    { upsert: true, new: true },
  );
  await seedStarterCategories(guildId);
  return settings;
}

function isAllowedBySettings(interaction, settings) {
  if (!settings.enabled) return { ok: false, message: 'The ARK Database module is disabled for this server.' };

  const allowedChannels = settings.allowedChannelIds || [];
  if (allowedChannels.length && !allowedChannels.includes(interaction.channelId)) {
    return { ok: false, message: 'The ARK Database cannot be used in this channel.' };
  }

  const allowedRoles = settings.allowedRoleIds || [];
  if (allowedRoles.length) {
    const hasRole = interaction.member?.roles?.cache?.some(role => allowedRoles.includes(role.id));
    if (!hasRole) return { ok: false, message: 'You do not have permission to use the ARK Database.' };
  }

  return { ok: true };
}

function makeCustomId(action, guildId, userId, categoryId = 'none', guideId = 'none') {
  return [CUSTOM_ID_PREFIX, action, guildId, userId, categoryId, guideId].join(':').slice(0, 100);
}

function parseCustomId(customId) {
  const parts = String(customId || '').split(':');
  if (parts[0] === 'ark') {
    const [, scope, action, guildId, categoryId, guideId] = parts;
    return { prefix: 'ark', scope, action, guildId, categoryId, guideId };
  }

  const [prefix, action, guildId, userId, categoryId, guideId] = String(customId || '').split(':');
  if (prefix !== CUSTOM_ID_PREFIX) return null;
  return { prefix, action, guildId, userId, categoryId, guideId };
}

function makePanelCustomId(action, guildId, categoryId = 'none', guideId = 'none') {
  return ['ark', 'panel', action, guildId, categoryId, guideId].join(':').slice(0, 100);
}

function buildPanel(settings, categories) {
  const embed = new EmbedBuilder()
    .setColor(parseColor(settings.embedColor))
    .setTitle(settings.moduleTitle || DEFAULT_TITLE)
    .setDescription(settings.moduleDescription || DEFAULT_DESCRIPTION)
    .setFooter({ text: 'Select a category below. Guide results are private by default.' })
    .setTimestamp();

  if (!categories.length) {
    embed.addFields({ name: 'No visible categories', value: 'Add categories in the dashboard, then update this panel.' });
    return { embeds: [embed], components: [] };
  }

  const menu = new StringSelectMenuBuilder()
    .setCustomId(makePanelCustomId('category', settings.guildId))
    .setPlaceholder('Select an ARK category')
    .addOptions(categories.slice(0, 25).map(category => ({
      label: category.name,
      value: category.categoryId,
      description: category.description || 'Open this ARK guide category.',
      emoji: category.emoji || '📚',
    })));

  return {
    embeds: [embed],
    components: [new ActionRowBuilder().addComponents(menu)],
  };
}

function buildMainMenu(settings, categories, userId) {
  const embed = new EmbedBuilder()
    .setColor(parseColor(settings.embedColor))
    .setTitle(settings.moduleTitle || DEFAULT_TITLE)
    .setDescription(settings.moduleDescription || DEFAULT_DESCRIPTION)
    .setFooter({ text: 'T-0 Survivor Guide' })
    .setTimestamp();

  const menu = new StringSelectMenuBuilder()
    .setCustomId(makeCustomId('category', settings.guildId, userId))
    .setPlaceholder('Select an ARK category')
    .addOptions(categories.slice(0, 25).map(category => ({
      label: category.name,
      value: category.categoryId,
      description: category.description || 'Open this ARK guide category.',
      emoji: category.emoji || '📚',
    })));

  return {
    embeds: [embed],
    components: [new ActionRowBuilder().addComponents(menu)],
  };
}

function buildGuideList(settings, category, guides, userId) {
  const embed = new EmbedBuilder()
    .setColor(parseColor(settings.embedColor))
    .setTitle(`${category.emoji || '📚'} ${category.name}`)
    .setDescription(category.description || 'Select a guide below.')
    .setFooter({ text: settings.moduleTitle || DEFAULT_TITLE })
    .setTimestamp();

  const components = [];
  if (guides.length) {
    const menu = new StringSelectMenuBuilder()
      .setCustomId(makeCustomId('guide', settings.guildId, userId, category.categoryId))
      .setPlaceholder('Select a guide')
      .addOptions(guides.slice(0, 25).map(guide => ({
        label: guide.title.slice(0, 100),
        value: guide.guideId,
        description: (guide.questionText || guide.subtitle || guide.mapName || 'Open this guide.').slice(0, 100),
      })));
    components.push(new ActionRowBuilder().addComponents(menu));
  } else {
    embed.addFields({ name: 'No guides yet', value: 'This category does not have visible guides yet.' });
  }

  components.push(new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(makeCustomId('main', settings.guildId, userId))
      .setLabel('Main Menu')
      .setStyle(ButtonStyle.Secondary),
  ));

  return { embeds: [embed], components };
}

function buildGuideEmbed(settings, guide) {
  const description = [];
  if (guide.description) description.push(guide.description);
  if (guide.coordinates) description.push(`Go to coords: \`${guide.coordinates}\``);
  if (guide.locationName) description.push(`Location: **${guide.locationName}**`);
  if (guide.codeBlock) {
    const language = guide.codeLanguage || '';
    description.push(`\`\`\`${language}\n${guide.codeBlock}\n\`\`\``);
  }

  const embed = new EmbedBuilder()
    .setColor(parseColor(settings.embedColor))
    .setTitle(guide.title)
    .setDescription(description.join('\n\n') || guide.subtitle || guide.questionText || 'No description provided.')
    .setFooter({ text: guide.footerText || settings.moduleTitle || DEFAULT_TITLE })
    .setTimestamp();

  if (guide.thumbnailUrl && isValidHttpUrl(guide.thumbnailUrl)) embed.setThumbnail(guide.thumbnailUrl);
  if (guide.imageUrl && isValidHttpUrl(guide.imageUrl)) embed.setImage(guide.imageUrl);

  const fields = [];
  if (guide.mapName) fields.push({ name: 'Map', value: guide.mapName, inline: true });
  if (guide.coordinates) fields.push({ name: 'Coordinates', value: guide.coordinates, inline: true });
  if (guide.recommendedDino) fields.push({ name: 'Recommended Dino', value: guide.recommendedDino, inline: true });
  if (guide.recommendedTool) fields.push({ name: 'Recommended Tool', value: guide.recommendedTool, inline: true });
  if (guide.dangerLevel) fields.push({ name: 'Danger Level', value: guide.dangerLevel, inline: true });
  if (guide.tips?.length) fields.push({ name: 'Tips', value: guide.tips.map(tip => `• ${tip}`).join('\n').slice(0, 1024), inline: false });
  for (const field of guide.extraFields || []) {
    if (field.name && field.value) fields.push({ name: field.name, value: field.value, inline: field.inline !== false });
  }
  if (fields.length) embed.addFields(fields.slice(0, 25));

  return embed;
}

function buildGuideView(settings, guide, userId, isPrivate = true) {
  const components = [
    new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId(makeCustomId('back', settings.guildId, userId, guide.categoryId, guide.guideId))
        .setLabel('Back')
        .setStyle(ButtonStyle.Secondary),
      new ButtonBuilder()
        .setCustomId(makeCustomId('main', settings.guildId, userId))
        .setLabel('Main Menu')
        .setStyle(ButtonStyle.Secondary),
    ),
  ];

  return { embeds: [buildGuideEmbed(settings, guide)], components };
}

function buildSearchText(guide) {
  return [
    guide.title,
    guide.subtitle,
    guide.questionText,
    guide.mapName,
    guide.locationName,
    guide.coordinates,
    guide.description,
    ...(guide.tips || []),
    ...(guide.extraFields || []).flatMap(field => [field.name, field.value]),
  ].join(' ').toLowerCase();
}

async function searchArkGuides(guildId, query) {
  const terms = String(query || '').toLowerCase().split(/\s+/).filter(Boolean);
  if (!terms.length) return [];

  const guides = await ArkGuide.find({ guildId, visible: true }).sort({ sortOrder: 1, title: 1 }).lean();
  return guides
    .map(guide => {
      const text = buildSearchText(guide);
      const score = terms.reduce((total, term) => total + (text.includes(term) ? 1 : 0), 0);
      return { guide, score };
    })
    .filter(item => item.score > 0)
    .sort((a, b) => b.score - a.score || a.guide.sortOrder - b.guide.sortOrder)
    .slice(0, 25)
    .map(item => item.guide);
}

module.exports = {
  DEFAULT_COLOR,
  DEFAULT_DESCRIPTION,
  DEFAULT_TITLE,
  createId,
  normalizeSettingsInput,
  normalizeCategoryInput,
  normalizeGuideInput,
  cleanSnowflakeList,
  getOrCreateArkSettings,
  enableArkDatabase,
  seedStarterCategories,
  isAllowedBySettings,
  makeCustomId,
  makePanelCustomId,
  parseCustomId,
  buildPanel,
  buildMainMenu,
  buildGuideList,
  buildGuideEmbed,
  buildGuideView,
  searchArkGuides,
};
