const { SlashCommandBuilder, AttachmentBuilder } = require('discord.js');
const User = require('../../models/User');
const Economy = require('../../models/Economy');
const Portfolio = require('../../models/Portfolio');
const Stock = require('../../models/Stock');
const Business = require('../../models/Business');
const BusinessType = require('../../models/BusinessType');
const AchievementRole = require('../../models/AchievementRole');
const UserAchievementRole = require('../../models/UserAchievementRole');
const UserStats = require('../../models/UserStats');
const {
  renderOverviewCard,
  renderEconomyCard,
  renderStocksCard,
  renderAchievementsCard,
  renderBusinessesCard,
} = require('../../utils/profileCard');

const DEFAULT_BUSINESSES = [
  { id: 'cafe', incomePerHour: 500, storageHours: 12 },
  { id: 'gym', incomePerHour: 1300, storageHours: 14 },
  { id: 'restaurant', incomePerHour: 3500, storageHours: 16 },
  { id: 'tech_company', incomePerHour: 12000, storageHours: 18 },
];

function buildCommand(name, description) {
  return new SlashCommandBuilder()
    .setName(name)
    .setDescription(description)
    .addSubcommand(sub =>
      sub.setName('overview')
        .setDescription('Show a full profile overview card')
        .addUserOption(opt => opt.setName('user').setDescription('User to view'))
    )
    .addSubcommand(sub =>
      sub.setName('economy')
        .setDescription('Show an economy profile card')
        .addUserOption(opt => opt.setName('user').setDescription('User to view'))
    )
    .addSubcommand(sub =>
      sub.setName('stocks')
        .setDescription('Show a stock portfolio card')
        .addUserOption(opt => opt.setName('user').setDescription('User to view'))
    )
    .addSubcommand(sub =>
      sub.setName('achievements')
        .setDescription('Show an achievement card')
        .addUserOption(opt => opt.setName('user').setDescription('User to view'))
    )
    .addSubcommand(sub =>
      sub.setName('businesses')
        .setDescription('Show a business portfolio card')
        .addUserOption(opt => opt.setName('user').setDescription('User to view'))
    );
}

function formatNumber(value) {
  return Math.floor(value || 0).toLocaleString();
}

function formatCompact(value) {
  const number = Math.floor(value || 0);
  if (Math.abs(number) >= 1000000000) return `${(number / 1000000000).toFixed(1)}B`;
  if (Math.abs(number) >= 1000000) return `${(number / 1000000).toFixed(1)}M`;
  if (Math.abs(number) >= 1000) return `${(number / 1000).toFixed(1)}K`;
  return number.toLocaleString();
}

function getJobName(jobId) {
  const jobs = {
    developer: 'Developer',
    doctor: 'Doctor',
    teacher: 'Teacher',
    chef: 'Chef',
    streamer: 'Streamer',
    police: 'Police Officer',
    miner: 'Miner',
    trader: 'Trader',
  };

  return jobs[jobId] || jobId || 'None';
}

async function getProfileData(interaction) {
  const target = interaction.options.getUser('user') ?? interaction.user;
  const guildId = interaction.guildId;

  const [levelUser, economy, portfolio, businessProfile, earnedRoles, userStats] = await Promise.all([
    User.findOne({ userId: target.id, guildId }),
    Economy.findOne({ userId: target.id, guildId }),
    Portfolio.findOne({ userId: target.id, guildId }),
    Business.findOne({ userId: target.id, guildId }),
    UserAchievementRole.find({ userId: target.id, guildId }).sort({ awardedAt: -1 }).limit(20),
    UserStats.findOne({ userId: target.id, guildId }),
  ]);

  const achievementRoleIds = earnedRoles.map(role => role.achievementRoleId);
  const achievementConfigs = achievementRoleIds.length
    ? await AchievementRole.find({ _id: { $in: achievementRoleIds } })
    : [];
  const achievementNamesById = new Map(achievementConfigs.map(role => [String(role._id), role.name]));

  const holdings = portfolio?.holdings || [];
  const stockSymbols = holdings.map(holding => holding.symbol);
  const stocks = stockSymbols.length
    ? await Stock.find({ guildId, symbol: { $in: stockSymbols } })
    : [];
  const stocksBySymbol = new Map(stocks.map(stock => [stock.symbol, stock]));

  let stockValue = 0;
  let stockCost = 0;
  const stockLines = holdings.map(holding => {
    const stock = stocksBySymbol.get(holding.symbol);
    const currentPrice = stock?.price || holding.avgBuyPrice || 0;
    const currentValue = currentPrice * holding.shares;
    const buyValue = (holding.avgBuyPrice || 0) * holding.shares;
    stockValue += currentValue;
    stockCost += buyValue;
    const profit = currentValue - buyValue;
    const sign = profit >= 0 ? '+' : '-';
    return `${holding.symbol} - ${formatNumber(holding.shares)} shares | ${sign}${formatNumber(Math.abs(profit))}`;
  });

  const businesses = businessProfile?.businesses || [];
  const businessLines = businesses.map(business => `${business.emoji || ''} ${business.name} - Level ${business.level}`.trim());
  const totalBusinessLevels = businesses.reduce((total, business) => total + (business.level || 0), 0);
  const businessIds = businesses.map(business => business.businessId);
  const businessTypes = businessIds.length
    ? await BusinessType.find({ guildId, businessId: { $in: businessIds } })
    : [];
  const businessTypesById = new Map([
    ...DEFAULT_BUSINESSES.map(type => [type.id, type]),
    ...businessTypes.map(type => [type.businessId, type]),
  ]);
  const hourlyIncome = businesses.reduce((total, business) => {
    const type = businessTypesById.get(business.businessId);
    const income = type?.incomePerHour || type?.income || 0;
    return total + (income * (business.level || 1));
  }, 0);
  const storageHours = businesses.reduce((total, business) => {
    const type = businessTypesById.get(business.businessId);
    return total + (type?.storageHours || type?.storage || 0);
  }, 0);

  const wallet = economy?.balance || 0;
  const bank = economy?.bank || 0;
  const netWorth = wallet + bank + stockValue;

  return {
    target,
    avatarUrl: target.displayAvatarURL({ size: 256 }),
    username: target.username,
    guildName: interaction.guild?.name || 'Server',
    level: levelUser?.level || 0,
    xp: levelUser?.xp || 0,
    totalXp: levelUser?.totalXp || 0,
    wallet,
    bank,
    netWorth,
    job: getJobName(economy?.job),
    inventory: (economy?.inventory || []).map(item => `${item.emoji || ''} ${item.name} x${item.quantity || 1}`.trim()),
    achievements: earnedRoles.map(role => achievementNamesById.get(String(role.achievementRoleId)) || `<@&${role.roleId}>`),
    achievementCount: earnedRoles.length,
    stockLines,
    stockCount: holdings.length,
    totalShares: holdings.reduce((total, holding) => total + (holding.shares || 0), 0),
    stockValue,
    stockProfit: stockValue - stockCost,
    businessLines,
    businessCount: businesses.length,
    totalBusinessLevels,
    hourlyIncome,
    storageHours,
    messages: userStats?.messages || 0,
    voiceMinutes: userStats?.voiceMinutes || 0,
    ticketsHelped: userStats?.ticketsHelped || 0,
  };
}

function buildCard(subcommand, data) {
  if (subcommand === 'economy') {
    return renderEconomyCard({
      username: data.username,
      avatarUrl: data.avatarUrl,
      wallet: data.wallet,
      bank: data.bank,
      netWorth: data.netWorth,
      job: data.job,
      inventory: data.inventory,
    });
  }

  if (subcommand === 'stocks') {
    return renderStocksCard({
      username: data.username,
      avatarUrl: data.avatarUrl,
      holdingCount: data.stockCount,
      totalShares: data.totalShares,
      stockValue: data.stockValue,
      profitText: `${data.stockProfit >= 0 ? '+' : '-'}${formatCompact(Math.abs(data.stockProfit))} coins`,
      profitColor: data.stockProfit >= 0 ? '#22c55e' : '#ef4444',
      holdings: data.stockLines,
    });
  }

  if (subcommand === 'achievements') {
    return renderAchievementsCard({
      username: data.username,
      avatarUrl: data.avatarUrl,
      count: data.achievementCount,
      achievements: data.achievements,
      messages: data.messages,
      voiceMinutes: data.voiceMinutes,
      ticketsHelped: data.ticketsHelped,
    });
  }

  if (subcommand === 'businesses') {
    return renderBusinessesCard({
      username: data.username,
      avatarUrl: data.avatarUrl,
      count: data.businessCount,
      totalLevels: data.totalBusinessLevels,
      businesses: data.businessLines,
      hourlyIncome: data.hourlyIncome,
      storageHours: data.storageHours,
    });
  }

  return renderOverviewCard({
    username: data.username,
    guildName: data.guildName,
    avatarUrl: data.avatarUrl,
    level: data.level,
    xp: data.xp,
    wallet: data.wallet,
    bank: data.bank,
    netWorth: data.netWorth,
    achievements: data.achievementCount,
    stockCount: data.stockCount,
    businessCount: data.businessCount,
  });
}

function withTimeout(promise, ms, label) {
  return Promise.race([
    promise,
    new Promise((_, reject) => {
      setTimeout(() => reject(new Error(`${label} timed out after ${ms / 1000}s`)), ms);
    }),
  ]);
}

function buildFallbackProfileText(subcommand, data) {
  const lines = [
    `**${data.username}'s ${subcommand} profile**`,
    `Level: **${formatNumber(data.level)}**`,
    `Wallet: **${formatNumber(data.wallet)} coins**`,
    `Bank: **${formatNumber(data.bank)} coins**`,
    `Net Worth: **${formatNumber(data.netWorth)} coins**`,
    `Achievements: **${formatNumber(data.achievementCount)}**`,
    `Stocks: **${formatNumber(data.stockCount)} holdings**`,
    `Businesses: **${formatNumber(data.businessCount)} owned**`,
  ];

  if (subcommand === 'economy') {
    lines.push(`Job: **${data.job}**`);
  }

  if (subcommand === 'stocks') {
    lines.push(`Stock Value: **${formatNumber(data.stockValue)} coins**`);
    lines.push(`Stock Profit/Loss: **${data.stockProfit >= 0 ? '+' : '-'}${formatNumber(Math.abs(data.stockProfit))} coins**`);
  }

  if (subcommand === 'businesses') {
    lines.push(`Business Income: **${formatNumber(data.hourlyIncome)} coins/hour**`);
  }

  return `${lines.join('\n')}\n\nCard image failed, so I sent the readable backup instead.`;
}

async function execute(interaction) {
  if (!interaction.deferred && !interaction.replied) {
    await interaction.deferReply();
  }

  const subcommand = interaction.options.getSubcommand();
  const data = await getProfileData(interaction);

  try {
    const image = await withTimeout(buildCard(subcommand, data), 12000, 'Profile card generation');
    const fileName = `${subcommand}-profile-${data.target.id}.png`;
    const attachment = new AttachmentBuilder(image, { name: fileName });
    return interaction.editReply({ files: [attachment] });
  } catch (err) {
    console.error('Profile card render failed:', err);
    return interaction.editReply({ content: buildFallbackProfileText(subcommand, data) });
  }
}

module.exports = [
  {
    data: buildCommand('profile', 'Generate profile cards'),
    execute,
    deferEarly: true,
  },
  {
    data: buildCommand('pf', 'Shortcut for /profile'),
    execute,
    deferEarly: true,
  },
];
