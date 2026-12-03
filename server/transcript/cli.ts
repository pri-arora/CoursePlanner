// Usage: npx tsx server/transcript/cli.ts <path.pdf>
// Prints the ParsedTranscript JSON for a transcript PDF. Output contains personal data; don't commit it.
import { readFile } from "node:fs/promises"
import { parseTranscript } from "./parse"

const path = process.argv[2]
if (!path) {
  console.error("Usage: npx tsx server/transcript/cli.ts <path.pdf>")
  process.exit(2)
}
const result = await parseTranscript(new Uint8Array(await readFile(path)))
console.log(JSON.stringify(result, null, 2))
