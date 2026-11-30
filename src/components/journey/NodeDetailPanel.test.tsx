import { fireEvent, render, screen } from '@testing-library/react';
import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import type { JourneyNodeData } from '@/lib/journey-engine';
import { NodeDetailPanel } from './NodeDetailPanel';

describe('NodeDetailPanel', () => {
  const mockNodeData: JourneyNodeData = {
    step: 2,
    label: '/docs',
    urlPath: '/docs',
    urlQuery: '?search=auth&token=[REDACTED]',
    fullPath: '/docs?search=auth&token=[REDACTED]',
    eventName: undefined,
    eventType: 'page',
    colorRole: 'page',
    colorHex: '#38bdf8',
    createdAt: '2026-09-12T10:05:00.000Z',
    formattedTime: '10:05:00',
    durationMs: 45000,
    durationText: '45s',
    isEntry: false,
    isExit: false,
    isRepeated: false,
    isLoop: true,
    visitId: 'visit-1234567890abcdef',
    hostname: 'example.com',
    hasData: false,
  };

  it('renders nothing when nodeData is null', () => {
    const { container } = render(<NodeDetailPanel nodeData={null} onClose={() => {}} />);
    expect(container.firstChild).toBeNull();
  });

  it('renders node details and sanitized query parameters', () => {
    const handleClose = vi.fn();
    render(<NodeDetailPanel nodeData={mockNodeData} onClose={handleClose} />);

    expect(screen.getByText('Step #2')).toBeInTheDocument();
    expect(screen.getByText(/Page View/i)).toBeInTheDocument();
    expect(screen.getAllByText('/docs').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('45s until next step')).toBeInTheDocument();
    expect(screen.getByText('search')).toBeInTheDocument();
    expect(screen.getByText('auth')).toBeInTheDocument();
    expect(screen.getByText('token')).toBeInTheDocument();
    expect(screen.getByText('[REDACTED]')).toBeInTheDocument();
    expect(screen.getByText('In Navigation Loop')).toBeInTheDocument();

    const closeBtn = screen.getByRole('button', { name: /close detail panel/i });
    fireEvent.click(closeBtn);
    expect(handleClose).toHaveBeenCalledTimes(1);
  });
});
