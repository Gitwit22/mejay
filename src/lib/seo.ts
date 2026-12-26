/**
 * Search-engine helpers for the Cloudflare Pages functions (canonical links and the sitemap).
 *
 * The same site answers on mejay.us, mejayapp.com and mejay2.pages.dev. Without a canonical
 * link Google treats them as duplicates and picks one on its own, which is why searches can
 * miss mejay.us. Every public page therefore names one address as its canonical one.
 *
 * Kept free of app imports and browser APIs so the Pages functions can bundle it and it can be
 * unit tested.
 */

/** The address search engines should list. Pages can override it with the CANONICAL_ORIGIN variable. */
export const DEFAULT_CANONICAL_ORIGIN = 'https://mejay.us'

/** Public pages with a fixed address, in the order the sitemap lists them. */
export const STATIC_PUBLIC_PATHS = ['/', '/stories', '/about', '/pricing', '/contact', '/terms', '/privacy'] as const

/** Pages under these prefixes are public, one item each (an artist, a story, a release). */
const PUBLIC_ITEM_PREFIXES = ['/artist/', '/stories/', '/app/store/'] as const

const STATIC_PATH_SET = new Set<string>(STATIC_PUBLIC_PATHS)

export function canonicalOrigin(configured?: string | null): string {
  const value = (configured ?? '').trim().replace(/\/+$/, '')
  return /^https:\/\/[a-z0-9.-]+$/i.test(value) ? value.toLowerCase() : DEFAULT_CANONICAL_ORIGIN
}

/**
 * The canonical URL for a public page, or null for anything that is not a public page
 * (the app, sign-in, download and checkout pages, the API). Query strings and a trailing
 * slash are dropped so each page has exactly one address.
 */
export function canonicalUrlFor(pathname: string, configuredOrigin?: string | null): string | null {
  const path = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname
  const isItem = PUBLIC_ITEM_PREFIXES.some((prefix) => {
    if (!path.startsWith(prefix)) return false
    const rest = path.slice(prefix.length)
    return rest.length > 0 && !rest.includes('/')
  })
  if (!STATIC_PATH_SET.has(path) && !isItem) return null
  return `${canonicalOrigin(configuredOrigin)}${path}`
}

export function canonicalLinkHtml(url: string): string {
  return `<link rel="canonical" href="${escapeMarkup(url)}" />`
}

export type SitemapEntry = {path: string; lastModified?: string | null}

function escapeMarkup(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;')
}

/** YYYY-MM-DD for a valid date, otherwise null (the sitemap then leaves lastmod out). */
function sitemapDate(value: string | null | undefined): string | null {
  if (!value) return null
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? null : date.toISOString().slice(0, 10)
}

/** A sitemap.xml document. Paths are deduplicated, and the first occurrence wins. */
export function buildSitemapXml(entries: SitemapEntry[], configuredOrigin?: string | null): string {
  const origin = canonicalOrigin(configuredOrigin)
  const seen = new Set<string>()
  const urls: string[] = []
  for (const entry of entries) {
    if (!entry.path.startsWith('/') || seen.has(entry.path)) continue
    seen.add(entry.path)
    const lastModified = sitemapDate(entry.lastModified)
    urls.push(`  <url><loc>${escapeMarkup(`${origin}${entry.path}`)}</loc>${lastModified ? `<lastmod>${lastModified}</lastmod>` : ''}</url>`)
  }
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>\n`
}

/** The fields of GET /api/store/releases items that the sitemap needs. */
export type SitemapRelease = {
  id?: unknown
  availability?: unknown
  artist_slug?: unknown
  published_at?: unknown
}

/** The fields of GET /api/stories items that the sitemap needs. */
export type SitemapStory = {slug?: unknown; publishedAt?: unknown}

const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/
const RELEASE_ID = /^[A-Za-z0-9_-]{1,80}$/

function text(value: unknown): string | null {
  return typeof value === 'string' && value.length > 0 ? value : null
}

/**
 * Sitemap entries for the public catalog and stories. Artists are listed only from releases
 * that are out (an artist page with only pre-orders may not be public yet), and anything with
 * a malformed id or slug is skipped rather than published as a broken link.
 */
export function sitemapEntries(releases: SitemapRelease[], stories: SitemapStory[]): SitemapEntry[] {
  const entries: SitemapEntry[] = STATIC_PUBLIC_PATHS.map((path) => ({path}))
  for (const story of stories) {
    const slug = text(story.slug)
    if (slug && SLUG.test(slug)) entries.push({path: `/stories/${slug}`, lastModified: text(story.publishedAt)})
  }
  for (const release of releases) {
    const artistSlug = text(release.artist_slug)
    if (release.availability === 'available' && artistSlug && SLUG.test(artistSlug)) entries.push({path: `/artist/${artistSlug}`})
  }
  for (const release of releases) {
    const id = text(release.id)
    if (id && RELEASE_ID.test(id)) entries.push({path: `/app/store/${encodeURIComponent(id)}`, lastModified: text(release.published_at)})
  }
  return entries
}
