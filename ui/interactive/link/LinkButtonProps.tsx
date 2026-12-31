import { type ComponentProps } from "@solidjs/web"
import type { ButtonCvaProps } from "#ui/interactive/button/buttonCva.js"
import type { MayHaveIsLoading } from "#ui/utils/MayHaveIsLoading.js"

export interface ButtonAnchorProps extends ComponentProps<"a">, ButtonCvaProps, MayHaveIsLoading {
  newTab?: boolean
  icon?: string
  iconRight?: string
  iconClass?: string
}
