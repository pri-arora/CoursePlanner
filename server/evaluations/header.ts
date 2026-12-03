// Step 1: is this really a UChicago College course feedback report? Step 2: whose?
//
// Page 1 of the "blue" (Explorance Blue) report looks like:
//   STAT 25150 1 - Introduction to Mathematical Probability-A -
//   Instructor(s) - Robert A Fefferman
//   Project Title: College Course Feedback - Spring 2026
//   Number Enrolled: 26
//   Number of Responses: 17
//   Report Comments
//   Opinions expressed in these evaluations are those of students enrolled in the specific course and do not represent the University.
//   Creation Date: Monday, June 29, 2026
//
// These checks catch the wrong kind of file (a transcript, a syllabus, another school's
// form). They cannot prove a PDF wasn't edited; the numbers are cross-checked in parse.ts.

import type { EvaluationHeader, HeaderCheck, Season, Verification } from "./types"

export type Page1 = {
  /** Text lines of page 1, top to bottom */
  lines: string[]
  /** PDF document info, if any */
  meta?: { Title?: string; Producer?: string }
}

const SEASONS = ["Autumn", "Winter", "Spring", "Summer"] as const
const COURSE = String.raw`[A-Z]{3,5} \d{5}`
// "STAT 25150 1 - Title - Instructor(s) - Name" (title may itself contain " - ")
const HEADER_RE = new RegExp(
  String.raw`^\s*(${COURSE}(?:\s*/\s*${COURSE})*)\s+(\S+)\s+-\s+(.+?)\s+-\s+Instructor\(s\)\s+-\s+(.+?)\s*$`,
)
const PROJECT_RE = /^Project Title:\s*College Course Feedback\s*-\s*(Autumn|Winter|Spring|Summer)\s+(\d{4})\s*$/i
const DISCLAIMER =
  "Opinions expressed in these evaluations are those of students enrolled in the specific course and do not represent the University."

const norm = (s: string) => s.replace(/\s+/g, " ").trim()

export function verifyAndReadHeader(page1: Page1): { verification: Verification; header: EvaluationHeader | null } {
  const lines = page1.lines.map(norm).filter(Boolean)
  const checks: HeaderCheck[] = []
  const check = (name: string, passed: boolean, required = true, detail?: string) =>
    checks.push({ name, passed, required, ...(detail ? { detail } : {}) })

  // The course/instructor title wraps over 1–3 lines; it ends at the line containing "Instructor(s) -".
  const instrIdx = lines.findIndex((l) => /Instructor\(s\)\s+-/.test(l))
  const titleLine = instrIdx >= 0 ? norm(lines.slice(Math.max(0, instrIdx - 2), instrIdx + 1).join(" ")) : ""
  const titleStart = titleLine.search(new RegExp(COURSE))
  const m = titleStart >= 0 ? HEADER_RE.exec(titleLine.slice(titleStart)) : null
  check("course and instructor title", Boolean(m), true, m ? undefined : "No 'CODE NUMBER SECTION - Title - Instructor(s) - Name' line")

  const project = lines.map((l) => PROJECT_RE.exec(l)).find(Boolean) ?? null
  check("project title is 'College Course Feedback - <Quarter> <Year>'", Boolean(project))

  const enrolled = readInt(lines, "Number Enrolled:")
  const responses = readInt(lines, "Number of Responses:")
  check("number enrolled", enrolled !== null)
  check("number of responses", responses !== null)
  check(
    "responses do not exceed enrollment",
    enrolled !== null && responses !== null && responses <= enrolled,
    true,
    enrolled !== null && responses !== null ? `${responses} of ${enrolled}` : undefined,
  )
  check("University disclaimer", lines.some((l) => l.includes(DISCLAIMER)))

  // Soft signals: present on genuine downloads, but absent if someone re-saves the PDF.
  const metaTitle = page1.meta?.Title ? norm(page1.meta.Title) : null
  if (metaTitle !== null && m) {
    check("PDF title matches page header", metaTitle === norm(titleLine.slice(titleStart)), false)
  }
  if (page1.meta?.Producer !== undefined) {
    check("produced by the feedback system's PDF export", /EVO HTML to PDF/i.test(page1.meta.Producer), false, page1.meta.Producer)
  }

  const valid = checks.every((c) => c.passed || !c.required)
  const verification: Verification = { valid, format: valid ? "uchicago-blue-v1" : null, checks }
  if (!valid || !m || !project) return { verification, header: null }

  const season = (project[1][0].toUpperCase() + project[1].slice(1).toLowerCase()) as Season
  const year = Number(project[2])
  return {
    verification,
    header: {
      courseCodes: m[1].split("/").map(norm),
      section: m[2],
      title: m[3],
      instructors: splitInstructors(m[4]),
      term: { season, year, label: `${season} ${year}` },
      enrolled: enrolled!,
      responses: responses!,
      createdOn: readCreationDate(lines),
    },
  }
}

function readInt(lines: string[], label: string): number | null {
  const l = lines.find((x) => x.startsWith(label))
  const v = l ? Number(l.slice(label.length).trim()) : NaN
  return Number.isInteger(v) && v >= 0 ? v : null
}

/** "Robert A Fefferman", "A Smith, B Jones", "A Smith; B Jones", "A Smith and B Jones" */
export function splitInstructors(raw: string): string[] {
  return raw
    .split(/\s*[;,]\s*|\s+and\s+|\s*&\s*/)
    .map(norm)
    .filter(Boolean)
}

const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"]

function readCreationDate(lines: string[]): string | null {
  const l = lines.find((x) => x.startsWith("Creation Date:"))
  const m = l && /([A-Za-z]+)\s+(\d{1,2}),\s*(\d{4})/.exec(l)
  if (!m) return null
  const mon = MONTHS.indexOf(m[1].toLowerCase())
  if (mon < 0) return null
  return `${m[3]}-${String(mon + 1).padStart(2, "0")}-${m[2].padStart(2, "0")}`
}

export { SEASONS }
