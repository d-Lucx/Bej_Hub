export type OfficeRead<T> =
  | { status: 'ready'; value: T }
  | { status: 'expired' | 'denied' | 'timeout' | 'unavailable' };

export async function readOfficeRecord<T>(path: string, signal: AbortSignal): Promise<OfficeRead<T>> {
  try {
    const response = await fetch('/api/hogwarts/' + path, { credentials: 'same-origin', cache: 'no-store', signal });
    if (response.status === 401) return { status: 'expired' };
    if (response.status === 403) return { status: 'denied' };
    if (response.ok) return { status: 'ready', value: await response.json() as T };
  } catch {
    if (signal.reason?.name === 'TimeoutError') return { status: 'timeout' };
  }
  return { status: 'unavailable' };
}

export function refreshedRecord<T>(previous: T | null, result: OfficeRead<T>): T | null {
  if (result.status === 'ready') return result.value;
  if (result.status === 'expired' || result.status === 'denied') return null;
  return previous;
}
