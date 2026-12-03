import { useRef, useState } from "react"
import { FileUp, Loader2, Plus, Sparkles, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge, Input, Label, Select, Textarea } from "@/components/ui/form"
import { TranscriptReview } from "@/components/TranscriptReview"
import { api, ApiError } from "@/lib/api"
import { track } from "@/lib/analytics"
import type { ParsedTranscript } from "../../server/transcript/types"

type CompletedCourse = { id: string; title?: string; term?: string; grade: string; verified: boolean }

export function Profile({ onDone }: { onDone: () => void }) {
  const [majors, setMajors] = useState(["Economics"])
  const [minors, setMinors] = useState(["Statistics"])
  const [completed, setCompleted] = useState<CompletedCourse[]>([])
  const [transcript, setTranscript] = useState(false)
  const [gpa, setGpa] = useState<number | null>(null)
  const [parsed, setParsed] = useState<ParsedTranscript | null>(null)
  const [uploading, setUploading] = useState(false)
  const [uploadError, setUploadError] = useState<string | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  const upload = async (file: File) => {
    track.event("transcript_upload_started", {})
    setUploading(true)
    setUploadError(null)
    try {
      const { transcript } = await api.parseTranscript(file)
      track.event("transcript_parsed", {
        courses: transcript.courses.length,
        terms: transcript.terms.length,
        programs: transcript.programs.length,
        warnings: transcript.warnings.length,
      })
      setParsed(transcript)
    } catch (e) {
      const err = e as ApiError
      track.event("transcript_parse_failed", { reason: err.code ?? "network" })
      setUploadError(err.message || "Upload failed.")
    } finally {
      setUploading(false)
      if (fileRef.current) fileRef.current.value = ""
    }
  }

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
          <input
            ref={fileRef}
            type="file"
            accept="application/pdf"
            className="hidden"
            onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])}
          />
          <Button variant="neutral" disabled={uploading} onClick={() => fileRef.current?.click()}>
            {uploading ? <Loader2 className="animate-spin" /> : <FileUp />}
            {uploading ? "Reading transcript…" : transcript ? "Upload again" : "Upload transcript (PDF)"}
          </Button>
          {uploadError && (
            <p className="w-full rounded-base border-2 border-border bg-bad/40 px-3 py-2 text-sm font-heading">{uploadError}</p>
          )}
        </CardContent>
      </Card>

      {parsed && (
        <TranscriptReview
          transcript={parsed}
          onCancel={() => setParsed(null)}
          onConfirm={(courses, t) => {
            setCompleted((prev) => [
              ...prev.filter((c) => !c.verified),
              ...courses.map((c) => ({
                id: c.code,
                title: c.title,
                term: c.term,
                grade: c.inProgress ? "In progress" : (c.grade ?? "—"),
                verified: true,
              })),
            ])
            const majorsFound = t.programs.filter((p) => p.kind === "major" || p.kind === "plan").map((p) => p.name)
            const minorsFound = t.programs.filter((p) => p.kind === "minor").map((p) => p.name)
            if (majorsFound.length) setMajors(majorsFound)
            if (minorsFound.length) setMinors(minorsFound)
            setGpa(t.cumulativeGpa)
            setTranscript(true)
            setParsed(null)
          }}
        />
      )}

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
          {gpa != null && (
            <CardDescription>
              Cumulative GPA from transcript: <span className="font-heading">{gpa.toFixed(3)}</span>
            </CardDescription>
          )}
        </CardHeader>
        <CardContent>
          <div className="overflow-hidden rounded-base border-2 border-border">
            <table className="w-full text-sm">
              <thead className="bg-main text-left font-heading">
                <tr>
                  <th className="border-b-2 border-border px-3 py-2">Course</th>
                  <th className="border-b-2 border-border px-3 py-2">Term</th>
                  <th className="border-b-2 border-border px-3 py-2">Grade</th>
                  <th className="border-b-2 border-border px-3 py-2">Source</th>
                  <th className="border-b-2 border-border px-3 py-2" />
                </tr>
              </thead>
              <tbody data-private>
                {completed.length === 0 && (
                  <tr className="bg-secondary-background">
                    <td colSpan={5} className="px-3 py-6 text-center">
                      No courses yet. Upload your unofficial transcript above, or add them by hand.
                    </td>
                  </tr>
                )}
                {completed.map((c) => (
                  <tr key={`${c.id}-${c.term}`} className="border-b-2 border-border last:border-0 bg-secondary-background">
                    <td className="px-3 py-2">
                      <div className="font-heading">{c.id}</div>
                      {c.title && <div className="text-xs">{c.title}</div>}
                    </td>
                    <td className="px-3 py-2">{c.term ?? "—"}</td>
                    <td className="px-3 py-2 font-heading">{c.grade}</td>
                    <td className="px-3 py-2">
                      {c.verified ? <Badge tone="ok">Transcript-verified</Badge> : <Badge>Entered by you</Badge>}
                    </td>
                    <td className="px-3 py-2 text-right">
                      <Button variant="ghost" size="icon-sm" aria-label={`Remove ${c.id}`} onClick={() => setCompleted(completed.filter((x) => x !== c))}>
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
