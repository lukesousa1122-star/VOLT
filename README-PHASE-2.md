# VOLT Phase 2 — Authentication, operations, and Discord foundation

This is a development foundation, not a deployed service. It adds:
- Discord OAuth sign-in through Supabase Auth.
- Live build and catalog reads/writes through Postgres + RLS.
- Staff role visibility and owner-only role controls via a Supabase Edge Function.
- A separate Discord bot service scaffold.
- Tighter role-specific database policies and audit logging.

## 1. Install and run the web app

```bash
npm install
cp .env.example .env.local
npm run dev
```

Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in `.env.local`.

## 2. Configure Supabase

1. Create a Supabase project.
2. Run `supabase/migrations/0001_initial.sql`, then `0002_phase_two_security.sql` in the SQL Editor.
3. In Authentication → Providers, enable Discord and configure the Discord OAuth client ID and secret.
4. Add your local and production app URLs to Supabase Authentication → URL Configuration.
5. The first owner role must be provisioned securely; do not insert an OWNER role from browser code.

### Owner provisioning (important)

The Edge Function verifies the authenticated user's Discord provider ID against `VOLT_OWNER_DISCORD_ID`, a server-side secret. It never allows an OWNER grant. Configure function secrets using the Supabase CLI / dashboard:
- `SUPABASE_URL`
- `SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY`
- `VOLT_OWNER_DISCORD_ID`
- `ALLOWED_ORIGIN` (your exact production website origin)

Deploy the function:
```bash
supabase functions deploy owner-admin
```

Provision the initial owner role once using a trusted administrator process after the owner's Discord OAuth account exists. Keep the service-role key private. Never expose it in `VITE_` variables, a public repository, browser storage, or Discord bot command output.

## 3. Discord bot

The bot is a separate Node process. Install its dependencies from `apps/discord-bot`, then set its environment variables in the hosting provider's secret manager:
- `DISCORD_BOT_TOKEN`
- `DISCORD_CLIENT_ID`
- `DISCORD_GUILD_ID`
- `SUPABASE_URL`
- `SUPABASE_SERVICE_ROLE_KEY`

Run:
```bash
cd apps/discord-bot
npm install
npm run dev
```

The `/staff` command intentionally requires a database link table and one-time linking workflow before it can return a role. Do not treat Discord display names as authentication. The bot does not yet include ticket/moderation actions.

## 4. Important implementation boundaries

- This manages VOLT's own platform catalog and build records. It does not modify any third-party game's live shop, assets, matchmaking, or game servers.
- Only publish builds/files that you are authorized to distribute.
- Discord bot tokens and Supabase service-role keys are server secrets.
- The owner function's Discord provider identity check must be tested against the identity payload returned by your configured Supabase Discord provider before production use.
- Do not deploy until the migration and function have been reviewed in your own Supabase project.

## 5. Next milestones

1. Add secure Discord account linking with expiring, single-use codes.
2. Implement bot tickets, moderation, announcements, and audit events.
3. Add object storage uploads with checksum validation and signed download URLs.
4. Add tests, rate limits, monitoring, and deployment automation.
5. Build the SwiftUI companion app after backend contracts stabilize.
