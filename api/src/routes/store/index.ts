import {MarketplaceError} from '../../marketplace/service'
import {previewByteLimit, resolvePreviewRange, StoreService} from '../../marketplace/store-service'
import {ArtistProfileService} from '../../marketplace/artist-profile-service'
import type {PrivateBucket} from '../../services/r2'
import {getShareImage} from '../../services/share-image'
import {getSessionUserId, readJson} from '../_auth'
import {applyRateLimit, getClientIp} from '../_security'

type Context = {
  request: Request
  env: {DB?: ConstructorParameters<typeof StoreService>[0]; DOWNLOADS?: PrivateBucket; SESSION_PEPPER?: string}
  params?: Record<string, string | undefined>
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store'},
  })
}

function marketplaceError(error: unknown): Response {
  if (error instanceof MarketplaceError) {
    return json({ok: false, error: error.code, message: error.message}, error.status)
  }
  console.error('[store] public catalog request failed', error)
  return json({ok: false, error: 'server_error'}, 500)
}

export async function listCatalog(context: Context): Promise<Response> {
  if (!context.env.DB) return json({ok: false, error: 'db_not_configured'}, 500)
  try {
    return json({ok: true, data: await new StoreService(context.env.DB).listCatalog()})
  } catch (error) {
    return marketplaceError(error)
  }
}

export async function getPublicArtist(context: Context): Promise<Response> {
  if (!context.env.DB) return json({ok: false, error: 'db_not_configured'}, 500)
  const slug = context.params?.slug?.trim().toLowerCase()
  if (!slug || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug) || slug.length > 80) return json({ok: false, error: 'not_found'}, 404)
  try {
    return json({ok: true, data: await new ArtistProfileService(context.env.DB as never).getPublicArtist(slug)})
  } catch (error) {
    return marketplaceError(error)
  }
}

export async function getCatalogRelease(context: Context): Promise<Response> {
  if (!context.env.DB) return json({ok: false, error: 'db_not_configured'}, 500)
  const releaseId = context.params?.releaseId?.trim()
  if (!releaseId) return json({ok: false, error: 'missing_parameter'}, 400)
  try {
    return json({ok: true, data: await new StoreService(context.env.DB).getRelease(releaseId)})
  } catch (error) {
    return marketplaceError(error)
  }
}

export async function getCatalogAsset(context: Context): Promise<Response> {
  if (!context.env.DB) return json({ok: false, error: 'db_not_configured'}, 500)
  if (!context.env.DOWNLOADS) return json({ok: false, error: 'storage_unavailable'}, 503)
  const assetId = context.params?.assetId?.trim()
  if (!assetId) return json({ok: false, error: 'missing_parameter'}, 400)
  try {
    const asset = await new StoreService(context.env.DB).getAsset(assetId)
    if (!asset.mimeType.startsWith('audio/')) {
      const object = await context.env.DOWNLOADS.getExact(asset.storageKey)
      if (!object) return json({ok: false, error: 'not_found'}, 404)
      return new Response(object.body, {
        status: 200,
        headers: {
          'content-type': asset.mimeType,
          'cache-control': 'private, max-age=300',
          'content-disposition': 'inline',
          ...(object.contentLength ? {'content-length': String(object.contentLength)} : {}),
        },
      })
    }

    // Audio is only ever a MeJay-made preview clip (5 to 30 seconds) (getAsset refuses masters), so the
    // whole small file is served, with byte ranges for players that seek.
    if (asset.kind === 'audio_preview') {
      const requestedRange = context.request.headers.get('range')
      const range = requestedRange && /^bytes=\d*-\d*$/.test(requestedRange) ? requestedRange : undefined
      const clip = await context.env.DOWNLOADS.getExact(asset.storageKey, range)
      if (!clip) return json({ok: false, error: 'not_found'}, 404)
      return new Response(clip.body, {
        status: clip.contentRange ? 206 : 200,
        headers: {
          'content-type': asset.mimeType,
          'cache-control': 'public, max-age=300',
          'content-disposition': 'inline',
          'accept-ranges': 'bytes',
          ...(clip.contentLength !== undefined ? {'content-length': String(clip.contentLength)} : {}),
          ...(clip.contentRange ? {'content-range': clip.contentRange} : {}),
        },
      })
    }

    // Legacy master-window serving; unreachable now that getAsset only returns preview clips for audio.
    const limit = previewByteLimit(asset.byteSize, asset.durationMs)
    const range = resolvePreviewRange(context.request.headers.get('range'), limit)
    if (!range) {
      return new Response(null, {status: 416, headers: {'content-range': `bytes */${limit}`}})
    }
    const object = await context.env.DOWNLOADS.getExact(asset.storageKey, `bytes=${range.start}-${range.end}`)
    if (!object) return json({ok: false, error: 'not_found'}, 404)
    return new Response(object.body, {
      status: 206,
      headers: {
        'content-type': asset.mimeType,
        'cache-control': 'private, no-store, max-age=0',
        'content-disposition': 'inline',
        'content-length': String(range.end - range.start + 1),
        'content-range': `bytes ${range.start}-${range.end}/${limit}`,
        'accept-ranges': 'bytes',
      },
    })
  } catch (error) {
    return marketplaceError(error)
  }
}

/**
 * A preview-sized JPEG (at most 1200px) of a public catalog image, for link-preview cards
 * (og:image). Same visibility rules as getCatalogAsset; audio is never served here. If the small
 * copy can't be made, the original image is served exactly as getCatalogAsset would.
 */
export async function getCatalogShareImage(context: Context): Promise<Response> {
  if (!context.env.DB) return json({ok: false, error: 'db_not_configured'}, 500)
  if (!context.env.DOWNLOADS) return json({ok: false, error: 'storage_unavailable'}, 503)
  const assetId = context.params?.assetId?.trim()
  if (!assetId) return json({ok: false, error: 'missing_parameter'}, 400)
  try {
    const asset = await new StoreService(context.env.DB).getAsset(assetId)
    if (!asset.mimeType.startsWith('image/')) return json({ok: false, error: 'not_found'}, 404)
    const image = await getShareImage(context.env.DOWNLOADS, asset.storageKey)
    if (!image) return getCatalogAsset(context)
    return new Response(new Uint8Array(image), {
      status: 200,
      headers: {
        'content-type': 'image/jpeg',
        'cache-control': 'private, max-age=300',
        'content-disposition': 'inline',
        'content-length': String(image.byteLength),
      },
    })
  } catch (error) {
    return marketplaceError(error)
  }
}

/**
 * Counts a visitor opening a release's page (the view count shown on artist pages). One view per
 * visitor per release every 30 minutes, and at most 300 counted views per visitor per hour, so
 * refreshing or replaying requests can't inflate it. Unlisted releases 404 before any rate-limit
 * row is written. Link-preview crawlers never call this; it's sent by the page itself.
 */
export async function recordCatalogReleaseView(context: Context): Promise<Response> {
  if (!context.env.DB) return json({ok: false, error: 'db_not_configured'}, 500)
  const releaseId = context.params?.releaseId?.trim() ?? ''
  if (!/^[A-Za-z0-9-]{1,128}$/.test(releaseId)) return json({ok: false, error: 'not_found', message: 'Catalog release was not found'}, 404)
  try {
    const store = new StoreService(context.env.DB)
    const current = await store.releaseViewCount(releaseId)
    const ip = getClientIp(context.request)
    const perRelease = await applyRateLimit({db: context.env.DB, key: ip, purpose: 'release_view', kind: releaseId, maxPerWindow: 1, windowSeconds: 30 * 60, lockoutMs: 30 * 60 * 1000})
    const overall = perRelease.ok
      ? await applyRateLimit({db: context.env.DB, key: ip, purpose: 'release_view', kind: '*', maxPerWindow: 300, windowSeconds: 60 * 60})
      : {ok: false}
    if (!perRelease.ok || !overall.ok) return json({ok: true, data: {counted: false, views: current}})
    return json({ok: true, data: {counted: true, views: await store.recordReleaseView(releaseId)}}, 201)
  } catch (error) {
    return marketplaceError(error)
  }
}

export async function recordCatalogPreview(context: Context): Promise<Response> {
  if (!context.env.DB) return json({ok: false, error: 'db_not_configured'}, 500)
  const body = await readJson(context.request) as {assetId?: unknown}
  const assetId = typeof body.assetId === 'string' ? body.assetId.trim() : ''
  if (!assetId) return json({ok: false, error: 'invalid_request'}, 400)
  try {
    // Count at most one preview per caller per asset per 30 minutes, and cap total preview
    // events per caller, so the "Most Previewed" ranking can't be inflated by replaying requests.
    const ip = getClientIp(context.request)
    const perAsset = await applyRateLimit({db: context.env.DB, key: ip, purpose: 'store_preview', kind: assetId.slice(0, 128), maxPerWindow: 1, windowSeconds: 30 * 60, lockoutMs: 30 * 60 * 1000})
    const overall = perAsset.ok
      ? await applyRateLimit({db: context.env.DB, key: ip, purpose: 'store_preview', kind: '*', maxPerWindow: 120, windowSeconds: 60 * 60})
      : {ok: false}
    if (!perAsset.ok || !overall.ok) return json({ok: true, data: {recorded: false}}, 200)
    const userId = await getSessionUserId(context.request, context.env as never)
    await new StoreService(context.env.DB).recordPreview(assetId, userId)
    return json({ok: true, data: {recorded: true}}, 201)
  } catch (error) {
    return marketplaceError(error)
  }
}