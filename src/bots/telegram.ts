import { Bot } from 'grammy';
import { BotConfig } from '../config';
import { DatabaseService } from '../services/database';
import { TaskService } from '../services/task';
import { AIService } from '../services/ai';

export class TaskFlowTelegramBot {
  private bot: Bot;
  private db: DatabaseService;
  private taskService: TaskService;
  private aiService: AIService;

  constructor(config: BotConfig) {
    this.bot = new Bot(process.env.TELEGRAM_TOKEN!);
    this.db = new DatabaseService(config.databaseUrl);
    this.aiService = new AIService(config.openaiApiKey);
    this.taskService = new TaskService(this.db, this.aiService);
  }

  async start(): Promise<void> {
    await this.db.connect();
    this.setupCommands();
    this.setupMessageHandlers();
    
    await this.bot.start();
    console.log('🤖 TaskFlow Telegram Bot started');
  }

  private setupCommands(): void {
    // Start command
    this.bot.command('start', async (ctx) => {
      await ctx.reply(
        `👋 Welcome to TaskFlow!\n\n` +
        `I help teams manage tasks right in Telegram.\n\n` +
        `📋 Commands:\n` +
        `/task <title> - Create a new task\n` +
        `/tasks - List your tasks\n` +
        `/done <id> - Mark task complete\n` +
        `/dashboard - Get dashboard link\n\n` +
        `Try: /task Review the quarterly report`
      );
    });

    // Create task command
    this.bot.command('task', async (ctx) => {
      const text = ctx.message?.text.replace(/^\/task\s*/, '').trim();
      
      if (!text) {
        await ctx.reply('❌ Please provide a task title. Example: /task Review the report');
        return;
      }

      try {
        const chatId = ctx.chat.id.toString();
        const userId = ctx.from?.id.toString()!;

        const task = await this.taskService.createTask({
          title: text,
          description: '',
          status: 'todo',
          priority: 'medium',
          creatorId: userId,
          guildId: chatId,
          channelId: chatId,
        });

        await ctx.reply(
          `✅ Task created!\n\n` +
          `📝 ${task.title}\n` +
          `🆔 ID: \`${task.id.slice(0, 8)}\`\n` +
          `📊 Status: ${task.status}\n\n` +
          `Use /tasks to see all tasks`
        , { parse_mode: 'Markdown' });
      } catch (error) {
        console.error('Error creating task:', error);
        await ctx.reply('❌ Failed to create task. Please try again.');
      }
    });

    // List tasks command
    this.bot.command('tasks', async (ctx) => {
      try {
        const chatId = ctx.chat.id.toString();
        const userId = ctx.from?.id.toString()!;

        const tasks = await this.taskService.listTasks(chatId, {
          filter: 'all',
        });

        if (tasks.length === 0) {
          await ctx.reply('📭 No tasks found. Create one with /task <title>');
          return;
        }

        const statusEmojis: Record<string, string> = {
          todo: '⬜',
          in_progress: '🔄',
          review: '👀',
          done: '✅',
        };

        const taskList = tasks
          .slice(0, 20) // Limit to 20 tasks
          .map(t => `${statusEmojis[t.status]} \`${t.id.slice(0, 8)}\` ${t.title}`)
          .join('\n');

        await ctx.reply(
          `📋 Tasks (${tasks.length} total):\n\n${taskList}\n\n` +
          `Use /done <id> to complete a task`
        , { parse_mode: 'Markdown' });
      } catch (error) {
        console.error('Error listing tasks:', error);
        await ctx.reply('❌ Failed to list tasks. Please try again.');
      }
    });

    // Complete task command
    this.bot.command('done', async (ctx) => {
      const taskId = ctx.message?.text.replace(/^\/done\s*/, '').trim();

      if (!taskId) {
        await ctx.reply('❌ Please provide a task ID. Example: /done abc123');
        return;
      }

      try {
        const task = await this.taskService.updateTask(taskId, { status: 'done' });
        await ctx.reply(`✅ Task completed!\n\n📝 ${task.title}`);
      } catch (error) {
        console.error('Error completing task:', error);
        await ctx.reply('❌ Task not found. Check the ID with /tasks');
      }
    });

    // Dashboard command
    this.bot.command('dashboard', async (ctx) => {
      const chatId = ctx.chat.id;
      const dashboardUrl = `${process.env.DASHBOARD_URL}/telegram/${chatId}`;
      
      await ctx.reply(
        `📊 TaskFlow Dashboard\n\n` +
        `View your tasks in the web dashboard:\n` +
        `${dashboardUrl}`
      );
    });

    // Help command
    this.bot.command('help', async (ctx) => {
      await ctx.reply(
        `📖 TaskFlow Help\n\n` +
        `*Creating Tasks*\n` +
        `/task <title> - Create a new task\n` +
        `Example: /task Review the quarterly report\n\n` +
        `*Managing Tasks*\n` +
        `/tasks - List all tasks\n` +
        `/done <id> - Mark task complete\n\n` +
        `*Dashboard*\n` +
        `/dashboard - Get dashboard link\n\n` +
        `Need help? Contact support@quantbitrealm.com`
      , { parse_mode: 'Markdown' });
    });
  }

  private setupMessageHandlers(): void {
    // Handle natural language task creation
    this.bot.on('message:text', async (ctx) => {
      const text = ctx.message.text;
      const chatId = ctx.chat.id.toString();
      const userId = ctx.from?.id.toString()!;

      // Skip if it's a command
      if (text.startsWith('/')) return;

      // Check for natural language patterns
      const taskPatterns = [
        /^(remind|task|todo|create)\s+(.+)/i,
        /^(add|make)\s+(.+)\s+to\s+(my\s+)?(list|tasks)/i,
      ];

      for (const pattern of taskPatterns) {
        const match = text.match(pattern);
        if (match) {
          const taskTitle = match[2];
          
          try {
            const task = await this.taskService.createTask({
              title: taskTitle,
              description: '',
              status: 'todo',
              priority: 'medium',
              creatorId: userId,
              guildId: chatId,
              channelId: chatId,
            });

            await ctx.reply(
              `✅ Task created from your message!\n\n` +
              `📝 ${task.title}\n` +
              `🆔 ID: \`${task.id.slice(0, 8)}\``
            , { parse_mode: 'Markdown' });
            return;
          } catch (error) {
            console.error('Error creating task from message:', error);
          }
        }
      }
    });
  }
}
