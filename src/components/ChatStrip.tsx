import { useState } from "react"
import { Bot, ChevronDown, ChevronUp, Send } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/form"
import { track } from "@/lib/analytics"
import { cn } from "@/lib/utils"

type Msg = { from: "agent" | "student" | "grid"; text: string; changed?: string[] }

const seed: Msg[] = [
  { from: "student", text: "I'm thinking about adding a Statistics minor." },
  {
    from: "agent",
    text: "I built a 6-quarter plan for Econ + Stats. STAT 24400 needs MATH 19620 first; I've flagged it.",
    changed: ["STAT 23400", "STAT 24400", "STAT 24500"],
  },
  { from: "grid", text: "You locked ECON 20000 in Autumn 2026." },
]

const suggestions = ["Make my Spring lighter", "Can I take a course P/F for my major?", "I want to study abroad in Autumn of third year"]

/** Spec §9: a thin strip along the bottom that expands upward when clicked. */
export function ChatStrip({ latest, onEdit }: { latest: string; onEdit: (changed: string[]) => void }) {
  const [open, setOpen] = useState(false)
  const [msgs, setMsgs] = useState<Msg[]>(seed)
  const [draft, setDraft] = useState("")
  const last = [...msgs].reverse().find((m) => m.from === "agent")?.text ?? latest

  const send = (text: string) => {
    if (!text.trim()) return
    track.event("chat_message_sent", { message_length: text.length })
    setMsgs((m) => [
      ...m,
      { from: "student", text },
      {
        from: "agent",
        text: "(Demo) The agent isn't connected yet. In the real app, edits from this reply would be highlighted in the grid.",
      },
    ])
    setDraft("")
  }

  return (
    <div className="fixed inset-x-0 bottom-0 z-30 px-4 pb-4">
      <div className="mx-auto max-w-4xl rounded-base border-2 border-border bg-secondary-background shadow-shadow">
        {open && (
          <div className="scrollbar max-h-[45vh] space-y-3 overflow-y-auto border-b-2 border-border p-4" data-private>
            {msgs.map((m, i) =>
              m.from === "grid" ? (
                <div key={i} className="text-center text-xs font-heading opacity-70">
                  — {m.text} —
                </div>
              ) : (
                <div key={i} className={cn("flex", m.from === "student" && "justify-end")}>
                  <div
                    className={cn(
                      "max-w-[80%] rounded-base border-2 border-border px-3 py-2 text-sm",
                      m.from === "student" ? "bg-main" : "bg-background",
                    )}
                  >
                    {m.text}
                    {m.changed && (
                      <button
                        className="mt-1.5 block cursor-pointer text-xs font-heading underline underline-offset-2"
                        onClick={() => onEdit(m.changed!)}
                      >
                        Highlight {m.changed.length} changed courses
                      </button>
                    )}
                  </div>
                </div>
              ),
            )}
            <div className="flex flex-wrap gap-2 pt-1">
              {suggestions.map((s) => (
                <button
                  key={s}
                  onClick={() => send(s)}
                  className="cursor-pointer rounded-base border-2 border-border bg-secondary-background px-2.5 py-1 text-xs font-heading hover:bg-warn"
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
        )}

        {!open && (
          <button
            className="flex w-full cursor-pointer items-center gap-2 border-b-2 border-border px-4 py-1.5 text-left text-xs"
            onClick={() => {
              setOpen(true)
              track.event("chat_opened", {})
            }}
          >
            <Bot className="size-4 shrink-0" />
            <span className="truncate">{last}</span>
          </button>
        )}

        <form
          className="flex items-center gap-2 p-2"
          onSubmit={(e) => {
            e.preventDefault()
            send(draft)
          }}
        >
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={open ? "Collapse chat" : "Expand chat"}
            onClick={() => {
              if (!open) track.event("chat_opened", {})
              setOpen(!open)
            }}
          >
            {open ? <ChevronDown /> : <ChevronUp />}
          </Button>
          <Input
            data-private
            className="border-0 focus-visible:ring-0 focus-visible:ring-offset-0"
            value={draft}
            onFocus={() => !open && setOpen(true)}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Ask for edits, policy questions or majors to explore…"
          />
          <Button type="submit" size="icon-sm" aria-label="Send">
            <Send />
          </Button>
        </form>
      </div>
    </div>
  )
}
