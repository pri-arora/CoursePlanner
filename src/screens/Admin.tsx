import { useState } from "react"
import { Check, EyeOff, Trash2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/form"
import { moderationQueue } from "@/lib/data"
import { track } from "@/lib/analytics"

export function Admin() {
  const [queue, setQueue] = useState(moderationQueue)
  const act = (id: string, action: "approve" | "hide" | "delete") => {
    track.event("moderation_action", { evaluation_id: id, action })
    setQueue((q) => q.filter((x) => x.id !== id))
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6 px-6 py-10">
      <div className="flex items-end justify-between">
        <div>
          <h1 className="text-4xl font-heading">Moderation queue</h1>
          <p>Evaluations flagged automatically for personal attacks or abusive language.</p>
        </div>
        <Badge tone="bad" className="text-sm">
          {queue.length} flagged
        </Badge>
      </div>

      {queue.length === 0 && (
        <div className="rounded-base border-2 border-border bg-ok p-6 text-center font-heading shadow-shadow">Queue is empty.</div>
      )}

      {queue.map((e) => (
        <div key={e.id} className="rounded-base border-2 border-border bg-secondary-background shadow-shadow">
          <div className="flex flex-wrap items-center gap-2 border-b-2 border-border bg-warn px-4 py-2 text-sm">
            <span className="font-heading">{e.courseId}</span> · {e.quarter} · <span className="opacity-70">{e.id}</span>
            <Badge tone="bad" className="ml-auto">
              {e.reason}
            </Badge>
          </div>
          <p className="px-4 py-4">{e.text}</p>
          <div className="flex gap-2 px-4 pb-4">
            <Button size="sm" className="bg-ok" onClick={() => act(e.id, "approve")}>
              <Check /> Approve
            </Button>
            <Button size="sm" variant="neutral" onClick={() => act(e.id, "hide")}>
              <EyeOff /> Hide
            </Button>
            <Button size="sm" className="bg-bad" onClick={() => act(e.id, "delete")}>
              <Trash2 /> Delete
            </Button>
          </div>
        </div>
      ))}
    </div>
  )
}
