import { createSignalObject } from "#ui/utils/createSignalObject.js"

export type ConfirmRequest = {
  readonly acceptLabel?: string
  readonly message: string
  readonly title?: string
}

type PendingConfirmation = ConfirmRequest & { readonly settle: (confirmed: boolean) => void }

export function confirmStateCreate() {
  const pending = createSignalObject<PendingConfirmation | undefined>(undefined)
  let current: PendingConfirmation | undefined

  const settle = (confirmed: boolean) => {
    const request = current
    if (request === undefined) return
    current = undefined
    pending.set(undefined)
    request.settle(confirmed)
  }

  return {
    accept: () => settle(true),
    cancel: () => settle(false),
    acceptLabel: () => pending.get()?.acceptLabel,
    confirm: (request: ConfirmRequest | string) =>
      new Promise<boolean>((resolve) => {
        settle(false)
        current = { ...(typeof request === "string" ? { message: request } : request), settle: resolve }
        pending.set(current)
      }),
    dispose: () => settle(false),
    message: () => pending.get()?.message,
    open: () => pending.get() !== undefined,
    title: () => pending.get()?.title,
  }
}

export type ConfirmState = ReturnType<typeof confirmStateCreate>
