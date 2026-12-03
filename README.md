# CoursePlanner
helps design a course of study.

See the [product spec](spec.md).

## Running the UI

```bash
npm install
cp .env.example .env   # add your PostHog project key to turn on analytics
npm run dev            # web on http://localhost:5173, API on :8787 (API_PORT=8788 npm run dev to use another API port)
npm test               # API tests
```

The plan, feedback and admin screens still use **mock data** (`src/lib/data.ts`). The API (`server/`, Hono) handles:

- **Email sign-in** (`server/auth/`): `POST /api/auth/request-code` emails a 6-digit code to an `@uchicago.edu` address, and `POST /api/auth/verify-code` signs you in with an httpOnly session cookie. Codes are HMAC-hashed, expire after 10 minutes, work once, and lock after 5 wrong tries. Resends wait 60 seconds, with at most 5 per hour. Without `RESEND_API_KEY`, the code is printed to the API console.
- **Transcript parsing** (`server/transcript/`): `POST /api/transcript/parse` (signed in only) reads a UChicago unofficial transcript PDF and returns programs, entry term, GPA, courses (term, code, title, grade, units) and test credit. The student confirms it on a review screen. To try the parser on its own: `npx tsx server/transcript/cli.ts <transcript.pdf>`. To run the parser tests against a real file: `TRANSCRIPT_PDF=<path> npm test`. Real transcripts are never committed (`*.pdf` is gitignored).

- **Course evaluation uploads** (`server/evaluations/`, `POST /api/evaluations/upload`, signed in only; up to 10 PDFs at a time and 30 per hour; the same report is stored once by content fingerprint; `GET /api/evaluations/mine`): reads an official UChicago College Course Feedback PDF (the "blue" export).
  1. Checks the page 1 header to confirm it's a genuine report.
  2. Reads the course code(s), section, title, instructors, term, and enrollment and response counts.
  3. Reads the 1–5 agreement tables (mean, median and distribution, with each mean checked against its distribution) and the "recommend to" table.
  4. Reads the bar charts with local OCR (Tesseract), including hours per week, turned into a median, quartiles and mean.
  5. Tags key terms in the comments ("free A", "easy A", "lenient grading", "exams mirror psets", …) with negation handling.

  Raw comment text is never part of the output (spec §10.4). To try it: `npx tsx server/evaluations/cli.ts <report.pdf> [--evidence]`. To run the tests against a real file: `EVALUATION_PDF=<path> npm test`.

Users and sessions are kept **in memory** for now, so restarting the API signs everyone out.

- **Stack:** Vite + React + TypeScript + Tailwind v4.
- **Style:** tokens and button/card classes come from the [neobrutalism.dev](https://www.neobrutalism.dev/docs) "blue" registry style (`src/index.css`, `src/components/ui/`).
- **Screens:** sign-in (`#/signin`), profile (`#/profile`), plan grid with details panel, "Change this" and chat strip (`#/plan`), feedback form (`#/feedback`), moderation queue (`#/admin`).
- **Analytics:** PostHog via `src/lib/analytics.ts`. Every event is typed there. Events carry IDs, counts and enums only, never free text a student typed. Session replay masks all inputs and anything marked `data-private`. With no `VITE_POSTHOG_KEY`, events are only logged to the dev console.
