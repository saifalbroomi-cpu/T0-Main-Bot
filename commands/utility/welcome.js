const { SlashCommandBuilder, EmbedBuilder, PermissionFlagsBits } = require('discord.js');
const GuildConfig = require('../../models/GuildConfig');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('welcome')
    .setDescription('Configure the welcome system')
    .addSubcommand(sub =>
      sub.setName('setup')
        .setDescription('Set up the welcome system')
        .addChannelOption(opt => opt.setName('welcome_channel').setDescription('Channel for welcome messages').setRequired(true))
        .addChannelOption(opt => opt.setName('leave_channel').setDescription('Channel for leave messages').setRequired(true))
        .addRoleOption(opt => opt.setName('auto_role').setDescription('Role to give new members'))
        .addStringOption(opt => opt.setName('welcome_message').setDescription('Custom welcome message. Use {user}, {server}, {count}'))
        .addStringOption(opt => opt.setName('leave_message').setDescription('Custom leave message. Use {username}, {server}'))
        .addStringOption(opt => opt.setName('dm_message').setDescription('Custom DM message. Use {user}, {server}'))
    )
    .addSubcommand(sub =>
      sub.setName('toggle')
        .setDescription('Toggle welcome system on or off')
    )
    .addSubcommand(sub =>
      sub.setName('status')
        .setDescription('View current welcome configuration')
    )
    .addSubcommand(sub =>
      sub.setName('test')
        .setDescription('Test the welcome message')
    )
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild),

  async execute(interaction) {
    const sub = interaction.options.getSubcommand();
    await interaction.deferReply({ ephemeral: true });

    let config = await GuildConfig.findOne({ guildId: interaction.guildId });
    if (!config) {
      config = new GuildConfig({ guildId: interaction.guildId });
    }

    if (sub === 'setup') {
      const welcomeChannel = interaction.options.getChannel('welcome_channel');
      const leaveChannel = interaction.options.getChannel('leave_channel');
      const autoRole = interaction.options.getRole('auto_role');
      const welcomeMessage = interaction.options.getString('welcome_message');
      const leaveMessage = interaction.options.getString('leave_message');
      const dmMessage = interaction.options.getString('dm_message');

      config.welcome.channelId = welcomeChannel.id;
      config.welcome.enabled = true;
      config.leave.channelId = leaveChannel.id;
      config.leave.enabled = true;

      if (autoRole) {
        config.autoRole.roleId = autoRole.id;
        config.autoRole.enabled = true;
      }
      if (welcomeMessage) config.welcome.message = welcomeMessage;
      if (leaveMessage) config.leave.message = leaveMessage;
      if (dmMessage) config.welcome.dmMessage = dmMessage;

      await config.save();

      const embed = new EmbedBuilder()
        .setColor(0x2ecc71)
        .setTitle('👋 Welcome System Configured!')
        .addFields(
          { name: '📢 Welcome Channel', value: `<#${welcomeChannel.id}>`, inline: true },
          { name: '🚪 Leave Channel', value: `<#${leaveChannel.id}>`, inline: true },
          { name: '🎭 Auto Role', value: autoRole ? `<@&${autoRole.id}>` : 'Not set', inline: true },
          { name: '💬 Welcome Message', value: welcomeMessage || 'Default', inline: false },
          { name: '🚪 Leave Message', value: leaveMessage || 'Default', inline: false },
          { name: '📩 DM Message', value: dmMessage || 'Default', inline: false },
        )
        .setTimestamp();

      return interaction.editReply({ embeds: [embed] });
    }

    if (sub === 'toggle') {
      config.welcome.enabled = !config.welcome.enabled;
      config.leave.enabled = config.welcome.enabled;
      await config.save();

      const embed = new EmbedBuilder()
        .setColor(config.welcome.enabled ? 0x2ecc71 : 0xe74c3c)
        .setTitle(`👋 Welcome System ${config.welcome.enabled ? 'Enabled ✅' : 'Disabled ❌'}`)
        .setTimestamp();

      return interaction.editReply({ embeds: [embed] });
    }

    if (sub === 'status') {
      const embed = new EmbedBuilder()
        .setColor(0x5865f2)
        .setTitle('👋 Welcome System Status')
        .addFields(
          { name: '📢 Status', value: config.welcome.enabled ? '✅ Enabled' : '❌ Disabled', inline: true },
          { name: '📢 Welcome Channel', value: config.welcome.channelId ? `<#${config.welcome.channelId}>` : '❌ Not set', inline: true },
          { name: '🚪 Leave Channel', value: config.leave.channelId ? `<#${config.leave.channelId}>` : '❌ Not set', inline: true },
          { name: '🎭 Auto Role', value: config.autoRole.roleId ? `<@&${config.autoRole.roleId}>` : '❌ Not set', inline: true },
          { name: '💬 Welcome Message', value: config.welcome.message || 'Default', inline: false },
          { name: '🚪 Leave Message', value: config.leave.message || 'Default', inline: false },
          { name: '📩 DM Message', value: config.welcome.dmMessage || 'Default', inline: false },
        )
        .setTimestamp();

      return interaction.editReply({ embeds: [embed] });
    }

    if (sub === 'test') {
      const member = interaction.member;
      const guild = interaction.guild;

      // Test welcome embed
      const welcomeChannel = config.welcome.channelId
        ? guild.channels.cache.get(config.welcome.channelId)
        : interaction.channel;

      if (welcomeChannel) {
        const welcomeMsg = (config.welcome.message || 'Welcome to the server, {user}! 🎉')
          .replace('{user}', member.toString())
          .replace('{server}', guild.name)
          .replace('{count}', guild.memberCount);

        const embed = new EmbedBuilder()
          .setColor(0x5865f2)
          .setTitle(`👋 Welcome to ${guild.name}!`)
          .setDescription(welcomeMsg)
          .setThumbnail(member.user.displayAvatarURL({ size: 256 }))
          .addFields(
            { name: '👥 Member Count', value: `You are member #${guild.memberCount}!`, inline: true },
            { name: '📅 Account Created', value: `<t:${Math.floor(member.user.createdTimestamp / 1000)}:R>`, inline: true },
          )
          .setImage('https://i.imgur.com/wSTFkRM.png')
          .setFooter({ text: `Welcome to ${guild.name}!` })
          .setTimestamp();

        await welcomeChannel.send({ embeds: [embed] });
      }

      // Test DM
      const dmMsg = (config.welcome.dmMessage || 'Welcome to **{server}**! We are glad to have you here. Feel free to introduce yourself!')
        .replace('{user}', member.user.username)
        .replace('{server}', guild.name);

      const dmEmbed = new EmbedBuilder()
        .setColor(0x5865f2)
        .setTitle(`👋 Welcome to ${guild.name}!`)
        .setDescription(dmMsg)
        .setThumbnail(guild.iconURL({ size: 256 }))
        .addFields(
          { name: '📜 Rules', value: 'Please read the rules and follow them!', inline: false },
          { name: '🎭 Roles', value: 'Head to the roles channel to get your roles!', inline: false },
          { name: '💬 Chat', value: 'Feel free to chat in the general channel!', inline: false },
          { name: '🆘 Support', value: 'If you need help, open a ticket!', inline: false },
        )
        .setFooter({ text: `${guild.name} • Welcome!` })
        .setTimestamp();

      await member.user.send({ embeds: [dmEmbed] }).catch(() => {});

      return interaction.editReply('✅ Test welcome message and DM sent!');
    }
  },
};
