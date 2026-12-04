import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

type TestTrack = { id: string; displayName: string; duration: number; status: string; analysisStatus?: string; fileBlob?: Blob };

const store = vi.hoisted(() => ({
  state: {} as Record<string, unknown>,
}));

vi.mock('@/stores/djStore', () => {
  const useDJStore = Object.assign(() => store.state, { getState: () => store.state });
  return { useDJStore };
});

vi.mock('@/hooks/use-toast', () => ({ toast: vi.fn() }));

import { LibraryView } from './LibraryView';

const track = (id: string, displayName: string): TestTrack => ({
  id, displayName, duration: 180, status: 'ready', analysisStatus: 'ready', fileBlob: new Blob(['x']),
});

function setStore(tracks: TestTrack[], overrides: Record<string, unknown> = {}) {
  store.state = {
    tracks,
    isLoadingTracks: false,
    removeFromLibrary: vi.fn(),
    previewTrack: vi.fn(),
    deckA: { trackId: null },
    playlists: [],
    addTrackToPlaylist: vi.fn(),
    createPlaylist: vi.fn(),
    switchPartySourceSmooth: vi.fn(),
    importTracks: vi.fn(),
    clearAllImports: vi.fn(),
    ...overrides,
  };
}

const renderView = () => render(<MemoryRouter><LibraryView /></MemoryRouter>);

describe('LibraryView (My Music, with import merged in)', () => {
  beforeEach(() => setStore([]));

  it('offers importing on My Music, including from the empty state', () => {
    renderView();
    expect(screen.getByRole('button', { name: /Import Audio Files/i })).toBeInTheDocument();
    expect(screen.getByText('No Tracks Yet')).toBeInTheDocument();
    // Nothing to clear yet.
    expect(screen.queryByRole('button', { name: /Clear All Library Tracks/i })).not.toBeInTheDocument();
  });

  it('imports chosen files through the store and marks the new tracks "New"', async () => {
    const existing = track('t1', 'Old Song');
    const importTracks = vi.fn(async () => {
      store.state.tracks = [existing, track('t2', 'Fresh Song')];
    });
    setStore([existing], { importTracks });
    const { rerender } = renderView();

    const input = screen.getByLabelText('Import audio files') as HTMLInputElement;
    const file = new File(['audio'], 'fresh.mp3', { type: 'audio/mpeg' });
    fireEvent.change(input, { target: { files: [file] } });

    await waitFor(() => expect(importTracks).toHaveBeenCalledTimes(1));
    rerender(<MemoryRouter><LibraryView /></MemoryRouter>);
    await waitFor(() => expect(screen.getByText('Fresh Song')).toBeInTheDocument());
    const freshRow = screen.getByText('Fresh Song').closest('.track-item') as HTMLElement;
    const oldRow = screen.getByText('Old Song').closest('.track-item') as HTMLElement;
    expect(freshRow).toHaveTextContent('New');
    expect(oldRow).not.toHaveTextContent('New');
  });

  it('clears the library only after confirmation', async () => {
    const clearAllImports = vi.fn(async () => undefined);
    setStore([track('t1', 'Song')], { clearAllImports });
    renderView();
    const clear = screen.getByRole('button', { name: /Clear All Library Tracks/i });

    const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false);
    fireEvent.click(clear);
    expect(clearAllImports).not.toHaveBeenCalled();

    confirm.mockReturnValueOnce(true);
    fireEvent.click(clear);
    await waitFor(() => expect(clearAllImports).toHaveBeenCalledTimes(1));
    confirm.mockRestore();
  });

  it('distinguishes "no matches" from an empty library', () => {
    setStore([track('t1', 'Song')]);
    renderView();
    fireEvent.change(screen.getByPlaceholderText('Search tracks...'), { target: { value: 'zzz' } });
    expect(screen.getByText('No Matches')).toBeInTheDocument();
    expect(screen.queryByText('No Tracks Yet')).not.toBeInTheDocument();
  });
});
