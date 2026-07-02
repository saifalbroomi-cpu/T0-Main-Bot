const { ChannelType, PermissionFlagsBits, SlashCommandBuilder } = require('discord.js');
const GuildConfig = require('../../models/GuildConfig');
const { initializeStocks, getNextStockUpdateTimestamp } = require('../../utils/stockEngine');
const { upsertStockMarketPanel } = require('../../utils/stockMarketPanel');

function buildCommand(name, description) {
  return new SlashCommandBuilder()
    .setName(name)
    .setDescription(description)
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addSubcommand(sub =>
      sub.setName('setup')
        .setDescription('Send or move the live stock market panel')
        .addChannelOption(opt =>
          opt.setName('channel')
            .setDescription('Channel where the live stock market message should live')
            .addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement)
            .setRequired(true)
        )
    )
    .addSubcommand(sub =>
      sub.setName('refresh')
        .setDescription('Refresh the saved stock market panel now')
    )
    .addSubcommand(sub =>
      sub.setName('disable')
        .setDescription('Disable the live stock market panel')
    );
}

async function getOrCreateConfig(guildId) {
  let config = await GuildConfig.findOne({ guildId });
  if (!config) {
    config = new GuildConfig({ guildId });
    await config.save();
  }
  return config;
}

async function execute(interaction) {
  const sub = interaction.options.getSubcommand();
  await interaction.deferReply({ ephemeral: true });

  const config = await getOrCreateConfig(interaction.guildId);

  if (sub === 'setup') {
    const channel = interaction.options.getChannel('channel');
    const permissions = channel.permissionsFor(interaction.guild.members.me);

    if (!permissions?.has(PermissionFlagsBits.ViewChannel) || !permissions?.has(PermissionFlagsBits.SendMessages)) {
      return interaction.editReply('I need View Channel and Send Messages permissions in that channel.');
    }

    config.stockMarketPanel = {
      enabled: true,
      channelId: channel.id,
      messageId: config.stockMarketPanel?.channelId === channel.id ? config.stockMarketPanel?.messageId : null,
      recentMessageId: null,
    };
    await config.save();

    await initializeStocks(interaction.guildId);
    const result = await upsertStockMarketPanel(interaction.client, interaction.guildId, getNextStockUpdateTimestamp());

    return interaction.editReply(`Live stock market panel is active in ${channel}.${result?.marketMessage ? ` Market: ${result.marketMessage.id}` : ''}\nUse \`/mc channels history:#history\` and \`/mc update\` for the separate company history channel.`);
  }

  if (sub === 'refresh') {
    if (!config.stockMarketPanel?.enabled || !config.stockMarketPanel.channelId) {
      return interaction.editReply('Stock market panel is not set up yet. Use `/stockpanel setup`.');
    }

    await initializeStocks(interaction.guildId);
    const result = await upsertStockMarketPanel(interaction.client, interaction.guildId, getNextStockUpdateTimestamp());
    return interaction.editReply(result?.marketMessage ? `Stock market panel refreshed. Market: ${result.marketMessage.id}` : 'Could not refresh the panel. Check the saved channel.');
  }

  if (sub === 'disable') {
    config.stockMarketPanel = {
      enabled: false,
      channelId: config.stockMarketPanel?.channelId || null,
      messageId: config.stockMarketPanel?.messageId || null,
      recentMessageId: null,
    };
    await config.save();
    return interaction.editReply('Live stock market panel disabled. The old message was left in the channel.');
  }
}

module.exports = [
  { data: buildCommand('stockpanel', 'Manage the live stock market panel'), execute },
  { data: buildCommand('sp', 'Shortcut for /stockpanel'), execute },
];
