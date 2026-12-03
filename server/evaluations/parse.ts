// PDF → ParsedEvaluation for UChicago College Course Feedback reports
// (the "blue" export: page 1 header, then comment tables, agreement tables and bar charts).

import { createHash } from "node:crypto"
import { getDocumentProxy } from "unpdf"
import { hoursStats, isHoursQuestion, parseChartText } from "./charts"
import { verifyAndReadHeader } from "./header"
import { extractChartImagesForOcr } from "./images"
import { tagComments } from "./keyterms"
import { sectionsOf, type Item, type Section } from "./layout"
import { tesseractOcr, type Ocr } from "./ocr"
import type { ChoiceQuestion, EvaluationHeader, LikertItem, ParsedEvaluation, Verification } from "./types"

export class NotAnEvaluationError extends Error {
  constructor(public verification: Verification) {
    super("This PDF doesn't look like a UChicago College course feedback report.")
  }
}

export type ParseOptions = { ocr?: Ocr; /** skip OCR of charts (faster; no hours or choice data) */ skipCharts?: boolean }

export async function parseEvaluation(pdf: Uint8Array, opts: ParseOptions = {}): Promise<ParsedEvaluation> {
  const doc = await getDocumentProxy(new Uint8Array(pdf))
  try {
    const items: Item[] = []
    const pages = []
    for (let p = 1; p <= doc.numPages; p++) {
      const page = await doc.getPage(p)
      pages.push(page)
      const content = await page.getTextContent()
      for (const it of content.items) {
        if (!("str" in it) || !it.str.trim()) continue
        const [, , , d, e, f] = it.transform as number[]
        items.push({ page: p, x: e, y: f, w: it.width, h: Math.abs(d), text: it.str })
      }
    }
    const meta = (await doc.getMetadata().catch(() => null))?.info as { Title?: string; Producer?: string } | undefined

    // 1. Is this a course feedback report? (header on page 1)
    const page1Lines = linesOf(items.filter((i) => i.page === 1))
    const { verification, header } = verifyAndReadHeader({ lines: page1Lines, meta })
    if (!verification.valid || !header) throw new NotAnEvaluationError(verification)

    // 2. Sections; 3. charts via OCR
    const { sections, warnings } = sectionsOf(items)
    const charts: ChoiceQuestion[] = []
    if (!opts.skipCharts) {
      const ocr = opts.ocr ?? tesseractOcr
      const chartSections = sections.filter((s): s is Extract<Section, { kind: "chart" }> => s.kind === "chart")
      const byPage = new Map<number, typeof chartSections>()
      chartSections.forEach((s) => byPage.set(s.page, [...(byPage.get(s.page) ?? []), s]))
      for (const [p, secs] of byPage) {
        const images = await extractChartImagesForOcr(pages[p - 1] as never)
        for (const s of secs) {
          // the chart image is the one whose top lies between this heading and the next
          const img = images.find((im) => im.y + im.height <= s.top && im.y + im.height > s.bottom)
          if (!img) {
            warnings.push(`No chart image found for "${s.question.slice(0, 60)}"`)
            continue
          }
          const { chart, warnings: w } = parseChartText(s.question, await ocr(img.png))
          warnings.push(...w)
          if (chart) charts.push(chart)
        }
      }
    }

    return assemble(header, verification, sections, charts, warnings)
  } finally {
    await doc.cleanup?.()
  }
}

/** Pure: everything after PDF reading. Exported for tests. */
export function assemble(
  header: EvaluationHeader,
  verification: Verification,
  sections: Section[],
  charts: ChoiceQuestion[],
  warnings: string[],
): ParsedEvaluation {
  const likert: LikertItem[] = []
  for (const s of sections) {
    if (s.kind !== "agreement") continue
    const section = /^The Instructor/i.test(s.question) ? "instructor" : "course"
    for (const r of s.rows) {
      const v = r.values
      const distribution = {
        stronglyDisagree: v["Strongly Disagree"] ?? 0,
        disagree: v["Disagree"] ?? 0,
        neutral: v["Neutral"] ?? 0,
        agree: v["Agree"] ?? 0,
        stronglyAgree: v["Strongly Agree"] ?? 0,
        ...(s.hasNA ? { notApplicable: v["N/A"] ?? 0 } : {}),
      }
      const item: LikertItem = {
        section,
        statement: r.statement,
        mean: v["Mean"],
        median: v["Median"],
        distribution,
      }
      const check = meanFromDistribution(distribution)
      if (check !== null && Math.abs(check - item.mean) > 0.02) {
        warnings.push(`"${r.statement.slice(0, 50)}": printed mean ${item.mean} doesn't match its distribution (${check.toFixed(2)})`)
      }
      if (!r.statement) warnings.push(`An agreement row in "${s.question.slice(0, 40)}" has no statement text`)
      likert.push(item)
    }
  }

  const recommendTo = sections.flatMap((s) =>
    s.kind === "yesno" ? s.rows.map((r) => ({ audience: r.label, yesPercent: r.yes, noPercent: r.no })) : [],
  )

  const commentSections = sections.filter((s): s is Extract<Section, { kind: "comments" }> => s.kind === "comments")
  const allComments = commentSections.flatMap((s) => s.comments)

  const hoursChart = charts.find((c) => isHoursQuestion(c.question))
  const hours = hoursChart ? hoursStats(hoursChart) : null
  if (!hoursChart) warnings.push("No hours-per-week chart found")
  for (const c of charts) {
    if (c.totalKind === "total" && c.total > header.responses) {
      warnings.push(`Chart "${c.question.slice(0, 40)}" has ${c.total} answers but the report has ${header.responses} responses`)
    }
  }

  const fingerprint = createHash("sha256")
    .update(
      JSON.stringify([
        header.courseCodes,
        header.section,
        header.term.label,
        header.instructors,
        header.enrolled,
        header.responses,
        likert.map((l) => [l.mean, l.median]),
      ]),
    )
    .digest("hex")

  return {
    verification,
    header,
    likert,
    recommendTo,
    choices: charts,
    hours,
    commentCounts: commentSections.map((s) => ({ question: s.question, count: s.comments.length })),
    keyTerms: tagComments(allComments),
    fingerprint,
    warnings,
  }
}

/** Comment text, for local debugging (CLI --evidence). Never store or return this from the API. */
export async function extractCommentsForDebug(pdf: Uint8Array): Promise<string[]> {
  const doc = await getDocumentProxy(new Uint8Array(pdf))
  const items: Item[] = []
  for (let p = 1; p <= doc.numPages; p++) {
    const content = await (await doc.getPage(p)).getTextContent()
    for (const it of content.items) {
      if (!("str" in it) || !it.str.trim()) continue
      const [, , , d, e, f] = it.transform as number[]
      items.push({ page: p, x: e, y: f, w: it.width, h: Math.abs(d), text: it.str })
    }
  }
  return sectionsOf(items).sections.flatMap((s) => (s.kind === "comments" ? s.comments : []))
}

function linesOf(items: Item[]): string[] {
  const sorted = [...items].sort((a, b) => b.y - a.y || a.x - b.x)
  const lines: { y: number; parts: string[] }[] = []
  for (const it of sorted) {
    const last = lines.at(-1)
    if (last && Math.abs(last.y - it.y) <= 2) last.parts.push(it.text)
    else lines.push({ y: it.y, parts: [it.text] })
  }
  return lines.map((l) => l.parts.join(" "))
}

/** 1–5 mean from percentages, ignoring N/A. */
export function meanFromDistribution(d: LikertItem["distribution"]): number | null {
  const w = [d.stronglyDisagree, d.disagree, d.neutral, d.agree, d.stronglyAgree]
  const total = w.reduce((a, b) => a + b, 0)
  return total > 0 ? w.reduce((s, p, i) => s + p * (i + 1), 0) / total : null
}

