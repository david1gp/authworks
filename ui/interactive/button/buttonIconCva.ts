import { type ButtonVariant, buttonVariant } from "#ui/interactive/button/buttonCva.js"
import { classArr } from "#ui/utils/classArr.js"
import { classMerge } from "#ui/utils/classMerge.js"

const classesTextFillBlack = "text-black fill-black"
const classesTextFillWhite = "text-white fill-white"

const classesBlackWhite = classArr(classesTextFillBlack, "dark:text-white", "dark:fill-white")

const classesWhiteWhite = classArr(classesTextFillWhite, "dark:text-white", "dark:fill-white")

const baseClasses = classArr("size-6")

const buttonIconClasses = {
  none: "",
  outline: classesBlackWhite,
  ghost: classesBlackWhite,
  link: classesBlackWhite,
  filled: classesBlackWhite,
  subtle: classesBlackWhite,
  contrast: classArr(classesTextFillWhite, "dark:text-black dark:fill-black"),
  filledYellow: classArr(classesTextFillWhite, "dark:text-yellow-100 dark:fill-yellow-100"),
  filledOrange: classArr(classesTextFillWhite, "dark:text-orange-100 dark:fill-orange-100"),
  filledAmber: classArr(classesTextFillWhite, "dark:text-amber-100 dark:fill-amber-100"),
  filledRed: classArr(classesTextFillWhite, "dark:text-red-100 dark:fill-red-100"),

  filledGreen: classesWhiteWhite,
  filledBlue: classArr(classesTextFillWhite, "dark:text-blue-100 dark:fill-blue-100"),
  filledIndigo: classArr(classesTextFillWhite, "dark:text-indigo-100 dark:fill-indigo-100"),
  filledSky: classesWhiteWhite,
  filledGreenGradient: classesWhiteWhite,
  filledYellowGradient: classesWhiteWhite,
  filledAmberGradient: classesWhiteWhite,
  filledOrangeGradient: classesWhiteWhite,
  filledRedGradient: classesWhiteWhite,
  filledSkyGradient: classesWhiteWhite,
  filledBlueGradient: classesWhiteWhite,
  filledBlueGreenGradient: classesWhiteWhite,
  filledIndigoGradient: classesWhiteWhite,
  outlineRed: classArr("text-red-500 fill-red-500 dark:text-red-700 dark:fill-red-700"),
} as const satisfies Record<ButtonVariant, string>

export function buttonIconCva(
  variant: ButtonVariant = buttonVariant.ghost,
  ...customClasses: (string | boolean | undefined | null | 0 | 0n)[]
) {
  return classMerge(baseClasses, buttonIconClasses[variant], customClasses)
}
