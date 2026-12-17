import { expect, type Page } from "@playwright/test"

type LiveOrgAdminUserCreateInput = {
  readonly email: string
  readonly firstName: string
  readonly lastName: string
  readonly userName: string
}

/** The organization admin users page and the user profile page, driven as an administrator would. */
export function liveOrgAdminUserScreen(page: Page, organizationSlug: string) {
  const confirmation = page.getByRole("alertdialog")
  const confirmContinue = async (): Promise<void> => {
    await expect(confirmation).toBeVisible()
    await confirmation.getByRole("button", { name: "Continue", exact: true }).click()
    await expect(confirmation).toBeHidden({ timeout: 15_000 })
  }
  const menuAction = async (name: string): Promise<void> => {
    await page.getByRole("button", { name: "More actions", exact: true }).first().click()
    await page.getByRole("menuitem", { name, exact: true }).click()
  }
  return {
    /** Creates a human user through the create-user dialog and returns its id from the profile link. */
    create: async (input: LiveOrgAdminUserCreateInput): Promise<string> => {
      await page.goto(`/orgs/${organizationSlug}/users`)
      await page.getByRole("button", { name: "Create user", exact: true }).click()
      const dialog = page.getByRole("dialog", { name: "Create user" })
      await expect(dialog).toBeVisible()
      await dialog.getByLabel("Username", { exact: true }).fill(input.userName)
      await dialog.getByLabel("Email address", { exact: true }).fill(input.email)
      await dialog.getByLabel("First name", { exact: true }).fill(input.firstName)
      await dialog.getByLabel("Last name", { exact: true }).fill(input.lastName)
      await dialog.getByRole("button", { name: "Create", exact: true }).click()
      const created = dialog.getByRole("link", { name: `${input.userName} was created.` })
      await expect(created).toBeVisible()
      const href = await created.getAttribute("href")
      const userId = href?.split("/").pop()
      if (userId === undefined || userId.length === 0) throw new Error("liveOrgAdminUserScreen: no profile link.")
      return userId
    },
    open: async (userId: string): Promise<void> => {
      await page.goto(`/orgs/${organizationSlug}/users/${encodeURIComponent(userId)}`)
      await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible()
    },
    expectState: async (state: "Active" | "Deleted" | "Inactive" | "Initial" | "Locked" | "Suspended") => {
      // The state chip sits in the page header next to the title.
      await expect(page.locator("main").getByText(state, { exact: true }).first()).toBeVisible()
    },
    setPassword: async (password: string): Promise<void> => {
      await menuAction("Set password")
      const dialog = page.getByRole("dialog", { name: "Set a new password" })
      await expect(dialog).toBeVisible()
      await dialog.getByLabel("New password", { exact: true }).fill(password)
      await dialog.getByLabel("Confirm the new password", { exact: true }).fill(password)
      await dialog.getByRole("button", { name: "Set password", exact: true }).click()
      await expect(dialog).toBeHidden({ timeout: 15_000 })
    },
    /** Submits a password the realm policy refuses and expects the server's rule message in the dialog. */
    setPasswordExpectRejected: async (password: string, messages: readonly string[]): Promise<void> => {
      await menuAction("Set password")
      const dialog = page.getByRole("dialog", { name: "Set a new password" })
      await expect(dialog).toBeVisible()
      await dialog.getByLabel("New password", { exact: true }).fill(password)
      await dialog.getByLabel("Confirm the new password", { exact: true }).fill(password)
      await dialog.getByRole("button", { name: "Set password", exact: true }).click()
      for (const message of messages) await expect(dialog.getByRole("alert")).toContainText(message)
      await expect(dialog).toBeVisible()
      await page.keyboard.press("Escape")
      await expect(dialog).toBeHidden()
    },
    markEmailVerified: async (): Promise<void> => {
      await menuAction("Mark email verified (override)")
      await confirmContinue()
    },
    activate: async (action: "Reactivate user" | "Unlock user"): Promise<void> => {
      await menuAction(action)
      await confirmContinue()
    },
    deactivate: async (): Promise<void> => {
      await page.getByRole("button", { name: "Deactivate user", exact: true }).click()
      await confirmContinue()
    },
    suspend: async (): Promise<void> => {
      await page.getByRole("button", { name: "Suspend user", exact: true }).click()
      await confirmContinue()
    },
    remove: async (userName: string): Promise<void> => {
      await page.getByRole("button", { name: "Delete this user", exact: true }).click()
      const dialog = page.getByRole("dialog", { name: "Delete this user" })
      await expect(dialog).toBeVisible()
      await dialog.getByLabel("Username", { exact: true }).fill(userName)
      await dialog.getByRole("button", { name: "Delete this user", exact: true }).click()
    },
  }
}
