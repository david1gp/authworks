import { expect, type Page } from "@playwright/test"
import { e2eBrowserConsoleTest as test } from "./harness/e2eBrowserConsoleTest.js"

test("the email directory opens each fixture-backed renderer preview", async ({ page }) => {
  await page.goto("/demo/emails")

  await expect(page.getByRole("heading", { name: "Email previews", exact: true })).toBeVisible()
  for (const name of [
    "Email verification",
    "One-time password",
    "Password recovery",
    "Organization invitation",
    "Sign-in verification requested",
    "Sign-in verification completed",
    "Sign-in verification failed",
    "Impersonation started",
    "Impersonation ended",
  ]) {
    await expect(emailPreviewCard(page, name).getByRole("link", { name: "Open preview", exact: true })).toBeVisible()
  }

  await emailPreviewCard(page, "Email verification").getByRole("link", { name: "Open preview", exact: true }).click()
  await expect(page).toHaveURL(/\/demo\/emails\/verification$/)
  await expect(page.getByRole("heading", { name: "Email verification", exact: true })).toBeVisible()
  await expect(page.getByRole("heading", { name: "Text alternative", exact: true })).toBeVisible()
  await expect(page.getByText("member@example.test", { exact: true })).toBeVisible()

  const preview = page.getByTitle("Email verification — HTML preview")
  await expect(preview).toHaveAttribute("sandbox", "")
  await expect(preview).toHaveAttribute("referrerpolicy", "no-referrer")
  await expect(preview.contentFrame().getByRole("heading", { name: "Verify your email address" })).toBeVisible()

  for (const fixture of [
    { heading: "One-time password", id: "otp", renderedHeading: "Your sign-in code is 123456" },
    { heading: "Password recovery", id: "recovery", renderedHeading: "Reset your password" },
    {
      heading: "Organization invitation",
      id: "organization-invitation",
      renderedHeading: "Join Preview Organization",
    },
    {
      heading: "Sign-in verification requested",
      id: "security-requested",
      renderedHeading: "Sign-in verification requested",
    },
    {
      heading: "Sign-in verification completed",
      id: "security-verified",
      renderedHeading: "Sign-in verification completed",
    },
    {
      heading: "Sign-in verification failed",
      id: "security-failed",
      renderedHeading: "Sign-in verification failed",
    },
    {
      heading: "Impersonation started",
      id: "impersonation-started",
      renderedHeading: "Impersonation started",
    },
    {
      heading: "Impersonation ended",
      id: "impersonation-ended",
      renderedHeading: "Impersonation ended",
    },
  ]) {
    await page.goto(`/demo/emails/${fixture.id}`)
    await expect(page.getByRole("heading", { name: fixture.heading, exact: true })).toBeVisible()
    await expect(
      page.getByTitle(`${fixture.heading} — HTML preview`).contentFrame().getByRole("heading", {
        name: fixture.renderedHeading,
      }),
    ).toBeVisible()
    await expect(page.getByRole("heading", { name: "Text alternative", exact: true })).toBeVisible()
  }
})

test("email previews remain usable at a mobile viewport", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto("/demo/emails/organization-invitation")

  await expect(page.getByRole("heading", { name: "Organization invitation", exact: true })).toBeVisible()
  await expect(page.getByText("Preview Administrator invited you", { exact: false })).toBeVisible()
  await expect(page.getByTitle("Organization invitation — HTML preview")).toBeVisible()
})

/** One directory entry, identified by its exact preview title paragraph. */
function emailPreviewCard(page: Page, name: string) {
  return page
    .getByRole("main")
    .getByRole("listitem")
    .filter({ has: page.getByText(name, { exact: true }) })
}
