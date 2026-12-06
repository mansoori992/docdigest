# DocDigest

Upload a PDF, get a faithful brief (overview, key takeaways, decisions, actions, deadlines, key figures), a plain-language version, and answers to questions, every claim linked to the page and quote it came from. English and Arabic.

## Stack

| Layer | Choice | Why |
|---|---|---|
| App | Next.js 16 (App Router, TypeScript, Tailwind 4) | One codebase for landing page, app and API; deploys to Vercel |
| Database | Postgres (Neon in production) via Drizzle ORM | Relational data, atomic quota counters, cascade deletes |
| Auth | Email + password (scrypt), DB sessions, httpOnly cookie | No extra vendor |
| PDF | pdf.js **in the browser** | The PDF never leaves the device; only page text is sent |
| AI | Anthropic Claude (`AI_MODEL`, default `claude-opus-5-5`), structured outputs | Validated JSON with page refs; quotes verified server-side |
| Payments | Stripe Checkout subscriptions in AED + Customer Portal + signed webhooks | Works for UAE businesses; no card data touches us |

## How it works

1. Browser extracts text per page (`src/lib/pdf-text.ts` also fixes visually stored Arabic).
2. `POST /api/documents` validates, checks plan limits, atomically reserves quota, stores page text, and generates the brief in the background (`after()`).
3. The model returns JSON (`src/lib/ai/schemas.ts`). Every quote is checked against the page text (`src/lib/ai/verify.ts`); wrong pages are corrected and unsupported quotes are flagged "unverified" in the UI.
4. Q&A sends the whole document from a prompt cache (cheap follow-ups), or BM25-retrieved pages for very long documents.
5. Failures release the quota. A daily AI spend ceiling (`AI_DAILY_BUDGET_USD`) acts as a kill switch.

## Run locally

```bash
cp .env.example .env.local     # set DATABASE_URL; AI_PROVIDER=mock runs without an API key
npm install
npm run db:migrate
npm run dev
```

## Tests

```bash
npm test                         # unit + integration (needs local Postgres from .env.local)
node tests/e2e/flow.mjs          # browser end-to-end against a running server (uses /usr/bin/google-chrome)
```

## Deploy

See [docs/DEPLOY.md](docs/DEPLOY.md).

## Plans

Defined in `src/lib/plans.ts`. Free: 3 docs/month, 30 pages. Pro: AED 59/month or AED 590/year, 60 docs, 200 pages, 600 questions. Business: from AED 999/month, handled through `/business` leads and Stripe manually.

## Rename the product

Change `src/lib/brand.ts`.
