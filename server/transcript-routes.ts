import { Hono } from "hono"
import { bodyLimit } from "hono/body-limit"
import { requireUser } from "./auth/routes"
import type { Store } from "./auth/store"
import { parseTranscript } from "./transcript/parse"

const MAX_BYTES = 5 * 1024 * 1024

export function transcriptRoutes(store: Store) {
  const app = new Hono()

  // Parses an unofficial transcript and returns what was found for the student to review.
  // Nothing is saved here: the student confirms on the review screen first (spec §6.2).
  app.post(
    "/parse",
    requireUser(store),
    bodyLimit({ maxSize: MAX_BYTES, onError: (c) => c.json({ error: "too_large", message: "PDF must be under 5 MB." }, 413) }),
    async (c) => {
      const form = await c.req.formData().catch(() => null)
      const file = form?.get("file")
      if (!(file instanceof File)) return c.json({ error: "no_file" }, 400)

      const bytes = new Uint8Array(await file.arrayBuffer())
      if (new TextDecoder().decode(bytes.slice(0, 5)) !== "%PDF-") {
        return c.json({ error: "not_pdf", message: "Upload the transcript as a PDF." }, 400)
      }

      try {
        const transcript = await parseTranscript(bytes)
        if (transcript.courses.length === 0) {
          return c.json({ error: "no_courses", message: "We couldn't find any courses. Is this a UChicago unofficial transcript?" }, 422)
        }
        return c.json({ transcript })
      } catch (err) {
        // Don't log the PDF or its text: it holds the student's personal data.
        console.error("[transcript] parse failed:", (err as Error).message)
        return c.json({ error: "parse_failed", message: "We couldn't read that PDF." }, 422)
      }
    },
  )

  return app
}
