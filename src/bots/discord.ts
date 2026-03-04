import { Client, GatewayIntentBits, Events, SlashCommandBuilder, REST, Routes, ChatInputCommandInteraction, EmbedBuilder } from 'discord.js';
import { BotConfig } from './config';
import { DatabaseService } from './services/database';
import { TaskService } from './services/task';
import { AIService } from './services/ai';
import { ReminderService } from './services/reminder';

export class TaskFlowDiscordBot {
  private client: Client;
  private db: DatabaseService;
  private taskService: TaskService;
  private aiService: AIService;
  private reminderService: ReminderService;

  constructor(config: BotConfig) {
    this.client = new Client({
      intents: [
        GatewayIntentBits.Guilds,
        GatewayIntentBits.GuildMessages,
        GatewayIntentBits.MessageContent,
      ],
    });

    this.db = new DatabaseService(config.databaseUrl);
    this.aiService = new AIService(config.openaiApiKey);
    this.taskService = new TaskService(this.db, this.aiService);
    this.reminderService = new ReminderService(this.db, this.client);
  }

  async start(): Promise<void> {
    await this.db.connect();
    await this.registerCommands();
    this.setupEventHandlers();
    await this.client.login(process.env.DISCORD_TOKEN);
    console.log('🤖 TaskFlow Discord Bot started');
  }

  private async registerCommands(): Promise<void> {
    const commands = [
      new SlashCommandBuilder()
        .setName('task')
        .setDescription('Task management commands')
        .addSubcommand(subcommand =>
          subcommand
            .setName('create')
            .setDescription('Create a new task')
            .addStringOption(option =>
              option.setName('title').setDescription('Task title').setRequired(true)
            )
            .addUserOption(option =>
              option.setName('assignee').setDescription('Assign to user').setRequired(false)
            )
            .addStringOption(option =>
              option.setName('due').setDescription('Due date (e.g., tomorrow, Friday)').setRequired(false)
            )
            .addStringOption(option =>
              option.setName('priority')
                .setDescription('Task priority')
                .addChoices(
                  { name: 'Low', value: 'low' },
                  { name: 'Medium', value: 'medium' },
                  { name: 'High', value: 'high' },
                  { name: 'Urgent', value: 'urgent' }
                )
                .setRequired(false)
            )
        )
        .addSubcommand(subcommand =>
          subcommand
            .setName('list')
            .setDescription('List tasks')
            .addStringOption(option =>
              option.setName('filter')
                .setDescription('Filter tasks')
                .addChoices(
                  { name: 'All', value: 'all' },
                  { name: 'My Tasks', value: 'mine' },
                  { name: 'Todo', value: 'todo' },
                  { name: 'In Progress', value: 'in_progress' },
                  { name: 'Done', value: 'done' }
                )
                .setRequired(false)
            )
        )
        .addSubcommand(subcommand =>
          subcommand
            .setName('view')
            .setDescription('View task details')
            .addStringOption(option =>
              option.setName('id').setDescription('Task ID').setRequired(true)
            )
        )
        .addSubcommand(subcommand =>
          subcommand
            .setName('update')
            .setDescription('Update a task')
            .addStringOption(option =>
              option.setName('id').setDescription('Task ID').setRequired(true)
            )
            .addStringOption(option =>
              option.setName('status')
                .setDescription('New status')
                .addChoices(
                  { name: 'Todo', value: 'todo' },
                  { name: 'In Progress', value: 'in_progress' },
                  { name: 'Review', value: 'review' },
                  { name: 'Done', value: 'done' }
                )
                .setRequired(false)
            )
            .addUserOption(option =>
              option.setName('assignee').setDescription('New assignee').setRequired(false)
            )
        )
        .addSubcommand(subcommand =>
          subcommand
            .setName('delete')
            .setDescription('Delete a task')
            .addStringOption(option =>
              option.setName('id').setDescription('Task ID').setRequired(true)
            )
        )
        .addSubcommand(subcommand =>
          subcommand
            .setName('complete')
            .setDescription('Mark task as complete')
            .addStringOption(option =>
              option.setName('id').setDescription('Task ID').setRequired(true)
            )
        ),
      new SlashCommandBuilder()
        .setName('dashboard')
        .setDescription('Get dashboard link'),
      new SlashCommandBuilder()
        .setName('stats')
        .setDescription('View team productivity stats'),
    ];

    const rest = new REST({ version: '10' }).setToken(process.env.DISCORD_TOKEN!);
    
    try {
      console.log('🔄 Registering slash commands...');
      await rest.put(
        Routes.applicationCommands(process.env.DISCORD_CLIENT_ID!),
        { body: commands.map(cmd => cmd.toJSON()) }
      );
      console.log('✅ Slash commands registered');
    } catch (error) {
      console.error('❌ Error registering commands:', error);
    }
  }

  private setupEventHandlers(): void {
    this.client.on(Events.Ready, () => {
      console.log(`✅ Logged in as ${this.client.user?.tag}`);
      this.reminderService.start();
    });

    this.client.on(Events.InteractionCreate, async (interaction) => {
      if (!interaction.isChatInputCommand()) return;
      await this.handleCommand(interaction);
    });
  }

  private async handleCommand(interaction: ChatInputCommandInteraction): Promise<void> {
    const { commandName } = interaction;

    try {
      switch (commandName) {
        case 'task':
          await this.handleTaskCommand(interaction);
          break;
        case 'dashboard':
          await this.handleDashboardCommand(interaction);
          break;
        case 'stats':
          await this.handleStatsCommand(interaction);
          break;
        default:
          await interaction.reply({ content: 'Unknown command', ephemeral: true });
      }
    } catch (error) {
      console.error('Command error:', error);
      await interaction.reply({ 
        content: '❌ An error occurred while processing your command.',
        ephemeral: true 
      });
    }
  }

  private async handleTaskCommand(interaction: ChatInputCommandInteraction): Promise<void> {
    const subcommand = interaction.options.getSubcommand();
    const guildId = interaction.guildId!;
    const userId = interaction.user.id;

    switch (subcommand) {
      case 'create': {
        const title = interaction.options.getString('title', true);
        const assignee = interaction.options.getUser('assignee');
        const due = interaction.options.getString('due');
        const priority = interaction.options.getString('priority') || 'medium';

        const task = await this.taskService.createTask({
          title,
          description: '',
          status: 'todo',
          priority: priority as any,
          assigneeId: assignee?.id,
          creatorId: userId,
          guildId,
          channelId: interaction.channelId,
          dueDate: due ? this.parseDueDate(due) : undefined,
        });

        const embed = this.createTaskEmbed(task);
        await interaction.reply({ embeds: [embed] });
        break;
      }

      case 'list': {
        const filter = interaction.options.getString('filter') || 'all';
        const tasks = await this.taskService.listTasks(guildId, {
          filter: filter as any,
          userId: filter === 'mine' ? userId : undefined,
        });

        if (tasks.length === 0) {
          await interaction.reply({ content: '📭 No tasks found.', ephemeral: true });
          return;
        }

        const embed = new EmbedBuilder()
          .setTitle('📋 Tasks')
          .setColor(0x3498db)
          .setDescription(
            tasks.map(t => 
              `\`${t.id.slice(0, 8)}\` **${t.title}** • ${t.status} • ${t.priority}`
            ).join('\n')
          );

        await interaction.reply({ embeds: [embed] });
        break;
      }

      case 'view': {
        const taskId = interaction.options.getString('id', true);
        const task = await this.taskService.getTask(taskId);

        if (!task || task.guildId !== guildId) {
          await interaction.reply({ content: '❌ Task not found.', ephemeral: true });
          return;
        }

        const embed = this.createTaskEmbed(task);
        await interaction.reply({ embeds: [embed] });
        break;
      }

      case 'update': {
        const taskId = interaction.options.getString('id', true);
        const status = interaction.options.getString('status');
        const assignee = interaction.options.getUser('assignee');

        const task = await this.taskService.updateTask(taskId, {
          status: status as any,
          assigneeId: assignee?.id,
        });

        const embed = this.createTaskEmbed(task);
        await interaction.reply({ content: '✅ Task updated!', embeds: [embed] });
        break;
      }

      case 'delete': {
        const taskId = interaction.options.getString('id', true);
        await this.taskService.deleteTask(taskId);
        await interaction.reply({ content: '🗑️ Task deleted.', ephemeral: true });
        break;
      }

      case 'complete': {
        const taskId = interaction.options.getString('id', true);
        const task = await this.taskService.updateTask(taskId, { status: 'done' });
        const embed = this.createTaskEmbed(task);
        await interaction.reply({ content: '✅ Task completed!', embeds: [embed] });
        break;
      }
    }
  }

  private async handleDashboardCommand(interaction: ChatInputCommandInteraction): Promise<void> {
    const dashboardUrl = `${process.env.DASHBOARD_URL}/guild/${interaction.guildId}`;
    const embed = new EmbedBuilder()
      .setTitle('📊 TaskFlow Dashboard')
      .setDescription(`[Open Dashboard](${dashboardUrl})`)
      .setColor(0x2ecc71);
    
    await interaction.reply({ embeds: [embed], ephemeral: true });
  }

  private async handleStatsCommand(interaction: ChatInputCommandInteraction): Promise<void> {
    const stats = await this.taskService.getGuildStats(interaction.guildId!);
    
    const embed = new EmbedBuilder()
      .setTitle('📈 Team Productivity Stats')
      .setColor(0x9b59b6)
      .addFields(
        { name: 'Total Tasks', value: stats.total.toString(), inline: true },
        { name: 'Completed', value: stats.completed.toString(), inline: true },
        { name: 'In Progress', value: stats.inProgress.toString(), inline: true },
        { name: 'Completion Rate', value: `${stats.completionRate}%`, inline: true }
      );

    await interaction.reply({ embeds: [embed] });
  }

  private createTaskEmbed(task: any): EmbedBuilder {
    const statusEmojis: Record<string, string> = {
      todo: '⬜',
      in_progress: '🔄',
      review: '👀',
      done: '✅',
    };

    const priorityColors: Record<string, number> = {
      low: 0x95a5a6,
      medium: 0x3498db,
      high: 0xf39c12,
      urgent: 0xe74c3c,
    };

    return new EmbedBuilder()
      .setTitle(`${statusEmojis[task.status]} ${task.title}`)
      .setDescription(task.description || 'No description')
      .setColor(priorityColors[task.priority])
      .addFields(
        { name: 'ID', value: task.id.slice(0, 8), inline: true },
        { name: 'Status', value: task.status, inline: true },
        { name: 'Priority', value: task.priority, inline: true },
        { name: 'Assignee', value: task.assigneeId ? `<@${task.assigneeId}>` : 'Unassigned', inline: true },
        { name: 'Created', value: new Date(task.createdAt).toLocaleDateString(), inline: true },
        { name: 'Due', value: task.dueDate ? new Date(task.dueDate).toLocaleDateString() : 'No due date', inline: true }
      )
      .setFooter({ text: `Created by ${task.creatorId}` });
  }

  private parseDueDate(input: string): Date {
    const now = new Date();
    const lower = input.toLowerCase();

    if (lower.includes('tomorrow')) {
      return new Date(now.setDate(now.getDate() + 1));
    }
    if (lower.includes('week')) {
      return new Date(now.setDate(now.getDate() + 7));
    }
    if (lower.includes('eod') || lower.includes('end of day')) {
      now.setHours(17, 0, 0, 0);
      return now;
    }

    // Try parsing as date
    const parsed = new Date(input);
    return isNaN(parsed.getTime()) ? new Date(now.setDate(now.getDate() + 1)) : parsed;
  }
}
