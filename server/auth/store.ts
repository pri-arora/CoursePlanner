import type { ParsedEvaluation } from "../evaluations/types"

// In-memory storage for sign-in codes, users, sessions and uploaded evaluations.
// Fine for local development; swap for a database before deploying
// (everything here is lost when the API restarts).

export type PendingCode = {
  codeHash: string
  expiresAt: number
  attempts: number
  sentAt: number[] // send timestamps, for rate limiting
}

export type User = { id: string; email: string; createdAt: number }
export type Session = { userId: string; expiresAt: number }
export type StoredEvaluation = { evaluation: ParsedEvaluation; uploadedBy: Set<string>; firstUploadedAt: number }

export function createStore() {
  const codes = new Map<string, PendingCode>() // key: normalized email
  const users = new Map<string, User>() // key: normalized email
  const sessions = new Map<string, Session>() // key: sha256(session token)
  const evaluations = new Map<string, StoredEvaluation>() // key: evaluation fingerprint
  const uploadTimes = new Map<string, number[]>() // key: user id, for rate limiting

  return { codes, users, sessions, evaluations, uploadTimes }
}

export type Store = ReturnType<typeof createStore>
