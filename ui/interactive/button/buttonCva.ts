import { classesButtonClickAnimation } from "#ui/interactive/button/classesButtonClickAnimation.js"
import { classesButtonDisabled } from "#ui/interactive/button/classesButtonDisabled.js"
import { classArr } from "#ui/utils/classArr.js"
import { classMerge } from "#ui/utils/classMerge.js"

export type ButtonVariant = keyof typeof buttonVariant
export const buttonVariant = {
  none: "none",
  outline: "outline",
  ghost: "ghost",
  link: "link",
  filled: "filled",
  subtle: "subtle",
  contrast: "contrast",
  filledYellow: "filledYellow",
  filledAmber: "filledAmber",
  filledOrange: "filledOrange",
  filledRed: "filledRed",
  filledGreen: "filledGreen",
  filledSky: "filledSky",
  filledBlue: "filledBlue",
  filledIndigo: "filledIndigo",
  filledGreenGradient: "filledGreenGradient",
  filledYellowGradient: "filledYellowGradient",
  filledAmberGradient: "filledAmberGradient",
  filledOrangeGradient: "filledOrangeGradient",
  filledRedGradient: "filledRedGradient",
  filledSkyGradient: "filledSkyGradient",
  filledBlueGradient: "filledBlueGradient",
  filledBlueGreenGradient: "filledBlueGreenGradient",
  filledIndigoGradient: "filledIndigoGradient",
  outlineRed: "outlineRed",
} as const

export type ButtonCvaProps = {
  variant?: ButtonVariant
}

const baseClasses = classArr(
  "inline-flex",
  "font-medium",
  "items-center justify-center",
  "rounded-md ring-offset-background",
  "focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
  "transition-colors",
  "group",
  "cursor-pointer",
)

const variantClasses = {
  none: "",
  outline: classArr(
    "bg-transparent dark:bg-transparent",
    "dark:text-slate-100",
    "hover:bg-slate-100",
    "border border-slate-200 dark:border-slate-700 dark:hover:bg-slate-900",
  ),
  ghost: classArr(
    "dark:text-slate-100 dark:hover:text-slate-100",
    "bg-transparent dark:bg-transparent",
    "data-[state=open]:bg-transparent dark:data-[state=open]:bg-transparent",
    "hover:bg-slate-100 dark:hover:bg-slate-800",
  ),
  link: classArr(
    "text-slate-900 dark:text-slate-100",
    "underline-offset-4 hover:underline ",
    "bg-transparent dark:bg-transparent",
    "hover:bg-transparent dark:hover:bg-transparent",
  ),
  filled: classArr("dark:text-slate-100", "bg-white dark:bg-black", "hover:bg-slate-50 dark:hover:bg-slate-900"),
  subtle: classArr(
    "text-slate-900 dark:text-slate-100",
    "bg-slate-100 dark:bg-slate-700",
    "hover:bg-slate-200 dark:hover:bg-slate-600",
  ),
  contrast: classArr(
    "text-white dark:text-slate-900 dark:hover:text-slate-900",
    "bg-slate-900 dark:bg-slate-50",
    "hover:bg-slate-700 dark:hover:bg-slate-300",
  ),
  filledYellow: classArr(
    "text-white",
    "bg-yellow-500 dark:bg-yellow-800 ",
    "hover:bg-yellow-700 dark:hover:bg-yellow-600",
    "focus:ring-yellow-400 dark:focus:ring-yellow-400",
  ),
  filledAmber: classArr(
    "text-white",
    "bg-amber-500 dark:bg-amber-800 ",
    "hover:bg-amber-700 dark:hover:bg-amber-600",
    "focus:ring-amber-400 dark:focus:ring-amber-400",
  ),
  filledOrange: classArr(
    "text-white",
    "bg-orange-500 dark:bg-orange-800 ",
    "hover:bg-orange-700 dark:hover:bg-orange-600",
    "focus:ring-orange-400 dark:focus:ring-orange-400",
  ),
  filledRed: classArr(
    "text-white",
    "bg-red-500 dark:bg-red-700",
    "hover:bg-red-600 dark:hover:bg-red-600",
    "focus:ring-red-400 dark:focus:ring-red-400",
  ),
  filledGreen: classArr(
    "text-white",
    "bg-green-500 hover:bg-green-700 dark:hover:bg-green-700",
    "focus:ring-green-400 dark:focus:ring-green-400",
  ),
  filledSky: classArr(
    "text-white",
    "bg-sky-500 hover:bg-sky-700 dark:hover:bg-sky-700",
    "focus:ring-sky-400 dark:focus:ring-sky-400",
  ),
  filledIndigo: classArr(
    "text-white",
    "bg-indigo-500 dark:bg-indigo-800 ",
    "hover:bg-indigo-700 dark:hover:bg-indigo-600",
    "focus:ring-indigo-400 dark:focus:ring-indigo-400",
  ),
  filledBlue: classArr(
    "text-white",
    "bg-blue-500 dark:bg-blue-800 ",
    "hover:bg-blue-700 dark:hover:bg-blue-600",
    "focus:ring-blue-400 dark:focus:ring-blue-400",
  ),
  filledGreenGradient: classArr(
    "text-white",
    "bg-gradient-to-r from-green-500 to-emerald-600",
    "hover:from-green-600 hover:to-emerald-700",
    "shadow-lg shadow-emerald-500/25 hover:shadow-emerald-500/40 transition-all",
    "focus:ring-emerald-400 dark:focus:ring-emerald-400",
  ),
  filledYellowGradient: classArr(
    "text-white",
    "bg-gradient-to-r from-yellow-400 to-yellow-700",
    "hover:from-yellow-500 hover:to-yellow-800",
    "shadow-lg shadow-yellow-500/25 hover:shadow-yellow-500/40 transition-all",
    "focus:ring-yellow-400 dark:focus:ring-yellow-400",
  ),
  filledAmberGradient: classArr(
    "text-white",
    "bg-gradient-to-r from-amber-400 to-amber-700",
    "hover:from-amber-500 hover:to-amber-800",
    "shadow-lg shadow-amber-500/25 hover:shadow-amber-500/40 transition-all",
    "focus:ring-amber-400 dark:focus:ring-amber-400",
  ),
  filledOrangeGradient: classArr(
    "text-white",
    "bg-gradient-to-r from-orange-400 to-orange-700",
    "hover:from-orange-500 hover:to-orange-800",
    "shadow-lg shadow-orange-500/25 hover:shadow-orange-500/40 transition-all",
    "focus:ring-orange-400 dark:focus:ring-orange-400",
  ),
  filledRedGradient: classArr(
    "text-white",
    "bg-gradient-to-r from-red-400 to-red-700",
    "hover:from-red-500 hover:to-red-800",
    "shadow-lg shadow-red-500/25 hover:shadow-red-500/40 transition-all",
    "focus:ring-red-400 dark:focus:ring-red-400",
  ),
  filledSkyGradient: classArr(
    "text-white",
    "bg-gradient-to-r from-sky-400 to-sky-700",
    "hover:from-sky-500 hover:to-sky-800",
    "shadow-lg shadow-sky-500/25 hover:shadow-sky-500/40 transition-all",
    "focus:ring-sky-400 dark:focus:ring-sky-400",
  ),
  filledBlueGradient: classArr(
    "text-white",
    "bg-gradient-to-r from-blue-400 to-blue-700",
    "hover:from-blue-500 hover:to-blue-800",
    "shadow-lg shadow-blue-500/25 hover:shadow-blue-500/40 transition-all",
    "focus:ring-blue-400 dark:focus:ring-blue-400",
  ),
  filledBlueGreenGradient: classArr(
    "text-white",
    "bg-gradient-to-r from-blue-600 to-emerald-500",
    "hover:from-blue-700 hover:to-emerald-600",
    "shadow-lg shadow-blue-500/25 hover:shadow-blue-500/40 transition-all",
    "focus:ring-blue-400 dark:focus:ring-blue-400",
  ),
  filledIndigoGradient: classArr(
    "text-white",
    "bg-gradient-to-r from-indigo-400 to-indigo-700",
    "hover:from-indigo-500 hover:to-indigo-800",
    "shadow-lg shadow-indigo-500/25 hover:shadow-indigo-500/40 transition-all",
    "focus:ring-indigo-400 dark:focus:ring-indigo-400",
  ),
  outlineRed: classArr(
    "text-red-500 dark:text-red-500",
    "border border-red-200 dark:border-red-700",
    "bg-transparent",
    "hover:bg-red-100 dark:hover:bg-red-950",
    "focus:ring-red-400 dark:focus:ring-red-400",
  ),
} as const satisfies Record<ButtonVariant, string>

const defaultSizeClasses = "py-2 px-3"

function buttonBase(variant: ButtonVariant, ...customClasses: (string | boolean | undefined | null | 0)[]) {
  return classMerge(baseClasses, variantClasses[variant], customClasses)
}

export function buttonCva1(variant: ButtonVariant, ...customClasses: (string | boolean | undefined | null | 0)[]) {
  return buttonCva2(variant, ...customClasses)
}

export function buttonCva2(
  variant: ButtonVariant = buttonVariant.ghost,
  ...customClasses: (string | boolean | undefined | null | 0)[]
) {
  return buttonBase(variant, defaultSizeClasses, ...customClasses)
}

export function buttonCvaIconOnly(
  // eslint-disable-next-line default-param-last -- optional variant kept first for existing callers
  variant: ButtonVariant = buttonVariant.ghost,
  isLoading: boolean | undefined,
  isDisabled: boolean | undefined,
  ...customClasses: (string | boolean | undefined | null | 0)[]
) {
  const classes = buttonBase(
    variant,
    classesButtonClickAnimation,
    "rounded-full p-2.5",
    (isDisabled || isLoading) && classesButtonDisabled,
    ...customClasses,
  )
  return classes
}
