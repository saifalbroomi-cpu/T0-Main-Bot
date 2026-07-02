const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');
const Economy = require('../../models/Economy');
const GuildConfig = require('../../models/GuildConfig');
const { syncEconomyStats } = require('../../utils/achievementManager');

const STARTER_BALANCE = 2500;

const DEFAULT_ECONOMY_SETTINGS = {
  dailyMin: 1200,
  dailyMax: 2200,
  dailyCooldownHours: 24,
};

const SUBCOMMAND_MAP = {
  balance: 'balance',
  daily: 'daily',
  deposit: 'deposit',
  withdraw: 'withdraw',
  transfer: 'transfer',
  leaderboard: 'leaderboard',
};

const STRINGS = {
  en: {
    balanceTitle: username => `${username}'s Balance`,
    starterHint: 'New members now start with a better opening balance.',
    wallet: 'Wallet',
    bank: 'Bank',
    netWorth: 'Net Worth',
    dailyAlreadyClaimed: (hours, minutes) => `You already claimed your daily reward. Come back in **${hours}h ${minutes}m**.`,
    dailyTitle: 'Daily Reward',
    dailyClaimed: reward => `You claimed **🪙 ${reward.toLocaleString()}** coins.`,
    newBalance: 'Your New Balance',
    dailyFooter: 'Daily rewards are higher now to keep the economy moving.',
    notEnoughWallet: balance => `You only have **🪙 ${balance.toLocaleString()}** in your wallet.`,
    depositTitle: 'Deposit Successful',
    deposited: 'Deposited',
    withdrawTitle: 'Withdrawal Successful',
    withdrew: 'Withdrew',
    notEnoughBank: bank => `You only have **🪙 ${bank.toLocaleString()}** in your bank.`,
    noSelfTransfer: 'You cannot transfer coins to yourself.',
    noBotTransfer: 'You cannot transfer coins to a bot.',
    notEnoughTransfer: balance => `You only have **🪙 ${balance.toLocaleString()}** available.`,
    transferTitle: 'Transfer Complete',
    sentTo: 'Sent To',
    amount: 'Amount',
    balanceNow: 'Your Balance Now',
    noEconomyYet: 'No economy balances exist yet.',
    noRichMembersYet: 'No members have any money yet.',
    leaderboardTitle: guildName => `Richest Members in ${guildName}`,
    leaderboardFooter: 'Calculated from wallet + bank',
    coins: 'coins',
  },
};

async function getOrCreate(userId, guildId) {
  let user = await Economy.findOne({ userId, guildId });
  if (!user) {
    user = new Economy({ userId, guildId, balance: STARTER_BALANCE, bank: 0 });
    await user.save();
  }
  return user;
}

async function getEconomySettings(guildId) {
  const config = await GuildConfig.findOne({ guildId });
  return {
    ...DEFAULT_ECONOMY_SETTINGS,
    ...(config?.economySettings || {}),
  };
}

function buildEnglishCommand() {
  return new SlashCommandBuilder()
    .setName('economy')
    .setDescription('Economy commands')
    .addSubcommand(sub =>
      sub.setName('balance')
        .setDescription('Check your balance')
        .addUserOption(opt => opt.setName('user').setDescription('User to check'))
    )
    .addSubcommand(sub =>
      sub.setName('daily')
        .setDescription('Claim your daily coins')
    )
    .addSubcommand(sub =>
      sub.setName('deposit')
        .setDescription('Deposit coins to your bank')
        .addIntegerOption(opt => opt.setName('amount').setDescription('Amount to deposit').setRequired(true).setMinValue(1))
    )
    .addSubcommand(sub =>
      sub.setName('withdraw')
        .setDescription('Withdraw coins from your bank')
        .addIntegerOption(opt => opt.setName('amount').setDescription('Amount to withdraw').setRequired(true).setMinValue(1))
    )
    .addSubcommand(sub =>
      sub.setName('transfer')
        .setDescription('Transfer coins to another user')
        .addUserOption(opt => opt.setName('user').setDescription('User to transfer to').setRequired(true))
        .addIntegerOption(opt => opt.setName('amount').setDescription('Amount to transfer').setRequired(true).setMinValue(1))
    )
    .addSubcommand(sub =>
      sub.setName('leaderboard')
        .setDescription('Show the richest members')
    );
}

async function execute(interaction) {
  const strings = STRINGS.en;
  const sub = SUBCOMMAND_MAP[interaction.options.getSubcommand()] || interaction.options.getSubcommand();
  await interaction.deferReply();

  if (sub === 'balance') {
    const target = interaction.options.getUser('user') ?? interaction.user;
    const user = await getOrCreate(target.id, interaction.guildId);
    await syncEconomyStats(interaction.guild, target.id, interaction.channel);

    const embed = new EmbedBuilder()
      .setColor(0xf1c40f)
      .setTitle(`💰 ${strings.balanceTitle(target.username)}`)
      .setThumbnail(target.displayAvatarURL({ size: 256 }))
      .setDescription(target.id === interaction.user.id ? strings.starterHint : null)
      .addFields(
        { name: `👛 ${strings.wallet}`, value: `🪙 ${user.balance.toLocaleString()} ${strings.coins}`, inline: true },
        { name: `🏦 ${strings.bank}`, value: `🪙 ${user.bank.toLocaleString()} ${strings.coins}`, inline: true },
        { name: `💎 ${strings.netWorth}`, value: `🪙 ${(user.balance + user.bank).toLocaleString()} ${strings.coins}`, inline: true },
      )
      .setTimestamp();

    return interaction.editReply({ embeds: [embed] });
  }

  if (sub === 'daily') {
    const user = await getOrCreate(interaction.user.id, interaction.guildId);
    const settings = await getEconomySettings(interaction.guildId);
    const now = new Date();
    const lastDaily = user.lastDaily;
    const cooldown = Math.max(1, Number(settings.dailyCooldownHours) || DEFAULT_ECONOMY_SETTINGS.dailyCooldownHours) * 60 * 60 * 1000;

    if (lastDaily) {
      const diff = now - lastDaily;
      if (diff < cooldown) {
        const remaining = cooldown - diff;
        const hours = Math.floor(remaining / 3600000);
        const minutes = Math.floor((remaining % 3600000) / 60000);
        return interaction.editReply(`⏰ ${strings.dailyAlreadyClaimed(hours, minutes)}`);
      }
    }

    const dailyMin = Math.max(0, Number(settings.dailyMin) || DEFAULT_ECONOMY_SETTINGS.dailyMin);
    const dailyMax = Math.max(dailyMin, Number(settings.dailyMax) || DEFAULT_ECONOMY_SETTINGS.dailyMax);
    const reward = Math.floor(Math.random() * (dailyMax - dailyMin + 1)) + dailyMin;
    user.balance += reward;
    user.lastDaily = now;
    await user.save();
    await syncEconomyStats(interaction.guild, interaction.user.id, interaction.channel);

    const embed = new EmbedBuilder()
      .setColor(0x2ecc71)
      .setTitle(`🎁 ${strings.dailyTitle}`)
      .setDescription(strings.dailyClaimed(reward))
      .addFields(
        { name: `👛 ${strings.newBalance}`, value: `🪙 ${user.balance.toLocaleString()} ${strings.coins}`, inline: true },
      )
      .setFooter({ text: strings.dailyFooter })
      .setTimestamp();

    return interaction.editReply({ embeds: [embed] });
  }

  if (sub === 'deposit') {
    const amount = interaction.options.getInteger('amount');
    const user = await getOrCreate(interaction.user.id, interaction.guildId);

    if (user.balance < amount) {
      return interaction.editReply(`❌ ${strings.notEnoughWallet(user.balance)}`);
    }

    user.balance -= amount;
    user.bank += amount;
    await user.save();
    await syncEconomyStats(interaction.guild, interaction.user.id, interaction.channel);

    const embed = new EmbedBuilder()
      .setColor(0x3498db)
      .setTitle(`🏦 ${strings.depositTitle}`)
      .addFields(
        { name: `📥 ${strings.deposited}`, value: `🪙 ${amount.toLocaleString()} ${strings.coins}`, inline: true },
        { name: `👛 ${strings.wallet}`, value: `🪙 ${user.balance.toLocaleString()} ${strings.coins}`, inline: true },
        { name: `🏦 ${strings.bank}`, value: `🪙 ${user.bank.toLocaleString()} ${strings.coins}`, inline: true },
      )
      .setTimestamp();

    return interaction.editReply({ embeds: [embed] });
  }

  if (sub === 'withdraw') {
    const amount = interaction.options.getInteger('amount');
    const user = await getOrCreate(interaction.user.id, interaction.guildId);

    if (user.bank < amount) {
      return interaction.editReply(`❌ ${strings.notEnoughBank(user.bank)}`);
    }

    user.bank -= amount;
    user.balance += amount;
    await user.save();
    await syncEconomyStats(interaction.guild, interaction.user.id, interaction.channel);

    const embed = new EmbedBuilder()
      .setColor(0x3498db)
      .setTitle(`🏦 ${strings.withdrawTitle}`)
      .addFields(
        { name: `📤 ${strings.withdrew}`, value: `🪙 ${amount.toLocaleString()} ${strings.coins}`, inline: true },
        { name: `👛 ${strings.wallet}`, value: `🪙 ${user.balance.toLocaleString()} ${strings.coins}`, inline: true },
        { name: `🏦 ${strings.bank}`, value: `🪙 ${user.bank.toLocaleString()} ${strings.coins}`, inline: true },
      )
      .setTimestamp();

    return interaction.editReply({ embeds: [embed] });
  }

  if (sub === 'transfer') {
    const target = interaction.options.getUser('user');
    const amount = interaction.options.getInteger('amount');

    if (target.id === interaction.user.id) {
      return interaction.editReply(`❌ ${strings.noSelfTransfer}`);
    }

    if (target.bot) {
      return interaction.editReply(`❌ ${strings.noBotTransfer}`);
    }

    const sender = await getOrCreate(interaction.user.id, interaction.guildId);
    const receiver = await getOrCreate(target.id, interaction.guildId);

    if (sender.balance < amount) {
      return interaction.editReply(`❌ ${strings.notEnoughTransfer(sender.balance)}`);
    }

    sender.balance -= amount;
    receiver.balance += amount;
    await sender.save();
    await receiver.save();
    await syncEconomyStats(interaction.guild, interaction.user.id, interaction.channel);
    await syncEconomyStats(interaction.guild, target.id, interaction.channel);

    const embed = new EmbedBuilder()
      .setColor(0x2ecc71)
      .setTitle(`💸 ${strings.transferTitle}`)
      .addFields(
        { name: `📤 ${strings.sentTo}`, value: `${target}`, inline: true },
        { name: `💰 ${strings.amount}`, value: `🪙 ${amount.toLocaleString()} ${strings.coins}`, inline: true },
        { name: `👛 ${strings.balanceNow}`, value: `🪙 ${sender.balance.toLocaleString()} ${strings.coins}`, inline: true },
      )
      .setTimestamp();

    return interaction.editReply({ embeds: [embed] });
  }

  if (sub === 'leaderboard') {
    const economyUsers = await Economy.find({ guildId: interaction.guildId });
    if (!economyUsers.length) {
      return interaction.editReply(`❌ ${strings.noEconomyYet}`);
    }

    const MEDALS = ['🥇', '🥈', '🥉'];
    const leaderboardEntries = [];

    for (const userEconomy of economyUsers) {
      const member = await interaction.guild.members.fetch(userEconomy.userId).catch(() => null);
      if (!member || member.user.bot) continue;

      const netWorth = (userEconomy.balance || 0) + (userEconomy.bank || 0);
      if (netWorth <= 0) continue;

      leaderboardEntries.push({
        name: member.displayName || member.user.username,
        netWorth,
      });
    }

    leaderboardEntries.sort((a, b) => b.netWorth - a.netWorth);
    if (!leaderboardEntries.length) {
      return interaction.editReply(`❌ ${strings.noRichMembersYet}`);
    }

    const description = leaderboardEntries
      .slice(0, 10)
      .map((entry, i) => {
        const medal = MEDALS[i] ?? `#${i + 1}`;
        return `${medal} **${entry.name}** — 🪙 ${entry.netWorth.toLocaleString()} ${strings.coins}`;
      });

    const embed = new EmbedBuilder()
      .setColor(0xf1c40f)
      .setTitle(`💰 ${strings.leaderboardTitle(interaction.guild.name)}`)
      .setDescription(description.join('\n\n'))
      .setFooter({ text: strings.leaderboardFooter })
      .setTimestamp();

    return interaction.editReply({ embeds: [embed] });
  }
}

module.exports = [
  { data: buildEnglishCommand(), execute },
];
