// npx tsx server/evaluations/cli.ts <report.pdf> [--evidence] [--no-charts]
// Prints the ParsedEvaluation JSON. --evidence also prints every key-term match with
// a snippet of the comment (local debugging only: snippets are comment text).

import { readFileSync } from "node:fs"
import { tagCommentsVerbose } from "./keyterms"
import { shutdownOcr } from "./ocr"
import { extractCommentsForDebug, NotAnEvaluationError, parseEvaluation } from "./parse"

const [file, ...flags] = process.argv.slice(2)
if (!file) {
  console.error("usage: tsx server/evaluations/cli.ts <report.pdf> [--evidence] [--no-charts]")
  process.exit(2)
}
const pdf = new Uint8Array(readFileSync(file))
try {
  const result = await parseEvaluation(pdf, { skipCharts: flags.includes("--no-charts") })
  console.log(JSON.stringify(result, null, 2))
  if (flags.includes("--evidence")) {
    console.log("\n--- key-term matches ---")
    for (const m of tagCommentsVerbose(await extractCommentsForDebug(pdf))) {
      console.log(`[${m.term}] #${m.comment}: …${m.snippet.replace(/\s+/g, " ")}…`)
    }
  }
} catch (e) {
  if (e instanceof NotAnEvaluationError) {
    console.error(e.message)
    console.error(JSON.stringify(e.verification, null, 2))
    process.exitCode = 1
  } else throw e
} finally {
  await shutdownOcr()
}
