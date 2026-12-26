import {describe, expect, it} from 'vitest'
import {buildSitemapXml, canonicalLinkHtml, canonicalOrigin, canonicalUrlFor, sitemapEntries} from './seo'

describe('canonicalUrlFor', () => {
  it('points every public page at mejay.us, whichever domain served it', () => {
    expect(canonicalUrlFor('/')).toBe('https://mejay.us/')
    expect(canonicalUrlFor('/stories')).toBe('https://mejay.us/stories')
    expect(canonicalUrlFor('/about')).toBe('https://mejay.us/about')
    expect(canonicalUrlFor('/artist/john-blaze')).toBe('https://mejay.us/artist/john-blaze')
    expect(canonicalUrlFor('/stories/first-story')).toBe('https://mejay.us/stories/first-story')
    expect(canonicalUrlFor('/app/store/rel_123')).toBe('https://mejay.us/app/store/rel_123')
  })

  it('drops a trailing slash so each page has one address', () => {
    expect(canonicalUrlFor('/about/')).toBe('https://mejay.us/about')
    expect(canonicalUrlFor('/artist/john-blaze/')).toBe('https://mejay.us/artist/john-blaze')
  })

  it('gives private and app pages no canonical link', () => {
    for (const path of ['/login', '/download', '/purchase/complete', '/artist-preview/abc', '/app', '/app/store',
      '/app/store/', '/app/purchased', '/app/marketplace-admin/stories/1', '/artist/', '/artist/a/b', '/api/store/releases']) {
      expect(canonicalUrlFor(path)).toBeNull()
    }
  })

  it('uses a configured https origin and ignores anything else', () => {
    expect(canonicalUrlFor('/', 'https://www.mejay.us/')).toBe('https://www.mejay.us/')
    expect(canonicalOrigin('http://mejay.us')).toBe('https://mejay.us')
    expect(canonicalOrigin('https://mejay.us/path')).toBe('https://mejay.us')
    expect(canonicalOrigin('')).toBe('https://mejay.us')
    expect(canonicalOrigin(undefined)).toBe('https://mejay.us')
  })

  it('escapes the URL in the link tag', () => {
    expect(canonicalLinkHtml('https://mejay.us/a"b')).toBe('<link rel="canonical" href="https://mejay.us/a&quot;b" />')
  })
})

describe('sitemap', () => {
  const releases = [
    {id: 'rel_live', availability: 'available', artist_slug: 'john-blaze', published_at: '2026-11-02T15:30:00.000Z'},
    {id: 'rel_second', availability: 'available', artist_slug: 'john-blaze', published_at: null},
    {id: 'rel_pre', availability: 'preorder', artist_slug: 'new-artist', published_at: null},
    {id: 'bad id/../x', availability: 'available', artist_slug: 'Bad Slug'},
  ]
  const stories = [{slug: 'first-story', publishedAt: '2026-12-01T10:00:00.000Z'}, {slug: '../nope', publishedAt: null}]

  it('lists the fixed pages, stories, artists with music out, and store releases', () => {
    const paths = sitemapEntries(releases, stories).map((entry) => entry.path)
    expect(paths).toEqual([
      '/', '/stories', '/about', '/pricing', '/contact', '/terms', '/privacy',
      '/stories/first-story',
      '/artist/john-blaze', '/artist/john-blaze',
      '/app/store/rel_live', '/app/store/rel_second', '/app/store/rel_pre',
    ])
  })

  it('still lists the fixed pages when the API returned nothing', () => {
    expect(sitemapEntries([], []).map((entry) => entry.path)).toEqual(['/', '/stories', '/about', '/pricing', '/contact', '/terms', '/privacy'])
  })

  it('writes valid sitemap XML on the canonical domain, without duplicates', () => {
    const xml = buildSitemapXml(sitemapEntries(releases, stories))
    expect(xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">')).toBe(true)
    expect(xml).toContain('<url><loc>https://mejay.us/</loc></url>')
    expect(xml).toContain('<url><loc>https://mejay.us/stories/first-story</loc><lastmod>2026-12-01</lastmod></url>')
    expect(xml).toContain('<url><loc>https://mejay.us/app/store/rel_live</loc><lastmod>2026-11-02</lastmod></url>')
    expect(xml.match(/artist\/john-blaze/g)).toHaveLength(1)
    expect(xml).not.toContain('new-artist')
    expect(xml).not.toContain('nope')
    expect(xml).not.toContain('Bad Slug')
    expect(new DOMParser().parseFromString(xml, 'application/xml').querySelector('parsererror')).toBeNull()
  })

  it('escapes special characters and skips bad dates', () => {
    const xml = buildSitemapXml([{path: '/a&b', lastModified: 'not a date'}])
    expect(xml).toContain('<loc>https://mejay.us/a&amp;b</loc></url>')
  })
})
