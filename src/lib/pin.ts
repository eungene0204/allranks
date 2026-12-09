// The reader's pinned country: kept in localStorage so it follows them from ranking to ranking. Client-only.
export const PIN_STORAGE_KEY = "pinnedCountry";
const EVENT = "allranks:pin";
const CODE = /^[A-Z]{2}$/;

/** The pinned ISO-2 code, or "" (also for anything stored that is not a plain two-letter code). */
export function currentPin(): string {
  try {
    const v = localStorage.getItem(PIN_STORAGE_KEY) ?? "";
    return CODE.test(v) ? v : "";
  } catch {
    return "";
  }
}

export function setPin(code: string) {
  try {
    if (CODE.test(code)) localStorage.setItem(PIN_STORAGE_KEY, code);
    else localStorage.removeItem(PIN_STORAGE_KEY);
  } catch {}
  window.dispatchEvent(new Event(EVENT));
}

/** Calls back when the pin changes in this tab or another one; returns an unsubscribe function. */
export function subscribePin(onChange: () => void): () => void {
  const onStorage = (e: StorageEvent) => { if (e.key === PIN_STORAGE_KEY) onChange(); };
  window.addEventListener(EVENT, onChange);
  window.addEventListener("storage", onStorage);
  return () => { window.removeEventListener(EVENT, onChange); window.removeEventListener("storage", onStorage); };
}
