import { useEffect, useRef, useState } from "react"
import { AlertTriangle, CheckCircle2, Copy, FileUp, Loader2, ShieldCheck, XCircle } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/form"
import { api, ApiError, type UploadResult } from "@/lib/api"
import { track } from "@/lib/analytics"
import { cn } from "@/lib/utils"
import type { KeyTermCategory, ParsedEvaluation } from "../../server/evaluations/types"

/** Official evaluation PDFs (spec §10.4): only numbers and key terms are kept. */
export function EvaluationUploads() {
  const fileRef = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [results, setResults] = useState<UploadResult[]>([])
  const [mine, setMine] = useState<ParsedEvaluation[]>([])

  useEffect(() => {
    api.myEvaluations().then((r) => setMine(r.evaluations), () => {})
  }, [])

  const upload = async (files: File[]) => {
    if (!files.length) return
    setBusy(true)
    setError(null)
    setResults([])
    track.event("evaluation_upload_started", { files: files.length })
    try {
      const { results } = await api.uploadEvaluations(files)
      setResults(results)
      for (const r of results) {
        if (r.ok) {
          track.event("evaluation_parsed", {
            duplicate: r.duplicate,
            likert_items: r.evaluation.likert.length,
            has_hours: r.evaluation.hours !== null,
            key_terms: r.evaluation.keyTerms.length,
            warnings: r.evaluation.warnings.length,
          })
        } else track.event("evaluation_rejected", { reason: r.error })
      }
      setMine((await api.myEvaluations()).evaluations)
    } catch (e) {
      setError((e as ApiError).message || "Upload failed.")
    } finally {
      setBusy(false)
      if (fileRef.current) fileRef.current.value = ""
    }
  }

  const rejected = results.filter((r): r is Extract<UploadResult, { ok: false }> => !r.ok)
  const accepted = results.filter((r): r is Extract<UploadResult, { ok: true }> => r.ok)

  return (
    <section className="mx-auto max-w-5xl space-y-5 px-6 pb-16">
      <div className="rounded-base border-2 border-border bg-violet p-5 shadow-shadow">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="max-w-xl">
            <h2 className="text-2xl font-heading">Upload official evaluations</h2>
            <p className="text-sm">
              Download course feedback reports from the UChicago course feedback site and upload them here. We check that each
              one is a genuine report and keep only the numbers and key terms, never the comments word for word.
            </p>
          </div>
          <input
            ref={fileRef}
            type="file"
            accept="application/pdf"
            multiple
            className="hidden"
            onChange={(e) => upload([...(e.target.files ?? [])])}
          />
          <Button variant="neutral" size="lg" disabled={busy} onClick={() => fileRef.current?.click()}>
            {busy ? <Loader2 className="animate-spin" /> : <FileUp />}
            {busy ? "Reading reports…" : "Choose PDFs"}
          </Button>
        </div>
        {busy && <p className="mt-3 text-sm font-heading">Reading charts can take a few seconds per report.</p>}
        {error && <p className="mt-3 rounded-base border-2 border-border bg-bad/40 px-3 py-2 text-sm font-heading">{error}</p>}
      </div>

      {results.length > 0 && (
        <div className="space-y-2">
          {accepted.map((r) => (
            <ResultLine key={r.file} tone={r.duplicate ? "warn" : "ok"} icon={r.duplicate ? Copy : CheckCircle2}>
              <span className="font-heading">{r.file}</span>:{" "}
              {r.duplicate
                ? r.uploadedBefore
                  ? "you already uploaded this report."
                  : "someone already uploaded this report, so it's only counted once."
                : `added ${r.evaluation.header.courseCodes.join("/")} · ${r.evaluation.header.term.label}.`}
            </ResultLine>
          ))}
          {rejected.map((r) => (
            <ResultLine key={r.file} tone="bad" icon={XCircle}>
              <span className="font-heading">{r.file}</span>: {r.message}
              {r.failedChecks?.length ? <span className="block text-xs">Missing: {r.failedChecks.join(" · ")}</span> : null}
            </ResultLine>
          ))}
        </div>
      )}

      {mine.length > 0 && (
        <div className="space-y-4">
          <h3 className="text-xl font-heading">Reports you've uploaded</h3>
          {mine.map((e) => (
            <EvaluationCard key={e.fingerprint} e={e} />
          ))}
        </div>
      )}
    </section>
  )
}

function ResultLine({ tone, icon: Icon, children }: { tone: "ok" | "warn" | "bad"; icon: typeof CheckCircle2; children: React.ReactNode }) {
  return (
    <div
      className={cn(
        "flex items-start gap-2 rounded-base border-2 border-border px-3 py-2 text-sm",
        tone === "ok" ? "bg-ok" : tone === "warn" ? "bg-warn" : "bg-bad/40",
      )}
    >
      <Icon className="mt-0.5 size-4 shrink-0" />
      <div>{children}</div>
    </div>
  )
}

const CATEGORY_TONE: Record<KeyTermCategory, "main" | "warn" | "ok" | "violet" | "white"> = {
  grading: "warn",
  assessment: "main",
  workload: "ok",
  difficulty: "violet",
  pace: "white",
  logistics: "white",
}

function EvaluationCard({ e }: { e: ParsedEvaluation }) {
  const h = e.header
  const overall = e.likert.find((l) => l.section === "course" && /^Overall/i.test(l.statement))
  const courseItems = e.likert.filter((l) => l.section === "course")
  const maxBin = Math.max(1, ...(e.hours?.bins.map((b) => b.count) ?? [1]))

  return (
    <article className="overflow-hidden rounded-base border-2 border-border bg-secondary-background shadow-shadow">
      <header className="flex flex-wrap items-start justify-between gap-3 border-b-2 border-border bg-main px-5 py-3">
        <div>
          <div className="text-lg font-heading">
            {h.courseCodes.join(" / ")} {h.section && <span className="text-sm">§{h.section}</span>} · {h.title}
          </div>
          <div className="text-sm">
            {h.term.label} · {h.instructors.join(", ")} · {h.responses} of {h.enrolled} students responded
          </div>
        </div>
        <Badge tone="ok" title={e.verification.checks.map((c) => `${c.passed ? "✓" : "✗"} ${c.name}`).join("\n")}>
          <ShieldCheck /> Verified report
        </Badge>
      </header>

      <div className="grid gap-5 p-5 md:grid-cols-[1.1fr_1fr]">
        <div className="space-y-4">
          <div>
            <div className="mb-2 text-sm font-heading">Hours per week outside class</div>
            {e.hours ? (
              <>
                <div className="mb-3 grid grid-cols-3 gap-2">
                  <Stat value={`${e.hours.median}`} label="median (est.)" />
                  <Stat value={`${e.hours.p25}–${e.hours.p75}`} label="middle half" />
                  <Stat value={`${e.hours.respondents}`} label="answers" />
                </div>
                <div className="space-y-1">
                  {e.hours.bins.map((b) => (
                    <div key={b.label} className="grid grid-cols-[88px_1fr_24px] items-center gap-2 text-xs">
                      <span>{b.label}</span>
                      <div className="h-3.5 rounded-sm border-2 border-border bg-background">
                        <div className="h-full bg-main" style={{ width: `${(b.count / maxBin) * 100}%` }} />
                      </div>
                      <span className="text-right font-heading">{b.count}</span>
                    </div>
                  ))}
                </div>
              </>
            ) : (
              <p className="text-sm">Not found in this report.</p>
            )}
          </div>

          <div>
            <div className="mb-2 text-sm font-heading">Key terms from comments</div>
            {e.keyTerms.length ? (
              <div className="flex flex-wrap gap-1.5">
                {e.keyTerms.map((k) => (
                  <Badge key={k.term} tone={CATEGORY_TONE[k.category]} className="text-sm">
                    {k.term} <span className="opacity-60">×{k.count}</span>
                  </Badge>
                ))}
              </div>
            ) : (
              <p className="text-sm">None found.</p>
            )}
            <p className="mt-2 text-xs">
              From {e.commentCounts.reduce((s, c) => s + c.count, 0)} comments. The comments themselves aren't stored.
            </p>
          </div>
        </div>

        <div>
          <div className="mb-2 text-sm font-heading">About the course (1 = strongly disagree, 5 = strongly agree)</div>
          <ul className="space-y-1.5">
            {courseItems.map((l) => (
              <li key={l.statement} className={cn("grid grid-cols-[1fr_auto] items-center gap-3 text-sm", l === overall && "font-heading")}>
                <span className="leading-tight">{l.statement}</span>
                <span className="w-12 rounded-sm border-2 border-border bg-background text-center font-heading">{l.mean.toFixed(2)}</span>
              </li>
            ))}
          </ul>
          {e.recommendTo.length > 0 && (
            <div className="mt-4 space-y-1 text-sm">
              <div className="font-heading">Would recommend to…</div>
              {e.recommendTo.map((r) => (
                <div key={r.audience} className="flex justify-between gap-3">
                  <span>{r.audience}</span>
                  <span className="font-heading">{r.yesPercent}% yes</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {e.warnings.length > 0 && (
        <details className="border-t-2 border-border bg-warn/60 px-5 py-2 text-sm">
          <summary className="flex cursor-pointer items-center gap-2 font-heading">
            <AlertTriangle className="size-4" /> {e.warnings.length} thing{e.warnings.length > 1 ? "s" : ""} we couldn't read cleanly
          </summary>
          <ul className="mt-1 list-inside list-disc text-xs">
            {e.warnings.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
        </details>
      )}
    </article>
  )
}

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <div className="rounded-base border-2 border-border bg-background px-2 py-1.5">
      <div className="text-lg leading-tight font-heading">{value}</div>
      <div className="text-[11px]">{label}</div>
    </div>
  )
}
