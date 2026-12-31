import { mdiAlertBoxOutline } from "@adaptive-ds/mdi/mdiAlertBoxOutline.js"
import { Icon } from "#ui/static/icon/Icon.jsx"
import { classMerge } from "#ui/utils/classMerge.js"
import type { HasTitle } from "#ui/utils/HasTitle.js"
import type { MayHaveChildren } from "#ui/utils/MayHaveChildren.js"
import type { MayHaveClass } from "#ui/utils/MayHaveClass.js"
import type { MayHaveIcon } from "#ui/utils/MayHaveIcon.js"
import type { MayHaveSubtitle } from "#ui/utils/MayHaveSubtitle.js"

export interface ErrorPageProps extends HasTitle, MayHaveSubtitle, MayHaveIcon, MayHaveClass, MayHaveChildren {}

export function ErrorPage(p: ErrorPageProps) {
  return (
    <div class={classMerge("flex flex-row items-center justify-center", "my-25", p.class)}>
      <div
        class={classMerge("max-w-md w-full", "bg-white dark:bg-gray-800", "rounded-lg shadow-md", "p-8 text-center")}
      >
        <Icon
          path={p.icon ?? mdiAlertBoxOutline}
          class={classMerge("w-16 h-16 mx-auto", "fill-red-500", p.iconClass)}
        />
        <h1 class={classMerge("text-2xl font-bold", "text-gray-800 dark:text-white", "mt-4", p.titleClass)}>
          {p.title}
        </h1>
        {p.subtitle && (
          <p class={classMerge("text-gray-600 dark:text-gray-300", "mt-2", p.subtitleClass)}>{p.subtitle}</p>
        )}
        {p.children}
      </div>
    </div>
  )
}
