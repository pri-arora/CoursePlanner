// Pure: positioned text items → the report's sections.
//
// Body text is ~8.9pt; question headings are bigger (~11.9pt) and bold. After a
// heading comes one of:
//   • a "Comment" table: one row per comment, wrapped lines 11.2pt apart,
//     rows 14.9pt apart, blank line inside a comment = 22.3pt;
//   • an agreement table: "Mean  Median  Strongly Disagree … Strongly Agree [N/A]";
//   • a "No  Yes" table;
//   • a bar chart, drawn as an image (handled by charts.ts).

export type Item = { page: number; x: number; y: number; w: number; h: number; text: string }

export type Section =
  | { kind: "comments"; question: string; comments: string[] }
  | { kind: "agreement"; question: string; rows: AgreementRow[]; hasNA: boolean }
  | { kind: "yesno"; question: string; rows: { label: string; no: number; yes: number }[] }
  | { kind: "chart"; question: string; page: number; top: number; bottom: number }

export type AgreementRow = { statement: string; values: Record<string, number> }

const ROW_TOL = 2

type Row = { page: number; y: number; items: Item[] }

export function rowsOf(items: Item[]): Row[] {
  const sorted = [...items].filter((i) => i.text.trim()).sort((a, b) => a.page - b.page || b.y - a.y || a.x - b.x)
  const rows: Row[] = []
  for (const it of sorted) {
    const last = rows.at(-1)
    if (last && last.page === it.page && Math.abs(last.y - it.y) <= ROW_TOL) last.items.push(it)
    else rows.push({ page: it.page, y: it.y, items: [it] })
  }
  rows.forEach((r) => r.items.sort((a, b) => a.x - b.x))
  return rows
}

const rowText = (r: Row) => r.items.map((i) => i.text).join(" ").replace(/\s+/g, " ").trim()
const NUM = /^-?\d+(\.\d+)?%?$/
const num = (s: string) => Number(s.replace("%", ""))

/** Body font size: the most common item height. */
function bodySize(items: Item[]): number {
  const counts = new Map<number, number>()
  for (const i of items) counts.set(Math.round(i.h * 10) / 10, (counts.get(Math.round(i.h * 10) / 10) ?? 0) + 1)
  return [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 9
}

export function sectionsOf(items: Item[]): { sections: Section[]; warnings: string[] } {
  const body = bodySize(items)
  // Question headings are ~1.34× body size; the grey repeated title above a chart is ~1.17×.
  const isHeading = (r: Row) => r.items.every((i) => i.h > body * 1.25)
  const rows = rowsOf(items.filter((i) => i.page > 1)) // page 1 is the header (header.ts)
  const warnings: string[] = []
  const sections: Section[] = []

  // Group rows into [heading rows][content rows] blocks.
  type Block = { heading: Row[]; content: Row[] }
  const blocks: Block[] = []
  for (const r of rows) {
    const last = blocks.at(-1)
    if (isHeading(r)) {
      if (last && last.content.length === 0 && last.heading.at(-1)!.page === r.page) last.heading.push(r)
      else blocks.push({ heading: [r], content: [] })
    } else if (last) last.content.push(r)
  }

  for (let b = 0; b < blocks.length; b++) {
    const { heading, content } = blocks[b]
    const question = heading.map(rowText).join(" ").replace(/\s+/g, " ").trim()
    const first = content.find((r) => !/^Strongly( Strongly)?$/.test(rowText(r)))
    const firstText = first ? rowText(first) : ""

    if (firstText === "Comment") {
      sections.push({ kind: "comments", question, comments: splitComments(content.slice(content.indexOf(first!) + 1), body) })
    } else if (first && first.items.some((i) => i.text === "Mean")) {
      const t = agreementTable(content, first)
      sections.push({ kind: "agreement", question, ...t })
    } else if (firstText === "No Yes") {
      sections.push({ kind: "yesno", question, rows: yesNoTable(content.slice(content.indexOf(first!) + 1)) })
    } else {
      // Chart: the bitmap sits below the heading (and below its grey repeated-title bar, if any)
      // and above the next heading on the same page.
      const h = heading.at(-1)!
      const next = blocks[b + 1]?.heading[0]
      const bottom = next && next.page === h.page ? next.y : 0
      sections.push({ kind: "chart", question, page: h.page, top: h.y, bottom })
      if (content.some((r) => rowText(r) !== question && !question.startsWith(rowText(r)))) {
        warnings.push(`Unexpected text under "${question.slice(0, 60)}"`)
      }
    }
  }
  return { sections, warnings }
}

/** Rows of a comment table → one string per comment. */
export function splitComments(rows: Row[], body = 8.9): string[] {
  const line = body * 1.26 // ≈11.2pt between wrapped lines
  const comments: string[][] = []
  let prev: Row | null = null
  for (const r of rows) {
    const gap = prev && prev.page === r.page ? prev.y - r.y : Infinity
    // ≈1×line: same comment; ≈2×line: blank line inside the same comment; anything else: next comment.
    const same = Math.abs(gap - line) < line * 0.15 || Math.abs(gap - 2 * line) < line * 0.15
    if (same && comments.length) comments.at(-1)!.push(rowText(r))
    else comments.push([rowText(r)])
    prev = r
  }
  return comments.map((c) => c.join(" ").replace(/\s+/g, " ").trim()).filter(Boolean)
}

const LIKERT_KEYS = ["Mean", "Median", "Strongly Disagree", "Disagree", "Neutral", "Agree", "Strongly Agree", "N/A"]

function agreementTable(content: Row[], header: Row): { rows: AgreementRow[]; hasNA: boolean } {
  // Column names: the header row, with "Strongly" from the row above prefixed where it sits over a cell.
  const above = content[content.indexOf(header) - 1]
  const strongly = above && /^Strongly/.test(rowText(above)) ? above.items : []
  const cols = header.items.map((it) => {
    const s = strongly.find((st) => Math.abs(st.x + st.w / 2 - (it.x + it.w / 2)) < 12)
    return { name: s ? `Strongly ${it.text}` : it.text, right: it.x + it.w, left: it.x }
  })
  const firstNumX = Math.min(...cols.map((c) => c.left)) - 4
  const hasNA = cols.some((c) => c.name === "N/A")
  const unknown = cols.filter((c) => !LIKERT_KEYS.includes(c.name))
  if (unknown.length) throw new Error(`Unrecognized agreement columns: ${unknown.map((c) => c.name).join(", ")}`)

  const bodyRows = content.slice(content.indexOf(header) + 1)
  const textLines = bodyRows.flatMap((r) =>
    r.items.filter((i) => i.x < firstNumX).map((i) => ({ page: r.page, y: r.y, text: i.text })),
  )
  const numberRows = bodyRows.filter((r) => r.items.filter((i) => NUM.test(i.text)).length >= 3)

  const used = new Set<(typeof textLines)[number]>()
  const out: AgreementRow[] = numberRows.map((r) => {
    const values: Record<string, number> = {}
    for (const it of r.items.filter((i) => NUM.test(i.text))) {
      // Numbers are right-aligned under their header.
      const col = cols.reduce((best, c) => (Math.abs(c.right - (it.x + it.w)) < Math.abs(best.right - (it.x + it.w)) ? c : best))
      values[col.name] = num(it.text)
    }
    // Statement lines are vertically centred on the number row.
    const mine = textLines.filter((t) => t.page === r.page && Math.abs(t.y - r.y) <= 8.5 && !used.has(t))
    mine.forEach((t) => used.add(t))
    return { statement: mine.map((t) => t.text).join(" ").replace(/\s+/g, " ").trim(), values }
  })
  return { rows: out, hasNA }
}

function yesNoTable(rows: Row[]): { label: string; no: number; yes: number }[] {
  return rows
    .map((r) => {
      const nums = r.items.filter((i) => NUM.test(i.text))
      const label = r.items
        .filter((i) => !NUM.test(i.text))
        .map((i) => i.text)
        .join(" ")
        .trim()
      return nums.length === 2 ? { label, no: num(nums[0].text), yes: num(nums[1].text) } : null
    })
    .filter((x): x is { label: string; no: number; yes: number } => x !== null)
}
