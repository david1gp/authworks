import { LoginScreenView } from "./LoginScreenView.js"
import type { loginDemoStateCreate } from "./loginDemoStateCreate.js"

export function LoginDemoAdapter(props: { readonly state: ReturnType<typeof loginDemoStateCreate> }) {
  return <LoginScreenView state={props.state.page} />
}
