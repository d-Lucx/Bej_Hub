import { createHash } from 'node:crypto';
import { SecretReferenceSchema } from './secret-broker.ts';

const SENSITIVE_TEXT_PATTERNS: readonly RegExp[] = [
  /\bsk-[A-Za-z0-9_-]{8,}\b/g,
  /\bBearer\s+[A-Za-z0-9._-]{8,}\b/gi,
  /\b(?:api[_-]?key|password|secret|cookie|token)\s*[:=]\s*\S+/gi,
  /[A-Za-z]:\\[^\s"']*(?:auth\.json|\.env(?:\.\S+)?)/gi,
  /\b(?:auth\.json|\.env)\b/gi,
];

const STRIPPED_KEYS = new Set([
  'secretRefs',
  'approvalDigest',
  'brief',
  'prompt',
  'launchDirectory',
  'tokens',
  'access_token',
  'refresh_token',
  'id_token',
]);

/** Replaces secret-like tokens or auth paths in log/note text with `[REDACTED]`. */
export function redactAuditText(value: string): string {
  let out = value;
  for (const pattern of SENSITIVE_TEXT_PATTERNS) {
    out = out.replace(pattern, '[REDACTED]');
  }
  return out;
}

/** Returns true if text contains forbidden credential or auth-file patterns. */
export function containsUnsafeCredentialText(value: string): boolean {
  return SENSITIVE_TEXT_PATTERNS.some(pattern => {
    pattern.lastIndex = 0;
    return pattern.test(value);
  });
}

export interface AuditExportEntry {
  [key: string]: unknown;
}

export interface RedactedAuditExport {
  version: 1;
  exportedAt: string;
  redactedFieldCount: number;
  entries: Array<Record<string, unknown>>;
  digest: string;
}

/** Serializes operator/ledger entries into a secret-scrubbed, hashed audit export. */
export function buildRedactedAuditExport(input: {
  exportedAt?: string;
  entries: readonly AuditExportEntry[];
}): RedactedAuditExport {
  let redactedFieldCount = 0;
  const entries = input.entries.slice(0, 200).map(raw => {
    const clean: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(raw)) {
      if (key === 'secretRefs' && Array.isArray(value)) {
        clean.secretRefCount = value.filter(v => SecretReferenceSchema.safeParse(v).success).length;
        redactedFieldCount += 1;
        continue;
      }
      if (STRIPPED_KEYS.has(key)) {
        redactedFieldCount += 1;
        continue;
      }
      if (typeof value === 'string') {
        const redacted = redactAuditText(value);
        if (redacted !== value) redactedFieldCount += 1;
        clean[key] = redacted.slice(0, 512);
        continue;
      }
      if (typeof value === 'number' || typeof value === 'boolean' || value === null) {
        clean[key] = value;
      }
    }
    return clean;
  });

  const exportedAt = input.exportedAt ?? new Date().toISOString();
  const digest = createHash('sha256')
    .update(JSON.stringify({ version: 1, exportedAt, redactedFieldCount, entries }))
    .digest('hex');

  return { version: 1, exportedAt, redactedFieldCount, entries, digest };
}
