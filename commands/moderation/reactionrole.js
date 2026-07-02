const {
  SlashCommandBuilder,
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  PermissionFlagsBits,
} = require('discord.js');

const ReactionRole = require('../../models/ReactionRole');

const DEFAULT_EMOJI = '\uD83C\uDFAD';
const MAX_PANEL_ROLES = 25;
const DEFAULT_DESCRIPTION = 'Click a button below to add or remove a role.';

function buildCommand(name, description) {
  return new SlashCommandBuilder()
    .setName(name)
    .setDescription(description)
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageRoles)
    .addSubcommand(sub =>
      sub.setName('create')
        .setDescription('Create a reaction role button panel')
        .addChannelOption(opt => opt.setName('channel').setDescription('Channel to send the panel in').setRequired(true))
        .addRoleOption(opt => opt.setName('role').setDescription('First role users can toggle').setRequired(true))
        .addStringOption(opt => opt.setName('label').setDescription('Button label').setRequired(true))
        .addStringOption(opt => opt.setName('emoji').setDescription('Button emoji'))
        .addStringOption(opt => opt.setName('title').setDescription('Panel title'))
        .addStringOption(opt => opt.setName('description').setDescription('Use \\n for new lines'))
    )
    .addSubcommand(sub =>
      sub.setName('add')
        .setDescription('Add another role button to an existing panel')
        .addStringOption(opt => opt.setName('message_id').setDescription('Message ID of the reaction role panel').setRequired(true))
        .addRoleOption(opt => opt.setName('role').setDescription('Role users can toggle').setRequired(true))
        .addStringOption(opt => opt.setName('label').setDescription('Button label').setRequired(true))
        .addStringOption(opt => opt.setName('emoji').setDescription('Button emoji'))
    )
    .addSubcommand(sub =>
      sub.setName('edit')
        .setDescription('Edit an existing reaction role panel text')
        .addStringOption(opt => opt.setName('message_id').setDescription('Message ID of the reaction role panel').setRequired(true))
        .addStringOption(opt => opt.setName('title').setDescription('New panel title'))
        .addStringOption(opt => opt.setName('description').setDescription('New panel description. Use \\n for new lines'))
    )
    .addSubcommand(sub =>
      sub.setName('refresh')
        .setDescription('Rebuild the buttons on an existing panel')
        .addStringOption(opt => opt.setName('message_id').setDescription('Message ID of the reaction role panel').setRequired(true))
    )
    .addSubcommand(sub => sub.setName('list').setDescription('List reaction role panels in this server'))
    .addSubcommand(sub =>
      sub.setName('remove')
        .setDescription('Remove one role button from a panel')
        .addStringOption(opt => opt.setName('message_id').setDescription('Message ID of the reaction role panel').setRequired(true))
        .addRoleOption(opt => opt.setName('role').setDescription('Role to remove from the panel').setRequired(true))
    );
}

function cleanLabel(label) {
  return String(label || 'Role').slice(0, 80);
}

function formatPanelText(text, fallback) {
  return String(text || fallback)
    .replace(/\\n/g, '\n')
    .replace(/\\t/g, '  ')
    .slice(0, 4096);
}

function canManageRole(interaction, role) {
  if (role.managed) return 'I cannot give managed/integration roles.';
  if (role.position >= interaction.guild.members.me.roles.highest.position) {
    return 'My role must be higher than that role.';
  }
  return null;
}

function buildRows(reactionRoles) {
  const rows = [];
  const roles = reactionRoles.slice(0, MAX_PANEL_ROLES);

  for (let i = 0; i < roles.length; i += 5) {
    const row = new ActionRowBuilder();
    for (const rr of roles.slice(i, i + 5)) {
      const button = new ButtonBuilder()
        .setCustomId(`reaction_role_${rr.roleId}`)
        .setLabel(cleanLabel(rr.label))
        .setEmoji(rr.emoji || DEFAULT_EMOJI)
        .setStyle(ButtonStyle.Primary);

      row.addComponents(button);
    }
    rows.push(row);
  }

  return rows;
}

function buildPanelEmbed({ title, description }) {
  return new EmbedBuilder()
    .setColor(0x5865f2)
    .setTitle(formatPanelText(title, 'Reaction Roles').slice(0, 256))
    .setDescription(formatPanelText(description, DEFAULT_DESCRIPTION))
    .setTimestamp();
}

async function fetchPanelMessage(interaction, panelRole) {
  const channel = await interaction.guild.channels.fetch(panelRole.channelId).catch(() => null);
  if (!channel?.isTextBased()) return null;
  return channel.messages.fetch(panelRole.messageId).catch(() => null);
}

async function rebuildPanel(interaction, messageId, overrides = {}) {
  const reactionRoles = await ReactionRole.find({
    guildId: interaction.guildId,
    messageId,
  }).sort({ createdAt: 1, _id: 1 });

  if (!reactionRoles.length) {
    return { error: 'No reaction roles found for that panel.' };
  }

  const message = await fetchPanelMessage(interaction, reactionRoles[0]);
  if (!message) {
    return { error: 'I could not find the panel message. Make sure it was not deleted.' };
  }

  const existingEmbed = message.embeds[0];
  const title = overrides.title ?? existingEmbed?.title ?? 'Reaction Roles';
  const description = overrides.description ?? existingEmbed?.description ?? DEFAULT_DESCRIPTION;
  const embed = buildPanelEmbed({ title, description });

  await message.edit({
    embeds: [embed],
    components: buildRows(reactionRoles),
  });

  return { message, reactionRoles };
}

async function execute(interaction) {
  const sub = interaction.options.getSubcommand();

  if (sub === 'create') {
    await interaction.deferReply({ ephemeral: true });

    const channel = interaction.options.getChannel('channel');
    const role = interaction.options.getRole('role');
    const label = cleanLabel(interaction.options.getString('label'));
    const emoji = interaction.options.getString('emoji') || DEFAULT_EMOJI;
    const title = interaction.options.getString('title') || 'Reaction Roles';
    const description = interaction.options.getString('description') || DEFAULT_DESCRIPTION;

    if (!channel?.isTextBased()) return interaction.editReply('Please choose a text channel.');

    const roleError = canManageRole(interaction, role);
    if (roleError) return interaction.editReply(roleError);

    const tempRole = { roleId: role.id, label, emoji };
    const embed = buildPanelEmbed({ title, description });
    const message = await channel.send({ embeds: [embed], components: buildRows([tempRole]) });

    await ReactionRole.create({
      guildId: interaction.guildId,
      channelId: channel.id,
      messageId: message.id,
      roleId: role.id,
      label,
      emoji,
    });

    return interaction.editReply(`Reaction role panel created in ${channel}. Add more roles with \`/reactionrole add message_id:${message.id}\`.`);
  }

  if (sub === 'add') {
    await interaction.deferReply({ ephemeral: true });

    const messageId = interaction.options.getString('message_id');
    const role = interaction.options.getRole('role');
    const label = cleanLabel(interaction.options.getString('label'));
    const emoji = interaction.options.getString('emoji') || DEFAULT_EMOJI;

    const roleError = canManageRole(interaction, role);
    if (roleError) return interaction.editReply(roleError);

    const existingPanelRoles = await ReactionRole.find({ guildId: interaction.guildId, messageId });
    if (!existingPanelRoles.length) {
      return interaction.editReply('I could not find that panel. Use the message ID from `/reactionrole list`.');
    }

    if (existingPanelRoles.length >= MAX_PANEL_ROLES) {
      return interaction.editReply(`That panel already has the maximum of ${MAX_PANEL_ROLES} roles.`);
    }

    const duplicate = existingPanelRoles.find(rr => rr.roleId === role.id);
    if (duplicate) {
      return interaction.editReply(`That panel already has a button for ${role}.`);
    }

    await ReactionRole.create({
      guildId: interaction.guildId,
      channelId: existingPanelRoles[0].channelId,
      messageId,
      roleId: role.id,
      label,
      emoji,
    });

    const rebuilt = await rebuildPanel(interaction, messageId);
    if (rebuilt.error) return interaction.editReply(rebuilt.error);

    return interaction.editReply(`Added ${role} to the panel. It now has ${rebuilt.reactionRoles.length} role buttons.`);
  }

  if (sub === 'edit') {
    await interaction.deferReply({ ephemeral: true });

    const messageId = interaction.options.getString('message_id');
    const title = interaction.options.getString('title');
    const description = interaction.options.getString('description');

    if (!title && !description) {
      return interaction.editReply('Add a title, description, or both to edit this panel.');
    }

    const rebuilt = await rebuildPanel(interaction, messageId, { title, description });
    if (rebuilt.error) return interaction.editReply(rebuilt.error);

    return interaction.editReply('Reaction role panel text updated.');
  }

  if (sub === 'refresh') {
    await interaction.deferReply({ ephemeral: true });
    const messageId = interaction.options.getString('message_id');
    const rebuilt = await rebuildPanel(interaction, messageId);
    if (rebuilt.error) return interaction.editReply(rebuilt.error);
    return interaction.editReply(`Panel refreshed with ${rebuilt.reactionRoles.length} role buttons.`);
  }

  if (sub === 'list') {
    await interaction.deferReply({ ephemeral: true });
    const reactionRoles = await ReactionRole.find({ guildId: interaction.guildId }).sort({ channelId: 1, messageId: 1, createdAt: 1 });

    if (!reactionRoles.length) return interaction.editReply('No reaction roles found in this server.');

    const panels = new Map();
    for (const rr of reactionRoles) {
      if (!panels.has(rr.messageId)) {
        panels.set(rr.messageId, {
          channelId: rr.channelId,
          roles: [],
        });
      }
      panels.get(rr.messageId).roles.push(rr);
    }

    const description = [...panels.entries()]
      .map(([messageId, panel]) => [
        `<#${panel.channelId}> - Message ID: \`${messageId}\``,
        panel.roles.map(rr => `${rr.emoji || DEFAULT_EMOJI} **${rr.label}** -> <@&${rr.roleId}>`).join('\n'),
      ].join('\n'))
      .join('\n\n')
      .slice(0, 4000);

    const embed = new EmbedBuilder()
      .setColor(0x5865f2)
      .setTitle('Reaction Role Panels')
      .setDescription(description)
      .setTimestamp();

    return interaction.editReply({ embeds: [embed] });
  }

  if (sub === 'remove') {
    await interaction.deferReply({ ephemeral: true });

    const messageId = interaction.options.getString('message_id');
    const role = interaction.options.getRole('role');
    const deleted = await ReactionRole.findOneAndDelete({ guildId: interaction.guildId, messageId, roleId: role.id });

    if (!deleted) return interaction.editReply('Reaction role not found.');

    const remaining = await ReactionRole.countDocuments({ guildId: interaction.guildId, messageId });
    if (remaining > 0) {
      const rebuilt = await rebuildPanel(interaction, messageId);
      if (rebuilt.error) return interaction.editReply(`Removed ${role}, but I could not refresh the message: ${rebuilt.error}`);
    }

    return interaction.editReply(`Removed **${deleted.label}** for ${role} from the panel.`);
  }
}

module.exports = [
  { data: buildCommand('reactionrole', 'Create and manage reaction role buttons'), execute },
  { data: buildCommand('rr', 'Shortcut for /reactionrole'), execute },
];
