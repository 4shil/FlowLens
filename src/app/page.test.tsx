import { render, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { getTestRouter } from '@/test/navigation';
import RootPage from './page';

beforeEach(() => {
  localStorage.clear();
  vi.restoreAllMocks();
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

test('redirects straight to the main Demo Store intelligence workspace when available', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => ({
      ok: true,
      json: async () => ({
        data: [{ id: 'demo-123', name: 'FlowLens Demo Store' }],
      }),
    })),
  );

  render(<RootPage />);

  await waitFor(() => {
    expect(getTestRouter().replace).toHaveBeenCalledWith('/websites/demo-123');
  });
});

test('falls back to /websites when no demo website exists yet', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => ({
      ok: true,
      json: async () => ({ data: [] }),
    })),
  );

  render(<RootPage />);

  await waitFor(() => {
    expect(getTestRouter().replace).toHaveBeenCalledWith('/websites');
  });
});

test('sends users back to their last team when configured', () => {
  localStorage.setItem('umami.last-team', JSON.stringify('team-1'));

  render(<RootPage />);

  expect(getTestRouter().replace).toHaveBeenCalledWith('/teams/team-1/websites');
});
