const { EmbedBuilder } = require('discord.js');
const GuildConfig = require('../models/GuildConfig');
const Stock = require('../models/Stock');

function getPriceArrow(current, previous) {
  if (current > previous) return '📈';
  if (current < previous) return '📉';
  return '➡️';
}

function getPctChange(current, previous) {
  if (!previous) return '+0.00%';
  const pct = ((current - previous) / previous) * 100;
  const sign = pct >= 0 ? '+' : '';
  return `${sign}${pct.toFixed(2)}%`;
}

function formatSignedNumber(value) {
  const number = Number(value) || 0;
  const sign = number >= 0 ? '+' : '-';
  return `${sign}${Math.abs(number).toFixed(2)}`;
}

function formatSignedPct(value) {
  const number = Number(value) || 0;
  const sign = number >= 0 ? '+' : '';
  return `${sign}${number.toFixed(2)}%`;
}

function getMiniChart(history) {
  if (!history || history.length < 2) return '━━━━━━━━━━';
  const prices = history.slice(-10).map(h => Number(h.price)).filter(Number.isFinite);
  if (prices.length < 2) return '━━━━━━━━━━';
  const min = Math.min(...prices);
  const max = Math.max(...prices);
  const range = max - min || 1;
  const bars = ['▁', '▂', '▃', '▄', '▅', '▆', '▇', '█'];
  return prices.map(p => {
    const idx = Math.floor(((p - min) / range) * (bars.length - 1));
    return bars[idx];
  }).join('');
}

function getStockCountdownText(nextTimestamp) {
  return `Next price update: <t:${nextTimestamp}:R> • <t:${nextTimestamp}:t>`;
}

function getTrendLabel(stock) {
  if (stock.trend === 'bull') return '🐂 Bull';
  if (stock.trend === 'bear') return '🐻 Bear';
  return '➡️ Neutral';
}

function getLastMoveLine(stock) {
  const change = Number(stock.lastChange ?? (stock.price - stock.previousPrice)) || 0;
  const pct = Number(stock.lastPctChange ?? 0) || 0;
  const arrow = change >= 0 ? '📈' : '📉';
  return `${arrow} Last Move: **${formatSignedNumber(change)} (${formatSignedPct(pct)})**`;
}

function buildTopMoverText(stocks, direction) {
  const sorted = [...stocks]
    .filter(stock => Number.isFinite(Number(stock.lastPctChange)))
    .sort((a, b) => direction === 'up'
      ? Number(b.lastPctChange) - Number(a.lastPctChange)
      : Number(a.lastPctChange) - Number(b.lastPctChange));

  const rows = sorted.slice(0, 3).map((stock, index) => `${index + 1}. ${stock.symbol} ${formatSignedPct(stock.lastPctChange)}`);
  return rows.length ? rows.join('\n') : 'No movement yet';
}

async function buildStockMarketEmbed(guildId, nextTimestamp) {
  const stocks = await Stock.find({ guildId, active: { $ne: false } }).sort({ symbol: 1 });

  const embed = new EmbedBuilder()
    .setColor(0x2ecc71)
    .setTitle('📊 Live Stock Market')
    .setDescription(`Prices update every **30 minutes**. Buy low, sell high!\n⏳ **${getStockCountdownText(nextTimestamp)}**`)
    .setTimestamp();

  if (!stocks.length) {
    embed.addFields({
      name: 'No companies yet',
      value: 'Admins can add companies from the dashboard or stock company manager.',
      inline: false,
    });
  } else {
    embed.addFields(
      { name: '🏆 Top Gainers', value: buildTopMoverText(stocks, 'up'), inline: true },
      { name: '💀 Biggest Losers', value: buildTopMoverText(stocks, 'down'), inline: true },
    );
  }

  for (const stock of stocks) {
    const arrow = getPriceArrow(stock.price, stock.previousPrice);
    const pct = getPctChange(stock.price, stock.previousPrice);
    const chart = getMiniChart(stock.history);
    const trend = getTrendLabel(stock);

    embed.addFields({
      name: `${stock.emoji} ${stock.symbol} — ${stock.name}`,
      value: [
        `${arrow} **🪙 ${stock.price.toFixed(2)}** per share (${pct})`,
        getLastMoveLine(stock),
        `📊 Trend: ${trend}`,
        stock.sector ? `🏷️ Sector: ${stock.sector}` : null,
        stock.volatilityRating ? `⚡ Volatility: **${stock.volatilityRating}**` : null,
        stock.lastEvent ? `📰 Event: ${stock.lastEvent}` : null,
        `\`${chart}\``,
      ].filter(Boolean).join('\n'),
      inline: false,
    });
  }

  embed.setFooter({ text: 'Use /stock buy <symbol> to invest! History cards update in your market history channel.' });
  return embed;
}

async function upsertStockMarketPanel(client, guildId, nextTimestamp) {
  const config = await GuildConfig.findOne({ guildId });
  if (!config?.stockMarketPanel?.enabled || !config.stockMarketPanel.channelId) return null;

  const guild = client.guilds.cache.get(guildId);
  if (!guild) return null;

  const channel = await guild.channels.fetch(config.stockMarketPanel.channelId).catch(() => null);
  if (!channel?.isTextBased?.()) return null;

  const embed = await buildStockMarketEmbed(guildId, nextTimestamp);
  let message = null;

  if (config.stockMarketPanel.messageId) {
    message = await channel.messages.fetch(config.stockMarketPanel.messageId).catch(() => null);
  }

  if (message) {
    await message.edit({ embeds: [embed] });
  } else {
    message = await channel.send({ embeds: [embed] });
    config.stockMarketPanel.messageId = message.id;
  }

  if (config.stockMarketPanel.recentMessageId) {
    config.stockMarketPanel.recentMessageId = null;
  }

  await config.save();
  return { marketMessage: message };
}

async function updateAllStockMarketPanels(client, nextTimestamp) {
  for (const guild of client.guilds.cache.values()) {
    await upsertStockMarketPanel(client, guild.id, nextTimestamp).catch(error => {
      console.error(`Failed to update stock market panel for guild ${guild.id}:`, error);
    });
  }
}

module.exports = {
  buildStockMarketEmbed,
  getMiniChart,
  getPctChange,
  getPriceArrow,
  getStockCountdownText,
  updateAllStockMarketPanels,
  upsertStockMarketPanel,
};
