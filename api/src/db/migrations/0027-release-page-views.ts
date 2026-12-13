import type {Migration} from './types'

/**
 * Additive only. A running count of release page opens, shown on artist pages. Kept out of
 * `releases` itself so counting a view never touches the release row that edits, submissions
 * and change requests read and copy.
 */
export const releasePageViewsMigration: Migration = {
  version: 27,
  name: 'release_page_views',
  sql: `
CREATE TABLE marketplace_release_views (
  release_id TEXT PRIMARY KEY REFERENCES releases(id) ON DELETE CASCADE,
  view_count BIGINT NOT NULL DEFAULT 0 CHECK (view_count >= 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
`,
}
