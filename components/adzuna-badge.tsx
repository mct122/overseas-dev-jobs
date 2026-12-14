/** Attribution required by the Adzuna API terms on every listing we show. */
export function AdzunaBadge({ label }: { label?: string }) {
  return (
    <a
      href="https://www.adzuna.ca"
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex min-h-[23px] min-w-[116px] items-center gap-1 rounded border border-line px-2 text-xs text-soft hover:border-accent hover:text-fg"
      data-testid="adzuna-attribution"
    >
      {label ? <span>{label}</span> : null}
      <span className="font-semibold text-fg">Adzuna</span>
    </a>
  )
}
