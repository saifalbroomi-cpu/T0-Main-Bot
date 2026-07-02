const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');
const Economy = require('../../models/Economy');

const INVESTMENTS = [
  {
    id: 'crypto',
    name: 'Cryptocurrency',
    emoji: '₿',
    minAmount: 500,
    returnRate: { min: -0.5, max: 2.0 },
    duration: 3600000 * 24,
    description: 'High risk, high reward. Could double or crash!',
    risk: '🔴 Very High',
  },
  {
    id: 'stocks',
    name: 'Stock Market',
    emoji: '📈',
    minAmount: 300,
    returnRate: { min: -0.2, max: 0.8 },
    duration: 3600000 * 12,
    description: 'Moderate risk with decent returns.',
    risk: '🟡 Medium',
  },
  {
    id: 'realestate',
    name: 'Real Estate',
    emoji: '🏠',
    minAmount: 1000,
    returnRate: { min: 0.05, max: 0.3 },
    duration: 3600000 * 48,
    description: 'Slow but stable returns. Almost never loses.',
    risk: '🟢 Low',
  },
  {
    id: 'gold',
    name: 'Gold',
    emoji: '🥇',
    minAmount: 200,
    returnRate: { min: 0.02, max: 0.15 },
    duration: 3600000 * 6,
    description: 'Safe investment with small steady gains.',
    risk: '🟢 Very Low',
  },
  {
    id: 'startup',
    name: 'Startup Company',
    emoji: '🚀',
    minAmount: 800,
    returnRate: { min: -0.8, max: 5.0 },
    duration: 3600000 * 36,
    description: 'Gamble on the next big thing. Boom or bust!',
    risk: '🔴 Extreme',
  },
];

async function getOrCreate(userId, guildId) {
  let user = await Economy.findOne({ userId, guildId });
  if (!user) {
    user = new Economy({ userId, guildId });
    await user.save();
  }
  return user;
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName('invest')
    .setDescription('Investment system')
    .addSubcommand(sub =>
      sub.setName('options')
        .setDescription('View all investment options')
    )
    .addSubcommand(sub =>
      sub.setName('buy')
        .setDescription('Make an investment')
        .addStringOption(opt =>
          opt.setName('type')
            .setDescription('Type of investment')
            .setRequired(true)
            .addChoices(...INVESTMENTS.map(i => ({ name: `${i.emoji} ${i.name}`, value: i.id })))
        )
        .addIntegerOption(opt =>
          opt.setName('amount')
            .setDescription('Amount of coins to invest')
            .setRequired(true)
            .setMinValue(1)
        )
    )
    .addSubcommand(sub =>
      sub.setName('portfolio')
        .setDescription('View your current investments')
    )
    .addSubcommand(sub =>
      sub.setName('collect')
        .setDescription('Collect your matured investments')
    ),

  async execute(interaction) {
    const sub = interaction.options.getSubcommand();
    await interaction.deferReply();

    if (sub === 'options') {
      const embed = new EmbedBuilder()
        .setColor(0x2ecc71)
        .setTitle('📈 Investment Options')
        .setDescription('Invest your coins and watch them grow! Use `/invest buy` to invest.')
        .addFields(
          INVESTMENTS.map(inv => ({
            name: `${inv.emoji} ${inv.name}`,
            value: [
              `${inv.description}`,
              `💰 **Min:** ${inv.minAmount.toLocaleString()} coins`,
              `📊 **Return:** ${(inv.returnRate.min * 100).toFixed(0)}% to +${(inv.returnRate.max * 100).toFixed(0)}%`,
              `⏰ **Duration:** ${inv.duration / 3600000}h`,
              `⚠️ **Risk:** ${inv.risk}`,
            ].join('\n'),
            inline: true,
          }))
        )
        .setFooter({ text: 'Higher risk = higher potential reward!' })
        .setTimestamp();

      return interaction.editReply({ embeds: [embed] });
    }

    if (sub === 'buy') {
      const typeId = interaction.options.getString('type');
      const amount = interaction.options.getInteger('amount');
      const inv = INVESTMENTS.find(i => i.id === typeId);
      const user = await getOrCreate(interaction.user.id, interaction.guildId);

      if (amount < inv.minAmount) {
        return interaction.editReply(`❌ Minimum investment for **${inv.emoji} ${inv.name}** is 🪙 **${inv.minAmount.toLocaleString()}** coins!`);
      }

      if (user.balance < amount) {
        return interaction.editReply(`❌ You only have 🪙 **${user.balance.toLocaleString()}** coins in your wallet!`);
      }

      // Calculate return rate (random between min and max)
      const returnRate = inv.returnRate.min + Math.random() * (inv.returnRate.max - inv.returnRate.min);
      const maturesAt = new Date(Date.now() + inv.duration);

      user.balance -= amount;
      user.investments.push({
        name: inv.name,
        amount,
        returnRate,
        investedAt: new Date(),
        maturesAt,
      });
      await user.save();

      const embed = new EmbedBuilder()
        .setColor(0x2ecc71)
        .setTitle(`${inv.emoji} Investment Made!`)
        .setDescription(`You invested in **${inv.name}**!`)
        .addFields(
          { name: '💰 Invested', value: `🪙 ${amount.toLocaleString()} coins`, inline: true },
          { name: '⏰ Matures', value: `<t:${Math.floor(maturesAt.getTime() / 1000)}:R>`, inline: true },
          { name: '📊 Risk', value: inv.risk, inline: true },
          { name: '👛 Remaining Balance', value: `🪙 ${user.balance.toLocaleString()} coins`, inline: true },
        )
        .setFooter({ text: 'Use /invest collect when it matures!' })
        .setTimestamp();

      return interaction.editReply({ embeds: [embed] });
    }

    if (sub === 'portfolio') {
      const user = await getOrCreate(interaction.user.id, interaction.guildId);

      if (!user.investments.length) {
        return interaction.editReply('❌ You have no active investments! Use `/invest buy` to start investing.');
      }

      const now = Date.now();
      const fields = user.investments.map((inv, i) => {
        const matured = now >= inv.maturesAt.getTime();
        const expectedReturn = Math.floor(inv.amount * (1 + inv.returnRate));
        const profit = expectedReturn - inv.amount;
        const profitText = profit >= 0 ? `+🪙 ${profit.toLocaleString()}` : `-🪙 ${Math.abs(profit).toLocaleString()}`;

        return {
          name: `${i + 1}. ${inv.name} ${matured ? '✅ READY' : '⏳'}`,
          value: [
            `💰 Invested: 🪙 ${inv.amount.toLocaleString()}`,
            `📊 Expected: 🪙 ${expectedReturn.toLocaleString()} (${profitText})`,
            matured ? '✅ **Ready to collect!**' : `⏰ Matures: <t:${Math.floor(inv.maturesAt.getTime() / 1000)}:R>`,
          ].join('\n'),
          inline: false,
        };
      });

      const embed = new EmbedBuilder()
        .setColor(0x5865f2)
        .setTitle('📊 Your Investment Portfolio')
        .addFields(fields)
        .setFooter({ text: 'Use /invest collect to collect matured investments!' })
        .setTimestamp();

      return interaction.editReply({ embeds: [embed] });
    }

    if (sub === 'collect') {
      const user = await getOrCreate(interaction.user.id, interaction.guildId);
      const now = Date.now();

      const matured = user.investments.filter(inv => now >= inv.maturesAt.getTime());

      if (!matured.length) {
        return interaction.editReply('❌ No investments are ready to collect yet! Check `/invest portfolio` for timers.');
      }

      let totalCollected = 0;
      let totalInvested = 0;
      const results = [];

      for (const inv of matured) {
        const returnAmount = Math.floor(inv.amount * (1 + inv.returnRate));
        totalCollected += returnAmount;
        totalInvested += inv.amount;
        const profit = returnAmount - inv.amount;

        results.push(`${profit >= 0 ? '📈' : '📉'} **${inv.name}**: 🪙 ${inv.amount.toLocaleString()} → 🪙 ${returnAmount.toLocaleString()} (${profit >= 0 ? '+' : ''}${profit.toLocaleString()})`);
      }

      // Remove matured investments
      user.investments = user.investments.filter(inv => now < inv.maturesAt.getTime());
      user.balance += totalCollected;
      await user.save();

      const totalProfit = totalCollected - totalInvested;

      const embed = new EmbedBuilder()
        .setColor(totalProfit >= 0 ? 0x2ecc71 : 0xe74c3c)
        .setTitle(`📈 Investments Collected!`)
        .setDescription(results.join('\n'))
        .addFields(
          { name: '💰 Total Collected', value: `🪙 ${totalCollected.toLocaleString()} coins`, inline: true },
          { name: totalProfit >= 0 ? '📈 Total Profit' : '📉 Total Loss', value: `🪙 ${Math.abs(totalProfit).toLocaleString()} coins`, inline: true },
          { name: '👛 New Balance', value: `🪙 ${user.balance.toLocaleString()} coins`, inline: true },
        )
        .setTimestamp();

      return interaction.editReply({ embeds: [embed] });
    }
  },
};
