import type React from 'react';
import { Activity, Clock, Eye, FileText, Flag, LogIn, Repeat, Timer } from '@/components/icons';
import type { JourneySessionStats } from '@/lib/journey-engine';
import styles from './JourneyStatsCard.module.css';

export interface JourneyStatsCardProps {
  stats: JourneySessionStats;
  className?: string;
}

export const JourneyStatsCard: React.FC<JourneyStatsCardProps> = ({ stats, className }) => {
  const {
    totalEvents,
    pageCount,
    eventCount,
    errorCount,
    uniquePageCount,
    observedDurationText,
    entryPage,
    lastPage,
    mostRevisitedPage,
    loopCount,
    averageTransitionTimeText,
  } = stats;

  return (
    <div
      className={`${styles.statsContainer} ${className || ''}`}
      data-test="journey-stats-card"
      data-testid="journey-stats-card"
    >
      <div className={styles.header}>
        <div className={styles.title}>
          <Activity size={16} color="#38bdf8" />
          <span>Session Journey Metrics</span>
        </div>
        <div
          className={styles.pillBadge}
          style={{ background: 'rgba(56, 189, 248, 0.15)', color: '#38bdf8' }}
        >
          {totalEvents} {totalEvents === 1 ? 'Step' : 'Steps'}
        </div>
      </div>

      <div className={styles.grid}>
        <div className={styles.statItem}>
          <span className={styles.statLabel}>
            <Clock size={12} /> Duration
          </span>
          <span className={`${styles.statValue} ${styles.statValueHighlight}`}>
            {observedDurationText}
          </span>
        </div>

        <div className={styles.statItem}>
          <span className={styles.statLabel}>
            <FileText size={12} /> Unique Pages
          </span>
          <span className={styles.statValue}>{uniquePageCount}</span>
        </div>

        <div className={styles.statItem}>
          <span className={styles.statLabel}>
            <Timer size={12} /> Avg Step
          </span>
          <span className={styles.statValue}>{averageTransitionTimeText}</span>
        </div>

        <div className={styles.statItem}>
          <span className={styles.statLabel}>
            <Repeat size={12} /> Loops
          </span>
          <span
            className={styles.statValue}
            style={{ color: loopCount > 0 ? '#f97316' : 'var(--zen-fg)' }}
          >
            {loopCount}
          </span>
        </div>
      </div>

      <div className={styles.detailsList}>
        <div className={styles.detailRow}>
          <span className={styles.detailKey}>
            <LogIn size={13} color="#22c55e" /> Entry Page
          </span>
          <span className={styles.detailVal} title={entryPage || 'None'}>
            {entryPage || '—'}
          </span>
        </div>

        <div className={styles.detailRow}>
          <span className={styles.detailKey}>
            <Flag size={13} color="#94a3b8" /> Exit Page
          </span>
          <span className={styles.detailVal} title={lastPage || 'None'}>
            {lastPage || '—'}
          </span>
        </div>

        <div className={styles.detailRow}>
          <span className={styles.detailKey}>
            <Repeat size={13} color="#f97316" /> Most Revisited
          </span>
          <span
            className={styles.detailVal}
            title={
              mostRevisitedPage
                ? `${mostRevisitedPage.path} (${mostRevisitedPage.count} visits)`
                : 'None'
            }
          >
            {mostRevisitedPage ? `${mostRevisitedPage.path} (${mostRevisitedPage.count}x)` : '—'}
          </span>
        </div>

        <div className={styles.detailRow}>
          <span className={styles.detailKey}>
            <Eye size={13} color="#38bdf8" /> Breakdown
          </span>
          <span className={styles.detailVal}>
            {pageCount} views &bull; {eventCount} events
            {errorCount > 0 ? ` \u2022 ${errorCount} errors` : ''}
          </span>
        </div>
      </div>
    </div>
  );
};
