import { describe, expect, test } from "bun:test"

const sourceRead = async (path: string) => await Bun.file(new URL(path, import.meta.url)).text()

describe("demo landmark composition", () => {
  test("wraps the login directory in the demo page frame that supplies the single main", async () => {
    const source = await sourceRead("../../src/features/login/ui/LoginDemoApp.tsx")
    const frame = await sourceRead("../../src/features/demo/ui/DemoPageFrame.tsx")

    expect(source).toMatch(/<DemoPageFrame[^>]*>\s*<DemoLoginDirectory \/>\s*<\/DemoPageFrame>/)
    expect(source.match(/<main\b/g)).toBeNull()
    expect(frame.match(/<main\b/g)).toHaveLength(1)
  })

  test("keeps the existing single-main shells for login, account, and admin demos", async () => {
    for (const path of [
      "../../src/features/login/ui/LoginFrame.tsx",
      "../../src/features/login/ui/LoginUnavailableFrame.tsx",
      "../../src/features/account/ui/AccountDemoScreen.tsx",
      "../../src/ui/authenticated/AuthenticatedShellFrame.tsx",
    ]) {
      const source = await sourceRead(path)
      expect(source.match(/<main\b/g), path).toHaveLength(1)
    }
    // The admin demo renders its single main through the shared suite shell frame.
    const adminDemo = await sourceRead("../../src/features/admin/ui/AdminDemoApp.tsx")
    expect(adminDemo).toContain("<AuthenticatedShellFrame")
    expect(adminDemo.match(/<main\b/g)).toBeNull()
  })
})
