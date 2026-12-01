/* The temporary copy uses a database in this page's memory, so the budget's tables are never written to this computer's disk.
   This file must load before budget/core/db. store.ts uses the browser's real database, for the few encrypted things a trusted PC may keep. */
import Dexie from 'dexie';
import { IDBKeyRange, indexedDB } from 'fake-indexeddb';

Dexie.dependencies = { indexedDB, IDBKeyRange } as unknown as typeof Dexie.dependencies;
