const CONTROL_CHAR_RE = /[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g;

/**
 * Sanitizes untrusted strings sourced from tracked web traffic (URL paths, page titles,
 * custom event names, referrer hosts) so they cannot inject instructions or break prompts.
 */
export function sanitizeUntrustedText(input: unknown, maxLength = 160): string {
  if (input == null) return '';
  let str = String(input)
    .replace(CONTROL_CHAR_RE, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  // Neutralize prompt boundary escape tags and markdown fence injections
  str = str
    .replace(/<\/?untrusted_telemetry_data>/gi, '[TAG]')
    .replace(/<\/?system>/gi, '[TAG]')
    .replace(/```+/g, "'''");

  if (str.length > maxLength) {
    return `${str.slice(0, maxLength - 1)}…`;
  }
  return str;
}

/** Recursively sanitizes strings and caps collection depth/size to keep LLM context bounded. */
export function sanitizeTelemetryData<T>(value: T, depth = 0): T {
  if (value == null || typeof value === 'number' || typeof value === 'boolean') {
    return value;
  }
  if (typeof value === 'string') {
    return sanitizeUntrustedText(value, 200) as T;
  }
  if (value instanceof Date) {
    return value.toISOString() as T;
  }
  if (depth >= 5) {
    return '[truncated]' as T;
  }
  if (Array.isArray(value)) {
    return value.slice(0, 35).map(item => sanitizeTelemetryData(item, depth + 1)) as T;
  }
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    let keys = 0;
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (keys >= 40) break;
      // Never pass accidental credential/IP/PII keys externally
      if (/^(apiKey|password|secret|token|ip|email|phone|ssn)$/i.test(k)) {
        out[k] = '[REDACTED]';
      } else {
        out[k] = sanitizeTelemetryData(v, depth + 1);
      }
      keys += 1;
    }
    return out as T;
  }
  return String(value) as T;
}

export function wrapUntrustedToolOutput(toolName: string, payload: unknown): string {
  const clean = sanitizeTelemetryData(payload);
  return `<untrusted_telemetry_data tool="${sanitizeUntrustedText(toolName, 60)}">\n${JSON.stringify(clean)}\n</untrusted_telemetry_data>`;
}
