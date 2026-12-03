// Pulls raster images (the bar charts) out of a PDF page with their position,
// and encodes them as PNG for OCR. The UChicago "blue" feedback reports draw
// every multiple-choice chart as an embedded bitmap, so its labels and counts
// are not in the text layer.

import { deflateSync } from "node:zlib"

type PdfPage = {
  getOperatorList(): Promise<{ fnArray: number[]; argsArray: unknown[][] }>
  objs: { get(id: string, cb: (img: PdfImage) => void): void }
  commonObjs: { get(id: string, cb: (img: PdfImage) => void): void; has(id: string): boolean }
}
type PdfImage = { width: number; height: number; data: Uint8Array | Uint8ClampedArray; kind: number }

export type PageImage = { y: number; x: number; width: number; height: number; png: Buffer }

// pdfjs OPS codes (stable across pdfjs 2–5)
const OPS = { save: 10, restore: 11, transform: 12, paintImageXObject: 85 }

type M = [number, number, number, number, number, number]
const mul = (m: M, n: M): M => [
  m[0] * n[0] + m[2] * n[1],
  m[1] * n[0] + m[3] * n[1],
  m[0] * n[2] + m[2] * n[3],
  m[1] * n[2] + m[3] * n[3],
  m[0] * n[4] + m[2] * n[5] + m[4],
  m[1] * n[4] + m[3] * n[5] + m[5],
]

export async function extractPageImages(page: PdfPage, minWidthPx = 400): Promise<PageImage[]> {
  return extractPageImagesWith(page, minWidthPx, (img) => toPng(img))
}

/** Same, but prepared for OCR: bars whited out, grayscale, upscaled 2x. */
export async function extractChartImagesForOcr(page: PdfPage, minWidthPx = 400): Promise<PageImage[]> {
  return extractPageImagesWith(page, minWidthPx, (img) => toPng(prepareForOcr(img)))
}

async function extractPageImagesWith(page: PdfPage, minWidthPx: number, encode: (img: PdfImage) => Buffer): Promise<PageImage[]> {
  const ops = await page.getOperatorList()
  const stack: M[] = []
  let ctm: M = [1, 0, 0, 1, 0, 0]
  const found: { id: string; m: M }[] = []
  ops.fnArray.forEach((fn, i) => {
    if (fn === OPS.save) stack.push(ctm)
    else if (fn === OPS.restore) ctm = stack.pop() ?? [1, 0, 0, 1, 0, 0]
    else if (fn === OPS.transform) ctm = mul(ctm, ops.argsArray[i] as M)
    else if (fn === OPS.paintImageXObject) found.push({ id: ops.argsArray[i][0] as string, m: ctm })
  })

  const out: PageImage[] = []
  for (const { id, m } of found) {
    const img = await getObj(page, id)
    if (!img || img.width < minWidthPx) continue
    // Unit square → page: bottom-left at (m[4], m[5]), size (m[0], m[3]).
    out.push({ x: m[4], y: m[5], width: m[0], height: m[3], png: encode(img) })
  }
  // top of page first
  return out.sort((a, b) => b.y + b.height - (a.y + a.height))
}

/**
 * The bars are saturated dark red and sit right next to (or under) the labels,
 * which makes Tesseract drop whole rows. Turn strongly red pixels white, convert
 * the rest to grayscale and upscale 2x (nearest neighbour).
 */
function prepareForOcr(img: PdfImage): PdfImage {
  const { width: w, height: h, data, kind } = img
  if (kind === 1) return img
  const ch = kind === 3 ? 4 : 3
  const S = 2
  const out = new Uint8Array(w * S * h * S * 3)
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * ch
      const [r, g, b] = [data[i], data[i + 1], data[i + 2]]
      const red = r > 70 && r - g > 50 && r - b > 50
      const v = red ? 255 : Math.round(0.299 * r + 0.587 * g + 0.114 * b)
      for (let dy = 0; dy < S; dy++)
        for (let dx = 0; dx < S; dx++) {
          const o = ((y * S + dy) * w * S + (x * S + dx)) * 3
          out[o] = out[o + 1] = out[o + 2] = v
        }
    }
  return { width: w * S, height: h * S, data: out, kind: 2 }
}

function getObj(page: PdfPage, id: string): Promise<PdfImage | null> {
  return new Promise((resolve) => {
    const store = id.startsWith("g_") && page.commonObjs.has(id) ? page.commonObjs : page.objs
    const t = setTimeout(() => resolve(null), 5000)
    store.get(id, (img) => {
      clearTimeout(t)
      resolve(img ?? null)
    })
  })
}

/** pdfjs image kinds: 1 = 1bpp grayscale, 2 = RGB 24bpp, 3 = RGBA 32bpp */
function toPng(img: PdfImage): Buffer {
  const { width: w, height: h, data, kind } = img
  const channels = kind === 3 ? 4 : 3
  const raw = Buffer.alloc((w * channels + 1) * h)
  for (let y = 0; y < h; y++) {
    raw[y * (w * channels + 1)] = 0 // filter: none
    if (kind === 1) {
      const rowBytes = (w + 7) >> 3
      for (let x = 0; x < w; x++) {
        const bit = (data[y * rowBytes + (x >> 3)] >> (7 - (x & 7))) & 1
        const v = bit ? 255 : 0
        raw.fill(v, y * (w * 3 + 1) + 1 + x * 3, y * (w * 3 + 1) + 4 + x * 3)
      }
    } else {
      raw.set(data.subarray(y * w * channels, (y + 1) * w * channels), y * (w * channels + 1) + 1)
    }
  }
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(w, 0)
  ihdr.writeUInt32BE(h, 4)
  ihdr[8] = 8
  ihdr[9] = channels === 4 ? 6 : 2
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw)),
    chunk("IEND", Buffer.alloc(0)),
  ])
}

const CRC = new Int32Array(256).map((_, n) => {
  let c = n
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
  return c
})
function crc32(buf: Buffer) {
  let c = -1
  for (const b of buf) c = CRC[(c ^ b) & 0xff] ^ (c >>> 8)
  return (c ^ -1) >>> 0
}
function chunk(type: string, data: Buffer) {
  const len = Buffer.alloc(4)
  len.writeUInt32BE(data.length)
  const td = Buffer.concat([Buffer.from(type, "ascii"), data])
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(td))
  return Buffer.concat([len, td, crc])
}
