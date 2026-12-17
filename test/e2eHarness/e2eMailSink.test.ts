import { expect, test } from "bun:test"
import { e2eMailSinkBlockFind } from "../../e2e/harness/e2eMailSinkBlockFind.js"
import { e2eMailSinkLinkExtract } from "../../e2e/harness/e2eMailSinkLinkExtract.js"

// Shape written by `console.info("mail delivery disabled (dev)", { recipient, subject, text })` on Bun.
function mailBlockCreate(recipient: string, link: string): string {
  const text = JSON.stringify({ code: "token", url: link })
  return [
    "mail delivery disabled (dev) {",
    `  recipient: ${JSON.stringify(recipient)},`,
    `  subject: "Authworks signUpV1",`,
    `  text: ${JSON.stringify(text)},`,
    "}",
    "",
  ].join("\n")
}

test("the mail sink returns the newest mail block for the recipient", () => {
  const log = [
    mailBlockCreate("a@example.com", "http://login.localhost:5190/login/verify-email?token=old"),
    mailBlockCreate("b@example.com", "http://login.localhost:5190/login/verify-email?token=other"),
    mailBlockCreate("a@example.com", "http://login.localhost:5190/login/verify-email?token=new"),
  ].join("")
  const block = e2eMailSinkBlockFind(log, "a@example.com")
  expect(block).toContain("token=new")
  expect(block).not.toContain("token=other")
})

test("the mail sink ignores blocks for other recipients and reports a miss as undefined", () => {
  const log = mailBlockCreate("a@example.com", "http://login.localhost:5190/login/verify-email?token=x")
  expect(e2eMailSinkBlockFind(log, "missing@example.com")).toBeUndefined()
  expect(e2eMailSinkBlockFind("", "a@example.com")).toBeUndefined()
})

test("a mail link is extracted by path from the JSON body inside the console block", () => {
  const block = mailBlockCreate(
    "a@example.com",
    "http://login.localhost:5190/login/password/reset?realmId=r1&token=ab-c_D",
  )
  expect(e2eMailSinkLinkExtract(block, "/login/password/reset")).toBe(
    "http://login.localhost:5190/login/password/reset?realmId=r1&token=ab-c_D",
  )
  expect(e2eMailSinkLinkExtract(block, "/login/verify-email")).toBeUndefined()
})
