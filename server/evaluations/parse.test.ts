import { readFileSync } from "node:fs"
import { afterAll, describe, expect, it } from "vitest"
import { hoursStats, parseChartText, parseHoursLabel } from "./charts"
import { splitInstructors, verifyAndReadHeader } from "./header"
import { mergeKeyTerms, tagComments } from "./keyterms"
import { sectionsOf, type Item } from "./layout"
import { shutdownOcr } from "./ocr"
import { assemble, meanFromDistribution, NotAnEvaluationError, parseEvaluation } from "./parse"

// All data below is made up; it mirrors the layout of the real reports.

const page1 = [
  "ECON 19800 2 - Introduction to Made-Up Economics - Part I -",
  "Instructor(s) - Jane Q Example, John Sample",
  "Project Title: College Course Feedback - Winter 2027",
  "Number Enrolled: 40",
  "Number of Responses: 31",
  "Report Comments",
  "Opinions expressed in these evaluations are those of students enrolled in the specific course and do not represent the University.",
  "Creation Date: Tuesday, March 30, 2027",
]

describe("header verification", () => {
  it("accepts a genuine header and reads course, section, title, instructors, term", () => {
    const { verification, header } = verifyAndReadHeader({ lines: page1 })
    expect(verification.valid).toBe(true)
    expect(verification.format).toBe("uchicago-blue-v1")
    expect(header).toEqual({
      courseCodes: ["ECON 19800"],
      section: "2",
      title: "Introduction to Made-Up Economics - Part I",
      instructors: ["Jane Q Example", "John Sample"],
      term: { season: "Winter", year: 2027, label: "Winter 2027" },
      enrolled: 40,
      responses: 31,
      createdOn: "2027-03-30",
    })
  })

  it("reads cross-listed course codes", () => {
    const lines = ["ECON 19800/PBPL 19800 1 - Cross-Listed Thing - Instructor(s) - A Person", ...page1.slice(2)]
    expect(verifyAndReadHeader({ lines }).header?.courseCodes).toEqual(["ECON 19800", "PBPL 19800"])
  })

  it.each([
    ["missing project title", page1.filter((l) => !l.startsWith("Project Title"))],
    ["another kind of survey", page1.map((l) => (l.startsWith("Project Title") ? "Project Title: Graduate Exit Survey - Winter 2027" : l))],
    ["missing disclaimer", page1.filter((l) => !l.startsWith("Opinions"))],
    ["more responses than students", page1.map((l) => (l.startsWith("Number of Responses") ? "Number of Responses: 99" : l))],
    ["a transcript", ["The University of Chicago", "Unofficial Transcript", "Name: Someone", "Beginning of Undergraduate Record"]],
  ])("rejects %s", (_name, lines) => {
    const { verification, header } = verifyAndReadHeader({ lines })
    expect(verification.valid).toBe(false)
    expect(header).toBeNull()
    expect(verification.checks.some((c) => c.required && !c.passed)).toBe(true)
  })

  it("treats PDF metadata as a soft check", () => {
    const { verification } = verifyAndReadHeader({ lines: page1, meta: { Producer: "Microsoft Word", Title: "Something else" } })
    expect(verification.valid).toBe(true)
    expect(verification.checks.filter((c) => !c.passed).every((c) => !c.required)).toBe(true)
  })

  it("splits instructor lists", () => {
    expect(splitInstructors("A B Smith; C Jones and D Lee")).toEqual(["A B Smith", "C Jones", "D Lee"])
  })
})

// ── layout ───────────────────────────────────────────────────────────────────

const B = 8.9 // body size
const H = 11.9 // heading size
let y = 740
const items: Item[] = []
const add = (text: string, x: number, at: number, h = B, w = text.length * 4) => items.push({ page: 2, x, y: at, w, h, text })
const row = (cells: [string, number, number][], at: number) => cells.forEach(([t, x, w]) => add(t, x, at, B, w))

add("Please respond to the following:", 34, y, H)
y -= 20
row([["Strongly", 372, 33], ["Strongly", 540, 33]], y + 11)
row([["Mean", 287, 22], ["Median", 318, 30], ["Disagree", 367, 38], ["Disagree", 414, 38], ["Neutral", 461, 30], ["Agree", 507, 24], ["Agree", 549, 24]], y)
y -= 14
// one-line statement
add("The made-up class was clear.", 39, y)
row([["4.50", 291, 18], ["5.00", 330, 18], ["0.00%", 379, 26], ["0.00%", 426, 26], ["10.00%", 460, 31], ["30.00%", 500, 31], ["60.00%", 541, 31]], y)
y -= 20
// wrapped statement; numbers centred between its two lines
add("I knew what I was expected to", 39, y + 5.6)
add("gain from it.", 39, y - 5.6)
row([["4.00", 291, 18], ["4.00", 330, 18], ["0.00%", 379, 26], ["10.00%", 421, 31], ["10.00%", 460, 31], ["50.00%", 500, 31], ["30.00%", 541, 31]], y)
y -= 30
add("Please comment on the level of difficulty of the class relative to your", 34, y, H)
add("background.", 34, y - 15, H)
y -= 35
add("Comment", 39, y)
y -= 14
add("Honestly a free A if you go to section.", 39, y) // comment 1
y -= 14.9
add("The class is not very difficult, but the psets", 39, y) // comment 2, wraps…
y -= 11.2
add("take a while.", 39, y)
y -= 22.3 // …and has a blank line inside it
add("Grading was lenient.", 39, y)
y -= 14.9
add("Curved at the end.", 39, y) // comment 3
y -= 30
add("I would recommend this class to:", 34, y, H)
y -= 20
row([["No", 478, 12], ["Yes", 558, 15]], y)
y -= 14
row([["Anyone interested in the topic", 39, 120], ["20.00%", 460, 31], ["80.00%", 541, 31]], y)
y -= 30
add("How many hours per week outside of attending required sessions did you spend on this class?", 34, y, H)
add("How many hours per week outside of attending required sessions did you spend on this class?", 37, y - 23, 10.4)

describe("layout", () => {
  const { sections, warnings } = sectionsOf(items)

  it("finds each section in order", () => {
    expect(sections.map((s) => s.kind)).toEqual(["agreement", "comments", "yesno", "chart"])
    expect(warnings).toEqual([])
  })

  it("reads agreement rows, including a wrapped statement", () => {
    const t = sections[0]
    if (t.kind !== "agreement") throw new Error()
    expect(t.hasNA).toBe(false)
    expect(t.rows).toEqual([
      {
        statement: "The made-up class was clear.",
        values: { Mean: 4.5, Median: 5, "Strongly Disagree": 0, Disagree: 0, Neutral: 10, Agree: 30, "Strongly Agree": 60 },
      },
      {
        statement: "I knew what I was expected to gain from it.",
        values: { Mean: 4, Median: 4, "Strongly Disagree": 0, Disagree: 10, Neutral: 10, Agree: 50, "Strongly Agree": 30 },
      },
    ])
  })

  it("splits comment rows by spacing, keeping wrapped lines and blank lines inside one comment", () => {
    const c = sections[1]
    if (c.kind !== "comments") throw new Error()
    expect(c.question).toBe("Please comment on the level of difficulty of the class relative to your background.")
    expect(c.comments).toEqual([
      "Honestly a free A if you go to section.",
      "The class is not very difficult, but the psets take a while. Grading was lenient.",
      "Curved at the end.",
    ])
  })

  it("reads yes/no rows and chart placeholders", () => {
    expect(sections[2]).toEqual({ kind: "yesno", question: "I would recommend this class to:", rows: [{ label: "Anyone interested in the topic", no: 20, yes: 80 }] })
    expect(sections[3]).toMatchObject({ kind: "chart", page: 2 })
  })
})

// ── charts ───────────────────────────────────────────────────────────────────

// Verbatim shape of Tesseract output on these charts, OCR noise included.
const hoursOcr = `<5 hours (4)                                             36.36%
5-10 hours (5)                                                        45.45%
10-15 hours (1)            + 9.09%
15-20 hours (1)            9.09%
20-25 hours (0) | 0.00%
25-30 hours (0) 0.00%
>30 hours (0) | 0.00%
[ Total (11) ]
0                                                       50%                                                    100%`

describe("charts", () => {
  it("reads options and totals from noisy OCR text", () => {
    const { chart, warnings } = parseChartText("How many hours per week outside of attending required sessions did you spend on this class?", hoursOcr)
    expect(warnings).toEqual([])
    expect(chart?.total).toBe(11)
    expect(chart?.options.map((o) => [o.label, o.count])).toEqual([
      ["<5 hours", 4], ["5-10 hours", 5], ["10-15 hours", 1], ["15-20 hours", 1], ["20-25 hours", 0], ["25-30 hours", 0], [">30 hours", 0],
    ])
  })

  it("recovers a percentage whose decimal point OCR dropped, and handles select-all questions", () => {
    const { chart, warnings } = parseChartText(
      "Why did you choose to take this class? (Select all that apply)",
      `It fulfills a requirement. (7)    1 31.82%\nThere were no other choices. (0) | 0.00%\nMeets at a convenient time. (2)   [IIE ©-09%\nThe topic interests me. (5)  | 2273%\nReputation of the faculty member (8) |   36.36%\n[ Respondent(s) (11) ] |\n0  50%  100%`,
    )
    expect(warnings).toEqual([])
    expect(chart?.totalKind).toBe("respondents")
    const topic = chart!.options.find((o) => o.label === "The topic interests me.")!
    expect(topic).toEqual({ label: "The topic interests me.", count: 5, percent: 22.73, percentOfRespondents: 45.45 })
  })

  it("warns when counts don't add up", () => {
    const { warnings } = parseChartText("Q", "No (4) 40.00%\nYes (5) 50.00%\n[ Total (10) ]")
    expect(warnings.join()).toMatch(/add up to 9/)
  })

  it("parses hour bins", () => {
    expect(parseHoursLabel("<5 hours")).toEqual({ min: 0, max: 5 })
    expect(parseHoursLabel("10–15 hours")).toEqual({ min: 10, max: 15 })
    expect(parseHoursLabel(">30 hours")).toEqual({ min: 30, max: null })
  })

  it("computes grouped median, quartiles and mean for hours", () => {
    const { chart } = parseChartText("How many hours per week …", hoursOcr)
    expect(hoursStats(chart!)).toMatchObject({ respondents: 11, medianBin: "5-10 hours", median: 6.5, p25: 3.4, p75: 9.3, mean: 7 })
  })
})

// ── key terms ────────────────────────────────────────────────────────────────

describe("key terms", () => {
  const terms = (...comments: string[]) => Object.fromEntries(tagComments(comments).map((k) => [k.term, k.count]))

  it("tags grading phrases like easy A and free A (case-sensitive A)", () => {
    expect(terms("Honestly an easy A.", "It's a free A if you show up.", "easy-A for sure")).toMatchObject({ "easy A": 2, "free A": 1 })
    expect(terms("it was easy a lot of the time")).not.toHaveProperty("easy A")
  })

  it("handles negation", () => {
    expect(terms("Not an easy A at all.")).not.toHaveProperty("easy A")
    expect(terms("The class is not very difficult.")).toEqual({ manageable: 1 })
    expect(terms("It was not curved.")).toEqual({ "not curved": 1 })
    expect(terms("The class is difficult, but not impossible.")).toEqual({ difficult: 1 })
  })

  it("counts each comment once per term", () => {
    expect(terms("psets psets psets", "one pset")).toMatchObject({ "problem sets": 2 })
  })

  it("tags workload, assessment and logistics phrases", () => {
    expect(terms("The PSETs dont take too long, and the exams draw directly from homework material.")).toMatchObject({
      "light workload": 1,
      "exams mirror psets": 1,
      "problem sets": 1,
      exams: 1,
    })
    expect(terms("Doesn't post lecture notes. Office hours help.")).toMatchObject({ "no posted notes": 1, "office hours": 1 })
    expect(terms("this is a learning curve")).not.toHaveProperty("curved")
  })

  it("does not tag praise or criticism of the instructor", () => {
    expect(tagComments(["Professor X is the best, take him!", "Worst lecturer ever."])).toEqual([])
  })

  it("merges counts across evaluations", () => {
    expect(mergeKeyTerms([[{ term: "free A", category: "grading", count: 1 }], [{ term: "free A", category: "grading", count: 2 }]])).toEqual([
      { term: "free A", category: "grading", count: 3 },
    ])
  })
})

// ── assembly ─────────────────────────────────────────────────────────────────

describe("assemble", () => {
  const { verification, header } = verifyAndReadHeader({ lines: page1 })
  const { sections } = sectionsOf(items)
  const { chart } = parseChartText("How many hours per week outside of attending required sessions did you spend on this class?", hoursOcr)
  const result = assemble(header!, verification, sections, [chart!], [])

  it("keeps numbers and key terms but no comment text", () => {
    expect(result.likert).toHaveLength(2)
    expect(result.hours?.median).toBe(6.5)
    expect(result.commentCounts).toEqual([{ question: expect.stringMatching(/^Please comment/), count: 3 }])
    expect(result.keyTerms.map((k) => k.term)).toEqual(expect.arrayContaining(["free A", "manageable", "lenient grading", "curved", "problem sets"]))
    expect(JSON.stringify(result)).not.toMatch(/go to section|take a while/)
  })

  it("checks printed means against their distributions", () => {
    expect(meanFromDistribution({ stronglyDisagree: 0, disagree: 8.33, neutral: 0, agree: 8.33, stronglyAgree: 83.33 })).toBeCloseTo(4.67, 2)
    const bad = sections.map((s) => (s.kind === "agreement" ? { ...s, rows: [{ ...s.rows[0], values: { ...s.rows[0].values, Mean: 2 } }] } : s))
    const warnings: string[] = []
    assemble(header!, verification, bad, [], warnings)
    expect(warnings.join()).toMatch(/printed mean 2 doesn't match/)
  })

  it("gives the same fingerprint for the same report", () => {
    expect(assemble(header!, verification, sections, [], []).fingerprint).toBe(result.fingerprint)
  })
})

// ── real files (opt-in, never committed) ────────────────────────────────────

const real = process.env.EVALUATION_PDF
describe.skipIf(!real)("real evaluation PDF ($EVALUATION_PDF)", () => {
  afterAll(() => shutdownOcr())
  it("verifies and extracts", { timeout: 60_000 }, async () => {
    const r = await parseEvaluation(new Uint8Array(readFileSync(real!)))
    expect(r.verification.valid).toBe(true)
    expect(r.header.courseCodes[0]).toMatch(/^[A-Z]{3,5} \d{5}$/)
    expect(r.header.instructors.length).toBeGreaterThan(0)
    expect(r.likert.length).toBeGreaterThan(0)
    for (const l of r.likert) expect(l.mean).toBeGreaterThanOrEqual(1)
    expect(r.hours?.respondents).toBeGreaterThan(0)
    expect(r.commentCounts.length).toBeGreaterThan(0)
    expect(r.warnings.filter((w) => !/printed .* but/.test(w))).toEqual([])
  })
})

const transcript = process.env.TRANSCRIPT_PDF
describe.skipIf(!transcript)("a transcript is not an evaluation ($TRANSCRIPT_PDF)", () => {
  it("is rejected at the header check", async () => {
    await expect(parseEvaluation(new Uint8Array(readFileSync(transcript!)), { skipCharts: true })).rejects.toBeInstanceOf(NotAnEvaluationError)
  })
})
