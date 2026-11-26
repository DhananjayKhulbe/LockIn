/**
 * Gives Node an IndexedDB implementation so the storage layer can be tested for
 * real — the persistence tests exercise Dexie itself, not a mock.
 */
import 'fake-indexeddb/auto';
