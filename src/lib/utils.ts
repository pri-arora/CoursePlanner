import { clsx, type ClassValue } from "clsx"
import { extendTailwindMerge } from "tailwind-merge"

// Teach tailwind-merge about the custom neobrutalism tokens so overrides like
// `font-heading` / `shadow-shadow` / `rounded-base` replace instead of stacking.
const twMerge = extendTailwindMerge({
  extend: {
    classGroups: {
      "font-weight": [{ font: ["base", "heading"] }],
      shadow: [{ shadow: ["shadow"] }],
      rounded: [{ rounded: ["base"] }],
    },
  },
})

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}
