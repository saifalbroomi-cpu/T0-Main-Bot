const { Events } = require('discord.js');
const { isCommandDisabled } = require('../utils/commandControls');

async function safeCommandReply(interaction, options) {
  try {
    if (interaction.deferred || interaction.replied) {
      return await interaction.editReply(options);
    }

    return await interaction.reply(options);
  } catch (err) {
    if (err.code !== 10062 && err.code !== 40060) {
      throw err;
    }
  }
}

async function safeDefer(interaction) {
  try {
    if (!interaction.deferred && !interaction.replied) {
      await interaction.deferReply();
    }
    return true;
  } catch (err) {
    if (err.code !== 10062 && err.code !== 40060) {
      throw err;
    }

    console.warn('Skipped stale or already-acknowledged defer:', err.message);
    return false;
  }
}

module.exports = {
  name: Events.InteractionCreate,
  async execute(interaction, client) {
    try {
      if (!interaction.isChatInputCommand()) return;

      const command = client.commands.get(interaction.commandName);
      if (!command) return;

      if (command.deferEarly) {
        const deferred = await safeDefer(interaction);
        if (!deferred) return;
      }

      if (await isCommandDisabled(interaction.guildId, interaction.commandName)) {
        return safeCommandReply(interaction, {
          content: 'This command is disabled in this server.',
          ephemeral: true,
        });
      }

      const { cooldowns } = client;
      if (!cooldowns.has(command.data.name)) {
        cooldowns.set(command.data.name, new Map());
      }

      const now = Date.now();
      const timestamps = cooldowns.get(command.data.name);
      const cooldownAmount = (command.cooldown ?? 3) * 1000;

      if (timestamps.has(interaction.user.id)) {
        const expiration = timestamps.get(interaction.user.id) + cooldownAmount;
        if (now < expiration) {
          const remaining = ((expiration - now) / 1000).toFixed(1);
          return safeCommandReply(interaction, {
            content: `Please wait **${remaining}s** before using \`/${command.data.name}\` again.`,
            ephemeral: true,
          });
        }
      }

      timestamps.set(interaction.user.id, now);
      setTimeout(() => timestamps.delete(interaction.user.id), cooldownAmount);

      await command.execute(interaction);
    } catch (err) {
      if (err.code === 10062 || err.code === 40060) {
        console.warn('Ignored stale or already-acknowledged interaction:', err.message);
        return;
      }

      console.error(`Error running /${interaction.commandName}:`, err);
      await safeCommandReply(interaction, {
        content: 'An error occurred while running this command.',
        ephemeral: true,
      });
    }
  },
};
