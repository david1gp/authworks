import { type JSX } from "@solidjs/web"

/** Sessions and applications share a row from `xl`; the longer activity log spans the full width below. */
export function AccountWorkspaceDevicesApplications(props: {
  readonly activity: JSX.Element
  readonly applications: JSX.Element
  readonly sessions: JSX.Element
}) {
  return (
    <div class="grid min-w-0 gap-3 xl:grid-cols-2 [&>*]:min-w-0">
      <div class="min-w-0">{props.sessions}</div>
      <div class="min-w-0">{props.applications}</div>
      <div class="min-w-0 xl:col-span-2">{props.activity}</div>
    </div>
  )
}
