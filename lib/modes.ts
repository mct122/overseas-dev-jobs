// Which analysis runs in the detail (Claude or the free demo summary), asked
// for once per page load and only when a detail is first shown.
export type AnalysisMode = 'claude' | 'demo'

let pending: Promise<AnalysisMode> | null = null

export function fetchAnalysisMode(): Promise<AnalysisMode> {
  pending ??= fetch('/api/config')
    .then((r) => r.json())
    .then((c: { analysis?: string }) => (c.analysis === 'claude' ? 'claude' : 'demo'))
    // Unknown: treat as live, so nothing is sent to Claude without a click.
    .catch((): AnalysisMode => 'claude')
  return pending
}
