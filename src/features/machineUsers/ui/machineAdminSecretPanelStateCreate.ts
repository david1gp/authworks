import { createSignalObject } from "#ui/utils/createSignalObject.js"

export function machineAdminSecretPanelStateCreate(options: {
  readonly onAcknowledge: () => void
  readonly secret: () => string | undefined
  readonly writeText?: (value: string) => Promise<void>
}) {
  const copied = createSignalObject(false)
  const copyFailed = createSignalObject(false)

  const copy = async () => {
    const secret = options.secret()
    if (secret === undefined) return
    const writeText = options.writeText ?? ((value: string) => navigator.clipboard.writeText(value))
    try {
      await writeText(secret)
      copyFailed.set(false)
      copied.set(true)
    } catch {
      copyFailed.set(true)
    }
  }

  return {
    acknowledge: () => {
      copied.set(false)
      copyFailed.set(false)
      options.onAcknowledge()
    },
    copied: copied.get,
    copy: () => void copy(),
    copyFailed: copyFailed.get,
  }
}
