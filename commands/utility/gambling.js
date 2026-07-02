const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');
const Economy = require('../../models/Economy');
const { syncEconomyStats, updateStats } = require('../../utils/achievementManager');

async function getOrCreate(userId, guildId) {
  let user = await Economy.findOne({ userId, guildId });
  if (!user) {
    user = new Economy({ userId, guildId, balance: 0, bank: 0 });
    await user.save();
  }
  return user;
}

async function trackGamble(interaction, userId) {
  await updateStats(interaction.guild, userId, { inc: { gamblingPlays: 1 } }, interaction.channel);
  await syncEconomyStats(interaction.guild, userId, interaction.channel);
}

const SLOT_EMOJIS = ['🍎', '🍊', '🍋', '🍇', '🍓', '💎', '7️⃣'];

function spinSlots() {
  return [
    SLOT_EMOJIS[Math.floor(Math.random() * SLOT_EMOJIS.length)],
    SLOT_EMOJIS[Math.floor(Math.random() * SLOT_EMOJIS.length)],
    SLOT_EMOJIS[Math.floor(Math.random() * SLOT_EMOJIS.length)],
  ];
}

function getSlotMultiplier(slots) {
  const [a, b, c] = slots;
  if (a === b && b === c) {
    if (a === '💎') return { multiplier: 10, label: '💎 JACKPOT! 💎' };
    if (a === '7️⃣') return { multiplier: 7, label: '7️⃣ LUCKY SEVENS! 7️⃣' };
    return { multiplier: 3, label: '🎉 THREE OF A KIND!' };
  }
  if (a === b || b === c || a === c) {
    return { multiplier: 1.5, label: '✨ TWO OF A KIND!' };
  }
  return { multiplier: 0, label: '❌ No match' };
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName('gamble')
    .setDescription('Gambling commands')
    .addSubcommand(sub =>
      sub.setName('coinflip')
        .setDescription('Flip a coin and bet coins')
        .addIntegerOption(opt => opt.setName('amount').setDescription('Amount to bet').setRequired(true).setMinValue(1))
        .addStringOption(opt =>
          opt.setName('side')
            .setDescription('Heads or Tails')
            .setRequired(true)
            .addChoices(
              { name: 'Heads', value: 'heads' },
              { name: 'Tails', value: 'tails' },
            )
        )
    )
    .addSubcommand(sub =>
      sub.setName('slots')
        .setDescription('Play the slot machine')
        .addIntegerOption(opt => opt.setName('amount').setDescription('Amount to bet').setRequired(true).setMinValue(1))
    )
    .addSubcommand(sub =>
      sub.setName('rob')
        .setDescription('Try to rob another user')
        .addUserOption(opt => opt.setName('user').setDescription('User to rob').setRequired(true))
    ),

  async execute(interaction) {
    const sub = interaction.options.getSubcommand();
    await interaction.deferReply();

    if (sub === 'coinflip') {
      const amount = interaction.options.getInteger('amount');
      const side = interaction.options.getString('side');
      const user = await getOrCreate(interaction.user.id, interaction.guildId);

      if (user.balance < amount) {
        return interaction.editReply(`❌ You only have **🪙 ${user.balance}** coins!`);
      }

      const result = Math.random() < 0.5 ? 'heads' : 'tails';
      const won = result === side;

      if (won) {
        user.balance += amount;
      } else {
        user.balance -= amount;
      }
      await user.save();
      await trackGamble(interaction, interaction.user.id);

      const embed = new EmbedBuilder()
        .setColor(won ? 0x2ecc71 : 0xe74c3c)
        .setTitle(`🪙 Coin Flip — ${won ? 'YOU WON!' : 'YOU LOST!'}`)
        .setDescription(`The coin landed on **${result === 'heads' ? '🦅 Heads' : '🪙 Tails'}**!`)
        .addFields(
          { name: '🎯 Your Pick', value: side === 'heads' ? '🦅 Heads' : '🪙 Tails', inline: true },
          { name: won ? '💰 Won' : '💸 Lost', value: `🪙 ${amount.toLocaleString()} coins`, inline: true },
          { name: '👛 Balance', value: `🪙 ${user.balance.toLocaleString()} coins`, inline: true },
        )
        .setTimestamp();

      return interaction.editReply({ embeds: [embed] });
    }

    if (sub === 'slots') {
      const amount = interaction.options.getInteger('amount');
      const user = await getOrCreate(interaction.user.id, interaction.guildId);

      if (user.balance < amount) {
        return interaction.editReply(`❌ You only have **🪙 ${user.balance}** coins!`);
      }

      const slots = spinSlots();
      const { multiplier, label } = getSlotMultiplier(slots);
      const winAmount = Math.floor(amount * multiplier);
      const profit = winAmount - amount;

      user.balance += profit;
      await user.save();
      await trackGamble(interaction, interaction.user.id);

      const embed = new EmbedBuilder()
        .setColor(multiplier > 0 ? 0x2ecc71 : 0xe74c3c)
        .setTitle('🎰 Slot Machine')
        .setDescription(`**[ ${slots.join(' | ')} ]**\n\n${label}`)
        .addFields(
          { name: '💰 Bet', value: `🪙 ${amount.toLocaleString()}`, inline: true },
          { name: profit >= 0 ? '💰 Won' : '💸 Lost', value: `🪙 ${Math.abs(profit).toLocaleString()}`, inline: true },
          { name: '👛 Balance', value: `🪙 ${user.balance.toLocaleString()} coins`, inline: true },
        )
        .setTimestamp();

      return interaction.editReply({ embeds: [embed] });
    }

    if (sub === 'rob') {
      const target = interaction.options.getUser('user');

      if (target.id === interaction.user.id) {
        return interaction.editReply('❌ You cannot rob yourself!');
      }

      if (target.bot) {
        return interaction.editReply('❌ You cannot rob a bot!');
      }

      const robber = await getOrCreate(interaction.user.id, interaction.guildId);
      const victim = await getOrCreate(target.id, interaction.guildId);

      // Rob cooldown (10 minutes)
      const ROB_COOLDOWN = 10 * 60 * 1000;
      const now = Date.now();
      if (robber.lastRob && now - robber.lastRob.getTime() < ROB_COOLDOWN) {
        const remaining = ROB_COOLDOWN - (now - robber.lastRob.getTime());
        const mins = Math.floor(remaining / 60000);
        const secs = Math.floor((remaining % 60000) / 1000);
        return interaction.editReply(`⏰ You can rob again in **${mins}m ${secs}s**!`);
      }

      if (victim.balance < 100) {
        return interaction.editReply(`❌ **${target.username}** is too poor to rob! They only have 🪙 ${victim.balance} coins.`);
      }

      robber.lastRob = new Date();
      const success = Math.random() < 0.4;

      if (success) {
        const stolen = Math.floor(Math.random() * (victim.balance * 0.3)) + 1;
        robber.balance += stolen;
        victim.balance -= stolen;
        await robber.save();
        await victim.save();
        await trackGamble(interaction, interaction.user.id);
        await syncEconomyStats(interaction.guild, target.id, interaction.channel);

        const embed = new EmbedBuilder()
          .setColor(0x2ecc71)
          .setTitle('🦹 Rob Successful!')
          .setDescription(`You successfully robbed **${target.username}**!`)
          .addFields(
            { name: '💰 Stolen', value: `🪙 ${stolen.toLocaleString()} coins`, inline: true },
            { name: '👛 Your Balance', value: `🪙 ${robber.balance.toLocaleString()} coins`, inline: true },
            { name: '⏰ Next Rob', value: 'In 10 minutes', inline: true },
          )
          .setTimestamp();

        return interaction.editReply({ embeds: [embed] });
      } else {
        const fine = Math.floor(robber.balance * 0.2);
        robber.balance = Math.max(0, robber.balance - fine);
        await robber.save();
        await trackGamble(interaction, interaction.user.id);

        const embed = new EmbedBuilder()
          .setColor(0xe74c3c)
          .setTitle('🚔 You Got Caught!')
          .setDescription(`You tried to rob **${target.username}** but got caught!`)
          .addFields(
            { name: '💸 Fine', value: `🪙 ${fine.toLocaleString()} coins`, inline: true },
            { name: '👛 Your Balance', value: `🪙 ${robber.balance.toLocaleString()} coins`, inline: true },
            { name: '⏰ Next Rob', value: 'In 10 minutes', inline: true },
          )
          .setTimestamp();

        return interaction.editReply({ embeds: [embed] });
      }
    }
  },
};
