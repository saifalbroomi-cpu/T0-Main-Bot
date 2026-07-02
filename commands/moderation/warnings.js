const { SlashCommandBuilder, EmbedBuilder, PermissionFlagsBits } = require('discord.js');
const Warning = require('../../models/Warning');
const ModCase = require('../../models/ModCase');
const { createModCase, sendModCaseLog } = require('../../utils/modCaseManager');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('warnings')
    .setDescription('Manage user warnings')
    .addSubcommand(sub =>
      sub.setName('list')
        .setDescription('View warnings for a user')
        .addUserOption(opt => opt.setName('user').setDescription('User to check').setRequired(true))
    )
    .addSubcommand(sub =>
      sub.setName('add')
        .setDescription('Add a warning to a user')
        .addUserOption(opt => opt.setName('user').setDescription('User to warn').setRequired(true))
        .addStringOption(opt => opt.setName('reason').setDescription('Reason for warning'))
    )
    .addSubcommand(sub =>
      sub.setName('remove')
        .setDescription('Remove a warning from a user')
        .addUserOption(opt => opt.setName('user').setDescription('User to remove warning from').setRequired(true))
        .addStringOption(opt => opt.setName('warning_id').setDescription('Warning ID to remove').setRequired(true))
    )
    .addSubcommand(sub =>
      sub.setName('clear')
        .setDescription('Clear all warnings for a user')
        .addUserOption(opt => opt.setName('user').setDescription('User to clear warnings for').setRequired(true))
    )
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages),

  async execute(interaction) {
    const sub = interaction.options.getSubcommand();
    await interaction.deferReply({ ephemeral: true });

    if (sub === 'list') {
      const target = interaction.options.getUser('user');
      const warnings = await Warning.find({ userId: target.id, guildId: interaction.guildId }).sort({ createdAt: -1 });

      if (!warnings.length) {
        return interaction.editReply(`✅ **${target.tag}** has no warnings!`);
      }

      const description = warnings.map((w, i) =>
        `**#${i + 1}** • ID: \`${w._id}\`\n📋 **Reason:** ${w.reason}\n👮 **By:** <@${w.moderatorId}> ${w.automod ? '*(AutoMod)*' : ''}\n📅 **Date:** <t:${Math.floor(w.createdAt.getTime() / 1000)}:R>`
      ).join('\n\n');

      const embed = new EmbedBuilder()
        .setColor(0xf39c12)
        .setTitle(`⚠️ Warnings for ${target.tag}`)
        .setDescription(description)
        .setThumbnail(target.displayAvatarURL({ size: 256 }))
        .setFooter({ text: `${warnings.length} total warning(s)` })
        .setTimestamp();

      return interaction.editReply({ embeds: [embed] });
    }

    if (sub === 'add') {
      const target = interaction.options.getUser('user');
      const reason = interaction.options.getString('reason') ?? 'No reason provided';

      const warning = new Warning({
        userId: target.id,
        guildId: interaction.guildId,
        moderatorId: interaction.user.id,
        reason,
        automod: false,
      });
      await warning.save();

      const count = await Warning.countDocuments({ userId: target.id, guildId: interaction.guildId });
      const modCase = await createModCase(interaction, 'warn', target, reason, { metadata: { warningId: warning._id.toString(), totalWarnings: count } });
      await sendModCaseLog(interaction.client, modCase, 'Member Warned');

      const dmEmbed = new EmbedBuilder()
        .setColor(0xf39c12)
        .setTitle(`⚠️ Warning in ${interaction.guild.name}`)
        .addFields(
          { name: '📋 Reason', value: reason, inline: true },
          { name: '⚠️ Total Warnings', value: `${count}`, inline: true },
        )
        .setTimestamp();

      await target.send({ embeds: [dmEmbed] }).catch(() => {});

      const embed = new EmbedBuilder()
        .setColor(0xf39c12)
        .setTitle('⚠️ Warning Added!')
        .addFields(
          { name: '👤 User', value: `${target}`, inline: true },
          { name: '📋 Reason', value: reason, inline: true },
          { name: '⚠️ Total Warnings', value: `${count}`, inline: true },
          { name: '📁 Case', value: `#${modCase.caseNumber}`, inline: true },
        )
        .setTimestamp();

      return interaction.editReply({ embeds: [embed] });
    }

    if (sub === 'remove') {
      const target = interaction.options.getUser('user');
      const warningId = interaction.options.getString('warning_id');

      const warning = await Warning.findOneAndDelete({
        _id: warningId,
        userId: target.id,
        guildId: interaction.guildId,
      });

      if (!warning) return interaction.editReply('❌ Warning not found!');

      return interaction.editReply(`✅ Warning removed from **${target.tag}**!`);
    }

    if (sub === 'clear') {
      const target = interaction.options.getUser('user');
      const count = await Warning.deleteMany({ userId: target.id, guildId: interaction.guildId });
      const clearedCases = await ModCase.updateMany(
        { guildId: interaction.guildId, targetId: target.id, action: 'warn', active: true },
        { $set: { active: false, reason: 'Warnings cleared' } }
      );
      return interaction.editReply(`✅ Cleared **${count.deletedCount}** warning(s) and **${clearedCases.modifiedCount || 0}** case(s) from **${target.tag}**!`);
    }
  },
};
