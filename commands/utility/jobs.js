const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');
const Economy = require('../../models/Economy');
const { syncEconomyStats } = require('../../utils/achievementManager');

const JOBS = [
  { id: 'developer', name: 'Developer', emoji: '💻', salary: [800, 1500], cooldown: 3600000, description: 'Write code and build apps' },
  { id: 'doctor', name: 'Doctor', emoji: '🏥', salary: [700, 1200], cooldown: 3600000, description: 'Treat patients and save lives' },
  { id: 'teacher', name: 'Teacher', emoji: '📚', salary: [400, 700], cooldown: 3600000, description: 'Educate the next generation' },
  { id: 'chef', name: '👨‍🍳 Chef', emoji: '👨‍🍳', salary: [350, 650], cooldown: 3600000, description: 'Cook delicious meals' },
  { id: 'streamer', name: 'Streamer', emoji: '🎮', salary: [200, 1000], cooldown: 3600000, description: 'Stream games and entertain' },
  { id: 'police', name: 'Police Officer', emoji: '👮', salary: [450, 750], cooldown: 3600000, description: 'Protect and serve' },
  { id: 'miner', name: 'Miner', emoji: '⛏️', salary: [300, 600], cooldown: 3600000, description: 'Mine resources underground' },
  { id: 'trader', name: 'Trader', emoji: '📊', salary: [500, 1800], cooldown: 3600000, description: 'Buy and sell in markets' },
];

async function getOrCreate(userId, guildId) {
  let user = await Economy.findOne({ userId, guildId });
  if (!user) {
    user = new Economy({ userId, guildId });
    await user.save();
  }
  return user;
}

function getCooldownText(lastWork, cooldown) {
  if (!lastWork) return null;
  const remaining = cooldown - (Date.now() - lastWork.getTime());
  if (remaining <= 0) return null;
  const mins = Math.floor(remaining / 60000);
  const secs = Math.floor((remaining % 60000) / 1000);
  return `${mins}m ${secs}s`;
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName('job')
    .setDescription('Jobs system')
    .addSubcommand(sub =>
      sub.setName('list')
        .setDescription('View all available jobs')
    )
    .addSubcommand(sub =>
      sub.setName('apply')
        .setDescription('Apply for a job')
        .addStringOption(opt =>
          opt.setName('job')
            .setDescription('Job to apply for')
            .setRequired(true)
            .addChoices(...JOBS.map(j => ({ name: `${j.emoji} ${j.name.replace(/^👨‍🍳 /, '')}`, value: j.id })))
        )
    )
    .addSubcommand(sub =>
      sub.setName('resign')
        .setDescription('Resign from your current job')
    )
    .addSubcommand(sub =>
      sub.setName('work')
        .setDescription('Work your job and earn salary')
    )
    .addSubcommand(sub =>
      sub.setName('profile')
        .setDescription('View your job profile')
        .addUserOption(opt => opt.setName('user').setDescription('User to check'))
    ),

  async execute(interaction) {
    const sub = interaction.options.getSubcommand();
    await interaction.deferReply();

    if (sub === 'list') {
      const embed = new EmbedBuilder()
        .setColor(0x5865f2)
        .setTitle('💼 Available Jobs')
        .setDescription('Use `/job apply <job>` to apply for a job!\nUse `/job work` every hour to earn your salary.')
        .addFields(
          JOBS.map(j => ({
            name: `${j.emoji} ${j.name.replace(/^👨‍🍳 /, '')}`,
            value: `💰 **${j.salary[0]}-${j.salary[1]}** coins/hour\n${j.description}`,
            inline: true,
          }))
        )
        .setFooter({ text: 'Changing jobs no longer resets your /job work cooldown.' })
        .setTimestamp();

      return interaction.editReply({ embeds: [embed] });
    }

    if (sub === 'apply') {
      const jobId = interaction.options.getString('job');
      const job = JOBS.find(j => j.id === jobId);
      const user = await getOrCreate(interaction.user.id, interaction.guildId);

      if (user.job === jobId) {
        return interaction.editReply(`❌ You already work as a **${job.emoji} ${job.name.replace(/^👨‍🍳 /, '')}**!`);
      }

      const cooldownText = getCooldownText(user.lastWork, job.cooldown);
      user.job = jobId;
      await user.save();

      const embed = new EmbedBuilder()
        .setColor(0x2ecc71)
        .setTitle('💼 Job Application Accepted!')
        .setDescription(`You are now working as a **${job.emoji} ${job.name.replace(/^👨‍🍳 /, '')}**!`)
        .addFields(
          { name: '💰 Salary', value: `${job.salary[0]}-${job.salary[1]} coins/hour`, inline: true },
          { name: '⏰ Cooldown', value: cooldownText ? `Still active: ${cooldownText}` : 'Ready to work', inline: true },
          { name: '📋 Description', value: job.description, inline: false },
        )
        .setFooter({ text: 'Changing jobs does not reset your work cooldown.' })
        .setTimestamp();

      return interaction.editReply({ embeds: [embed] });
    }

    if (sub === 'resign') {
      const user = await getOrCreate(interaction.user.id, interaction.guildId);

      if (!user.job) {
        return interaction.editReply('❌ You don\'t have a job to resign from!');
      }

      const job = JOBS.find(j => j.id === user.job);
      user.job = null;
      await user.save();

      return interaction.editReply(`✅ You resigned from **${job?.emoji} ${job?.name.replace(/^👨‍🍳 /, '')}**. Your /job work cooldown stays saved.`);
    }

    if (sub === 'work') {
      const user = await getOrCreate(interaction.user.id, interaction.guildId);

      if (!user.job) {
        return interaction.editReply('❌ You don\'t have a job! Use `/job apply` to get one.');
      }

      const job = JOBS.find(j => j.id === user.job);
      if (!job) {
        user.job = null;
        await user.save();
        return interaction.editReply('❌ Your job no longer exists! Please apply for a new one.');
      }

      const cooldownText = getCooldownText(user.lastWork, job.cooldown);
      if (cooldownText) {
        return interaction.editReply(`⏰ You already worked recently! Come back in **${cooldownText}**.`);
      }

      const earned = Math.floor(Math.random() * (job.salary[1] - job.salary[0] + 1)) + job.salary[0];
      user.balance += earned;
      user.lastWork = new Date();
      await user.save();
      await syncEconomyStats(interaction.guild, interaction.user.id, interaction.channel);

      const workMessages = {
        developer: ['You fixed a critical bug and got a bonus!', 'You shipped a new feature!', 'You reviewed PRs all day.'],
        doctor: ['You performed a successful surgery!', 'You treated 20 patients today.', 'You saved a life!'],
        teacher: ['You taught an amazing class!', 'Your students aced their exams!', 'You graded papers all evening.'],
        chef: ['Your dish got 5 stars!', 'You cooked for a full restaurant.', 'You invented a new recipe!'],
        streamer: ['Your stream went viral!', 'You hit 1000 viewers!', 'Donations came in during your stream.'],
        police: ['You caught a criminal!', 'You patrolled the streets safely.', 'You helped a citizen in need.'],
        miner: ['You found rare gems!', 'You mined deep into the earth.', 'You struck a rich vein!'],
        trader: ['You made a great trade!', 'The market was in your favor today.', 'You bought low and sold high!'],
      };

      const messages = workMessages[job.id] || ['You worked hard today!'];
      const randomMsg = messages[Math.floor(Math.random() * messages.length)];

      const embed = new EmbedBuilder()
        .setColor(0x2ecc71)
        .setTitle(`${job.emoji} Work Complete!`)
        .setDescription(`*${randomMsg}*`)
        .addFields(
          { name: '💰 Earned', value: `🪙 ${earned.toLocaleString()} coins`, inline: true },
          { name: '👛 New Balance', value: `🪙 ${user.balance.toLocaleString()} coins`, inline: true },
          { name: '⏰ Next Work', value: 'In 1 hour', inline: true },
        )
        .setTimestamp();

      return interaction.editReply({ embeds: [embed] });
    }

    if (sub === 'profile') {
      const target = interaction.options.getUser('user') ?? interaction.user;
      const user = await getOrCreate(target.id, interaction.guildId);
      const job = JOBS.find(j => j.id === user.job);
      await syncEconomyStats(interaction.guild, target.id, interaction.channel);

      let workStatus = '✅ Ready to work!';
      if (job) {
        const cooldownText = getCooldownText(user.lastWork, job.cooldown);
        if (cooldownText) workStatus = `⏰ Ready in ${cooldownText}`;
      }

      const embed = new EmbedBuilder()
        .setColor(0x5865f2)
        .setTitle(`💼 ${target.username}'s Job Profile`)
        .setThumbnail(target.displayAvatarURL({ size: 256 }))
        .addFields(
          { name: '💼 Job', value: job ? `${job.emoji} ${job.name.replace(/^👨‍🍳 /, '')}` : '❌ Unemployed', inline: true },
          { name: '💰 Salary', value: job ? `${job.salary[0]}-${job.salary[1]}/hr` : 'N/A', inline: true },
          { name: '🔨 Work Status', value: workStatus, inline: true },
          { name: '👛 Wallet', value: `🪙 ${user.balance.toLocaleString()}`, inline: true },
          { name: '🏦 Bank', value: `🪙 ${user.bank.toLocaleString()}`, inline: true },
        )
        .setTimestamp();

      return interaction.editReply({ embeds: [embed] });
    }
  },
};
