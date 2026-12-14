# VOLT complete setup & deployment guide

This package is a source-code foundation. It is not already connected to your accounts, deployed, signed, or tested against your Supabase/Discord projects. Follow these steps in order.

## A. Critical credential safety

Two Discord bot tokens were pasted into the chat. Treat both as compromised:
1. Open Discord Developer Portal → Applications → your bot → Bot.
2. Reset the token and invalidate the exposed values.
3. Do not paste the replacement token into GitHub, source files, screenshots, or chat.
4. Add the replacement through the Owner Panel after completing sections B–D.

The web app stores only the encrypted token payload. Encryption key, Supabase service-role key, and bot token belong only in server-side secret storage. Never create `VITE_DISCORD_BOT_TOKEN` or commit `.env` files.

## B. Supabase setup

1. Create a Supabase project.
2. In SQL Editor, run migrations in order:
   - `supabase/migrations/0001_initial.sql`
   - `supabase/migrations/0002_phase_two_security.sql`
   - `supabase/migrations/0003_community_and_bot_security.sql`
3. Enable Discord under Authentication → Providers. Add the Discord OAuth Client ID and Client Secret from your Discord application.
4. In Authentication → URL Configuration, add your exact web app URL and local development callback URLs. Configure the provider callback URL shown by Supabase in the Discord Developer Portal.
5. Set the web app environment variables from `.env.example` in your hosting provider. Only the Supabase project URL and anon/publishable key belong in the browser.

### Provision the first owner

After the owner signs in through Discord once, find that user's UUID in Supabase Authentication → Users. In the SQL Editor, run this trusted, one-time operation, replacing the UUID:

```sql
insert into public.user_roles (user_id, role)
values ('REPLACE-WITH-OWNER-AUTH-USER-UUID', 'OWNER')
on conflict (user_id) do update set role = 'OWNER';
```

Set `VOLT_OWNER_DISCORD_ID` to the owner's Discord numeric user ID (Developer Mode → Copy User ID). The Edge Functions compare this ID to the authenticated Discord identity. Do not use a bot token here.

## C. Deploy Edge Functions

Install the Supabase CLI and log in, then set secrets (use your own values):

```bash
supabase login
supabase link --project-ref YOUR_PROJECT_REF
supabase secrets set SUPABASE_URL="https://YOUR_PROJECT.supabase.co"
supabase secrets set SUPABASE_ANON_KEY="YOUR_SUPABASE_ANON_KEY"
supabase secrets set SUPABASE_SERVICE_ROLE_KEY="YOUR_SERVICE_ROLE_KEY"
supabase secrets set VOLT_OWNER_DISCORD_ID="YOUR_NUMERIC_DISCORD_USER_ID"
supabase secrets set ALLOWED_ORIGIN="https://YOUR-VOLT-DOMAIN.example"
```

Generate a 32-byte encryption key locally and set it as a secret. Do not commit the generated value:

```bash
openssl rand -base64 32
supabase secrets set VOLT_CONFIG_ENCRYPTION_KEY="PASTE_GENERATED_BASE64_VALUE"
```

Deploy:

```bash
supabase functions deploy owner-admin
supabase functions deploy owner-bot-config
supabase functions deploy discord-link
```

Check the function logs after deployment. The owner dashboard only shows the bot-token control when the signed-in user has the OWNER role; the Edge Function independently verifies the configured Discord owner ID.

## D. Deploy the Discord bot

Create a Discord application and bot, invite it to your server with only the permissions it needs (View Channels, Send Messages, Read Message History, Manage Channels, Moderate Members, Ban Members as appropriate). Enable the Server Members intent only if your implementation requires it. Copy the application ID, server ID, and staff role ID.

Host `apps/discord-bot` as a persistent Node 22 service. Configure these server-side environment variables in the hosting dashboard:

- `DISCORD_CLIENT_ID`
- `DISCORD_GUILD_ID`
- `SUPABASE_URL`
- `SUPABASE_SERVICE_ROLE_KEY`
- `VOLT_CONFIG_ENCRYPTION_KEY` (same value as the Edge Function)
- `DISCORD_STAFF_ROLE_ID` (optional)

Do not set a bot token in the environment once the Owner Panel has saved an encrypted token. On first startup, if no encrypted token exists, the bot can temporarily use `DISCORD_BOT_TOKEN` from the host secret manager. Remove that fallback secret after setting the Owner Panel token.

Use a process manager configured to restart on exit. The bot checks the encrypted config version every 30 seconds; after the owner rotates the token, it exits so the host restarts it and it loads the new token. Examples: Docker restart policy `unless-stopped`, PM2 with `autorestart: true`, or a hosting platform's always-on worker restart policy. A one-shot serverless function is not suitable for a Discord gateway bot.

## E. Run the website locally

```bash
npm install
cp .env.example .env.local
# Edit .env.local with your Supabase URL and anon key
npm run dev
```

Production build:

```bash
npm run build
```

The build command has not been run in this environment because dependency installation timed out. Run it in your development environment and fix any errors before deployment.

## F. iOS companion app / IPA

SwiftUI source is in `apps/ios/VOLTCompanion/VoltCompanionApp.swift`. The source is not an IPA. To create a real installable IPA, you need macOS, Xcode, an Apple Developer signing setup, a unique bundle ID, and a provisioning profile. Follow `apps/ios/README.md`. Replace all placeholders first. Never embed service-role keys or Discord bot tokens in the iOS app.

## G. Included Discord commands

- `/link code:` — one-time account linking code from the dashboard, expires after 10 minutes.
- `/ticket subject:` and `/close` — private support channel lifecycle.
- `/suggest idea:` — stores a suggestion for staff review.
- `/announce message:` — server permission required.
- `/giveaway prize: minutes:` — reaction entry and scheduled winner announcement.
- `/warn`, `/timeout`, `/ban` — Discord permission-gated moderation with database records.

The giveaway timer currently runs in process memory; if the bot restarts before a giveaway ends, that scheduled draw will not automatically resume. Add a persistent scheduler before relying on giveaways for critical events.

## H. Security and operational checklist

- Rotate both previously exposed bot tokens before proceeding.
- Keep `.env`, service-role keys, encryption keys, and bot tokens out of Git.
- Use HTTPS for the website and download endpoints.
- Only distribute builds you are authorized to distribute.
- Configure Discord channel/category and role permissions deliberately.
- Add rate limiting, monitoring, backups, retention rules, and tests before production.
- Review the database policies against your actual staff responsibilities.
- Verify the Discord provider identity payload with a test account before granting owner privileges.
- The independent VOLT catalog does not alter any third-party game's live shop, assets, matchmaking, or game servers.
