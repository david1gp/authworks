import { describe, expect, test } from "bun:test"
import { productionRouteContractMap } from "../../../ui/production/productionRouteContractMap.js"
import {
  adminDemoRealmAdministratorsHref,
  adminProductionRealmAdministratorsHref,
} from "./adminRealmAdministratorsHref.js"

describe("realm home administrators link", () => {
  test("production link points at the registered realm administrators route", () => {
    const screens = Object.values(productionRouteContractMap).flatMap(
      (route): readonly { readonly key: string; readonly path: string }[] => ("screens" in route ? route.screens : []),
    )
    const screen = screens.find((entry) => entry.key === "realm-administrators")

    expect(screen?.path).toBe(adminProductionRealmAdministratorsHref)
    expect(adminProductionRealmAdministratorsHref).toBe("/realm/administrators")
  })

  test("production link does not repeat the realm segment", () => {
    expect(adminProductionRealmAdministratorsHref.split("/realm").length - 1).toBe(1)
  })

  test("demo link keeps its own mount prefix", () => {
    expect(adminDemoRealmAdministratorsHref).toBe("/demo/admin/realm/administrators")
  })
})
