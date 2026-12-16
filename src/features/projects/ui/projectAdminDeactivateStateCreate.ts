import { createSignalObject } from "#ui/utils/createSignalObject.js"

/** One pending deactivation: the row to switch off and the name shown in the confirmation. */
export type ProjectAdminDeactivateTarget = { readonly id: string; readonly name: string }

/**
 * View state for a "deactivate" confirmation: an icon button asks first (`request`), the shared confirm dialog
 * reads `target`, and `confirm` runs the lifecycle change that was handed in.
 */
export function projectAdminDeactivateStateCreate(options: { readonly onConfirm: (id: string) => void }) {
  const target = createSignalObject<ProjectAdminDeactivateTarget | undefined>(undefined)

  return {
    cancel: () => target.set(undefined),
    confirm: () => {
      const current = target.get()
      target.set(undefined)
      if (current !== undefined) options.onConfirm(current.id)
    },
    name: () => target.get()?.name ?? "",
    open: () => target.get() !== undefined,
    request: (id: string, name: string) => target.set({ id, name }),
  }
}

export type ProjectAdminDeactivateState = ReturnType<typeof projectAdminDeactivateStateCreate>
