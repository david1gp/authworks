import type { OrganizationMeListResponse } from "../../features/organizations/public/organizationMeListResponseSchema.js"
import type { SessionResponse } from "../../features/sessions/public/sessionResponseSchema.js"
import type { UserCurrentResponse } from "../../features/users/public/userCurrentResponseSchema.js"

/** The reads the bootstrap resolved for one page load. An absent kind was not read (or failed). */
export type ProductionBootstrapHandoffValues = {
  readonly memberships?: OrganizationMeListResponse | undefined
  readonly session?: SessionResponse | undefined
  readonly user?: UserCurrentResponse | undefined
}

export type ProductionBootstrapHandoffKind = keyof ProductionBootstrapHandoffValues

export type ProductionBootstrapHandoffKey = {
  readonly realmId: string
  readonly userId?: string | undefined
}

type Primed = {
  readonly expiresAt: number
  readonly realmId: string
  readonly userId: string | undefined
  readonly values: ProductionBootstrapHandoffValues
}

/**
 * Keeps the reads the bootstrap already made, so the first page reads of the same load use them instead of
 * requesting the same data again. A value is served only for the realm it was read in, and user-scoped kinds
 * only for the same user. Values expire `windowMs` after priming, and are never served once cleared.
 *
 * The value is not consumed by the first reader: one page can mount several readers of the same data (for
 * example the shell banner and the admin realm home), and each of them should see the bootstrap value.
 */
export function productionBootstrapHandoffCreate(options: { readonly now: () => number; readonly windowMs: number }): {
  readonly clear: () => void
  readonly prime: (entry: {
    readonly realmId: string
    readonly userId?: string | undefined
    readonly values: ProductionBootstrapHandoffValues
  }) => void
  readonly take: <K extends ProductionBootstrapHandoffKind>(
    kind: K,
    key: ProductionBootstrapHandoffKey,
  ) => ProductionBootstrapHandoffValues[K]
} {
  let primed: Primed | undefined

  return {
    clear: () => {
      primed = undefined
    },
    prime: (entry) => {
      primed = {
        expiresAt: options.now() + options.windowMs,
        realmId: entry.realmId,
        userId: entry.userId,
        values: entry.values,
      }
    },
    take: (kind, key) => {
      const current = primed
      if (current === undefined) return undefined
      if (current.expiresAt <= options.now()) {
        primed = undefined
        return undefined
      }
      if (current.realmId !== key.realmId) return undefined
      if (kind !== "session" && (key.userId === undefined || key.userId !== current.userId)) return undefined
      return current.values[kind]
    },
  }
}
