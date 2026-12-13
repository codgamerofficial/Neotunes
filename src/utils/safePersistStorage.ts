import type { StateStorage } from 'zustand/middleware';

const memoryStorage = new Map<string, string>();

function getUsableLocalStorage(): Storage | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const ls = window.localStorage;
      if (
        typeof ls.getItem === 'function' &&
        typeof ls.setItem === 'function' &&
        typeof ls.removeItem === 'function'
      ) {
        return ls;
      }
    }
  } catch {
    // Ignore storage access restriction errors (e.g. private browsing / sandboxed iframes)
  }

  try {
    const gls = (globalThis as { localStorage?: Partial<Storage> }).localStorage;
    if (
      gls &&
      typeof gls.getItem === 'function' &&
      typeof gls.setItem === 'function' &&
      typeof gls.removeItem === 'function'
    ) {
      return gls as Storage;
    }
  } catch {
    // Ignore
  }

  return null;
}

export const safeStateStorage: StateStorage = {
  getItem: (name: string): string | null => {
    const ls = getUsableLocalStorage();
    if (ls) {
      try {
        return ls.getItem(name);
      } catch {
        return memoryStorage.get(name) ?? null;
      }
    }
    return memoryStorage.get(name) ?? null;
  },
  setItem: (name: string, value: string): void => {
    const ls = getUsableLocalStorage();
    if (ls) {
      try {
        ls.setItem(name, value);
        return;
      } catch {
        // Fallback if quota exceeded or locked
      }
    }
    memoryStorage.set(name, value);
  },
  removeItem: (name: string): void => {
    const ls = getUsableLocalStorage();
    if (ls) {
      try {
        ls.removeItem(name);
      } catch {
        // Ignore
      }
    }
    memoryStorage.delete(name);
  },
};
