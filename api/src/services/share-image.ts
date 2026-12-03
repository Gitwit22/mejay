import type {PrivateBucket} from './r2'

/**
 * Small JPEG copies of public catalog images (cover art, artist photos) for link previews.
 *
 * Uploaded cover art is at least 3000x3000 and often several MB (8 MB+ for PNGs). Link-preview
 * fetchers (iMessage, Google Messages, WhatsApp, Facebook/Instagram) give up on images that large
 * and show a bare link instead of a card, so previews point here rather than at the original.
 *
 * Copies are made on demand and kept in a small in-memory cache; nothing is written to storage.
 * Any failure returns null so the caller can fall back to serving the original image.
 */

export const SHARE_IMAGE_MAX_EDGE = 1200
/** Larger sources are not decoded on the API instance; the caller serves the original instead. */
export const SHARE_IMAGE_MAX_SOURCE_BYTES = 40 * 1024 * 1024
const CACHE_ENTRIES = 48

export type ImageResizer = (source: Buffer) => Promise<Buffer>

let defaultResizer: Promise<ImageResizer | null> | undefined

/** sharp is loaded on first use, so a broken native install can never stop the API from booting. */
function loadDefaultResizer(): Promise<ImageResizer | null> {
  defaultResizer ??= import('sharp').then(({default: sharp}) => {
    // One small image at a time on a 0.5 CPU instance; libvips' own cache would only hold memory.
    sharp.cache(false)
    sharp.concurrency(1)
    return (source: Buffer) => sharp(source, {failOn: 'none'})
      .rotate()
      .resize(SHARE_IMAGE_MAX_EDGE, SHARE_IMAGE_MAX_EDGE, {fit: 'inside', withoutEnlargement: true})
      .flatten({background: '#000000'})
      .jpeg({quality: 80, mozjpeg: true})
      .toBuffer()
  }).catch((error: unknown) => {
    console.error('[share-image] image library unavailable; previews will use original images', error)
    return null
  })
  return defaultResizer
}

const cache = new Map<string, Buffer>()
const inFlight = new Map<string, Promise<Buffer | null>>()

function remember(key: string, image: Buffer) {
  cache.delete(key)
  cache.set(key, image)
  while (cache.size > CACHE_ENTRIES) cache.delete(cache.keys().next().value as string)
}

async function readCapped(body: ReadableStream<Uint8Array>, maxBytes: number): Promise<Buffer | null> {
  const reader = body.getReader()
  const chunks: Uint8Array[] = []
  let total = 0
  try {
    for (;;) {
      const {done, value} = await reader.read()
      if (done) break
      total += value.byteLength
      if (total > maxBytes) {
        await reader.cancel().catch(() => undefined)
        return null
      }
      chunks.push(value)
    }
  } finally {
    reader.releaseLock()
  }
  return Buffer.concat(chunks, total)
}

/**
 * The preview-sized JPEG for a stored image, or null when it can't be made (missing object, source
 * too large, image library unavailable, undecodable file). Callers must have already checked that
 * the asset is public; this only reads and resizes.
 */
export async function getShareImage(
  bucket: Pick<PrivateBucket, 'getExact'>,
  storageKey: string,
  resizer?: ImageResizer,
): Promise<Buffer | null> {
  const cached = cache.get(storageKey)
  if (cached) {
    remember(storageKey, cached)
    return cached
  }
  const pending = inFlight.get(storageKey)
  if (pending) return pending

  const work = (async () => {
    try {
      const resize = resizer ?? await loadDefaultResizer()
      if (!resize) return null
      const object = await bucket.getExact(storageKey)
      if (!object) return null
      if (object.contentLength !== undefined && object.contentLength > SHARE_IMAGE_MAX_SOURCE_BYTES) {
        await object.body.cancel().catch(() => undefined)
        return null
      }
      const source = await readCapped(object.body as ReadableStream<Uint8Array>, SHARE_IMAGE_MAX_SOURCE_BYTES)
      if (!source) return null
      const image = await resize(source)
      remember(storageKey, image)
      return image
    } catch (error) {
      console.error('[share-image] could not make a preview image', error)
      return null
    } finally {
      inFlight.delete(storageKey)
    }
  })()
  inFlight.set(storageKey, work)
  return work
}

/** Test hook: forget cached images. */
export function clearShareImageCache() {
  cache.clear()
  inFlight.clear()
}
