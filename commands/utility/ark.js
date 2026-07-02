const { SlashCommandBuilder, EmbedBuilder, StringSelectMenuBuilder, ActionRowBuilder } = require('discord.js');
const ArkCategory = require('../../models/ArkCategory');
const ArkGuide = require('../../models/ArkGuide');
const {
  buildGuideView,
  buildMainMenu,
  getOrCreateArkSettings,
  isAllowedBySettings,
  makeCustomId,
  searchArkGuides,
} = require('../../utils/arkDatabase');

async function getVisibleCategories(guildId) {
  return ArkCategory.find({ guildId, visible: true }).sort({ sortOrder: 1, name: 1 }).lean();
}

async function handleArk(interaction) {
  const settings = await getOrCreateArkSettings(interaction.guildId);
  const permission = isAllowedBySettings(interaction, settings);
  const ephemeral = settings.defaultVisibility !== 'public';

  if (!permission.ok) {
    return interaction.reply({ content: permission.message, ephemeral: true });
  }

  const categories = await getVisibleCategories(interaction.guildId);
  if (!categories.length) {
    return interaction.reply({
      content: 'No ARK categories have been created for this server yet.',
      ephemeral: true,
    });
  }

  return interaction.reply({
    ...buildMainMenu(settings, categories, interaction.user.id),
    ephemeral,
  });
}

async function handleArkSearch(interaction) {
  const settings = await getOrCreateArkSettings(interaction.guildId);
  const permission = isAllowedBySettings(interaction, settings);
  const ephemeral = settings.defaultVisibility !== 'public';

  if (!permission.ok) {
    return interaction.reply({ content: permission.message, ephemeral: true });
  }

  const query = interaction.options.getString('query', true);
  const results = await searchArkGuides(interaction.guildId, query);

  if (!results.length) {
    return interaction.reply({
      content: `No ARK guides matched **${query}**.`,
      ephemeral: true,
    });
  }

  if (results.length === 1) {
    return interaction.reply({
      ...buildGuideView(settings, results[0], interaction.user.id, ephemeral),
      ephemeral,
    });
  }

  const embed = new EmbedBuilder()
    .setColor(Number.parseInt((settings.embedColor || '#5865F2').replace('#', ''), 16))
    .setTitle('ARK Search Results')
    .setDescription(`Top matches for **${query}**. Select one below to open the full guide.`)
    .setFooter({ text: settings.moduleTitle || 'T-0 ARK Database' })
    .setTimestamp();

  const menu = new StringSelectMenuBuilder()
    .setCustomId(makeCustomId('searchGuide', interaction.guildId, interaction.user.id))
    .setPlaceholder('Select a search result')
    .addOptions(results.slice(0, 25).map(guide => ({
      label: guide.title.slice(0, 100),
      value: guide.guideId,
      description: (guide.questionText || guide.subtitle || guide.mapName || 'Open this ARK guide.').slice(0, 100),
    })));

  return interaction.reply({
    embeds: [embed],
    components: [new ActionRowBuilder().addComponents(menu)],
    ephemeral,
  });
}

module.exports = [
  {
    data: new SlashCommandBuilder()
      .setName('ark')
      .setDescription('Open the T-0 ARK Database guide menu'),
    cooldown: 3,
    execute: handleArk,
  },
  {
    data: new SlashCommandBuilder()
      .setName('arksearch')
      .setDescription('Search the T-0 ARK Database')
      .addStringOption(option =>
        option.setName('query')
          .setDescription('Guide search text')
          .setRequired(true)
      ),
    cooldown: 3,
    execute: handleArkSearch,
  },
];
