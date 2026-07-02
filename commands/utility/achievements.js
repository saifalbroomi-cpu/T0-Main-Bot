const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');
const AchievementRole = require('../../models/AchievementRole');
const UserAchievementRole = require('../../models/UserAchievementRole');
const UserStats = require('../../models/UserStats');
const { TYPE_LABELS, getStatValue, getOrCreateStats } = require('../../utils/achievementManager');

function buildCommand(name, description) {
  return new SlashCommandBuilder()
    .setName(name)
    .setDescription(description)
    .addSubcommand(sub =>
      sub.setName('view')
        .setDescription('View unlocked achievement roles')
        .addUserOption(opt => opt.setName('user').setDescription('User to check'))
    )
    .addSubcommand(sub =>
      sub.setName('progress')
        .setDescription('View achievement role progress')
        .addUserOption(opt => opt.setName('user').setDescription('User to check'))
    )
    .addSubcommand(sub =>
      sub.setName('leaderboard')
        .setDescription('Show users with the most achievement roles')
    );
}

async function execute(interaction) {
  const sub = interaction.options.getSubcommand();
  await interaction.deferReply();

  if (sub === 'view') {
    const target = interaction.options.getUser('user') ?? interaction.user;
    const earned = await UserAchievementRole.find({ guildId: interaction.guildId, userId: target.id }).sort({ awardedAt: 1 });

    const embed = new EmbedBuilder()
      .setColor(0xf1c40f)
      .setTitle(`${target.username}'s Achievements`)
      .setThumbnail(target.displayAvatarURL({ size: 256 }))
      .setTimestamp();

    if (!earned.length) {
      embed.setDescription('No achievement roles unlocked yet.');
      return interaction.editReply({ embeds: [embed] });
    }

    const lines = await Promise.all(earned.map(async item => {
      const config = await AchievementRole.findById(item.achievementRoleId);
      const roleText = `<@&${item.roleId}>`;
      const name = config?.name ?? 'Achievement Role';
      return `**${name}** -> ${roleText}`;
    }));

    embed.setDescription(lines.join('\n'));
    return interaction.editReply({ embeds: [embed] });
  }

  if (sub === 'progress') {
    const target = interaction.options.getUser('user') ?? interaction.user;
    const stats = await getOrCreateStats(target.id, interaction.guildId);
    const configs = await AchievementRole.find({ guildId: interaction.guildId }).sort({ type: 1, requirement: 1 });

    const embed = new EmbedBuilder()
      .setColor(0x5865f2)
      .setTitle(`${target.username}'s Achievement Progress`)
      .setThumbnail(target.displayAvatarURL({ size: 256 }))
      .setTimestamp();

    if (!configs.length) {
      embed.setDescription('No achievement role milestones are configured yet.');
      return interaction.editReply({ embeds: [embed] });
    }

    const lines = configs.slice(0, 20).map(config => {
      const value = getStatValue(stats, config.type);
      const done = value >= config.requirement;
      const percent = Math.min(100, Math.floor((value / config.requirement) * 100));
      return `${done ? 'Done' : `${percent}%`} **${config.name}** -> <@&${config.roleId}>\n${TYPE_LABELS[config.type] || config.type}: ${value.toLocaleString()} / ${config.requirement.toLocaleString()}`;
    });

    embed.setDescription(lines.join('\n\n'));
    return interaction.editReply({ embeds: [embed] });
  }

  if (sub === 'leaderboard') {
    const rows = await UserAchievementRole.aggregate([
      { $match: { guildId: interaction.guildId } },
      { $group: { _id: '$userId', total: { $sum: 1 } } },
      { $sort: { total: -1 } },
      { $limit: 10 },
    ]);

    if (!rows.length) {
      return interaction.editReply('No one has unlocked achievement roles yet.');
    }

    const lines = await Promise.all(rows.map(async (row, index) => {
      const member = await interaction.guild.members.fetch(row._id).catch(() => null);
      const name = member?.user?.username ?? 'Unknown user';
      return `#${index + 1} **${name}** - ${row.total} achievement roles`;
    }));

    const embed = new EmbedBuilder()
      .setColor(0xf1c40f)
      .setTitle('Achievement Leaderboard')
      .setDescription(lines.join('\n'))
      .setTimestamp();

    return interaction.editReply({ embeds: [embed] });
  }
}

module.exports = [
  {
    data: buildCommand('achievements', 'View achievement roles and progress'),
    execute,
  },
  {
    data: buildCommand('a', 'Shortcut for /achievements'),
    execute,
  },
];
