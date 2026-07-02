const { EmbedBuilder } = require('discord.js');
const Stock = require('../models/Stock');
const Portfolio = require('../models/Portfolio');
const GuildConfig = require('../models/GuildConfig');
const { updateAllStockMarketPanels } = require('./stockMarketPanel');

const STOCK_UPDATE_INTERVAL_MS = 30 * 60 * 1000;
const MIN_PRICE_RATIO = 0.68;
const MAX_PRICE_RATIO = 18;
const REBOUND_THRESHOLD = 0.82;
const MARKET_DRIFT = 0.012;

let nextStockUpdateAt = null;

const LEGACY_DEFAULT_SYMBOLS = ['APEX', 'NOVA', 'IRON', 'LUNA'];

const COMPANIES = [
  { symbol: 'PDO', name: 'Petroleum Development Oman', emoji: '\ud83d\udee2\ufe0f', startPrice: 120, volatility: 0.05, volatilityRating: 'Medium', sector: 'Oil & Gas' },
  { symbol: 'NVDA', name: 'NVIDIA Corporation', emoji: '\ud83e\udd16', startPrice: 1325, volatility: 0.11, volatilityRating: 'High', sector: 'AI & Technology' },
  { symbol: 'AAPL', name: 'Apple Inc.', emoji: '\ud83c\udf4e', startPrice: 320, volatility: 0.06, volatilityRating: 'Medium', sector: 'Consumer Technology' },
  { symbol: 'BMW', name: 'BMW Group', emoji: '\ud83d\ude97', startPrice: 210, volatility: 0.07, volatilityRating: 'Medium', sector: 'Automotive' },
  { symbol: 'REEF', name: 'Reef Finance Group', emoji: '\ud83c\udfe6', startPrice: 180, volatility: 0.06, volatilityRating: 'Medium', sector: 'Finance' },
];

const MARKET_EVENTS = [
  { id: 'ai_boom', title: 'AI Boom detected!', description: 'Technology stocks are ripping higher on fresh investor hype.', sector: 'AI & Technology', min: 0.04, max: 0.10, volatilityBoost: 1.15 },
  { id: 'oil_rally', title: 'Energy Rally!', description: 'Oil & Gas stocks jumped after strong demand forecasts.', sector: 'Oil & Gas', min: 0.03, max: 0.09, volatilityBoost: 1.35 },
  { id: 'car_sales', title: 'Car Sales Surge!', description: 'Automotive stocks are rising after strong sales reports.', sector: 'Automotive', min: 0.03, max: 0.08, volatilityBoost: 1.2 },
  { id: 'dividend_season', title: 'Dividend Season!', description: 'Finance stocks are climbing as investors chase payouts.', sector: 'Finance', min: 0.025, max: 0.07, volatilityBoost: 1.15 },
  { id: 'market_pullback', title: 'Healthy Pullback', description: 'Traders took profits, but buyers are already stepping back in.', sector: 'ALL', min: -0.045, max: -0.015, volatilityBoost: 1.25 },
  { id: 'investor_hype', title: 'Investor Hype!', description: 'A random company is surging after sudden buying pressure.', sector: 'RANDOM', min: 0.06, max: 0.16, volatilityBoost: 2.1 },
  { id: 'short_squeeze', title: 'Short Squeeze!', description: 'A heavily watched stock just exploded upward.', sector: 'RANDOM', min: 0.08, max: 0.20, volatilityBoost: 2.35 },
];

function scheduleNextStockUpdate() {
  nextStockUpdateAt = Date.now() + STOCK_UPDATE_INTERVAL_MS;
}

function getNextStockUpdateTimestamp() {
  if (!nextStockUpdateAt) scheduleNextStockUpdate();
  return Math.floor(nextStockUpdateAt / 1000);
}

function randomBetween(min, max) {
  return min + Math.random() * (max - min);
}

function getVolatilityRating(volatility) {
  const value = Number(volatility) || 0.05;
  if (value < 0.035) return 'Low';
  if (value < 0.07) return 'Medium';
  if (value < 0.11) return 'High';
  return 'Extreme';
}

function getTrendFromPct(pctChange) {
  if (pctChange > 0.03) return 'bull';
  if (pctChange < -0.03) return 'bear';
  return 'neutral';
}

function formatChange(value) {
  const sign = value >= 0 ? '+' : '-';
  return `${sign}${Math.abs(value).toFixed(2)}`;
}

function formatPct(value) {
  const sign = value >= 0 ? '+' : '';
  return `${sign}${value.toFixed(2)}%`;
}

function getMiniChart(history) {
  const prices = (history || []).slice(-10).map(item => Number(item.price)).filter(Number.isFinite);
  if (prices.length < 2) return '\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501';
  const min = Math.min(...prices);
  const max = Math.max(...prices);
  const range = max - min || 1;
  const bars = ['\u2581', '\u2582', '\u2583', '\u2584', '\u2585', '\u2586', '\u2587', '\u2588'];
  return prices.map(price => bars[Math.floor(((price - min) / range) * (bars.length - 1))]).join('');
}

function pickMarketEvent(stocks, config) {
  if (config?.stockMarketLogs?.newsEnabled === false) return null;
  if (!stocks.length || Math.random() > 0.42) return null;

  const event = { ...MARKET_EVENTS[Math.floor(Math.random() * MARKET_EVENTS.length)] };
  if (event.sector === 'RANDOM') {
    const target = stocks[Math.floor(Math.random() * stocks.length)];
    event.symbol = target.symbol;
    event.sector = target.sector || 'General';
    event.description = `${target.symbol} is surging after sudden buying pressure.`;
  }
  return event;
}

function getEventEffect(stock, event) {
  if (!event) return { effect: 0, volatilityBoost: 1, label: null };
  const matches = event.sector === 'ALL' || event.sector === stock.sector || event.symbol === stock.symbol;
  if (!matches) return { effect: 0, volatilityBoost: 1, label: null };
  return {
    effect: randomBetween(event.min, event.max),
    volatilityBoost: event.volatilityBoost || 1,
    label: event.title,
  };
}

async function removeLegacyDefaultStocks(guildId) {
  const filter = { guildId, symbol: { $in: LEGACY_DEFAULT_SYMBOLS }, isCustom: { $ne: true } };
  const result = await Stock.deleteMany(filter);
  if (result.deletedCount) {
    await Portfolio.updateMany({ guildId }, { $pull: { holdings: { symbol: { $in: LEGACY_DEFAULT_SYMBOLS } } } });
    console.log(`Removed ${result.deletedCount} legacy default stocks for guild ${guildId}`);
  }
}

function getRecoveryFloor(startPrice) {
  return Math.round(startPrice * REBOUND_THRESHOLD * 100) / 100;
}

async function initializeStocks(guildId) {
  await removeLegacyDefaultStocks(guildId);

  for (const company of COMPANIES) {
    const existing = await Stock.findOne({ guildId, symbol: company.symbol });
    if (!existing) {
      const now = new Date();
      await Stock.create({
        guildId,
        symbol: company.symbol,
        name: company.name,
        emoji: company.emoji,
        sector: company.sector,
        price: company.startPrice,
        previousPrice: company.startPrice,
        startPrice: company.startPrice,
        volatility: company.volatility,
        volatilityRating: company.volatilityRating,
        trend: 'neutral',
        isCustom: false,
        active: true,
        lastUpdatedAt: now,
        history: [{ price: company.startPrice, previousPrice: company.startPrice, change: 0, pctChange: 0, timestamp: now }],
      });
      continue;
    }

    existing.name = company.name;
    existing.emoji = company.emoji;
    existing.sector = company.sector;
    existing.active = true;

    if (!existing.isCustom) {
      existing.startPrice = company.startPrice;
      existing.volatility = company.volatility;
      existing.volatilityRating = company.volatilityRating;

      const recoveryFloor = getRecoveryFloor(company.startPrice);
      if ((Number(existing.price) || 0) < recoveryFloor) {
        existing.price = recoveryFloor;
        existing.previousPrice = Math.max(recoveryFloor * 0.97, Number(existing.previousPrice) || recoveryFloor);
        existing.lastChange = Math.round((existing.price - existing.previousPrice) * 100) / 100;
        existing.lastPctChange = existing.previousPrice > 0
          ? ((existing.price - existing.previousPrice) / existing.previousPrice) * 100
          : 0;
        existing.trend = 'bull';
        existing.lastEvent = 'Market support recovery';
        existing.lastUpdatedAt = new Date();
        existing.history.push({
          price: existing.price,
          previousPrice: existing.previousPrice,
          change: existing.lastChange,
          pctChange: existing.lastPctChange,
          event: existing.lastEvent,
          timestamp: existing.lastUpdatedAt,
        });
        if (existing.history.length > 60) existing.history = existing.history.slice(-60);
      }
    } else {
      existing.startPrice = existing.startPrice || company.startPrice;
      existing.volatility = existing.volatility || company.volatility;
      existing.volatilityRating = existing.volatilityRating || getVolatilityRating(existing.volatility);
    }

    await existing.save();
  }
}

async function fetchLogChannel(client, guildId, channelId) {
  if (!channelId) return null;
  const guild = client.guilds.cache.get(guildId);
  if (!guild) return null;
  const channel = await guild.channels.fetch(channelId).catch(() => null);
  return channel?.isTextBased?.() ? channel : null;
}

function buildCompanyHistoryEmbed(stock, movement, event) {
  const positive = (movement?.change ?? stock.lastChange ?? 0) >= 0;
  const historyRows = (stock.history || []).slice(-10).reverse().map(entry => {
    const timestamp = Math.floor(new Date(entry.timestamp || stock.updatedAt).getTime() / 1000);
    const change = Number(entry.change) || 0;
    const pct = Number(entry.pctChange) || 0;
    const price = Number(entry.price) || stock.price || 1;
    return `<t:${timestamp}:t> \u2014 \ud83e\ude99 ${price.toFixed(2)} (${formatChange(change)}, ${formatPct(pct)})`;
  });

  return new EmbedBuilder()
    .setColor(positive ? 0x2ecc71 : 0xe74c3c)
    .setTitle(`${stock.emoji} ${stock.symbol} \u2014 ${stock.name}`)
    .setDescription('Auto-updated company market history. This message edits every stock update.')
    .addFields(
      { name: 'Current', value: `\ud83e\ude99 ${Number(stock.price).toFixed(2)}`, inline: true },
      { name: 'Previous', value: `\ud83e\ude99 ${Number(stock.previousPrice).toFixed(2)}`, inline: true },
      { name: 'Last Move', value: `${formatChange(Number(stock.lastChange) || 0)} (${formatPct(Number(stock.lastPctChange) || 0)})`, inline: true },
      { name: 'Trend', value: stock.trend === 'bull' ? '\ud83d\udc02 Bull' : stock.trend === 'bear' ? '\ud83d\udc3b Bear' : '\u27a1\ufe0f Neutral', inline: true },
      { name: 'Sector', value: stock.sector || 'General', inline: true },
      { name: 'Volatility', value: stock.volatilityRating || getVolatilityRating(stock.volatility), inline: true },
      { name: 'Mini Chart', value: `\`${getMiniChart(stock.history)}\``, inline: false },
      { name: 'Last 10 Updates', value: historyRows.length ? historyRows.join('\n') : 'No history yet.', inline: false },
    )
    .setFooter({ text: event ? `Market event: ${event.title}` : 'Updates every 30 minutes' })
    .setTimestamp(stock.lastUpdatedAt || new Date());
}

function buildMarketNewsEmbed(event) {
  return new EmbedBuilder()
    .setColor(0xf1c40f)
    .setTitle('\ud83d\udcf0 Breaking Market News')
    .setDescription(`**${event.title}**\n${event.description}`)
    .addFields(
      { name: 'Affected Sector', value: event.sector === 'ALL' ? 'All sectors' : event.sector, inline: true },
      { name: 'Effect', value: `${event.min >= 0 ? '+' : ''}${Math.round(event.min * 100)}% to ${event.max >= 0 ? '+' : ''}${Math.round(event.max * 100)}%`, inline: true },
    )
    .setTimestamp();
}

async function upsertCompanyHistoryMessages(client, guildId, movements, event, channelId) {
  const historyChannel = await fetchLogChannel(client, guildId, channelId);
  if (!historyChannel) return;

  for (const movement of movements) {
    const stock = await Stock.findOne({ guildId, symbol: movement.symbol });
    if (!stock) continue;

    const embed = buildCompanyHistoryEmbed(stock, movement, event);
    let message = null;

    if (stock.historyMessageId) {
      message = await historyChannel.messages.fetch(stock.historyMessageId).catch(() => null);
    }

    if (message) {
      await message.edit({ embeds: [embed] }).catch(() => {});
    } else {
      message = await historyChannel.send({ embeds: [embed] }).catch(() => null);
      if (message) {
        stock.historyMessageId = message.id;
        await stock.save().catch(() => {});
      }
    }
  }
}

async function postMarketLogs(client, guildId, movements, event) {
  const config = await GuildConfig.findOne({ guildId });
  if (!config) return;

  if (movements.length && config.stockMarketLogs?.historyChannelId) {
    await upsertCompanyHistoryMessages(client, guildId, movements, event, config.stockMarketLogs.historyChannelId);
  }

  const newsChannel = await fetchLogChannel(client, guildId, config.stockMarketLogs?.newsChannelId);
  if (newsChannel && event && config.stockMarketLogs?.newsEnabled !== false) {
    await newsChannel.send({ embeds: [buildMarketNewsEmbed(event)] }).catch(() => {});
  }
}

async function updateStockPrices(guildId, options = {}) {
  const stocks = await Stock.find({ guildId, active: { $ne: false } });
  const event = options.marketEvent || null;
  const movements = [];
  const now = new Date();

  for (const stock of stocks) {
    const prev = Math.max(1, Number(stock.price) || Number(stock.startPrice) || 100);
    const company = COMPANIES.find(c => c.symbol === stock.symbol);
    const startPrice = Number(stock.startPrice) || company?.startPrice || stock.previousPrice || 100;
    const relativePrice = prev / startPrice;
    const eventEffect = getEventEffect(stock, event);
    const bigEvent = Math.random() < 0.05;
    const eventMultiplier = bigEvent ? 3 : 1;

    let trendBias = 0;
    if (stock.trend === 'bull') trendBias = 0.015;
    if (stock.trend === 'bear') trendBias = -0.01;

    const volatility = Math.max(0.01, Number(stock.volatility) || 0.05);
    const meanReversion = (1 - relativePrice) * 0.12;
    const reboundBoost = relativePrice < REBOUND_THRESHOLD && Math.random() < 0.4
      ? randomBetween(0.02, 0.065)
      : 0;
    const naturalChange = (Math.random() - 0.46 + trendBias + meanReversion + MARKET_DRIFT)
      * volatility
      * eventMultiplier
      * eventEffect.volatilityBoost;
    const totalChangePct = naturalChange + eventEffect.effect + reboundBoost;
    let newPrice = prev * (1 + totalChangePct);

    newPrice = Math.max(startPrice * MIN_PRICE_RATIO, Math.min(startPrice * MAX_PRICE_RATIO, newPrice));
    newPrice = Math.round(newPrice * 100) / 100;

    const change = Math.round((newPrice - prev) * 100) / 100;
    const pctChange = prev > 0 ? (change / prev) * 100 : 0;
    const trend = getTrendFromPct(pctChange / 100);
    const lastEvent = reboundBoost > 0 && !eventEffect.label ? 'Support bounce' : eventEffect.label;

    stock.previousPrice = prev;
    stock.price = newPrice;
    stock.lastChange = change;
    stock.lastPctChange = pctChange;
    stock.trend = trend;
    stock.volatilityRating = getVolatilityRating(volatility);
    stock.lastUpdatedAt = now;
    stock.lastEvent = lastEvent;

    stock.history.push({
      price: newPrice,
      previousPrice: prev,
      change,
      pctChange,
      event: lastEvent,
      timestamp: now,
    });
    if (stock.history.length > 60) stock.history = stock.history.slice(-60);

    await stock.save();

    movements.push({
      symbol: stock.symbol,
      name: stock.name,
      emoji: stock.emoji,
      sector: stock.sector,
      previousPrice: prev,
      price: newPrice,
      change,
      pctChange,
      trend,
      volatilityRating: stock.volatilityRating,
      event: lastEvent,
    });
  }

  if (options.client && options.postLogs) {
    await postMarketLogs(options.client, guildId, movements, event);
  }

  console.log(`Stock prices updated for guild ${guildId}`);
  return { movements, event };
}

async function startStockMarket(client) {
  for (const guild of client.guilds.cache.values()) {
    await initializeStocks(guild.id);
    await updateStockPrices(guild.id, { client, postLogs: false });
  }

  scheduleNextStockUpdate();
  await updateAllStockMarketPanels(client, getNextStockUpdateTimestamp());

  setInterval(async () => {
    for (const guild of client.guilds.cache.values()) {
      await updateStockPrices(guild.id, { client, postLogs: true });
    }
    scheduleNextStockUpdate();
    await updateAllStockMarketPanels(client, getNextStockUpdateTimestamp());
  }, STOCK_UPDATE_INTERVAL_MS);

  console.log('Stock market engine started!');
}

module.exports = {
  initializeStocks,
  updateStockPrices,
  startStockMarket,
  getNextStockUpdateTimestamp,
  STOCK_UPDATE_INTERVAL_MS,
  COMPANIES,
  LEGACY_DEFAULT_SYMBOLS,
  getVolatilityRating,
};
