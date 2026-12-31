import { classArr } from "#ui/utils/classArr.js"

export const classesGridCols2ContentFr = "grid grid-cols-[max-content_1fr]"
export const classesGridCols3MaxMinFr = "grid grid-cols-[max-content_min-content_1fr]"

export const classesGridCols2lg = classArr("grid grid-cols-1", "lg:grid-cols-2")

export const classesGridCols2xl = classArr("grid grid-cols-1", "xl:grid-cols-2")
export const classesGridCols2xl3 = classArr(classesGridCols2xl, "2xl:grid-cols-4", "3xl:grid-cols-6")

export const classesGridCols3lg = classArr("grid grid-cols-1", "md:grid-cols-2", "lg:grid-cols-3")

export const classesGridCols3xl = classArr("grid grid-cols-1", "md:grid-cols-2", "xl:grid-cols-3")
export const classesGridCols3xl3 = classArr(classesGridCols3xl, "2xl:grid-cols-6", "3xl:grid-cols-9")

export const classesGridCols4xl = classArr("grid grid-cols-1", "sm:grid-cols-2", "md:grid-cols-2", "xl:grid-cols-4")
export const classesGridCols4xl3 = classArr(classesGridCols4xl, "2xl:grid-cols-8", "3xl:grid-cols-12")

export const classesGridCols5xl = classArr(
  "grid grid-cols-1",
  "sm:grid-cols-2",
  "md:grid-cols-3",
  "lg:grid-cols-4",
  "xl:grid-cols-5",
)
export const classesGridCols5xl3 = classArr(classesGridCols5xl, "2xl:grid-cols-10", "3xl:grid-cols-15")

export const classesGridCols6xl = classArr("grid grid-cols-2", "sm:grid-cols-3", "md:grid-cols-4", "xl:grid-cols-6")
export const classesGridCols6xl3 = classArr(classesGridCols6xl, "2xl:grid-cols-12", "3xl:grid-cols-18")

export const classesGridCols8xl = classArr(
  "grid grid-cols-3",
  "sm:grid-cols-4",
  "md:grid-cols-5",
  "lg:grid-cols-6",
  "xl:grid-cols-8",
)
export const classesGridCols8xl3 = classArr(classesGridCols8xl, "2xl:grid-cols-16", "3xl:grid-cols-24")

export function classesGridColsByCharacterLength(chars: number): string {
  if (chars < 16) return classesGridCols8xl
  if (chars < 20) return classesGridCols6xl
  if (chars < 32) return classesGridCols4xl
  if (chars < 40) return classesGridCols3xl
  return classesGridCols2xl
}

export function classesGridColsByCharacterLengthMaxLgDialog(chars: number): string {
  if (chars < 20) return "grid " + "grid-cols-2 " + "sm:grid-cols-3 " + "md:grid-cols-4 " + "lg:grid-cols-5 "
  if (chars < 40) return "grid " + "grid-cols-1 " + "md:grid-cols-2 "
  return "grid " + "grid-cols-1 "
}
