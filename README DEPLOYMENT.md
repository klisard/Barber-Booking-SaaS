# Barbers SaaS - Multi-Tenant Booking System

A production-ready multi-tenant SaaS application for barbershops with a web dashboard and Telegram booking bot.

## Features

- **Multi-tenant architecture** with Row Level Security (RLS) for data isolation
- **Web Dashboard** for barbershops to manage:
  - Services (CRUD)
  - Staff members (CRUD)
  - Working hours per staff member
  - Time off management
  - Bookings view and management
  - Telegram bot settings
- **Telegram Booking Bot** for customers to:
  - Book appointments via inline keyboard interface
  - View their bookings
  - Cancel bookings
- **Double-booking prevention** using PostgreSQL exclusion constraints
- **Timezone-aware** slot generation
- **Atomic booking creation** to prevent race conditions

## Tech Stack

- **Frontend**: Next.js 14 (App Router), TypeScript, Tailwind CSS, shadcn/ui
- **Backend**: Next.js API Routes, Server Actions
- **Database**: Supabase (PostgreSQL) with RLS
- **Authentication**: Supabase Auth
- **Telegram Bot**: Telegraf
- **Validation**: Zod

## Prerequisites

- Node.js 18+ and npm/yarn
- A Supabase account and project
- A Telegram Bot Token (from [@BotFather](https://t.me/botfather))

## Setup Instructions

### 1. Clone and Install Dependencies

```bash
npm install
```

### 2. Set Up Supabase

1. Create a new project at [supabase.com](https://supabase.com)
2. Go to **Settings > API** and copy:
   - Project URL
   - `anon` public key
   - `service_role` key (keep this secret!)

### 3. Run Database Migrations

1. Install Supabase CLI (optional, for local development):
   ```bash
   npm install -g supabase
   ```

2. Or use the Supabase Dashboard:
   - Go to **SQL Editor** in your Supabase dashboard
   - Run the migration files in order:
     - `supabase/migrations/001_initial_schema.sql`
     - `supabase/migrations/002_rls_policies.sql`
     - `supabase/migrations/003_seed_data.sql`

### 4. Create Environment Variables

Create a `.env.local` file in the root directory:

```env
# Supabase
NEXT_PUBLIC_SUPABASE_URL=your_supabase_project_url
NEXT_PUBLIC_SUPABASE_ANON_KEY=your_supabase_anon_key
SUPABASE_SERVICE_ROLE_KEY=your_supabase_service_role_key

# Telegram
TELEGRAM_BOT_TOKEN=your_telegram_bot_token
TELEGRAM_WEBHOOK_SECRET=your_random_webhook_secret_string
NEXT_PUBLIC_TELEGRAM_BOT_USERNAME=your_bot_username

# App
APP_BASE_URL=http://localhost:3000
```

**Important**: 
- Generate a random string for `TELEGRAM_WEBHOOK_SECRET` (e.g., use `openssl rand -hex 32`)
- For production, set `APP_BASE_URL` to your deployed URL

### 5. Create a Tenant and Admin User

After running migrations, you need to:

1. **Create a user account** in Supabase:
   - Go to **Authentication > Users** in Supabase dashboard
   - Click "Add user" and create a user with email/password

2. **Create a tenant and membership** (run in Supabase SQL Editor):

```sql
-- Replace 'user-uuid-here' with the UUID of the user you just created
-- Replace 'Your Barbershop Name' with your barbershop name

INSERT INTO tenants (name, timezone) 
VALUES ('Your Barbershop Name', 'Europe/Tirane')
RETURNING id;

-- Copy the tenant ID from above, then:
INSERT INTO memberships (tenant_id, user_id, role)
VALUES ('tenant-id-from-above', 'user-uuid-here', 'admin');

-- Create bot settings for the tenant
INSERT INTO bot_settings (tenant_id, welcome_message, slot_interval_min, max_days_ahead)
VALUES ('tenant-id-from-above', 'Welcome! Choose a service to book an appointment.', 30, 30);
```

### 6. Set Up Telegram Bot

1. Create a bot with [@BotFather](https://t.me/botfather) on Telegram:
   - Send `/newbot` and follow instructions
   - Copy the bot token

2. Add the token to your `.env.local` file

3. **Register the webhook** (after starting the dev server):
   ```bash
   # Make sure your app is running, then visit:
   http://localhost:3000/api/telegram/register-webhook
   ```

   Or manually:
   ```bash
   curl -X POST "https://api.telegram.org/bot<YOUR_BOT_TOKEN>/setWebhook" \
     -H "Content-Type: application/json" \
     -d '{
       "url": "https://your-domain.com/api/telegram/webhook",
       "secret_token": "your_webhook_secret"
     }'
   ```

### 7. Run Development Server

```bash
npm run dev
```

The app will be available at `http://localhost:3000`

### 8. Expose Webhook for Local Development

For local development, use ngrok or similar:

```bash
# Install ngrok: https://ngrok.com/download
ngrok http 3000

# Copy the HTTPS URL (e.g., https://abc123.ngrok.io)
# Update APP_BASE_URL in .env.local
# Re-register webhook with the ngrok URL
```

## Usage

### Dashboard Access

1. Navigate to `http://localhost:3000/login`
2. Log in with the user credentials you created
3. Access the dashboard to:
   - Manage services
   - Add staff members
   - Set working hours
   - View bookings
   - Configure bot settings

### Telegram Bot Usage

1. **Get the bot link** for your tenant:
   ```
   https://t.me/YOUR_BOT_USERNAME?start=TENANT_<tenant-id>
   ```

2. Customers can:
   - Click the link or search for your bot
   - Use `/start` to begin booking
   - Follow the inline keyboard prompts
   - Share phone number to confirm booking
   - Use `/mybookings` to view their bookings
   - Use `/cancel` to cancel a booking

## Project Structure

```
├── supabase/
│   └── migrations/          # Database schema and RLS policies
├── src/
│   ├── app/
│   │   ├── (auth)/          # Authentication pages
│   │   ├── dashboard/       # Dashboard pages
│   │   ├── api/
│   │   │   └── telegram/    # Telegram webhook routes
│   │   └── layout.tsx       # Root layout
│   ├── components/
│   │   └── ui/              # shadcn/ui components
│   ├── lib/
│   │   ├── supabase/        # Supabase client utilities
│   │   ├── availability.ts  # Slot generation logic
│   │   └── utils.ts         # Utility functions
│   └── middleware.ts        # Auth middleware
└── README.md
```

## Database Schema

### Key Tables

- `tenants` - Barbershop tenants
- `memberships` - Links users to tenants
- `services` - Services offered (haircut, beard trim, etc.)
- `staff` - Staff members
- `staff_working_hours` - Weekly working hours per staff
- `staff_time_off` - Time off periods
- `customers` - Customer information
- `bookings` - Appointment bookings
- `bot_settings` - Per-tenant bot configuration
- `bot_sessions` - Bot conversation state

### Row Level Security (RLS)

All tenant-owned tables have RLS enabled. Users can only access data for tenants they belong to via the `memberships` table.

The Telegram webhook uses the `service_role` key to bypass RLS when creating bookings.

## Double-Booking Prevention

The system prevents double-booking using:

1. **PostgreSQL Exclusion Constraint**: A GIST index on `(staff_id, tstzrange(start_at, end_at))` ensures no overlapping bookings for the same staff member.

2. **Atomic Operations**: Bookings are created in a single transaction.

## Availability Algorithm

The `getAvailability()` function:
- Respects tenant timezone
- Checks staff working hours
- Excludes time off periods
- Excludes existing bookings
- Generates slots based on `slot_interval_min` setting
- Returns up to 12 available slots

## Production Deployment

1. **Deploy to Vercel/Netlify**:
   ```bash
   npm run build
   ```

2. **Set environment variables** in your hosting platform

3. **Update webhook URL** to your production domain

4. **Enable Supabase production database** and run migrations

5. **Set up SSL** (required for Telegram webhooks)

## Troubleshooting

### Webhook not receiving updates
- Verify webhook is registered: `https://api.telegram.org/bot<TOKEN>/getWebhookInfo`
- Check `TELEGRAM_WEBHOOK_SECRET` matches in both env and webhook registration
- Ensure your server is accessible via HTTPS

### RLS blocking queries
- Verify user has a membership record
- Check RLS policies are correctly applied
- Use service role key only in API routes (never in client code)

### Bookings not showing availability
- Verify staff has working hours set
- Check timezone settings match your location
- Ensure services are active

## License

MIT

## Support

For issues and questions, please open an issue on the repository.
