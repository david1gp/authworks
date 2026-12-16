import { messageTranslate } from "../../../ui/i18n/model/messageTranslate.js"
import type { OrganizationMe } from "../../organizations/public/organizationMeSchema.js"
import { accountAccessBoundaryStateGet } from "./accountAccessBoundaryStateGet.js"
import type { AccountAccessStatus } from "./accountAccessStatusSchema.js"

export function accountOrganizationAccessViewStateCreate(inputs: {
  readonly activeOrganizationId?: () => string | undefined
  readonly effectiveAccessError: () => string | undefined
  readonly effectiveAccessStatus: () => AccountAccessStatus
  readonly organizationError: () => string | undefined
  readonly organizationStatus: () => AccountAccessStatus
  readonly organizations: () => readonly OrganizationMe[]
}) {
  const effectiveAccessBoundary = () =>
    accountAccessBoundaryStateGet(inputs.effectiveAccessStatus(), {
      emptyDetail: messageTranslate("account.access.effectiveEmpty"),
      error: inputs.effectiveAccessError(),
    })
  const organizationBoundary = () =>
    accountAccessBoundaryStateGet(inputs.organizationStatus(), {
      emptyDetail: messageTranslate("account.access.organizationEmpty"),
      error: inputs.organizationError(),
    })
  const organizationSummary = () => {
    if (inputs.organizationStatus() === "loading") return messageTranslate("common.loading")
    if (inputs.organizationStatus() === "error") return messageTranslate("account.access.error")
    return messageTranslate(
      inputs.organizations().length === 1 ? "account.access.organizationCountOne" : "account.access.organizationCount",
      { count: inputs.organizations().length },
    )
  }
  /** `2 organizations · Acme Corp (active)`: the count and the active (or only) organization. */
  const organizationFacts = () => {
    const summary = organizationSummary()
    const organizations = inputs.organizations()
    if (inputs.organizationStatus() !== "ready") return [summary]
    const shown =
      organizations.length > 1
        ? organizations.find((item) => item.organization.id === inputs.activeOrganizationId?.())
        : organizations[0]
    if (shown === undefined) return [summary]
    return [
      summary,
      organizations.length > 1
        ? messageTranslate("account.facts.organizationActive", { name: shown.organization.name })
        : shown.organization.name,
    ]
  }
  return {
    effectiveAccessBoundary,
    organizationBoundary,
    organizationFacts,
    organizationSummary,
  }
}
