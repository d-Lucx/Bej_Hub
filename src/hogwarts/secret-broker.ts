import { z } from 'zod';

export const SecretReferenceSchema = z.string().regex(/^secret:[a-z0-9_-]{3,64}$/);
export const SecretProviderSchema = z.enum(['codex', 'discord', 'secretary', 'supabase', 'ollama']);

export type SecretProvider = z.infer<typeof SecretProviderSchema>;

export interface RegisteredSecretEntry {
  ref: string;
  provider: SecretProvider;
  envVar: string;
  value: string;
}

export interface RedactedSecretDescriptor {
  ref: string;
  provider: SecretProvider;
  envVar: string;
  configured: boolean;
}

/**
 * Isolated credential reference broker. Exposes only opaque `secret:<id>` metadata and resolves
 * values strictly to the owning provider without leaking secret values into error messages.
 */
export function createScopedSecretBroker(entries: RegisteredSecretEntry[]) {
  const byRef = new Map<string, RegisteredSecretEntry>();
  for (const entry of entries) {
    const ref = SecretReferenceSchema.parse(entry.ref);
    const provider = SecretProviderSchema.parse(entry.provider);
    if (!/^[A-Z0-9_]{2,64}$/.test(entry.envVar)) {
      throw Error(`Invalid environment variable name for ${ref}.`);
    }
    if (byRef.has(ref)) throw Error(`Duplicate secret reference "${ref}".`);
    byRef.set(ref, { ref, provider, envVar: entry.envVar, value: entry.value });
  }

  return {
    listRedacted(): RedactedSecretDescriptor[] {
      return [...byRef.values()].map(({ ref, provider, envVar, value }) => ({
        ref,
        provider,
        envVar,
        configured: value.length > 0,
      }));
    },

    resolveForProvider(refInput: string, requestingProvider: SecretProvider): string {
      const ref = SecretReferenceSchema.parse(refInput);
      const target = byRef.get(ref);
      if (!target) throw Error(`Unknown secret reference "${ref}".`);
      if (target.provider !== requestingProvider) {
        throw Error(`Secret "${ref}" belongs to another provider scope and cannot be read by "${requestingProvider}".`);
      }
      if (!target.value) {
        throw Error(`Secret "${ref}" is registered but unconfigured.`);
      }
      return target.value;
    },
  };
}
