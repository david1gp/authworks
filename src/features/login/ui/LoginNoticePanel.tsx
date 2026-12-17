import { mdiAlertCircleOutline } from "@adaptive-ds/mdi/mdiAlertCircleOutline.js"
import { mdiCheckCircleOutline } from "@adaptive-ds/mdi/mdiCheckCircleOutline.js"
import { mdiEmailFastOutline } from "@adaptive-ds/mdi/mdiEmailFastOutline.js"
import { Show } from "solid-js"
import { Button } from "#ui/interactive/button/Button.jsx"
import { Icon } from "#ui/static/icon/Icon.jsx"
import { LoginPanelHeader } from "./LoginPanelHeader.js"
import { loginPrimaryButtonClass } from "./loginPrimaryButtonClass.js"

const noticeIcons = {
  error: mdiAlertCircleOutline,
  pending: mdiEmailFastOutline,
  success: mdiCheckCircleOutline,
} as const

/** Terminal login outcome such as recovery sent, reset complete, signed out, or unavailable. */
export function LoginNoticePanel(props: {
  readonly actionLabel?: string
  readonly description: string
  readonly kind: keyof typeof noticeIcons
  readonly onAction?: () => void
  readonly title: string
  readonly headingRegister?: (element: HTMLHeadingElement) => void
}) {
  return (
    <section>
      <span
        class={`mb-3 grid size-10 place-items-center rounded-control ${
          props.kind === "error" ? "bg-danger/10 text-danger" : "bg-accent/10 text-accent"
        }`}
      >
        <Icon path={noticeIcons[props.kind]} />
      </span>
      <div role={props.kind === "error" ? "alert" : "status"}>
        <LoginPanelHeader description={props.description} headingRegister={props.headingRegister} title={props.title} />
      </div>
      <Show when={props.onAction !== undefined && props.actionLabel !== undefined}>
        <Button class={`mt-4 ${loginPrimaryButtonClass}`} onClick={props.onAction} type="button" variant="none">
          {props.actionLabel}
        </Button>
      </Show>
    </section>
  )
}
