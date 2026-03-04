export interface BotConfig {
  discordToken: string;
  discordClientId: string;
  telegramToken: string;
  openaiApiKey: string;
  databaseUrl: string;
  redisUrl: string;
  dashboardUrl: string;
  port: number;
}

export interface Task {
  id: string;
  title: string;
  description: string;
  status: 'todo' | 'in_progress' | 'review' | 'done';
  priority: 'low' | 'medium' | 'high' | 'urgent';
  assigneeId?: string;
  creatorId: string;
  guildId: string;
  channelId: string;
  dueDate?: Date;
  createdAt: Date;
  updatedAt: Date;
}

export interface CreateTaskInput {
  title: string;
  description: string;
  status: Task['status'];
  priority: Task['priority'];
  assigneeId?: string;
  creatorId: string;
  guildId: string;
  channelId: string;
  dueDate?: Date;
}

export interface UpdateTaskInput {
  title?: string;
  description?: string;
  status?: Task['status'];
  priority?: Task['priority'];
  assigneeId?: string;
  dueDate?: Date;
}

export interface TaskFilter {
  filter?: 'all' | 'mine' | 'todo' | 'in_progress' | 'done';
  userId?: string;
}

export interface GuildStats {
  total: number;
  completed: number;
  inProgress: number;
  todo: number;
  completionRate: number;
}
