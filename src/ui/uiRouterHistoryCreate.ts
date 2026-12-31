import { browserHistory, type RouterHistory } from "@solidjs/router"

export function uiRouterHistoryCreate(): RouterHistory {
  const history = browserHistory()
  return {
    ...history,
    init(notify) {
      const historyDispose = history.init?.(notify)
      const searchReplaced = () => notify(history.get())
      window.addEventListener("authworks:url-search-replaced", searchReplaced)
      return () => {
        historyDispose?.()
        window.removeEventListener("authworks:url-search-replaced", searchReplaced)
      }
    },
  }
}
