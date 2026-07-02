const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');
const Anthropic = require('@anthropic-ai/sdk');

const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

// Per-user conversation history (in-memory)
const conversations = new Map();

module.exports = {
  data: new SlashCommandBuilder()
    .setName('ask')
    .setDescription('Ask the AI assistant a question')
    .addStringOption(opt => opt.setName('question').setDescription('Your question').setRequired(true))
    .addBooleanOption(opt => opt.setName('reset').setDescription('Reset your conversation history')),

  async execute(interaction) {
    const question = interaction.options.getString('question');
    const reset = interaction.options.getBoolean('reset') ?? false;

    if (reset) conversations.delete(interaction.user.id);

    await interaction.deferReply();

    if (!process.env.ANTHROPIC_API_KEY) {
      return interaction.editReply('❌ AI features require `ANTHROPIC_API_KEY` in `.env`.');
    }

    // Build conversation history
    if (!conversations.has(interaction.user.id)) {
      conversations.set(interaction.user.id, []);
    }
    const history = conversations.get(interaction.user.id);
    history.push({ role: 'user', content: question });

    // Limit history to last 20 messages to avoid token overload
    if (history.length > 20) history.splice(0, history.length - 20);

    try {
      const response = await client.messages.create({
        model: 'claude-sonnet-4-20250514',
        max_tokens: 1024,
        system: `You are a helpful Discord bot assistant for the server. Be concise, friendly, and use Discord-friendly formatting. Avoid very long responses — keep them under 1800 characters.`,
        messages: history,
      });

      const reply = response.content[0].text;
      history.push({ role: 'assistant', content: reply });

      const embed = new EmbedBuilder()
        .setColor(0x5865f2)
        .setAuthor({ name: `Question from ${interaction.user.tag}`, iconURL: interaction.user.displayAvatarURL() })
        .addFields(
          { name: '❓ Question', value: question.length > 1024 ? question.slice(0, 1021) + '...' : question },
          { name: '🤖 Answer', value: reply.length > 1024 ? reply.slice(0, 1021) + '...' : reply },
        )
        .setFooter({ text: 'Powered by Claude AI • Use /ask reset:true to clear history' })
        .setTimestamp();

      await interaction.editReply({ embeds: [embed] });
    } catch (err) {
      console.error(err);
      interaction.editReply('❌ Failed to get a response from the AI.');
    }
  },
};
