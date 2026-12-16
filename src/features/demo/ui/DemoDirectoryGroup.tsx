import { ttc } from "../../../ui/i18n/model/ttc.js"
import type { DemoFixtureScenarioGroup } from "../demoFixtureScenarioGroupSchema.js"
import { DemoLinkSection } from "./DemoLinkSection.js"

export function DemoDirectoryGroup(props: { group: DemoFixtureScenarioGroup }) {
  return (
    <DemoLinkSection
      id={`demo-group-${props.group.key}`}
      links={props.group.scenarios.map((scenario) => ({
        detail: scenario.path.replace(/^\/demo/, ""),
        href: scenario.path,
        label: ttc(scenario.title),
      }))}
      title={ttc(props.group.title)}
    />
  )
}
