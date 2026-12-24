import { DEFAULTS, type StoredSettings } from './messages.ts';

// Ayarlar chrome.storage yerine uzantının IndexedDB'sinde durur: içerik betikleri chrome.storage'ı
// okuyabilir ama başka kökene ait IndexedDB'ye erişemez. Böylece anahtar sayfanın yanına hiç gelmez.
function store<T>(mode: IDBTransactionMode, run: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open('ayarlar', 1);
    open.onupgradeneeded = () => open.result.createObjectStore('ayarlar');
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const request = run(open.result.transaction('ayarlar', mode).objectStore('ayarlar'));
      request.onsuccess = () => { resolve(request.result); open.result.close(); };
      request.onerror = () => reject(request.error);
    };
  });
}

export const loadSettings = async (): Promise<StoredSettings> => ({ ...DEFAULTS, ...(await store('readonly', (s) => s.get('ayarlar'))) });
export const saveSettings = (settings: StoredSettings) => store('readwrite', (s) => s.put(settings, 'ayarlar'));
