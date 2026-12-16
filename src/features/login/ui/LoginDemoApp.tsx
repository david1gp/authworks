import { Show } from "solid-js"
import { messageTranslate } from "../../../ui/i18n/model/messageTranslate.js"
import { DemoLoginDirectory } from "../../demo/ui/DemoLoginDirectory.js"
import { DemoPageFrame } from "../../demo/ui/DemoPageFrame.js"
import { LoginDemoAdapter } from "./LoginDemoAdapter.js"
import { loginDemoAppStateCreate } from "./loginDemoAppStateCreate.js"

export function LoginDemoApp() {
  const state = loginDemoAppStateCreate()
  return (
    <Show
      when={!state.isDirectory()}
      fallback={
        <DemoPageFrame title={messageTranslate("demo.nav.login")}>
          <DemoLoginDirectory />
        </DemoPageFrame>
      }
    >
      <LoginDemoAdapter state={state.demo} />
    </Show>
  )
}
