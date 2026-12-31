import { languageApply } from "./languageApply.js"
import { languageResolve } from "./languageResolve.js"

export async function languageInitialize(browserWindow: Window): Promise<void> {
  let storage: Storage | undefined
  try {
    storage = browserWindow.localStorage
  } catch {}

  const tags =
    browserWindow.navigator.languages.length > 0
      ? browserWindow.navigator.languages
      : [browserWindow.navigator.language]
  await languageApply(languageResolve(storage, tags), browserWindow)
}
