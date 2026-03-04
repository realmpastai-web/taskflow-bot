import { Pool, PoolClient } from 'pg';
import { Task, CreateTaskInput, UpdateTaskInput, TaskFilter, GuildStats } from '../types';

export class DatabaseService {
  private pool: Pool;

  constructor(connectionString: string) {
    this.pool = new Pool({
      connectionString,
      ssl: process.env.NODE_ENV === 'production' ? { rejectUnauthorized: false } : false,
    });
  }

  async connect(): Promise<void> {
    try {
      await this.pool.query('SELECT NOW()');
      console.log('✅ Database connected');
      await this.initializeSchema();
    } catch (error) {
      console.error('❌ Database connection failed:', error);
      throw error;
    }
  }

  async disconnect(): Promise<void> {
    await this.pool.end();
    console.log('✅ Database disconnected');
  }

  private async initializeSchema(): Promise<void> {
    const client = await this.pool.connect();
    try {
      await client.query(`
        CREATE TABLE IF NOT EXISTS tasks (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          title TEXT NOT NULL,
          description TEXT DEFAULT '',
          status VARCHAR(20) DEFAULT 'todo' CHECK (status IN ('todo', 'in_progress', 'review', 'done')),
          priority VARCHAR(20) DEFAULT 'medium' CHECK (priority IN ('low', 'medium', 'high', 'urgent')),
          assignee_id VARCHAR(50),
          creator_id VARCHAR(50) NOT NULL,
          guild_id VARCHAR(50) NOT NULL,
          channel_id VARCHAR(50) NOT NULL,
          due_date TIMESTAMP,
          created_at TIMESTAMP DEFAULT NOW(),
          updated_at TIMESTAMP DEFAULT NOW()
        );

        CREATE INDEX IF NOT EXISTS idx_tasks_guild ON tasks(guild_id);
        CREATE INDEX IF NOT EXISTS idx_tasks_assignee ON tasks(assignee_id);
        CREATE INDEX IF NOT EXISTS idx_tasks_status ON tasks(status);
        CREATE INDEX IF NOT EXISTS idx_tasks_created ON tasks(created_at);

        CREATE TABLE IF NOT EXISTS task_comments (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          task_id UUID REFERENCES tasks(id) ON DELETE CASCADE,
          user_id VARCHAR(50) NOT NULL,
          content TEXT NOT NULL,
          created_at TIMESTAMP DEFAULT NOW()
        );

        CREATE INDEX IF NOT EXISTS idx_comments_task ON task_comments(task_id);

        CREATE TABLE IF NOT EXISTS reminders (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          task_id UUID REFERENCES tasks(id) ON DELETE CASCADE,
          remind_at TIMESTAMP NOT NULL,
          sent BOOLEAN DEFAULT FALSE,
          created_at TIMESTAMP DEFAULT NOW()
        );

        CREATE INDEX IF NOT EXISTS idx_reminders_time ON reminders(remind_at) WHERE sent = FALSE;

        CREATE TABLE IF NOT EXISTS guild_settings (
          guild_id VARCHAR(50) PRIMARY KEY,
          timezone VARCHAR(50) DEFAULT 'UTC',
          reminder_channel_id VARCHAR(50),
          default_assignee_id VARCHAR(50),
          created_at TIMESTAMP DEFAULT NOW(),
          updated_at TIMESTAMP DEFAULT NOW()
        );
      `);
      console.log('✅ Database schema initialized');
    } finally {
      client.release();
    }
  }

  async createTask(input: CreateTaskInput): Promise<Task> {
    const result = await this.pool.query(
      `INSERT INTO tasks (title, description, status, priority, assignee_id, creator_id, guild_id, channel_id, due_date)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       RETURNING *`,
      [
        input.title,
        input.description,
        input.status,
        input.priority,
        input.assigneeId,
        input.creatorId,
        input.guildId,
        input.channelId,
        input.dueDate,
      ]
    );
    return this.mapRowToTask(result.rows[0]);
  }

  async getTask(id: string): Promise<Task | null> {
    const result = await this.pool.query('SELECT * FROM tasks WHERE id = $1', [id]);
    return result.rows.length ? this.mapRowToTask(result.rows[0]) : null;
  }

  async getTaskByShortId(shortId: string, guildId: string): Promise<Task | null> {
    const result = await this.pool.query(
      'SELECT * FROM tasks WHERE id::text LIKE $1 AND guild_id = $2',
      [`${shortId}%`, guildId]
    );
    return result.rows.length ? this.mapRowToTask(result.rows[0]) : null;
  }

  async updateTask(id: string, input: UpdateTaskInput): Promise<Task> {
    const updates: string[] = [];
    const values: any[] = [];
    let paramIndex = 1;

    if (input.title !== undefined) {
      updates.push(`title = $${paramIndex++}`);
      values.push(input.title);
    }
    if (input.description !== undefined) {
      updates.push(`description = $${paramIndex++}`);
      values.push(input.description);
    }
    if (input.status !== undefined) {
      updates.push(`status = $${paramIndex++}`);
      values.push(input.status);
    }
    if (input.priority !== undefined) {
      updates.push(`priority = $${paramIndex++}`);
      values.push(input.priority);
    }
    if (input.assigneeId !== undefined) {
      updates.push(`assignee_id = $${paramIndex++}`);
      values.push(input.assigneeId);
    }
    if (input.dueDate !== undefined) {
      updates.push(`due_date = $${paramIndex++}`);
      values.push(input.dueDate);
    }

    updates.push(`updated_at = NOW()`);
    values.push(id);

    const result = await this.pool.query(
      `UPDATE tasks SET ${updates.join(', ')} WHERE id = $${paramIndex} RETURNING *`,
      values
    );

    return this.mapRowToTask(result.rows[0]);
  }

  async deleteTask(id: string): Promise<void> {
    await this.pool.query('DELETE FROM tasks WHERE id = $1', [id]);
  }

  async listTasks(guildId: string, filter: TaskFilter): Promise<Task[]> {
    let query = 'SELECT * FROM tasks WHERE guild_id = $1';
    const params: any[] = [guildId];
    let paramIndex = 2;

    if (filter.filter === 'mine' && filter.userId) {
      query += ` AND (assignee_id = $${paramIndex} OR creator_id = $${paramIndex})`;
      params.push(filter.userId);
      paramIndex++;
    }

    if (filter.filter === 'todo') {
      query += ` AND status = 'todo'`;
    } else if (filter.filter === 'in_progress') {
      query += ` AND status = 'in_progress'`;
    } else if (filter.filter === 'done') {
      query += ` AND status = 'done'`;
    }

    query += ' ORDER BY created_at DESC';

    const result = await this.pool.query(query, params);
    return result.rows.map(row => this.mapRowToTask(row));
  }

  async getGuildStats(guildId: string): Promise<GuildStats> {
    const result = await this.pool.query(
      `SELECT 
        COUNT(*) as total,
        COUNT(*) FILTER (WHERE status = 'done') as completed,
        COUNT(*) FILTER (WHERE status = 'in_progress') as in_progress,
        COUNT(*) FILTER (WHERE status = 'todo') as todo
       FROM tasks WHERE guild_id = $1`,
      [guildId]
    );

    const { total, completed, in_progress, todo } = result.rows[0];
    const completionRate = total > 0 ? Math.round((completed / total) * 100) : 0;

    return {
      total: parseInt(total),
      completed: parseInt(completed),
      inProgress: parseInt(in_progress),
      todo: parseInt(todo),
      completionRate,
    };
  }

  async getPendingReminders(): Promise<{ id: string; taskId: string; remindAt: Date }[]> {
    const result = await this.pool.query(
      `SELECT id, task_id, remind_at FROM reminders 
       WHERE sent = FALSE AND remind_at <= NOW()
       ORDER BY remind_at ASC`
    );
    return result.rows.map(row => ({
      id: row.id,
      taskId: row.task_id,
      remindAt: row.remind_at,
    }));
  }

  async markReminderSent(id: string): Promise<void> {
    await this.pool.query('UPDATE reminders SET sent = TRUE WHERE id = $1', [id]);
  }

  async createReminder(taskId: string, remindAt: Date): Promise<void> {
    await this.pool.query(
      'INSERT INTO reminders (task_id, remind_at) VALUES ($1, $2)',
      [taskId, remindAt]
    );
  }

  private mapRowToTask(row: any): Task {
    return {
      id: row.id,
      title: row.title,
      description: row.description,
      status: row.status,
      priority: row.priority,
      assigneeId: row.assignee_id,
      creatorId: row.creator_id,
      guildId: row.guild_id,
      channelId: row.channel_id,
      dueDate: row.due_date,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  }
}
