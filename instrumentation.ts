export async function register() {
  if (process.env.NEXT_RUNTIME === 'nodejs' && process.env.BEJ_HUB_LIVE_VAULT === '1') {
    const {startLiveVault} = await import('./src/hogwarts/live-vault.ts');
    await startLiveVault();
  }
}
