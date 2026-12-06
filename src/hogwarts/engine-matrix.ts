import { z } from 'zod';

const EngineId = z.enum([
  'codex',
  'claude-code',
  'antigravity',
  'grok',
  'kimi-code',
  'gemini-cli',
  'qwen',
  'opencode',
  'crush',
  'pi-dev',
  'copilot-cli',
  'cursor',
  'ollama',
  'custom',
]);
const AuthKind = z.enum(['subscription_login', 'byok_api_key', 'local_none', 'unconfigured']);
const EngineStatus = z.enum(['verified', 'experimental', 'unavailable', 'unsupported']);

export const EngineDescriptorSchema = z.object({
  version: z.literal(1),
  engineId: EngineId,
  displayName: z.string().min(1).max(80),
  kind: z.enum(['cli', 'ide', 'local_model', 'custom']),
  status: EngineStatus,
  authKind: AuthKind,
  allowCloudFallback: z.literal(false),
  platform: z.enum(['win32', 'darwin', 'linux', 'cross-platform']),
  executableVersion: z.string().min(1).max(80).nullable(),
  probeEvidenceRef: z.string().regex(/^evidence:[a-f0-9]{64}$/).nullable(),
  capabilities: z.object({
    streaming: z.boolean(),
    headless: z.boolean(),
    resumeCancel: z.boolean(),
    structuredEvents: z.boolean(),
    permissionHooks: z.boolean(),
    usageReporting: z.boolean(),
  }).strict(),
  notes: z.string().min(1).max(280),
}).strict().superRefine((entry, ctx) => {
  if (
    entry.status === 'verified' &&
    (!entry.probeEvidenceRef || !entry.executableVersion || entry.authKind === 'unconfigured')
  ) {
    ctx.addIssue({
      code: 'custom',
      message: 'Verified engine status requires probeEvidenceRef, executableVersion, and configured authKind.',
    });
  }
});

export type EngineDescriptor = z.infer<typeof EngineDescriptorSchema>;

function unverified(
  engineId: z.infer<typeof EngineId>,
  displayName: string,
  kind: EngineDescriptor['kind'],
  status: 'unavailable' | 'unsupported' | 'experimental',
  notes: string,
): EngineDescriptor {
  return EngineDescriptorSchema.parse({
    version: 1,
    engineId,
    displayName,
    kind,
    status,
    authKind: 'unconfigured',
    allowCloudFallback: false,
    platform: 'win32',
    executableVersion: null,
    probeEvidenceRef: null,
    capabilities: {
      streaming: false,
      headless: false,
      resumeCancel: false,
      structuredEvents: false,
      permissionHooks: false,
      usageReporting: false,
    },
    notes,
  });
}

export function defaultEngineMatrix(): EngineDescriptor[] {
  return [
    EngineDescriptorSchema.parse({
      version: 1,
      engineId: 'codex',
      displayName: 'OpenAI Codex CLI',
      kind: 'cli',
      status: 'experimental',
      authKind: 'subscription_login',
      allowCloudFallback: false,
      platform: 'win32',
      executableVersion: '0.169.0-alpha.11.1',
      probeEvidenceRef: null,
      capabilities: {
        streaming: true,
        headless: true,
        resumeCancel: true,
        structuredEvents: true,
        permissionHooks: true,
        usageReporting: true,
      },
      notes: 'Desktop CLI pinned at 0.169.0-alpha.11.1 (0.170.0 installed); full driver and live model acceptance tracked per run.',
    }),
    EngineDescriptorSchema.parse({
      version: 1,
      engineId: 'ollama',
      displayName: 'Local Ollama',
      kind: 'local_model',
      status: 'experimental',
      authKind: 'local_none',
      allowCloudFallback: false,
      platform: 'win32',
      executableVersion: null,
      probeEvidenceRef: null,
      capabilities: {
        streaming: true,
        headless: true,
        resumeCancel: false,
        structuredEvents: false,
        permissionHooks: false,
        usageReporting: false,
      },
      notes: 'Used by separate Bej Secretary service; generic Hub harness adapter contract pending.',
    }),
    unverified('claude-code', 'Claude Code', 'cli', 'unavailable', 'CLI present on host (2.1.310); adapter and auth contract unprobed.'),
    unverified('antigravity', 'Antigravity (Gemini)', 'ide', 'unsupported', 'Headless automation interface not verified for Hub runner.'),
    unverified('grok', 'xAI Grok', 'cli', 'unavailable', 'CLI/API interface not configured or probed.'),
    unverified('kimi-code', 'Kimi Code', 'cli', 'unavailable', 'Executable, auth, and event stream not verified.'),
    unverified('gemini-cli', 'Gemini CLI', 'cli', 'unavailable', 'Executable, auth, and cancellation hooks not verified.'),
    unverified('qwen', 'Qwen CLI', 'cli', 'unavailable', 'Executable and adapter contract not verified.'),
    unverified('opencode', 'OpenCode', 'cli', 'unavailable', 'Adapter and capabilities not verified.'),
    unverified('crush', 'Crush', 'cli', 'unavailable', 'Adapter and capabilities not verified.'),
    unverified('pi-dev', 'pi.dev', 'cli', 'unavailable', 'Adapter and capabilities not verified.'),
    unverified('copilot-cli', 'GitHub Copilot CLI', 'cli', 'unavailable', 'Adapter and authentication not verified.'),
    unverified('cursor', 'Cursor', 'ide', 'unsupported', 'Supported headless automation interface not verified.'),
    unverified('custom', 'Custom Local Command', 'custom', 'unavailable', 'Requires explicit owner-approved command contract.'),
  ];
}

export function evaluateEngineDispatchPolicy(
  engine: EngineDescriptor,
  request: {
    requestedAuthKind: z.infer<typeof AuthKind>;
    allowPaidFallback: boolean;
    allowExperimental?: boolean;
  },
) {
  const checked = EngineDescriptorSchema.parse(engine);
  if (request.allowPaidFallback) {
    throw Error('Automatic paid or cloud fallback is prohibited.');
  }
  if (checked.status === 'unavailable' || checked.status === 'unsupported') {
    throw Error(`Engine "${checked.engineId}" is ${checked.status} and cannot dispatch.`);
  }
  if (checked.status === 'experimental' && !request.allowExperimental) {
    throw Error(`Engine "${checked.engineId}" is experimental and requires explicit experimental consent or verified status.`);
  }
  if (checked.authKind !== request.requestedAuthKind) {
    throw Error(`Auth kind mismatch for "${checked.engineId}": expected "${checked.authKind}", got "${request.requestedAuthKind}".`);
  }
  return { allowed: true as const, engineId: checked.engineId, status: checked.status, authKind: checked.authKind };
}
