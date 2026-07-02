const { SlashCommandBuilder, EmbedBuilder, PermissionFlagsBits } = require('discord.js');
const GuildConfig = require('../../models/GuildConfig');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('automod')
    .setDescription('Configure the auto moderation system')
    .addSubcommand(sub =>
      sub.setName('toggle')
        .setDescription('Toggle automod on or off')
    )
    .addSubcommand(sub =>
      sub.setName('antispam')
        .setDescription('Configure anti spam')
        .addBooleanOption(opt => opt.setName('enabled').setDescription('Enable anti spam').setRequired(true))
        .addIntegerOption(opt => opt.setName('max_messages').setDescription('Max messages before action (default 5)').setMinValue(2).setMaxValue(20))
        .addIntegerOption(opt => opt.setName('interval').setDescription('Time interval in seconds (default 5)').setMinValue(1).setMaxValue(30))
    )
    .addSubcommand(sub =>
      sub.setName('antiinvite')
        .setDescription('Toggle anti invite links')
        .addBooleanOption(opt => opt.setName('enabled').setDescription('Enable anti invite').setRequired(true))
    )
    .addSubcommand(sub =>
      sub.setName('antilink')
        .setDescription('Toggle anti links')
        .addBooleanOption(opt => opt.setName('enabled').setDescription('Enable anti link').setRequired(true))
    )
    .addSubcommand(sub =>
      sub.setName('antimention')
        .setDescription('Configure anti mass mention')
        .addBooleanOption(opt => opt.setName('enabled').setDescription('Enable anti mention').setRequired(true))
        .addIntegerOption(opt => opt.setName('max_mentions').setDescription('Max mentions before action (default 5)').setMinValue(2).setMaxValue(20))
    )
    .addSubcommand(sub =>
      sub.setName('badwords')
        .setDescription('Manage bad words filter')
        .addStringOption(opt =>
          opt.setName('action')
            .setDescription('Action to perform')
            .setRequired(true)
            .addChoices(
              { name: 'Enable', value: 'enable' },
              { name: 'Disable', value: 'disable' },
              { name: 'Add word', value: 'add' },
              { name: 'Remove word', value: 'remove' },
              { name: 'List words', value: 'list' },
            )
        )
        .addStringOption(opt => opt.setName('word').setDescription('Word to add or remove'))
    )
    .addSubcommand(sub =>
      sub.setName('punishment')
        .setDescription('Set punishment for automod violations')
        .addStringOption(opt =>
          opt.setName('type')
            .setDescription('Punishment type')
            .setRequired(true)
            .addChoices(
              { name: 'Warn only', value: 'warn' },
              { name: 'Timeout', value: 'timeout' },
              { name: 'Kick', value: 'kick' },
              { name: 'Ban', value: 'ban' },
            )
        )
        .addIntegerOption(opt => opt.setName('warn_threshold').setDescription('Warnings before punishment (default 3)').setMinValue(1).setMaxValue(10))
        .addIntegerOption(opt => opt.setName('timeout_duration').setDescription('Timeout duration in minutes (default 5)').setMinValue(1).setMaxValue(1440))
    )
    .addSubcommand(sub =>
      sub.setName('status')
        .setDescription('View current automod configuration')
    )
    .addSubcommand(sub =>
      sub.setName('ignorechannel')
        .setDescription('Ignore a channel from automod')
        .addChannelOption(opt => opt.setName('channel').setDescription('Channel to ignore').setRequired(true))
    )
    .addSubcommand(sub =>
      sub.setName('ignorerole')
        .setDescription('Ignore a role from automod')
        .addRoleOption(opt => opt.setName('role').setDescription('Role to ignore').setRequired(true))
    )
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild),

  async execute(interaction) {
    const sub = interaction.options.getSubcommand();
    await interaction.deferReply({ ephemeral: true });

    let config = await GuildConfig.findOne({ guildId: interaction.guildId });
    if (!config) {
      config = new GuildConfig({ guildId: interaction.guildId });
    }

    if (sub === 'toggle') {
      config.automod.enabled = !config.automod.enabled;
      await config.save();
      return interaction.editReply({
        embeds: [new EmbedBuilder()
          .setColor(config.automod.enabled ? 0x2ecc71 : 0xe74c3c)
          .setTitle(`🛡️ AutoMod ${config.automod.enabled ? 'Enabled ✅' : 'Disabled ❌'}`)
          .setTimestamp()
        ],
      });
    }

    if (sub === 'antispam') {
      const enabled = interaction.options.getBoolean('enabled');
      const maxMessages = interaction.options.getInteger('max_messages') ?? config.automod.antiSpam?.maxMessages ?? 5;
      const interval = interaction.options.getInteger('interval') ?? config.automod.antiSpam?.interval ?? 5;

      config.automod.antiSpam = { enabled, maxMessages, interval };
      await config.save();

      return interaction.editReply({
        embeds: [new EmbedBuilder()
          .setColor(enabled ? 0x2ecc71 : 0xe74c3c)
          .setTitle(`🚫 Anti Spam ${enabled ? 'Enabled' : 'Disabled'}`)
          .addFields(
            { name: 'Max Messages', value: `${maxMessages}`, inline: true },
            { name: 'Interval', value: `${interval}s`, inline: true },
          )
          .setTimestamp()
        ],
      });
    }

    if (sub === 'antiinvite') {
      const enabled = interaction.options.getBoolean('enabled');
      config.automod.antiInvite = enabled;
      await config.save();
      return interaction.editReply({
        embeds: [new EmbedBuilder()
          .setColor(enabled ? 0x2ecc71 : 0xe74c3c)
          .setTitle(`🔗 Anti Invite ${enabled ? 'Enabled' : 'Disabled'}`)
          .setTimestamp()
        ],
      });
    }

    if (sub === 'antilink') {
      const enabled = interaction.options.getBoolean('enabled');
      config.automod.antiLink = enabled;
      await config.save();
      return interaction.editReply({
        embeds: [new EmbedBuilder()
          .setColor(enabled ? 0x2ecc71 : 0xe74c3c)
          .setTitle(`🔗 Anti Link ${enabled ? 'Enabled' : 'Disabled'}`)
          .setTimestamp()
        ],
      });
    }

    if (sub === 'antimention') {
      const enabled = interaction.options.getBoolean('enabled');
      const maxMentions = interaction.options.getInteger('max_mentions') ?? 5;
      config.automod.antiMassMention = { enabled, maxMentions };
      await config.save();
      return interaction.editReply({
        embeds: [new EmbedBuilder()
          .setColor(enabled ? 0x2ecc71 : 0xe74c3c)
          .setTitle(`📢 Anti Mass Mention ${enabled ? 'Enabled' : 'Disabled'}`)
          .addFields({ name: 'Max Mentions', value: `${maxMentions}`, inline: true })
          .setTimestamp()
        ],
      });
    }

    if (sub === 'badwords') {
      const action = interaction.options.getString('action');
      const word = interaction.options.getString('word');

      if (action === 'enable') {
        config.automod.badWords.enabled = true;
        await config.save();
        return interaction.editReply('✅ Bad words filter enabled!');
      }

      if (action === 'disable') {
        config.automod.badWords.enabled = false;
        await config.save();
        return interaction.editReply('❌ Bad words filter disabled!');
      }

      if (action === 'add') {
        if (!word) return interaction.editReply('❌ Please provide a word to add!');
        if (!config.automod.badWords.words.includes(word.toLowerCase())) {
          config.automod.badWords.words.push(word.toLowerCase());
          await config.save();
        }
        return interaction.editReply(`✅ Added **${word}** to the bad words list!`);
      }

      if (action === 'remove') {
        if (!word) return interaction.editReply('❌ Please provide a word to remove!');
        config.automod.badWords.words = config.automod.badWords.words.filter(w => w !== word.toLowerCase());
        await config.save();
        return interaction.editReply(`✅ Removed **${word}** from the bad words list!`);
      }

      if (action === 'list') {
        const words = config.automod.badWords.words;
        return interaction.editReply({
          embeds: [new EmbedBuilder()
            .setColor(0x5865f2)
            .setTitle('🚫 Bad Words List')
            .setDescription(words.length ? words.map(w => `\`${w}\``).join(', ') : 'No words added yet!')
            .setTimestamp()
          ],
        });
      }
    }

    if (sub === 'punishment') {
      const type = interaction.options.getString('type');
      const warnThreshold = interaction.options.getInteger('warn_threshold') ?? 3;
      const timeoutDuration = (interaction.options.getInteger('timeout_duration') ?? 5) * 60000;

      config.automod.punishment = { type, duration: timeoutDuration, warnThreshold };
      await config.save();

      return interaction.editReply({
        embeds: [new EmbedBuilder()
          .setColor(0x5865f2)
          .setTitle('⚖️ Punishment Updated!')
          .addFields(
            { name: 'Type', value: type, inline: true },
            { name: 'Warn Threshold', value: `${warnThreshold} warnings`, inline: true },
            { name: 'Timeout Duration', value: type === 'timeout' ? `${timeoutDuration / 60000} minutes` : 'N/A', inline: true },
          )
          .setTimestamp()
        ],
      });
    }

    if (sub === 'status') {
      const { automod } = config;
      return interaction.editReply({
        embeds: [new EmbedBuilder()
          .setColor(0x5865f2)
          .setTitle('🛡️ AutoMod Status')
          .addFields(
            { name: '📢 Status', value: automod.enabled ? '✅ Enabled' : '❌ Disabled', inline: true },
            { name: '🚫 Anti Spam', value: automod.antiSpam?.enabled ? '✅' : '❌', inline: true },
            { name: '🔗 Anti Invite', value: automod.antiInvite ? '✅' : '❌', inline: true },
            { name: '🔗 Anti Link', value: automod.antiLink ? '✅' : '❌', inline: true },
            { name: '📢 Anti Mention', value: automod.antiMassMention?.enabled ? '✅' : '❌', inline: true },
            { name: '🤬 Bad Words', value: automod.badWords?.enabled ? '✅' : '❌', inline: true },
            { name: '⚖️ Punishment', value: automod.punishment?.type || 'warn', inline: true },
            { name: '⚠️ Warn Threshold', value: `${automod.punishment?.warnThreshold || 3}`, inline: true },
            { name: '🚫 Ignored Roles', value: automod.ignoredRoles?.length ? automod.ignoredRoles.map(r => `<@&${r}>`).join(', ') : 'None', inline: false },
            { name: '🚫 Ignored Channels', value: automod.ignoredChannels?.length ? automod.ignoredChannels.map(c => `<#${c}>`).join(', ') : 'None', inline: false },
          )
          .setTimestamp()
        ],
      });
    }

    if (sub === 'ignorechannel') {
      const channel = interaction.options.getChannel('channel');
      if (!config.automod.ignoredChannels.includes(channel.id)) {
        config.automod.ignoredChannels.push(channel.id);
        await config.save();
        return interaction.editReply(`✅ <#${channel.id}> is now ignored by AutoMod!`);
      }
      return interaction.editReply(`❌ That channel is already ignored!`);
    }

    if (sub === 'ignorerole') {
      const role = interaction.options.getRole('role');
      if (!config.automod.ignoredRoles.includes(role.id)) {
        config.automod.ignoredRoles.push(role.id);
        await config.save();
        return interaction.editReply(`✅ <@&${role.id}> is now ignored by AutoMod!`);
      }
      return interaction.editReply(`❌ That role is already ignored!`);
    }
  },
};
