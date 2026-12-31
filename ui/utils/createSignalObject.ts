import { type Accessor, createSignal, type Setter } from "solid-js"

export type SetterSimplified<T> = (t: T) => void

export type SignalObject<T> = { get: Accessor<T>; set: SetterSimplified<T> }

export function createSignalObject<T>(v: T): SignalObject<T> {
  const [get, set] = typeof v === "function" ? createSignal<T>(() => v) : createSignal<T>(v as Exclude<T, Function>)
  const setValue = set as Setter<T>
  return {
    get,
    set: (value) => {
      if (typeof value === "function") setValue(() => value)
      else setValue(value as Exclude<T, Function>)
    },
  }
}
