import { existsSync } from "node:fs"
import { join } from "node:path"
import type { E2eTarget } from "./e2eTargetSchema.js"

export type E2eSuiteKind = "local" | "live"

export type E2eSuite = {
  readonly files: readonly string[]
  readonly kind: E2eSuiteKind
  readonly name: string
  readonly targets: readonly E2eTarget[]
}

type E2eSuiteRegistryListOptions = {
  readonly workflowExists?: (workflowName: string) => boolean
}

// "local" suites drive the vite UI on 127.0.0.1 with page.route mocks and in-process fixture servers. They never
// reach production, so they are registered for the local target only; production runs "live" suites.
const localSuites: readonly E2eSuite[] = [
  {
    files: [
      "e2e/e2eLocalApiGuard.spec.ts",
      "e2e/loginDemo.spec.ts",
      "e2e/loginParity.spec.ts",
      "e2e/loginProduction.spec.ts",
      "e2e/consentProduction.spec.ts",
    ],
    kind: "local",
    name: "login",
    targets: ["local"],
  },
  {
    files: ["e2e/accountDemo.spec.ts", "e2e/accountProfilePages.spec.ts", "e2e/accountAccessProduction.spec.ts"],
    kind: "local",
    name: "account",
    targets: ["local"],
  },
  {
    files: [
      "e2e/machineAdminDemo.spec.ts",
      "e2e/machineAdminProduction.spec.ts",
      "e2e/oidcAdminDemo.spec.ts",
      "e2e/oidcAdminProduction.spec.ts",
      "e2e/organizationAdminProduction.spec.ts",
      "e2e/teamsAdminProduction.spec.ts",
      "e2e/impersonationAdmin.spec.ts",
      "e2e/productionShells.spec.ts",
    ],
    kind: "local",
    name: "admin-local",
    targets: ["local"],
  },
  {
    files: [
      "e2e/task17Production.spec.ts",
      "e2e/task17CeremoniesProduction.spec.ts",
      "e2e/task17AdvancedProduction.spec.ts",
      "e2e/impersonationProduction.spec.ts",
    ],
    kind: "local",
    name: "task17-advanced",
    targets: ["local"],
  },
  {
    files: [
      "e2e/task19AccountLoginAccessibility.spec.ts",
      "e2e/task19LandmarkSweep.spec.ts",
      "e2e/demoHub.spec.ts",
      "e2e/emailPreview.spec.ts",
    ],
    kind: "local",
    name: "accessibility",
    targets: ["local"],
  },
]

const liveSuites: readonly E2eSuite[] = [
  {
    files: ["e2e/liveLogin.spec.ts"],
    kind: "live",
    name: "liveLogin",
    targets: ["local"],
  },
  {
    files: ["e2e/liveRegister.spec.ts", "e2e/livePasswordReset.spec.ts"],
    kind: "live",
    name: "liveRegistration",
    targets: ["local"],
  },
  {
    files: ["e2e/livePasswordChangeRequired.spec.ts", "e2e/liveEmailOtpMfa.spec.ts"],
    kind: "live",
    name: "liveLoginFlows",
    targets: ["local"],
  },
  {
    files: ["e2e/livePasskey.spec.ts"],
    kind: "live",
    name: "livePasskey",
    targets: ["local"],
  },
  {
    files: ["e2e/liveTotpMfa.spec.ts"],
    kind: "live",
    name: "liveTotpMfa",
    targets: ["local"],
  },
  {
    files: ["e2e/zitadelParityMfa.spec.ts"],
    kind: "live",
    name: "zitadelParityMfa",
    targets: ["local"],
  },
  {
    files: [
      "e2e/liveRegisterPasswordPolicy.spec.ts",
      "e2e/liveVerifyEmailResend.spec.ts",
      "e2e/livePasswordResetResend.spec.ts",
      "e2e/livePasswordLockout.spec.ts",
    ],
    kind: "live",
    name: "liveAuthHardening",
    targets: ["local"],
  },
  {
    files: ["e2e/zitadelParityPassword.spec.ts"],
    kind: "live",
    name: "zitadelParityPassword",
    targets: ["local"],
  },
  {
    files: ["e2e/liveOidcBrowser.spec.ts"],
    kind: "live",
    name: "liveOidcBrowser",
    targets: ["local"],
  },
  {
    files: ["e2e/liveRealmAdmin.spec.ts"],
    kind: "live",
    name: "liveRealmAdmin",
    targets: ["local"],
  },
  {
    files: ["e2e/liveOrgAdminUsers.spec.ts", "e2e/liveOrgAdminPolicy.spec.ts"],
    kind: "live",
    name: "liveOrgAdmin",
    targets: ["local"],
  },
  {
    files: ["e2e/liveAccount.spec.ts"],
    kind: "live",
    name: "liveAccount",
    targets: ["local"],
  },
  {
    files: ["e2e/liveMachineTeams.spec.ts"],
    kind: "live",
    name: "liveMachineTeams",
    targets: ["local"],
  },
  {
    files: ["e2e/liveActionErrors.spec.ts", "e2e/liveActionErrorsDiagnostics.spec.ts", "e2e/liveProjectRemove.spec.ts"],
    kind: "live",
    name: "liveActionErrors",
    targets: ["local"],
  },
  {
    files: ["e2e/productionAuthentication.spec.ts"],
    kind: "live",
    name: "productionAuthentication",
    targets: ["production", "local"],
  },
  {
    files: ["e2e/productionAccountRegression.spec.ts"],
    kind: "live",
    name: "productionAccountRegression",
    targets: ["production", "local"],
  },
]

type E2eWorkflowSuite = {
  readonly name: string
  readonly targets: readonly E2eTarget[]
}

const workflowSuites: readonly E2eWorkflowSuite[] = [
  { name: "adminOrgOwner", targets: ["production", "local"] },
  { name: "adminMemberDenied", targets: ["production", "local"] },
  { name: "adminOrgAdminLimits", targets: ["production", "local"] },
  { name: "adminRealmAdministrator", targets: ["production", "local"] },
  { name: "adminInvitations", targets: ["local"] },
]

function e2eWorkflowDirectoryExists(workflowName: string): boolean {
  try {
    return existsSync(join("e2e", "workflows", workflowName))
  } catch {
    return false
  }
}

export function e2eSuiteRegistryList(options: E2eSuiteRegistryListOptions = {}): E2eSuite[] {
  const workflowExists = options.workflowExists ?? e2eWorkflowDirectoryExists
  const workflows: E2eSuite[] = workflowSuites.flatMap((suite) => {
    if (!workflowExists(suite.name)) return []
    return [
      {
        files: [`e2e/workflows/${suite.name}/${suite.name}.spec.ts`],
        kind: "live" as const,
        name: suite.name,
        targets: suite.targets,
      },
    ]
  })
  return [...localSuites, ...liveSuites, ...workflows]
}
