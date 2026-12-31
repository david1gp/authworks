import { type ComponentProps } from "@solidjs/web"
import type { Component } from "solid-js"
import { omit } from "solid-js"
import { classesDisabledModifier } from "#ui/classes/classesDisabledModifier.js"
import { classMerge } from "#ui/utils/classMerge.js"

export const Textarea: Component<ComponentProps<"textarea">> = (p) => {
  const rest = omit(p, "class")
  return (
    <textarea
      class={classMerge(
        "flex",
        "min-h-[80px] w-full",
        "bg-gray-50 dark:bg-gray-700",
        "rounded-md border border-input",
        "placeholder:text-muted-foreground",
        "px-3 py-2",
        "focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring focus-visible:ring-offset-2 ring-offset-background",
        classesDisabledModifier,
        p.class,
      )}
      {...rest}
    />
  )
}
