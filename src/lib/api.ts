import type { ParsedTranscript } from "../../server/transcript/types"
import type { ParsedEvaluation } from "../../server/evaluations/types"
export type { UploadResult } from "../../server/evaluation-routes"
import type { UploadResult } from "../../server/evaluation-routes"

export type ApiUser = { id: string; email: string }

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    public data: Record<string, unknown>,
  ) {
    super(typeof data.message === "string" ? data.message : code)
  }
}

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`/api${path}`, { credentials: "same-origin", ...init })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new ApiError(res.status, data.error ?? "unknown", data)
  return data as T
}

const json = (body: unknown): RequestInit => ({
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
})

export const api = {
  requestCode: (email: string) => call<{ ok: true; expiresInSeconds: number; devAnyCode?: boolean }>("/auth/request-code", json({ email })),
  verifyCode: (email: string, code: string) => call<{ user: ApiUser; isNew: boolean }>("/auth/verify-code", json({ email, code })),
  me: () => call<{ user: ApiUser }>("/auth/me"),
  parseTranscript: (file: File) => {
    const body = new FormData()
    body.append("file", file)
    return call<{ transcript: ParsedTranscript }>("/transcript/parse", { method: "POST", body })
  },
  uploadEvaluations: (files: File[]) => {
    const body = new FormData()
    files.forEach((f) => body.append("files", f))
    return call<{ results: UploadResult[] }>("/evaluations/upload", { method: "POST", body })
  },
  myEvaluations: () => call<{ evaluations: ParsedEvaluation[] }>("/evaluations/mine"),
  logout: () => call<{ ok: true }>("/auth/logout", { method: "POST" }),
}
