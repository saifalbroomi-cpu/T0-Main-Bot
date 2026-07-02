const { ChannelType, PermissionFlagsBits, SlashCommandBuilder, EmbedBuilder } = require('discord.js');
const GuildConfig = require('../../models/GuildConfig');
const { initializeStocks, updateStockPrices, getNextStockUpdateTimestamp } = require('../../utils/stockEngine');
const { updateAllStockMarketPanels } = require('../../utils/stockMarketPanel');

function buildCommand(name, description) {
  return new SlashCommandBuilder()
    .setName(name)
    .setDescription(description)
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addSubcommand(sub =>
      sub.setName('channels')
        .setDescription('Set stock market log channels')
        .addChannelOption(opt =>
          opt.setName('history')
            .setDescription('Channel for auto-updated company history messages')
            .addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement)
        )
        .addChannelOption(opt =>
          opt.setName('news')
            .setDescription('Channel for random market news events')
            .addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement)
        )
        .addChannelOption(opt =>
          opt.setName('trades')
            .setDescription('Channel for user buy/sell trade logs')
            .addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement)
        )
    )
    .addSubcommand(sub =>
      sub.setName('update')
        .setDescription('Force the stock market to update instantly')
    )
    .addSubcommand(sub =>
      sub.setName('news')
        .setDescription('Enable or disable random market news events')
        .addBooleanOption(opt =>
          opt.setName('enabled')
            .setDescription('Turn market news events on or off')
            .setRequired(true)
        )
    )
    .addSubcommand(sub =>
      sub.setName('view')
        .setDescription('View stock market log settings')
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

function formatChannel(id) {
  return id ? `<#${id}>` : 'Not set';
}

function buildSettingsEmbed(config) {
  const logs = config.stockMarketLogs || {};
  return new EmbedBuilder()
    .setColor(0x5865f2)
    .setTitle('📊 Stock Market Log Settings')
    .addFields(
      { name: 'Company History', value: formatChannel(logs.historyChannelId), inline: true },
      { name: 'Market News', value: formatChannel(logs.newsChannelId), inline: true },
      { name: 'Trade Logs', value: formatChannel(logs.tradeLogChannelId), inline: true },
      { name: 'News Events', value: logs.newsEnabled === false ? 'Disabled' : 'Enabled', inline: true },
    )
    .setTimestamp();
}

function buildUpdateEmbed(result) {
  const movements = result?.movements || [];
  const sorted = [...movements].sort((a, b) => b.pctChange - a.pctChange);
  const top = sorted[0];
  const bottom = sorted[sorted.length - 1];

  const embed = new EmbedBuilder()
    .setColor(0x2ecc71)
    .setTitle('✅ Market Force Updated')
    .setDescription('Prices, live market panel, and company history messages were refreshed.')
    .addFields(
      { name: 'Stocks Updated', value: `${movements.length}`, inline: true },
      { name: 'Next Auto Update', value: `<t:${getNextStockUpdateTimestamp()}:R>`, inline: true },
      { name: 'News Event', value: result?.event?.title || 'None this update', inline: true },
    )
    .setTimestamp();

  if (top && bottom) {
    embed.addFields(
      { name: '🏆 Top Gainer', value: `${top.symbol} ${top.pctChange >= 0 ? '+' : ''}${top.pctChange.toFixed(2)}%`, inline: true },
      { name: '💀 Biggest Loser', value: `${bottom.symbol} ${bottom.pctChange >= 0 ? '+' : ''}${bottom.pctChange.toFixed(2)}%`, inline: true },
    );
  }

  return embed;
}

async function execute(interaction) {
  const sub = interaction.options.getSubcommand();
  await interaction.deferReply({ ephemeral: true });

  const config = await getOrCreateConfig(interaction.guildId);
  if (!config.stockMarketLogs) config.stockMarketLogs = {};

  if (sub === 'channels') {
    const history = interaction.options.getChannel('history');
    const news = interaction.options.getChannel('news');
    const trades = interaction.options.getChannel('trades');

    if (!history && !news && !trades) {
      return interaction.editReply('Choose at least one channel to update.');
    }

    if (history) config.stockMarketLogs.historyChannelId = history.id;
    if (news) config.stockMarketLogs.newsChannelId = news.id;
    if (trades) config.stockMarketLogs.tradeLogChannelId = trades.id;
    await config.save();

    return interaction.editReply({ content: 'Market log channels updated.', embeds: [buildSettingsEmbed(config)] });
  }

  if (sub === 'update') {
    await initializeStocks(interaction.guildId);
    const result = await updateStockPrices(interaction.guildId, {
      client: interaction.client,
      postLogs: true,
    });
    await updateAllStockMarketPanels(interaction.client, getNextStockUpdateTimestamp());
    return interaction.editReply({ embeds: [buildUpdateEmbed(result)] });
  }

  if (sub === 'news') {
    config.stockMarketLogs.newsEnabled = interaction.options.getBoolean('enabled');
    await config.save();
    return interaction.editReply({ content: 'Market news setting updated.', embeds: [buildSettingsEmbed(config)] });
  }

  if (sub === 'view') {
    return interaction.editReply({ embeds: [buildSettingsEmbed(config)] });
  }
}

module.exports = [
  { data: buildCommand('marketconfig', 'Configure stock market logs and news'), execute },
  { data: buildCommand('mc', 'Shortcut for /marketconfig'), execute },
];
