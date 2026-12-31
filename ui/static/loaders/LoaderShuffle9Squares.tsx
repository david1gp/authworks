import { classMerge } from "#ui/utils/classMerge.js"
import type { MayHaveClass } from "#ui/utils/MayHaveClass.js"
import styles from "./LoaderShuffle9Squares.module.css"

export function LoaderShuffle9Squares(p: MayHaveClass) {
  return <div class={classMerge(p.class, styles.LoaderShuffle9Squares)} />
}
