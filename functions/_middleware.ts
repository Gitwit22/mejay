import {canonicalLinkHtml, canonicalUrlFor} from '../src/lib/seo'

type Env = {CANONICAL_ORIGIN?: string}

/**
 * Adds <link rel="canonical"> to every public page, pointing at mejay.us (or CANONICAL_ORIGIN),
 * so Google lists one address instead of treating mejay.us, mejayapp.com and mejay2.pages.dev
 * as duplicates. Nobody is redirected: people keep using whichever address they opened.
 *
 * Runs only for the paths public/_routes.json sends to functions. Anything that isn't a
 * successful HTML page for a public path (API responses, assets, errors) passes through
 * untouched, and so does the page if adding the tag fails.
 */
export const onRequest: PagesFunction<Env> = async ({request, env, next}) => {
  const response = await next()
  if (request.method !== 'GET' || response.status !== 200) return response
  if (!(response.headers.get('content-type') ?? '').includes('text/html')) return response
  try {
    const canonical = canonicalUrlFor(new URL(request.url).pathname, env.CANONICAL_ORIGIN)
    if (!canonical) return response
    return new HTMLRewriter()
      .on('link[rel="canonical"]', {element: (element) => { element.remove() }})
      .on('head', {element: (element) => { element.append(canonicalLinkHtml(canonical), {html: true}) }})
      .transform(response)
  } catch {
    return response
  }
}
