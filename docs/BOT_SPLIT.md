# T-0 Two-Bot Split

T-0 is now split into two Discord bot runtimes that share the same MongoDB data.

## Bots

- `T-0 MAIN`: member-facing commands, economy, XP, profiles, ARK, suggestions, stock market, fun commands.
- `T-0 Admin`: staff commands, moderation, security, logging, welcome/leave, tickets, giveaways, backups, admin config.

## Environment Variables

Use separate Discord applications and tokens:

```env
T0_MAIN_TOKEN=
T0_MAIN_CLIENT_ID=

T0_ADMIN_TOKEN=
T0_ADMIN_CLIENT_ID=

GUILD_ID=
MONGODB_URI=
DASHBOARD_URL=https://t0-dashboard.vercel.app
SESSION_SECRET=
```

Older local setups can keep using `BOT_TOKEN` and `CLIENT_ID` as MAIN fallbacks, but the Admin bot needs its own token and client ID.

## Start Commands

```powershell
npm run start:main
npm run start:admin
```

PM2:

```powershell
pm2.cmd delete all
pm2.cmd start ecosystem.config.js
pm2.cmd save
pm2.cmd logs T0-MAIN --lines 40 --nostream
pm2.cmd logs T0-ADMIN --lines 40 --nostream
```

## Command Counts

- T-0 MAIN: 52 commands
- T-0 Admin: 51 commands

Both are below Discord's 100 guild command limit.

## MAIN Commands

`8ball`, `a`, `achievements`, `afk`, `ark`, `arksearch`, `ask`, `atm`, `av`, `avatar`, `away`, `bi`, `biz`, `botinfo`, `business`, `cdm`, `channelinfo`, `ci`, `e`, `economy`, `g`, `gamble`, `games`, `help`, `inv`, `invest`, `invites`, `job`, `leaderboard`, `m`, `market`, `marketconfig`, `mc`, `pf`, `poll`, `profile`, `rank`, `ri`, `roleinfo`, `roll`, `serverinfo`, `sg`, `shop`, `si`, `sp`, `stock`, `stockpanel`, `suggest`, `ui`, `userinfo`, `vc`, `wallet`

## Admin Commands

`achievementroles`, `ar`, `automod`, `b`, `ba`, `backup`, `ban`, `bk`, `botstatuslog`, `bsl`, `businessadmin`, `c`, `case`, `cc`, `clearwarns`, `count`, `counting`, `customcommand`, `cw`, `dash`, `dashboard`, `embed`, `giveaway`, `givexp`, `k`, `kick`, `logs`, `mod`, `modcoins`, `moderation`, `p`, `purge`, `q`, `quarantine`, `reactionrole`, `rl`, `role`, `rr`, `scfg`, `sec`, `security`, `suggestconfig`, `t`, `takexp`, `ticket`, `timeout`, `w`, `warn`, `warnings`, `welcome`, `ws`

## Background Engines

MAIN runs:

- Stock market engine and live stock market panel updates
- XP/message systems through `messageCreate`
- Voice XP and voice achievement tracking
- ARK guide interactions
- Suggestions/user-facing interactions

Admin runs:

- Server stats engine
- Invite tracker cache
- Welcome/leave and autorole events
- Logging and moderation events
- AutoMod and anti-nuke
- Ticket, giveaway, and reaction role button handling

## Notes

- The dashboard remains one dashboard and still uses the same database.
- The split uses command/event ownership lists in `config/botSplit.js`.
- `index.js` remains backward-compatible and starts MAIN.
- Command registration logs the count for each bot and refuses to register over 100 commands.
