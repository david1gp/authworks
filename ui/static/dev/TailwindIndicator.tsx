import { isProdEnv } from "#ui/env/isProdEnv.js"
import { classMerge } from "#ui/utils/classMerge.js"

export function TailwindIndicator() {
  if (isProdEnv()) return null

  return (
    <div
      class={classMerge(
        "fixed bottom-1 left-1 z-50",
        "flex size-6 items-center justify-center",
        "rounded-full p-3",
        "font-mono font-bold text-sm",
        "bg-zinc-100 dark:bg-zinc-900",
        "select-none print:hidden",
      )}
    >
      <div class="block sm:hidden">xs</div>
      <div class="hidden sm:block md:hidden lg:hidden xl:hidden 2xl:hidden 3xl:hidden">sm</div>
      <div class="hidden md:block lg:hidden xl:hidden 2xl:hidden 3xl:hidden">md</div>
      <div class="hidden lg:block xl:hidden 2xl:hidden 3xl:hidden">lg</div>
      <div class="hidden xl:block 2xl:hidden 3xl:hidden">xl</div>
      <div class="hidden 2xl:block 3xl:hidden">2xl</div>
      <div class="hidden 3xl:block">3xl</div>
    </div>
  )
}
