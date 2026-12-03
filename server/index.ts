import { randomBytes } from "node:crypto"
import { serve } from "@hono/node-server"
import { Hono } from "hono"
import { logger } from "hono/logger"
import { createMailer } from "./auth/email"
import { authRoutes } from "./auth/routes"
import { createStore } from "./auth/store"
import { evaluationRoutes } from "./evaluation-routes"
import { transcriptRoutes } from "./transcript-routes"

const prod = process.env.NODE_ENV === "production"
const secret = process.env.AUTH_SECRET ?? (prod ? undefined : randomBytes(32).toString("hex"))
if (!secret) throw new Error("AUTH_SECRET must be set in production")

export const store = createStore()

// DEV ONLY, while real email isn't set up: any 6-digit code signs in.
// On by default outside production; AUTH_ACCEPT_ANY_CODE=0 turns it off. Never on in production.
const acceptAnyCode = !prod && process.env.AUTH_ACCEPT_ANY_CODE !== "0"
if (acceptAnyCode) console.warn("[auth] DEV: any 6-digit code will sign in (set AUTH_ACCEPT_ANY_CODE=0 to require the real code)")

export const app = new Hono().basePath("/api")
app.use(logger())

app.get("/health", (c) => c.json({ ok: true }))
app.route("/auth", authRoutes({ store, mailer: createMailer(), secret, secureCookies: prod, acceptAnyCode }))
app.route("/transcript", transcriptRoutes(store))
app.route("/evaluations", evaluationRoutes({ store }))

const port = Number(process.env.API_PORT ?? 8787)
if (process.env.NODE_ENV !== "test") {
  serve({ fetch: app.fetch, port }, () => console.log(`[api] listening on http://localhost:${port}`))
}
