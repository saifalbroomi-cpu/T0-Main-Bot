const { AuditLogEvent, Events } = require('discord.js');
const { handleDangerousAuditAction } = require('../utils/securityManager');

async function runAfterAuditLogDelay(callback) {
  setTimeout(() => callback().catch(error => console.error('Anti-nuke watcher failed:', error)), 1200);
}

module.exports = [
  {
    name: Events.ChannelDelete,
    async execute(channel) {
      if (!channel?.guild) return;
      await runAfterAuditLogDelay(() => handleDangerousAuditAction(
        channel.guild,
        'channel_delete',
        `Channel deleted: ${channel.name || channel.id}`,
        [AuditLogEvent.ChannelDelete]
      ));
    },
  },
  {
    name: Events.RoleDelete,
    async execute(role) {
      if (!role?.guild) return;
      await runAfterAuditLogDelay(() => handleDangerousAuditAction(
        role.guild,
        'role_delete',
        `Role deleted: ${role.name || role.id}`,
        [AuditLogEvent.RoleDelete]
      ));
    },
  },
  {
    name: Events.GuildBanAdd,
    async execute(ban) {
      if (!ban?.guild) return;
      await runAfterAuditLogDelay(() => handleDangerousAuditAction(
        ban.guild,
        'member_ban',
        `Member banned: ${ban.user?.tag || ban.user?.id || 'Unknown user'}`,
        [AuditLogEvent.MemberBanAdd]
      ));
    },
  },
  {
    name: Events.WebhooksUpdate,
    async execute(channel) {
      if (!channel?.guild) return;
      await runAfterAuditLogDelay(() => handleDangerousAuditAction(
        channel.guild,
        'webhook_change',
        `Webhook changed in ${channel.name || channel.id}`,
        [AuditLogEvent.WebhookCreate, AuditLogEvent.WebhookDelete, AuditLogEvent.WebhookUpdate]
      ));
    },
  },
];
