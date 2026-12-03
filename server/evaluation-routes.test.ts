import { createHash } from "node:crypto"
import { beforeEach, describe, expect, it } from "vitest"
import { Hono } from "hono"
import { evaluationRoutes, MAX_UPLOADS_PER_HOUR } from "./evaluation-routes"
import { createStore, type Store } from "./auth/store"
import { NotAnEvaluationError } from "./evaluations/parse"
import type { ParsedEvaluation } from "./evaluations/types"

const PDF = (marker: string) => new File([`%PDF-1.4 ${marker}`], `${marker}.pdf`, { type: "application/pdf" })

// Fake parser: the file body decides what comes back.
async function fakeParse(pdf: Uint8Array): Promise<ParsedEvaluation> {
  const text = new TextDecoder().decode(pdf)
  if (text.includes("transcript")) {
    throw new NotAnEvaluationError({ valid: false, format: null, checks: [{ name: "University disclaimer", passed: false, required: true }] })
  }
  if (text.includes("broken")) throw new Error("bad xref")
  return { fingerprint: text.includes("B") ? "fp-B" : "fp-A", header: { courseCodes: ["STAT 99999"] } } as ParsedEvaluation
}

let store: Store
let app: Hono
const cookies: Record<string, string> = {}

function signIn(email: string) {
  const id = `user-${email}`
  store.users.set(email, { id, email, createdAt: 0 })
  const token = `token-${email}`
  store.sessions.set(createHash("sha256").update(token).digest("hex"), { userId: id, expiresAt: Date.now() + 1e9 })
  cookies[email] = `cp_session=${token}`
}

const upload = (who: string | null, ...files: File[]) => {
  const body = new FormData()
  files.forEach((f) => body.append("files", f))
  return app.request("/evaluations/upload", { method: "POST", body, headers: who ? { Cookie: cookies[who] } : {} })
}

beforeEach(() => {
  store = createStore()
  app = new Hono()
  app.route("/evaluations", evaluationRoutes({ store, parse: fakeParse }))
  signIn("a@uchicago.edu")
  signIn("b@uchicago.edu")
})

describe("evaluation uploads", () => {
  it("requires sign-in", async () => {
    expect((await upload(null, PDF("A"))).status).toBe(401)
  })

  it("parses each file and reports per-file results", async () => {
    const res = await upload("a@uchicago.edu", PDF("A"), PDF("transcript"), PDF("broken"), new File(["hello"], "notes.txt"))
    expect(res.status).toBe(200)
    const { results } = (await res.json()) as { results: any[] }
    expect(results.map((r) => (r.ok ? "ok" : r.error))).toEqual(["ok", "not_evaluation", "parse_failed", "not_pdf"])
    expect(results[1].failedChecks).toEqual(["University disclaimer"])
  })

  it("counts the same report once, even from different students", async () => {
    const first = ((await (await upload("a@uchicago.edu", PDF("A"))).json()) as any).results[0]
    const again = ((await (await upload("a@uchicago.edu", PDF("A"))).json()) as any).results[0]
    const other = ((await (await upload("b@uchicago.edu", PDF("A"))).json()) as any).results[0]
    expect([first.duplicate, again.duplicate, other.duplicate]).toEqual([false, true, true])
    expect([again.uploadedBefore, other.uploadedBefore]).toEqual([true, false])
    expect(store.evaluations.size).toBe(1)
  })

  it("lists only the student's own uploads", async () => {
    await upload("a@uchicago.edu", PDF("A"))
    await upload("b@uchicago.edu", PDF("B"))
    const mine = (await (await app.request("/evaluations/mine", { headers: { Cookie: cookies["a@uchicago.edu"] } })).json()) as any
    expect(mine.evaluations.map((e: ParsedEvaluation) => e.fingerprint)).toEqual(["fp-A"])
  })

  it("rate-limits uploads per student", async () => {
    const many = Array.from({ length: 10 }, (_, i) => PDF(`A${i}`))
    for (let i = 0; i < MAX_UPLOADS_PER_HOUR / 10; i++) expect((await upload("a@uchicago.edu", ...many)).status).toBe(200)
    expect((await upload("a@uchicago.edu", PDF("A"))).status).toBe(429)
    expect((await upload("b@uchicago.edu", PDF("A"))).status).toBe(200)
  })

  it("rejects requests with no files", async () => {
    expect((await upload("a@uchicago.edu")).status).toBe(400)
  })
})
