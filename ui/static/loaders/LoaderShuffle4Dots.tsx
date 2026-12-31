import { classMerge } from "#ui/utils/classMerge.js"
import type { MayHaveClass } from "#ui/utils/MayHaveClass.js"
import styles from "./LoaderShuffle4Dots.module.css"

export function LoaderShuffle4Dots(p: MayHaveClass) {
  return <div class={classMerge(p.class, styles.LoaderShuffle4Dots)} />
}
