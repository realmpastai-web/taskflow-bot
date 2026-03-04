import { TaskFlowDiscordBot } from './bots/discord';
import { TaskFlowTelegramBot } from './bots/telegram';
import { BotConfig } from './types';
import * as dotenv from 'dotenv';

dotenv.config();

const config: BotConfig = {
  discordToken: process.env.DISCORD_TOKEN || '',
  discordClientId: process.env.DISCORD_CLIENT_ID || '',
  telegramToken: process.env.TELEGRAM_TOKEN || '',
  openaiApiKey: process.env.OPENAI_API_KEY || '',
  databaseUrl: process.env.DATABASE_URL || 'postgresql://localhost:5432/taskflow',
  redisUrl: process.env.REDIS_URL || 'redis://localhost:6379',
  dashboardUrl: process.env.DASHBOARD_URL || 'http://localhost:3000',
  port: parseInt(process.env.PORT || '3000'),
};

async function main() {
  console.log('🚀 Starting TaskFlow Bot...');

  // Start Discord bot if token is provided
  if (config.discordToken) {
    const discordBot = new TaskFlowDiscordBot(config);
    discordBot.start().catch(console.error);
  } else {
    console.log('⚠️ Discord token not provided, skipping Discord bot');
  }

  // Start Telegram bot if token is provided
  if (config.telegramToken) {
    const telegramBot = new TaskFlowTelegramBot(config);
    telegramBot.start().catch(console.error);
  } else {
    console.log('⚠️ Telegram token not provided, skipping Telegram bot');
  }
}

main().catch(console.error);
