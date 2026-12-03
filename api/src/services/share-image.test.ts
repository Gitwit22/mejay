import sharp from 'sharp'
import {afterEach, describe, expect, it, vi} from 'vitest'

import {clearShareImageCache, getShareImage, SHARE_IMAGE_MAX_SOURCE_BYTES} from './share-image'

/** A noisy 3000x3000 PNG, like real uploaded cover art (multi-MB, which preview fetchers reject). */
async function bigCoverPng(): Promise<Buffer> {
  const size = 3000
  const pixels = Buffer.alloc(size * size * 3)
  for (let i = 0; i < pixels.length; i++) pixels[i] = (i * 2654435761) >>> 24
  return sharp(pixels, {raw: {width: size, height: size, channels: 3}}).png({compressionLevel: 1}).toBuffer()
}

function bucketWith(data: Buffer | null, contentLength = data?.byteLength) {
  return {getExact: vi.fn(async () => data ? {body: new Response(new Uint8Array(data)).body!, contentLength} : null)}
}

afterEach(() => clearShareImageCache())

describe('getShareImage', () => {
  it('turns multi-MB cover art into a 1200px JPEG small enough for link previews', async () => {
    const original = await bigCoverPng()
    expect(original.byteLength).toBeGreaterThan(2 * 1024 * 1024)

    const image = await getShareImage(bucketWith(original), 'mejay-artist/r1/cover.png')

    expect(image).not.toBeNull()
    const info = await sharp(image!).metadata()
    expect(info.format).toBe('jpeg')
    expect([info.width, info.height]).toEqual([1200, 1200])
    expect(image!.byteLength).toBeLessThan(original.byteLength)
  }, 30_000)

  it('keeps non-square images in proportion and never enlarges small ones', async () => {
    const wide = await sharp({create: {width: 2400, height: 800, channels: 3, background: '#335'}}).png().toBuffer()
    const small = await sharp({create: {width: 400, height: 400, channels: 4, background: {r: 0, g: 0, b: 0, alpha: 0}}}).png().toBuffer()

    const wideInfo = await sharp((await getShareImage(bucketWith(wide), 'k/wide.png'))!).metadata()
    const smallInfo = await sharp((await getShareImage(bucketWith(small), 'k/small.png'))!).metadata()

    expect([wideInfo.width, wideInfo.height]).toEqual([1200, 400])
    expect([smallInfo.width, smallInfo.height]).toEqual([400, 400])
  })

  it('reuses the copy it already made, including for requests that arrive together', async () => {
    const source = await sharp({create: {width: 1600, height: 1600, channels: 3, background: '#a00'}}).jpeg().toBuffer()
    const bucket = bucketWith(source)
    const resize = vi.fn(async (input: Buffer) => sharp(input).resize(100).jpeg().toBuffer())

    const [first, second] = await Promise.all([getShareImage(bucket, 'k/a.jpg', resize), getShareImage(bucket, 'k/a.jpg', resize)])
    const third = await getShareImage(bucket, 'k/a.jpg', resize)

    expect(first).toBe(second)
    expect(third).toBe(first)
    expect(bucket.getExact).toHaveBeenCalledTimes(1)
    expect(resize).toHaveBeenCalledTimes(1)
  })

  it('returns null (so the caller serves the original) for missing, oversized or undecodable sources', async () => {
    expect(await getShareImage(bucketWith(null), 'k/missing.png')).toBeNull()
    expect(await getShareImage(bucketWith(Buffer.from('x'), SHARE_IMAGE_MAX_SOURCE_BYTES + 1), 'k/huge.png')).toBeNull()
    const errors = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    expect(await getShareImage(bucketWith(Buffer.from('not an image')), 'k/broken.png')).toBeNull()
    expect(errors).toHaveBeenCalled()
    errors.mockRestore()
  })

  it('does not cache failures, so a later request can still succeed', async () => {
    const errors = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const failing = vi.fn(async () => { throw new Error('boom') })
    expect(await getShareImage(bucketWith(Buffer.from('x')), 'k/retry.png', failing)).toBeNull()
    const ok = vi.fn(async () => Buffer.from('jpeg'))
    expect(await getShareImage(bucketWith(Buffer.from('x')), 'k/retry.png', ok)).toEqual(Buffer.from('jpeg'))
    errors.mockRestore()
  })
})
