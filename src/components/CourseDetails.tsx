import { useState } from "react"
import { AlertTriangle, ArrowLeftRight, MessageSquareText, Send, Wand2, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Badge, Textarea } from "@/components/ui/form"
import { courses, mockSuggestions, type PlannedCourse, type Suggestion } from "@/lib/data"
import { track } from "@/lib/analytics"

const MIN_EVALS = 3 // spec §10.6

export function CourseDetails({
  planned,
  onClose,
  onSwap,
}: {
  planned: PlannedCourse
  onClose: () => void
  onSwap: (courseId: string) => void
}) {
  const c = courses[planned.courseId]
  const fb = c.feedback
  const enough = fb.evaluations >= MIN_EVALS
  const [showComments, setShowComments] = useState(false)
  const [changing, setChanging] = useState(false)
  const [request, setRequest] = useState("")
  const [suggestions, setSuggestions] = useState<Suggestion[] | null>(null)

  return (
    <div className="fixed inset-0 z-40 flex justify-end bg-overlay/40" onClick={onClose}>
      <aside
        className="scrollbar h-full w-full max-w-xl overflow-y-auto border-l-2 border-border bg-background"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sticky top-0 z-10 flex items-start justify-between gap-4 border-b-2 border-border bg-main px-6 py-4">
          <div>
            <div className="text-2xl font-heading">{c.id}</div>
            <div>{c.title}</div>
          </div>
          <Button variant="neutral" size="icon-sm" onClick={onClose} aria-label="Close">
            <X />
          </Button>
        </div>

        <div className="space-y-5 p-6">
          {planned.flags.length > 0 && (
            <div className="space-y-1 rounded-base border-2 border-border bg-bad/30 p-3">
              {planned.flags.map((f) => (
                <div key={f.text} className="flex items-start gap-2 text-sm font-heading">
                  <AlertTriangle className="mt-0.5 size-4 shrink-0" /> {f.text}
                </div>
              ))}
            </div>
          )}

          <Section title="About">
            <p className="text-sm">{c.description}</p>
            <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
              <dt className="font-heading">Prerequisites</dt>
              <dd>{c.prereqs.length ? c.prereqs.join(", ") : "None"}</dd>
              <dt className="font-heading">Fills in your plan</dt>
              <dd className="flex flex-wrap gap-1">
                {planned.fills.map((f) => (
                  <Badge key={f} tone="main">
                    {f}
                  </Badge>
                ))}
              </dd>
              <dt className="font-heading">Usually offered</dt>
              <dd>{c.offered}</dd>
              <dt className="font-heading">Recent instructors</dt>
              <dd>
                {c.instructors.join(", ")} <span className="text-xs opacity-70">(in no particular order)</span>
              </dd>
            </dl>
          </Section>

          <Section title={`Student feedback · ${fb.evaluations} evaluation${fb.evaluations === 1 ? "" : "s"}`}>
            {enough ? (
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-3">
                  <Stat label="Median hours / week" value={`${fb.medianHours}`} />
                  <Stat label="Reported range" value={`${fb.hoursRange?.[0]}–${fb.hoursRange?.[1]} hrs`} />
                </div>
                <div>
                  <div className="mb-1.5 text-sm font-heading">Key terms from feedback</div>
                  <div className="flex flex-wrap gap-1.5">
                    {fb.keyTerms?.map((k) => (
                      <Badge key={k.term} className="text-sm">
                        {k.term} <span className="opacity-60">×{k.count}</span>
                      </Badge>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              <div className="rounded-base border-2 border-dashed border-border bg-secondary-background p-4 text-sm font-heading">
                Not enough feedback yet. Medians and key terms appear once a course has {MIN_EVALS} evaluations.
              </div>
            )}

            <Button
              variant="neutral"
              size="sm"
              className="mt-4"
              disabled={fb.comments.length === 0}
              onClick={() => {
                setShowComments(!showComments)
                if (!showComments) track.event("comments_viewed", { course_id: c.id, count: fb.comments.length })
              }}
            >
              <MessageSquareText /> {showComments ? "Hide comments" : `View comments (${fb.comments.length})`}
            </Button>
            {showComments && (
              <ul className="mt-3 space-y-2">
                {fb.comments.map((cm, i) => (
                  <li key={i} className="rounded-base border-2 border-border bg-secondary-background p-3 text-sm">
                    <div className="mb-1 text-xs font-heading opacity-70">Anonymous · {cm.quarter}</div>
                    {cm.text}
                  </li>
                ))}
                <li className="text-xs opacity-70">Newest first. Only comments written on the CoursePlanner form are shown.</li>
              </ul>
            )}
          </Section>

          <Section title="Change this">
            {!changing ? (
              <Button onClick={() => setChanging(true)}>
                <Wand2 /> Change this course
              </Button>
            ) : (
              <form
                className="space-y-3"
                onSubmit={(e) => {
                  e.preventDefault()
                  if (!request.trim()) return
                  track.event("change_requested", { course_id: c.id, request_length: request.length })
                  setSuggestions(mockSuggestions(c.id))
                }}
              >
                <Textarea
                  data-private
                  autoFocus
                  value={request}
                  onChange={(e) => setRequest(e.target.value)}
                  placeholder='e.g. "something with less proof work" or "a humanities course that pairs with econ"'
                />
                <Button type="submit">
                  <Send /> Suggest alternatives
                </Button>
              </form>
            )}

            {suggestions && (
              <ol className="mt-4 space-y-3">
                {suggestions.map((s, i) => (
                  <li key={s.courseId} className="rounded-base border-2 border-border bg-secondary-background p-4 shadow-shadow">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="font-heading">{s.courseId}</div>
                        <div className="text-sm">{courses[s.courseId].title}</div>
                      </div>
                      <Button
                        size="sm"
                        onClick={() => {
                          track.event("suggestion_applied", {
                            from_course_id: c.id,
                            to_course_id: s.courseId,
                            suggestion_rank: i + 1,
                            has_flags: s.flags.length > 0,
                          })
                          onSwap(s.courseId)
                        }}
                      >
                        <ArrowLeftRight /> Swap in
                      </Button>
                    </div>
                    <p className="mt-2 text-sm">{s.why}</p>
                    <div className="mt-2 space-y-1 text-xs">
                      <div>
                        <span className="font-heading">Fills:</span> {s.fills}
                      </div>
                      {s.leavesUnfilled && (
                        <div>
                          <span className="font-heading">Leaves unfilled:</span> {s.leavesUnfilled}
                        </div>
                      )}
                    </div>
                    {s.flags.length > 0 && (
                      <div className="mt-2 flex flex-wrap gap-1">
                        {s.flags.map((f) => (
                          <Badge key={f} tone="warn">
                            <AlertTriangle /> {f}
                          </Badge>
                        ))}
                      </div>
                    )}
                  </li>
                ))}
              </ol>
            )}
          </Section>
        </div>
      </aside>
    </div>
  )
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="rounded-base border-2 border-border bg-secondary-background/60 p-4">
      <h3 className="mb-3 font-heading">{title}</h3>
      {children}
    </section>
  )
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-base border-2 border-border bg-secondary-background p-3 shadow-shadow">
      <div className="text-2xl font-heading">{value}</div>
      <div className="text-xs">{label}</div>
    </div>
  )
}
