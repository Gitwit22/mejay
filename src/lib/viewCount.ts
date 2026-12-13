/** "1 view" / "1,234 views"; null when there is nothing worth showing yet (no views, or no count sent). */
export function formatViewCount(views: number | null | undefined): string | null {
  if (typeof views !== 'number' || !Number.isFinite(views) || views <= 0) return null
  return `${views.toLocaleString('en-US')} ${views === 1 ? 'view' : 'views'}`
}
