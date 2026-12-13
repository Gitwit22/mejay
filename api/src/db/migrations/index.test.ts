import type {PoolClient} from 'pg'
import {describe, expect, it, vi} from 'vitest'
import {migrations, runMigrations} from '.'
import type {Migration} from './types'

function clientWithApplied(rows: Array<{version: number; checksum: string}> = []) {
  const query = vi.fn(async (sql: string) => {
    if (sql === 'SELECT version, checksum FROM schema_migrations') return {rows}
    return {rows: [], rowCount: 1}
  })
  return {client: {query} as unknown as PoolClient, query}
}

describe('runMigrations', () => {
  it('registers marketplace migrations in forward-only order', () => {
    expect(migrations.map(({version, name}) => ({version, name}))).toEqual([
      {version: 1, name: 'existing_schema'},
      {version: 2, name: 'marketplace_foundation'},
      {version: 3, name: 'account_deletion'},
      {version: 4, name: 'provider_release_drafts'},
      {version: 5, name: 'marketplace_admin_publishing'},
      {version: 6, name: 'marketplace_commerce'},
      {version: 7, name: 'marketplace_discovery'},
      {version: 8, name: 'marketplace_sale_policy'},
      {version: 9, name: 'marketplace_reporting'},
      {version: 10, name: 'industry_reporting'},
      {version: 11, name: 'production_hardening'},
      {version: 12, name: 'isrc_registry'},
      {version: 13, name: 'marketplace_payout_integrity'},
      {version: 14, name: 'marketplace_payment_snapshots'},
      {version: 15, name: 'artist_profiles_release_certification'},
      {version: 16, name: 'marketplace_order_notifications'},
      {version: 17, name: 'artist_release_pages'},
      {version: 18, name: 'audio_processing'},
      {version: 19, name: 'preorders'},
      {version: 20, name: 'preview_settings'},
      {version: 21, name: 'release_artist_credits'},
      {version: 22, name: 'release_change_requests'},
      {version: 23, name: 'editorial_stories'},
      {version: 24, name: 'editorial_story_views'},
      {version: 25, name: 'preview_length'},
      {version: 26, name: 'discount_codes'},
      {version: 27, name: 'release_page_views'},
    ])
  })

  it('adds production hardening invariants and append-only correction history', () => {
    const migration = migrations.find(({version}) => version === 11)
    expect(migration?.sql).toContain('uq_releases_provider_fingerprint')
    expect(migration?.sql).toContain('provider_suspension_complete')
    expect(migration?.sql).toContain('CREATE TABLE marketplace_operational_incidents')
    expect(migration?.sql).toContain('CREATE TABLE marketplace_reporting_corrections')
    expect(migration?.sql).toContain('marketplace_reporting_corrections_append_only')
    expect(migration?.sql).toContain("'|legacy-duplicate|' || release.id")
    expect(migration?.sql).toContain('stripe_destination_account_id')
    const commerce = migrations.find(({version}) => version === 6)
    const foundation = migrations.find(({version}) => version === 2)
    const drafts = migrations.find(({version}) => version === 4)
    expect(commerce?.sql).toContain('stripe_checkout_session_id TEXT NOT NULL UNIQUE')
    expect(foundation?.sql).toContain('uq_isrc_assignments_active_isrc')
    expect(drafts?.sql).toContain('ON CONFLICT (prefix, assignment_year) DO UPDATE')
    expect(foundation?.sql).toContain('uq_revenue_split_sets_active_track')
  })

  it('adds the permanent ISRC registry sequence and rights certification tables', () => {
    const migration = migrations.find(({version}) => version === 12)
    expect(migration?.sql).toContain('CREATE TABLE IF NOT EXISTS isrc_rights_certifications')
    expect(migration?.sql).toContain('ALTER TABLE isrc_registry ADD COLUMN IF NOT EXISTS rights_certification_id')
    expect(migration?.sql).toContain("assignment_type IN ('MEJAY_ASSIGNED', 'EXTERNAL')")
    expect(migration?.sql).toContain("status IN ('RESERVED', 'ASSIGNED', 'REGISTERED', 'VOIDED')")
    expect(migration?.sql).toContain('CREATE TABLE IF NOT EXISTS isrc_sequences')
    expect(migration?.sql).toContain('SET next_number = GREATEST')
  })

  it('adds nullable ISO territory data for provider reporting', () => {
    const migration = migrations.find(({version}) => version === 9)
    expect(migration?.sql).toContain('ADD COLUMN buyer_country_code TEXT')
    expect(migration?.sql).toContain("buyer_country_code ~ '^[A-Z]{2}$'")
    expect(migration?.sql).toContain('provider_profile_id, paid_at DESC, buyer_country_code')
  })

  it('adds append-only reporting events and daily export batches', () => {
    const migration = migrations.find(({version}) => version === 10)
    expect(migration?.sql).toContain('CREATE TABLE marketplace_reporting_events')
    expect(migration?.sql).toContain('ledger_transaction_id TEXT NOT NULL REFERENCES marketplace_ledger_transactions')
    expect(migration?.sql).toContain("event_type IN ('sale', 'refund')")
    expect(migration?.sql).toContain('UNIQUE (ledger_transaction_id, track_id)')
    expect(migration?.sql).toContain('marketplace_reporting_events_append_only')
    expect(migration?.sql).toContain('CREATE TABLE marketplace_reporting_event_states')
    expect(migration?.sql).toContain('CREATE TABLE marketplace_reporting_batches')
    expect(migration?.sql).toContain("status IN ('exported', 'submitted', 'accepted', 'rejected')")
    expect(migration?.sql).toContain("ledger.transaction_type IN ('sale', 'refund')")
    expect(migration?.sql).toContain('LAG(target_minor, 1, 0)')
    expect(migration?.sql).toContain("SUBSTRING(ledger.idempotency_key FROM '([0-9]+)$')")
    expect(migration?.sql).toContain('cumulative_refunded_minor::numeric * sale_price_minor / gross_amount_minor')
    expect(migration?.sql).toContain("'report-' || MD5(ledger_transaction_id || ':' || track_id)")
  })

  it('applies migrations in version order inside transactions', async () => {
    const {client, query} = clientWithApplied()
    const pending: Migration[] = [
      {version: 2, name: 'second', sql: 'SELECT 2'},
      {version: 1, name: 'first', sql: 'SELECT 1'},
    ]

    await expect(runMigrations(client, pending)).resolves.toBe(2)

    const statements = query.mock.calls.map(([sql]) => sql)
    expect(statements.indexOf('SELECT 1')).toBeLessThan(statements.indexOf('SELECT 2'))
    expect(statements.filter((sql) => sql === 'BEGIN')).toHaveLength(2)
    expect(statements.filter((sql) => sql === 'COMMIT')).toHaveLength(2)
  })

  it('rolls back a failed migration and releases the advisory lock', async () => {
    const {client, query} = clientWithApplied()
    query.mockImplementation(async (sql: string) => {
      if (sql === 'SELECT version, checksum FROM schema_migrations') return {rows: []}
      if (sql === 'BROKEN') throw new Error('migration failed')
      return {rows: [], rowCount: 1}
    })

    await expect(runMigrations(client, [{version: 1, name: 'broken', sql: 'BROKEN'}])).rejects.toThrow('migration failed')

    expect(query).toHaveBeenCalledWith('ROLLBACK')
    expect(query).toHaveBeenLastCalledWith('SELECT pg_advisory_unlock($1)', [764_329_101])
  })

  it('rejects checksum drift without rerunning the migration', async () => {
    const {client, query} = clientWithApplied([{version: 1, checksum: 'different'}])

    await expect(runMigrations(client, [{version: 1, name: 'first', sql: 'SELECT 1'}])).rejects.toThrow('checksum mismatch')

    expect(query).not.toHaveBeenCalledWith('SELECT 1')
  })
})
