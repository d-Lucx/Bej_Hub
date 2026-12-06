/** Normalize a manifest reference only. The vault broker resolves real paths and grants. */
export function normalizeVaultPath(rawPath: string, vaultRoot?: string) {
  let path = rawPath.replaceAll('\\', '/');
  if (/^(?:[A-Za-z]:|\/)/.test(path)) {
    const root = vaultRoot?.replaceAll('\\', '/').replace(/\/+$/, '');
    const windowsPath = /^[A-Za-z]:\//.test(path);
    const prefix = `${root}/`;
    const inRoot = windowsPath ? path.toLowerCase().startsWith(prefix.toLowerCase()) : path.startsWith(prefix);
    if (!root || !inRoot) throw new Error('Invalid vault path or directory escape.');
    path = path.slice(prefix.length);
  }
  const segments = path.split('/');
  if (segments.some(segment => !segment || segment !== segment.trim() || /[. ]$/.test(segment) ||
    /[<>:"|?*\u0000-\u001F~]/.test(segment) ||
    /^(?:con|prn|aux|nul|conin\$|conout\$|com[0-9¹²³]|lpt[0-9¹²³])(?:\.|$)/i.test(segment))) {
    throw new Error('Invalid vault path or directory escape.');
  }
  return path;
}

export function previewVaultEntry(rawPath: string, options: { vaultRoot?: string; restricted?: boolean } = {}) {
  const path = normalizeVaultPath(rawPath, options.vaultRoot);
  const segments = path.split('/').map(segment => segment.toLowerCase());
  const secretary = segments[0] === 'secretary';
  const restricted = !!options.restricted || segments.some(isRestrictedVaultSegment);
  return { path, secretary, restricted, readOnly: true as const, codexEligible: false as const };
}

export function isRestrictedVaultSegment(segment: string) {
  return /^(?:the[ _-]+)?restricted[ _-]+section(?:\..*)?$/i.test(segment.normalize('NFKC'));
}

interface LessonVersion {
  id: string;
  path: string;
  version: number;
  status: 'active' | 'pending_approval' | 'superseded';
}

/** Propose a superseding record for the broker. The current lesson remains intact. */
export function previewLessonUndo(lesson: LessonVersion, expectedVersion: number, now = new Date()) {
  if (!Number.isSafeInteger(expectedVersion) || expectedVersion < 1 || expectedVersion >= Number.MAX_SAFE_INTEGER || lesson.version !== expectedVersion || lesson.status !== 'active') {
    throw new Error('The active lesson version changed. Review it again.');
  }
  const entry = previewVaultEntry(lesson.path);
  if (entry.restricted || !/^Agents\/[a-z][a-z0-9-]*\/lessons\/.+$/i.test(entry.path)) {
    throw new Error('Only scoped agent lessons support an undo proposal.');
  }
  return {
    id: lesson.id,
    path: entry.path,
    version: expectedVersion + 1,
    supersedesVersion: expectedVersion,
    status: 'superseded' as const,
    recordedAt: now.toISOString(),
  };
}
