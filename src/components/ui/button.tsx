import * as React from "react"
import { cn } from "@/lib/utils"

// Class strings follow neobrutalism.dev/r/button.json (plain <button> instead of @base-ui).
const base =
  "inline-flex items-center justify-center whitespace-nowrap rounded-base text-sm font-base transition-all gap-2 cursor-pointer [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-black focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50"

const variants = {
  default:
    "text-main-foreground bg-main border-2 border-border shadow-shadow hover:translate-x-boxShadowX hover:translate-y-boxShadowY hover:shadow-none",
  noShadow: "text-main-foreground bg-main border-2 border-border",
  neutral:
    "bg-secondary-background text-foreground border-2 border-border shadow-shadow hover:translate-x-boxShadowX hover:translate-y-boxShadowY hover:shadow-none",
  reverse:
    "text-main-foreground bg-main border-2 border-border hover:translate-x-reverseBoxShadowX hover:translate-y-reverseBoxShadowY hover:shadow-shadow",
  ghost: "border-2 border-transparent hover:border-border",
}

const sizes = {
  default: "h-10 px-4 py-2",
  xs: "h-8 gap-1.5 px-2.5 text-xs [&_svg]:size-3.5",
  sm: "h-9 px-3",
  lg: "h-11 px-8",
  icon: "size-10",
  "icon-sm": "size-8",
}

export type ButtonProps = React.ComponentProps<"button"> & {
  variant?: keyof typeof variants
  size?: keyof typeof sizes
}

export function Button({ className, variant = "default", size = "default", type = "button", ...props }: ButtonProps) {
  return <button type={type} className={cn(base, variants[variant], sizes[size], className)} {...props} />
}
