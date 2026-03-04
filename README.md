# TaskFlow Bot

AI-powered task management for Discord and Telegram teams.

## Features

- 🤖 **AI Task Parsing** - Create tasks using natural language
- 📋 **Kanban Boards** - Visual task management
- ⏰ **Smart Reminders** - AI-optimized notification timing
- 👥 **Team Collaboration** - Assign, comment, track progress
- 🔄 **Recurring Tasks** - Automate repetitive work
- 📊 **Analytics Dashboard** - Track team productivity

## Quick Start

### Prerequisites
- Node.js 18+
- PostgreSQL 14+
- Redis 7+
- Discord Bot Token
- Telegram Bot Token (optional)
- OpenAI API Key

### Installation

1. Clone the repository:
```bash
git clone https://github.com/realmpastai-web/taskflow-bot.git
cd taskflow-bot
```

2. Install dependencies:
```bash
npm install
```

3. Copy environment variables:
```bash
cp .env.example .env
# Edit .env with your credentials
```

4. Run database migrations:
```bash
npm run migrate
```

5. Build and start:
```bash
npm run build
npm start
```

### Docker Deployment

```bash
docker-compose up -d
```

## Usage

### Discord Commands

- `/task create <title> [assignee] [due] [priority]` - Create a new task
- `/task list [filter]` - List tasks with filters
- `/task view <id>` - View task details
- `/task update <id>` [options] - Update a task
- `/task delete <id>` - Delete a task
- `/dashboard` - Get dashboard link

### Natural Language Examples

- `@TaskFlow remind @alice to review the PR by tomorrow`
- `@TaskFlow create urgent bug: payment failing for @backend due EOD`
- `@TaskFlow what are my tasks for this week?`

### Telegram Commands

- `/task <title>` - Quick task creation
- `/tasks [filter]` - List tasks
- `/done <id>` - Mark task complete
- `/dashboard` - Get dashboard link

## Pricing

| Tier | Price | Features |
|------|-------|----------|
| Free | $0 | 3 users, 50 tasks |
| Team | $19/mo | 10 users, unlimited, AI parsing |
| Business | $49/mo | 50 users, dashboard, integrations |
| Enterprise | $99/mo | Unlimited, SSO, SLA |

## Tech Stack

- TypeScript + Node.js
- Discord.js v14
- Grammy (Telegram)
- OpenAI GPT-4o
- PostgreSQL
- Redis
- Next.js Dashboard
- Docker

## License

MIT

## Support

- Discord: [Support Server](https://discord.gg/taskflow)
- Email: support@quantbitrealm.com
