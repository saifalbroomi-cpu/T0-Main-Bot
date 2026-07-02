const { Events, EmbedBuilder } = require('discord.js');
const GuildConfig = require('../models/GuildConfig');
const { createWelcomeImage, fillTemplate } = require('../utils/welcomeImage');
const { handleMemberJoin } = require('../utils/inviteTracker');
const { handleAntiRaidJoin } = require('../utils/securityManager');
const { claimDuplicateShield } = require('../utils/duplicateShield');

function parseColor(hex, fallback) {
  const clean = String(hex || '').replace('#', '');
  const parsed = parseInt(clean, 16);
  return Number.isFinite(parsed) ? parsed : fallback;
}

module.exports = {
  name: Events.GuildMemberAdd,
  async execute(member, client) {
    await handleAntiRaidJoin(member).catch(error => console.error('Anti-raid tracking failed:', error));
    await handleMemberJoin(member).catch(error => console.error('Invite join tracking failed:', error));

    const config = await GuildConfig.findOne({ guildId: member.guild.id }).catch(() => null);

    const dashboardAutoRoleId = config?.autoRole?.enabled ? config.autoRole.roleId : null;
    const autoRoleId = dashboardAutoRoleId || process.env.AUTO_ROLE_ID;
    if (autoRoleId) {
      const role = member.guild.roles.cache.get(autoRoleId);
      if (role) await member.roles.add(role).catch(console.error);
    }

    const welcome = config?.welcome;
    const welcomeChannelId = welcome?.enabled ? welcome.channelId : process.env.WELCOME_CHANNEL_ID;
    if (welcomeChannelId) {
      const channel = member.guild.channels.cache.get(welcomeChannelId);
      if (channel) {
        const shouldSendWelcome = await claimDuplicateShield(`welcome:${member.guild.id}:${member.id}:${channel.id}`);
        if (shouldSendWelcome) {
          const content = fillTemplate(welcome?.message || 'Welcome to the server, {user}! 🎉', member, 'welcome');

          if (welcome?.image?.enabled) {
            const attachment = await createWelcomeImage(member, welcome.image, 'welcome');
            await channel.send({ content, files: [attachment] }).catch(console.error);
          } else {
            const embed = new EmbedBuilder()
              .setColor(parseColor(welcome?.embedColor, 0x2ecc71))
              .setTitle(`👋 Welcome to ${member.guild.name}!`)
              .setDescription(content)
              .setThumbnail(member.user.displayAvatarURL({ size: 256 }))
              .setTimestamp();

            await channel.send({ embeds: [embed] }).catch(console.error);
          }
        }
      }
    }

    if (welcome?.dmMessage) {
      const shouldSendDm = await claimDuplicateShield(`welcome-dm:${member.guild.id}:${member.id}`);
      if (shouldSendDm) {
        const dmMessage = fillTemplate(welcome.dmMessage, member, 'welcome');
        await member.send(dmMessage).catch(() => {});
      }
    }
  },
};
