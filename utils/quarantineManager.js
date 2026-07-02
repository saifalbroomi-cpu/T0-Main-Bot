const { PermissionFlagsBits, ChannelType } = require('discord.js');
const { getOrCreateSecurityConfig, sendSecurityLog } = require('./securityManager');
const QuarantineCase = require('../models/QuarantineCase');

async function getOrCreateQuarantineRole(guild, config) {
  let role = config.quarantine?.roleId
    ? guild.roles.cache.get(config.quarantine.roleId) || await guild.roles.fetch(config.quarantine.roleId).catch(() => null)
    : null;

  if (!role) {
    role = await guild.roles.create({
      name: config.quarantine?.roleName || 'Quarantined',
      color: 0x2f3136,
      permissions: [],
      reason: 'T-0 quarantine role setup',
    });
    config.quarantine = config.quarantine || {};
    config.quarantine.roleId = role.id;
    await config.save();
  }

  for (const channel of guild.channels.cache.values()) {
    if (![ChannelType.GuildText, ChannelType.GuildAnnouncement, ChannelType.GuildVoice, ChannelType.GuildStageVoice, ChannelType.GuildForum].includes(channel.type)) continue;
    await channel.permissionOverwrites.edit(role, {
      SendMessages: false,
      SendMessagesInThreads: false,
      CreatePublicThreads: false,
      CreatePrivateThreads: false,
      AddReactions: false,
      Connect: false,
      Speak: false,
    }, { reason: 'T-0 quarantine role channel setup' }).catch(() => {});
  }

  return role;
}

function removableRoles(member) {
  return member.roles.cache
    .filter(role => role.id !== member.guild.id)
    .filter(role => !role.managed)
    .filter(role => role.position < member.guild.members.me.roles.highest.position)
    .map(role => role.id);
}

async function quarantineMember(member, moderator, reason = 'No reason provided') {
  const config = await getOrCreateSecurityConfig(member.guild.id);
  if (config.quarantine?.enabled === false) throw new Error('Quarantine system is disabled.');

  const existing = await QuarantineCase.findOne({ guildId: member.guild.id, userId: member.id, active: true });
  if (existing) return { existing, role: member.guild.roles.cache.get(existing.roleId) };

  const role = await getOrCreateQuarantineRole(member.guild, config);
  const removedRoleIds = removableRoles(member).filter(roleId => roleId !== role.id);

  if (removedRoleIds.length) await member.roles.remove(removedRoleIds, `T-0 quarantine: ${reason}`).catch(() => {});
  await member.roles.add(role, `T-0 quarantine: ${reason}`);
  await member.timeout(28 * 24 * 60 * 60 * 1000, `T-0 quarantine: ${reason}`).catch(() => {});

  const doc = await QuarantineCase.create({
    guildId: member.guild.id,
    userId: member.id,
    userTag: member.user.tag,
    moderatorId: moderator.id,
    moderatorTag: moderator.tag,
    reason,
    roleId: role.id,
    removedRoleIds,
  });

  if (config.quarantine?.dmUser !== false) {
    await member.send(`You have been quarantined in ${member.guild.name}. Reason: ${reason}`).catch(() => {});
  }

  await sendSecurityLog(member.guild, config, 'Member Quarantined', `${member.user.tag} was quarantined.`, 0xe74c3c, [
    { name: 'User', value: `${member.user.tag} (${member.id})`, inline: false },
    { name: 'Moderator', value: `${moderator.tag} (${moderator.id})`, inline: false },
    { name: 'Reason', value: reason, inline: false },
    { name: 'Roles Removed', value: `${removedRoleIds.length}`, inline: true },
  ]);

  return { case: doc, role };
}

async function releaseMember(member, moderator, reason = 'No reason provided') {
  const config = await getOrCreateSecurityConfig(member.guild.id);
  const activeCase = await QuarantineCase.findOne({ guildId: member.guild.id, userId: member.id, active: true });
  if (!activeCase) return null;

  const role = member.guild.roles.cache.get(activeCase.roleId) || await member.guild.roles.fetch(activeCase.roleId).catch(() => null);
  if (role && member.roles.cache.has(role.id)) await member.roles.remove(role, `T-0 quarantine release: ${reason}`).catch(() => {});

  const restorableRoleIds = activeCase.removedRoleIds.filter(roleId => {
    const roleToRestore = member.guild.roles.cache.get(roleId);
    return roleToRestore && !roleToRestore.managed && roleToRestore.position < member.guild.members.me.roles.highest.position;
  });
  if (restorableRoleIds.length) await member.roles.add(restorableRoleIds, `T-0 quarantine release: ${reason}`).catch(() => {});
  await member.timeout(null, `T-0 quarantine release: ${reason}`).catch(() => {});

  activeCase.active = false;
  activeCase.releasedBy = moderator.id;
  activeCase.releasedAt = new Date();
  activeCase.releaseReason = reason;
  await activeCase.save();

  await sendSecurityLog(member.guild, config, 'Member Released From Quarantine', `${member.user.tag} was released from quarantine.`, 0x2ecc71, [
    { name: 'User', value: `${member.user.tag} (${member.id})`, inline: false },
    { name: 'Moderator', value: `${moderator.tag} (${moderator.id})`, inline: false },
    { name: 'Reason', value: reason, inline: false },
    { name: 'Roles Restored', value: `${restorableRoleIds.length}`, inline: true },
  ]);

  return activeCase;
}

module.exports = { getOrCreateQuarantineRole, quarantineMember, releaseMember };
