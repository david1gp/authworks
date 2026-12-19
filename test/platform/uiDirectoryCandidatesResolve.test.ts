import { describe, expect, test } from "bun:test"
import { uiDirectoryCandidatesResolve } from "../../src/platform/http/uiDirectoryCandidatesResolve.js"

describe("uiDirectoryCandidatesResolve", () => {
  test("APP_ROOT wins over every other candidate", () => {
    expect(
      uiDirectoryCandidatesResolve({ appRoot: "/srv/app", cwd: "/home/u", moduleDirectory: "/$bunfs/root" }),
    ).toEqual(["/srv/app/dist/ui"])
  })

  test("inside a compiled .aot only the working directory is used", () => {
    expect(
      uiDirectoryCandidatesResolve({ appRoot: undefined, cwd: "/home/u/releases/r1", moduleDirectory: "/$bunfs/root" }),
    ).toEqual(["/home/u/releases/r1/dist/ui"])
  })

  test("a blank APP_ROOT is ignored", () => {
    expect(uiDirectoryCandidatesResolve({ appRoot: " ", cwd: "/c", moduleDirectory: "/$bunfs/root" })).toEqual([
      "/c/dist/ui",
    ])
  })

  test("on the JIT the module-relative paths come first, then the working directory", () => {
    expect(
      uiDirectoryCandidatesResolve({ appRoot: undefined, cwd: "/c", moduleDirectory: "/rel/dist/server" }),
    ).toEqual(["/rel/dist/ui", "/dist/ui", "/c/dist/ui"])
  })
})
