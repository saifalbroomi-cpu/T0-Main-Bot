const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');
const InviteStats = require('../../models/InviteStats');
const InviteJoin = require('../../models/InviteJoin');

function buildCommand(name, description) {
  return new SlashCommandBuilder()
    .setName(name)
    .setDescription(description)
    .addSubcommand(sub =>
      sub.setName('user')
        .setDescription('View invite stats for a user')
        .addUserOption(opt => opt.setName('user').setDescription('User to check'))
    )
    .addSubcommand(sub =>
      sub.setName('leaderboard')
        .setDescription('Show the invite leaderboard')
    )
    .addSubcommand(sub =>
      sub.setName('joined')
        .setDescription('Show who invited a member')
        .addUserOption(opt => opt.setName('user').setDescription('Member to check').setRequired(true))
    );
}

async function execute(interaction) {
  const sub = interaction.options.getSubcommand();
  await interaction.deferReply();

  if (sub === 'user') {
    const target = interaction.options.getUser('user') ?? interaction.user;
    const stats = await InviteStats.findOne({ guildId: interaction.guildId, userId: target.id });

    const total = stats?.total || 0;
    const real = stats?.real || 0;
    const fake = stats?.fake || 0;
    const left = stats?.left || 0;
    const bonus = stats?.bonus || 0;
    const score = real + bonus - fake - left;

    const embed = new EmbedBuilder()
      .setColor(0x5865f2)
      .setTitle(`${target.username}'s Invite Stats`)
      .setThumbnail(target.displayAvatarURL({ size: 256 }))
      .addFields(
        { name: 'Real Invites', value: real.toLocaleString(), inline: true },
        { name: 'Fake Invites', value: fake.toLocaleString(), inline: true },
        { name: 'Left Invites', value: left.toLocaleString(), inline: true },
        { name: 'Total Invites', value: total.toLocaleString(), inline: true },
        { name: 'Bonus Invites', value: bonus.toLocaleString(), inline: true },
        { name: 'Score', value: score.toLocaleString(), inline: true },
      )
      .setTimestamp();

    return interaction.editReply({ embeds: [embed] });
  }

  if (sub === 'leaderboard') {
    const rows = await InviteStats.find({ guildId: interaction.guildId }).sort({ real: -1, total: -1 }).limit(10);
    if (!rows.length) return interaction.editReply('No invite stats yet.');

    const lines = await Promise.all(rows.map(async (row, index) => {
      const member = await interaction.guild.members.fetch(row.userId).catch(() => null);
      const name = member?.user?.username || `User ${row.userId}`;
      const score = (row.real || 0) + (row.bonus || 0) - (row.fake || 0) - (row.left || 0);
      return `#${index + 1} **${name}** - ${score.toLocaleString()} score (${(row.real || 0).toLocaleString()} real)`;
    }));

    const embed = new EmbedBuilder()
      .setColor(0x2ecc71)
      .setTitle('Invite Leaderboard')
      .setDescription(lines.join('\n'))
      .setTimestamp();

    return interaction.editReply({ embeds: [embed] });
  }

  if (sub === 'joined') {
    const target = interaction.options.getUser('user');
    const join = await InviteJoin.findOne({ guildId: interaction.guildId, userId: target.id }).sort({ joinedAt: -1 });

    if (!join) return interaction.editReply(`No invite record found for **${target.username}**.`);

    const embed = new EmbedBuilder()
      .setColor(0xf1c40f)
      .setTitle(`${target.username}'s Invite Record`)
      .setThumbnail(target.displayAvatarURL({ size: 256 }))
      .addFields(
        { name: 'Invited By', value: join.inviterId ? `<@${join.inviterId}>` : 'Unknown invite', inline: true },
        { name: 'Invite Code', value: join.inviteCode || 'Unknown', inline: true },
        { name: 'Fake', value: join.fake ? 'Yes' : 'No', inline: true },
        { name: 'Joined', value: join.joinedAt ? `<t:${Math.floor(join.joinedAt.getTime() / 1000)}:F>` : 'Unknown', inline: false },
        { name: 'Left', value: join.leftAt ? `<t:${Math.floor(join.leftAt.getTime() / 1000)}:F>` : 'Still in server', inline: false },
      )
      .setTimestamp();

    return interaction.editReply({ embeds: [embed] });
  }
}

module.exports = [
  {
    data: buildCommand('invites', 'Invite tracking and leaderboard'),
    execute,
  },
  {
    data: buildCommand('inv', 'Shortcut for /invites'),
    execute,
  },
];
