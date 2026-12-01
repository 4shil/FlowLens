'use client';

import { useState } from 'react';
import {
  useCountryNames,
  useLocale,
  useRealtimeQuery,
  useWebsiteMetricsQuery,
} from '@/components/hooks';
import { WorldMap } from '@/components/metrics/WorldMap';
import type { WidgetInstance } from '@/lib/studio/types';
import { getWidgetDefinition } from '@/lib/studio/widget-registry';
import { WidgetCard, type WidgetCardProps } from '../WidgetCard';

export function WorldMapWidget({
  websiteId,
  widget,
  cardProps,
}: {
  websiteId: string;
  widget: WidgetInstance;
  cardProps?: Partial<WidgetCardProps>;
}) {
  const def = getWidgetDefinition(widget.type);
  const { locale } = useLocale();
  const { countryNames } = useCountryNames(locale);
  const {
    data: countryData,
    isLoading,
    error,
  } = useWebsiteMetricsQuery(websiteId, {
    type: 'country',
    limit: 50,
  });
  const { data: realtimeData } = useRealtimeQuery(websiteId);
  const [selectedCountry, setSelectedCountry] = useState<string | null>(null);

  const countries = (countryData || []).filter(c => c.x);
  const topCountries = countries.slice(0, widget.config?.limit || 5);
  const activeCountryCodes = new Set(Object.keys((realtimeData as any)?.countries || {}));

  const selectedEntry = selectedCountry ? countries.find(c => c.x === selectedCountry) : null;

  return (
    <WidgetCard
      id={widget.id}
      title={widget.title}
      subtitle={widget.subtitle}
      colSpan={widget.colSpan}
      rowSpan={widget.rowSpan}
      minColSpan={def.minColSpan}
      maxColSpan={def.maxColSpan}
      isLoading={isLoading}
      error={error}
      headerRight={
        selectedCountry ? (
          <button
            type="button"
            onClick={() => setSelectedCountry(null)}
            style={{
              fontSize: 11,
              padding: '3px 8px',
              borderRadius: 999,
              border: '1px solid var(--fl-border-subtle)',
              background: 'var(--fl-nav-active-bg)',
              color: 'var(--fl-nav-active-fg)',
              cursor: 'pointer',
            }}
          >
            {countryNames[selectedCountry] || selectedCountry} &times;
          </button>
        ) : undefined
      }
      {...cardProps}
    >
      <div
        data-test="studio-world-map"
        style={{ display: 'flex', flexDirection: 'column', gap: 10 }}
      >
        <div style={{ minHeight: 210, width: '100%' }}>
          <WorldMap websiteId={websiteId} data={selectedEntry ? [selectedEntry] : countryData} />
        </div>

        {topCountries.length > 0 ? (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {topCountries.map(c => {
              const isSelected = selectedCountry === c.x;
              const isLive = activeCountryCodes.has(c.x);
              return (
                <button
                  key={c.x}
                  type="button"
                  onClick={() => setSelectedCountry(isSelected ? null : c.x)}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                    padding: '4px 10px',
                    borderRadius: 999,
                    border: '1px solid var(--fl-border-subtle)',
                    background: isSelected
                      ? 'var(--fl-nav-active-bg)'
                      : 'var(--zen-surface-sunken)',
                    color: isSelected ? 'var(--fl-nav-active-fg)' : 'var(--zen-fg)',
                    fontSize: 11,
                    fontWeight: 500,
                    cursor: 'pointer',
                  }}
                >
                  {isLive && (
                    <span
                      title="Active recently"
                      style={{
                        width: 6,
                        height: 6,
                        borderRadius: 999,
                        background: '#22c55e',
                      }}
                    />
                  )}
                  <span>{countryNames[c.x] || c.x}</span>
                  <strong>{c.y}</strong>
                </button>
              );
            })}
          </div>
        ) : (
          <div style={{ fontSize: 12, color: 'var(--zen-fg-muted)' }}>
            No country-level visitor records in this date range yet.
          </div>
        )}
      </div>
    </WidgetCard>
  );
}
