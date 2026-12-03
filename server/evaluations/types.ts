// What we keep from an official UChicago course evaluation PDF (spec §10.4):
// numbers and key terms only. Raw comment text never leaves the parser.

export type EvaluationFormat = "uchicago-blue-v1"

export type HeaderCheck = { name: string; passed: boolean; required: boolean; detail?: string }

export type Verification = {
  /** True only when every required header check passes. */
  valid: boolean
  format: EvaluationFormat | null
  checks: HeaderCheck[]
}

export type Season = "Autumn" | "Winter" | "Spring" | "Summer"

export type EvaluationHeader = {
  /** Every course code in the header, e.g. ["STAT 25150"]; more than one when cross-listed. */
  courseCodes: string[]
  section: string | null
  title: string
  instructors: string[]
  term: { season: Season; year: number; label: string }
  enrolled: number
  responses: number
  /** "Creation Date" printed on page 1, ISO yyyy-mm-dd */
  createdOn: string | null
}

/** Agreement scale, 1 = Strongly Disagree … 5 = Strongly Agree. Values are percentages of respondents. */
export type LikertDistribution = {
  stronglyDisagree: number
  disagree: number
  neutral: number
  agree: number
  stronglyAgree: number
  /** Only in tables with an N/A column; N/A answers are excluded from mean and median. */
  notApplicable?: number
}

export type LikertItem = {
  section: "course" | "instructor"
  statement: string
  mean: number
  median: number
  distribution: LikertDistribution
}

export type YesNoItem = { audience: string; yesPercent: number; noPercent: number }

export type ChoiceOption = {
  label: string
  count: number
  /** As the form computes it: share of all answers (for select-all questions, share of all selections) */
  percent: number
  /** Select-all questions only: share of respondents who picked this option */
  percentOfRespondents?: number
}

export type ChoiceQuestion = {
  question: string
  /** "Total" for single-choice questions, "Respondent(s)" for select-all-that-apply */
  totalKind: "total" | "respondents"
  total: number
  options: ChoiceOption[]
}

export type HoursBin = { label: string; min: number; max: number | null; count: number }

export type HoursStats = {
  /** The form asks about hours *outside* required sessions. */
  scope: "outside_required_sessions"
  respondents: number
  bins: HoursBin[]
  /** Label of the bin that holds the median response */
  medianBin: string
  /** Grouped-data estimates (linear interpolation within bins). ">30" is treated as 30–40. */
  median: number
  p25: number
  p75: number
  mean: number
}

export type KeyTermCategory = "grading" | "workload" | "difficulty" | "assessment" | "pace" | "logistics"

export type KeyTerm = {
  term: string
  category: KeyTermCategory
  /** Number of comments that mention it (each comment counts once) */
  count: number
}

export type ParsedEvaluation = {
  verification: Verification
  header: EvaluationHeader
  likert: LikertItem[]
  recommendTo: YesNoItem[]
  choices: ChoiceQuestion[]
  hours: HoursStats | null
  /** How many comments each open-ended question received (text itself is not kept) */
  commentCounts: { question: string; count: number }[]
  keyTerms: KeyTerm[]
  /**
   * Stable hash of the evaluation's content (course, section, term, instructors and numbers),
   * so the same report uploaded twice — even re-downloaded — is counted once (spec §10.4).
   */
  fingerprint: string
  warnings: string[]
}
