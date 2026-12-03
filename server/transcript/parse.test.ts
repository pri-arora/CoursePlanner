import { readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import { linesFromPages, linesFromText, parseTranscript, parseTranscriptLines, type PageItems, type TextItem } from "./parse"

// Synthetic fixture: made-up student, mirrors the UCSR_TSRPT layout after column split.
const synthetic = readFileSync(join(import.meta.dirname, "__fixtures__", "synthetic.txt"), "utf8")

describe("parseTranscriptLines (synthetic text fixture)", () => {
  const r = parseTranscriptLines(linesFromText(synthetic))

  it("reads programs and entry term from Academic Program History only", () => {
    expect(r.programs).toEqual([
      { name: "The College", kind: "program" },
      { name: "Biological Sciences (B.S.)", kind: "major" },
      { name: "Specialization in Ecology and Evolution", kind: "other" },
      { name: "Linguistics (B.A.)", kind: "major" },
      { name: "Creative Writing (Minor)", kind: "minor" },
      { name: "Interdisciplinary Thing", kind: "other" },
    ])
    expect(r.entryTerm).toBe("Autumn 2028")
    expect(r.warnings).toContain(
      'Could not tell whether "Interdisciplinary Thing" is a major, minor or something else; marked as "other".',
    )
  })

  it("reads career and per-term GPAs", () => {
    expect(r.cumulativeGpa).toBe(3.7)
    expect(r.terms).toEqual([
      { term: "Autumn 2028", termGpa: 3.5, cumulativeGpa: 3.5 },
      { term: "Winter 2029", termGpa: 4.0, cumulativeGpa: 3.7 },
      { term: "Spring 2029", termGpa: null, cumulativeGpa: null },
    ])
  })

  it("reads every course with term, grade as printed and units", () => {
    expect(r.courses.map((c) => [c.term, c.code, c.grade, c.unitsAttempted, c.unitsEarned, c.inProgress])).toEqual([
      ["Autumn 2028", "BIOS 20186", "B+", 100, 100, false],
      ["Autumn 2028", "LING 20001", "A-", 100, 100, false],
      ["Autumn 2028", "HUMA 19100", "P", 0, 0, false],
      ["Autumn 2028", "SOSC 15100", "W", 100, 0, false],
      ["Winter 2029", "CHEM 11101", "A", 100, 100, false],
      ["Winter 2029", "ENGL 10200", "P", 100, 100, false],
      ["Spring 2029", "BIOS 20187", null, 100, null, true],
      ["Spring 2029", "LING 20101", null, 100, null, true],
    ])
    expect(r.courses[0].title).toBe("Fundamentals of Cell and Molecular Biology")
  })

  it("joins a title that wraps onto a second line", () => {
    expect(r.courses.find((c) => c.code === "CHEM 11101")?.title).toBe(
      "Comprehensive General Chemistry I: Structure and Bonding in Molecules",
    )
  })

  it("reads test credit lines and checks them against the printed total", () => {
    expect(r.transferCredit).toEqual([
      { description: "AP Calculus BC", units: 200 },
      { description: "AP Chemistry", units: 100 },
    ])
  })

  it("has no unexpected warnings and never echoes the header block", () => {
    expect(r.warnings).toEqual([
      'Could not tell whether "Interdisciplinary Thing" is a major, minor or something else; marked as "other".',
    ])
    expect(JSON.stringify(r)).not.toMatch(/Jordan|00000000|Bachelor's Degree/)
  })
})

describe("parseTranscriptLines edge cases", () => {
  const header = "Course          Description                                           Attempted  Earned  Grade"

  it("warns when only a credit total is printed", () => {
    const r = parseTranscriptLines(
      linesFromText(["Test Credits", "Test Credits Applied Toward Bachelor's Degree", "  Earned", "Totals:   700"].join("\n")),
    )
    expect(r.transferCredit).toEqual([{ description: "Test Credits Applied Toward Bachelor's Degree", units: 700 }])
    expect(r.warnings[0]).toMatch(/only a total of 700 units/)
  })

  it("warns when printed career totals do not match the listed courses", () => {
    const text = [
      "Autumn 2028",
      header,
      "MATH  15100     Calculus I                                                  100     100  A",
      "Undergraduate Career Totals",
      "Cumulative GPA:  4.000      Cumulative Totals    500     100",
    ].join("\n")
    const r = parseTranscriptLines(linesFromText(text))
    expect(r.cumulativeGpa).toBe(4)
    expect(r.warnings.some((w) => /attempted units \(500\) differ/.test(w))).toBe(true)
    expect(r.warnings).toContain("Per-term GPAs are not printed on this transcript.")
  })

  it("flags out-of-range GPAs and unreadable record lines instead of guessing", () => {
    const text = [
      "Autumn 2028",
      header,
      "MATH  15100     Calculus I                                                  100     100  A",
      "  ??? smudged row 12 ???                                                     x",
      "Undergraduate Career Totals",
      "Cumulative GPA:  7.200",
    ].join("\n")
    const r = parseTranscriptLines(linesFromText(text))
    expect(r.cumulativeGpa).toBeNull()
    expect(r.warnings.some((w) => /not a GPA between 0 and 4/.test(w))).toBe(true)
    expect(r.warnings.some((w) => /Could not read a line in Autumn 2028/.test(w))).toBe(true)
  })

  it("reports courses with no term heading", () => {
    const r = parseTranscriptLines(
      linesFromText([header, "MATH  15100     Calculus I                                                  100     100  A"].join("\n")),
    )
    expect(r.courses[0]).toMatchObject({ code: "MATH 15100", term: "" })
    expect(r.warnings.some((w) => /before any term heading/.test(w))).toBe(true)
  })
})

describe("linesFromPages (synthetic positioned items)", () => {
  // Landscape page with two columns, a rotated watermark and a name/ID header row,
  // laid out like the real export (PDF points, y grows upwards).
  const t = (x: number, y: number, text: string, w = text.length * 3, rotated = false): TextItem => ({ x, y, w, text, rotated })
  const headerRow = (x0: number, y: number) => [
    t(x0, y, "Course"), t(x0 + 58, y, "Description"), t(x0 + 245, y, "Attempted", 32), t(x0 + 286, y, "Earned", 22), t(x0 + 318, y, "Grade", 19),
  ]
  const page: PageItems = {
    width: 792,
    height: 612,
    items: [
      t(193, 83, "UNOFFICIAL TRANSCRIPT", 600, true),
      t(395, 555, "Name:"), t(419, 555, " ", 24), t(444, 555, "Jordan Q. Example"),
      t(395, 545, "Student ID:"), t(444, 545, "00000000"),
      t(22, 51, "Date Issued: 01/15/2030"), t(718, 51, "Page 1 of 1"),
      t(151, 245, "Winter 2029"),
      ...headerRow(22, 237),
      t(22, 228, "CMSC"), t(43, 228, " ", 10), t(53, 228, "15200"), t(80, 228, "Honors Introduction to"), t(146, 228, " ", 1.8), t(148, 228, "Computer Science II"),
      t(288, 228, "100", 11.7), t(319, 228, "100", 11.7), t(344, 228, "A-", 7),
      t(22, 220, "HUMA"), t(53, 220, "19100"), t(80, 220, "Humanities Writing Seminars"), t(295.5, 220, "0", 3.9), t(327, 220, "0", 3.9), t(344, 220, "P", 4.7),
      t(553, 506, "Spring 2029"),
      ...headerRow(421.6, 498),
      t(421.6, 488.5, "HIST"), t(452.7, 488.5, "17600"), t(479.7, 488.5, "A Long Title That Keeps Going Across:", 172), t(687.3, 488.5, "100", 11.7), t(718.8, 488.5, "100", 11.7), t(743.4, 488.5, "B", 4.7),
      t(479.7, 480.4, "The Second Line"),
      t(421.6, 472.3, "STAT"), t(452.7, 472.3, "23400"), t(479.7, 472.3, "Statistical Models and Methods"), t(687.3, 472.3, "100", 11.7),
      t(421.2, 420, "Undergraduate Career Totals"),
      t(421.3, 412, "Cumulative GPA:"), t(497.6, 412, "3.850", 17.5),
    ],
  }
  const lines = linesFromPages([page])
  const r = parseTranscriptLines(lines)

  it("drops the watermark and the name/ID/date/page rows", () => {
    expect(JSON.stringify(lines)).not.toMatch(/Jordan|00000000|UNOFFICIAL|Date Issued|Page 1/)
  })

  it("reads the left column before the right and rebuilds rows", () => {
    expect(r.courses.map((c) => [c.term, c.code, c.title, c.grade, c.unitsAttempted, c.unitsEarned, c.inProgress])).toEqual([
      ["Winter 2029", "CMSC 15200", "Honors Introduction to Computer Science II", "A-", 100, 100, false],
      ["Winter 2029", "HUMA 19100", "Humanities Writing Seminars", "P", 0, 0, false],
      ["Spring 2029", "HIST 17600", "A Long Title That Keeps Going Across: The Second Line", "B", 100, 100, false],
      ["Spring 2029", "STAT 23400", "Statistical Models and Methods", null, 100, null, true],
    ])
    expect(r.cumulativeGpa).toBe(3.85)
  })
})

// Optional: run against a real transcript PDF. Never commit the PDF or its output.
const realPdf = process.env.TRANSCRIPT_PDF
describe.skipIf(!realPdf)("parseTranscript on TRANSCRIPT_PDF", () => {
  it("produces a sane result", async () => {
    const r = await parseTranscript(new Uint8Array(readFileSync(realPdf!)))
    expect(r.courses.length).toBeGreaterThan(0)
    expect(r.cumulativeGpa).not.toBeNull()
    expect(r.cumulativeGpa!).toBeGreaterThanOrEqual(0)
    expect(r.cumulativeGpa!).toBeLessThanOrEqual(4)
    for (const c of r.courses) {
      expect(c.term).toMatch(/^(Autumn|Winter|Spring|Summer) \d{4}$/)
      expect(c.code).toMatch(/^[A-Z]{2,5} \d{3,5}[A-Z]?$/)
      expect(c.title.length).toBeGreaterThan(0)
    }
    for (const t of r.terms) {
      for (const g of [t.termGpa, t.cumulativeGpa]) if (g !== null) expect(g >= 0 && g <= 4).toBe(true)
    }
  })
})
