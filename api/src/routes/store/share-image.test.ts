import sharp from 'sharp'
import {afterEach, describe, expect, it, vi} from 'vitest'

import {clearShareImageCache} from '../../services/share-image'
import {getCatalogShareImage} from '.'

type AssetRow = {storage_key: string; mime_type: string; byte_size: number; kind: string; duration_ms: null}

/** Stands in for the DB behind StoreService.getAsset: returns the row only for ids it knows (public assets). */
function dbWith(rows: Record<string, AssetRow>) {
  return {
    prepare: () => ({
      bind: (id: string) => ({first: async () => rows[id] ?? null}),
    }),
  }
}

function bucketWith(data: Buffer) {
  return {getExact: vi.fn(async () => ({body: new Response(new Uint8Array(data)).body!, contentLength: data.byteLength}))}
}

const call = (assetId: string, db: unknown, bucket: unknown) => getCatalogShareImage({
  request: new Request(`https://api.test/api/store/assets/${assetId}/share-image`),
  env: {DB: db as never, DOWNLOADS: bucket as never},
  params: {assetId},
})

afterEach(() => clearShareImageCache())

describe('GET /api/store/assets/:assetId/share-image', () => {
  it('serves a 1200px JPEG of public cover art', async () => {
    const cover = await sharp({create: {width: 3000, height: 3000, channels: 3, background: '#123'}}).png().toBuffer()
    const db = dbWith({art1: {storage_key: 'mejay-artist/rel/cover.png', mime_type: 'image/png', byte_size: cover.byteLength, kind: 'artwork', duration_ms: null}})

    const response = await call('art1', db, bucketWith(cover))

    expect(response.status).toBe(200)
    expect(response.headers.get('content-type')).toBe('image/jpeg')
    const body = Buffer.from(await response.arrayBuffer())
    expect(response.headers.get('content-length')).toBe(String(body.byteLength))
    expect((await sharp(body).metadata()).width).toBe(1200)
  })

  it('refuses audio and assets that are not public', async () => {
    const db = dbWith({clip: {storage_key: 'mejay-artist/t/clip.mp3', mime_type: 'audio/mpeg', byte_size: 10, kind: 'audio_preview', duration_ms: null}})
    const bucket = bucketWith(Buffer.from('mp3'))

    expect((await call('clip', db, bucket)).status).toBe(404)
    expect((await call('unknown', db, bucket)).status).toBe(404)
    expect(bucket.getExact).not.toHaveBeenCalled()
  })

  it('falls back to the original image when a small copy cannot be made', async () => {
    const errors = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const db = dbWith({art2: {storage_key: 'mejay-artist/rel/odd.png', mime_type: 'image/png', byte_size: 12, kind: 'artwork', duration_ms: null}})

    const response = await call('art2', db, bucketWith(Buffer.from('not an image')))

    expect(response.status).toBe(200)
    expect(response.headers.get('content-type')).toBe('image/png')
    expect(await response.text()).toBe('not an image')
    errors.mockRestore()
  })
})
