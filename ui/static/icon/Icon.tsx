import { classMerge } from "#ui/utils/classMerge.js"
import type { MayHaveClass } from "#ui/utils/MayHaveClass.js"

export interface IconProps extends MayHaveClass {
  path: string
  title?: string
  color?: string | null
}

/** Renders an SVG icon from an MDI path string. */
export function Icon(p: IconProps) {
  return (
    // biome-ignore lint/a11y/noSvgWithoutTitle: aria-hidden is set when no title is given (title is not rendered)
    <svg
      viewBox={"0 0 24 24"}
      aria-hidden={!p.title ? "true" : "false"}
      stroke-width={0.5}
      class={classMerge("size-6 shrink-0 align-middle fill-current", p.class)}
    >
      <path d={p.path} />
    </svg>
  )
}
