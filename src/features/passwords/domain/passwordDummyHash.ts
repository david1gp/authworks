import { scryptSync } from "node:crypto"

function passwordDummyHashCreate(): string {
  const salt = Buffer.alloc(16)
  const hash = Buffer.from(
    scryptSync("password-dummy-value", salt, 32, { maxmem: 32 * 1024 * 1024, N: 16_384, p: 1, r: 8 }),
  )
  return `scrypt$16384$8$1$${salt.toString("base64url")}$${hash.toString("base64url")}`
}

export const passwordDummyHash = passwordDummyHashCreate()
