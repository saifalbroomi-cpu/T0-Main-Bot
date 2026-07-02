const {
  SlashCommandBuilder,
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  PermissionFlagsBits,
} = require('discord.js');

const DEFAULT_DASHBOARD_URL = 'https://t0-dashboard-git-main-sawa-s-projects2.vercel.app';

function getDashboardBaseUrl() {
  return (process.env.DASHBOARD_URL || DEFAULT_DASHBOARD_URL).replace(/\/$/, '');
}

function buildCommand(name, description) {
  return new SlashCommandBuilder()
    .setName(name)
    .setDescription(description)
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addBooleanOption(opt =>
      opt.setName('public')
        .setDescription('Post the dashboard link publicly in this channel')
        .setRequired(false)
    );
}

async function execute(interaction) {
  const makePublic = interaction.options.getBoolean('public') ?? false;
  const dashboardUrl = `${getDashboardBaseUrl()}/dashboard/${interaction.guildId}`;

  const embed = new EmbedBuilder()
    .setColor(0x5865f2)
    .setTitle('📊 T-0 Dashboard')
    .setDescription(`Open the dashboard for **${interaction.guild.name}**.`)
    .addFields({ name: 'Access', value: 'Only users with the correct Discord permissions can manage this server dashboard.' })
    .setTimestamp();

  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setLabel('Open Dashboard')
      .setStyle(ButtonStyle.Link)
      .setURL(dashboardUrl)
  );

  return interaction.reply({
    embeds: [embed],
    components: [row],
    ephemeral: !makePublic,
  });
}

module.exports = [
  {
    data: buildCommand('dashboard', 'Send the server dashboard link'),
    execute,
  },
  {
    data: buildCommand('dash', 'Shortcut for /dashboard'),
    execute,
  },
];
