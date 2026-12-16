import { For } from "solid-js"
import { messageTranslate } from "../../../ui/i18n/model/messageTranslate.js"
import { ttc } from "../../../ui/i18n/model/ttc.js"
import { emailPreviewFixtures } from "../../email/fixtures/emailPreviewFixtures.js"
import { demoAdminScenarioGroups } from "../demoAdminScenarioGroups.js"
import { demoConsentScenarioGroups } from "../demoConsentScenarioGroups.js"
import { demoLoginScenarioGroups } from "../demoLoginScenarioGroups.js"
import { type DemoLink, DemoLinkSection } from "./DemoLinkSection.js"
import { DemoPageFrame } from "./DemoPageFrame.js"

type DemoHubSection = { id: string; header: () => string; links: () => readonly DemoLink[] }

const demoHubSections: readonly DemoHubSection[] = [
  {
    id: "login",
    header: () => messageTranslate("demo.nav.login"),
    links: () =>
      demoLoginScenarioGroups.flatMap((group) =>
        group.scenarios.map((scenario) => ({ href: scenario.path, label: ttc(scenario.title) })),
      ),
  },
  {
    id: "account",
    header: () => messageTranslate("demo.nav.account"),
    links: () => [
      { href: "/demo/account", label: messageTranslate("shell.nav.account") },
      { href: "/demo/invitations", label: messageTranslate("demo.account.scenario.invitations.title") },
      { href: "/demo/invitations/accept", label: messageTranslate("demo.account.scenario.invitation.title") },
    ],
  },
  {
    id: "admin",
    header: () => messageTranslate("demo.nav.admin"),
    links: () =>
      demoAdminScenarioGroups.flatMap((group) =>
        group.scenarios.map((scenario) => ({ href: scenario.path, label: ttc(scenario.title) })),
      ),
  },
  {
    id: "consent",
    header: () => messageTranslate("shell.nav.applicationConsent"),
    links: () =>
      demoConsentScenarioGroups.flatMap((group) =>
        group.scenarios.map((scenario) => ({ href: scenario.path, label: ttc(scenario.title) })),
      ),
  },
  {
    id: "emails",
    header: () => messageTranslate("email.directory.title"),
    links: () =>
      emailPreviewFixtures.map((fixture) => ({
        href: `/demo/emails/${fixture.id}`,
        label: messageTranslate(fixture.titleKey),
      })),
  },
]

export function DemoHub() {
  return (
    <DemoPageFrame>
      <For each={demoHubSections}>
        {(section) => (
          <DemoLinkSection id={`demo-hub-${section.id}`} links={section.links()} title={section.header()} />
        )}
      </For>
    </DemoPageFrame>
  )
}
