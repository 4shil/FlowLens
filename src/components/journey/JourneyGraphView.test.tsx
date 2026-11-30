import { render, screen } from '@testing-library/react';
import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { SessionActivity } from '@/lib/types';
import { JourneyGraphView } from './JourneyGraphView';

describe('JourneyGraphView', () => {
  beforeEach(() => {
    // Polyfill ResizeObserver for React Flow in JSDOM
    global.ResizeObserver = class {
      observe() {}
      unobserve() {}
      disconnect() {}
    } as any;
  });

  it('renders empty state when no activity is provided', () => {
    render(<JourneyGraphView sessionActivity={[]} />);
    expect(screen.getByTestId('journey-graph-empty')).toBeInTheDocument();
    expect(screen.getByText('No journey events recorded for this session.')).toBeInTheDocument();
  });

  it('renders canvas, playback bar, and stats card when activity is provided', () => {
    const mockActivity: SessionActivity[] = [
      {
        eventId: 'evt-1',
        createdAt: '2026-09-12T10:00:00.000Z',
        urlPath: '/home',
        urlQuery: '',
        referrerDomain: '',
        eventType: 1,
        eventName: '',
        visitId: 'visit-1',
        hostname: 'example.com',
        hasData: false,
      },
      {
        eventId: 'evt-2',
        createdAt: '2026-09-12T10:01:00.000Z',
        urlPath: '/features',
        urlQuery: '',
        referrerDomain: '',
        eventType: 1,
        eventName: '',
        visitId: 'visit-1',
        hostname: 'example.com',
        hasData: false,
      },
      {
        eventId: 'evt-3',
        createdAt: '2026-09-12T10:02:30.000Z',
        urlPath: '/pricing',
        urlQuery: '',
        referrerDomain: '',
        eventType: 1,
        eventName: '',
        visitId: 'visit-1',
        hostname: 'example.com',
        hasData: false,
      },
    ];

    render(<JourneyGraphView sessionActivity={mockActivity} showStats={true} showPlayback={true} />);

    expect(screen.getByTestId('journey-graph-canvas')).toBeInTheDocument();
    expect(screen.getByTestId('journey-playback-bar')).toBeInTheDocument();
    expect(screen.getByTestId('journey-stats-card')).toBeInTheDocument();
    expect(screen.getByText('3 Steps')).toBeInTheDocument();
  });
});
