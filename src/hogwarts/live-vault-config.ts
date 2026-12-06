export const DEFAULT_LIVE_VAULT_ROOT = 'C:\\Users\\Renelyn\\Documents\\Bej Hub';

export function configuredLiveVaultRoot() {
  return process.platform === 'win32' && process.env.BEJ_HUB_LIVE_VAULT === '1' &&
    process.env.NODE_ENV !== 'test' && process.env.NODE_TEST_CONTEXT === undefined &&
    !process.env.CI && !process.env.BEJ_PUBLIC_URL && process.env.BEJ_HOGWARTS_REMOTE !== 'true' &&
    process.env.RENDER !== 'true'
    ? process.env.BEJ_HUB_LIVE_VAULT_ROOT ?? DEFAULT_LIVE_VAULT_ROOT
    : undefined;
}
