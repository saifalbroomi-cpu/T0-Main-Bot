const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('help')
    .setDescription('Get help with T-0 systems')
    .addSubcommand(sub =>
      sub.setName('setup')
        .setDescription('Show the recommended setup steps for T-0')
    ),

  async execute(interaction) {
    const sub = interaction.options.getSubcommand();
    await interaction.deferReply({ ephemeral: true });

    if (sub === 'setup') {
      const embed = new EmbedBuilder()
        .setColor(0x5865f2)
        .setTitle('T-0 Setup Guide')
        .setDescription('Use this checklist to set up the main server systems in a clean order.')
        .addFields(
          {
            name: '1. Core Channels',
            value: [
              '`/logs setup` - set log channels',
              '`/dashboard` - get the dashboard link',
              '`/botstatuslog setup` - online/offline bot logs',
            ].join('\n'),
            inline: false,
          },
          {
            name: '2. Member Flow',
            value: [
              '`/welcome setup` - welcome messages',
              '`/reactionrole panel` - self roles panel',
              '`/ticket setup` - support tickets',
            ].join('\n'),
            inline: false,
          },
          {
            name: '3. Economy',
            value: [
              '`/economy balance` or `/wallet` - check money',
              '`/job list` - jobs system',
              '`/business list` - passive income',
              '`/stock market` - stocks',
              '`/marketconfig channels` - stock log channels',
            ].join('\n'),
            inline: false,
          },
          {
            name: '4. Engagement',
            value: [
              '`/achievements progress` - achievement progress',
              '`/games list` or `/g list` - mini-games',
              '`/suggestconfig setup` - suggestions system',
              '`/afk` or `/away` - AFK system',
            ].join('\n'),
            inline: false,
          },
          {
            name: '5. Safety',
            value: [
              '`/automod status` - AutoMod settings',
              '`/security status` - anti-raid / anti-nuke',
              '`/backup create` - create a server config backup',
            ].join('\n'),
            inline: false,
          },
          {
            name: 'Notes',
            value: [
              'Put T-0 role above roles it needs to manage.',
              'Use real category channels for tickets, not text channels.',
              'Keep dangerous admin commands limited to staff roles.',
            ].join('\n'),
            inline: false,
          },
        )
        .setFooter({ text: 'More help sections can be added after the admin bot split.' })
        .setTimestamp();

      return interaction.editReply({ embeds: [embed] });
    }
  },
};
