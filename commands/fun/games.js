const { SlashCommandBuilder, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
const GuildConfig = require('../../models/GuildConfig');
const Economy = require('../../models/Economy');
const GameStats = require('../../models/GameStats');

const GAME_IDS = [
  'rps',
  'coinflip',
  'dice',
  'guess',
  'slots',
  'trivia',
  'blackjack',
  'highlow',
  'roulette',
  'mines',
  'basketball',
  'duel',
];

const GAME_NAMES = {
  rps: 'Rock Paper Scissors',
  coinflip: 'Coinflip',
  dice: 'Dice',
  guess: 'Guess Number',
  slots: 'Slots',
  trivia: 'Trivia',
  blackjack: 'Blackjack',
  highlow: 'High-Low Cards',
  roulette: 'Roulette',
  mines: 'Mines',
  basketball: 'Basketball',
  duel: 'Duel',
};

const TRIVIA = [
  { question: 'Which planet is known as the Red Planet?', answers: ['Mars', 'Venus', 'Jupiter', 'Mercury'], correct: 0 },
  { question: 'What does CPU stand for?', answers: ['Central Processing Unit', 'Computer Power Utility', 'Core Program Unit', 'Control Panel Unit'], correct: 0 },
  { question: 'How many bits are in one byte?', answers: ['4', '8', '16', '32'], correct: 1 },
  { question: 'Which company makes the GeForce RTX graphics cards?', answers: ['Apple', 'NVIDIA', 'BMW', 'PDO'], correct: 1 },
  { question: 'What is the capital of Oman?', answers: ['Salalah', 'Nizwa', 'Muscat', 'Sohar'], correct: 2 },
  { question: 'In Discord, what is a role mainly used for?', answers: ['Changing Wi-Fi', 'Permissions and identity', 'Deleting servers', 'Making bots sleep'], correct: 1 },
  { question: 'What does AFK usually mean?', answers: ['Away From Keyboard', 'All Fast Keys', 'Auto Fun Kick', 'Admin File Kit'], correct: 0 },
  { question: 'Which command system does T-0 mainly use?', answers: ['Slash commands', 'Smoke signals', 'Email forms', 'QR-only commands'], correct: 0 },
];

function buildCommand(name, description) {
  return new SlashCommandBuilder()
    .setName(name)
    .setDescription(description)
    .addSubcommand(sub =>
      sub.setName('list')
        .setDescription('Show available mini-games')
    )
    .addSubcommand(sub =>
      sub.setName('stats')
        .setDescription('View game stats')
        .addUserOption(opt => opt.setName('user').setDescription('User to check'))
    )
    .addSubcommand(sub =>
      sub.setName('leaderboard')
        .setDescription('Show the games leaderboard')
    )
    .addSubcommand(sub =>
      sub.setName('rps')
        .setDescription('Play rock paper scissors')
        .addStringOption(opt => opt.setName('choice').setDescription('Your choice').setRequired(true).addChoices(
          { name: 'Rock', value: 'rock' },
          { name: 'Paper', value: 'paper' },
          { name: 'Scissors', value: 'scissors' },
        ))
    )
    .addSubcommand(sub =>
      sub.setName('coinflip')
        .setDescription('Guess a coin flip')
        .addStringOption(opt => opt.setName('side').setDescription('Heads or tails').setRequired(true).addChoices(
          { name: 'Heads', value: 'heads' },
          { name: 'Tails', value: 'tails' },
        ))
    )
    .addSubcommand(sub =>
      sub.setName('dice')
        .setDescription('Roll dice')
        .addIntegerOption(opt => opt.setName('sides').setDescription('Sides on the dice').setMinValue(2).setMaxValue(100).setRequired(false))
        .addIntegerOption(opt => opt.setName('count').setDescription('Number of dice').setMinValue(1).setMaxValue(5).setRequired(false))
    )
    .addSubcommand(sub =>
      sub.setName('guess')
        .setDescription('Guess a number from 1 to 10')
        .addIntegerOption(opt => opt.setName('number').setDescription('Your guess').setRequired(true).setMinValue(1).setMaxValue(10))
    )
    .addSubcommand(sub =>
      sub.setName('slots')
        .setDescription('Spin a fun slot machine')
    )
    .addSubcommand(sub =>
      sub.setName('trivia')
        .setDescription('Answer a trivia question')
    )
    .addSubcommand(sub =>
      sub.setName('blackjack')
        .setDescription('Play a quick blackjack round')
    )
    .addSubcommand(sub =>
      sub.setName('highlow')
        .setDescription('Guess if the next card is higher or lower')
        .addStringOption(opt => opt.setName('choice').setDescription('Higher or lower').setRequired(true).addChoices(
          { name: 'Higher', value: 'higher' },
          { name: 'Lower', value: 'lower' },
        ))
    )
    .addSubcommand(sub =>
      sub.setName('roulette')
        .setDescription('Pick a roulette color')
        .addStringOption(opt => opt.setName('color').setDescription('Color to pick').setRequired(true).addChoices(
          { name: 'Red', value: 'red' },
          { name: 'Black', value: 'black' },
          { name: 'Green', value: 'green' },
        ))
    )
    .addSubcommand(sub =>
      sub.setName('mines')
        .setDescription('Pick a safe tile and avoid the mine')
        .addIntegerOption(opt => opt.setName('tile').setDescription('Tile number from 1 to 9').setRequired(true).setMinValue(1).setMaxValue(9))
    )
    .addSubcommand(sub =>
      sub.setName('basketball')
        .setDescription('Take a basketball shot')
        .addStringOption(opt => opt.setName('shot').setDescription('Shot type').setRequired(true).addChoices(
          { name: 'Layup', value: 'layup' },
          { name: 'Three Pointer', value: 'three' },
          { name: 'Dunk', value: 'dunk' },
        ))
    )
    .addSubcommand(sub =>
      sub.setName('duel')
        .setDescription('Challenge another member to a friendly duel')
        .addUserOption(opt => opt.setName('user').setDescription('Member to duel').setRequired(true))
    );
}

async function getStats(userId, guildId) {
  let stats = await GameStats.findOne({ userId, guildId });
  if (!stats) stats = await GameStats.create({ userId, guildId });
  return stats;
}

async function getEconomy(userId, guildId) {
  let economy = await Economy.findOne({ userId, guildId });
  if (!economy) economy = await Economy.create({ userId, guildId });
  return economy;
}

async function getGameConfig(guildId) {
  const config = await GuildConfig.findOne({ guildId });
  return config?.games || { enabled: true, economyRewards: false, minReward: 25, maxReward: 100, allowedChannelIds: [], disabledGames: [] };
}

function formatGameName(gameId) {
  return GAME_NAMES[gameId] || gameId;
}

async function ensureAllowed(interaction, gameId) {
  const config = await getGameConfig(interaction.guildId);
  if (!config.enabled) return 'Games are disabled on this server.';
  if ((config.disabledGames || []).includes(gameId)) return `${formatGameName(gameId)} is disabled on this server.`;
  if (config.allowedChannelIds?.length && !config.allowedChannelIds.includes(interaction.channelId)) {
    return 'Games can only be used in the configured game channels.';
  }
  return null;
}

async function awardReward(interaction, config, stats, won) {
  if (!won || !config.economyRewards) return 0;
  const min = Math.max(0, Number(config.minReward) || 25);
  const max = Math.max(min, Number(config.maxReward) || 100);
  const reward = Math.floor(Math.random() * (max - min + 1)) + min;
  const economy = await getEconomy(interaction.user.id, interaction.guildId);
  economy.balance += reward;
  stats.coinsEarned += reward;
  await economy.save();
  return reward;
}

async function recordGame(interaction, gameId, result) {
  const config = await getGameConfig(interaction.guildId);
  const stats = await getStats(interaction.user.id, interaction.guildId);
  stats.played += 1;

  if (result === 'win') {
    stats.wins += 1;
    stats.streak += 1;
    stats.bestStreak = Math.max(stats.bestStreak, stats.streak);
  } else if (result === 'loss') {
    stats.losses += 1;
    stats.streak = 0;
  } else {
    stats.draws += 1;
  }

  const reward = await awardReward(interaction, config, stats, result === 'win');
  await stats.save();
  return { stats, reward };
}

function resultColor(result) {
  if (result === 'win') return 0x2ecc71;
  if (result === 'loss') return 0xe74c3c;
  return 0xf1c40f;
}

async function sendResult(interaction, gameId, title, description, result, fields = []) {
  const { reward } = await recordGame(interaction, gameId, result);
  const embed = new EmbedBuilder()
    .setColor(resultColor(result))
    .setTitle(title)
    .setDescription(description)
    .addFields(fields)
    .setFooter({ text: reward ? `Reward: ${reward} coins` : 'T-0 Games' })
    .setTimestamp();
  return interaction.editReply({ embeds: [embed] });
}

function cardValue() {
  return Math.floor(Math.random() * 13) + 1;
}

function cardLabel(value) {
  return ({ 1: 'A', 11: 'J', 12: 'Q', 13: 'K' })[value] || String(value);
}

function drawBlackjackHand() {
  const cards = Array.from({ length: 2 }, cardValue);
  let total = cards.reduce((sum, value) => sum + Math.min(value, 10), 0);
  const aces = cards.filter(value => value === 1).length;
  for (let i = 0; i < aces && total + 10 <= 21; i += 1) total += 10;
  return { cards, total };
}

function blackjackResult(playerTotal, dealerTotal) {
  if (playerTotal > 21) return 'loss';
  if (dealerTotal > 21) return 'win';
  if (playerTotal > dealerTotal) return 'win';
  if (playerTotal < dealerTotal) return 'loss';
  return 'draw';
}

async function execute(interaction) {
  const sub = interaction.options.getSubcommand();

  if (sub === 'trivia') {
    const blocked = await ensureAllowed(interaction, 'trivia');
    if (blocked) return interaction.reply({ content: `❌ ${blocked}`, ephemeral: true });

    const question = TRIVIA[Math.floor(Math.random() * TRIVIA.length)];
    const row = new ActionRowBuilder().addComponents(
      question.answers.map((answer, index) => new ButtonBuilder()
        .setCustomId(`trivia_${index}`)
        .setLabel(`${String.fromCharCode(65 + index)}. ${answer}`.slice(0, 80))
        .setStyle(ButtonStyle.Secondary))
    );

    const embed = new EmbedBuilder()
      .setColor(0x5865f2)
      .setTitle('🧠 Trivia')
      .setDescription(question.question)
      .setFooter({ text: 'You have 30 seconds.' })
      .setTimestamp();

    const message = await interaction.reply({ embeds: [embed], components: [row], fetchReply: true });
    try {
      const answer = await message.awaitMessageComponent({ filter: i => i.user.id === interaction.user.id, time: 30000 });
      const picked = Number(answer.customId.split('_')[1]);
      const won = picked === question.correct;
      const stats = await getStats(interaction.user.id, interaction.guildId);
      if (won) stats.triviaCorrect += 1;
      await stats.save();
      const result = won ? 'win' : 'loss';
      const { reward } = await recordGame(interaction, 'trivia', result);
      const disabled = new ActionRowBuilder().addComponents(row.components.map(button => ButtonBuilder.from(button).setDisabled(true)));
      const resultEmbed = EmbedBuilder.from(embed)
        .setColor(resultColor(result))
        .setDescription(`${question.question}\n\nCorrect answer: **${question.answers[question.correct]}**\nYour answer: **${question.answers[picked]}**`)
        .setFooter({ text: reward ? `Reward: ${reward} coins` : won ? 'Correct!' : 'Wrong answer.' });
      return answer.update({ embeds: [resultEmbed], components: [disabled] });
    } catch {
      const disabled = new ActionRowBuilder().addComponents(row.components.map(button => ButtonBuilder.from(button).setDisabled(true)));
      return interaction.editReply({ content: '⏰ Trivia timed out.', components: [disabled] });
    }
  }

  await interaction.deferReply();

  if (sub === 'list') {
    const config = await getGameConfig(interaction.guildId);
    const enabledGames = GAME_IDS.filter(game => !(config.disabledGames || []).includes(game));
    const embed = new EmbedBuilder()
      .setColor(0x5865f2)
      .setTitle('🎮 T-0 Games')
      .setDescription(enabledGames.map(game => `• **${formatGameName(game)}** - \`/${interaction.commandName} ${game}\``).join('\n'))
      .addFields(
        { name: 'Status', value: config.enabled ? 'Enabled' : 'Disabled', inline: true },
        { name: 'Coin Rewards', value: config.economyRewards ? `${config.minReward}-${config.maxReward}` : 'Off', inline: true },
      )
      .setTimestamp();
    return interaction.editReply({ embeds: [embed] });
  }

  if (sub === 'stats') {
    const target = interaction.options.getUser('user') || interaction.user;
    const stats = await getStats(target.id, interaction.guildId);
    const embed = new EmbedBuilder()
      .setColor(0x5865f2)
      .setTitle(`🎮 ${target.username}'s Game Stats`)
      .setThumbnail(target.displayAvatarURL({ size: 256 }))
      .addFields(
        { name: 'Played', value: `${stats.played}`, inline: true },
        { name: 'Wins', value: `${stats.wins}`, inline: true },
        { name: 'Losses', value: `${stats.losses}`, inline: true },
        { name: 'Draws', value: `${stats.draws}`, inline: true },
        { name: 'Trivia Correct', value: `${stats.triviaCorrect}`, inline: true },
        { name: 'Best Streak', value: `${stats.bestStreak}`, inline: true },
        { name: 'Coins Earned', value: `${stats.coinsEarned}`, inline: true },
      )
      .setTimestamp();
    return interaction.editReply({ embeds: [embed] });
  }

  if (sub === 'leaderboard') {
    const top = await GameStats.find({ guildId: interaction.guildId }).sort({ wins: -1, bestStreak: -1 }).limit(10);
    if (!top.length) return interaction.editReply('No game stats yet. Start with `/games rps` or `/g rps`.');
    const lines = top.map((stats, index) => `${index + 1}. <@${stats.userId}> - **${stats.wins}** wins, best streak **${stats.bestStreak}**`);
    const embed = new EmbedBuilder().setColor(0xf1c40f).setTitle('🏆 Games Leaderboard').setDescription(lines.join('\n')).setTimestamp();
    return interaction.editReply({ embeds: [embed] });
  }

  const blocked = await ensureAllowed(interaction, sub);
  if (blocked) return interaction.editReply(`❌ ${blocked}`);

  if (sub === 'rps') {
    const choice = interaction.options.getString('choice');
    const botChoice = ['rock', 'paper', 'scissors'][Math.floor(Math.random() * 3)];
    const wins = (choice === 'rock' && botChoice === 'scissors') || (choice === 'paper' && botChoice === 'rock') || (choice === 'scissors' && botChoice === 'paper');
    const result = choice === botChoice ? 'draw' : wins ? 'win' : 'loss';
    return sendResult(interaction, 'rps', '✊ Rock Paper Scissors', `You picked **${choice}**. T-0 picked **${botChoice}**.`, result);
  }

  if (sub === 'coinflip') {
    const side = interaction.options.getString('side');
    const resultSide = Math.random() < 0.5 ? 'heads' : 'tails';
    return sendResult(interaction, 'coinflip', '🪙 Coinflip', `You picked **${side}**. It landed on **${resultSide}**.`, side === resultSide ? 'win' : 'loss');
  }

  if (sub === 'dice') {
    const sides = interaction.options.getInteger('sides') || 6;
    const count = interaction.options.getInteger('count') || 1;
    const rolls = Array.from({ length: count }, () => Math.floor(Math.random() * sides) + 1);
    const total = rolls.reduce((sum, value) => sum + value, 0);
    const highRoll = total >= Math.ceil((sides * count) * 0.75);
    return sendResult(interaction, 'dice', '🎲 Dice Roll', `Rolled: **${rolls.join(', ')}**\nTotal: **${total}**`, highRoll ? 'win' : 'draw');
  }

  if (sub === 'guess') {
    const guess = interaction.options.getInteger('number');
    const number = Math.floor(Math.random() * 10) + 1;
    return sendResult(interaction, 'guess', '🔢 Guess Number', `You guessed **${guess}**. The number was **${number}**.`, guess === number ? 'win' : 'loss');
  }

  if (sub === 'slots') {
    const icons = ['🍒', '🍋', '🍇', '🔔', '⭐', '💎'];
    const roll = Array.from({ length: 3 }, () => icons[Math.floor(Math.random() * icons.length)]);
    const allSame = roll.every(icon => icon === roll[0]);
    const pair = new Set(roll).size === 2;
    return sendResult(interaction, 'slots', '🎰 Slots', `**${roll.join(' | ')}**`, allSame ? 'win' : pair ? 'draw' : 'loss');
  }

  if (sub === 'blackjack') {
    const player = drawBlackjackHand();
    const dealer = drawBlackjackHand();
    while (dealer.total < 17) {
      const next = cardValue();
      dealer.cards.push(next);
      dealer.total += Math.min(next, 10);
    }
    const result = blackjackResult(player.total, dealer.total);
    return sendResult(
      interaction,
      'blackjack',
      '🃏 Blackjack',
      `Your hand: **${player.cards.map(cardLabel).join(', ')}** (${player.total})\nDealer hand: **${dealer.cards.map(cardLabel).join(', ')}** (${dealer.total})`,
      result,
    );
  }

  if (sub === 'highlow') {
    const choice = interaction.options.getString('choice');
    let current = cardValue();
    let next = cardValue();
    while (next === current) next = cardValue();
    const actual = next > current ? 'higher' : 'lower';
    const result = choice === actual ? 'win' : 'loss';
    return sendResult(
      interaction,
      'highlow',
      '🃁 High-Low Cards',
      `Current card: **${cardLabel(current)}**\nYou picked **${choice}**. Next card was **${cardLabel(next)}**.`,
      result,
    );
  }

  if (sub === 'roulette') {
    const color = interaction.options.getString('color');
    const roll = Math.floor(Math.random() * 37);
    const resultColorName = roll === 0 ? 'green' : roll % 2 === 0 ? 'black' : 'red';
    const result = color === resultColorName ? 'win' : 'loss';
    return sendResult(
      interaction,
      'roulette',
      '🎡 Roulette',
      `You picked **${color}**. The wheel landed on **${roll} ${resultColorName}**.`,
      result,
      [{ name: 'Tip', value: 'Green is rare but very lucky.', inline: false }],
    );
  }

  if (sub === 'mines') {
    const tile = interaction.options.getInteger('tile');
    const mine = Math.floor(Math.random() * 9) + 1;
    const result = tile === mine ? 'loss' : 'win';
    const board = Array.from({ length: 9 }, (_, index) => {
      const number = index + 1;
      if (number === mine) return '💣';
      if (number === tile) return '✅';
      return '⬛';
    });
    return sendResult(
      interaction,
      'mines',
      '💣 Mines',
      `You picked tile **${tile}**.\n${board.slice(0, 3).join('')}\n${board.slice(3, 6).join('')}\n${board.slice(6, 9).join('')}`,
      result,
    );
  }

  if (sub === 'basketball') {
    const shot = interaction.options.getString('shot');
    const chances = { layup: 0.75, three: 0.38, dunk: 0.55 };
    const points = { layup: 2, three: 3, dunk: 2 };
    const made = Math.random() < chances[shot];
    return sendResult(
      interaction,
      'basketball',
      '🏀 Basketball Shot',
      made ? `You made the **${shot}** for **${points[shot]} points**!` : `You missed the **${shot}**.`,
      made ? 'win' : 'loss',
    );
  }

  if (sub === 'duel') {
    const target = interaction.options.getUser('user');
    if (target.bot) return interaction.editReply('❌ You cannot duel a bot.');
    if (target.id === interaction.user.id) return interaction.editReply('❌ You cannot duel yourself.');

    const winnerIsUser = Math.random() < 0.5;
    const winner = winnerIsUser ? interaction.user : target;
    const loser = winnerIsUser ? target : interaction.user;
    const scenes = [
      'landed the final hit',
      'dodged perfectly and countered',
      'won with pure confidence',
      'pulled off a clutch move',
    ];
    const scene = scenes[Math.floor(Math.random() * scenes.length)];
    return sendResult(
      interaction,
      'duel',
      '⚔️ Friendly Duel',
      `${winner} defeated ${loser} and **${scene}**.`,
      winnerIsUser ? 'win' : 'loss',
    );
  }
}

module.exports = [
  { data: buildCommand('games', 'Mini-games, stats, and leaderboards'), execute },
  { data: buildCommand('g', 'Shortcut for /games'), execute },
];
