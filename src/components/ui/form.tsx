import * as React from "react"
import { cn } from "@/lib/utils"

const field =
  "w-full rounded-base border-2 border-border bg-secondary-background px-3 py-2 text-sm font-base placeholder:text-foreground/50 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-black focus-visible:ring-offset-2"

export function Input({ className, ...props }: React.ComponentProps<"input">) {
  return <input className={cn(field, "h-10", className)} {...props} />
}

export function Textarea({ className, ...props }: React.ComponentProps<"textarea">) {
  return <textarea className={cn(field, "min-h-24", className)} {...props} />
}

export function Select({ className, ...props }: React.ComponentProps<"select">) {
  return <select className={cn(field, "h-10", className)} {...props} />
}

export function Label({ className, ...props }: React.ComponentProps<"label">) {
  return <label className={cn("text-sm font-heading", className)} {...props} />
}

const tones = {
  main: "bg-main",
  white: "bg-secondary-background",
  ok: "bg-ok",
  warn: "bg-warn",
  bad: "bg-bad",
  violet: "bg-violet",
}

export function Badge({
  className,
  tone = "white",
  ...props
}: React.ComponentProps<"span"> & { tone?: keyof typeof tones }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-base border-2 border-border px-2 py-0.5 text-xs font-heading [&_svg]:size-3",
        tones[tone],
        className,
      )}
      {...props}
    />
  )
}
