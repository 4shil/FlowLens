'use client';

import type { ReactNode } from 'react';
import { Empty } from '@/components/common/Empty';
import { ErrorMessage } from '@/components/common/ErrorMessage';
import styles from './Studio.module.css';

export interface WidgetCardProps {
  id: string;
  title: string;
  subtitle?: string;
  colSpan: number;
  rowSpan?: number;
  isLoading?: boolean;
  isEmpty?: boolean;
  emptyMessage?: string;
  error?: unknown;
  headerRight?: ReactNode;
  editing?: boolean;
  minColSpan?: number;
  maxColSpan?: number;
  onRemove?: (id: string) => void;
  onResize?: (id: string, nextColSpan: number) => void;
  draggable?: boolean;
  onDragStart?: (id: string) => void;
  onDragOver?: (id: string) => void;
  onDrop?: (id: string) => void;
  isDragging?: boolean;
  children: ReactNode;
}

function getSpanClass(colSpan: number): string {
  if (colSpan >= 4) return styles.span4;
  if (colSpan === 3) return styles.span3;
  if (colSpan === 2) return styles.span2;
  return styles.span1;
}

export function WidgetCard({
  id,
  title,
  subtitle,
  colSpan,
  rowSpan = 1,
  isLoading = false,
  isEmpty = false,
  emptyMessage,
  error,
  headerRight,
  editing = false,
  minColSpan = 1,
  maxColSpan = 4,
  onRemove,
  onResize,
  draggable = false,
  onDragStart,
  onDragOver,
  onDrop,
  isDragging = false,
  children,
}: WidgetCardProps) {
  return (
    <section
      aria-label={title}
      data-widget-id={id}
      draggable={editing && draggable}
      onDragStart={() => onDragStart?.(id)}
      onDragOver={e => {
        if (editing && onDragOver) {
          e.preventDefault();
          onDragOver(id);
        }
      }}
      onDrop={e => {
        if (editing && onDrop) {
          e.preventDefault();
          onDrop(id);
        }
      }}
      className={[
        styles.widgetCard,
        getSpanClass(colSpan),
        rowSpan >= 2 ? styles.rowSpan2 : '',
        isDragging ? styles.widgetCardDragging : '',
      ]
        .filter(Boolean)
        .join(' ')}
    >
      <div className={styles.widgetHeader}>
        <div>
          <h3 className={styles.widgetTitle}>{title}</h3>
          {subtitle && <p className={styles.widgetSubtitle}>{subtitle}</p>}
        </div>
        <div className={styles.widgetActions}>
          {headerRight}
          {editing && onResize && (
            <>
              <button
                type="button"
                className={styles.iconBtn}
                disabled={colSpan <= minColSpan}
                onClick={() => onResize(id, Math.max(minColSpan, colSpan - 1))}
                aria-label={`Shrink ${title}`}
                title="Shrink width"
              >
                -
              </button>
              <button
                type="button"
                className={styles.iconBtn}
                disabled={colSpan >= maxColSpan}
                onClick={() => onResize(id, Math.min(maxColSpan, colSpan + 1))}
                aria-label={`Expand ${title}`}
                title="Expand width"
              >
                +
              </button>
            </>
          )}
          {editing && onRemove && (
            <button
              type="button"
              className={styles.iconBtn}
              onClick={() => onRemove(id)}
              aria-label={`Remove ${title}`}
              title="Remove widget"
            >
              &times;
            </button>
          )}
        </div>
      </div>

      <div className={styles.widgetBody}>
        {isLoading ? (
          <div
            role="status"
            aria-busy="true"
            aria-label={`Loading ${title}`}
            className="fl-skeleton"
            style={{ width: '100%', height: 112 }}
          />
        ) : error ? (
          <ErrorMessage />
        ) : isEmpty ? (
          <Empty message={emptyMessage} />
        ) : (
          children
        )}
      </div>
    </section>
  );
}
