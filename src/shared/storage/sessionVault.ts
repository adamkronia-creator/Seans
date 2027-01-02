// Ключи доступны только вместе с sessionStorage этой вкладки. В IndexedDB нет
// имён файлов, адресов чатов, открытого текста или ключей расшифровки.
const database = 'seans-session-v1';
const table = 'records';
const prefix = 'seans-dialog-v1:';
const marker = '@idb:';
const restored = new Map<string, string>();
const timers = new Map<string, number>();
let connection: Promise<IDBDatabase> | undefined;
type RecordData = { created: number; iv: Uint8Array<ArrayBuffer>; bytes: ArrayBuffer };

function open() {
  if (!connection) {
    connection = new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open(database, 1);
      request.onupgradeneeded = () => {
        request.result.createObjectStore(table).createIndex('created', 'created');
      };
      request.onsuccess = () => {
        const db = request.result;
        db.onversionchange = () => { db.close(); connection = undefined; };
        resolve(db);
      };
      request.onerror = () => reject(request.error);
    }).catch(error => { connection = undefined; throw error; });
  }
  return connection;
}

async function transaction<T>(mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest<T>) {
  const db = await open();
  return new Promise<T>((resolve, reject) => {
    const tx = db.transaction(table, mode);
    const request = run(tx.objectStore(table));
    tx.oncomplete = () => resolve(request.result);
    tx.onabort = () => reject(tx.error);
  });
}

// У дубликата вкладки может быть исходная копия sessionStorage. Пока в нём
// используется запись, замена указателя в одной вкладке не должна удалить её в другой.
const leases = new Map<string, () => void>();
function protect(ref: string) {
  if (typeof navigator === 'undefined' || !navigator.locks || leases.has(ref)) return;
  let release!: () => void;
  const done = new Promise<void>(resolve => { release = resolve; });
  leases.set(ref, release);
  void navigator.locks.request(database + ':' + ref, { mode: 'shared' }, () => done).catch(release);
}

function remove(pointer: string | null) {
  if (!pointer?.startsWith(marker)) return;
  const id = pointer.split(':')[1];
  leases.get(id)?.();
  leases.delete(id);
  const drop = () => transaction('readwrite', store => store.delete(id));
  if (navigator.locks) {
    void navigator.locks.request(database + ':' + id, { ifAvailable: true }, lock => lock ? drop() : undefined).catch(() => {});
  }
}

// Удаление недоступных остатков закрытых вкладок. Текущие ссылки не трогаем.
export async function collectExpired() {
  if (typeof indexedDB.databases !== 'function' ||
    !(await indexedDB.databases()).some(db => db.name === database)) return;
  const keep = new Set(Object.keys(sessionStorage).filter(key => key.startsWith(prefix))
    .map(key => sessionStorage.getItem(key)).filter(s => s?.startsWith(marker)).map(s => s!.split(':')[1]));
  if (!navigator.locks) return;
  for (const lock of (await navigator.locks.query()).held ?? []) {
    if (lock.name?.startsWith(database + ':')) keep.add(lock.name.slice(database.length + 1));
  }
  const db = await open();
  const tx = db.transaction(table, 'readwrite');
  const cursor = tx.objectStore(table).index('created').openKeyCursor(IDBKeyRange.upperBound(Date.now() - 30 * 86400000));
  cursor.onsuccess = () => {
    const entry = cursor.result;
    if (!entry) return;
    if (!keep.has(String(entry.primaryKey))) tx.objectStore(table).delete(entry.primaryKey);
    entry.continue();
  };
}

async function seal(data: Blob) {
  if (!navigator.locks || !indexedDB.databases) throw new Error('Недоступно временное хранилище');
  const id = crypto.randomUUID();
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt']);
  const bytes = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, await data.arrayBuffer());
  const raw = new Uint8Array(await crypto.subtle.exportKey('raw', key));
  await transaction('readwrite', store => store.add({ created: Date.now(), iv, bytes }, id));
  return marker + id + ':' + btoa(String.fromCharCode(...raw)) + ':' + data.type;
}

async function unseal(pointer: string) {
  const [, id, encoded, type] = pointer.split(':');
  const record: RecordData | undefined = await transaction('readonly', store => store.get(id));
  if (!record) throw new Error('Нет сохранённой копии');
  const raw = Uint8Array.from(atob(encoded), c => c.charCodeAt(0));
  const key = await crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['decrypt']);
  const bytes = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: record.iv }, key, record.bytes);
  return new Blob([bytes], { type });
}

export async function saveFile(key: string, file: Blob, current: () => boolean) {
  const pointer = await seal(file);
  try {
    if (!current()) { remove(pointer); return; }
    const before = sessionStorage.getItem(key);
    sessionStorage.setItem(key, pointer);
    protect(pointer.split(':')[1]);
    remove(before);
  } catch (error) {
    remove(pointer);
    throw error;
  }
}

export function storedFile(key: string) {
  try {
    const value = sessionStorage.getItem(key);
    if (value?.startsWith(marker)) return unseal(value);
  } catch { /* Нет доступа к хранилищу. */ }
}

export function readText(key: string) {
  return restored.get(key) ?? sessionStorage.getItem(key);
}

// Непрочитанные записи остаются нетронутыми до явного решения пользователя.
// Держим исходную ссылку, чтобы сброс не затронул более новую копию.
const unavailable = new Map<string, string>();
export const unreadableKeys = () => [...unavailable.keys()].map(key => key.slice(prefix.length));
export const unreadableHistory = (chat: string) => unavailable.has(prefix + 'history:' + chat);

export function discardUnreadable(name: string) {
  const key = prefix + name;
  const ref = unavailable.get(key);
  if (!ref || sessionStorage.getItem(key) !== ref) return false;
  sessionStorage.removeItem(key);
  remove(ref);
  return true;
}

export async function restoreText() {
  let keys: string[];
  try { keys = Object.keys(sessionStorage); } catch { return; }
  for (const key of keys) {
    if (key.startsWith(prefix + 'media:')) {
      const value = sessionStorage.getItem(key);
      if (value?.startsWith(marker)) protect(value.split(':')[1]);
    }
  }
  await Promise.all(keys.filter(key => key.startsWith(prefix + 'history:') || key.startsWith(prefix + 'draft:'))
    .map(async key => {
      const ref = sessionStorage.getItem(key);
      if (ref?.startsWith(marker)) {
        protect(ref.split(':')[1]);
        try {
          const text = await (await unseal(ref)).text();
          JSON.parse(text);
          restored.set(key, text);
        } catch {
          unavailable.set(key, ref);
        }
      }
    }));
}

// Синхронный журнал переживает немедленную перезагрузку. Большую запись
// заменяем ссылкой только после фиксации транзакции и проверки версии.
export function writeText(key: string, text: string | null) {
  if (unavailable.has(key)) throw new Error('Сначала восстановите запись');
  const before = sessionStorage.getItem(key);
  if (text === null) sessionStorage.removeItem(key);
  else sessionStorage.setItem(key, text);
  restored.delete(key);
  remove(before);
  if (timers.has(key)) {
    clearTimeout(timers.get(key));
    timers.delete(key);
  }
  if (!text || text.length < 32768 || typeof indexedDB === 'undefined' ||
    !(key.startsWith(prefix + 'history:') || key.startsWith(prefix + 'draft:'))) return;
  timers.set(key, window.setTimeout(async () => {
    timers.delete(key);
    try {
      await saveFile(key, new Blob([text]), () => sessionStorage.getItem(key) === text);
      if (sessionStorage.getItem(key)?.startsWith(marker)) restored.set(key, text);
    } catch { /* Журнал остаётся читаемым без IndexedDB. */ }
  }, 400));
}
