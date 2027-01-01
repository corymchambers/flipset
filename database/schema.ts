import * as SQLite from 'expo-sqlite';
import { DATABASE_NAME } from '@/constants';

let dbPromise: Promise<SQLite.SQLiteDatabase> | null = null;

export async function getDatabase(): Promise<SQLite.SQLiteDatabase> {
  // Share one promise so no query runs before setup and migrations finish
  if (!dbPromise) {
    dbPromise = openDatabase().catch(error => {
      dbPromise = null;
      throw error;
    });
  }
  return dbPromise;
}

async function openDatabase(): Promise<SQLite.SQLiteDatabase> {
  const database = await SQLite.openDatabaseAsync(DATABASE_NAME);
  await initializeDatabase(database);
  return database;
}

async function initializeDatabase(database: SQLite.SQLiteDatabase): Promise<void> {
  await database.execAsync(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS categories (
      id TEXT PRIMARY KEY NOT NULL,
      name TEXT NOT NULL UNIQUE,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS cards (
      id TEXT PRIMARY KEY NOT NULL,
      front_content TEXT NOT NULL,
      back_content TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS card_categories (
      card_id TEXT NOT NULL,
      category_id TEXT NOT NULL,
      PRIMARY KEY (card_id, category_id),
      FOREIGN KEY (card_id) REFERENCES cards(id) ON DELETE CASCADE,
      FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_card_categories_card ON card_categories(card_id);
    CREATE INDEX IF NOT EXISTS idx_card_categories_category ON card_categories(category_id);
    CREATE INDEX IF NOT EXISTS idx_cards_front ON cards(front_content);
    CREATE INDEX IF NOT EXISTS idx_categories_name ON categories(name);
  `);

  // Databases created before archiving existed don't have this column
  const columns = await database.getAllAsync<{ name: string }>('PRAGMA table_info(categories)');
  if (!columns.some(column => column.name === 'archived_at')) {
    await database.execAsync('ALTER TABLE categories ADD COLUMN archived_at INTEGER');
  }
}

export async function closeDatabase(): Promise<void> {
  if (dbPromise) {
    const database = await dbPromise;
    await database.closeAsync();
    dbPromise = null;
  }
}
