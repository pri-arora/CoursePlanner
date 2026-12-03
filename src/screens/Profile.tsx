import { useState } from "react"
import { FileUp, Plus, Sparkles, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge, Input, Label, Select, Textarea } from "@/components/ui/form"
import { track } from "@/lib/analytics"

const completedSeed = [
  { id: "MATH 15100", grade: "A-", verified: true },
  { id: "MATH 15200", grade: "B+", verified: true },
  { id: "CMSC 14100", grade: "P", verified: true },
  { id: "HUMA 11000", grade: "In progress", verified: false },
]

export function Profile({ onDone }: { onDone: () => void }) {
  const [majors, setMajors] = useState(["Economics"])
  const [minors, setMinors] = useState(["Statistics"])
  const [completed, setCompleted] = useState(completedSeed)
  const [transcript, setTranscript] = useState(false)

  return (
    <div className="mx-auto max-w-5xl space-y-6 px-6 py-10">
      <div>
        <h1 className="text-4xl font-heading">Your profile</h1>
        <p className="mt-1">This sets which catalog year applies and what the agent plans around.</p>
      </div>

      <Card className="bg-main">
        <CardContent className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="font-heading">Fill this in from your unofficial transcript</div>
            <div className="text-sm">Optional. You'll review everything before it's saved. Needed to submit course feedback.</div>
          </div>
          <Button
            variant="neutral"
            onClick={() => {
              track.event("transcript_upload_started", {})
              setTranscript(true)
            }}
          >
            <FileUp /> {transcript ? "Transcript uploaded" : "Upload transcript (PDF)"}
          </Button>
        </CardContent>
      </Card>

      <div className="grid gap-6 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Basics</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label>Class year</Label>
                <Select defaultValue="2029">
                  {[2027, 2028, 2029, 2030].map((y) => (
                    <option key={y}>{y}</option>
                  ))}
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Entering quarter</Label>
                <Select defaultValue="Autumn 2025">
                  <option>Autumn 2024</option>
                  <option>Autumn 2025</option>
                  <option>Autumn 2026</option>
                </Select>
              </div>
            </div>
            <p className="text-sm">
              Catalog year: <Badge tone="warn">2025–26</Badge>
            </p>
            <div className="space-y-2">
              <Label>Preferred courses per quarter</Label>
              <Select defaultValue="3–4">
                <option>3</option>
                <option>3–4</option>
                <option>4</option>
                <option>4–5</option>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Plans</Label>
              <div className="flex flex-wrap gap-2">
                {["Study abroad", "Quarter off", "Early graduation", "Joint BA/MS"].map((p) => (
                  <label key={p} className="flex cursor-pointer items-center gap-2 rounded-base border-2 border-border bg-secondary-background px-3 py-1.5 text-sm has-checked:bg-main">
                    <input type="checkbox" className="accent-black" /> {p}
                  </label>
                ))}
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Majors and minors</CardTitle>
            <CardDescription>Declared or intended. More than one is fine.</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4">
            <ChipList label="Majors" items={majors} setItems={setMajors} tone="main" />
            <ChipList label="Minors" items={minors} setItems={setMinors} tone="violet" />
            <div className="space-y-2">
              <Label>AP, placement and transfer credit</Label>
              <Input placeholder="e.g. AP Physics C (Physical Sciences), Calculus placement" defaultValue="AP Physics C, AP Chemistry" />
            </div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Courses completed and in progress</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="overflow-hidden rounded-base border-2 border-border">
            <table className="w-full text-sm">
              <thead className="bg-main text-left font-heading">
                <tr>
                  <th className="border-b-2 border-border px-3 py-2">Course</th>
                  <th className="border-b-2 border-border px-3 py-2">Grade</th>
                  <th className="border-b-2 border-border px-3 py-2">Source</th>
                  <th className="border-b-2 border-border px-3 py-2" />
                </tr>
              </thead>
              <tbody>
                {completed.map((c) => (
                  <tr key={c.id} className="border-b-2 border-border last:border-0 bg-secondary-background">
                    <td className="px-3 py-2 font-heading">{c.id}</td>
                    <td className="px-3 py-2">{c.grade}</td>
                    <td className="px-3 py-2">
                      {c.verified ? <Badge tone="ok">Transcript-verified</Badge> : <Badge>Entered by you</Badge>}
                    </td>
                    <td className="px-3 py-2 text-right">
                      <Button variant="ghost" size="icon-sm" aria-label={`Remove ${c.id}`} onClick={() => setCompleted(completed.filter((x) => x.id !== c.id))}>
                        <X />
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Button variant="neutral" size="sm" className="mt-3">
            <Plus /> Add course
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Interests and career goals</CardTitle>
          <CardDescription>Free text. Used for exploration and suggestions.</CardDescription>
        </CardHeader>
        <CardContent>
          <Textarea data-private placeholder="e.g. I like data work and might go into economic consulting or policy research." />
        </CardContent>
      </Card>

      <div className="flex justify-end">
        <Button
          size="lg"
          onClick={() => {
            track.event("profile_saved", {
              majors: majors.length,
              minors: minors.length,
              courses_completed: completed.length,
              transcript_uploaded: transcript,
            })
            onDone()
          }}
        >
          <Sparkles /> Save and build my plan
        </Button>
      </div>
    </div>
  )
}

function ChipList({
  label,
  items,
  setItems,
  tone,
}: {
  label: string
  items: string[]
  setItems: (v: string[]) => void
  tone: "main" | "violet"
}) {
  const [draft, setDraft] = useState("")
  return (
    <div className="space-y-2">
      <Label>{label}</Label>
      <div className="flex flex-wrap gap-2">
        {items.map((m) => (
          <Badge key={m} tone={tone} className="text-sm">
            {m}
            <button aria-label={`Remove ${m}`} className="cursor-pointer" onClick={() => setItems(items.filter((x) => x !== m))}>
              <X />
            </button>
          </Badge>
        ))}
      </div>
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          if (draft.trim()) setItems([...items, draft.trim()])
          setDraft("")
        }}
      >
        <Input value={draft} onChange={(e) => setDraft(e.target.value)} placeholder={`Add a ${label.slice(0, -1).toLowerCase()}`} />
        <Button type="submit" variant="neutral" size="icon" aria-label={`Add ${label}`}>
          <Plus />
        </Button>
      </form>
    </div>
  )
}
