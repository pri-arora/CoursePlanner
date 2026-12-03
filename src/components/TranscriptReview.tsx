import { useMemo, useState } from "react"
import { AlertTriangle, Check, Trash2, Undo2, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Badge, Input } from "@/components/ui/form"
import type { ParsedTranscript, TranscriptCourse } from "../../server/transcript/types"
import { track } from "@/lib/analytics"
import { cn } from "@/lib/utils"

type Row = TranscriptCourse & { removed: boolean; edited: boolean }

/** Spec §6.2: the student reviews and confirms what was extracted before it's saved. */
export function TranscriptReview({
  transcript,
  onCancel,
  onConfirm,
}: {
  transcript: ParsedTranscript
  onCancel: () => void
  onConfirm: (courses: TranscriptCourse[], transcript: ParsedTranscript) => void
}) {
  const [rows, setRows] = useState<Row[]>(() => transcript.courses.map((c) => ({ ...c, removed: false, edited: false })))

  const byTerm = useMemo(() => {
    const m = new Map<string, number[]>()
    rows.forEach((r, i) => m.set(r.term, [...(m.get(r.term) ?? []), i]))
    return [...m.entries()]
  }, [rows])

  const termGpa = new Map(transcript.terms.map((t) => [t.term, t]))
  const update = (i: number, patch: Partial<Row>) => setRows((rs) => rs.map((r, j) => (j === i ? { ...r, ...patch } : r)))
  const kept = rows.filter((r) => !r.removed)

  return (
    <div className="fixed inset-0 z-40 flex items-start justify-center overflow-y-auto bg-overlay/50 p-6" data-private>
      <div className="w-full max-w-4xl rounded-base border-2 border-border bg-background shadow-shadow">
        <div className="flex items-start justify-between gap-4 border-b-2 border-border bg-main px-6 py-4">
          <div>
            <h2 className="text-2xl font-heading">Check what we read from your transcript</h2>
            <p className="text-sm">Fix anything that's wrong, then confirm. Nothing is saved until you do.</p>
          </div>
          <Button variant="neutral" size="icon-sm" onClick={onCancel} aria-label="Cancel">
            <X />
          </Button>
        </div>

        <div className="space-y-5 p-6">
          <div className="grid gap-3 sm:grid-cols-3">
            <Summary label="Program of study">
              {transcript.programs.length ? (
                <div className="flex flex-wrap gap-1">
                  {transcript.programs.map((p) => (
                    <Badge key={p.name} tone={p.kind === "minor" ? "violet" : "main"}>
                      {p.name}
                    </Badge>
                  ))}
                </div>
              ) : (
                "Not found"
              )}
            </Summary>
            <Summary label="Cumulative GPA">
              <span className="text-2xl font-heading">{transcript.cumulativeGpa?.toFixed(3) ?? "—"}</span>
            </Summary>
            <Summary label="Entered">{transcript.entryTerm ?? "Not found"}</Summary>
          </div>

          {transcript.warnings.length > 0 && (
            <div className="space-y-1 rounded-base border-2 border-border bg-warn p-3 text-sm">
              {transcript.warnings.map((w) => (
                <div key={w} className="flex items-start gap-2">
                  <AlertTriangle className="mt-0.5 size-4 shrink-0" /> {w}
                </div>
              ))}
            </div>
          )}

          {byTerm.map(([term, idxs]) => {
            const g = termGpa.get(term)
            return (
              <section key={term} className="overflow-hidden rounded-base border-2 border-border bg-secondary-background">
                <div className="flex items-center justify-between border-b-2 border-border bg-background px-4 py-2">
                  <span className="font-heading">{term}</span>
                  <span className="text-xs font-heading">
                    {g?.termGpa != null && `Term GPA ${g.termGpa.toFixed(3)}`}
                    {g?.cumulativeGpa != null && ` · Cumulative ${g.cumulativeGpa.toFixed(3)}`}
                  </span>
                </div>
                <table className="w-full text-sm">
                  <tbody>
                    {idxs.map((i) => {
                      const r = rows[i]
                      return (
                        <tr key={i} className={cn("border-b-2 border-border last:border-0", r.removed && "opacity-40 line-through")}>
                          <td className="w-32 px-4 py-2 font-heading">{r.code}</td>
                          <td className="px-2 py-2">{r.title}</td>
                          <td className="w-20 px-2 py-1">
                            {r.inProgress ? (
                              <Badge>In progress</Badge>
                            ) : (
                              <Input
                                aria-label={`Grade for ${r.code}`}
                                className="h-8 w-16 px-2 text-center font-heading"
                                value={r.grade ?? ""}
                                disabled={r.removed}
                                onChange={(e) => update(i, { grade: e.target.value.toUpperCase(), edited: true })}
                              />
                            )}
                          </td>
                          <td className="w-16 px-2 py-2 text-xs">{r.unitsEarned ?? r.unitsAttempted ?? ""} u</td>
                          <td className="w-12 px-2 py-1 text-right">
                            <Button
                              variant="ghost"
                              size="icon-sm"
                              aria-label={r.removed ? `Keep ${r.code}` : `Remove ${r.code}`}
                              onClick={() => update(i, { removed: !r.removed })}
                            >
                              {r.removed ? <Undo2 /> : <Trash2 />}
                            </Button>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </section>
            )
          })}

          {transcript.transferCredit.length > 0 && (
            <Summary label="Test and transfer credit">
              <ul className="list-inside list-disc text-sm">
                {transcript.transferCredit.map((t) => (
                  <li key={t.description}>
                    {t.description}
                    {t.units != null && ` (${t.units} units)`}
                  </li>
                ))}
              </ul>
            </Summary>
          )}
        </div>

        <div className="flex items-center justify-between gap-3 border-t-2 border-border px-6 py-4">
          <span className="text-sm">
            {kept.length} courses will be marked <Badge tone="ok">Transcript-verified</Badge>
          </span>
          <div className="flex gap-2">
            <Button variant="neutral" onClick={onCancel}>
              Cancel
            </Button>
            <Button
              onClick={() => {
                track.event("transcript_confirmed", {
                  courses: kept.length,
                  edited: rows.filter((r) => r.edited && !r.removed).length,
                  removed: rows.length - kept.length,
                })
                onConfirm(
                  kept.map(({ removed: _r, edited: _e, ...c }) => c),
                  transcript,
                )
              }}
            >
              <Check /> Confirm and save
            </Button>
          </div>
        </div>
      </div>
    </div>
  )
}

function Summary({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="rounded-base border-2 border-border bg-secondary-background p-3">
      <div className="mb-1 text-xs font-heading uppercase tracking-wide">{label}</div>
      {children}
    </div>
  )
}
