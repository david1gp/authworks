import { classesDisabledModifier } from "#ui/classes/classesDisabledModifier.js"
import { classArr } from "#ui/utils/classArr.js"

export const classesInput = classArr(
  "inline-flex",
  "w-full",
  "bg-gray-50 dark:bg-gray-700",
  "border border-input",
  "rounded-md",
  "px-3 py-2",
  "placeholder:text-muted-foreground",
  "file:border-0 file:bg-transparent file:font-medium",
  "focus-visible:ring-ring focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-offset-2",
  classesDisabledModifier,
)
