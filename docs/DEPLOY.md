# Deploying Zubdify

Production = Vercel (app) + Neon (Postgres) + Anthropic (AI) + Stripe (payments).

## 1. Vercel project

1. Import the GitHub repo in Vercel (framework: Next.js, defaults are fine).
2. Storage tab → add **Neon Postgres** (region: Frankfurt, Managed Better Auth off, env prefix `DATABASE`). This sets `DATABASE_URL` and `DATABASE_POSTGRES_*`; the app also accepts `DATABASE_POSTGRES_URL`.
3. `vercel.json` runs database migrations on every build and pins the function region to `fra1`, next to the database.

## 2. Environment variables (Vercel → Settings → Environment Variables)

| Name | Value |
|---|---|
| `DATABASE_URL` | set by the Neon integration (use the pooled URL) |
| `APP_URL` | optional; defaults to the Vercel production URL |
| `APP_URL` | `https://your-domain` (no trailing slash) |
| `ANTHROPIC_API_KEY` | from console.anthropic.com → API keys |
| `AI_MODEL` | `claude-opus-5-5` (or `claude-sonnet-5-5` / `claude-haiku-5-5` to cut cost) |
| `AI_DAILY_BUDGET_USD` | e.g. `25`; processing pauses for the day when reached |
| `STRIPE_SECRET_KEY` | `sk_test_...` until launch, then `sk_live_...` |
| `STRIPE_WEBHOOK_SECRET` | from step 3 |
| `ADMIN_EMAILS` | your email, for `/admin` and error alerts |
| `ALERT_EMAILS` | optional; who gets error alerts if not the admins |
| `RESEND_API_KEY` | from resend.com; turns on password reset, email confirmation, team invites and error alerts |
| `EMAIL_FROM` | e.g. `Zubdify <hello@zubdify.com>` (domain verified in Resend) |

Email confirmation is only enforced once `RESEND_API_KEY` is set, so the app stays usable without email. Accounts created before then are asked to confirm on their next visit; accounts created before this feature shipped count as confirmed.

Never set `AI_PROVIDER` in production.

## 3. Stripe

1. Developers → Webhooks → Add endpoint: `https://your-domain/api/billing/webhook`.
2. Events: `checkout.session.completed`, `customer.subscription.created`, `customer.subscription.updated`, `customer.subscription.deleted`, `customer.subscription.paused`, `customer.subscription.resumed`, `invoice.payment_failed`.
3. Copy the signing secret into `STRIPE_WEBHOOK_SECRET` and redeploy.
4. Settings → Billing → Customer portal: enable cancel and payment method update, save.
5. Prices are created inline at checkout (AED 59/month, AED 590/year); no products need to be created.

Test card: `4242 4242 4242 4242`, any future date, any CVC.

## 4. Going live checklist

- [ ] Real AI tested on a few real documents (English and Arabic)
- [ ] Stripe account activated (UAE business details), live keys swapped in, live webhook added
- [ ] Domain connected, `APP_URL` updated
- [ ] Support email in `src/lib/brand.ts` works
- [ ] Privacy and Terms reviewed by a lawyer for your entity
- [ ] Vercel plan is Pro (Hobby doesn't allow commercial use)


## Notes from the first deploy

- `ANTHROPIC_API_KEY` must be a Console API key (`sk-ant-api03-…`). A `sk-ant-usr-…` sign-in token fails with `401 invalid x-api-key`.
- Stripe accounts open in live mode. Use the sandbox's `sk_test_…` key and create the webhook inside the sandbox.
- Save the Customer portal settings once in the sandbox, or `billingPortal.sessions.create` fails.
