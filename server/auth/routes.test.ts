import { beforeEach, describe, expect, it } from "vitest"
import { Hono } from "hono"
import { authRoutes, CODE_TTL_MS, MAX_ATTEMPTS, normalizeEmail, RESEND_COOLDOWN_MS, requireUser } from "./routes"
import { createStore, type Store } from "./store"

let store: Store
let sent: { to: string; code: string }[]
let clock: number
let app: Hono

const post = (path: string, body: unknown, cookie?: string) =>
  app.request(`/auth${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(cookie ? { Cookie: cookie } : {}) },
    body: JSON.stringify(body),
  })

beforeEach(() => {
  store = createStore()
  sent = []
  clock = 1_000_000
  app = new Hono()
  app.route(
    "/auth",
    authRoutes({ store, secret: "test-secret", now: () => clock, mailer: async (to, code) => void sent.push({ to, code }) }),
  )
  app.get("/private", requireUser(store, () => clock), (c) => c.json({ ok: true }))
})

describe("normalizeEmail", () => {
  it("accepts @uchicago.edu, trims and lowercases", () => {
    expect(normalizeEmail("  Jane.Doe@UChicago.edu ")).toBe("jane.doe@uchicago.edu")
  })
  it.each(["jane@gmail.com", "jane@alumni.uchicago.edu", "jane@uchicago.edu.evil.com", "@uchicago.edu", "", 42])(
    "rejects %s",
    (e) => expect(normalizeEmail(e)).toBeNull(),
  )
})

describe("sign-in by code", () => {
  it("rejects non-UChicago emails without sending", async () => {
    const res = await post("/request-code", { email: "a@gmail.com" })
    expect(res.status).toBe(400)
    expect(sent).toHaveLength(0)
  })

  it("sends a 6-digit code and signs in with it", async () => {
    expect((await post("/request-code", { email: "Student@uchicago.edu" })).status).toBe(200)
    expect(sent[0].to).toBe("student@uchicago.edu")
    expect(sent[0].code).toMatch(/^\d{6}$/)

    const res = await post("/verify-code", { email: "student@uchicago.edu", code: sent[0].code })
    expect(res.status).toBe(200)
    const json: any = await res.json()
    expect(json.user.email).toBe("student@uchicago.edu")
    expect(json.isNew).toBe(true)

    const cookie = res.headers.get("set-cookie")!
    expect(cookie).toMatch(/cp_session=.+HttpOnly/)
    const me = await app.request("/auth/me", { headers: { Cookie: cookie.split(";")[0] } })
    expect(me.status).toBe(200)
    expect((await app.request("/private", { headers: { Cookie: cookie.split(";")[0] } })).status).toBe(200)
  })

  it("never stores the code in plain text", async () => {
    await post("/request-code", { email: "s@uchicago.edu" })
    expect(JSON.stringify([...store.codes.values()])).not.toContain(sent[0].code)
  })

  it("codes are single use", async () => {
    await post("/request-code", { email: "s@uchicago.edu" })
    await post("/verify-code", { email: "s@uchicago.edu", code: sent[0].code })
    expect((await post("/verify-code", { email: "s@uchicago.edu", code: sent[0].code })).status).toBe(400)
  })

  it("codes expire", async () => {
    await post("/request-code", { email: "s@uchicago.edu" })
    clock += CODE_TTL_MS + 1
    const res = await post("/verify-code", { email: "s@uchicago.edu", code: sent[0].code })
    expect(((await res.json()) as any).error).toBe("expired")
  })

  it("locks the code after too many wrong attempts", async () => {
    await post("/request-code", { email: "s@uchicago.edu" })
    const wrong = sent[0].code === "000000" ? "111111" : "000000"
    for (let i = 0; i < MAX_ATTEMPTS; i++) await post("/verify-code", { email: "s@uchicago.edu", code: wrong })
    const res = await post("/verify-code", { email: "s@uchicago.edu", code: sent[0].code })
    expect(res.status).toBe(429)
  })

  it("rate-limits resends", async () => {
    await post("/request-code", { email: "s@uchicago.edu" })
    expect((await post("/request-code", { email: "s@uchicago.edu" })).status).toBe(429)
    clock += RESEND_COOLDOWN_MS
    expect((await post("/request-code", { email: "s@uchicago.edu" })).status).toBe(200)
    // a newer code replaces the older one
    expect((await post("/verify-code", { email: "s@uchicago.edu", code: sent[0].code })).status).toBe(sent[0].code === sent[1].code ? 200 : 400)
  })

  it("requires a session for protected routes and logout ends it", async () => {
    expect((await app.request("/private")).status).toBe(401)
    await post("/request-code", { email: "s@uchicago.edu" })
    const res = await post("/verify-code", { email: "s@uchicago.edu", code: sent[0].code })
    const cookie = res.headers.get("set-cookie")!.split(";")[0]
    await post("/logout", {}, cookie)
    expect((await app.request("/private", { headers: { Cookie: cookie } })).status).toBe(401)
  })

  it("the same email gets the same user on later sign-ins", async () => {
    await post("/request-code", { email: "s@uchicago.edu" })
    const a: any = await (await post("/verify-code", { email: "s@uchicago.edu", code: sent[0].code })).json()
    clock += RESEND_COOLDOWN_MS
    await post("/request-code", { email: "s@uchicago.edu" })
    const b: any = await (await post("/verify-code", { email: "s@uchicago.edu", code: sent[1].code })).json()
    expect(b.user.id).toBe(a.user.id)
    expect(b.isNew).toBe(false)
  })
})

describe("dev mode: accept any code", () => {
  const devApp = () => {
    const s = createStore()
    const a = new Hono()
    a.route("/auth", authRoutes({ store: s, secret: "x", mailer: async () => {}, acceptAnyCode: true }))
    const req = (path: string, body: unknown) =>
      a.request(`/auth${path}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })
    return { req }
  }

  it("signs in with any 6-digit code, even without requesting one", async () => {
    const { req } = devApp()
    const res = await req("/verify-code", { email: "dev@uchicago.edu", code: "123456" })
    expect(res.status).toBe(200)
    expect(res.headers.get("set-cookie")).toMatch(/cp_session=/)
  })

  it("tells the client it's in dev mode", async () => {
    const { req } = devApp()
    expect(await (await req("/request-code", { email: "dev@uchicago.edu" })).json()).toMatchObject({ devAnyCode: true })
  })

  it("still requires a @uchicago.edu address and a 6-digit code", async () => {
    const { req } = devApp()
    expect((await req("/verify-code", { email: "dev@gmail.com", code: "123456" })).status).toBe(400)
    expect((await req("/verify-code", { email: "dev@uchicago.edu", code: "12" })).status).toBe(400)
  })

  it("is off by default", async () => {
    await post("/request-code", { email: "s@uchicago.edu" })
    expect(((await (await post("/request-code", { email: "x@uchicago.edu" })).json()) as any).devAnyCode).toBeUndefined()
    const wrong = sent[0].code === "000000" ? "111111" : "000000"
    expect((await post("/verify-code", { email: "s@uchicago.edu", code: wrong })).status).toBe(400)
  })
})
