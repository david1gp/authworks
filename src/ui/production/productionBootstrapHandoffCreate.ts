import type { OrganizationMeListResponse } from "../../features/organizations/public/organizationMeListResponseSchema.js"
import type { SessionResponse } from "../../features/sessions/public/sessionResponseSchema.js"
import type { UserCurrentResponse } from "../../features/users/public/userCurrentResponseSchema.js"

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
