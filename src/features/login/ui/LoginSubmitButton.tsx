import { ButtonIcon } from "#ui/interactive/button/ButtonIcon.jsx"
import type { ButtonVariant } from "#ui/interactive/button/buttonCva.js"
import { messageTranslate } from "../../../ui/i18n/model/messageTranslate.js"
import { loginPrimaryButtonClass } from "./loginPrimaryButtonClass.js"

export function LoginSubmitButton(props: {
  readonly label: string
  readonly icon: string
  readonly onClick?: () => void
  readonly disabled?: boolean
  readonly pendingLabel?: string
  readonly pending: boolean
  readonly type?: "button" | "submit"
  readonly buttonClass?: string
  readonly buttonVariant?: ButtonVariant
}) {
  return (
    <ButtonIcon
      aria-busy={props.pending ? "true" : undefined}
      class={props.buttonClass ?? loginPrimaryButtonClass}
      disabled={props.pending || props.disabled === true}
      icon={props.icon}
      onClick={props.onClick}
      type={props.type ?? "submit"}
      variant={props.buttonVariant ?? "none"}
    >
      {props.pending ? (props.pendingLabel ?? messageTranslate("login.common.working")) : props.label}
    </ButtonIcon>
  )
}
