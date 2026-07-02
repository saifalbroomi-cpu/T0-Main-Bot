const { Events } = require('discord.js');
const ArkCategory = require('../models/ArkCategory');
const ArkGuide = require('../models/ArkGuide');
const {
  buildGuideList,
  buildGuideView,
  buildMainMenu,
  getOrCreateArkSettings,
  isAllowedBySettings,
  parseCustomId,
} = require('../utils/arkDatabase');

function isInteractionStateError(err) {
  return err?.code === 10062 || err?.code === 40060;
}

async function safePrivateReply(interaction, content) {
  try {
    if (interaction.deferred || interaction.replied) return interaction.editReply(content);
    return interaction.reply({ content, ephemeral: true });
  } catch (err) {
    if (isInteractionStateError(err)) return null;
    throw err;
  }
}

async function safeUpdate(interaction, payload) {
  try {
    return await interaction.update(payload);
  } catch (err) {
    if (isInteractionStateError(err)) {
      return safePrivateReply(interaction, 'This ARK menu expired. Run `/ark` again.');
    }
    throw err;
  }
}

async function safePanelReply(interaction, payload, ephemeral = true) {
  try {
    if (interaction.deferred || interaction.replied) return interaction.editReply(payload);
    return interaction.reply({ ...payload, ephemeral });
  } catch (err) {
    if (isInteractionStateError(err)) return null;
    throw err;
  }
}

async function getVisibleCategories(guildId) {
  return ArkCategory.find({ guildId, visible: true }).sort({ sortOrder: 1, name: 1 }).lean();
}

async function showMainMenu(interaction, settings, userId) {
  const categories = await getVisibleCategories(interaction.guildId);
  if (!categories.length) {
    return safeUpdate(interaction, {
      content: 'No ARK categories have been created for this server yet.',
      embeds: [],
      components: [],
    });
  }

  return safeUpdate(interaction, {
    content: null,
    ...buildMainMenu(settings, categories, userId),
  });
}

async function showGuideList(interaction, settings, categoryId, userId) {
  const category = await ArkCategory.findOne({ guildId: interaction.guildId, categoryId, visible: true }).lean();
  if (!category) {
    return safePrivateReply(interaction, 'That ARK category no longer exists.');
  }

  const guides = await ArkGuide.find({ guildId: interaction.guildId, categoryId, visible: true })
    .sort({ sortOrder: 1, title: 1 })
    .lean();

  return safeUpdate(interaction, {
    content: null,
    ...buildGuideList(settings, category, guides, userId),
  });
}

async function showPanelGuideList(interaction, settings, categoryId) {
  const category = await ArkCategory.findOne({ guildId: interaction.guildId, categoryId, visible: true }).lean();
  if (!category) {
    return safePanelReply(interaction, {
      content: 'That ARK category no longer exists.',
      embeds: [],
      components: [],
    }, true);
  }

  const guides = await ArkGuide.find({ guildId: interaction.guildId, categoryId, visible: true })
    .sort({ sortOrder: 1, title: 1 })
    .lean();

  return safePanelReply(interaction, {
    content: null,
    ...buildGuideList(settings, category, guides, interaction.user.id),
  }, settings.panelPrivateResponses !== false);
}

async function showGuide(interaction, settings, guideId, userId) {
  const guide = await ArkGuide.findOne({ guildId: interaction.guildId, guideId, visible: true }).lean();
  if (!guide) {
    return safePrivateReply(interaction, 'That ARK guide was deleted or hidden.');
  }

  const isPrivate = settings.defaultVisibility !== 'public';
  return safeUpdate(interaction, {
    content: null,
    ...buildGuideView(settings, guide, userId, isPrivate),
  });
}

module.exports = {
  name: Events.InteractionCreate,

  async execute(interaction) {
    const isArkComponent = (interaction.isStringSelectMenu() || interaction.isButton())
      && (String(interaction.customId || '').startsWith('arkdb:') || String(interaction.customId || '').startsWith('ark:'));
    if (!isArkComponent) return;

    try {
      const parsed = parseCustomId(interaction.customId);
      if (!parsed) return;

      const settings = await getOrCreateArkSettings(interaction.guildId);
      const permission = isAllowedBySettings(interaction, settings);
      if (!permission.ok) {
        return safePanelReply(interaction, { content: permission.message, embeds: [], components: [] }, true);
      }

      if (parsed.scope === 'panel') {
        if (parsed.guildId !== interaction.guildId) {
          return safePanelReply(interaction, { content: 'This ARK panel belongs to another server.', embeds: [], components: [] }, true);
        }

        if (interaction.isStringSelectMenu() && parsed.action === 'category') {
          return showPanelGuideList(interaction, settings, interaction.values[0]);
        }

        return safePanelReply(interaction, { content: 'This ARK panel action is no longer valid. Ask staff to update the panel.', embeds: [], components: [] }, true);
      }

      if (parsed.userId !== interaction.user.id) {
        return safePrivateReply(interaction, 'This ARK menu belongs to another user. Run `/ark` to open your own menu.');
      }

      if (interaction.isStringSelectMenu() && parsed.action === 'category') {
        return showGuideList(interaction, settings, interaction.values[0], interaction.user.id);
      }

      if (interaction.isStringSelectMenu() && (parsed.action === 'guide' || parsed.action === 'searchGuide')) {
        return showGuide(interaction, settings, interaction.values[0], interaction.user.id);
      }

      if (interaction.isButton() && parsed.action === 'main') {
        return showMainMenu(interaction, settings, interaction.user.id);
      }

      if (interaction.isButton() && parsed.action === 'back') {
        return showGuideList(interaction, settings, parsed.categoryId, interaction.user.id);
      }

      if (interaction.isButton() && parsed.action === 'share') {
        return safePrivateReply(interaction, 'Sharing ARK guides to the channel is disabled.');
      }
    } catch (err) {
      if (isInteractionStateError(err)) return;
      console.error('ARK component error:', err);
      return safePrivateReply(interaction, 'Something went wrong while opening the ARK guide.');
    }
  },
};
