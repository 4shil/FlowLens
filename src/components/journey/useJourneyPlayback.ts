import { useCallback, useEffect, useRef, useState } from 'react';

export type PlaybackSpeed = 0.5 | 1 | 2;

export interface JourneyPlaybackOptions {
  totalSteps: number;
  baseIntervalMs?: number;
  onStepChange?: (stepIndex: number) => void;
}

export interface JourneyPlaybackState {
  isPlaying: boolean;
  currentStepIndex: number;
  speed: PlaybackSpeed;
  progressPercent: number;
  activeNodeId: string | null;
  activeEdgeId: string | null;
  play: () => void;
  pause: () => void;
  togglePlay: () => void;
  restart: () => void;
  nextStep: () => void;
  prevStep: () => void;
  seekToStep: (stepIndex: number) => void;
  setSpeed: (speed: PlaybackSpeed) => void;
}

export function useJourneyPlayback({
  totalSteps,
  baseIntervalMs = 1400,
  onStepChange,
}: JourneyPlaybackOptions): JourneyPlaybackState {
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentStepIndex, setCurrentStepIndex] = useState(0);
  const [speed, setSpeed] = useState<PlaybackSpeed>(1);
  const timerRef = useRef<NodeJS.Timeout | null>(null);

  const safeTotal = Math.max(0, totalSteps);

  const clearTimer = useCallback(() => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const seekToStep = useCallback(
    (index: number) => {
      if (safeTotal === 0) {
        setCurrentStepIndex(0);
        return;
      }
      const clamped = Math.max(0, Math.min(index, safeTotal - 1));
      setCurrentStepIndex(clamped);
      onStepChange?.(clamped);
    },
    [safeTotal, onStepChange],
  );

  const nextStep = useCallback(() => {
    if (safeTotal <= 1) return;
    setCurrentStepIndex(prev => {
      if (prev >= safeTotal - 1) {
        setIsPlaying(false);
        return prev;
      }
      const next = prev + 1;
      onStepChange?.(next);
      return next;
    });
  }, [safeTotal, onStepChange]);

  const prevStep = useCallback(() => {
    if (safeTotal <= 1) return;
    setCurrentStepIndex(prev => {
      const next = Math.max(0, prev - 1);
      onStepChange?.(next);
      return next;
    });
  }, [safeTotal, onStepChange]);

  const play = useCallback(() => {
    if (safeTotal <= 1) return;
    if (currentStepIndex >= safeTotal - 1) {
      seekToStep(0);
    }
    setIsPlaying(true);
  }, [safeTotal, currentStepIndex, seekToStep]);

  const pause = useCallback(() => {
    setIsPlaying(false);
  }, []);

  const togglePlay = useCallback(() => {
    if (isPlaying) {
      pause();
    } else {
      play();
    }
  }, [isPlaying, pause, play]);

  const restart = useCallback(() => {
    seekToStep(0);
    play();
  }, [seekToStep, play]);

  useEffect(() => {
    if (!isPlaying || safeTotal <= 1) {
      clearTimer();
      return;
    }

    const interval = Math.max(200, Math.round(baseIntervalMs / speed));
    timerRef.current = setInterval(() => {
      setCurrentStepIndex(prev => {
        if (prev >= safeTotal - 1) {
          setIsPlaying(false);
          clearTimer();
          return prev;
        }
        const next = prev + 1;
        if (next >= safeTotal - 1) {
          setIsPlaying(false);
          clearTimer();
        }
        onStepChange?.(next);
        return next;
      });
    }, interval);

    return () => {
      clearTimer();
    };
  }, [isPlaying, speed, safeTotal, baseIntervalMs, clearTimer, onStepChange]);

  const progressPercent =
    safeTotal > 1 ? Math.round((currentStepIndex / (safeTotal - 1)) * 100) : 100;
  const activeNodeId = safeTotal > 0 ? `step-${currentStepIndex + 1}` : null;
  const activeEdgeId =
    currentStepIndex > 0 ? `e-step-${currentStepIndex}-step-${currentStepIndex + 1}` : null;

  return {
    isPlaying,
    currentStepIndex,
    speed,
    progressPercent,
    activeNodeId,
    activeEdgeId,
    play,
    pause,
    togglePlay,
    restart,
    nextStep,
    prevStep,
    seekToStep,
    setSpeed,
  };
}
