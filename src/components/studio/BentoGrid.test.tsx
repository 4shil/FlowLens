import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { BentoGrid } from './BentoGrid';
import { WidgetCard } from './WidgetCard';

vi.mock('@/components/hooks', () => ({
  useMessages: () => ({
    t: (m: any) => (typeof m === 'string' ? m : m?.defaultMessage || 'Message'),
    messages: {
      noDataAvailable: { defaultMessage: 'No data available' },
      error: { defaultMessage: 'Something went wrong' },
    },
  }),
}));

describe('BentoGrid and WidgetCard', () => {
  it('renders loading skeleton, empty state, and error state', () => {
    render(
      <BentoGrid
        widgets={[
          { id: 'w1', type: 'kpi_card', title: 'Loading KPI', colSpan: 1 },
          { id: 'w2', type: 'top_pages', title: 'Empty Pages', colSpan: 2 },
          { id: 'w3', type: 'anomaly_summary', title: 'Error Summary', colSpan: 1 },
        ]}
        renderWidget={w => (
          <WidgetCard
            key={w.id}
            id={w.id}
            title={w.title}
            colSpan={w.colSpan}
            isLoading={w.id === 'w1'}
            isEmpty={w.id === 'w2'}
            error={w.id === 'w3' ? new Error('fail') : undefined}
          >
            <div>Body</div>
          </WidgetCard>
        )}
      />,
    );

    expect(screen.getByRole('status', { name: 'Loading Loading KPI' })).toBeTruthy();
    expect(screen.getByText('No data available')).toBeTruthy();
    expect(screen.getByRole('alert')).toBeTruthy();
  });

  it('triggers resize and remove callbacks in editing mode', () => {
    const onResize = vi.fn();
    const onRemove = vi.fn();

    render(
      <WidgetCard
        id="w-edit"
        title="Editable Card"
        colSpan={2}
        minColSpan={1}
        maxColSpan={4}
        editing
        onResize={onResize}
        onRemove={onRemove}
      >
        <div>Content</div>
      </WidgetCard>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Expand Editable Card' }));
    expect(onResize).toHaveBeenCalledWith('w-edit', 3);

    fireEvent.click(screen.getByRole('button', { name: 'Remove Editable Card' }));
    expect(onRemove).toHaveBeenCalledWith('w-edit');
  });
});
