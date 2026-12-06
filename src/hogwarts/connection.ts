export function connectionState(lastReceipt: number|null, now = Date.now()): 'not_connected'|'online'|'unreachable' {
  return lastReceipt === null ? 'not_connected' : now-lastReceipt <= 45000 && now >= lastReceipt ? 'online' : 'unreachable';
}
export function hostedOffice(env = process.env) { return env.RENDER === 'true' || !!env.BEJ_PUBLIC_URL || env.BEJ_HOGWARTS_REMOTE === 'true'; }

export function liveSecretaryEnabled(env = process.env) {
  return env.BEJ_HUB_LIVE_SECRETARY === '1' && !hostedOffice(env) && !env.CI &&
    env.NODE_ENV !== 'test' && env.NODE_TEST_CONTEXT === undefined;
}

export function liveSecretaryActionsEnabled(env = process.env) {
  return liveSecretaryEnabled(env) && env.BEJ_HUB_LIVE_SECRETARY_ACTIONS === '1';
}

export function liveOutlookEnabled(env = process.env) {
  return env.BEJ_HUB_LIVE_OUTLOOK === '1' && !hostedOffice(env) && !env.CI &&
    env.NODE_ENV !== 'test' && env.NODE_TEST_CONTEXT === undefined;
}

export function liveCodexEnabled(env = process.env) {
  return process.platform==='win32' && env.BEJ_HUB_LIVE_CODEX==='1' && !hostedOffice(env) && !env.CI &&
    env.NODE_ENV!=='test' && env.NODE_TEST_CONTEXT===undefined;
}

export function liveDiscordEnabled(env = process.env) {
  return env.BEJ_HUB_LIVE_DISCORD==='1' && !hostedOffice(env) && !env.CI &&
    env.NODE_ENV!=='test' && env.NODE_TEST_CONTEXT===undefined;
}
