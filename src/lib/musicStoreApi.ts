import {apiFetch, apiUrl} from './api'

export type StoreRelease = {
  id: string
  title: string
  release_type: 'single' | 'ep' | 'album'
  genre: string | null
  original_release_date: string | null
  published_at: string
  artist_id: string
  artist_name: string
  /** Public artist page slug (absent from older API responses). */
  artist_slug?: string
  /** Full credit, e.g. "John Blaze & Kay feat. Boldy James" (absent from older API responses). */
  artist_credit?: string
  artwork_asset_id: string | null
  product_id: string
  amount_minor: number
  currency: string
  purchase_available: boolean
  track_count: number
  preview_asset_id: string | null
  /** 'preorder' for an approved, scheduled release open for pre-order (absent = available). */
  availability?: 'available' | 'preorder'
  release_at?: string | null
  release_timezone?: string | null
  /** Times the release's page was opened; sent with artist pages only. */
  view_count?: number
}

export type StoreTrack = {
  id: string
  title: string
  version_title: string | null
  disc_number: number
  track_number: number
  duration_ms: number | null
  explicit: boolean
  preview_asset_id: string | null
  /** The song's credit, e.g. "John Blaze feat. Boldy James" (absent from older API responses). */
  artist_credit?: string
  /** Single-song offer; null when the song is only sold with the release. */
  product_id?: string | null
  amount_minor?: number | null
  currency?: string | null
}

export type StoreReleaseDetail = {
  release: StoreRelease & {
    version_title: string | null
    subgenre: string | null
    label_name: string | null
  }
  tracks: StoreTrack[]
}

type Envelope<T> = {ok: true; data: T} | {ok: false; error: string; message?: string}

async function request<T>(path: string): Promise<T> {
  const response = await apiFetch(path, {cache: 'no-store'})
  const payload = await response.json().catch(() => null) as Envelope<T> | null
  if (!payload) throw new Error(`Store request failed (${response.status})`)
  if ('error' in payload) throw new Error(payload.message || payload.error)
  if (!response.ok) throw new Error(`Store request failed (${response.status})`)
  return payload.data
}

export function listStoreReleases(): Promise<StoreRelease[]> {
  return request('/api/store/releases')
}

export type PublicArtist = {
  id: string
  name: string
  slug: string
  tagline: string | null
  bio: string | null
  location: string | null
  genres: string[]
  links: Record<string, string>
  spotify_artist_id: string | null
  apple_music_artist_id: string | null
  profile_photo_asset_id: string | null
  banner_asset_id: string | null
  cutout_asset_id?: string | null
  story_photo_asset_id?: string | null
  featured_release_id?: string | null
  accent_color?: string | null
  highlight_quote?: string | null
  gallery?: Array<{asset_id: string; caption: string | null; position: number}>
  verified: boolean
}

/** Public artist page: profile plus the artist's LIVE releases (same data as the marketplace). */
export function getPublicArtist(slug: string): Promise<{artist: PublicArtist; releases: StoreRelease[]}> {
  return request(`/api/store/artists/${encodeURIComponent(slug)}`)
}

/** Why an artist page is or is not public; shown to the artist on their preview. */
export type ArtistPageVisibility = {public: boolean; suspended: boolean; payoutsReady: boolean; hasLiveRelease: boolean}

/** The signed-in owner's view of their own artist page, available before it is public. */
export function getArtistPagePreview(artistId: string): Promise<{artist: PublicArtist; releases: StoreRelease[]; visibility: ArtistPageVisibility}> {
  return request(`/api/marketplace/artists/${encodeURIComponent(artistId)}/page-preview`)
}

/** One of the owner's profile images, served only to the owning account. */
export function artistPreviewImageUrl(artistId: string, assetId: string | null | undefined): string | null {
  return assetId ? apiUrl(`/api/marketplace/artists/${encodeURIComponent(artistId)}/page-preview/images/${encodeURIComponent(assetId)}`) : null
}

export function getStoreRelease(releaseId: string): Promise<StoreReleaseDetail> {
  return request(`/api/store/releases/${encodeURIComponent(releaseId)}`)
}

/** Counts this visitor opening a release page; repeat visits within 30 minutes return the total without counting. */
export async function recordStoreReleaseView(releaseId: string): Promise<number | null> {
  const response = await apiFetch(`/api/store/releases/${encodeURIComponent(releaseId)}/views`, {method: 'POST', headers: {'content-type': 'application/json'}, body: '{}'})
  const payload = await response.json().catch(() => null) as Envelope<{views: number}> | null
  return payload && 'data' in payload ? payload.data.views : null
}

export async function recordStorePreview(assetId: string): Promise<void> {
  await apiFetch('/api/store/previews', {
    method: 'POST',
    headers: {'content-type': 'application/json'},
    body: JSON.stringify({assetId}),
  })
}

export function storeAssetUrl(assetId: string | null | undefined): string | null {
  return assetId ? apiUrl(`/api/store/assets/${encodeURIComponent(assetId)}`) : null
}