# T0 Main Bot

T0 Main Bot is the member-facing Discord bot for community features such as economy, stocks, businesses, profiles, achievements, ARK guides, games, suggestions, invites, and utility/fun commands.

## Setup

1. Install dependencies:

``bash
npm install
``

2. Create a .env file from .env.example and fill in your real values.

3. Run locally:

``bash
node index.js
``

## Run with PM2

``bash
pm2 start index.js --name T0-Main-Bot
pm2 save
``

Restart:

``bash
pm2 restart T0-Main-Bot --update-env
``

Logs:

``bash
pm2 logs T0-Main-Bot --lines 40 --nostream
``

## Security

Do not commit .env, tokens, MongoDB URIs, API keys, passwords, or local logs.
