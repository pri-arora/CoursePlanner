import { useMemo, useState } from "react"
import { AlertTriangle, CheckCircle2, ChevronDown, Circle, CircleDashed, ListChecks, Lock, LockOpen, Plus, RefreshCw } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Badge, Select } from "@/components/ui/form"
import { CourseDetails } from "@/components/CourseDetails"
import { ChatStrip } from "@/components/ChatStrip"
import { courses, initialPlan, quarters, requirements, savedPlans, type PlannedCourse, type Quarter } from "@/lib/data"
import { track } from "@/lib/analytics"
import { cn } from "@/lib/utils"

const PREFERRED_MAX = 4
const HEAVY_HOURS = 30

export function Plan() {
  const [plan, setPlan] = useState<PlannedCourse[]>(initialPlan)
  const [planId, setPlanId] = useState(savedPlans[0].id)
  const [openCourse, setOpenCourse] = useState<PlannedCourse | null>(null)
  const [reqOpen, setReqOpen] = useState(true)
  const [highlighted, setHighlighted] = useState<string[]>([])

  const years = useMemo(() => {
    const map = new Map<string, Quarter[]>()
    for (const q of quarters) map.set(q.academicYear, [...(map.get(q.academicYear) ?? []), q])
    return [...map.entries()]
  }, [])

  const toggleLock = (p: PlannedCourse) => {
    track.event("course_lock_toggled", { course_id: p.courseId, locked: !p.locked })
    setPlan((prev) => prev.map((x) => (x === p ? { ...x, locked: !x.locked } : x)))
  }

  const swap = (from: PlannedCourse, toCourseId: string) => {
    const next = { ...from, courseId: toCourseId, locked: true, flags: [] }
    setPlan((prev) => prev.map((x) => (x === from ? next : x)))
    setHighlighted([toCourseId])
    setOpenCourse(null)
  }

  const flagCount = plan.reduce((n, p) => n + p.flags.length, 0)

  return (
    <div className="flex min-h-[calc(100vh-4rem)] flex-col">
      {/* Toolbar */}
      <div className="border-b-2 border-border bg-secondary-background">
        <div className="mx-auto flex max-w-[1500px] flex-wrap items-center gap-3 px-6 py-3">
          <Select
            className="w-48 font-heading"
            value={planId}
            onChange={(e) => {
              setPlanId(e.target.value)
              track.event("plan_switched", { plan_id: e.target.value })
            }}
          >
            {savedPlans.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </Select>
          <Button variant="neutral" size="sm">
            <Plus /> New plan
          </Button>
          <Button
            size="sm"
            onClick={() => track.event("plan_generated", { plan_id: planId, quarters: quarters.length, courses: plan.length })}
          >
            <RefreshCw /> Rebuild unlocked courses
          </Button>
          <div className="ml-auto flex flex-wrap items-center gap-2 text-sm">
            <Badge tone="warn">Catalog 2025–26</Badge>
            {flagCount > 0 && (
              <Badge tone="bad">
                <AlertTriangle /> {flagCount} flag{flagCount > 1 ? "s" : ""}
              </Badge>
            )}
            <Button
              variant="neutral"
              size="sm"
              onClick={() => {
                setReqOpen(!reqOpen)
                track.event("requirement_panel_toggled", { open: !reqOpen })
              }}
            >
              <ListChecks /> Requirements
            </Button>
          </div>
        </div>
      </div>

      <div className="mx-auto flex w-full max-w-[1500px] flex-1 gap-6 px-6 pt-6 pb-40">
        <div className="min-w-0 flex-1 space-y-4">
          <div className="rounded-base border-2 border-border bg-warn px-4 py-2 text-sm font-heading">
            This is not an official degree audit. Confirm your plan with your College adviser.
          </div>

          <div className="scrollbar flex gap-5 overflow-x-auto pb-3">
            {years.map(([label, qs]) => (
              <section key={label} className="shrink-0">
                <h2 className="mb-2 text-sm font-heading uppercase tracking-wide">{label}</h2>
                <div className="flex gap-3">
                  {qs.map((q) => (
                    <QuarterColumn
                      key={q.id}
                      quarter={q}
                      items={plan.filter((p) => p.quarter === q.id)}
                      highlighted={highlighted}
                      onOpen={(p) => {
                        setOpenCourse(p)
                        track.event("course_cell_opened", { course_id: p.courseId, quarter: p.quarter, has_flags: p.flags.length > 0 })
                      }}
                      onToggleLock={toggleLock}
                    />
                  ))}
                </div>
              </section>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-4 text-xs">
            <span className="flex items-center gap-1.5">
              <span className="inline-block size-4 rounded-sm border-2 border-border bg-secondary-background" /> Schedule published
            </span>
            <span className="flex items-center gap-1.5">
              <span className="estimated inline-block size-4 rounded-sm border-2 border-dashed border-border bg-secondary-background" /> Estimated from past offerings
            </span>
            <span className="flex items-center gap-1.5">
              <Lock className="size-3.5" /> Locked: stays put when the plan is rebuilt
            </span>
          </div>
        </div>

        {reqOpen && <RequirementsPanel />}
      </div>

      {openCourse && (
        <CourseDetails planned={openCourse} onClose={() => setOpenCourse(null)} onSwap={(id) => swap(openCourse, id)} />
      )}

      <ChatStrip
        onEdit={(ids) => setHighlighted(ids)}
        latest="I built a 6-quarter plan for Econ + Stats. STAT 24400 needs MATH 19620 first; I've flagged it."
      />
    </div>
  )
}

function QuarterColumn({
  quarter,
  items,
  highlighted,
  onOpen,
  onToggleLock,
}: {
  quarter: Quarter
  items: PlannedCourse[]
  highlighted: string[]
  onOpen: (p: PlannedCourse) => void
  onToggleLock: (p: PlannedCourse) => void
}) {
  const hours = items.reduce((h, p) => h + (courses[p.courseId].feedback.medianHours ?? 0), 0)
  const overload = items.length > PREFERRED_MAX
  const heavy = hours >= HEAVY_HOURS

  return (
    <div
      className={cn(
        "flex w-60 flex-col rounded-base border-2 border-border bg-secondary-background shadow-shadow",
        quarter.estimated && "estimated border-dashed",
      )}
    >
      <div className="flex items-center justify-between border-b-2 border-border bg-main px-3 py-2">
        <div className="font-heading">
          {quarter.season} {quarter.year}
        </div>
        {quarter.estimated ? <Badge className="bg-secondary-background">estimated</Badge> : <Badge tone="ok">scheduled</Badge>}
      </div>
      <div className="flex flex-1 flex-col gap-2.5 p-2.5">
        {items.map((p, i) => (
          <CourseCell
            key={`${p.courseId}-${i}`}
            p={p}
            highlighted={highlighted.includes(p.courseId)}
            onOpen={() => onOpen(p)}
            onToggleLock={() => onToggleLock(p)}
          />
        ))}
        <button className="flex h-12 cursor-pointer items-center justify-center gap-1 rounded-base border-2 border-dashed border-border/60 text-sm hover:border-border hover:bg-background">
          <Plus className="size-4" /> Add course
        </button>
      </div>
      <div className={cn("border-t-2 border-border px-3 py-1.5 text-xs font-heading", (overload || heavy) && "bg-warn")}>
        {items.length} courses · ~{hours} hrs/week reported
        {heavy && " · heavy quarter"}
      </div>
    </div>
  )
}

function CourseCell({
  p,
  highlighted,
  onOpen,
  onToggleLock,
}: {
  p: PlannedCourse
  highlighted: boolean
  onOpen: () => void
  onToggleLock: () => void
}) {
  const c = courses[p.courseId]
  const flagged = p.flags.length > 0
  return (
    <div
      className={cn(
        "group relative rounded-base border-2 border-border bg-secondary-background p-2.5 transition-all hover:-translate-y-0.5",
        flagged && "bg-bad/25",
        highlighted && "ring-4 ring-violet ring-offset-2",
      )}
    >
      <button onClick={onOpen} className="block w-full cursor-pointer text-left">
        <div className="pr-7 font-heading">{c.id}</div>
        <div className="line-clamp-2 text-xs leading-snug">{c.title}</div>
        <div className="mt-1.5 flex flex-wrap gap-1">
          {p.fills.map((f) => (
            <span key={f} className="rounded-sm border border-border bg-background px-1.5 text-[11px] leading-5">
              {f}
            </span>
          ))}
        </div>
        {p.flags.map((f) => (
          <div key={f.text} className="mt-1.5 flex items-start gap-1 text-[11px] leading-snug font-heading">
            <AlertTriangle className="mt-0.5 size-3 shrink-0" /> {f.text}
          </div>
        ))}
      </button>
      <button
        onClick={onToggleLock}
        aria-label={p.locked ? `Unlock ${c.id}` : `Lock ${c.id}`}
        title={p.locked ? "Locked: won't move on rebuild" : "Unlocked: may move on rebuild"}
        className={cn(
          "absolute top-2 right-2 cursor-pointer rounded-sm border-2 border-border p-0.5",
          p.locked ? "bg-warn" : "bg-secondary-background opacity-40 group-hover:opacity-100",
        )}
      >
        {p.locked ? <Lock className="size-3.5" /> : <LockOpen className="size-3.5" />}
      </button>
    </div>
  )
}

function RequirementsPanel() {
  const groups = [...new Set(requirements.map((r) => r.group))]
  const icon = { met: CheckCircle2, planned: CircleDashed, missing: Circle }
  const tone = { met: "bg-ok", planned: "bg-main", missing: "bg-bad" }
  const done = requirements.filter((r) => r.status !== "missing").length

  return (
    <aside className="hidden w-80 shrink-0 lg:block">
      <div className="sticky top-6 rounded-base border-2 border-border bg-secondary-background shadow-shadow">
        <div className="border-b-2 border-border px-4 py-3">
          <div className="font-heading">Requirements</div>
          <div className="mt-2 h-4 overflow-hidden rounded-base border-2 border-border bg-background">
            <div className="h-full border-r-2 border-border bg-ok" style={{ width: `${(done / requirements.length) * 100}%` }} />
          </div>
          <div className="mt-1 text-xs">
            {done} of {requirements.length} met or planned
          </div>
        </div>
        <div className="scrollbar max-h-[60vh] space-y-4 overflow-y-auto p-4">
          {groups.map((g) => (
            <details key={g} open className="group">
              <summary className="flex cursor-pointer list-none items-center justify-between font-heading">
                {g} <ChevronDown className="size-4 transition-transform group-open:rotate-180" />
              </summary>
              <ul className="mt-2 space-y-1.5">
                {requirements
                  .filter((r) => r.group === g)
                  .map((r) => {
                    const Icon = icon[r.status]
                    return (
                      <li key={r.name} className="flex items-start gap-2 text-sm">
                        <span className={cn("mt-0.5 rounded-full border-2 border-border p-0.5", tone[r.status])}>
                          <Icon className="size-3" />
                        </span>
                        <div>
                          <div className="leading-tight">{r.name}</div>
                          <div className="text-xs opacity-70">{r.by ?? r.status}</div>
                        </div>
                      </li>
                    )
                  })}
              </ul>
            </details>
          ))}
        </div>
      </div>
    </aside>
  )
}
