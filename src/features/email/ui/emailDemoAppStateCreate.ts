import { useLocation } from "@solidjs/router"
import { createMemo } from "solid-js"
import { emailPreviewFixtures } from "../fixtures/emailPreviewFixtures.js"

export function emailDemoAppStateCreate() {
  const location = useLocation()

  const fixture = createMemo(() => {
    const pathname = location.pathname
    if (pathname === "/demo/emails" || pathname === "/demo/emails/") return undefined
    const id = pathname.replace(/^\/demo\/emails\/?/, "").replace(/\/$/, "")
    return emailPreviewFixtures.find((candidate) => candidate.id === id)
  })

  return {
    fixture,
    isDirectory: () => location.pathname === "/demo/emails" || location.pathname === "/demo/emails/",
  }
}
