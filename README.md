# 🎬 Action Baaki — AI Meeting Action Tracker

Paste Read.ai meeting notes (English / हिंदी / Hinglish) → get a structured summary, extracted action items with owners & due dates, and a **persistent tracker** that updates existing actions across meetings instead of creating duplicates.

A single shared web app for the whole team. One URL, no login.

## Stack

- **Next.js 15** (App Router) + **TypeScript** + **TailwindCSS** + ShadCN-style UI
- **Next.js API Routes** (backend) — all OpenAI & DB calls run server-side, so keys never reach the browser
- **Supabase PostgreSQL** (database)
- **OpenAI** (extraction + natural-language search)
- **Vercel** (hosting)

---

## 1. Set up Supabase

1. Create a project at [supabase.com](https://supabase.com).
2. Open **SQL Editor → New query**, paste the contents of `supabase/migrations/0001_init.sql`, and **Run**.
3. Go to **Project Settings → API** and copy:
   - **Project URL** → `NEXT_PUBLIC_SUPABASE_URL`
   - **service_role** secret key → `SUPABASE_SERVICE_ROLE_KEY` *(server-only — never expose this)*

## 2. Get an OpenAI key

Create a key at [platform.openai.com](https://platform.openai.com/api-keys) → `OPENAI_API_KEY`.

## 3. Run locally

```bash
cp .env.example .env.local   # fill in the 4 values
npm install
npm run dev                  # http://localhost:3000
```

Environment variables:

| Variable | Where | Notes |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | client + server | Supabase project URL |
| `SUPABASE_SERVICE_ROLE_KEY` | **server only** | service_role key |
| `OPENAI_API_KEY` | server only | OpenAI secret key |
| `OPENAI_MODEL` | server only | `gpt-4o` (default) or `gpt-4o-mini` for lower cost |

## 4. Deploy to Vercel (single URL)

1. Push this folder to a GitHub repo.
2. On [vercel.com](https://vercel.com) → **Add New → Project** → import the repo.
3. Under **Environment Variables**, add all four from the table above.
4. **Deploy.** Vercel gives you one public URL (e.g. `https://action-baaki.vercel.app`) that everyone on the team uses.

> The `/api/process-meeting` and `/api/search` routes set `maxDuration` so the OpenAI calls have enough time on Vercel's serverless functions.

---

## How it works

```
Paste notes ──▶ /api/process-meeting
                  │
                  ├─ extractMeeting()      OpenAI → structured JSON (summary + actions), translated to English
                  ├─ insert meeting + decisions + risks + blockers
                  └─ for each action:
                       findMatch()         fuzzy match (title + owner + project) vs existing tracker
                        ├─ match  → buildUpdate()  advance status, append dated comment trail
                        └─ no match → insert new
```

### Action matching (no duplicates)

The AI normalizes each task to a canonical title ("Rahul will complete API integration" → **API Integration**). `src/lib/matching.ts` then blends token-overlap (Jaccard) and edit-distance similarity on the title, confirmed by owner & project, against a threshold. Matched actions are **updated** (status advances, history is appended to `comments`); unmatched ones are created.

Example across three meetings:

| Meeting | Text | Result |
|---|---|---|
| 1 | "Rahul will complete API integration" | create — *API Integration · Open* |
| 2 | "Rahul completed API integration" | update — *Completed* |
| 3 | "API integration blocked by client dependency" | update — *Blocked* |

## Project structure

```
src/
  app/
    page.tsx                 Dashboard
    add-meeting/             Paste & process notes
    meetings/                List + [id] detail
    actions/                 Tracker (filters + quick views, inline status edit)
    blockers/                Blockers module
    search/                  Natural-language search
    api/                     process-meeting, dashboard, meetings, actions, blockers, search
  components/                sidebar, tables, filters, ui/* (shadcn-style primitives)
  lib/
    types.ts                 Domain types + canonical value lists
    supabase.ts              Server-only admin client
    extraction.ts            OpenAI extraction service
    matching.ts              Fuzzy action matching
    utils.ts                 Overdue logic, date formatting
supabase/migrations/0001_init.sql
```

## Future: Microsoft Graph / Teams (V1 deliberately omits this)

The schema stores raw text in `meetings.source_text` and is source-agnostic. To add automatic transcript retrieval later, add a fetcher that drops a transcript into the same `/api/process-meeting` pipeline — **no database changes required**.

## Adding authentication later

This is intentionally a shared, no-login tool. To add per-user auth: add Supabase Auth + a `users` table, turn on Row Level Security on the existing tables, and add an ownership column. No other schema changes needed.

## Notes & limitations

- OpenAI usage is billed per meeting processed and per search.
- Extraction quality depends on note quality; the UI lets you correct status, owner, etc. inline.
- ShadCN-style primitives are included directly (no CLI step needed). Add more components with `npx shadcn@latest add <component>` if you want.
