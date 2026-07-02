import { NextResponse } from 'next/server';
import { connectDashboardDb } from '../../../_lib/db';
import GuildConfig from '../../../../../../models/GuildConfig';
import Stock from '../../../../../../models/Stock';
import StockTrade from '../../../../../../models/StockTrade';

function cleanSymbol(value) {
  return String(value || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
}

function cleanVolatilityRating(value) {
  const rating = String(value || '').trim();
  return ['Low', 'Medium', 'High', 'Extreme'].includes(rating) ? rating : null;
}

function cleanSector(value) {
  return String(value || 'General').trim().slice(0, 40) || 'General';
}

async function getOrCreateConfig(guildId) {
  let config = await GuildConfig.findOne({ guildId });
  if (!config) config = await GuildConfig.create({ guildId });
  return config;
}

export async function GET(_request, { params }) {
  await connectDashboardDb();

  const guildId = params.guildId;
  const [config, stocks, trades] = await Promise.all([
    GuildConfig.findOne({ guildId }).lean(),
    Stock.find({ guildId, active: { $ne: false } }).sort({ symbol: 1 }).lean(),
    StockTrade.find({ guildId }).sort({ createdAt: -1 }).limit(50).lean(),
  ]);

  return NextResponse.json({
    stocks: stocks.map(stock => ({
      symbol: stock.symbol,
      name: stock.name,
      emoji: stock.emoji,
      sector: stock.sector || 'General',
      price: stock.price,
      previousPrice: stock.previousPrice,
      lastChange: stock.lastChange || 0,
      lastPctChange: stock.lastPctChange || 0,
      trend: stock.trend || 'neutral',
      volatility: stock.volatility || 0.05,
      volatilityRating: stock.volatilityRating || 'Medium',
      lastEvent: stock.lastEvent || null,
      lastUpdatedAt: stock.lastUpdatedAt || stock.updatedAt,
      history: (stock.history || []).slice(-30),
      isCustom: !!stock.isCustom,
    })),
    trades: trades.map(trade => ({
      id: String(trade._id),
      userId: trade.userId,
      username: trade.username,
      type: trade.type,
      symbol: trade.symbol,
      companyName: trade.companyName,
      shares: trade.shares,
      price: trade.price,
      total: trade.total,
      profit: trade.profit,
      createdAt: trade.createdAt,
    })),
    settings: {
      historyChannelId: config?.stockMarketLogs?.historyChannelId || null,
      newsChannelId: config?.stockMarketLogs?.newsChannelId || null,
      tradeLogChannelId: config?.stockMarketLogs?.tradeLogChannelId || null,
      newsEnabled: config?.stockMarketLogs?.newsEnabled !== false,
      panelChannelId: config?.stockMarketPanel?.channelId || null,
    },
  });
}

export async function PUT(request, { params }) {
  await connectDashboardDb();

  const guildId = params.guildId;
  const body = await request.json();
  const config = await getOrCreateConfig(guildId);

  if (body.settings) {
    if (!config.stockMarketLogs) config.stockMarketLogs = {};
    if ('historyChannelId' in body.settings) config.stockMarketLogs.historyChannelId = body.settings.historyChannelId || null;
    if ('newsChannelId' in body.settings) config.stockMarketLogs.newsChannelId = body.settings.newsChannelId || null;
    if ('tradeLogChannelId' in body.settings) config.stockMarketLogs.tradeLogChannelId = body.settings.tradeLogChannelId || null;
    if ('newsEnabled' in body.settings) config.stockMarketLogs.newsEnabled = Boolean(body.settings.newsEnabled);
    await config.save();
  }

  if (body.stock) {
    const symbol = cleanSymbol(body.stock.symbol);
    if (!symbol) {
      return NextResponse.json({ ok: false, error: 'Invalid stock symbol.' }, { status: 400 });
    }

    const update = {};
    if ('price' in body.stock) {
      const price = Math.max(1, Number(body.stock.price) || 1);
      update.price = Math.round(price * 100) / 100;
    }
    if ('sector' in body.stock) update.sector = cleanSector(body.stock.sector);
    if ('volatility' in body.stock) update.volatility = Math.max(0.01, Math.min(0.25, Number(body.stock.volatility) || 0.05));
    if ('volatilityRating' in body.stock) {
      const rating = cleanVolatilityRating(body.stock.volatilityRating);
      if (rating) update.volatilityRating = rating;
    }
    if ('active' in body.stock) update.active = Boolean(body.stock.active);

    const updated = await Stock.findOneAndUpdate({ guildId, symbol }, { $set: update }, { new: true }).lean();
    if (!updated) {
      return NextResponse.json({ ok: false, error: 'Stock not found.' }, { status: 404 });
    }
  }

  return NextResponse.json({ ok: true });
}
