import { createHash, createHmac, randomBytes, randomInt, randomUUID, timingSafeEqual } from "node:crypto"
import { Hono, type Context } from "hono"
import { deleteCookie, getCookie, setCookie } from "hono/cookie"
import { createMiddleware } from "hono/factory"
import type { Mailer } from "./email"
import type { Store, User } from "./store"

export const CODE_TTL_MS = 10 * 60 * 1000
export const MAX_ATTEMPTS = 5
export const RESEND_COOLDOWN_MS = 60 * 1000
export const MAX_SENDS_PER_HOUR = 5
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000
export const SESSION_COOKIE = "cp_session"

// Exactly @uchicago.edu (no subdomains such as @alumni.uchicago.edu).
const UCHICAGO_EMAIL = /^[a-z0-9._%+-]+@uchicago\.edu$/

export function normalizeEmail(raw: unknown): string | null {
  if (typeof raw !== "string") return null
  const email = raw.trim().toLowerCase()
  return email.length <= 254 && UCHICAGO_EMAIL.test(email) ? email : null
}

const sha256 = (s: string) => createHash("sha256").update(s).digest("hex")

type Deps = {
  store: Store
  mailer: Mailer
  secret: string
  now?: () => number
  secureCookies?: boolean
  /**
   * DEV ONLY: any 6-digit code signs in (the address must still be @uchicago.edu).
   * Used while real email isn't set up. index.ts never enables it in production.
   */
  acceptAnyCode?: boolean
}
type Vars = { Variables: { user: User } }

export function authRoutes({ store, mailer, secret, now = Date.now, secureCookies = false, acceptAnyCode = false }: Deps) {
  // HMAC with a server secret, bound to the email, so a leaked store can't be brute-forced offline.
  const hashCode = (email: string, code: string) => createHmac("sha256", secret).update(`${email}:${code}`).digest("hex")

  const app = new Hono()

  app.post("/request-code", async (c) => {
    const body = await c.req.json().catch(() => ({}))
    const email = normalizeEmail(body.email)
    if (!email) return c.json({ error: "invalid_email", message: "Use your @uchicago.edu email address." }, 400)

    const t = now()
    const prev = store.codes.get(email)
    const recent = (prev?.sentAt ?? []).filter((s) => t - s < 60 * 60 * 1000)
    const last = recent.at(-1)
    if (last !== undefined && t - last < RESEND_COOLDOWN_MS) {
      return c.json({ error: "too_soon", retryAfter: Math.ceil((RESEND_COOLDOWN_MS - (t - last)) / 1000) }, 429)
    }
    if (recent.length >= MAX_SENDS_PER_HOUR) return c.json({ error: "too_many_requests" }, 429)

    const code = randomInt(0, 1_000_000).toString().padStart(6, "0")
    store.codes.set(email, { codeHash: hashCode(email, code), expiresAt: t + CODE_TTL_MS, attempts: 0, sentAt: [...recent, t] })

    try {
      await mailer(email, code)
    } catch (err) {
      console.error("[auth] failed to send code", err)
      store.codes.delete(email)
      return c.json({ error: "send_failed" }, 502)
    }
    return c.json({ ok: true, expiresInSeconds: CODE_TTL_MS / 1000, ...(acceptAnyCode ? { devAnyCode: true } : {}) })
  })

  app.post("/verify-code", async (c) => {
    const body = await c.req.json().catch(() => ({}))
    const email = normalizeEmail(body.email)
    const code = typeof body.code === "string" ? body.code.replace(/\s/g, "") : ""
    if (!email || !/^\d{6}$/.test(code)) return c.json({ error: "invalid_input" }, 400)

    const pending = store.codes.get(email)
    if (acceptAnyCode) {
      if (pending) store.codes.set(email, { ...pending, codeHash: "", expiresAt: 0 })
      return signIn(c, email)
    }
    if (!pending || pending.codeHash === "" || now() > pending.expiresAt) {
      return c.json({ error: "expired", message: "That code has expired. Request a new one." }, 400)
    }
    if (pending.attempts >= MAX_ATTEMPTS) {
      return c.json({ error: "too_many_attempts", message: "Too many tries. Request a new code." }, 429)
    }

    const ok = timingSafeEqual(Buffer.from(pending.codeHash, "hex"), Buffer.from(hashCode(email, code), "hex"))
    if (!ok) {
      pending.attempts++
      const left = MAX_ATTEMPTS - pending.attempts
      return c.json({ error: "wrong_code", attemptsLeft: left }, left > 0 ? 400 : 429)
    }

    // Single use. Keep sentAt so the resend rate limit still applies.
    store.codes.set(email, { ...pending, codeHash: "", expiresAt: 0 })
    return signIn(c, email)
  })

  function signIn(c: Context, email: string) {
    let user = store.users.get(email)
    const isNew = !user
    if (!user) {
      user = { id: randomUUID(), email, createdAt: now() }
      store.users.set(email, user)
    }

    const token = randomBytes(32).toString("base64url")
    store.sessions.set(sha256(token), { userId: user.id, expiresAt: now() + SESSION_TTL_MS })
    setCookie(c, SESSION_COOKIE, token, {
      httpOnly: true,
      sameSite: "Lax",
      secure: secureCookies,
      path: "/",
      maxAge: SESSION_TTL_MS / 1000,
    })
    return c.json({ user: publicUser(user), isNew })
  }

  app.get("/me", requireUser(store, now), (c) => c.json({ user: publicUser(c.get("user")) }))

  app.post("/logout", (c) => {
    const token = getCookie(c, SESSION_COOKIE)
    if (token) store.sessions.delete(sha256(token))
    deleteCookie(c, SESSION_COOKIE, { path: "/" })
    return c.json({ ok: true })
  })

  return app
}

/** Middleware for any route that needs a signed-in student. */
export function requireUser(store: Store, now: () => number = Date.now) {
  return createMiddleware<Vars>(async (c, next) => {
    const token = getCookie(c, SESSION_COOKIE)
    const session = token ? store.sessions.get(sha256(token)) : undefined
    if (!token || !session || now() > session.expiresAt) {
      if (token) store.sessions.delete(sha256(token))
      return c.json({ error: "unauthenticated" }, 401)
    }
    const user = [...store.users.values()].find((u) => u.id === session.userId)
    if (!user) return c.json({ error: "unauthenticated" }, 401)
    c.set("user", user)
    await next()
  })
}

const publicUser = (u: User) => ({ id: u.id, email: u.email })
