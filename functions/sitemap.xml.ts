import {buildSitemapXml, sitemapEntries, type SitemapRelease, type SitemapStory} from '../src/lib/seo'
import {fetchPublicData, type PreviewEnv} from './_lib/share-preview'

type Env = PreviewEnv & {CANONICAL_ORIGIN?: string}

/** The stories API returns at most this many per page; more pages than this are not listed. */
const STORY_PAGE_SIZE = 24
const MAX_STORY_PAGES = 20

async function publishedStories(env: Env): Promise<{stories: SitemapStory[]; complete: boolean}> {
  const stories: SitemapStory[] = []
  for (let page = 0; page < MAX_STORY_PAGES; page += 1) {
    const data = await fetchPublicData<{items?: SitemapStory[]; total?: number}>(
      env, `/api/stories?limit=${STORY_PAGE_SIZE}&offset=${page * STORY_PAGE_SIZE}`)
    if (!data || !Array.isArray(data.items)) return {stories, complete: false}
    stories.push(...data.items)
    if (data.items.length < STORY_PAGE_SIZE || stories.length >= Number(data.total ?? 0)) break
  }
  return {stories, complete: true}
}

/**
 * /sitemap.xml for search engines: the fixed public pages, every published story, the artists
 * with music out, and every release the store lists. If the API is slow or down the fixed pages
 * are still listed, and the shorter cache time picks the rest up soon after.
 */
export const onRequest: PagesFunction<Env> = async ({env}) => {
  const [releases, {stories, complete}] = await Promise.all([
    fetchPublicData<SitemapRelease[]>(env, '/api/store/releases'),
    publishedStories(env),
  ])
  const xml = buildSitemapXml(sitemapEntries(Array.isArray(releases) ? releases : [], stories), env.CANONICAL_ORIGIN)
  return new Response(xml, {
    status: 200,
    headers: {
      'content-type': 'application/xml; charset=utf-8',
      'cache-control': `public, max-age=${releases && complete ? 3600 : 300}`,
    },
  })
}
