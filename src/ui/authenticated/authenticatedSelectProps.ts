import { type JSX } from "@solidjs/web"
import type { SignalObject } from "#ui/utils/createSignalObject.js"

export interface AuthenticatedSelectProps extends JSX.AriaAttributes {
  valueSignal: SignalObject<string>
  getOptions: () => string[]
  valueText?: (value: string) => string
  class?: string
  id?: string
  disabled?: boolean
}
