/** Attribution required by the Adzuna API terms on every listing we show. */
export function AdzunaBadge({ label }: { label?: string }) {
  return (
    <a
      href="https://www.adzuna.ca"
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex min-h-[24px] min-w-[116px] items-center gap-1 rounded-full border border-current/40 px-2.5 text-xs hover:border-current"
      data-testid="adzuna-attribution"
    >
      {label ? <span>{label}</span> : null}
      <span className="font-extrabold">Adzuna</span>
    </a>
  )
}
