import type { Element as JSXElement } from "solid-js"

export type TableColumnDef<T> = {
  id: string
  name: string
  title?: string
  data?: (data: T) => string | number
  cell: (data: T) => JSXElement
  headerClass?: string
  dataClass?: string
}

export function createTableColumnDef<T>(): TableColumnDef<T> {
  return {
    id: "",
    name: "",
    cell: (d: T) => "",
  }
}

export function tableFilterColumns<T>(columns: TableColumnDef<T>[], columnFilter: string[] | null | undefined) {
  if (!columnFilter) return columns
  return columns.filter((h) => columnFilter.includes(h.id))
}
export function tableFilterRows<T>(rows: T[], columns: TableColumnDef<T>[], filter: string | null | undefined) {
  if (!filter) return rows
  const result = rows.filter((d) => tableFilterRow(d, columns, filter))
  return result
}
function tableFilterRow<T>(row: T, columns: TableColumnDef<T>[], filter: string) {
  const found = columns.find((h) => (h.data ? tableFilterRowValue(h.data(row), filter) : false))
  return found !== undefined
}
function tableFilterRowValue(row: string | number, filter: string) {
  const m = row.toString().toLowerCase().includes(filter.toLowerCase())
  return m
}
