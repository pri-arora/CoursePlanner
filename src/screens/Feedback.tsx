import { useState } from "react"
import { CheckCircle2, FileUp, Send } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge, Input, Label, Select, Textarea } from "@/components/ui/form"
import { track } from "@/lib/analytics"
import { cn } from "@/lib/utils"

// Only transcript-verified completed courses can be evaluated (spec §10.2).
const eligible = [
  { id: "MATH 15100", quarter: "Autumn 2025" },
  { id: "MATH 15200", quarter: "Winter 2026" },
  { id: "CMSC 14100", quarter: "Spring 2026" },
]
const workTypes = ["Problem sets", "Papers", "Exams", "Projects", "Other"]

export function Feedback() {
  const [course, setCourse] = useState(eligible[0].id)
  const [difficulty, setDifficulty] = useState(3)
  const [hours, setHours] = useState(8)
  const [work, setWork] = useState<string[]>(["Problem sets"])
  const [comment, setComment] = useState("")
  const [done, setDone] = useState(false)

  if (done)
    return (
      <div className="mx-auto max-w-xl px-6 py-16">
        <Card className="items-center bg-ok text-center">
          <CardContent className="space-y-3">
            <CheckCircle2 className="mx-auto size-10" />
            <div className="text-2xl font-heading">Thanks, your evaluation is in.</div>
            <p>It's anonymous to other students. Comments are checked automatically before they appear.</p>
            <Button variant="neutral" onClick={() => setDone(false)}>
              Evaluate another course
            </Button>
          </CardContent>
        </Card>
      </div>
    )

  return (
    <div className="mx-auto grid max-w-5xl gap-6 px-6 py-10 md:grid-cols-[1fr_320px]">
      <Card>
        <CardHeader>
          <CardTitle className="text-2xl">Evaluate a course</CardTitle>
          <CardDescription>One evaluation per course per quarter. Anonymous to other students.</CardDescription>
        </CardHeader>
        <CardContent>
          <form
            className="grid gap-5"
            onSubmit={(e) => {
              e.preventDefault()
              track.event("feedback_submitted", {
                course_id: course,
                difficulty,
                hours,
                work_types: work,
                has_comment: comment.trim().length > 0,
              })
              setDone(true)
            }}
          >
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-2">
                <Label>Course</Label>
                <Select value={course} onChange={(e) => setCourse(e.target.value)}>
                  {eligible.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.id} · {c.quarter}
                    </option>
                  ))}
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Instructor</Label>
                <Input placeholder="Instructor name" />
              </div>
            </div>

            <div className="space-y-2">
              <Label>Hours per week: {hours}</Label>
              <input
                type="range"
                min={1}
                max={30}
                value={hours}
                onChange={(e) => setHours(+e.target.value)}
                className="w-full accent-black"
              />
            </div>

            <div className="space-y-2">
              <Label>Difficulty</Label>
              <div className="flex gap-2">
                {[1, 2, 3, 4, 5].map((n) => (
                  <button
                    type="button"
                    key={n}
                    onClick={() => setDifficulty(n)}
                    className={cn(
                      "size-11 cursor-pointer rounded-base border-2 border-border font-heading transition-all",
                      difficulty === n ? "translate-x-boxShadowX translate-y-boxShadowY bg-main" : "bg-secondary-background shadow-shadow",
                    )}
                  >
                    {n}
                  </button>
                ))}
              </div>
              <div className="flex justify-between text-xs" style={{ width: 236 }}>
                <span>Easy</span>
                <span>Hard</span>
              </div>
            </div>

            <div className="space-y-2">
              <Label>Graded work</Label>
              <div className="flex flex-wrap gap-2">
                {workTypes.map((w) => {
                  const on = work.includes(w)
                  return (
                    <button
                      type="button"
                      key={w}
                      onClick={() => setWork(on ? work.filter((x) => x !== w) : [...work, w])}
                      className={cn(
                        "cursor-pointer rounded-base border-2 border-border px-3 py-1.5 text-sm font-heading",
                        on ? "bg-main" : "bg-secondary-background",
                      )}
                    >
                      {w}
                    </button>
                  )
                })}
              </div>
            </div>

            <div className="space-y-2">
              <Label>Comments</Label>
              <Textarea
                data-private
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder="What should a student know before taking this? Focus on the course, not the person."
              />
            </div>

            <Button type="submit" size="lg" className="justify-self-start">
              <Send /> Submit evaluation
            </Button>
          </form>
        </CardContent>
      </Card>

      <div className="space-y-6">
        <Card className="bg-violet">
          <CardHeader>
            <CardTitle>Upload official evaluations</CardTitle>
            <CardDescription>
              PDFs from the UChicago course feedback site. We keep only the numbers and key terms, never the comments word
              for word.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button variant="neutral" className="w-full">
              <FileUp /> Choose PDFs
            </Button>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Who can submit</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            <div className="flex items-center gap-2">
              <Badge tone="ok">✓</Badge> Verified @uchicago.edu email
            </div>
            <div className="flex items-center gap-2">
              <Badge tone="ok">✓</Badge> Transcript uploaded
            </div>
            <p className="pt-1 text-xs">You can only evaluate courses marked transcript-verified in your profile.</p>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
