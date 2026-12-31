import { createSignalObject } from "#ui/utils/createSignalObject.js"

export function authenticatedImageFallbackStateCreate(url: () => string) {
  const failedUrl = createSignalObject<string | undefined>(undefined)
  return {
    failed: () => url().length === 0 || failedUrl.get() === url(),
    onError: () => failedUrl.set(url()),
  }
}
