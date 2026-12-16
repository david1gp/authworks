import { For } from "solid-js"
import type { DemoFixtureScenarioGroup } from "../demoFixtureScenarioGroupSchema.js"
import { DemoDirectoryGroup } from "./DemoDirectoryGroup.js"

type DemoDirectoryProps = {
  groups: readonly DemoFixtureScenarioGroup[]
}

export function DemoDirectory(props: DemoDirectoryProps) {
  return (
    <div class="grid gap-5">
      <For each={props.groups}>{(group) => <DemoDirectoryGroup group={group} />}</For>
    </div>
  )
}
