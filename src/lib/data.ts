// Mock data for the first UI pass. Nothing here comes from the real catalog or real evaluations.

export type QuarterId = string // e.g. "2026-AUT"

export type Quarter = {
  id: QuarterId
  season: "Autumn" | "Winter" | "Spring" | "Summer"
  year: number
  academicYear: string
  estimated: boolean // no published schedule yet (spec §5.2)
}

export type Course = {
  id: string
  title: string
  description: string
  prereqs: string[]
  offered: string // "usually offered" text
  instructors: string[] // listed in no particular order
  feedback: Feedback
}

export type Feedback = {
  evaluations: number
  medianHours?: number
  hoursRange?: [number, number]
  keyTerms?: { term: string; count: number }[]
  comments: { quarter: string; text: string }[] // newest first
}

export type Flag = { kind: "prereq" | "offering" | "load" | "requirement"; text: string }

export type PlannedCourse = {
  courseId: string
  quarter: QuarterId
  fills: string[]
  locked: boolean
  flags: Flag[]
  completed?: boolean
}

export type Requirement = {
  group: "Core" | "Major: Economics" | "Minor: Statistics"
  name: string
  status: "met" | "planned" | "missing"
  by?: string
}

export const quarters: Quarter[] = [
  { id: "2026-AUT", season: "Autumn", year: 2026, academicYear: "2026–27 · Year 2", estimated: false },
  { id: "2027-WIN", season: "Winter", year: 2027, academicYear: "2026–27 · Year 2", estimated: false },
  { id: "2027-SPR", season: "Spring", year: 2027, academicYear: "2026–27 · Year 2", estimated: true },
  { id: "2027-AUT", season: "Autumn", year: 2027, academicYear: "2027–28 · Year 3", estimated: true },
  { id: "2028-WIN", season: "Winter", year: 2028, academicYear: "2027–28 · Year 3", estimated: true },
  { id: "2028-SPR", season: "Spring", year: 2028, academicYear: "2027–28 · Year 3", estimated: true },
]

const few = (n: number, comments: Feedback["comments"] = []): Feedback => ({ evaluations: n, comments })

export const courses: Record<string, Course> = {
  "ECON 20000": {
    id: "ECON 20000",
    title: "The Elements of Economic Analysis I",
    description: "Consumer and producer theory, competitive markets and welfare, built from constrained optimization.",
    prereqs: ["MATH 15300 or MATH 16300"],
    offered: "Autumn, Winter, Spring (every quarter in the last 4 years)",
    instructors: ["Staff A", "Staff B", "Staff C"],
    feedback: {
      evaluations: 11,
      medianHours: 9,
      hoursRange: [5, 14],
      keyTerms: [
        { term: "problem sets", count: 9 },
        { term: "calculus", count: 7 },
        { term: "curved", count: 5 },
        { term: "office hours", count: 4 },
      ],
      comments: [
        { quarter: "Spring 2026", text: "Weekly problem sets were the main work. Going to section helped a lot with the optimization problems." },
        { quarter: "Winter 2026", text: "Exams were close to the practice exams. Make sure your multivariable calculus is solid." },
        { quarter: "Autumn 2025", text: "Steady workload, not many surprises. Lectures follow the notes closely." },
      ],
    },
  },
  "ECON 20100": {
    id: "ECON 20100",
    title: "The Elements of Economic Analysis II",
    description: "General equilibrium, uncertainty, game theory and information.",
    prereqs: ["ECON 20000"],
    offered: "Winter, Spring",
    instructors: ["Staff D", "Staff A"],
    feedback: {
      evaluations: 6,
      medianHours: 11,
      hoursRange: [7, 16],
      keyTerms: [
        { term: "game theory", count: 5 },
        { term: "problem sets", count: 5 },
        { term: "proof-based", count: 3 },
      ],
      comments: [{ quarter: "Spring 2026", text: "More abstract than 200. The game theory unit was the hardest part." }],
    },
  },
  "ECON 20200": {
    id: "ECON 20200",
    title: "The Elements of Economic Analysis III",
    description: "Macroeconomics: growth, business cycles, fiscal and monetary policy.",
    prereqs: ["ECON 20100"],
    offered: "Spring, Autumn",
    instructors: ["Staff E"],
    feedback: few(2),
  },
  "ECON 21020": {
    id: "ECON 21020",
    title: "Econometrics",
    description: "Linear regression, inference, instrumental variables and panel data, with applied work in R or Stata.",
    prereqs: ["ECON 20000", "STAT 23400"],
    offered: "Autumn, Winter, Spring",
    instructors: ["Staff F", "Staff G"],
    feedback: {
      evaluations: 8,
      medianHours: 10,
      hoursRange: [6, 15],
      keyTerms: [
        { term: "coding (R)", count: 6 },
        { term: "projects", count: 4 },
        { term: "regression", count: 4 },
      ],
      comments: [{ quarter: "Winter 2026", text: "The final project was a real data analysis. Start early." }],
    },
  },
  "STAT 23400": {
    id: "STAT 23400",
    title: "Statistical Models and Methods",
    description: "Probability models, estimation, hypothesis testing and regression for applications.",
    prereqs: ["MATH 13200 or MATH 15200"],
    offered: "Autumn, Winter, Spring",
    instructors: ["Staff H", "Staff I"],
    feedback: {
      evaluations: 7,
      medianHours: 8,
      hoursRange: [5, 12],
      keyTerms: [
        { term: "problem sets", count: 6 },
        { term: "coding (R)", count: 4 },
        { term: "light proofs", count: 2 },
      ],
      comments: [{ quarter: "Autumn 2025", text: "Good intro if you haven't done stats. Homework had small R exercises." }],
    },
  },
  "STAT 24400": {
    id: "STAT 24400",
    title: "Statistical Theory and Methods I",
    description: "Probability, random variables, distributions and limit theorems, with a mathematical approach.",
    prereqs: ["MATH 19620 or MATH 20250"],
    offered: "Autumn, Winter",
    instructors: ["Staff J"],
    feedback: {
      evaluations: 4,
      medianHours: 13,
      hoursRange: [9, 18],
      keyTerms: [
        { term: "proof-based", count: 4 },
        { term: "problem sets", count: 4 },
        { term: "linear algebra", count: 3 },
      ],
      comments: [],
    },
  },
  "STAT 24500": {
    id: "STAT 24500",
    title: "Statistical Theory and Methods II",
    description: "Estimation, sufficiency, likelihood and hypothesis testing.",
    prereqs: ["STAT 24400"],
    offered: "Winter, Spring",
    instructors: ["Staff J"],
    feedback: few(1),
  },
  "MATH 19620": {
    id: "MATH 19620",
    title: "Linear Algebra",
    description: "Vector spaces, linear maps, eigenvalues and applications.",
    prereqs: ["MATH 15200"],
    offered: "Autumn, Winter, Spring",
    instructors: ["Staff K", "Staff L"],
    feedback: {
      evaluations: 5,
      medianHours: 7,
      hoursRange: [4, 10],
      keyTerms: [
        { term: "problem sets", count: 5 },
        { term: "computational", count: 3 },
      ],
      comments: [],
    },
  },
  "MATH 15300": {
    id: "MATH 15300",
    title: "Calculus III",
    description: "Integration, series and an introduction to multivariable calculus.",
    prereqs: ["MATH 15200"],
    offered: "Autumn, Winter, Spring",
    instructors: ["Staff M"],
    feedback: few(2),
  },
  "SOSC 11100": {
    id: "SOSC 11100",
    title: "Power, Identity, and Resistance I",
    description: "Core social sciences sequence on modern social theory.",
    prereqs: [],
    offered: "Autumn",
    instructors: ["Staff N", "Staff O"],
    feedback: few(0),
  },
  "HUMA 12000": {
    id: "HUMA 12000",
    title: "Greek Thought and Literature I",
    description: "Core humanities sequence reading Homer, tragedy and Plato.",
    prereqs: [],
    offered: "Autumn",
    instructors: ["Staff P"],
    feedback: {
      evaluations: 3,
      medianHours: 6,
      hoursRange: [4, 9],
      keyTerms: [
        { term: "papers", count: 3 },
        { term: "discussion", count: 3 },
      ],
      comments: [{ quarter: "Autumn 2025", text: "Three short papers. Seminar discussion counts for a lot." }],
    },
  },
  "BIOS 10130": {
    id: "BIOS 10130",
    title: "Core Biology",
    description: "Core biological sciences course on cells, genetics and evolution.",
    prereqs: [],
    offered: "Autumn, Winter, Spring",
    instructors: ["Staff Q"],
    feedback: few(1),
  },
  "ARTV 10100": {
    id: "ARTV 10100",
    title: "Visual Language: On Images",
    description: "Core arts course in studio practice and visual analysis.",
    prereqs: [],
    offered: "Autumn, Winter, Spring",
    instructors: ["Staff R"],
    feedback: few(0),
  },
  "CMSC 14100": {
    id: "CMSC 14100",
    title: "Introduction to Computer Science I",
    description: "Programming in Python, abstraction and problem solving.",
    prereqs: [],
    offered: "Autumn, Winter",
    instructors: ["Staff S", "Staff T"],
    feedback: {
      evaluations: 9,
      medianHours: 12,
      hoursRange: [7, 20],
      keyTerms: [
        { term: "coding (Python)", count: 9 },
        { term: "weekly projects", count: 7 },
        { term: "office hours", count: 5 },
      ],
      comments: [],
    },
  },
  "PHIL 21002": {
    id: "PHIL 21002",
    title: "Philosophy of Economics",
    description: "Rationality, welfare and explanation in economics.",
    prereqs: [],
    offered: "Spring (2 of the last 4 years)",
    instructors: ["Staff U"],
    feedback: few(1),
  },
}

export const initialPlan: PlannedCourse[] = [
  { courseId: "ECON 20000", quarter: "2026-AUT", fills: ["Econ: Price Theory I"], locked: true, flags: [] },
  { courseId: "STAT 23400", quarter: "2026-AUT", fills: ["Stats minor: Intro"], locked: false, flags: [] },
  { courseId: "SOSC 11100", quarter: "2026-AUT", fills: ["Core: Social Sciences"], locked: false, flags: [] },
  { courseId: "HUMA 12000", quarter: "2026-AUT", fills: ["Core: Humanities"], locked: false, flags: [] },

  { courseId: "ECON 20100", quarter: "2027-WIN", fills: ["Econ: Price Theory II"], locked: false, flags: [] },
  { courseId: "MATH 19620", quarter: "2027-WIN", fills: ["Econ: Math", "Stats minor: Linear algebra"], locked: false, flags: [] },
  {
    courseId: "STAT 24400",
    quarter: "2027-WIN",
    fills: ["Stats minor: Theory I"],
    locked: true,
    flags: [{ kind: "prereq", text: "Needs MATH 19620, which is planned the same quarter" }],
  },

  { courseId: "ECON 20200", quarter: "2027-SPR", fills: ["Econ: Macro"], locked: false, flags: [] },
  { courseId: "STAT 24500", quarter: "2027-SPR", fills: ["Stats minor: Theory II"], locked: false, flags: [] },
  { courseId: "BIOS 10130", quarter: "2027-SPR", fills: ["Core: Biological Sciences"], locked: false, flags: [] },

  { courseId: "ECON 21020", quarter: "2027-AUT", fills: ["Econ: Econometrics"], locked: false, flags: [] },
  { courseId: "ARTV 10100", quarter: "2027-AUT", fills: ["Core: Arts"], locked: false, flags: [] },
  { courseId: "CMSC 14100", quarter: "2027-AUT", fills: ["Elective"], locked: false, flags: [] },

  {
    courseId: "PHIL 21002",
    quarter: "2028-WIN",
    fills: ["Econ: Elective"],
    locked: false,
    flags: [{ kind: "offering", text: "Usually Spring only (2 of the last 4 years)" }],
  },
]

export const requirements: Requirement[] = [
  { group: "Core", name: "Mathematical Sciences", status: "met", by: "MATH 15100–15200" },
  { group: "Core", name: "Humanities", status: "planned", by: "HUMA 12000" },
  { group: "Core", name: "Social Sciences", status: "planned", by: "SOSC 11100" },
  { group: "Core", name: "Physical Sciences", status: "met", by: "AP credit" },
  { group: "Core", name: "Biological Sciences", status: "planned", by: "BIOS 10130" },
  { group: "Core", name: "Arts", status: "planned", by: "ARTV 10100" },
  { group: "Core", name: "Civilization Studies", status: "missing" },
  { group: "Major: Economics", name: "Price Theory I–II", status: "planned", by: "ECON 20000, 20100" },
  { group: "Major: Economics", name: "Macroeconomics", status: "planned", by: "ECON 20200" },
  { group: "Major: Economics", name: "Econometrics", status: "planned", by: "ECON 21020" },
  { group: "Major: Economics", name: "Electives (4)", status: "missing", by: "1 of 4 planned" },
  { group: "Minor: Statistics", name: "Intro statistics", status: "planned", by: "STAT 23400" },
  { group: "Minor: Statistics", name: "Theory sequence", status: "planned", by: "STAT 24400–24500" },
]

export type Suggestion = {
  courseId: string
  why: string
  fills: string
  leavesUnfilled?: string
  flags: string[]
}

export function mockSuggestions(_fromCourseId: string): Suggestion[] {
  return [
    {
      courseId: "STAT 23400",
      why: 'Students describe it as "problem sets ×6" with "coding (R) ×4": applied, lighter on proofs.',
      fills: "Stats minor: Intro (already filled, so it would count as an elective)",
      leavesUnfilled: "Stats minor: Theory I",
      flags: [],
    },
    {
      courseId: "MATH 19620",
      why: 'Feedback key terms: "computational ×3". Median 7 hrs/week.',
      fills: "Econ: Math",
      leavesUnfilled: "Stats minor: Theory I",
      flags: ["Already planned in this quarter"],
    },
    {
      courseId: "ECON 21020",
      why: 'Feedback mentions "regression ×4" and "projects ×4", applied rather than proof-based.',
      fills: "Econ: Econometrics (moved earlier)",
      leavesUnfilled: "Stats minor: Theory I",
      flags: ["Prereq STAT 23400 planned only one quarter earlier: OK", "Usually offered every quarter"],
    },
  ]
}

export const savedPlans = [
  { id: "plan-econ-stats", name: "Econ + Stats" },
  { id: "plan-econ-cs", name: "Econ + CS" },
]

export const moderationQueue = [
  {
    id: "ev_1042",
    courseId: "ECON 20100",
    quarter: "Spring 2026",
    reason: "Personal attack (auto-flagged)",
    text: "[Example flagged comment naming an instructor in an insulting way]",
  },
  {
    id: "ev_1047",
    courseId: "CMSC 14100",
    quarter: "Winter 2026",
    reason: "Abusive language (auto-flagged)",
    text: "[Example flagged comment with profanity]",
  },
]
