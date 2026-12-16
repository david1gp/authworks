import { AuthenticatedButton } from "../../../ui/authenticated/AuthenticatedButton.js"

/** Labelled add/link/revoke-all action in the header of an opened tile area (`AccountPanel` `actions`). */
export function AccountAreaButton(props: {
  readonly disabled?: boolean
  readonly icon: string
  readonly label: string
  readonly onClick: () => void
  readonly tone?: "danger"
}) {
  return (
    <AuthenticatedButton
      disabled={props.disabled}
      icon={props.icon}
      onClick={props.onClick}
      size="sm"
      variant={props.tone === "danger" ? "outlineRed" : "outline"}
    >
      {props.label}
    </AuthenticatedButton>
  )
}
