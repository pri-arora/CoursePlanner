import { Hono } from "hono"
import { bodyLimit } from "hono/body-limit"
import { requireUser } from "./auth/routes"
import type { Store, User } from "./auth/store"
import { NotAnEvaluationError, parseEvaluation } from "./evaluations/parse"
import type { ParsedEvaluation } from "./evaluations/types"

const MAX_BYTES = 10 * 1024 * 1024
const MAX_FILES = 10
/** OCR is CPU-heavy: cap PDFs per student per hour. */
export const MAX_UPLOADS_PER_HOUR = 30

type Deps = { store: Store; parse?: (pdf: Uint8Array) => Promise<ParsedEvaluation>; now?: () => number }

export type UploadResult =
  | { file: string; ok: true; duplicate: boolean; uploadedBefore: boolean; evaluation: ParsedEvaluation }
  | { file: string; ok: false; error: string; message: string; failedChecks?: string[] }

// Official evaluation PDFs from the UChicago course feedback site (spec §10.4).
// Only numbers and key terms are kept; ParsedEvaluation holds no comment text.
export function evaluationRoutes({ store, parse = (pdf) => parseEvaluation(pdf), now = Date.now }: Deps) {
  const app = new Hono<{ Variables: { user: User } }>()

  app.post(
    "/upload",
    requireUser(store, now),
    bodyLimit({ maxSize: MAX_BYTES * MAX_FILES, onError: (c) => c.json({ error: "too_large", message: "Upload at most 10 PDFs of 10 MB each." }, 413) }),
    async (c) => {
      const user = c.get("user")
      const form = await c.req.formData().catch(() => null)
      const files = (form?.getAll("files") ?? []).filter((f): f is File => f instanceof File)
      if (files.length === 0) return c.json({ error: "no_file", message: "Choose at least one PDF." }, 400)
      if (files.length > MAX_FILES) return c.json({ error: "too_many_files", message: `Upload at most ${MAX_FILES} PDFs at a time.` }, 400)

      const t = now()
      const recent = (store.uploadTimes.get(user.id) ?? []).filter((x) => t - x < 60 * 60 * 1000)
      if (recent.length + files.length > MAX_UPLOADS_PER_HOUR) {
        return c.json({ error: "too_many_requests", message: "You've uploaded a lot of PDFs this hour. Try again later." }, 429)
      }
      store.uploadTimes.set(user.id, [...recent, ...files.map(() => t)])

      const results: UploadResult[] = []
      for (const file of files) results.push(await handleFile(file, user.id))
      return c.json({ results })
    },
  )

  /** Evaluations this student has uploaded, newest first. */
  app.get("/mine", requireUser(store, now), (c) => {
    const id = c.get("user").id
    const mine = [...store.evaluations.values()]
      .filter((e) => e.uploadedBy.has(id))
      .sort((a, b) => b.firstUploadedAt - a.firstUploadedAt)
      .map((e) => e.evaluation)
    return c.json({ evaluations: mine })
  })

  async function handleFile(file: File, userId: string): Promise<UploadResult> {
    const name = file.name
    if (file.size > MAX_BYTES) return { file: name, ok: false, error: "too_large", message: "This PDF is over 10 MB." }
    const bytes = new Uint8Array(await file.arrayBuffer())
    if (new TextDecoder().decode(bytes.slice(0, 5)) !== "%PDF-") {
      return { file: name, ok: false, error: "not_pdf", message: "This isn't a PDF." }
    }
    try {
      const evaluation = await parse(bytes)
      const existing = store.evaluations.get(evaluation.fingerprint)
      if (existing) {
        const uploadedBefore = existing.uploadedBy.has(userId)
        existing.uploadedBy.add(userId)
        return { file: name, ok: true, duplicate: true, uploadedBefore, evaluation: existing.evaluation }
      }
      store.evaluations.set(evaluation.fingerprint, { evaluation, uploadedBy: new Set([userId]), firstUploadedAt: now() })
      return { file: name, ok: true, duplicate: false, uploadedBefore: false, evaluation }
    } catch (err) {
      if (err instanceof NotAnEvaluationError) {
        return {
          file: name,
          ok: false,
          error: "not_evaluation",
          message: "This doesn't look like a UChicago College course feedback report.",
          failedChecks: err.verification.checks.filter((c) => c.required && !c.passed).map((c) => c.name),
        }
      }
      // Don't log the PDF or its text.
      console.error("[evaluations] parse failed:", (err as Error).message)
      return { file: name, ok: false, error: "parse_failed", message: "We couldn't read this PDF." }
    }
  }

  return app
}
