import { AuthenticatedButton } from "../../../ui/authenticated/AuthenticatedButton.js"
import { messageTranslate } from "../../../ui/i18n/model/messageTranslate.js"

export function AccountTileAction(props: {
  readonly disabled?: boolean
  readonly icon: string
  readonly label: string
  readonly onClick: () => void
  readonly title: string
  readonly tone?: "danger"
}) {
  return (
    <AuthenticatedButton
      aria-label={messageTranslate("account.tile.actionFor", { action: props.label, title: props.title })}
      disabled={props.disabled}
      icon={props.icon}
      onClick={props.onClick}
      variant={props.tone === "danger" ? "outlineRed" : "outline"}
    >
      {props.label}
    </AuthenticatedButton>
  )
}
