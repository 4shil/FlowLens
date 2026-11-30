import { describe, expect, test } from 'vitest';
import {
  formatDurationMs,
  getNodeColorHex,
  normalizeUrlPath,
  reconstructSessionJourney,
  sanitizeQueryString,
} from './journey-engine';
import type { SessionActivity } from './types';

describe('journey-engine', () => {
  describe('sanitizeQueryString', () => {
    test('redacts sensitive query parameters like password, token, api_key', () => {
      const sanitized = sanitizeQueryString('?page=2&token=secret123&password=mypass&utm_source=google');
      expect(sanitized).toContain('page=2');
      expect(sanitized).toContain('utm_source=google');
      expect(sanitized).toContain('token=%5BREDACTED%5D');
      expect(sanitized).toContain('password=%5BREDACTED%5D');
      expect(sanitized).not.toContain('secret123');
      expect(sanitized).not.toContain('mypass');
    });

    test('handles empty or null query strings gracefully', () => {
      expect(sanitizeQueryString('')).toBe('');
      expect(sanitizeQueryString(null)).toBe('');
      expect(sanitizeQueryString('?')).toBe('');
    });
  });

  describe('normalizeUrlPath', () => {
    test('normalizes leading and trailing slashes', () => {
      expect(normalizeUrlPath('dashboard/')).toBe('/dashboard');
      expect(normalizeUrlPath('/docs/api/')).toBe('/docs/api');
      expect(normalizeUrlPath('/')).toBe('/');
      expect(normalizeUrlPath('')).toBe('/');
      expect(normalizeUrlPath(null)).toBe('/');
    });
  });

  describe('formatDurationMs', () => {
    test('formats sub-second and minute durations accurately', () => {
      expect(formatDurationMs(400)).toBe('< 1s');
      expect(formatDurationMs(15000)).toBe('15s');
      expect(formatDurationMs(75000)).toBe('1m 15s');
      expect(formatDurationMs(3600000)).toBe('1h');
      expect(formatDurationMs(-5)).toBe('0s');
    });
  });

  describe('getNodeColorHex', () => {
    test('maps roles according to specification colors', () => {
      expect(getNodeColorHex('entry')).toBe('#22c55e'); // Green: Entry
      expect(getNodeColorHex('page')).toBe('#38bdf8'); // Blue: Page visit
      expect(getNodeColorHex('event')).toBe('#a855f7'); // Purple: Custom event
      expect(getNodeColorHex('repeated')).toBe('#f97316'); // Orange: Repeated visit
      expect(getNodeColorHex('exit')).toBe('#94a3b8'); // Gray: Last observed activity
      expect(getNodeColorHex('error')).toBe('#ef4444'); // Red: Recorded error
    });
  });

  describe('reconstructSessionJourney', () => {
    test('handles empty session events gracefully', () => {
      const result = reconstructSessionJourney([]);
      expect(result.nodes).toEqual([]);
      expect(result.edges).toEqual([]);
      expect(result.stats.totalEvents).toBe(0);
      expect(result.stats.uniquePageCount).toBe(0);
    });

    test('sorts events chronologically and assigns entry and exit nodes', () => {
      const raw: SessionActivity[] = [
        {
          createdAt: '2026-09-12T10:05:00.000Z',
          urlPath: '/pricing',
          urlQuery: '',
          referrerDomain: '',
          eventId: 'ev-2',
          eventType: 1,
          eventName: '',
          visitId: 'v-1',
          hostname: 'example.com',
          hasData: false,
        },
        {
          createdAt: '2026-09-12T10:00:00.000Z',
          urlPath: '/home',
          urlQuery: '',
          referrerDomain: 'google.com',
          eventId: 'ev-1',
          eventType: 1,
          eventName: '',
          visitId: 'v-1',
          hostname: 'example.com',
          hasData: false,
        },
        {
          createdAt: '2026-09-12T10:10:00.000Z',
          urlPath: '/checkout',
          urlQuery: '',
          referrerDomain: '',
          eventId: 'ev-3',
          eventType: 1,
          eventName: '',
          visitId: 'v-1',
          hostname: 'example.com',
          hasData: false,
        },
      ];

      const result = reconstructSessionJourney(raw);

      expect(result.nodes.length).toBe(3);
      expect(result.edges.length).toBe(2);

      // Verify chronological order: ev-1 -> ev-2 -> ev-3
      expect(result.nodes[0].data.urlPath).toBe('/home');
      expect(result.nodes[0].data.isEntry).toBe(true);
      expect(result.nodes[0].data.colorRole).toBe('entry');

      expect(result.nodes[1].data.urlPath).toBe('/pricing');
      expect(result.nodes[1].data.isEntry).toBe(false);
      expect(result.nodes[1].data.isExit).toBe(false);
      expect(result.nodes[1].data.colorRole).toBe('page');

      expect(result.nodes[2].data.urlPath).toBe('/checkout');
      expect(result.nodes[2].data.isExit).toBe(true);
      expect(result.nodes[2].data.colorRole).toBe('exit');

      // Verify transitions
      expect(result.nodes[0].data.durationMs).toBe(5 * 60 * 1000);
      expect(result.nodes[0].data.durationText).toBe('5m');
      expect(result.edges[0].label).toBe('5m');
      expect(result.edges[0].source).toBe('step-1');
      expect(result.edges[0].target).toBe('step-2');

      // Verify stats
      expect(result.stats.totalEvents).toBe(3);
      expect(result.stats.uniquePageCount).toBe(3);
      expect(result.stats.entryPage).toBe('/home');
      expect(result.stats.lastPage).toBe('/checkout');
      expect(result.stats.observedDurationMs).toBe(10 * 60 * 1000);
      expect(result.stats.observedDurationText).toBe('10m');
    });

    test('identifies custom events and errors properly', () => {
      const raw: SessionActivity[] = [
        {
          createdAt: '2026-09-12T10:00:00.000Z',
          urlPath: '/catalog',
          urlQuery: '',
          referrerDomain: '',
          eventId: 'ev-1',
          eventType: 1,
          eventName: '',
          visitId: 'v-1',
          hostname: 'example.com',
          hasData: false,
        },
        {
          createdAt: '2026-09-12T10:01:00.000Z',
          urlPath: '/catalog',
          urlQuery: '',
          referrerDomain: '',
          eventId: 'ev-2',
          eventType: 2,
          eventName: 'add_to_cart',
          visitId: 'v-1',
          hostname: 'example.com',
          hasData: true,
        },
        {
          createdAt: '2026-09-12T10:02:00.000Z',
          urlPath: '/catalog',
          urlQuery: '',
          referrerDomain: '',
          eventId: 'ev-3',
          eventType: 2,
          eventName: 'payment_error',
          visitId: 'v-1',
          hostname: 'example.com',
          hasData: false,
        },
        {
          createdAt: '2026-09-12T10:03:00.000Z',
          urlPath: '/catalog',
          urlQuery: '',
          referrerDomain: '',
          eventId: 'ev-4',
          eventType: 1,
          eventName: '',
          visitId: 'v-1',
          hostname: 'example.com',
          hasData: false,
        },
      ];

      const result = reconstructSessionJourney(raw);
      expect(result.nodes[1].data.colorRole).toBe('event');
      expect(result.nodes[1].data.eventType).toBe('event');

      expect(result.nodes[2].data.colorRole).toBe('error');
      expect(result.nodes[2].data.eventType).toBe('error');
      expect(result.stats.errorCount).toBe(1);
      expect(result.stats.eventCount).toBe(1);
    });

    test('detects repeated visits and navigation loops', () => {
      const raw: SessionActivity[] = [
        {
          createdAt: '2026-09-12T10:00:00.000Z',
          urlPath: '/home',
          urlQuery: '',
          referrerDomain: '',
          eventId: 'ev-1',
          eventType: 1,
          eventName: '',
          visitId: 'v-1',
          hostname: 'example.com',
          hasData: false,
        },
        {
          createdAt: '2026-09-12T10:01:00.000Z',
          urlPath: '/products',
          urlQuery: '',
          referrerDomain: '',
          eventId: 'ev-2',
          eventType: 1,
          eventName: '',
          visitId: 'v-1',
          hostname: 'example.com',
          hasData: false,
        },
        {
          createdAt: '2026-09-12T10:02:00.000Z',
          urlPath: '/home', // Repeated visit + loop
          urlQuery: '',
          referrerDomain: '',
          eventId: 'ev-3',
          eventType: 1,
          eventName: '',
          visitId: 'v-1',
          hostname: 'example.com',
          hasData: false,
        },
        {
          createdAt: '2026-09-12T10:03:00.000Z',
          urlPath: '/contact',
          urlQuery: '',
          referrerDomain: '',
          eventId: 'ev-4',
          eventType: 1,
          eventName: '',
          visitId: 'v-1',
          hostname: 'example.com',
          hasData: false,
        },
      ];

      const result = reconstructSessionJourney(raw);
      expect(result.nodes[2].data.isRepeated).toBe(true);
      expect(result.nodes[2].data.colorRole).toBe('repeated');
      expect(result.stats.loopCount).toBeGreaterThanOrEqual(1);
      expect(result.stats.mostRevisitedPage?.path).toBe('/home');
      expect(result.stats.mostRevisitedPage?.count).toBe(2);
    });

    test('filters immediate duplicate pulses within jitter window', () => {
      const raw: SessionActivity[] = [
        {
          createdAt: '2026-09-12T10:00:00.000Z',
          urlPath: '/home',
          urlQuery: '',
          referrerDomain: '',
          eventId: 'ev-1',
          eventType: 1,
          eventName: '',
          visitId: 'v-1',
          hostname: 'example.com',
          hasData: false,
        },
        {
          createdAt: '2026-09-12T10:00:00.050Z', // 50ms later (duplicate pulse)
          urlPath: '/home',
          urlQuery: '',
          referrerDomain: '',
          eventId: 'ev-1-dup',
          eventType: 1,
          eventName: '',
          visitId: 'v-1',
          hostname: 'example.com',
          hasData: false,
        },
        {
          createdAt: '2026-09-12T10:01:00.000Z',
          urlPath: '/about',
          urlQuery: '',
          referrerDomain: '',
          eventId: 'ev-2',
          eventType: 1,
          eventName: '',
          visitId: 'v-1',
          hostname: 'example.com',
          hasData: false,
        },
      ];

      const result = reconstructSessionJourney(raw);
      expect(result.nodes.length).toBe(2);
      expect(result.nodes[0].data.urlPath).toBe('/home');
      expect(result.nodes[1].data.urlPath).toBe('/about');
    });
  });
});
