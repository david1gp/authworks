import { expect, test } from "bun:test"
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"

test("e2e run --fresh leaves the checkpoint of a run that holds the lock untouched", async () => {
  const stateDir = mkdtempSync(join(tmpdir(), "authworks-e2e-fresh-lock-"))
  mkdirSync(join(stateDir, "local"), { recursive: true })
  const checkpointPath = join(stateDir, "local", "checkpoint.json")
  const checkpoint = `${JSON.stringify({
    baseUrl: "http://login.localhost:5190",
    completedSteps: [],
    completedSuites: ["login"],
    entities: [],
    runId: "202603040506-abcdef",
    startedAt: new Date().toISOString(),
    target: "local",
    values: {},
    version: 1,
  })}\n`
  writeFileSync(checkpointPath, checkpoint)
  // The test process itself is the live lock owner.
  writeFileSync(
    join(stateDir, "local", "run.lock"),
    `${JSON.stringify({ pid: process.pid, startedAt: new Date().toISOString() })}\n`,
  )
  const child = Bun.spawn(["bun", "scripts/e2eRun.ts", "--target", "local", "--fresh"], {
    env: { ...process.env, AUTHWORKS_E2E_STATE_DIR: stateDir },
    stderr: "pipe",
    stdout: "pipe",
  })
  const exitCode = await child.exited
  const stderr = await new Response(child.stderr).text()
  expect(exitCode).toBe(2)
  expect(stderr).toContain("already in progress")
  expect(readFileSync(checkpointPath, "utf8")).toBe(checkpoint)
  expect(readFileSync(join(stateDir, "local", "run.lock"), "utf8")).toContain(String(process.pid))
})
