export function MachineAdminScopeList(props: { readonly empty?: string; readonly scopes: readonly string[] }) {
  return (
    <span class="block min-w-0 break-all font-mono text-xs text-muted-foreground">
      {props.scopes.length === 0 ? (props.empty ?? "—") : props.scopes.join(", ")}
    </span>
  )
}
