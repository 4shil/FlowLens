'use client';

import { type ReactNode, useState } from 'react';
import type { WidgetInstance } from '@/lib/studio/types';
import styles from './Studio.module.css';

export interface BentoGridProps {
  widgets: WidgetInstance[];
  editing?: boolean;
  onReorder?: (sourceId: string, targetId: string) => void;
  renderWidget: (
    widget: WidgetInstance,
    dragHandlers: {
      isDragging: boolean;
      onDragStart: (id: string) => void;
      onDragOver: (id: string) => void;
      onDrop: (id: string) => void;
    },
  ) => ReactNode;
}

export function BentoGrid({ widgets, editing = false, onReorder, renderWidget }: BentoGridProps) {
  const [draggingId, setDraggingId] = useState<string | null>(null);

  return (
    <div className={styles.bentoGrid} data-test="studio-bento-grid">
      {widgets.map(widget =>
        renderWidget(widget, {
          isDragging: draggingId === widget.id,
          onDragStart: id => {
            if (editing) setDraggingId(id);
          },
          onDragOver: () => {},
          onDrop: targetId => {
            if (editing && draggingId && draggingId !== targetId) {
              onReorder?.(draggingId, targetId);
            }
            setDraggingId(null);
          },
        }),
      )}
    </div>
  );
}
