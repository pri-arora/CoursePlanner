// Pure: OCR text of a bar chart → counts, and the hours-per-week statistics.
//
// OCR output of one chart (after the bars are whited out) looks like:
//   <5 hours (4)                    36.36%
//   5-10 hours (5)                  45.45%
//   …
//   [ Total (11) ]
//   0            50%          100%
//
// The counts in parentheses are the source of truth: OCR sometimes drops a decimal
// point from a percentage ("2273%"), so percentages are recomputed from counts and
// the printed ones are only used as a cross-check.

import type { ChoiceOption, ChoiceQuestion, HoursBin, HoursStats } from "./types"

const OPTION_RE = /^(.*?\S)\s*\((\d+)\)\s*[|\[\]I!l1©+=—_-]*\s*(?:.*?(\d{1,4}(?:[.,]\d{1,2})?)\s*%)?\s*$/
const TOTAL_RE = /\[?\s*(Total|Respondent\(s\))\s*\((\d+)\)\s*\]?/i

export function parseChartText(question: string, ocrText: string): { chart: ChoiceQuestion | null; warnings: string[] } {
  const warnings: string[] = []
  const lines = ocrText
    .split("\n")
    .map((l) => l.replace(/\s+/g, " ").trim())
    .filter(Boolean)

  let total: number | null = null
  let totalKind: ChoiceQuestion["totalKind"] = "total"
  const options: (ChoiceOption & { printedPercent: number | null })[] = []

  for (const l of lines) {
    const t = TOTAL_RE.exec(l)
    if (t) {
      total = Number(t[2])
      totalKind = /respondent/i.test(t[1]) ? "respondents" : "total"
      continue
    }
    if (/^0\b.*50\s*%.*100\s*%/.test(l)) continue // axis
    const m = OPTION_RE.exec(l)
    if (!m) {
      warnings.push(`Unreadable chart line in "${question.slice(0, 50)}": ${JSON.stringify(l.slice(0, 60))}`)
      continue
    }
    const label = m[1].replace(/[|\[\]]+$/, "").trim()
    const printed = m[3] ? Number(m[3].replace(",", ".")) : null
    options.push({ label, count: Number(m[2]), percent: 0, printedPercent: printed })
  }

  if (total === null || options.length === 0) {
    warnings.push(`Could not read chart "${question.slice(0, 50)}"`)
    return { chart: null, warnings }
  }

  const sum = options.reduce((s, o) => s + o.count, 0)
  if (totalKind === "total" && sum !== total) {
    warnings.push(`Chart "${question.slice(0, 50)}": option counts add up to ${sum}, but the chart says ${total}`)
  }
  // Single-choice: percent of the total. Select-all: the form divides by the number of
  // selections, not respondents, so report both.
  const base = totalKind === "respondents" ? sum : total
  for (const o of options) {
    o.percent = base ? round2((o.count / base) * 100) : 0
    if (totalKind === "respondents") o.percentOfRespondents = total ? round2((o.count / total) * 100) : 0
    // "2273%" → 22.73% when the decimal point was lost
    const p = o.printedPercent !== null && o.printedPercent > 100 ? o.printedPercent / 100 : o.printedPercent
    if (p !== null && Math.abs(p - o.percent) > 0.6) {
      warnings.push(`Chart "${question.slice(0, 50)}", "${o.label}": printed ${p}% but ${o.count}/${base} is ${o.percent}%`)
    }
  }

  return {
    chart: { question, totalKind, total, options: options.map(({ printedPercent: _p, ...o }) => o) },
    warnings,
  }
}

/** "<5 hours" → [0,5], "5-10 hours" → [5,10], ">30 hours" → [30,null] */
export function parseHoursLabel(label: string): { min: number; max: number | null } | null {
  const l = label.replace(/[–—]/g, "-").replace(/\s+/g, "")
  let m: RegExpExecArray | null
  if ((m = /^<(\d+)/.exec(l))) return { min: 0, max: Number(m[1]) }
  if ((m = /^>(\d+)/.exec(l))) return { min: Number(m[1]), max: null }
  if ((m = /^(\d+)-(\d+)/.exec(l))) return { min: Number(m[1]), max: Number(m[2]) }
  return null
}

/** Width assumed for the open-ended top bin (">30 hours") when estimating. */
const OPEN_BIN_WIDTH = 10

export function hoursStats(chart: ChoiceQuestion): HoursStats | null {
  const bins: HoursBin[] = []
  for (const o of chart.options) {
    const r = parseHoursLabel(o.label)
    if (!r) return null
    bins.push({ label: o.label, ...r, count: o.count })
  }
  bins.sort((a, b) => a.min - b.min)
  const n = bins.reduce((s, b) => s + b.count, 0)
  if (n === 0) return null

  const upper = (b: HoursBin) => b.max ?? b.min + OPEN_BIN_WIDTH
  // Grouped-data quantile with linear interpolation inside the bin.
  const quantile = (q: number) => {
    const target = q * n
    let cum = 0
    for (const b of bins) {
      if (b.count > 0 && cum + b.count >= target) return round1(b.min + ((target - cum) / b.count) * (upper(b) - b.min))
      cum += b.count
    }
    return round1(upper(bins.at(-1)!))
  }
  let cum = 0
  const medianBin = bins.find((b) => (cum += b.count) >= n / 2)!.label

  return {
    scope: "outside_required_sessions",
    respondents: n,
    bins,
    medianBin,
    median: quantile(0.5),
    p25: quantile(0.25),
    p75: quantile(0.75),
    mean: round1(bins.reduce((s, b) => s + b.count * ((b.min + upper(b)) / 2), 0) / n),
  }
}

export const isHoursQuestion = (q: string) => /how many hours per week/i.test(q)

const round1 = (x: number) => Math.round(x * 10) / 10
const round2 = (x: number) => Math.round(x * 100) / 100
