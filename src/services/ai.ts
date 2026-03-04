import OpenAI from 'openai';
import { CreateTaskInput } from '../types';

export class AIService {
  private client: OpenAI;

  constructor(apiKey: string) {
    this.client = new OpenAI({ apiKey });
  }

  async parseTaskFromText(text: string, userId: string, guildId: string): Promise<Partial<CreateTaskInput>> {
    try {
      const response = await this.client.chat.completions.create({
        model: 'gpt-4o-mini',
        messages: [
          {
            role: 'system',
            content: `You are a task parsing assistant. Extract task details from natural language.
            Return a JSON object with these fields:
            - title: The main task title (required)
            - description: Additional context (optional)
            - priority: One of "low", "medium", "high", "urgent" (default: "medium")
            - dueDate: ISO date string if mentioned, null if not
            - assigneeMention: Username/mention if specified, null if not
            
            Examples:
            "Remind @alice to review the PR by tomorrow" -> {"title": "Review the PR", "priority": "medium", "dueDate": "2024-03-05T17:00:00Z", "assigneeMention": "alice"}
            "Urgent: Fix production bug by EOD" -> {"title": "Fix production bug", "priority": "urgent", "dueDate": "2024-03-04T17:00:00Z"}
            "Create task for team meeting next Monday" -> {"title": "Team meeting", "priority": "medium", "dueDate": "2024-03-11T09:00:00Z"}`
          },
          {
            role: 'user',
            content: text,
          },
        ],
        response_format: { type: 'json_object' },
      });

      const content = response.choices[0].message.content;
      if (!content) {
        return this.fallbackParse(text, userId, guildId);
      }

      const parsed = JSON.parse(content);
      
      return {
        title: parsed.title || text,
        description: parsed.description || '',
        priority: parsed.priority || 'medium',
        dueDate: parsed.dueDate ? new Date(parsed.dueDate) : undefined,
        status: 'todo',
        creatorId: userId,
        guildId,
        channelId: guildId,
      };
    } catch (error) {
      console.error('AI parsing error:', error);
      return this.fallbackParse(text, userId, guildId);
    }
  }

  async suggestTaskPriority(title: string, description: string): Promise<string> {
    try {
      const response = await this.client.chat.completions.create({
        model: 'gpt-4o-mini',
        messages: [
          {
            role: 'system',
            content: 'Analyze this task and suggest a priority: low, medium, high, or urgent. Consider keywords like "bug", "production", "urgent", "ASAP", "critical" for high priority. Return only the priority word.'
          },
          {
            role: 'user',
            content: `Title: ${title}\nDescription: ${description}`,
          },
        ],
      });

      const priority = response.choices[0].message.content?.toLowerCase().trim();
      if (['low', 'medium', 'high', 'urgent'].includes(priority || '')) {
        return priority!;
      }
      return 'medium';
    } catch (error) {
      return 'medium';
    }
  }

  async generateTaskSummary(tasks: { title: string; status: string }[]): Promise<string> {
    try {
      const response = await this.client.chat.completions.create({
        model: 'gpt-4o-mini',
        messages: [
          {
            role: 'system',
            content: 'Generate a brief, friendly summary of the team\'s tasks. Highlight progress and any urgent items. Keep it under 100 words.'
          },
          {
            role: 'user',
            content: JSON.stringify(tasks),
          },
        ],
      });

      return response.choices[0].message.content || 'Here is your task summary.';
    } catch (error) {
      return 'Here is your task summary.';
    }
  }

  private fallbackParse(text: string, userId: string, guildId: string): Partial<CreateTaskInput> {
    // Simple regex-based parsing as fallback
    const priorityMatch = text.match(/\b(urgent|high priority|critical|asap)\b/i);
    const priority = priorityMatch ? 'urgent' : 'medium';

    // Clean up the title
    const title = text
      .replace(/\b(remind|task|todo|create)\s+/i, '')
      .replace(/\b(me|us|team)\s+to\s+/i, '')
      .replace(/\b(by|due)\s+\w+/i, '')
      .trim();

    return {
      title: title || text,
      description: '',
      priority,
      status: 'todo',
      creatorId: userId,
      guildId,
      channelId: guildId,
    };
  }
}
