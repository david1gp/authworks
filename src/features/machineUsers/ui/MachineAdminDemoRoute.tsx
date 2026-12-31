import { useParams } from "@solidjs/router"
import { MachineAdminDemoAdapter } from "./MachineAdminDemoAdapter.js"
import type { MachineAdminScreen } from "./machineAdminScreenSchema.js"

export function MachineAdminDemoRoute(props: { readonly screen: MachineAdminScreen }) {
  const params = useParams<{ machineUserId?: string }>()
  return <MachineAdminDemoAdapter machineUserId={params.machineUserId} screen={props.screen} />
}
