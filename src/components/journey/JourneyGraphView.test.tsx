import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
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

    render(
      <JourneyGraphView sessionActivity={mockActivity} showStats={true} showPlayback={true} />,
    );

    expect(screen.getByTestId('journey-graph-canvas')).toBeInTheDocument();
    expect(screen.getByTestId('journey-playback-bar')).toBeInTheDocument();
    expect(screen.getByTestId('journey-stats-card')).toBeInTheDocument();
    expect(screen.getByText('3 Steps')).toBeInTheDocument();
  });

  it('overlays ML anomaly pattern tags on anomalous journey steps', () => {
    const mockActivity: SessionActivity[] = [
      {
        eventId: 'evt-1',
        createdAt: '2026-09-12T10:00:00.000Z',
        urlPath: '/wp-admin',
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
        createdAt: '2026-09-12T10:00:00.500Z',
        urlPath: '/404',
        urlQuery: '',
        referrerDomain: '',
        eventType: 1,
        eventName: '',
        visitId: 'visit-1',
        hostname: 'example.com',
        hasData: false,
      },
    ];

    render(
      <JourneyGraphView
        sessionActivity={mockActivity}
        anomaly={{
          id: 'anom-1',
          websiteId: 'site-1',
          sessionId: 'sess-1',
          modelVersion: 'iforest-v1',
          anomalyScore: 0.89,
          classification: 'unusual',
          observations: ['Rare sequence detected'],
          features: {},
          details: {
            anomalousPatterns: [
              {
                type: 'rare_sequence',
                label: 'Rare Navigation Sequence',
                severity: 'high',
                detail: 'Unseen path',
                steps: [1],
              },
            ],
          },
          analyzedAt: '2026-09-12T10:05:00.000Z',
        }}
      />,
    );

    expect(screen.getByText('Rare')).toBeInTheDocument();
  });

  it('overlays Markov predicted next-step nodes when predictedNext is provided', () => {
    const mockActivity: SessionActivity[] = [
      {
        eventId: 'evt-1',
        createdAt: '2026-09-12T10:00:00.000Z',
        urlPath: '/',
        urlQuery: '',
        referrerDomain: '',
        eventType: 1,
        eventName: '',
        visitId: 'visit-1',
        hostname: 'example.com',
        hasData: false,
      },
    ];

    render(
      <JourneyGraphView
        sessionActivity={mockActivity}
        predictedNext={[
          {
            target_node: 'page:/pricing',
            target_label: '/pricing',
            probability: 0.64,
          },
        ]}
      />,
    );

    expect(screen.getByText('/pricing')).toBeInTheDocument();
    expect(screen.getByText('Predicted')).toBeInTheDocument();
    expect(screen.getByText('P(next) = 64.0%')).toBeInTheDocument();
  });
});
