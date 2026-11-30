import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { useJourneyPlayback } from './useJourneyPlayback';

describe('useJourneyPlayback', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  test('initializes with step 0 and stopped state', () => {
    const { result } = renderHook(() => useJourneyPlayback({ totalSteps: 5 }));

    expect(result.current.isPlaying).toBe(false);
    expect(result.current.currentStepIndex).toBe(0);
    expect(result.current.activeNodeId).toBe('step-1');
    expect(result.current.activeEdgeId).toBeNull();
    expect(result.current.progressPercent).toBe(0);
  });

  test('steps forward, backward, and seeks correctly', () => {
    const { result } = renderHook(() => useJourneyPlayback({ totalSteps: 4 }));

    act(() => {
      result.current.nextStep();
    });
    expect(result.current.currentStepIndex).toBe(1);
    expect(result.current.activeNodeId).toBe('step-2');
    expect(result.current.activeEdgeId).toBe('e-step-1-step-2');
    expect(result.current.progressPercent).toBe(33);

    act(() => {
      result.current.seekToStep(3);
    });
    expect(result.current.currentStepIndex).toBe(3);
    expect(result.current.activeNodeId).toBe('step-4');
    expect(result.current.progressPercent).toBe(100);

    act(() => {
      result.current.prevStep();
    });
    expect(result.current.currentStepIndex).toBe(2);
  });

  test('automatically advances on play and stops at final step', () => {
    const { result } = renderHook(() =>
      useJourneyPlayback({ totalSteps: 3, baseIntervalMs: 1000 }),
    );

    act(() => {
      result.current.play();
    });
    expect(result.current.isPlaying).toBe(true);

    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(result.current.currentStepIndex).toBe(1);

    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(result.current.currentStepIndex).toBe(2);
    expect(result.current.isPlaying).toBe(false); // stopped at end
  });

  test('adjusts speed multipliers', () => {
    const { result } = renderHook(() =>
      useJourneyPlayback({ totalSteps: 3, baseIntervalMs: 1000 }),
    );

    act(() => {
      result.current.setSpeed(2);
      result.current.play();
    });

    // At 2x speed, interval is 500ms
    act(() => {
      vi.advanceTimersByTime(500);
    });
    expect(result.current.currentStepIndex).toBe(1);
  });
});
