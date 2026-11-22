import { requirePlannerDatabase } from './deviceDatabasePolicy';

export type DeviceTable =
  'guest_documents' | 'guest_import_jobs' | 'planner_pending_saves';
type DeviceRecord = { key: string; payload: string };
let connection: Promise<IDBDatabase> | undefined;

function open(): Promise<IDBDatabase> {
  requirePlannerDatabase();
  connection ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('tripprint-device-v1', 1);
    request.onupgradeneeded = () => {
      for (const name of [
        'guest_documents',
        'guest_import_jobs',
        'planner_pending_saves',
      ])
        if (!request.result.objectStoreNames.contains(name))
          request.result.createObjectStore(name, { keyPath: 'key' });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error('DEVICE_DATABASE_BLOCKED'));
  }).catch((error) => {
    connection = undefined;
    throw error;
  });
  return connection;
}

export async function readDeviceRecord(
  table: DeviceTable,
  key: string,
): Promise<string | null> {
  const db = await open();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(table, 'readonly');
    const request = tx.objectStore(table).get(key);
    request.onsuccess = () =>
      resolve((request.result as DeviceRecord | undefined)?.payload ?? null);
    request.onerror = () => reject(request.error);
  });
}

export async function writeDeviceRecord(
  table: DeviceTable,
  key: string,
  payload: string,
  expectedPayload?: string | null,
): Promise<void> {
  JSON.parse(payload);
  const db = await open();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(table, 'readwrite');
    const store = tx.objectStore(table);
    if (expectedPayload === undefined) store.put({ key, payload });
    else {
      const read = store.get(key);
      read.onsuccess = () => {
        const previous =
          (read.result as DeviceRecord | undefined)?.payload ?? null;
        if (previous === expectedPayload) store.put({ key, payload });
      };
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
  if ((await readDeviceRecord(table, key)) !== payload)
    throw new Error('DEVICE_WRITE_UNCONFIRMED');
}

export async function removeDeviceRecord(
  table: DeviceTable,
  key: string,
  expectedPayload?: string,
): Promise<void> {
  const db = await open();
  return new Promise<void>((resolve, reject) => {
    const tx = db.transaction(table, 'readwrite');
    const store = tx.objectStore(table);
    if (expectedPayload === undefined) store.delete(key);
    else {
      const read = store.get(key);
      read.onsuccess = () => {
        if (
          (read.result as DeviceRecord | undefined)?.payload === expectedPayload
        )
          store.delete(key);
      };
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

export async function readDeviceRecords(
  table: DeviceTable,
  prefix: string,
): Promise<string[]> {
  const db = await open();
  return new Promise((resolve, reject) => {
    const request = db
      .transaction(table, 'readonly')
      .objectStore(table)
      .getAll(IDBKeyRange.bound(prefix, `${prefix}\uffff`));
    request.onsuccess = () =>
      resolve((request.result as DeviceRecord[]).map((row) => row.payload));
    request.onerror = () => reject(request.error);
  });
}
