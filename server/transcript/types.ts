// Contract between the transcript parser and the rest of the app.
// The parser lives in server/transcript/parse.ts and exports:
//   parseTranscript(pdf: Uint8Array): Promise<ParsedTranscript>

export type TranscriptCourse = {
  /** e.g. "CMSC 14100" (subject + catalog number, single space) */
  code: string
  title: string
  /** e.g. "Autumn 2025" */
  term: string
  /** Letter grade or mark exactly as printed: "A-", "P", "W", "IP" (in progress) ... */
  grade: string | null
  /** Units attempted / earned as printed (UChicago courses are usually 100 units) */
  unitsAttempted: number | null
  unitsEarned: number | null
  /** True when the term has no final grade yet */
  inProgress: boolean
}

export type TranscriptTerm = {
  term: string
  termGpa: number | null
  cumulativeGpa: number | null
}

export type ParsedTranscript = {
  programs: { name: string; kind: "program" | "major" | "minor" | "plan" | "other" }[]
  /** Entering term if printed, e.g. "Autumn 2025" */
  entryTerm: string | null
  cumulativeGpa: number | null
  terms: TranscriptTerm[]
  courses: TranscriptCourse[]
  /** Test / AP / transfer credit lines, if printed */
  transferCredit: { description: string; units: number | null }[]
  /** Anything the parser could not confidently read, for the student to fix on the review screen */
  warnings: string[]
}
