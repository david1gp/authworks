import { classMerge } from "#ui/utils/classMerge.js"

export const classesPopoverContent = [
  "z-50",
  "max-w-4xl",
  "px-3 py-3",
  "rounded-lg",
  "dark:border",
  "bg-white dark:bg-black",
  "shadow-md",
  "data-open:animate-in data-open:fade-in-50% data-open:slide-in-from-top-1 data-closed:animate-out data-closed:fade-out-50% data-closed:slide-out-to-top-1",
]

export function classesPopoverContentMerge(innerClass?: string) {
  return classMerge(classesPopoverContent, innerClass)
}
