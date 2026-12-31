import { AuthenticatedButton } from "../../../ui/authenticated/AuthenticatedButton.js"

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
