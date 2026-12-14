'use client';

import { useMemo } from 'react';

export interface ForecastHistoricalPoint {
  timestamp: string;
  actual: number;
  fitted: number;
  is_deviation?: boolean;
  z_score?: number;
}

export interface ForecastFuturePoint {
  timestamp: string;
  predicted: number;
  lower_80: number;
  upper_80: number;
  lower_95: number;
  upper_95: number;
}

export function TrafficForecastChart({
  historical,
  forecast,
  height = 280,
}: {
  historical: ForecastHistoricalPoint[];
  forecast: ForecastFuturePoint[];
  height?: number;
}) {
  const { points, maxY, width, padL, padR, padT, padB, plotW, plotH } = useMemo(() => {
    const combined = [
      ...historical.map((h, i) => ({
        idx: i,
        ts: h.timestamp,
        actual: h.actual,
        fitted: h.fitted,
        isDeviation: Boolean(h.is_deviation),
        kind: 'hist' as const,
      })),
      ...forecast.map((f, j) => ({
        idx: historical.length + j,
        ts: f.timestamp,
        predicted: f.predicted,
        lower95: f.lower_95,
        upper95: f.upper_95,
        lower80: f.lower_80,
        upper80: f.upper_80,
        kind: 'fut' as const,
      })),
    ];

    const ys: number[] = [];
    for (const h of historical) {
      if (Number.isFinite(h.actual)) ys.push(h.actual);
      if (Number.isFinite(h.fitted)) ys.push(h.fitted);
    }
    for (const f of forecast) {
      if (Number.isFinite(f.predicted)) ys.push(f.predicted);
      if (Number.isFinite(f.upper_95)) ys.push(f.upper_95);
    }
    const maxVal = Math.max(10, ...ys) * 1.08;
    const w = 680;
    const pl = 46;
    const pr = 18;
    const pt = 18;
    const pb = 32;
    return {
      points: combined,
      maxY: maxVal,
      width: w,
      padL: pl,
      padR: pr,
      padT: pt,
      padB: pb,
      plotW: w - pl - pr,
      plotH: height - pt - pb,
    };
  }, [historical, forecast, height]);

  if (!historical.length && !forecast.length) {
    return (
      <div
        style={{
          height,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          color: 'var(--zen-fg-muted)',
          fontSize: 12,
        }}
        data-test="forecast-chart-empty"
      >
        Train Holt-Winters forecasting to display historical traffic, predictions, and uncertainty bands.
      </div>
    );
  }

  const totalN = Math.max(2, points.length);
  const toX = (idx: number) => padL + (idx / (totalN - 1)) * plotW;
  const toY = (val: number) => padT + (1 - Math.max(0, val) / maxY) * plotH;

  const actualPath = historical
    .map((h, i) => `${i === 0 ? 'M' : 'L'} ${toX(i).toFixed(1)} ${toY(h.actual).toFixed(1)}`)
    .join(' ');
  const fittedPath = historical
    .map((h, i) => `${i === 0 ? 'M' : 'L'} ${toX(i).toFixed(1)} ${toY(h.fitted).toFixed(1)}`)
    .join(' ');

  const forecastOffset = Math.max(0, historical.length - 1);
  const forecastLine = forecast.length
    ? [
        ...(historical.length > 0
          ? [`M ${toX(forecastOffset).toFixed(1)} ${toY(historical[historical.length - 1].actual).toFixed(1)}`]
          : []),
        ...forecast.map(
          (f, j) =>
            `${historical.length === 0 && j === 0 ? 'M' : 'L'} ${toX(historical.length + j).toFixed(1)} ${toY(f.predicted).toFixed(1)}`,
        ),
      ].join(' ')
    : '';

  const band95Path =
    forecast.length >= 2
      ? [
          ...forecast.map(
            (f, j) =>
              `${j === 0 ? 'M' : 'L'} ${toX(historical.length + j).toFixed(1)} ${toY(f.upper_95).toFixed(1)}`,
          ),
          ...[...forecast]
            .reverse()
            .map(
              (f, j) =>
                `L ${toX(historical.length + (forecast.length - 1 - j)).toFixed(1)} ${toY(f.lower_95).toFixed(1)}`,
            ),
          'Z',
        ].join(' ')
      : '';

  const band80Path =
    forecast.length >= 2
      ? [
          ...forecast.map(
            (f, j) =>
              `${j === 0 ? 'M' : 'L'} ${toX(historical.length + j).toFixed(1)} ${toY(f.upper_80).toFixed(1)}`,
          ),
          ...[...forecast]
            .reverse()
            .map(
              (f, j) =>
                `L ${toX(historical.length + (forecast.length - 1 - j)).toFixed(1)} ${toY(f.lower_80).toFixed(1)}`,
            ),
          'Z',
        ].join(' ')
      : '';

  const splitX = historical.length > 0 ? toX(historical.length - 1) : padL;

  return (
    <div style={{ width: '100%' }} data-test="traffic-forecast-chart">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label="Traffic Forecast and Historical Comparison Chart"
        style={{ width: '100%', height: 'auto', maxHeight: height, display: 'block' }}
      >
        {[0, 0.25, 0.5, 0.75, 1].map(frac => {
          const y = padT + frac * plotH;
          const labelVal = Math.round(maxY * (1 - frac));
          return (
            <g key={frac}>
              <line
                x1={padL}
                x2={width - padR}
                y1={y}
                y2={y}
                stroke="var(--zen-border)"
                strokeDasharray="3 3"
              />
              <text x={padL - 6} y={y + 3} textAnchor="end" fontSize="10" fill="var(--zen-fg-muted)">
                {labelVal}
              </text>
            </g>
          );
        })}

        {band95Path && <path d={band95Path} fill="rgba(16, 185, 129, 0.12)" />}
        {band80Path && <path d={band80Path} fill="rgba(16, 185, 129, 0.22)" />}

        {historical.length > 0 && forecast.length > 0 && (
          <line
            x1={splitX}
            x2={splitX}
            y1={padT}
            y2={height - padB}
            stroke="var(--fl-border-strong, var(--zen-border))"
            strokeDasharray="4 4"
          />
        )}

        {fittedPath && (
          <path
            d={fittedPath}
            fill="none"
            stroke="#94a3b8"
            strokeWidth="1.5"
            strokeDasharray="3 3"
          />
        )}
        {actualPath && (
          <path d={actualPath} fill="none" stroke="#2563eb" strokeWidth="2.2" />
        )}
        {forecastLine && (
          <path
            d={forecastLine}
            fill="none"
            stroke="#10b981"
            strokeWidth="2.4"
            strokeDasharray="6 3"
          />
        )}

        {historical.map((h, i) =>
          h.is_deviation ? (
            <circle
              key={`dev-${h.timestamp}`}
              cx={toX(i)}
              cy={toY(h.actual)}
              r={4.5}
              fill="#ef4444"
              stroke="#ffffff"
              strokeWidth={1.2}
            >
              <title>{`Deviation at ${h.timestamp.slice(0, 16)}: actual ${h.actual} vs expected ${h.fitted} (z=${h.z_score})`}</title>
            </circle>
          ) : null,
        )}
      </svg>

      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          gap: 14,
          marginTop: 6,
          fontSize: 11,
          color: 'var(--zen-fg-muted)',
        }}
      >
        <span>
          <strong style={{ color: '#2563eb' }}>&#9473;</strong> Actual Traffic
        </span>
        <span>
          <strong style={{ color: '#94a3b8' }}>&#9476;</strong> Fitted Model
        </span>
        <span>
          <strong style={{ color: '#10b981' }}>&#9476;</strong> Forecast + 80%/95% Interval
        </span>
        <span>
          <strong style={{ color: '#ef4444' }}>&#9679;</strong> Unexpected Deviation
        </span>
      </div>
    </div>
  );
}
