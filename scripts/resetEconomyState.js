require('dns').setServers(['8.8.8.8', '1.1.1.1']);
const path = require('path');
const dotenv = require('dotenv');
const mongoose = require('mongoose');

const rootDir = path.resolve(__dirname, '..');
dotenv.config({ path: path.join(rootDir, '.env') });

const { connectDatabase } = require('../utils/database');
const Economy = require('../models/Economy');
const Portfolio = require('../models/Portfolio');
const Stock = require('../models/Stock');
const StockTrade = require('../models/StockTrade');
const Business = require('../models/Business');
const GuildConfig = require('../models/GuildConfig');
const UserStats = require('../models/UserStats');
const { initializeStocks, COMPANIES } = require('../utils/stockEngine');

async function getAllGuildIds() {
  const sources = await Promise.all([
    Economy.distinct('guildId'),
    Portfolio.distinct('guildId'),
    Stock.distinct('guildId'),
    StockTrade.distinct('guildId'),
    Business.distinct('guildId'),
    GuildConfig.distinct('guildId'),
    UserStats.distinct('guildId'),
  ]);

  return [...new Set(sources.flat().filter(Boolean))];
}

async function resetUserStats(guildIds) {
  const filter = guildIds.length ? { guildId: { $in: guildIds } } : {};
  const result = await UserStats.updateMany(filter, {
    $set: {
      gamblingPlays: 0,
      investingTrades: 0,
      highestBalance: 0,
    },
  });
  return result.modifiedCount ?? 0;
}

async function verifyReset(guildIds) {
  const [economyCount, portfolioCount, tradeCount, businessCount] = await Promise.all([
    Economy.countDocuments({}),
    Portfolio.countDocuments({}),
    StockTrade.countDocuments({}),
    Business.countDocuments({}),
  ]);

  const lingeringStats = await UserStats.countDocuments({
    $or: [
      { gamblingPlays: { $ne: 0 } },
      { investingTrades: { $ne: 0 } },
      { highestBalance: { $ne: 0 } },
    ],
  });

  const stockCounts = guildIds.length
    ? await Promise.all(guildIds.map(async guildId => ({
      guildId,
      count: await Stock.countDocuments({ guildId, active: { $ne: false } }),
    })))
    : [];

  return {
    economyCount,
    portfolioCount,
    tradeCount,
    businessCount,
    lingeringStats,
    stockCounts,
    stocksHealthy: stockCounts.every(row => row.count >= COMPANIES.length),
  };
}

async function main() {
  if (!process.env.MONGODB_URI) {
    throw new Error('MONGODB_URI is missing. Load a valid environment before running the reset.');
  }

  await connectDatabase();

  const guildIds = await getAllGuildIds();
  console.log(`Found ${guildIds.length} guild(s) with economy or stock data.`);

  const [economyResult, portfolioResult, tradeResult, businessResult, stockResult, statsResetCount] = await Promise.all([
    Economy.deleteMany({}),
    Portfolio.deleteMany({}),
    StockTrade.deleteMany({}),
    Business.deleteMany({}),
    Stock.deleteMany({}),
    resetUserStats(guildIds),
  ]);

  console.log('Deleted records:', {
    economy: economyResult.deletedCount ?? 0,
    portfolios: portfolioResult.deletedCount ?? 0,
    stockTrades: tradeResult.deletedCount ?? 0,
    businesses: businessResult.deletedCount ?? 0,
    stocks: stockResult.deletedCount ?? 0,
    userStatsReset: statsResetCount,
  });

  for (const guildId of guildIds) {
    await initializeStocks(guildId);
  }

  const verification = await verifyReset(guildIds);
  console.log('Verification:', JSON.stringify(verification, null, 2));

  const failed =
    verification.economyCount !== 0 ||
    verification.portfolioCount !== 0 ||
    verification.tradeCount !== 0 ||
    verification.businessCount !== 0 ||
    verification.lingeringStats !== 0 ||
    !verification.stocksHealthy;

  if (failed) {
    process.exitCode = 1;
  }

  await mongoose.disconnect();
}

main().catch(async error => {
  console.error('Reset failed:', error);
  try {
    await mongoose.disconnect();
  } catch (_) {
  }
  process.exit(1);
});
