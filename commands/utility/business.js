const { SlashCommandBuilder, EmbedBuilder, PermissionFlagsBits } = require('discord.js');
const Business = require('../../models/Business');
const BusinessType = require('../../models/BusinessType');
const Economy = require('../../models/Economy');
const { syncEconomyStats } = require('../../utils/achievementManager');

const DEFAULT_BUSINESSES = [
  { id: 'cafe', name: 'Cafe', emoji: '☕', price: 10000, incomePerHour: 500, storageHours: 12, description: 'A small cafe with steady local customers.', isDefault: true },
  { id: 'gym', name: 'Gym', emoji: '🏋️', price: 30000, incomePerHour: 1300, storageHours: 14, description: 'Memberships, trainers, and daily subscriptions.', isDefault: true },
  { id: 'restaurant', name: 'Restaurant', emoji: '🍽️', price: 75000, incomePerHour: 3500, storageHours: 16, description: 'A busy restaurant with higher income and higher upkeep.', isDefault: true },
  { id: 'tech_company', name: 'Tech Company', emoji: '💻', price: 250000, incomePerHour: 12000, storageHours: 18, description: 'A software company with the strongest passive income.', isDefault: true },
];

function normalizeBusinessId(value) {
  return value.toLowerCase().trim().replace(/\s+/g, '_');
}

function getDefaultBusiness(businessId) {
  return DEFAULT_BUSINESSES.find(business => business.id === businessId);
}

async function getAllBusinesses(guildId) {
  const customBusinesses = await BusinessType.find({ guildId }).sort({ price: 1 });
  const customById = new Map(customBusinesses.map(business => [business.businessId, business]));

  const defaultBusinesses = DEFAULT_BUSINESSES.map(defaultBusiness => {
    const override = customById.get(defaultBusiness.id);
    if (!override) return defaultBusiness;

    return {
      id: override.businessId,
      name: override.name,
      emoji: override.emoji,
      price: override.price,
      incomePerHour: override.incomePerHour,
      storageHours: override.storageHours,
      description: override.description,
      isDefault: true,
      isOverridden: true,
    };
  });

  const customOnly = customBusinesses
    .filter(business => !getDefaultBusiness(business.businessId))
    .map(business => ({
      id: business.businessId,
      name: business.name,
      emoji: business.emoji,
      price: business.price,
      incomePerHour: business.incomePerHour,
      storageHours: business.storageHours,
      description: business.description,
      isDefault: false,
    }));

  return [...defaultBusinesses, ...customOnly];
}

async function getBusinessInfo(guildId, businessId) {
  const normalizedId = normalizeBusinessId(businessId);
  const businesses = await getAllBusinesses(guildId);
  return businesses.find(business => business.id === normalizedId);
}

function getIncomePerHour(info, level) {
  return Math.floor(info.incomePerHour * (1 + (level - 1) * 0.35));
}

function getStorageHours(info, level) {
  return info.storageHours + (level - 1) * 2;
}

function getUpgradeCost(info, level) {
  return Math.floor(info.price * Math.pow(1.65, level) * 0.65);
}

function getBusinessValue(info, level) {
  let value = info.price;
  for (let currentLevel = 1; currentLevel < level; currentLevel++) {
    value += getUpgradeCost(info, currentLevel);
  }
  return value;
}

function getCollectable(owned, info) {
  if (!info) return { amount: 0, capped: false };

  const elapsedHours = Math.max(0, (Date.now() - owned.lastCollected.getTime()) / 3600000);
  const storageHours = getStorageHours(info, owned.level);
  const countedHours = Math.min(elapsedHours, storageHours);

  return {
    amount: Math.floor(countedHours * getIncomePerHour(info, owned.level)),
    capped: elapsedHours >= storageHours,
  };
}

async function getOrCreateEconomy(userId, guildId) {
  let economy = await Economy.findOne({ userId, guildId });
  if (!economy) {
    economy = new Economy({ userId, guildId });
    await economy.save();
  }
  return economy;
}

async function getOrCreatePortfolio(userId, guildId) {
  let portfolio = await Business.findOne({ userId, guildId });
  if (!portfolio) {
    portfolio = new Business({ userId, guildId, businesses: [] });
    await portfolio.save();
  }
  return portfolio;
}

function requireManageGuild(interaction) {
  return interaction.member.permissions.has(PermissionFlagsBits.ManageGuild);
}

function addPublicSubcommands(command) {
  return command
    .addSubcommand(sub => sub.setName('list').setDescription('View businesses you can buy'))
    .addSubcommand(sub =>
      sub.setName('buy')
        .setDescription('Buy a business')
        .addStringOption(opt => opt.setName('business').setDescription('Business ID from /business list').setRequired(true))
    )
    .addSubcommand(sub => sub.setName('collect').setDescription('Collect passive income from your businesses'))
    .addSubcommand(sub =>
      sub.setName('upgrade')
        .setDescription('Upgrade one of your businesses')
        .addStringOption(opt => opt.setName('business').setDescription('Business ID from /business portfolio').setRequired(true))
    )
    .addSubcommand(sub =>
      sub.setName('portfolio')
        .setDescription('View your business portfolio')
        .addUserOption(opt => opt.setName('user').setDescription('User to check'))
    )
    .addSubcommand(sub => sub.setName('leaderboard').setDescription('Show the top business owners'));
}

function addAdminSubcommands(command) {
  return command
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addSubcommand(sub =>
      sub.setName('create')
        .setDescription('Create a custom business')
        .addStringOption(opt => opt.setName('id').setDescription('Short ID, like cinema or car_wash').setRequired(true))
        .addStringOption(opt => opt.setName('name').setDescription('Business name').setRequired(true))
        .addIntegerOption(opt => opt.setName('price').setDescription('Purchase price').setRequired(true).setMinValue(1))
        .addIntegerOption(opt => opt.setName('income').setDescription('Coins earned per hour').setRequired(true).setMinValue(1))
        .addIntegerOption(opt => opt.setName('storage').setDescription('Income storage hours before it caps').setRequired(true).setMinValue(1).setMaxValue(168))
        .addStringOption(opt => opt.setName('emoji').setDescription('Business emoji'))
        .addStringOption(opt => opt.setName('description').setDescription('Short description'))
    )
    .addSubcommand(sub =>
      sub.setName('edit')
        .setDescription('Edit a business price or stats')
        .addStringOption(opt => opt.setName('id').setDescription('Business ID to edit, including defaults like cafe').setRequired(true))
        .addIntegerOption(opt => opt.setName('price').setDescription('New purchase price').setMinValue(1))
        .addIntegerOption(opt => opt.setName('income').setDescription('New coins earned per hour').setMinValue(1))
        .addIntegerOption(opt => opt.setName('storage').setDescription('New income storage hours').setMinValue(1).setMaxValue(168))
        .addStringOption(opt => opt.setName('name').setDescription('New business name'))
        .addStringOption(opt => opt.setName('emoji').setDescription('New business emoji'))
        .addStringOption(opt => opt.setName('description').setDescription('New short description'))
    )
    .addSubcommand(sub =>
      sub.setName('delete')
        .setDescription('Delete a custom business or reset a default override')
        .addStringOption(opt => opt.setName('id').setDescription('Business ID to delete or reset').setRequired(true))
    );
}

function buildPublicCommand(name, description) {
  return addPublicSubcommands(new SlashCommandBuilder().setName(name).setDescription(description));
}

function buildAdminCommand(name, description) {
  return addAdminSubcommands(new SlashCommandBuilder().setName(name).setDescription(description));
}

async function handleList(interaction) {
  const businesses = await getAllBusinesses(interaction.guildId);
  const embed = new EmbedBuilder()
    .setColor(0x2ecc71)
    .setTitle('🏦 Businesses For Sale')
    .setDescription('Use the shown ID with `/business buy`.')
    .setTimestamp();

  for (const business of businesses) {
    embed.addFields({
      name: `${business.emoji} ${business.name}`,
      value: [
        `ID: \`${business.id}\``,
        business.description,
        `Price: 🪙 ${business.price.toLocaleString()}`,
        `Income: 🪙 ${business.incomePerHour.toLocaleString()}/hour`,
        `Storage: ${business.storageHours} hours`,
      ].join('\n'),
      inline: true,
    });
  }

  return interaction.editReply({ embeds: [embed] });
}

async function handleCreate(interaction) {
  if (!requireManageGuild(interaction)) return interaction.editReply('❌ You need Manage Server permission.');

  const businessId = normalizeBusinessId(interaction.options.getString('id'));
  const name = interaction.options.getString('name');
  const price = interaction.options.getInteger('price');
  const incomePerHour = interaction.options.getInteger('income');
  const storageHours = interaction.options.getInteger('storage');
  const emoji = interaction.options.getString('emoji') ?? '🏦';
  const description = interaction.options.getString('description') ?? 'A custom server business.';

  if (!/^[a-z0-9_]{2,32}$/.test(businessId)) {
    return interaction.editReply('❌ Business ID must be 2-32 characters and only use lowercase letters, numbers, and underscores.');
  }

  if (getDefaultBusiness(businessId)) {
    return interaction.editReply('❌ That ID is used by a default business. Use `/businessadmin edit` to change it.');
  }

  await BusinessType.findOneAndUpdate(
    { guildId: interaction.guildId, businessId },
    { name, emoji, price, incomePerHour, storageHours, description, createdBy: interaction.user.id },
    { upsert: true, new: true }
  );

  return interaction.editReply(`✅ Saved business **${emoji} ${name}** with ID \`${businessId}\`.`);
}

async function handleEdit(interaction) {
  if (!requireManageGuild(interaction)) return interaction.editReply('❌ You need Manage Server permission.');

  const businessId = normalizeBusinessId(interaction.options.getString('id'));
  const defaultBusiness = getDefaultBusiness(businessId);
  let business = await BusinessType.findOne({ guildId: interaction.guildId, businessId });

  if (!business && !defaultBusiness) return interaction.editReply('❌ Business not found. Use `/business list` to see business IDs.');

  if (!business && defaultBusiness) {
    business = new BusinessType({
      guildId: interaction.guildId,
      businessId,
      name: defaultBusiness.name,
      emoji: defaultBusiness.emoji,
      price: defaultBusiness.price,
      incomePerHour: defaultBusiness.incomePerHour,
      storageHours: defaultBusiness.storageHours,
      description: defaultBusiness.description,
      createdBy: interaction.user.id,
    });
  }

  const updates = {
    name: interaction.options.getString('name'),
    emoji: interaction.options.getString('emoji'),
    description: interaction.options.getString('description'),
    price: interaction.options.getInteger('price'),
    incomePerHour: interaction.options.getInteger('income'),
    storageHours: interaction.options.getInteger('storage'),
  };

  for (const [key, value] of Object.entries(updates)) {
    if (value !== null && value !== undefined) business[key] = value;
  }

  await business.save();

  const embed = new EmbedBuilder()
    .setColor(0x5865f2)
    .setTitle('✅ Business Updated')
    .setDescription(`Updated **${business.emoji} ${business.name}**.`)
    .addFields(
      { name: 'ID', value: `\`${business.businessId}\``, inline: true },
      { name: 'Price', value: `🪙 ${business.price.toLocaleString()}`, inline: true },
      { name: 'Income', value: `🪙 ${business.incomePerHour.toLocaleString()}/hour`, inline: true },
      { name: 'Storage', value: `${business.storageHours} hours`, inline: true },
    )
    .setTimestamp();

  return interaction.editReply({ embeds: [embed] });
}

async function handleDelete(interaction) {
  if (!requireManageGuild(interaction)) return interaction.editReply('❌ You need Manage Server permission.');

  const businessId = normalizeBusinessId(interaction.options.getString('id'));
  const defaultBusiness = getDefaultBusiness(businessId);
  const deleted = await BusinessType.findOneAndDelete({ guildId: interaction.guildId, businessId });

  if (defaultBusiness) {
    if (!deleted) return interaction.editReply(`✅ **${defaultBusiness.emoji} ${defaultBusiness.name}** is already using default settings.`);
    return interaction.editReply(`✅ Reset **${defaultBusiness.emoji} ${defaultBusiness.name}** back to default settings.`);
  }

  if (!deleted) return interaction.editReply('❌ Custom business not found.');
  return interaction.editReply(`✅ Deleted custom business **${deleted.emoji} ${deleted.name}**.`);
}

async function handleBuy(interaction) {
  const businessId = normalizeBusinessId(interaction.options.getString('business'));
  const info = await getBusinessInfo(interaction.guildId, businessId);
  if (!info) return interaction.editReply('❌ Business not found. Use `/business list` to see business IDs.');

  const economy = await getOrCreateEconomy(interaction.user.id, interaction.guildId);
  const portfolio = await getOrCreatePortfolio(interaction.user.id, interaction.guildId);

  if (portfolio.businesses.some(business => business.businessId === businessId)) {
    return interaction.editReply(`❌ You already own a **${info.emoji} ${info.name}**.`);
  }

  if (economy.balance < info.price) {
    return interaction.editReply(`❌ You need 🪙 **${info.price.toLocaleString()}** coins, but you only have 🪙 **${economy.balance.toLocaleString()}**.`);
  }

  economy.balance -= info.price;
  portfolio.businesses.push({ businessId: info.id, name: info.name, emoji: info.emoji, level: 1, purchasedAt: new Date(), lastCollected: new Date() });

  await economy.save();
  await portfolio.save();
  await syncEconomyStats(interaction.guild, interaction.user.id, interaction.channel);

  const embed = new EmbedBuilder()
    .setColor(0x2ecc71)
    .setTitle(`${info.emoji} Business Purchased!`)
    .setDescription(`You bought **${info.name}**.`)
    .addFields(
      { name: 'Price', value: `🪙 ${info.price.toLocaleString()}`, inline: true },
      { name: 'Income', value: `🪙 ${info.incomePerHour.toLocaleString()}/hour`, inline: true },
      { name: 'Wallet', value: `🪙 ${economy.balance.toLocaleString()}`, inline: true },
    )
    .setFooter({ text: 'Use /business collect to collect passive income.' })
    .setTimestamp();

  return interaction.editReply({ embeds: [embed] });
}

async function handleCollect(interaction) {
  const businesses = await getAllBusinesses(interaction.guildId);
  const portfolio = await getOrCreatePortfolio(interaction.user.id, interaction.guildId);
  if (!portfolio.businesses.length) return interaction.editReply('❌ You do not own any businesses yet. Use `/business list` first.');

  let total = 0;
  const lines = [];

  for (const owned of portfolio.businesses) {
    const info = businesses.find(business => business.id === owned.businessId);
    if (!info) continue;

    const collectable = getCollectable(owned, info);
    total += collectable.amount;
    owned.lastCollected = new Date();
    lines.push(`${info.emoji} **${info.name}** Lvl ${owned.level}: 🪙 ${collectable.amount.toLocaleString()}${collectable.capped ? ' (storage full)' : ''}`);
  }

  if (total <= 0) return interaction.editReply('⏰ Your businesses have not generated income yet. Try again later.');

  const economy = await getOrCreateEconomy(interaction.user.id, interaction.guildId);
  economy.balance += total;

  await economy.save();
  await portfolio.save();
  await syncEconomyStats(interaction.guild, interaction.user.id, interaction.channel);

  const embed = new EmbedBuilder()
    .setColor(0xf1c40f)
    .setTitle('🏦 Business Income Collected')
    .setDescription(lines.join('\n'))
    .addFields(
      { name: 'Total Collected', value: `🪙 ${total.toLocaleString()}`, inline: true },
      { name: 'New Wallet', value: `🪙 ${economy.balance.toLocaleString()}`, inline: true },
    )
    .setTimestamp();

  return interaction.editReply({ embeds: [embed] });
}

async function handleUpgrade(interaction) {
  const businessId = normalizeBusinessId(interaction.options.getString('business'));
  const info = await getBusinessInfo(interaction.guildId, businessId);
  const portfolio = await getOrCreatePortfolio(interaction.user.id, interaction.guildId);
  const owned = portfolio.businesses.find(business => business.businessId === businessId);

  if (!info || !owned) return interaction.editReply('❌ You do not own that business. Use `/business portfolio` to see your business IDs.');

  const cost = getUpgradeCost(info, owned.level);
  const economy = await getOrCreateEconomy(interaction.user.id, interaction.guildId);
  if (economy.balance < cost) return interaction.editReply(`❌ Upgrade costs 🪙 **${cost.toLocaleString()}**, but you only have 🪙 **${economy.balance.toLocaleString()}**.`);

  economy.balance -= cost;
  owned.level += 1;

  await economy.save();
  await portfolio.save();
  await syncEconomyStats(interaction.guild, interaction.user.id, interaction.channel);

  const embed = new EmbedBuilder()
    .setColor(0x5865f2)
    .setTitle(`${info.emoji} Business Upgraded!`)
    .setDescription(`**${info.name}** is now level **${owned.level}**.`)
    .addFields(
      { name: 'Upgrade Cost', value: `🪙 ${cost.toLocaleString()}`, inline: true },
      { name: 'New Income', value: `🪙 ${getIncomePerHour(info, owned.level).toLocaleString()}/hour`, inline: true },
      { name: 'New Storage', value: `${getStorageHours(info, owned.level)} hours`, inline: true },
    )
    .setTimestamp();

  return interaction.editReply({ embeds: [embed] });
}

async function handlePortfolio(interaction) {
  const businesses = await getAllBusinesses(interaction.guildId);
  const target = interaction.options.getUser('user') ?? interaction.user;
  const portfolio = await getOrCreatePortfolio(target.id, interaction.guildId);

  if (!portfolio.businesses.length) return interaction.editReply(`❌ **${target.username}** does not own any businesses yet.`);

  let totalValue = 0;
  let totalIncome = 0;
  const fields = [];

  for (const owned of portfolio.businesses) {
    const info = businesses.find(business => business.id === owned.businessId);
    if (!info) continue;

    const value = getBusinessValue(info, owned.level);
    const income = getIncomePerHour(info, owned.level);
    const collectable = getCollectable(owned, info);
    totalValue += value;
    totalIncome += income;

    fields.push({
      name: `${info.emoji} ${info.name} - Level ${owned.level}`,
      value: [
        `ID: \`${info.id}\``,
        `Income: 🪙 ${income.toLocaleString()}/hour`,
        `Ready: 🪙 ${collectable.amount.toLocaleString()}`,
        `Value: 🪙 ${value.toLocaleString()} | Next upgrade: 🪙 ${getUpgradeCost(info, owned.level).toLocaleString()}`,
      ].join('\n'),
      inline: false,
    });
  }

  const embed = new EmbedBuilder()
    .setColor(0x5865f2)
    .setTitle(`🏦 ${target.username}'s Businesses`)
    .setThumbnail(target.displayAvatarURL({ size: 256 }))
    .addFields(fields)
    .addFields(
      { name: 'Total Value', value: `🪙 ${totalValue.toLocaleString()}`, inline: true },
      { name: 'Total Income', value: `🪙 ${totalIncome.toLocaleString()}/hour`, inline: true },
    )
    .setTimestamp();

  return interaction.editReply({ embeds: [embed] });
}

async function handleLeaderboard(interaction) {
  const businesses = await getAllBusinesses(interaction.guildId);
  const portfolios = await Business.find({ guildId: interaction.guildId });
  const ranked = portfolios
    .map(portfolio => ({
      userId: portfolio.userId,
      count: portfolio.businesses.length,
      value: portfolio.businesses.reduce((total, owned) => {
        const info = businesses.find(business => business.id === owned.businessId);
        return info ? total + getBusinessValue(info, owned.level) : total;
      }, 0),
    }))
    .filter(row => row.value > 0)
    .sort((a, b) => b.value - a.value)
    .slice(0, 10);

  if (!ranked.length) return interaction.editReply('❌ No one owns businesses yet.');

  const lines = await Promise.all(ranked.map(async (row, index) => {
    const member = await interaction.guild.members.fetch(row.userId).catch(() => null);
    return `#${index + 1} **${member?.user?.username ?? 'Unknown'}** - 🪙 ${row.value.toLocaleString()} value (${row.count} businesses)`;
  }));

  const embed = new EmbedBuilder()
    .setColor(0xf1c40f)
    .setTitle('🏦 Business Leaderboard')
    .setDescription(lines.join('\n'))
    .setTimestamp();

  return interaction.editReply({ embeds: [embed] });
}

async function execute(interaction) {
  const sub = interaction.options.getSubcommand();
  await interaction.deferReply({ ephemeral: ['create', 'edit', 'delete'].includes(sub) });

  if (sub === 'list') return handleList(interaction);
  if (sub === 'create') return handleCreate(interaction);
  if (sub === 'edit') return handleEdit(interaction);
  if (sub === 'delete') return handleDelete(interaction);
  if (sub === 'buy') return handleBuy(interaction);
  if (sub === 'collect') return handleCollect(interaction);
  if (sub === 'upgrade') return handleUpgrade(interaction);
  if (sub === 'portfolio') return handlePortfolio(interaction);
  if (sub === 'leaderboard') return handleLeaderboard(interaction);
}

module.exports = [
  { data: buildPublicCommand('business', 'Buy and manage passive income businesses'), execute },
  { data: buildPublicCommand('biz', 'Shortcut for /business'), execute },
  { data: buildAdminCommand('businessadmin', 'Manage server businesses'), execute },
  { data: buildAdminCommand('ba', 'Shortcut for /businessadmin'), execute },
];
