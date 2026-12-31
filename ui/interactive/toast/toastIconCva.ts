import { type ToastVariant, toastVariant } from "#ui/interactive/toast/toastVariant.js"
import { classArr } from "#ui/utils/classArr.js"
import { classMerge } from "#ui/utils/classMerge.js"

const classesTextFillBlack = "text-black fill-black"
const classesTextFillWhite = "text-white fill-white"

const classesBlackWhite = classArr(classesTextFillBlack, "dark:text-white", "dark:fill-white")

const classesWhiteWhite = classArr(classesTextFillWhite, "dark:text-white", "dark:fill-white")

const variants = {
  filled: classesBlackWhite,
  subtle: classesBlackWhite,
  default: classArr(classesTextFillWhite, "dark:text-black dark:fill-black"),
  primary: classArr(classesTextFillWhite, "dark:text-indigo-100 dark:fill-indigo-100"),
  success: classesWhiteWhite,
  info: classesWhiteWhite,
  warning: classesWhiteWhite,
  error: classesWhiteWhite,
} as const satisfies Record<ToastVariant, string>

const defaultVariant = toastVariant.default

export function toastIconCva(
  variant: ToastVariant | null = defaultVariant,
  ...customClasses: (string | boolean | undefined | null | 0)[]
) {
  return classMerge("size-6 min-w-6 min-h-6", variants[variant ?? defaultVariant], ...customClasses)
}
