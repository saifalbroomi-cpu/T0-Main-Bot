const { AttachmentBuilder, EmbedBuilder, PermissionFlagsBits, SlashCommandBuilder } = require('discord.js');
const GuildBackup = require('../../models/GuildBackup');
const { createBackup, restoreBackup } = require('../../utils/backupManager');

function buildCommand(name, description) {
  return new SlashCommandBuilder()
    .setName(name)
    .setDescription(description)
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addSubcommand(sub =>
      sub.setName('create')
        .setDescription('Create a server settings backup')
        .addStringOption(opt => opt.setName('name').setDescription('Backup name').setMaxLength(64))
        .addStringOption(opt => opt.setName('notes').setDescription('Short note for this backup').setMaxLength(300))
    )
    .addSubcommand(sub => sub.setName('list').setDescription('List saved backups'))
    .addSubcommand(sub =>
      sub.setName('view')
        .setDescription('View backup details')
        .addStringOption(opt => opt.setName('id').setDescription('Backup ID').setRequired(true))
    )
    .addSubcommand(sub =>
      sub.setName('download')
        .setDescription('Download a backup JSON file')
        .addStringOption(opt => opt.setName('id').setDescription('Backup ID').setRequired(true))
    )
    .addSubcommand(sub =>
      sub.setName('restore')
        .setDescription('Restore server settings from a backup')
        .addStringOption(opt => opt.setName('id').setDescription('Backup ID').setRequired(true))
        .addStringOption(opt =>
          opt.setName('confirm')
            .setDescription('Type RESTORE to confirm')
            .setRequired(true)
        )
    )
    .addSubcommand(sub =>
      sub.setName('delete')
        .setDescription('Delete a saved backup')
        .addStringOption(opt => opt.setName('id').setDescription('Backup ID').setRequired(true))
        .addStringOption(opt =>
          opt.setName('confirm')
            .setDescription('Type DELETE to confirm')
            .setRequired(true)
        )
    );
}

function backupEmbed(backup) {
  return new EmbedBuilder()
    .setColor(0x5865f2)
    .setTitle(`🧰 Backup: ${backup.name}`)
    .addFields(
      { name: 'ID', value: `\`${backup._id}\``, inline: false },
      { name: 'Created By', value: `<@${backup.createdBy}>`, inline: true },
      { name: 'Created', value: `<t:${Math.floor(backup.createdAt.getTime() / 1000)}:R>`, inline: true },
      { name: 'Custom Businesses', value: `${backup.summary?.customBusinesses || 0}`, inline: true },
      { name: 'Stocks', value: `${backup.summary?.activeStocks || 0}`, inline: true },
      { name: 'Extra Configs', value: `${backup.summary?.optionalCollections || 0}`, inline: true },
      { name: 'Notes', value: backup.notes || 'None', inline: false },
    )
    .setTimestamp();
}

function formatBackupLine(backup) {
  return `\`${backup._id}\` - **${backup.name}** • <t:${Math.floor(backup.createdAt.getTime() / 1000)}:R>`;
}

async function execute(interaction) {
  const sub = interaction.options.getSubcommand();
  await interaction.deferReply({ ephemeral: true });

  if (sub === 'create') {
    const backup = await createBackup({
      guildId: interaction.guildId,
      name: interaction.options.getString('name'),
      notes: interaction.options.getString('notes'),
      createdBy: interaction.user.id,
    });

    return interaction.editReply({ embeds: [backupEmbed(backup).setColor(0x2ecc71).setTitle(`✅ Backup Created: ${backup.name}`)] });
  }

  if (sub === 'list') {
    const backups = await GuildBackup.find({ guildId: interaction.guildId }).sort({ createdAt: -1 }).limit(10);
    if (!backups.length) return interaction.editReply('No backups yet. Use `/backup create`.');

    const embed = new EmbedBuilder()
      .setColor(0x5865f2)
      .setTitle('🧰 Server Backups')
      .setDescription(backups.map(formatBackupLine).join('\n'))
      .setFooter({ text: 'Use /backup view id:<backup_id> for details' })
      .setTimestamp();

    return interaction.editReply({ embeds: [embed] });
  }

  if (sub === 'view') {
    const backup = await GuildBackup.findOne({ _id: interaction.options.getString('id'), guildId: interaction.guildId });
    if (!backup) return interaction.editReply('❌ Backup not found.');
    return interaction.editReply({ embeds: [backupEmbed(backup)] });
  }

  if (sub === 'download') {
    const backup = await GuildBackup.findOne({ _id: interaction.options.getString('id'), guildId: interaction.guildId });
    if (!backup) return interaction.editReply('❌ Backup not found.');

    const json = JSON.stringify({
      id: backup._id,
      guildId: backup.guildId,
      name: backup.name,
      notes: backup.notes,
      snapshotVersion: backup.snapshotVersion,
      createdAt: backup.createdAt,
      snapshot: backup.snapshot,
    }, null, 2);

    const safeName = backup.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'backup';
    const file = new AttachmentBuilder(Buffer.from(json, 'utf8'), { name: `t0-${safeName}.json` });
    return interaction.editReply({ content: `✅ Backup **${backup.name}** attached.`, files: [file] });
  }

  if (sub === 'restore') {
    const confirm = interaction.options.getString('confirm');
    if (confirm !== 'RESTORE') return interaction.editReply('❌ Type `RESTORE` in the confirm option to restore this backup.');

    const backup = await restoreBackup({ guildId: interaction.guildId, backupId: interaction.options.getString('id') });
    return interaction.editReply(`✅ Restored settings from backup **${backup.name}**. Some panels may need refreshing.`);
  }

  if (sub === 'delete') {
    const confirm = interaction.options.getString('confirm');
    if (confirm !== 'DELETE') return interaction.editReply('❌ Type `DELETE` in the confirm option to delete this backup.');

    const backup = await GuildBackup.findOneAndDelete({ _id: interaction.options.getString('id'), guildId: interaction.guildId });
    if (!backup) return interaction.editReply('❌ Backup not found.');
    return interaction.editReply(`✅ Deleted backup **${backup.name}**.`);
  }
}

module.exports = [
  { data: buildCommand('backup', 'Create and restore server settings backups'), execute },
  { data: buildCommand('bk', 'Shortcut for /backup'), execute },
];
