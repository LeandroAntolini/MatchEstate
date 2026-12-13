export type GlobalViewMode = 'meu' | 'agencia';

const keyFor = (userId: string) => `matchestate:view-mode:${userId}`;

export function readViewPreference(userId: string): GlobalViewMode | null {
  try {
    const value = window.localStorage.getItem(keyFor(userId));
    return value === 'meu' || value === 'agencia' ? value : null;
  } catch {
    return null;
  }
}

export function saveViewPreference(userId: string, mode: GlobalViewMode) {
  try { window.localStorage.setItem(keyFor(userId), mode); } catch { /* Preference remains available in memory. */ }
}
