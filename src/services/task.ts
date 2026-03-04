import { DatabaseService } from './database';
import { AIService } from './ai';
import { Task, CreateTaskInput, UpdateTaskInput, TaskFilter, GuildStats } from '../types';

export class TaskService {
  constructor(
    private db: DatabaseService,
    private aiService: AIService
  ) {}

  async createTask(input: CreateTaskInput): Promise<Task> {
    // If title looks like natural language, try AI parsing
    if (input.title.length > 20 && !input.description) {
      const parsed = await this.aiService.parseTaskFromText(
        input.title,
        input.creatorId,
        input.guildId
      );
      
      // Merge AI parsed data
      if (parsed.title && parsed.title !== input.title) {
        input.description = input.title;
        input.title = parsed.title;
      }
      if (parsed.priority) input.priority = parsed.priority as any;
      if (parsed.dueDate) input.dueDate = parsed.dueDate;
    }

    return this.db.createTask(input);
  }

  async getTask(id: string): Promise<Task | null> {
    return this.db.getTask(id);
  }

  async updateTask(id: string, input: UpdateTaskInput): Promise<Task> {
    return this.db.updateTask(id, input);
  }

  async deleteTask(id: string): Promise<void> {
    return this.db.deleteTask(id);
  }

  async listTasks(guildId: string, filter: TaskFilter): Promise<Task[]> {
    return this.db.listTasks(guildId, filter);
  }

  async getGuildStats(guildId: string): Promise<GuildStats> {
    return this.db.getGuildStats(guildId);
  }

  async completeTask(id: string): Promise<Task> {
    return this.db.updateTask(id, { status: 'done' });
  }

  async assignTask(id: string, assigneeId: string): Promise<Task> {
    return this.db.updateTask(id, { assigneeId });
  }

  async setPriority(id: string, priority: Task['priority']): Promise<Task> {
    return this.db.updateTask(id, { priority });
  }

  async getOverdueTasks(guildId: string): Promise<Task[]> {
    const allTasks = await this.db.listTasks(guildId, { filter: 'all' });
    const now = new Date();
    return allTasks.filter(t => 
      t.dueDate && t.dueDate < now && t.status !== 'done'
    );
  }

  async getTasksDueSoon(guildId: string, hours: number = 24): Promise<Task[]> {
    const allTasks = await this.db.listTasks(guildId, { filter: 'all' });
    const now = new Date();
    const soon = new Date(now.getTime() + hours * 60 * 60 * 1000);
    
    return allTasks.filter(t => 
      t.dueDate && t.dueDate > now && t.dueDate < soon && t.status !== 'done'
    );
  }
}
