const { SlashCommandBuilder, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, PermissionFlagsBits } = require('discord.js');
const Giveaway = require('../../models/Giveaway');

function parseDuration(str) {
  const units = { s: 1000, m: 60000, h: 3600000, d: 86400000 };
  const match = str.match(/^(\d+)([smhd])$/);
  if (!match) return null;
  return parseInt(match[1]) * units[match[2]];
}

function formatTimeLeft(ms) {
  const d = Math.floor(ms / 86400000);
  const h = Math.floor((ms % 86400000) / 3600000);
  const m = Math.floor((ms % 3600000) / 60000);
  const s = Math.floor((ms % 60000) / 1000);
  if (d > 0) return `${d}d ${h}h ${m}m`;
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return `${m}m ${s}s`;
  return `${s}s`;
}

async function endGiveaway(client, giveaway) {
  try {
    const guild = client.guilds.cache.get(giveaway.guildId);
    if (!guild) return;

    const channel = guild.channels.cache.get(giveaway.channelId);
    if (!channel) return;

    const message = await channel.messages.fetch(giveaway.messageId).catch(() => null);

    // Pick winners
    const participants = giveaway.participants;
    const winnerCount = Math.min(giveaway.winners, participants.length);
    const shuffled = participants.sort(() => Math.random() - 0.5);
    const winnerIds = shuffled.slice(0, winnerCount);

    giveaway.ended = true;
    giveaway.winnerIds = winnerIds;
    await giveaway.save();

    const winnerMentions = winnerIds.map(id => `<@${id}>`).join(', ');

    if (message) {
      const endedEmbed = new EmbedBuilder()
        .setColor(0xe74c3c)
        .setTitle('🎉 Giveaway Ended!')
        .setDescription(`**Prize:** ${giveaway.prize}\n\n🏆 **Winners:** ${winnerMentions || 'No participants!'}`)
        .addFields(
          { name: '👥 Participants', value: `${participants.length}`, inline: true },
          { name: '🏆 Winners', value: `${winnerCount}`, inline: true },
          { name: '🎟️ Hosted by', value: `<@${giveaway.hostedBy}>`, inline: true },
        )
        .setTimestamp();

      await message.edit({ embeds: [endedEmbed], components: [] });
    }

    if (winnerIds.length > 0) {
      channel.send(`🎉 Congratulations ${winnerMentions}! You won **${giveaway.prize}**!`);
    } else {
      channel.send('❌ No one entered the giveaway!');
    }

  } catch (err) {
    console.error('End giveaway error:', err);
  }
}

module.exports = {
  endGiveaway,

  data: new SlashCommandBuilder()
    .setName('giveaway')
    .setDescription('Giveaway commands')
    .addSubcommand(sub =>
      sub.setName('start')
        .setDescription('Start a giveaway')
        .addStringOption(opt => opt.setName('prize').setDescription('What are you giving away?').setRequired(true))
        .addStringOption(opt => opt.setName('duration').setDescription('Duration e.g. 1h, 30m, 1d').setRequired(true))
        .addIntegerOption(opt => opt.setName('winners').setDescription('Number of winners').setMinValue(1).setMaxValue(10))
        .addChannelOption(opt => opt.setName('channel').setDescription('Channel to host giveaway in'))
    )
    .addSubcommand(sub =>
      sub.setName('end')
        .setDescription('End a giveaway early')
        .addStringOption(opt => opt.setName('message_id').setDescription('Message ID of the giveaway').setRequired(true))
    )
    .addSubcommand(sub =>
      sub.setName('reroll')
        .setDescription('Reroll winners of an ended giveaway')
        .addStringOption(opt => opt.setName('message_id').setDescription('Message ID of the giveaway').setRequired(true))
    )
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild),

  async execute(interaction) {
    const sub = interaction.options.getSubcommand();

    if (sub === 'start') {
      const prize = interaction.options.getString('prize');
      const durationStr = interaction.options.getString('duration');
      const winnersCount = interaction.options.getInteger('winners') ?? 1;
      const channel = interaction.options.getChannel('channel') ?? interaction.channel;

      const duration = parseDuration(durationStr);
      if (!duration) {
        return interaction.reply({ content: '❌ Invalid duration! Use formats like `1h`, `30m`, `1d`, `60s`', ephemeral: true });
      }

      const endsAt = new Date(Date.now() + duration);

      const embed = new EmbedBuilder()
        .setColor(0x5865f2)
        .setTitle('🎉 GIVEAWAY!')
        .setDescription(`**${prize}**\n\nClick the button below to enter!\n\n⏰ Ends: <t:${Math.floor(endsAt.getTime() / 1000)}:R>`)
        .addFields(
          { name: '🏆 Winners', value: `${winnersCount}`, inline: true },
          { name: '👥 Entries', value: '0', inline: true },
          { name: '🎟️ Hosted by', value: `${interaction.user}`, inline: true },
        )
        .setFooter({ text: `Ends at` })
        .setTimestamp(endsAt);

      const row = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId('giveaway_enter')
          .setLabel('Enter Giveaway')
          .setEmoji('🎉')
          .setStyle(ButtonStyle.Primary),
      );

      await interaction.reply({ content: '✅ Giveaway started!', ephemeral: true });
      const msg = await channel.send({ embeds: [embed], components: [row] });

      // Save to DB
      const giveaway = new Giveaway({
        guildId: interaction.guildId,
        channelId: channel.id,
        messageId: msg.id,
        prize,
        winners: winnersCount,
        hostedBy: interaction.user.id,
        endsAt,
        participants: [],
      });
      await giveaway.save();

      // Auto end after duration
      setTimeout(async () => {
        const g = await Giveaway.findOne({ messageId: msg.id, ended: false });
        if (g) await endGiveaway(interaction.client, g);
      }, duration);
    }

    if (sub === 'end') {
      const messageId = interaction.options.getString('message_id');
      const giveaway = await Giveaway.findOne({ messageId, guildId: interaction.guildId, ended: false });

      if (!giveaway) {
        return interaction.reply({ content: '❌ Giveaway not found or already ended!', ephemeral: true });
      }

      await endGiveaway(interaction.client, giveaway);
      interaction.reply({ content: '✅ Giveaway ended!', ephemeral: true });
    }

    if (sub === 'reroll') {
      const messageId = interaction.options.getString('message_id');
      const giveaway = await Giveaway.findOne({ messageId, guildId: interaction.guildId, ended: true });

      if (!giveaway) {
        return interaction.reply({ content: '❌ Ended giveaway not found!', ephemeral: true });
      }

      const participants = giveaway.participants;
      if (!participants.length) {
        return interaction.reply({ content: '❌ No participants to reroll!', ephemeral: true });
      }

      const winnerCount = Math.min(giveaway.winners, participants.length);
      const shuffled = participants.sort(() => Math.random() - 0.5);
      const winnerIds = shuffled.slice(0, winnerCount);
      const winnerMentions = winnerIds.map(id => `<@${id}>`).join(', ');

      giveaway.winnerIds = winnerIds;
      await giveaway.save();

      interaction.reply(`🎉 New winners: ${winnerMentions}! Congratulations!`);
    }
  },
};
