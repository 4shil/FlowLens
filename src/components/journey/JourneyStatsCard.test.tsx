import { render, screen } from '@testing-library/react';
import React from 'react';
import { describe, expect, it } from 'vitest';
import type { JourneySessionStats } from '@/lib/journey-engine';
import { JourneyStatsCard } from './JourneyStatsCard';

describe('JourneyStatsCard', () => {
  const mockStats: JourneySessionStats = {
    totalEvents: 4,
    pageCount: 3,
    eventCount: 1,
    errorCount: 0,
    uniquePages: ['/home', '/pricing', '/checkout'],
    uniquePageCount: 3,
    observedDurationMs: 85000,
    observedDurationText: '1m 25s',
    entryPage: '/home',
    lastPage: '/checkout',
    mostRevisitedPage: { path: '/home', count: 2 },
    loopCount: 1,
    averageTransitionTimeMs: 28333,
    averageTransitionTimeText: '28.3s',
  };

  it('renders summary statistics correctly', () => {
    render(<JourneyStatsCard stats={mockStats} />);

    expect(screen.getByText('Session Journey Metrics')).toBeInTheDocument();
    expect(screen.getByText('4 Steps')).toBeInTheDocument();
    expect(screen.getByText('1m 25s')).toBeInTheDocument();
    expect(screen.getByText('3')).toBeInTheDocument();
    expect(screen.getByText('28.3s')).toBeInTheDocument();
    expect(screen.getByText('1')).toBeInTheDocument(); // loop count
  });

  it('renders entry, exit, and most revisited pages', () => {
    render(<JourneyStatsCard stats={mockStats} />);

    expect(screen.getByText('/home')).toBeInTheDocument();
    expect(screen.getByText('/checkout')).toBeInTheDocument();
    expect(screen.getByText('/home (2x)')).toBeInTheDocument();
    expect(screen.getByText(/3 views • 1 events/)).toBeInTheDocument();
  });

  it('handles null entry, exit, and loop values gracefully', () => {
    const emptyStats: JourneySessionStats = {
      totalEvents: 0,
      pageCount: 0,
      eventCount: 0,
      errorCount: 0,
      uniquePages: [],
      uniquePageCount: 0,
      observedDurationMs: 0,
      observedDurationText: '0s',
      entryPage: null,
      lastPage: null,
      mostRevisitedPage: null,
      loopCount: 0,
      averageTransitionTimeMs: 0,
      averageTransitionTimeText: '0s',
    };

    render(<JourneyStatsCard stats={emptyStats} />);

    expect(screen.getByText('0 Steps')).toBeInTheDocument();
    expect(screen.getAllByText('—').length).toBeGreaterThanOrEqual(3);
  });
});
