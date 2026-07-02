const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');
const Stock = require('../../models/Stock');
const { initializeStocks } = require('../../utils/stockEngine');

function formatPct(value) {
  const number = Number(value) || 0;
  const sign = number >= 0 ? '+' : '';
  return `${sign}${number.toFixed(2)}%`;
}

function getMarketStatus(stocks) {
  if (!stocks.length) return 'Stable';
  const avg = stocks.reduce((sum, stock) => sum + (Number(stock.lastPctChange) || 0), 0) / stocks.length;
  const avgAbs = stocks.reduce((sum, stock) => sum + Math.abs(Number(stock.lastPctChange) || 0), 0) / stocks.length;

  if (avgAbs >= 4) return 'Volatile';
  if (avg >= 1) return 'Bullish';
  if (avg <= -1) return 'Bearish';
  return 'Stable';
}

function getSectorRankings(stocks) {
  const sectors = new Map();

  for (const stock of stocks) {
    const sector = stock.sector || 'General';
    const current = sectors.get(sector) || { total: 0, count: 0 };
    current.total += Number(stock.lastPctChange) || 0;
    current.count += 1;
    sectors.set(sector, current);
  }

  const ranked = [...sectors.entries()]
    .map(([sector, data]) => ({ sector, avg: data.count ? data.total / data.count : 0 }))
    .sort((a, b) => b.avg - a.avg);

  return {
    best: ranked[0] || null,
    worst: ranked[ranked.length - 1] || null,
  };
}

function buildCommand(name, description) {
  return new SlashCommandBuilder()
    .setName(name)
    .setDescription(description)
    .addSubcommand(sub =>
      sub.setName('summary')
        .setDescription('Show the current market summary')
    );
}

async function execute(interaction) {
  await interaction.deferReply();
  await initializeStocks(interaction.guildId);

  const stocks = await Stock.find({ guildId: interaction.guildId, active: { $ne: false } }).sort({ symbol: 1 });
  if (!stocks.length) {
    return interaction.editReply('No active stocks are available yet.');
  }

  const sortedByMove = [...stocks].sort((a, b) => (Number(b.lastPctChange) || 0) - (Number(a.lastPctChange) || 0));
  const topGainer = sortedByMove[0];
  const biggestLoser = sortedByMove[sortedByMove.length - 1];
  const mostVolatile = [...stocks].sort((a, b) => (Number(b.volatility) || 0) - (Number(a.volatility) || 0))[0];
  const sectors = getSectorRankings(stocks);
  const status = getMarketStatus(stocks);

  const statusEmoji = {
    Bullish: '🐂',
    Bearish: '🐻',
    Stable: '➡️',
    Volatile: '⚡',
  }[status] || '➡️';

  const embed = new EmbedBuilder()
    .setColor(status === 'Bullish' ? 0x2ecc71 : status === 'Bearish' ? 0xe74c3c : status === 'Volatile' ? 0xf1c40f : 0x5865f2)
    .setTitle('📊 Market Summary')
    .addFields(
      { name: 'Total Stocks', value: `${stocks.length}`, inline: true },
      { name: 'Market Status', value: `${statusEmoji} ${status}`, inline: true },
      { name: 'Top Gainer', value: `${topGainer.emoji} ${topGainer.symbol} ${formatPct(topGainer.lastPctChange)}`, inline: true },
      { name: 'Biggest Loser', value: `${biggestLoser.emoji} ${biggestLoser.symbol} ${formatPct(biggestLoser.lastPctChange)}`, inline: true },
      { name: 'Most Volatile', value: `${mostVolatile.emoji} ${mostVolatile.symbol} • ${mostVolatile.volatilityRating || 'Medium'}`, inline: true },
      { name: 'Best Sector', value: sectors.best ? `${sectors.best.sector} ${formatPct(sectors.best.avg)}` : 'N/A', inline: true },
      { name: 'Worst Sector', value: sectors.worst ? `${sectors.worst.sector} ${formatPct(sectors.worst.avg)}` : 'N/A', inline: true },
    )
    .setFooter({ text: 'Use /stock market for live prices and /stock history <symbol> for details.' })
    .setTimestamp();

  return interaction.editReply({ embeds: [embed] });
}

module.exports = [
  { data: buildCommand('market', 'Market tools'), execute },
  { data: buildCommand('m', 'Shortcut for /market'), execute },
];
