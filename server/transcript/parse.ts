// PDF -> ParsedTranscript for UChicago PeopleSoft "UCSR_TSRPT" unofficial transcripts.
//
// Plain text extraction loses the layout (the export is a landscape page with
// two side-by-side columns, and number columns are right-aligned), so we read
// pdfjs text items with their x/y positions, split each page into columns,
// rebuild visual rows, and hand those rows to the pure `parseTranscriptLines`.

import { getDocumentProxy } from "unpdf"
import type { ParsedTranscript } from "./types"
import { parseTranscriptLines, type Cell, type Line } from "./parseLines"

export { parseTranscriptLines, linesFromText, type Cell, type Line } from "./parseLines"

/** A positioned text run from pdfjs (x/y in PDF points, origin bottom-left). */
export type TextItem = { x: number; y: number; w: number; text: string; rotated: boolean }
export type PageItems = { width: number; height: number; items: TextItem[] }

/** Rows closer than this (points) vertically are the same row. */
const ROW_TOLERANCE = 2
/** Horizontal gap (points) below which two runs are one cell (a single space is ~1.8pt). */
const CELL_GAP = 4
/** Labels that mark page header/footer rows. */
const PAGE_CHROME_RE = /^(Name:|Student ID:|Date Issued:|Page \d+ of \d+$)/i

export async function parseTranscript(pdf: Uint8Array): Promise<ParsedTranscript> {
  const pages = await extractPageItems(pdf)
  return parseTranscriptLines(linesFromPages(pages))
}

export async function extractPageItems(pdf: Uint8Array): Promise<PageItems[]> {
  // pdfjs may transfer (detach) the buffer it is given; never hand it the caller's.
  const doc = await getDocumentProxy(new Uint8Array(pdf))
  try {
    const pages: PageItems[] = []
    for (let p = 1; p <= doc.numPages; p++) {
      const page = await doc.getPage(p)
      const { width, height } = page.getViewport({ scale: 1 })
      const content = await page.getTextContent()
      const items: TextItem[] = []
      for (const it of content.items) {
        if (!("str" in it)) continue
        const [a, b, , , e, f] = it.transform as number[]
        items.push({ x: e, y: f, w: it.width, text: it.str, rotated: Math.abs(b) > 1e-3 || a < 0 })
      }
      pages.push({ width, height, items })
    }
    return pages
  } finally {
    await doc.cleanup?.()
  }
}

/** Pure: positioned items of each page -> rows in reading order (page by page, left column then right). */
export function linesFromPages(pages: PageItems[]): Line[] {
  const lines: Line[] = []
  for (const page of pages) {
    let items = page.items.filter(
      (it) =>
        !it.rotated &&
        it.w < page.width * 0.6 && // the diagonal "UNOFFICIAL TRANSCRIPT" watermark
        !/^\s*UNOFFICIAL TRANSCRIPT\s*$/i.test(it.text),
    )
    // Page header/footer rows (student name and ID, issue date, page number) span
    // both columns and carry nothing we extract; drop every item on those rows.
    const chromeYs = items.filter((it) => PAGE_CHROME_RE.test(it.text.trim())).map((it) => it.y)
    items = items.filter((it) => !chromeYs.some((y) => Math.abs(it.y - y) <= ROW_TOLERANCE))
    const split = columnSplit(page.width, items)
    const columns = split === null ? [items] : [items.filter((i) => i.x < split), items.filter((i) => i.x >= split)]
    for (const col of columns) lines.push(...rowsOf(col))
  }
  return lines
}

/**
 * Where the right-hand column starts. The export prints course tables in two
 * columns on a landscape page; the right column's "Course" header gives the
 * exact left edge. Fall back to the middle of a landscape page.
 */
function columnSplit(width: number, items: TextItem[]): number | null {
  const rightHeaders = items.filter((i) => i.text.trim() === "Course" && i.x > width * 0.4)
  if (rightHeaders.length) return Math.min(...rightHeaders.map((i) => i.x)) - 5
  return width > 700 ? width / 2 : null
}

function rowsOf(items: TextItem[]): Line[] {
  const sorted = [...items].sort((a, b) => b.y - a.y || a.x - b.x)
  const rows: TextItem[][] = []
  for (const it of sorted) {
    const row = rows[rows.length - 1]
    if (row && Math.abs(row[0].y - it.y) <= ROW_TOLERANCE) row.push(it)
    else rows.push([it])
  }
  const lines: Line[] = []
  for (const row of rows) {
    row.sort((a, b) => a.x - b.x)
    const cells: Cell[] = []
    let gapFromWhitespace = false
    for (const it of row) {
      const text = it.text.replace(/\s+/g, " ")
      if (!text.trim()) {
        if (it.w >= CELL_GAP) gapFromWhitespace = true
        continue
      }
      const prev = cells[cells.length - 1]
      const gap = prev ? it.x - (prev.x + prev.w) : Infinity
      if (prev && !gapFromWhitespace && gap < CELL_GAP) {
        const sep = gap > 0.5 && !prev.text.endsWith(" ") && !text.startsWith(" ") ? " " : ""
        prev.text += sep + text
        prev.w = it.x + it.w - prev.x
      } else {
        cells.push({ x: it.x, w: it.w, text })
      }
      gapFromWhitespace = false
    }
    for (const c of cells) c.text = c.text.trim()
    const kept = cells.filter((c) => c.text)
    if (kept.length) lines.push({ cells: kept })
  }
  return lines
}
