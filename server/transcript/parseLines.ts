// Pure text-level parser: rows of positioned cells -> ParsedTranscript.
// No PDF code here, so it can be unit-tested with a synthetic text fixture.
//
// A "line" is one visual row of one column of the transcript, already in
// reading order. Each cell carries its horizontal position (x) and width (w)
// in arbitrary but consistent units (PDF points from the PDF path, character
// offsets from `linesFromText`). Positions are only used to line numbers up
// with the "Attempted / Earned / Grade" column headers.

import type { ParsedTranscript, TranscriptCourse, TranscriptTerm } from "./types"

export type Cell = { x: number; w: number; text: string }
export type Line = { cells: Cell[] }

const TERM_RE = /^(Autumn|Winter|Spring|Summer)\s+(\d{4})$/
const SUBJECT_RE = /^[A-Z]{2,5}$/
const NUMBER_RE = /^\d{3,5}[A-Z]?$/
const SUBJECT_AND_NUMBER_RE = /^([A-Z]{2,5})\s+(\d{3,5}[A-Z]?)$/
const UNITS_RE = /^\d+(?:\.\d+)?$/
const GPA_RE = /^\d\.\d{1,4}$/
const CUM_TOTALS_RE = /\b(?:Cumulative|Cum) Totals\s+(\d+(?:\.\d+)?)\s+(\d+(?:\.\d+)?)/i
const CREDIT_HEADER_WORD_RE = /^(Earned|Units|Course|Description|Attempted|Grade|Score|Component|Test|Term|Date)$/i

type Section =
  | "none"
  | "programs"
  | "external"
  | "test"
  | "transfer"
  | "record"
  | "honors"
  | "careerTotals"
  | "milestones"

/** Section headings as printed on UChicago PeopleSoft UCSR_TSRPT exports. */
const SECTION_HEADINGS: [RegExp, Section][] = [
  [/^Academic Program History$/i, "programs"],
  [/^External Education$/i, "external"],
  [/^Test Credits?$/i, "test"],
  [/^Transfer Credits?$/i, "transfer"],
  [/^Beginning of .*Record$/i, "record"],
  [/^Honors\/Awards$/i, "honors"],
  [/^.*Career Totals$/i, "careerTotals"],
  [/^Milestones$/i, "milestones"],
  [/^End of /i, "none"],
]

const lineText = (l: Line) => l.cells.map((c) => c.text).join("  ")

/** Split a monospace text layout into Lines. Cells are runs separated by 2+ spaces. */
export function linesFromText(text: string): Line[] {
  return text.split(/\r?\n/).flatMap((raw) => {
    if (!raw.trim()) return []
    const cells: Cell[] = []
    const re = /\S+(?: \S+)*/g
    let m: RegExpExecArray | null
    while ((m = re.exec(raw))) cells.push({ x: m.index, w: m[0].length, text: m[0] })
    return [{ cells }]
  })
}

type ColumnHeaders = { attempted: Cell; earned: Cell; grade: Cell; description: Cell | null }

function findHeaders(line: Line): ColumnHeaders | null {
  const by = (re: RegExp) => line.cells.find((c) => re.test(c.text)) ?? null
  const attempted = by(/^Attempted$/i)
  const earned = by(/^Earned$/i)
  const grade = by(/^Grade$/i)
  if (!attempted || !earned || !grade || !by(/^Course$/i)) return null
  return { attempted, earned, grade, description: by(/^Description$/i) }
}

/** Which header column a cell belongs to: biggest horizontal overlap, else nearest centre. */
function columnOf(cell: Cell, headers: ColumnHeaders): "attempted" | "earned" | "grade" {
  const cols = ["attempted", "earned", "grade"] as const
  const overlap = (h: Cell) =>
    Math.min(cell.x + cell.w, h.x + h.w) - Math.max(cell.x, h.x)
  const centre = (c: Cell) => c.x + c.w / 2
  let best: (typeof cols)[number] = cols[0]
  let bestScore = -Infinity
  for (const col of cols) {
    const h = headers[col]
    const ov = overlap(h)
    const score = ov > 0 ? 1e6 + ov : -Math.abs(centre(cell) - centre(h))
    if (score > bestScore) {
      bestScore = score
      best = col
    }
  }
  return best
}

function parseUnits(s: string | undefined): number | null {
  if (s === undefined || !UNITS_RE.test(s)) return null
  return Number(s)
}

function parseGpa(s: string, label: string, warnings: string[]): number | null {
  const v = Number(s)
  if (!GPA_RE.test(s) || !(v >= 0 && v <= 4)) {
    warnings.push(`${label} "${s}" is not a GPA between 0 and 4; left blank.`)
    return null
  }
  return v
}

type CourseRow = { subject: string; number: string; rest: Cell[] }

function matchCourseRow(line: Line): CourseRow | null {
  const [a, b, ...rest] = line.cells
  if (!a) return null
  if (b && SUBJECT_RE.test(a.text) && NUMBER_RE.test(b.text)) {
    return { subject: a.text, number: b.text, rest }
  }
  const m = SUBJECT_AND_NUMBER_RE.exec(a.text)
  if (m) return { subject: m[1], number: m[2], rest: b ? [b, ...rest] : [] }
  return null
}

function classifyProgram(name: string): ParsedTranscript["programs"][number]["kind"] | null {
  if (/\((?:Minor)\)\s*$/i.test(name) || /^Minor in\b/i.test(name)) return "minor"
  if (/\((?:B\.?A\.?|B\.?S\.?|A\.?B\.?|S\.?B\.?|M\.?S\.?|M\.?A\.?)\)\s*$/i.test(name)) return "major"
  if (/^(Specialization|Track|Concentration)\b/i.test(name)) return "other"
  return null
}

export function parseTranscriptLines(lines: Line[]): ParsedTranscript {
  const out: ParsedTranscript = {
    programs: [],
    entryTerm: null,
    cumulativeGpa: null,
    terms: [],
    courses: [],
    transferCredit: [],
    warnings: [],
  }
  const w = out.warnings

  let section: Section = "none"
  let headers: ColumnHeaders | null = null
  let term: TranscriptTerm | null = null
  let lastCourse: TranscriptCourse | null = null
  let lastCourseLine: Line | null = null
  let creditGroup = "" // e.g. "Test Credits Applied Toward Bachelor's Degree"
  let creditDetailUnits = 0
  let creditTotals: { label: string; units: number }[] = []
  let printedCum: { attempted: number | null; earned: number | null } | null = null

  const flushCreditGroup = () => {
    // Called when a credit section ends: if only a total was printed, record it.
    for (const t of creditTotals) {
      if (creditDetailUnits === 0) {
        out.transferCredit.push({ description: t.label, units: t.units })
        w.push(
          `${t.label}: only a total of ${t.units} units is printed; the individual exams/courses are not listed. Add them on the review screen.`,
        )
      } else if (creditDetailUnits !== t.units) {
        w.push(
          `${t.label}: listed lines add up to ${creditDetailUnits} units but the printed total is ${t.units}.`,
        )
      }
    }
    creditTotals = []
    creditDetailUnits = 0
  }

  for (const line of lines) {
    const text = lineText(line).trim()
    if (!text) continue
    // Page header/footer (name, ID, issue date, page number): never extracted.
    if (/^(Name:|Student ID:|Date Issued:|Page \d+ of \d+$|UNOFFICIAL TRANSCRIPT$)/i.test(text)) continue

    // --- section headings ---------------------------------------------------
    const heading = SECTION_HEADINGS.find(([re]) => re.test(text))
    if (heading) {
      if (section === "test" || section === "transfer") flushCreditGroup()
      section = heading[1]
      if (section === "test" || section === "transfer") creditGroup = text
      lastCourse = null
      continue
    }

    // --- term heading: always (re)enters the course record ------------------
    const tm = TERM_RE.exec(text)
    if (tm) {
      if (section === "test" || section === "transfer") flushCreditGroup()
      section = "record"
      term = { term: `${tm[1]} ${tm[2]}`, termGpa: null, cumulativeGpa: null }
      out.terms.push(term)
      lastCourse = null
      continue
    }

    // --- GPA lines (per term or career) -------------------------------------
    const termGpa = /\bTerm GPA:?\s+(\S+)/i.exec(text)
    const cumGpa = /\b(?:Cum|Cumulative) GPA:?\s+(\S+)/i.exec(text)
    if (termGpa || cumGpa) {
      if (termGpa) {
        if (term && section === "record") term.termGpa = parseGpa(termGpa[1], `${term.term} term GPA`, w)
        else w.push(`Found a term GPA (${termGpa[1]}) outside any term; ignored.`)
      }
      if (cumGpa) {
        if (section === "careerTotals" || !term || section !== "record") {
          out.cumulativeGpa = parseGpa(cumGpa[1], "Cumulative GPA", w)
          const nums = CUM_TOTALS_RE.exec(text)
          if (nums) printedCum = { attempted: Number(nums[1]), earned: Number(nums[2]) }
        } else {
          term.cumulativeGpa = parseGpa(cumGpa[1], `${term.term} cumulative GPA`, w)
        }
      }
      lastCourse = null
      continue
    }

    // A course-table header row always means we are in the course record.
    const h = findHeaders(line)
    // (Transfer sections may print their own course tables; those stay credit lines.)
    if (h && section !== "transfer") {
      if (section === "test") flushCreditGroup()
      section = "record"
      headers = h
      lastCourse = null
      continue
    }

    switch (section) {
      case "programs": {
        let name = text
        let kind: ParsedTranscript["programs"][number]["kind"] | null = null
        const labelled = /^(Program|Plan|Major|Minor|Sub-?Plan):\s*(.*)$/i.exec(text)
        if (labelled) {
          const label = labelled[1].toLowerCase()
          name = labelled[2].trim()
          kind = label === "program" ? "program" : label === "major" ? "major" : label === "minor" ? "minor" : "plan"
          if (!name) continue
        }
        const start = /^(?:Start Quarter|Admit Term|Entry Term|Start Term):\s*(.*)$/i.exec(name)
        if (start) {
          const t = start[1].trim()
          if (TERM_RE.test(t)) {
            if (!out.entryTerm) out.entryTerm = t.replace(/\s+/, " ")
          } else w.push(`Could not read the start quarter "${t}".`)
          continue
        }
        if (/^(?:Current )?Status:/i.test(name)) continue
        const guessed = kind ?? classifyProgram(name)
        if (!guessed) {
          w.push(`Could not tell whether "${name}" is a major, minor or something else; marked as "other".`)
        }
        out.programs.push({ name, kind: guessed ?? "other" })
        continue
      }

      case "test":
      case "transfer": {
        const totals = /^Totals?:\s+(\d+(?:\.\d+)?)$/i.exec(text)
        if (totals) {
          creditTotals.push({ label: creditGroup, units: Number(totals[1]) })
          continue
        }
        if (line.cells.every((c) => CREDIT_HEADER_WORD_RE.test(c.text))) continue // column header row
        const last = line.cells[line.cells.length - 1]
        const units = parseUnits(last?.text)
        if (units !== null && line.cells.length > 1) {
          const description = line.cells.slice(0, -1).map((c) => c.text).join(" ")
          out.transferCredit.push({ description, units })
          creditDetailUnits += units
        } else if (line.cells.length === 1) {
          // Sub-heading such as "Test Credits Applied Toward Bachelor's Degree"
          if (section === "test" || section === "transfer") {
            flushCreditGroup()
            creditGroup = text
          }
        } else {
          out.transferCredit.push({ description: text, units: null })
          w.push(`Credit line "${text}" has no readable unit count.`)
        }
        continue
      }

      case "record": {
        const row = matchCourseRow(line)
        if (row) {
          lastCourse = readCourse(row, headers, term, w)
          lastCourseLine = line
          out.courses.push(lastCourse)
          continue
        }
        // Wrapped title: a lone cell that starts at the Description column, right after a course.
        if (lastCourse && lastCourseLine && line.cells.length === 1) {
          const c = line.cells[0]
          const descX = headers?.description?.x ?? lastCourseLine.cells[2]?.x
          if (descX !== undefined && Math.abs(c.x - descX) <= 2) {
            lastCourse.title = `${lastCourse.title} ${c.text}`.replace(/\s+/g, " ").trim()
            continue
          }
        }
        if (/^Term Totals\b|^Cum(?:ulative)? Totals\b/i.test(text)) continue
        w.push(`Could not read a line in ${term?.term ?? "the course record"}: "${text}"`)
        continue
      }

      case "careerTotals": {
        const nums = CUM_TOTALS_RE.exec(text)
        if (nums) printedCum = { attempted: Number(nums[1]), earned: Number(nums[2]) }
        continue
      }

      default:
        continue // header block, external education, honors, milestones
    }
  }
  if (section === "test" || section === "transfer") flushCreditGroup()

  // --- consistency checks -----------------------------------------------------
  if (out.courses.length === 0) w.push("No courses were found on this transcript.")
  if (out.cumulativeGpa === null) {
    const lastCum = [...out.terms].reverse().find((t) => t.cumulativeGpa !== null)
    if (lastCum) {
      out.cumulativeGpa = lastCum.cumulativeGpa
      w.push(`No career cumulative GPA printed; using the ${lastCum.term} cumulative GPA.`)
    } else if (out.courses.some((c) => !c.inProgress)) {
      w.push("No cumulative GPA found.")
    }
  }
  if (out.terms.length > 0 && out.terms.every((t) => t.termGpa === null && t.cumulativeGpa === null)) {
    w.push("Per-term GPAs are not printed on this transcript.")
  }
  for (const t of out.terms) {
    const cs = out.courses.filter((c) => c.term === t.term)
    if (cs.length === 0) w.push(`${t.term} is listed but has no courses.`)
    const ip = cs.filter((c) => c.inProgress).length
    if (ip > 0 && ip < cs.length) {
      w.push(`${t.term}: some courses have a final grade and some do not; check which are still in progress.`)
    }
  }
  if (printedCum) {
    const sum = (k: "unitsAttempted" | "unitsEarned") =>
      out.courses.reduce((s, c) => s + (c[k] ?? 0), 0)
    const att = sum("unitsAttempted")
    const earned = sum("unitsEarned")
    if (printedCum.attempted !== null && printedCum.attempted !== att) {
      w.push(
        `Printed cumulative attempted units (${printedCum.attempted}) differ from the courses listed (${att}). ` +
          `The transcript may count courses that are not printed (for example current-quarter registrations).`,
      )
    }
    if (printedCum.earned !== null && printedCum.earned !== earned) {
      w.push(`Printed cumulative earned units (${printedCum.earned}) differ from the courses listed (${earned}).`)
    }
  }
  return out
}

function readCourse(
  row: CourseRow,
  headers: ColumnHeaders | null,
  term: TranscriptTerm | null,
  w: string[],
): TranscriptCourse {
  const code = `${row.subject} ${row.number}`
  const termName = term?.term ?? ""
  if (!term) w.push(`${code} appears before any term heading; its term is unknown.`)

  const titleCells: Cell[] = []
  const vals: Record<"attempted" | "earned" | "grade", string[]> = { attempted: [], earned: [], grade: [] }

  if (headers) {
    // Everything left of the Attempted column is title; the rest goes by column.
    for (const c of row.rest) {
      if (c.x < headers.attempted.x) titleCells.push(c)
      else vals[columnOf(c, headers)].push(c.text)
    }
  } else {
    // No column headers seen: fall back to trailing tokens.
    w.push(`${code}: no column headers found; units and grade read by position only.`)
    const rest = [...row.rest]
    if (rest.length && !UNITS_RE.test(rest[rest.length - 1].text)) vals.grade.push(rest.pop()!.text)
    const nums: string[] = []
    while (rest.length && UNITS_RE.test(rest[rest.length - 1].text)) nums.unshift(rest.pop()!.text)
    vals.attempted = nums.slice(0, 1)
    vals.earned = nums.slice(1, 2)
    titleCells.push(...rest)
  }

  const title = titleCells.map((c) => c.text).join(" ").replace(/\s+/g, " ").trim()
  if (!title) w.push(`${code} (${termName}): title not found.`)

  for (const k of ["attempted", "earned", "grade"] as const) {
    if (vals[k].length > 1) w.push(`${code} (${termName}): more than one value under ${k} (${vals[k].join(", ")}).`)
  }
  const unitsAttempted = parseUnits(vals.attempted[0])
  const unitsEarned = parseUnits(vals.earned[0])
  if (vals.attempted[0] !== undefined && unitsAttempted === null)
    w.push(`${code} (${termName}): could not read attempted units "${vals.attempted[0]}".`)
  if (vals.earned[0] !== undefined && unitsEarned === null)
    w.push(`${code} (${termName}): could not read earned units "${vals.earned[0]}".`)

  const grade = vals.grade[0] ?? null
  const inProgress = grade === null || /^IP$/i.test(grade)
  if (grade !== null && !/^([A-D][+-]?|F|P|N|W|I|IP|R|Q|S|U|NGR|NR|NC|CR|T)$/.test(grade)) {
    w.push(`${code} (${termName}): unusual grade "${grade}"; kept as printed.`)
  }
  if (grade === null && unitsAttempted === null) {
    w.push(`${code} (${termName}): no units or grade printed.`)
  }
  return { code, title, term: termName, grade, unitsAttempted, unitsEarned, inProgress }
}
