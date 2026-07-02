const { Events } = require('discord.js');
const { cacheGuildInvites } = require('../utils/inviteTracker');

module.exports = {
  name: Events.InviteDelete,
  async execute(invite) {
    if (invite.guild) await cacheGuildInvites(invite.guild);
  },
};
