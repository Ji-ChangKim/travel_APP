import { openDatabaseAsync, type SQLiteDatabase } from 'expo-sqlite';
import type { DeviceTable } from './deviceDatabase';
import { requirePlannerDatabase } from './deviceDatabasePolicy';

let connection: Promise<SQLiteDatabase> | undefined;

async function initialize(): Promise<SQLiteDatabase> {
  requirePlannerDatabase();
  const db = await openDatabaseAsync('tripprint-device-v1.sqlite');
  const version = await db.getFirstAsync<{ user_version: number }>(
    'PRAGMA user_version',
  );
  if ((version?.user_version || 0) > 1)
    throw new Error('DEVICE_DATABASE_NEWER');
  await db.execAsync('PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON;');
  // 신설 기기 DB에만 추가하며 기존 게스트 파일과 서버 테이블은 변경하지 않는다.
  await db.withExclusiveTransactionAsync(async (transaction) => {
    for (const table of [
      'guest_documents',
      'guest_import_jobs',
      'planner_pending_saves',
    ])
      await transaction.execAsync(
        `CREATE TABLE IF NOT EXISTS ${table} (record_key TEXT PRIMARY KEY NOT NULL, payload TEXT NOT NULL CHECK(json_valid(payload)), revision INTEGER NOT NULL DEFAULT 1 CHECK(revision>0), updated_at INTEGER NOT NULL CHECK(updated_at>0))`,
      );
    await transaction.execAsync('PRAGMA user_version=1');
  });
  return db;
}
function open(): Promise<SQLiteDatabase> {
  connection ??= initialize().catch((error) => {
    connection = undefined;
    throw error;
  });
  return connection;
}
function checkedTable(table: DeviceTable): DeviceTable {
  if (
    !['guest_documents', 'guest_import_jobs', 'planner_pending_saves'].includes(
      table,
    )
  )
    throw new Error('INVALID_DEVICE_TABLE');
  return table;
}

export async function readDeviceRecord(
  table: DeviceTable,
  key: string,
): Promise<string | null> {
  const db = await open();
  const row = await db.getFirstAsync<{ payload: string }>(
    `SELECT payload FROM ${checkedTable(table)} WHERE record_key=?`,
    key,
  );
  return row?.payload ?? null;
}
export async function writeDeviceRecord(
  table: DeviceTable,
  key: string,
  payload: string,
  expectedPayload?: string | null,
): Promise<void> {
  JSON.parse(payload);
  const db = await open();
  await db.withExclusiveTransactionAsync(async (transaction) => {
    if (expectedPayload === undefined)
      await transaction.runAsync(
        `INSERT INTO ${checkedTable(table)}(record_key,payload,updated_at) VALUES(?,?,?) ON CONFLICT(record_key) DO UPDATE SET payload=excluded.payload,revision=revision+1,updated_at=excluded.updated_at`,
        key,
        payload,
        Date.now(),
      );
    else if (expectedPayload === null)
      await transaction.runAsync(
        `INSERT OR IGNORE INTO ${checkedTable(table)}(record_key,payload,updated_at) VALUES(?,?,?)`,
        key,
        payload,
        Date.now(),
      );
    else
      await transaction.runAsync(
        `UPDATE ${checkedTable(table)} SET payload=?,revision=revision+1,updated_at=? WHERE record_key=? AND payload=?`,
        payload,
        Date.now(),
        key,
        expectedPayload,
      );
    const stored = await transaction.getFirstAsync<{ payload: string }>(
      `SELECT payload FROM ${checkedTable(table)} WHERE record_key=?`,
      key,
    );
    if (stored?.payload !== payload)
      throw new Error('DEVICE_WRITE_UNCONFIRMED');
  });
}
export async function removeDeviceRecord(
  table: DeviceTable,
  key: string,
  expectedPayload?: string,
): Promise<void> {
  const db = await open();
  if (expectedPayload === undefined)
    await db.runAsync(
      `DELETE FROM ${checkedTable(table)} WHERE record_key=?`,
      key,
    );
  else
    await db.runAsync(
      `DELETE FROM ${checkedTable(table)} WHERE record_key=? AND payload=?`,
      key,
      expectedPayload,
    );
}
export async function readDeviceRecords(
  table: DeviceTable,
  prefix: string,
): Promise<string[]> {
  const db = await open();
  const rows = await db.getAllAsync<{ payload: string }>(
    `SELECT payload FROM ${checkedTable(table)} WHERE substr(record_key,1,?)=? ORDER BY record_key`,
    prefix.length,
    prefix,
  );
  return rows.map((row) => row.payload);
}
