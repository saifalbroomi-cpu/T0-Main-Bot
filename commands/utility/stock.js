const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');
const Stock = require('../../models/Stock');
const StockTrade = require('../../models/StockTrade');
const Portfolio = require('../../models/Portfolio');
const Economy = require('../../models/Economy');
const GuildConfig = require('../../models/GuildConfig');
const { initializeStocks, getNextStockUpdateTimestamp, getVolatilityRating } = require('../../utils/stockEngine');
const { syncEconomyStats, updateStats } = require('../../utils/achievementManager');

const STARTER_BALANCE = 2500;

const SUBCOMMAND_MAP = {
  market: 'market',
  info: 'info',
  history: 'history',
  buy: 'buy',
  sell: 'sell',
  portfolio: 'portfolio',
};

const STRINGS = {
  en: {
    nextUpdate: 'Next update',
    trendBull: 'Bullish',
    trendBear: 'Bearish',
    trendFlat: 'Balanced',
    lastMove: 'Last move',
    buyChance: 'Buy chance',
    overheated: 'Overheated',
    stable: 'Stable',
    noMovement: 'No movement yet',
    company: 'Company',
    price: 'Price',
    total: 'Total',
    profit: 'Profit',
    loss: 'Loss',
    marketTitle: 'Live Stock Market',
    marketIntro: 'Prices were rebalanced and rebound logic was added so stocks stay more fun and tradable.',
    noCompanies: 'No companies are available right now.',
    noCompaniesHint: 'An admin can add companies from the control panel.',
    topGainers: 'Top Gainers',
    topLosers: 'Top Losers',
    trend: 'Trend',
    status: 'Status',
    sector: 'Sector',
    volatility: 'Volatility',
    event: 'Event',
    useBuyFooter: 'Use /stock buy to invest',
    stockNotFound: symbol => `Stock **${symbol}** was not found. Use the market command to see available symbols.`,
    currentPrice: 'Current price',
    fromStart: 'From starting price',
    high: 'High',
    low: 'Low',
    quickChart: 'Quick chart',
    noEvent: 'None',
    historyTitle: symbol => `${symbol} History`,
    noHistory: 'No price history yet.',
    needFunds: (cost, balance) => `You need **${cost.toLocaleString()} coins** but only have **${balance.toLocaleString()} coins**.`,
    boughtTitle: 'Stock Purchase Complete',
    stockField: 'Stock',
    quantity: 'Quantity',
    pricePerShare: 'Price per share',
    totalCost: 'Total cost',
    currentBalance: 'Current balance',
    nextUpdateField: 'Next update',
    sellFooter: 'Sell when the price moves in your favor.',
    notEnoughShares: (owned, symbol) => `You only own **${owned}** shares of **${symbol}**.`,
    soldTitle: 'Stock Sale Complete',
    sharesSold: 'Shares sold',
    totalValue: 'Total value',
    newBalance: 'New balance',
    emptyPortfolio: username => `**${username}** does not own any stocks yet. Use the buy command to get started.`,
    deletedStocksOnly: 'This portfolio only contains stocks that are no longer active.',
    portfolioTitle: username => `${username}'s Portfolio`,
    avgBuy: 'Avg buy',
    current: 'Current',
    value: 'Value',
    totalInvestment: 'Total investment',
    currentValue: 'Current value',
    totalProfit: 'Total profit',
    totalLoss: 'Total loss',
    genericSector: 'General',
    buyLogTitle: 'Stock Purchase',
    sellLogTitle: 'Stock Sale',
    boughtLog: (user, shares, symbol) => `${user} bought **${shares}** shares of **${symbol}**.`,
    soldLog: (user, shares, symbol) => `${user} sold **${shares}** shares of **${symbol}**.`,
  },
};

async function getOrCreatePortfolio(userId, guildId) {
  let portfolio = await Portfolio.findOne({ userId, guildId });
  if (!portfolio) portfolio = await Portfolio.create({ userId, guildId, holdings: [] });
  return portfolio;
}

async function getOrCreateEconomy(userId, guildId) {
  let user = await Economy.findOne({ userId, guildId });
  if (!user) user = await Economy.create({ userId, guildId, balance: STARTER_BALANCE, bank: 0 });
  return user;
}

async function trackInvestment(interaction) {
  await updateStats(interaction.guild, interaction.user.id, { inc: { investingTrades: 1 } }, interaction.channel);
  await syncEconomyStats(interaction.guild, interaction.user.id, interaction.channel);
}

function cleanSymbol(value) {
  return String(value || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
}

function getPriceArrow(current, previous) {
  if (current > previous) return '📈';
  if (current < previous) return '📉';
  return '➡️';
}

function formatSignedNumber(value) {
  const number = Number(value) || 0;
  return `${number >= 0 ? '+' : '-'}${Math.abs(number).toFixed(2)}`;
}

function formatSignedPct(value) {
  const number = Number(value) || 0;
  return `${number >= 0 ? '+' : ''}${number.toFixed(2)}%`;
}

function getPctChange(current, previous) {
  if (!previous) return '+0.00%';
  return formatSignedPct(((current - previous) / previous) * 100);
}

function getMiniChart(history) {
  const prices = (history || []).slice(-10).map(h => Number(h.price)).filter(Number.isFinite);
  if (prices.length < 2) return '━━━━━━━━━━';
  const min = Math.min(...prices);
  const max = Math.max(...prices);
  const range = max - min || 1;
  const bars = ['▁', '▂', '▃', '▄', '▅', '▆', '▇', '█'];
  return prices.map(price => bars[Math.floor(((price - min) / range) * (bars.length - 1))]).join('');
}

function getStockCountdownText() {
  const timestamp = getNextStockUpdateTimestamp();
  const label = STRINGS.en.nextUpdate;
  return `${label}: <t:${timestamp}:R> • <t:${timestamp}:t>`;
}

function getTrendLabel(stock) {
  const strings = STRINGS.en;
  if (stock.trend === 'bull') return `🐂 ${strings.trendBull}`;
  if (stock.trend === 'bear') return `🐻 ${strings.trendBear}`;
  return `➡️ ${strings.trendFlat}`;
}

function getLastMoveLine(stock) {
  const strings = STRINGS.en;
  const change = Number(stock.lastChange ?? (stock.price - stock.previousPrice)) || 0;
  const pct = Number(stock.lastPctChange ?? 0) || 0;
  return `${change >= 0 ? '📈' : '📉'} ${strings.lastMove}: **${formatSignedNumber(change)} (${formatSignedPct(pct)})**`;
}

function getOpportunityLabel(stock) {
  const strings = STRINGS.en;
  const startPrice = Number(stock.startPrice) || Number(stock.price) || 1;
  const ratio = Number(stock.price) / startPrice;
  if (ratio <= 0.8) return `🛒 ${strings.buyChance}`;
  if (ratio >= 1.35) return `🚀 ${strings.overheated}`;
  return `🎯 ${strings.stable}`;
}

function buildTopMoverText(stocks, direction) {
  const strings = STRINGS.en;
  const sorted = [...stocks]
    .filter(stock => Number.isFinite(Number(stock.lastPctChange)))
    .sort((a, b) => direction === 'up'
      ? Number(b.lastPctChange) - Number(a.lastPctChange)
      : Number(a.lastPctChange) - Number(b.lastPctChange));
  return sorted.slice(0, 3).map((stock, index) => `${index + 1}. ${stock.symbol} ${formatSignedPct(stock.lastPctChange)}`).join('\n') || strings.noMovement;
}

async function findActiveStock(guildId, symbol) {
  return Stock.findOne({ guildId, symbol: cleanSymbol(symbol), active: { $ne: false } });
}

function addEnglishSymbolOption(sub) {
  return sub.addStringOption(opt => opt.setName('symbol').setDescription('Stock symbol, like AAPL or PDO').setRequired(true));
}

async function sendTradeLog(interaction, type, stock, details) {
  await StockTrade.create({
    guildId: interaction.guildId,
    userId: interaction.user.id,
    username: interaction.user.tag,
    type,
    symbol: stock.symbol,
    companyName: stock.name,
    shares: details.shares,
    price: stock.price,
    total: details.total,
    profit: type === 'sell' ? details.profit : null,
  }).catch(() => {});

  const config = await GuildConfig.findOne({ guildId: interaction.guildId }).lean();
  const channelId = config?.stockMarketLogs?.tradeLogChannelId;
  if (!channelId) return;

  const channel = await interaction.guild.channels.fetch(channelId).catch(() => null);
  if (!channel?.isTextBased?.()) return;

  const strings = STRINGS.en;
  const isBuy = type === 'buy';
  const embed = new EmbedBuilder()
    .setColor(isBuy ? 0x2ecc71 : details.profit >= 0 ? 0x3498db : 0xe74c3c)
    .setTitle(isBuy ? `💰 ${strings.buyLogTitle}` : `💸 ${strings.sellLogTitle}`)
    .setDescription(isBuy
      ? strings.boughtLog(interaction.user, details.shares, stock.symbol)
      : strings.soldLog(interaction.user, details.shares, stock.symbol))
    .addFields(
      { name: strings.company, value: `${stock.emoji} ${stock.name}`, inline: true },
      { name: strings.price, value: `🪙 ${stock.price.toFixed(2)}`, inline: true },
      { name: strings.total, value: `🪙 ${details.total.toLocaleString()}`, inline: true },
    )
    .setTimestamp();

  if (!isBuy) {
    embed.addFields({
      name: details.profit >= 0 ? strings.profit : strings.loss,
      value: `${details.profit >= 0 ? '+' : '-'}🪙 ${Math.abs(details.profit).toLocaleString()}`,
      inline: true,
    });
  }

  await channel.send({ embeds: [embed] }).catch(() => {});
}

function buildEnglishCommand() {
  return new SlashCommandBuilder()
    .setName('stock')
    .setDescription('Stock market system')
    .addSubcommand(sub => sub.setName('market').setDescription('View the current stock market'))
    .addSubcommand(sub => addEnglishSymbolOption(sub.setName('info').setDescription('Get detailed info on a stock')))
    .addSubcommand(sub => addEnglishSymbolOption(sub.setName('history').setDescription('Show the last 10 price updates for a stock')))
    .addSubcommand(sub => addEnglishSymbolOption(sub.setName('buy').setDescription('Buy shares of a stock')).addIntegerOption(opt => opt.setName('shares').setDescription('Number of shares to buy').setRequired(true).setMinValue(1)))
    .addSubcommand(sub => addEnglishSymbolOption(sub.setName('sell').setDescription('Sell shares of a stock')).addIntegerOption(opt => opt.setName('shares').setDescription('Number of shares to sell').setRequired(true).setMinValue(1)))
    .addSubcommand(sub => sub.setName('portfolio').setDescription('View your stock portfolio').addUserOption(opt => opt.setName('user').setDescription('User to check')));
}

async function execute(interaction) {
  const strings = STRINGS.en;
  const sub = SUBCOMMAND_MAP[interaction.options.getSubcommand()] || interaction.options.getSubcommand();
  await interaction.deferReply();
  await initializeStocks(interaction.guildId);

  if (sub === 'market') {
    const stocks = await Stock.find({ guildId: interaction.guildId, active: { $ne: false } }).sort({ symbol: 1 });
    const embed = new EmbedBuilder()
      .setColor(0x2ecc71)
      .setTitle(`📊 ${strings.marketTitle}`)
      .setDescription(`${strings.marketIntro}\n⏳ **${getStockCountdownText()}**`)
      .setTimestamp();

    if (!stocks.length) {
      embed.addFields({ name: strings.noCompanies, value: strings.noCompaniesHint, inline: false });
    } else {
      embed.addFields(
        { name: `🏆 ${strings.topGainers}`, value: buildTopMoverText(stocks, 'up'), inline: true },
        { name: `⚠️ ${strings.topLosers}`, value: buildTopMoverText(stocks, 'down'), inline: true },
      );
    }

    for (const stock of stocks) {
      embed.addFields({
        name: `${stock.emoji} ${stock.symbol} — ${stock.name}`,
        value: [
          `${getPriceArrow(stock.price, stock.previousPrice)} **🪙 ${stock.price.toFixed(2)}** (${getPctChange(stock.price, stock.previousPrice)})`,
          getLastMoveLine(stock),
          `📊 ${strings.trend}: ${getTrendLabel(stock)}`,
          `🎯 ${strings.status}: ${getOpportunityLabel(stock)}`,
          stock.sector ? `🏷️ ${strings.sector}: ${stock.sector}` : null,
          `⚡ ${strings.volatility}: **${stock.volatilityRating || getVolatilityRating(stock.volatility)}**`,
          stock.lastEvent ? `📰 ${strings.event}: ${stock.lastEvent}` : null,
          `\`${getMiniChart(stock.history)}\``,
        ].filter(Boolean).join('\n'),
        inline: false,
      });
    }

    embed.setFooter({ text: strings.useBuyFooter });
    return interaction.editReply({ embeds: [embed] });
  }

  if (sub === 'info') {
    const symbol = cleanSymbol(interaction.options.getString('symbol'));
    const stock = await findActiveStock(interaction.guildId, symbol);
    if (!stock) return interaction.editReply(`❌ ${strings.stockNotFound(symbol)}`);

    let recentHistory = (stock.history || []).slice(-48).map(h => Number(h.price)).filter(Number.isFinite);
    if (!recentHistory.length) recentHistory = [Number(stock.price) || 1];

    const startPrice = Number(stock.startPrice) || Number(stock.price) || 1;
    const fromStart = ((Number(stock.price) - startPrice) / startPrice) * 100;

    const embed = new EmbedBuilder()
      .setColor(stock.price >= stock.previousPrice ? 0x2ecc71 : 0xe74c3c)
      .setTitle(`${stock.emoji} ${stock.symbol} — ${stock.name}`)
      .setDescription(`⏳ **${getStockCountdownText()}**`)
      .addFields(
        { name: `${getPriceArrow(stock.price, stock.previousPrice)} ${strings.currentPrice}`, value: `🪙 ${stock.price.toFixed(2)}`, inline: true },
        { name: `📈 ${strings.lastMove}`, value: `${formatSignedNumber(stock.lastChange)} (${formatSignedPct(stock.lastPctChange)})`, inline: true },
        { name: `🧭 ${strings.fromStart}`, value: formatSignedPct(fromStart), inline: true },
        { name: `📊 ${strings.trend}`, value: getTrendLabel(stock), inline: true },
        { name: `🏷️ ${strings.sector}`, value: stock.sector || strings.genericSector, inline: true },
        { name: `⚡ ${strings.volatility}`, value: stock.volatilityRating || getVolatilityRating(stock.volatility), inline: true },
        { name: `🔺 ${strings.high}`, value: `🪙 ${Math.max(...recentHistory).toFixed(2)}`, inline: true },
        { name: `🔻 ${strings.low}`, value: `🪙 ${Math.min(...recentHistory).toFixed(2)}`, inline: true },
        { name: `🎯 ${strings.status}`, value: getOpportunityLabel(stock), inline: true },
        { name: `📰 ${strings.event}`, value: stock.lastEvent || strings.noEvent, inline: true },
        { name: `📉 ${strings.quickChart}`, value: `\`${getMiniChart(stock.history)}\``, inline: false },
      )
      .setTimestamp();
    return interaction.editReply({ embeds: [embed] });
  }

  if (sub === 'history') {
    const symbol = cleanSymbol(interaction.options.getString('symbol'));
    const stock = await findActiveStock(interaction.guildId, symbol);
    if (!stock) return interaction.editReply(`❌ ${strings.stockNotFound(symbol)}`);

    const rows = (stock.history || []).slice(-10).reverse().map(entry => {
      const timestamp = Math.floor(new Date(entry.timestamp || stock.updatedAt).getTime() / 1000);
      const price = Number(entry.price) || stock.price || 1;
      return `<t:${timestamp}:t> — 🪙 ${price.toFixed(2)} (${formatSignedNumber(entry.change)}, ${formatSignedPct(entry.pctChange)})`;
    });

    const embed = new EmbedBuilder()
      .setColor(0x3498db)
      .setTitle(`📜 ${strings.historyTitle(stock.symbol)}`)
      .setDescription(rows.length ? rows.join('\n') : strings.noHistory)
      .addFields(
        { name: strings.company, value: `${stock.emoji} ${stock.name}`, inline: true },
        { name: strings.sector, value: stock.sector || strings.genericSector, inline: true },
        { name: strings.quickChart, value: `\`${getMiniChart(stock.history)}\``, inline: false },
      )
      .setTimestamp();
    return interaction.editReply({ embeds: [embed] });
  }

  if (sub === 'buy') {
    const symbol = cleanSymbol(interaction.options.getString('symbol'));
    const shares = interaction.options.getInteger('shares');
    const stock = await findActiveStock(interaction.guildId, symbol);
    if (!stock) return interaction.editReply(`❌ ${strings.stockNotFound(symbol)}`);

    const totalCost = Math.ceil(stock.price * shares);
    const user = await getOrCreateEconomy(interaction.user.id, interaction.guildId);
    if (user.balance < totalCost) {
      return interaction.editReply(`❌ ${strings.needFunds(totalCost, user.balance)}`);
    }

    user.balance -= totalCost;
    await user.save();

    const portfolio = await getOrCreatePortfolio(interaction.user.id, interaction.guildId);
    const existing = portfolio.holdings.find(h => h.symbol === symbol);
    if (existing) {
      const totalShares = existing.shares + shares;
      existing.avgBuyPrice = ((existing.avgBuyPrice * existing.shares) + (stock.price * shares)) / totalShares;
      existing.shares = totalShares;
    } else {
      portfolio.holdings.push({ symbol, shares, avgBuyPrice: stock.price });
    }
    await portfolio.save();

    await trackInvestment(interaction);
    await sendTradeLog(interaction, 'buy', stock, { shares, total: totalCost });

    const embed = new EmbedBuilder()
      .setColor(0x2ecc71)
      .setTitle(`${stock.emoji} ${strings.boughtTitle}`)
      .addFields(
        { name: strings.stockField, value: `${stock.symbol} — ${stock.name}`, inline: true },
        { name: strings.quantity, value: `${shares}`, inline: true },
        { name: strings.pricePerShare, value: `🪙 ${stock.price.toFixed(2)}`, inline: true },
        { name: strings.totalCost, value: `🪙 ${totalCost.toLocaleString()}`, inline: true },
        { name: strings.currentBalance, value: `🪙 ${user.balance.toLocaleString()}`, inline: true },
        { name: strings.status, value: getOpportunityLabel(stock), inline: true },
        { name: strings.nextUpdateField, value: getStockCountdownText(), inline: false },
      )
      .setFooter({ text: strings.sellFooter })
      .setTimestamp();
    return interaction.editReply({ embeds: [embed] });
  }

  if (sub === 'sell') {
    const symbol = cleanSymbol(interaction.options.getString('symbol'));
    const shares = interaction.options.getInteger('shares');
    const stock = await findActiveStock(interaction.guildId, symbol);
    if (!stock) return interaction.editReply(`❌ ${strings.stockNotFound(symbol)}`);

    const portfolio = await getOrCreatePortfolio(interaction.user.id, interaction.guildId);
    const holding = portfolio.holdings.find(h => h.symbol === symbol);
    if (!holding || holding.shares < shares) {
      return interaction.editReply(`❌ ${strings.notEnoughShares(holding?.shares || 0, symbol)}`);
    }

    const totalValue = Math.floor(stock.price * shares);
    const totalCost = Math.floor(holding.avgBuyPrice * shares);
    const profit = totalValue - totalCost;

    holding.shares -= shares;
    if (holding.shares === 0) portfolio.holdings = portfolio.holdings.filter(h => h.symbol !== symbol);
    await portfolio.save();

    const user = await getOrCreateEconomy(interaction.user.id, interaction.guildId);
    user.balance += totalValue;
    await user.save();

    await trackInvestment(interaction);
    await sendTradeLog(interaction, 'sell', stock, { shares, total: totalValue, profit });

    const embed = new EmbedBuilder()
      .setColor(profit >= 0 ? 0x2ecc71 : 0xe74c3c)
      .setTitle(`${stock.emoji} ${strings.soldTitle}`)
      .addFields(
        { name: strings.stockField, value: `${stock.symbol} — ${stock.name}`, inline: true },
        { name: strings.sharesSold, value: `${shares}`, inline: true },
        { name: strings.pricePerShare, value: `🪙 ${stock.price.toFixed(2)}`, inline: true },
        { name: strings.totalValue, value: `🪙 ${totalValue.toLocaleString()}`, inline: true },
        { name: profit >= 0 ? strings.profit : strings.loss, value: `🪙 ${Math.abs(profit).toLocaleString()}`, inline: true },
        { name: strings.newBalance, value: `🪙 ${user.balance.toLocaleString()}`, inline: true },
        { name: strings.nextUpdateField, value: getStockCountdownText(), inline: false },
      )
      .setTimestamp();
    return interaction.editReply({ embeds: [embed] });
  }

  if (sub === 'portfolio') {
    const target = interaction.options.getUser('user') ?? interaction.user;
    const portfolio = await getOrCreatePortfolio(target.id, interaction.guildId);
    if (!portfolio.holdings.length) {
      return interaction.editReply(`❌ ${strings.emptyPortfolio(target.username)}`);
    }

    let totalInvested = 0;
    let totalValue = 0;
    const fields = [];

    for (const holding of portfolio.holdings) {
      const stock = await findActiveStock(interaction.guildId, holding.symbol);
      if (!stock) continue;

      const currentValue = stock.price * holding.shares;
      const investedValue = holding.avgBuyPrice * holding.shares;
      const profit = currentValue - investedValue;
      totalInvested += investedValue;
      totalValue += currentValue;

      fields.push({
        name: `${stock.emoji} ${stock.symbol} — ${holding.shares} shares`,
        value: [
          `${strings.avgBuy}: 🪙 ${holding.avgBuyPrice.toFixed(2)} | ${strings.current}: 🪙 ${stock.price.toFixed(2)}`,
          `${strings.value}: 🪙 ${currentValue.toFixed(2)} | ${profit >= 0 ? '📈' : '📉'} ${getPctChange(currentValue, investedValue)}`,
        ].join('\n'),
        inline: false,
      });
    }

    if (!fields.length) {
      return interaction.editReply(`❌ ${strings.deletedStocksOnly}`);
    }

    const totalProfit = totalValue - totalInvested;
    const embed = new EmbedBuilder()
      .setColor(totalProfit >= 0 ? 0x2ecc71 : 0xe74c3c)
      .setTitle(`📊 ${strings.portfolioTitle(target.username)}`)
      .setThumbnail(target.displayAvatarURL({ size: 256 }))
      .setDescription(`⏳ **${getStockCountdownText()}**`)
      .addFields(fields)
      .addFields(
        { name: strings.totalInvestment, value: `🪙 ${totalInvested.toFixed(2)}`, inline: true },
        { name: strings.currentValue, value: `🪙 ${totalValue.toFixed(2)}`, inline: true },
        { name: totalProfit >= 0 ? strings.totalProfit : strings.totalLoss, value: `🪙 ${Math.abs(totalProfit).toFixed(2)}`, inline: true },
      )
      .setTimestamp();
    return interaction.editReply({ embeds: [embed] });
  }
}

module.exports = [
  { data: buildEnglishCommand(), execute },
];
