import { useLocation } from "@solidjs/router"
import { createMemo } from "solid-js"
import { messageTranslate } from "../../../ui/i18n/model/messageTranslate.js"
import { demoAdminMachineSecret } from "../../demo/demoAdminMachineSecret.js"
import { demoAdminMachineUsers } from "../../demo/demoAdminMachineUsers.js"
import { demoAdminScenarioGroups } from "../../demo/demoAdminScenarioGroups.js"
import { demoFixtureScenarioHrefBuild } from "../../demo/demoFixtureScenarioHrefBuild.js"
import { demoFixtureScenarioSelect } from "../../demo/demoFixtureScenarioSelect.js"
import { demoFixtureStateSelect } from "../../demo/demoFixtureStateSelect.js"
import { demoAdminScenarioMessageKeyGet } from "../../demo/public/demoAdminScenarioMessageKeyGet.js"
import { demoFixtureStateLabel } from "../../demo/public/demoFixtureStateLabel.js"
import { machineAdminDemoAdapterCreate } from "./machineAdminDemoAdapterCreate.js"
import { machineAdminDemoIssuedSecretSeedSelect } from "./machineAdminDemoIssuedSecretSeedSelect.js"
import type { MachineAdminScreen } from "./machineAdminScreenSchema.js"
import { machineAdminScreenStateCreate } from "./machineAdminScreenStateCreate.js"
import { machineAdminSecretAcknowledgementStore } from "./machineAdminSecretAcknowledgementStore.js"

export function machineAdminDemoStateCreate(options: {
  readonly machineUserId: () => string | undefined
  readonly screen: () => MachineAdminScreen
}) {
  const location = useLocation()
  const scenario = () =>
    demoFixtureScenarioSelect(location.pathname, demoAdminScenarioGroups) ??
    demoAdminScenarioGroups.flatMap((group) => group.scenarios).find((item) => item.key === options.screen())
  const fixtureState = createMemo(() => demoFixtureStateSelect(location.search, scenario()?.states ?? ["success"]))

  const selectedMachineUserId = () =>
    options.screen() === "machine-credentials"
      ? (new URLSearchParams(location.search).get("machineUserId") ?? options.machineUserId())
      : options.machineUserId()

  const issuedSecretSeed = () => {
    if (fixtureState() !== "one-time") return undefined
    const seeded = machineAdminDemoIssuedSecretSeedSelect({
      machineUserId: selectedMachineUserId(),
      machineUsers: demoAdminMachineUsers,
      secret: demoAdminMachineSecret,
    })
    if (seeded === undefined) return undefined
    const marker = machineAdminSecretAcknowledgementStore.markerBuild(seeded.machineUserId, seeded.kind)
    return machineAdminSecretAcknowledgementStore.acknowledged(marker) ? undefined : seeded
  }

  const screenState = machineAdminScreenStateCreate({
    adapter: machineAdminDemoAdapterCreate(fixtureState),
    basePath: "/demo/admin",
    issuedSecretSeed,
    machineUserId: options.machineUserId,
    now: () => Date.now(),
    onIssuedSecretAcknowledge: (issued) =>
      machineAdminSecretAcknowledgementStore.acknowledge(
        machineAdminSecretAcknowledgementStore.markerBuild(issued.machineUserId, issued.kind),
      ),
    reloadKey: fixtureState,
    screen: options.screen,
  })

  const scenarioMessage = (kind: "description" | "title") => {
    const key = scenario()?.key
    return key === undefined ? undefined : demoAdminScenarioMessageKeyGet(key, kind)
  }

  return {
    ...screenState,
    fixtureState,
    scenarioDescription: () => {
      const key = scenarioMessage("description")
      return key === undefined ? messageTranslate("demo.admin.eyebrow") : messageTranslate(key)
    },
    scenarioTitle: () => {
      const key = scenarioMessage("title")
      return key === undefined ? messageTranslate("admin.machine.users.title") : messageTranslate(key)
    },
    stateOptions: () =>
      (scenario()?.states ?? ["success"]).map((state) => ({
        href: demoFixtureScenarioHrefBuild(location.pathname, state),
        label: demoFixtureStateLabel(state),
        selected: state === fixtureState(),
      })),
  }
}
