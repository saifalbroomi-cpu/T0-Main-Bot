export const COMMAND_CATEGORIES = [
  {
    id: 'moderation',
    name: 'Moderation',
    commands: ['moderation', 'mod', 'warn', 'w', 'warnings', 'ws', 'clearwarns', 'cw', 'case', 'c', 'ban', 'b', 'kick', 'k', 'timeout', 't', 'purge', 'p', 'modcoins', 'achievementroles', 'ar', 'botstatuslog', 'security', 'quarantine', 'dashboard', 'dash'],
  },
  {
    id: 'economy',
    name: 'Economy',
    commands: ['economy', 'e', 'gambling', 'gble', 'job', 'jobs', 'invest', 'stock', 'market', 'm', 'stockpanel', 'sp', 'marketconfig', 'mc', 'business', 'biz', 'businessadmin', 'bizadmin', 'profile', 'pf'],
  },
  {
    id: 'engagement',
    name: 'Engagement',
    commands: ['achievements', 'a', 'giveaway', 'poll', 'roll', '8ball', 'games', 'g', 'counting', 'invites', 'reactionrole', 'rr'],
  },
  {
    id: 'server',
    name: 'Server Tools',
    commands: ['ticket', 'backup', 'customcommand', 'cc', 'embed', 'info', 'ask'],
  },
  {
    id: 'ark',
    name: 'ARK Database',
    commands: ['ark', 'arksearch'],
  },
];

export function getCommandCatalog() {
  return COMMAND_CATEGORIES.flatMap(category =>
    category.commands.map(command => ({
      name: command,
      categoryId: category.id,
      categoryName: category.name,
    })),
  );
}
