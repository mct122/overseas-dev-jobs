// Offline ranking metrics for the labelled evaluation set
// (tests/fixtures/ranking-eval.json, rules in docs/ranking-eval.md).

export type Labelled = { id: string; score: number; relevant: boolean }

/** Highest score first; ties broken by id so the order is stable. */
export function rank<T extends Labelled>(items: T[]): T[] {
  return [...items].sort((a, b) => b.score - a.score || a.id.localeCompare(b.id))
}

/** Share of the top k that are relevant. */
export function precisionAt(ranked: Labelled[], k: number): number {
  const top = ranked.slice(0, k)
  return top.length ? top.filter((x) => x.relevant).length / k : 0
}

/** NDCG@k with binary relevance (apply = 1, skip = 0). */
export function ndcgAt(ranked: Labelled[], k: number): number {
  const dcg = (rels: boolean[]) => rels.slice(0, k).reduce((sum, rel, i) => sum + (rel ? 1 / Math.log2(i + 2) : 0), 0)
  const ideal = dcg(ranked.map((x) => x.relevant).sort((a, b) => Number(b) - Number(a)))
  return ideal === 0 ? 0 : dcg(ranked.map((x) => x.relevant)) / ideal
}

/** Share of items where "score >= threshold" agrees with the label. */
export function accuracyAt(items: Labelled[], threshold: number): number {
  return items.length ? items.filter((x) => x.score >= threshold === x.relevant).length / items.length : 0
}
