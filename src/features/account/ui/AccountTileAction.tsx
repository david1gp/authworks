import { AuthenticatedButton } from "../../../ui/authenticated/AuthenticatedButton.js"
import { messageTranslate } from "../../../ui/i18n/model/messageTranslate.js"

/**
 * The one action button of a summary tile that opens an existing dialog or runs an action directly (Edit, Add,
 * Change password, Generate new codes, Download export, Delete account). The accessible name adds the tile
 * title so repeated labels such as "Edit" stay distinguishable.
 */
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
