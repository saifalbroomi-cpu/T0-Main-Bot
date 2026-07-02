const { SlashCommandBuilder, EmbedBuilder, PermissionFlagsBits } = require('discord.js');
const Economy = require('../../models/Economy');
const Shop = require('../../models/Shop');
const { v4: uuidv4 } = require('uuid');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('shop')
    .setDescription('Server shop commands')
    .addSubcommand(sub =>
      sub.setName('view')
        .setDescription('View the server shop')
    )
    .addSubcommand(sub =>
      sub.setName('buy')
        .setDescription('Buy an item from the shop')
        .addStringOption(opt => opt.setName('item').setDescription('Item name to buy').setRequired(true))
    )
    .addSubcommand(sub =>
      sub.setName('inventory')
        .setDescription('View your inventory')
        .addUserOption(opt => opt.setName('user').setDescription('User to check'))
    )
    .addSubcommand(sub =>
      sub.setName('add')
        .setDescription('Add an item to the shop (Admin only)')
        .addStringOption(opt => opt.setName('name').setDescription('Item name').setRequired(true))
        .addIntegerOption(opt => opt.setName('price').setDescription('Item price').setRequired(true).setMinValue(1))
        .addStringOption(opt => opt.setName('description').setDescription('Item description'))
        .addStringOption(opt => opt.setName('emoji').setDescription('Item emoji'))
        .addRoleOption(opt => opt.setName('role').setDescription('Role to give when bought'))
    )
    .addSubcommand(sub =>
      sub.setName('remove')
        .setDescription('Remove an item from the shop (Admin only)')
        .addStringOption(opt => opt.setName('name').setDescription('Item name to remove').setRequired(true))
    ),

  async execute(interaction) {
    const sub = interaction.options.getSubcommand();
    await interaction.deferReply();

    if (sub === 'view') {
      const items = await Shop.find({ guildId: interaction.guildId });

      if (!items.length) {
        return interaction.editReply('❌ The shop is empty! Admins can add items with `/shop add`');
      }

      const description = items.map(item =>
        `${item.emoji} **${item.name}** — 🪙 ${item.price.toLocaleString()} coins\n${item.description}${item.roleId ? `\n🎭 Gives role: <@&${item.roleId}>` : ''}`
      ).join('\n\n');

      const embed = new EmbedBuilder()
        .setColor(0x5865f2)
        .setTitle(`🏪 ${interaction.guild.name} Shop`)
        .setDescription(description)
        .setFooter({ text: 'Use /shop buy <item> to purchase!' })
        .setTimestamp();

      return interaction.editReply({ embeds: [embed] });
    }

    if (sub === 'buy') {
      const itemName = interaction.options.getString('item').toLowerCase();
      const item = await Shop.findOne({
        guildId: interaction.guildId,
        name: { $regex: new RegExp(itemName, 'i') },
      });

      if (!item) {
        return interaction.editReply('❌ Item not found in the shop!');
      }

      const user = await Economy.findOne({ userId: interaction.user.id, guildId: interaction.guildId });
      if (!user || user.balance < item.price) {
        return interaction.editReply(`❌ You don't have enough coins! You need 🪙 ${item.price.toLocaleString()} coins.`);
      }

      user.balance -= item.price;

      // Add to inventory
      const existing = user.inventory.find(i => i.itemId === item.itemId);
      if (existing) {
        existing.quantity += 1;
      } else {
        user.inventory.push({
          itemId: item.itemId,
          name: item.name,
          emoji: item.emoji,
          quantity: 1,
        });
      }

      await user.save();

      // Give role if applicable
      if (item.roleId) {
        const member = await interaction.guild.members.fetch(interaction.user.id).catch(() => null);
        const role = interaction.guild.roles.cache.get(item.roleId);
        if (member && role) {
          await member.roles.add(role).catch(() => {});
        }
      }

      const embed = new EmbedBuilder()
        .setColor(0x2ecc71)
        .setTitle('🛍️ Purchase Successful!')
        .setDescription(`You bought **${item.emoji} ${item.name}**!`)
        .addFields(
          { name: '💰 Paid', value: `🪙 ${item.price.toLocaleString()} coins`, inline: true },
          { name: '👛 Balance', value: `🪙 ${user.balance.toLocaleString()} coins`, inline: true },
        )
        .setTimestamp();

      return interaction.editReply({ embeds: [embed] });
    }

    if (sub === 'inventory') {
      const target = interaction.options.getUser('user') ?? interaction.user;
      const user = await Economy.findOne({ userId: target.id, guildId: interaction.guildId });

      if (!user || !user.inventory.length) {
        return interaction.editReply(`❌ **${target.username}** has no items!`);
      }

      const description = user.inventory.map(item =>
        `${item.emoji} **${item.name}** x${item.quantity}`
      ).join('\n');

      const embed = new EmbedBuilder()
        .setColor(0x5865f2)
        .setTitle(`🎒 ${target.username}'s Inventory`)
        .setDescription(description)
        .setTimestamp();

      return interaction.editReply({ embeds: [embed] });
    }

    if (sub === 'add') {
      if (!interaction.member.permissions.has(PermissionFlagsBits.ManageGuild)) {
        return interaction.editReply('❌ You need **Manage Server** permission to add items!');
      }

      const name = interaction.options.getString('name');
      const price = interaction.options.getInteger('price');
      const description = interaction.options.getString('description') ?? 'No description';
      const emoji = interaction.options.getString('emoji') ?? '🎁';
      const role = interaction.options.getRole('role');

      const existing = await Shop.findOne({ guildId: interaction.guildId, name: { $regex: new RegExp(`^${name}$`, 'i') } });
      if (existing) {
        return interaction.editReply('❌ An item with that name already exists!');
      }

      const item = new Shop({
        guildId: interaction.guildId,
        itemId: uuidv4(),
        name,
        description,
        price,
        emoji,
        roleId: role?.id ?? null,
      });

      await item.save();

      const embed = new EmbedBuilder()
        .setColor(0x2ecc71)
        .setTitle('✅ Item Added!')
        .addFields(
          { name: 'Name', value: `${emoji} ${name}`, inline: true },
          { name: 'Price', value: `🪙 ${price.toLocaleString()}`, inline: true },
          { name: 'Description', value: description, inline: false },
          { name: 'Role Reward', value: role ? `<@&${role.id}>` : 'None', inline: true },
        )
        .setTimestamp();

      return interaction.editReply({ embeds: [embed] });
    }

    if (sub === 'remove') {
      if (!interaction.member.permissions.has(PermissionFlagsBits.ManageGuild)) {
        return interaction.editReply('❌ You need **Manage Server** permission to remove items!');
      }

      const name = interaction.options.getString('name');
      const item = await Shop.findOneAndDelete({
        guildId: interaction.guildId,
        name: { $regex: new RegExp(`^${name}$`, 'i') },
      });

      if (!item) {
        return interaction.editReply('❌ Item not found!');
      }

      return interaction.editReply(`✅ **${item.emoji} ${item.name}** removed from the shop!`);
    }
  },
};
