// Tesseract OCR for chart bitmaps. Runs locally (WASM); the English model ships in
// node_modules (@tesseract.js-data/eng), so nothing is downloaded at runtime.

import { createRequire } from "node:module"
import path from "node:path"
import { createWorker, PSM, type Worker } from "tesseract.js"

export type Ocr = (png: Buffer) => Promise<string>

let worker: Promise<Worker> | null = null

function getWorker() {
  if (!worker) {
    const require = createRequire(import.meta.url)
    const langPath = path.join(path.dirname(require.resolve("@tesseract.js-data/eng/package.json")), "4.0.0_best_int")
    worker = (async () => {
      const w = await createWorker("eng", 1, { langPath, gzip: true, cacheMethod: "none" })
      await w.setParameters({ tessedit_pageseg_mode: PSM.SINGLE_BLOCK, preserve_interword_spaces: "1" })
      return w
    })()
    worker.catch(() => (worker = null))
  }
  return worker
}

export const tesseractOcr: Ocr = async (png) => {
  const w = await getWorker()
  const { data } = await w.recognize(png)
  return data.text
}

export async function shutdownOcr() {
  if (worker) await (await worker).terminate()
  worker = null
}
