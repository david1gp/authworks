import { classMerge } from "#ui/utils/classMerge.js"
import type { MayHaveClass } from "#ui/utils/MayHaveClass.js"
import styles from "./LoaderSpin4Square.module.css"

export function LoaderSpin4Square(p: MayHaveClass) {
  return <div class={classMerge(p.class, styles.LoaderSpin4Square)} />
}
