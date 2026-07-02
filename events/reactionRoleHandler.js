const { Events } = require('discord.js');
const ReactionRole = require('../models/ReactionRole');

function isInteractionStateError(err) {
  return err?.code === 10062 || err?.code === 40060;
}

async function safeDefer(interaction) {
  try {
    if (!interaction.deferred && !interaction.replied) {
      await interaction.deferReply({ ephemeral: true });
    }
    return true;
  } catch (err) {
    if (isInteractionStateError(err)) return false;
    throw err;
  }
}

async function safeReply(interaction, content) {
  try {
    if (interaction.deferred || interaction.replied) {
      return await interaction.editReply(content);
    }
    return await interaction.reply({ content, ephemeral: true });
  } catch (err) {
    if (isInteractionStateError(err)) return null;
    throw err;
  }
}

module.exports = {
  name: Events.InteractionCreate,

  async execute(interaction) {
    if (!interaction.isButton()) return;
    if (!interaction.customId.startsWith('reaction_role_')) return;

    try {
      const deferred = await safeDefer(interaction);
      if (!deferred) return;

      const roleId = interaction.customId.replace('reaction_role_', '');

      const reactionRole = await ReactionRole.findOne({
        guildId: interaction.guildId,
        messageId: interaction.message.id,
        roleId,
      });

      if (!reactionRole) {
        return safeReply(interaction, 'This reaction role is no longer active.');
      }

      const role = interaction.guild.roles.cache.get(roleId);

      if (!role) {
        return safeReply(interaction, 'That role no longer exists.');
      }

      if (role.position >= interaction.guild.members.me.roles.highest.position) {
        return safeReply(interaction, 'I cannot manage this role because it is higher than my role.');
      }

      const member = interaction.member;

      if (member.roles.cache.has(roleId)) {
        await member.roles.remove(roleId);
        return safeReply(interaction, `Removed ${role} from you.`);
      }

      await member.roles.add(roleId);
      return safeReply(interaction, `Added ${role} to you.`);
    } catch (err) {
      if (isInteractionStateError(err)) return;
      console.error('Reaction role button error:', err);
      return safeReply(interaction, 'Something went wrong while updating your role.');
    }
  },
};
