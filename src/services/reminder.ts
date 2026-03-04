import { Client, TextChannel } from 'discord.js';
import { DatabaseService } from './database';
import * as cron from 'node-cron';

export class ReminderService {
  private isRunning = false;

  constructor(
    private db: DatabaseService,
    private discordClient: Client
  ) {}

  start(): void {
    if (this.isRunning) return;
    
    this.isRunning = true;
    console.log('⏰ Reminder service started');

    // Check for reminders every minute
    cron.schedule('* * * * *', async () => {
      await this.checkReminders();
    });

    // Daily summary at 9 AM
    cron.schedule('0 9 * * *', async () => {
      await this.sendDailySummaries();
    });

    // Weekly summary on Monday at 9 AM
    cron.schedule('0 9 * * 1', async () => {
      await this.sendWeeklySummaries();
    });
  }

  private async checkReminders(): Promise<void> {
    try {
      const reminders = await this.db.getPendingReminders();
      
      for (const reminder of reminders) {
        const task = await this.db.getTask(reminder.taskId);
        if (!task) {
          await this.db.markReminderSent(reminder.id);
          continue;
        }

        // Send reminder
        await this.sendTaskReminder(task);
        await this.db.markReminderSent(reminder.id);
      }
    } catch (error) {
      console.error('Error checking reminders:', error);
    }
  }

  private async sendTaskReminder(task: any): Promise<void> {
    try {
      const channel = await this.discordClient.channels.fetch(task.channelId) as TextChannel;
      if (!channel) return;

      const mention = task.assigneeId ? `<@${task.assigneeId}>` : 'Team';
      
      await channel.send({
        content: `⏰ **Reminder** ${mention}\n📝 ${task.title}\nDue: ${task.dueDate ? new Date(task.dueDate).toLocaleString() : 'No due date'}`,
      });
    } catch (error) {
      console.error('Error sending reminder:', error);
    }
  }

  private async sendDailySummaries(): Promise<void> {
    // Get all guilds the bot is in
    for (const guild of this.discordClient.guilds.cache.values()) {
      try {
        const stats = await this.db.getGuildStats(guild.id);
        const overdue = await this.getOverdueTasks(guild.id);
        const dueToday = await this.getTasksDueToday(guild.id);

        // Find a suitable channel (preferably named "tasks", "general", or first text channel)
        const channel = guild.channels.cache.find(
          c => c.isTextBased() && 
          (c.name.includes('task') || c.name.includes('general'))
        ) as TextChannel;

        if (!channel) continue;

        let message = `📊 **Daily Task Summary**\n\n`;
        message += `📋 Total: ${stats.total} | ✅ Done: ${stats.completed} | 🔄 In Progress: ${stats.inProgress}\n`;
        
        if (overdue.length > 0) {
          message += `\n⚠️ **Overdue (${overdue.length}):**\n`;
          message += overdue.slice(0, 5).map(t => `• ${t.title}`).join('\n');
        }

        if (dueToday.length > 0) {
          message += `\n\n📅 **Due Today (${dueToday.length}):**\n`;
          message += dueToday.slice(0, 5).map(t => `• ${t.title}`).join('\n');
        }

        await channel.send({ content: message });
      } catch (error) {
        console.error(`Error sending daily summary for guild ${guild.id}:`, error);
      }
    }
  }

  private async sendWeeklySummaries(): Promise<void> {
    for (const guild of this.discordClient.guilds.cache.values()) {
      try {
        const stats = await this.db.getGuildStats(guild.id);
        
        const channel = guild.channels.cache.find(
          c => c.isTextBased() && 
          (c.name.includes('task') || c.name.includes('general'))
        ) as TextChannel;

        if (!channel) continue;

        const message = 
          `📈 **Weekly Task Report**\n\n` +
          `Great work this week! Here's the summary:\n\n` +
          `📊 Total Tasks: ${stats.total}\n` +
          `✅ Completed: ${stats.completed} (${stats.completionRate}%)\n` +
          `🔄 In Progress: ${stats.inProgress}\n` +
          `⬜ Todo: ${stats.todo}\n\n` +
          `Keep up the momentum! 🚀`;

        await channel.send({ content: message });
      } catch (error) {
        console.error(`Error sending weekly summary for guild ${guild.id}:`, error);
      }
    }
  }

  private async getOverdueTasks(guildId: string): Promise<any[]> {
    const allTasks = await this.db.listTasks(guildId, { filter: 'all' });
    const now = new Date();
    return allTasks.filter(t => 
      t.dueDate && t.dueDate < now && t.status !== 'done'
    );
  }

  private async getTasksDueToday(guildId: string): Promise<any[]> {
    const allTasks = await this.db.listTasks(guildId, { filter: 'all' });
    const now = new Date();
    const tomorrow = new Date(now);
    tomorrow.setDate(tomorrow.getDate() + 1);
    tomorrow.setHours(0, 0, 0, 0);
    
    return allTasks.filter(t => 
      t.dueDate && 
      t.dueDate >= now && 
      t.dueDate < tomorrow && 
      t.status !== 'done'
    );
  }
}
