# CoursePlanner
helps design a course of study.

See the [product spec](spec.md).

## Running the UI

```bash
npm install
cp .env.example .env   # add your PostHog project key to turn on analytics
npm run dev            # http://localhost:5173
```

This first UI pass uses **mock data** (`src/lib/data.ts`). There's no backend, agent, auth or file upload yet.

- **Stack:** Vite + React + TypeScript + Tailwind v4.
- **Style:** tokens and button/card classes come from the [neobrutalism.dev](https://www.neobrutalism.dev/docs) "blue" registry style (`src/index.css`, `src/components/ui/`).
- **Screens:** sign-in (`#/signin`), profile (`#/profile`), plan grid with details panel, "Change this" and chat strip (`#/plan`), feedback form (`#/feedback`), moderation queue (`#/admin`).
- **Analytics:** PostHog via `src/lib/analytics.ts`. Every event is typed there. Events carry IDs, counts and enums only, never free text a student typed. Session replay masks all inputs and anything marked `data-private`. With no `VITE_POSTHOG_KEY`, events are only logged to the dev console.
