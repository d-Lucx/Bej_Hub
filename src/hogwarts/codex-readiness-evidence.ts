import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { stat, readdir, readFile } from 'node:fs/promises';
import { isAbsolute, join } from 'node:path';
import { z } from 'zod';

export interface OperatorCodexReadiness {
  at: string;
  executableSha256: string;
  compatible: boolean;
  terminationConfirmed: boolean;
  reason: string;
}

const ReadinessResult = z
  .object({
    at: z.iso.datetime(),
    executableSha256: z.string().regex(/^[a-f0-9]{64}$/),
    compatible: z.boolean(),
    terminationConfirmed: z.boolean(),
    reason: z.string(),
  })
  .passthrough();

export async function readLatestCodexReadiness(diagnosticsDir = join(process.cwd(), 'data', 'diagnostics')): Promise<OperatorCodexReadiness | null> {
  try {
    const entries = (await readdir(diagnosticsDir, { withFileTypes: true }))
      .filter(d => d.isDirectory() && d.name.startsWith('codex-control-'))
      .map(d => d.name);
    let latest: OperatorCodexReadiness | null = null;
    for (const dirName of entries) {
      try {
        const raw = JSON.parse(await readFile(join(diagnosticsDir, dirName, 'result.json'), 'utf8'));
        const parsed = ReadinessResult.parse(raw);
        if (!latest || parsed.at > latest.at) {
          latest = {
            at: parsed.at,
            executableSha256: parsed.executableSha256,
            compatible: parsed.compatible,
            terminationConfirmed: parsed.terminationConfirmed,
            reason: parsed.reason,
          };
        }
      } catch {
        // Ignore partial or malformed diagnostic folders.
      }
    }
    return latest;
  } catch {
    return null;
  }
}

export async function matchesConfiguredCodexReadiness(
  readiness: OperatorCodexReadiness | null,
  executable = process.env.BEJ_HOGWARTS_CODEX_EXECUTABLE?.trim(),
): Promise<boolean> {
  if (!readiness?.compatible || !readiness.terminationConfirmed || !executable || !isAbsolute(executable)) return false;
  try {
    const before = await stat(executable, { bigint: true });
    if (!before.isFile()) return false;
    const hash = createHash('sha256');
    for await (const chunk of createReadStream(executable)) hash.update(chunk);
    const after = await stat(executable, { bigint: true });
    return before.dev === after.dev && before.ino === after.ino && before.size === after.size &&
      before.mtimeNs === after.mtimeNs && before.ctimeNs === after.ctimeNs &&
      hash.digest('hex') === readiness.executableSha256;
  } catch {
    return false;
  }
}
