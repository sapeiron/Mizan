import * as SQLite from 'expo-sqlite';

// Database name
const DB_NAME = 'mizan.db';

// Open the database asynchronously
const db = SQLite.openDatabaseSync(DB_NAME);

/**
 * Initializes the database by creating necessary tables if they don't exist.
 * Follows the schema defined in database_schema.md.
 */
// DB Initialization & Migration
export const initDatabase = async () => {
  try {
    await db.execAsync(`
      PRAGMA foreign_keys = ON;

      -- 1. Currencies Table
      CREATE TABLE IF NOT EXISTS currencies (
        code TEXT PRIMARY KEY NOT NULL,
        symbol TEXT NOT NULL,
        name_tr TEXT NOT NULL,
        is_active INTEGER DEFAULT 1
      );

      -- 2. Categories Table
      CREATE TABLE IF NOT EXISTS categories (
        id TEXT PRIMARY KEY NOT NULL,
        name TEXT NOT NULL,
        type TEXT NOT NULL CHECK (type IN ('INCOME', 'EXPENSE')),
        icon TEXT,
        color TEXT,
        is_archived INTEGER DEFAULT 0,
        created_at TEXT DEFAULT (datetime('now')),
        updated_at TEXT DEFAULT (datetime('now'))
      );

      -- 3. Transactions Table (Income & Expense)
      CREATE TABLE IF NOT EXISTS transactions (
        id TEXT PRIMARY KEY NOT NULL,
        amount REAL NOT NULL,
        currency_code TEXT NOT NULL,
        gold_type TEXT CHECK (gold_type IN ('gram', 'ceyrek', 'yarim', 'tam') OR gold_type IS NULL),
        category_id TEXT NOT NULL,
        note TEXT,
        date TEXT NOT NULL,
        type TEXT NOT NULL CHECK (type IN ('INCOME', 'EXPENSE')),
        due_date TEXT,
        reminder_date TEXT,
        notification_id TEXT,
        created_at TEXT DEFAULT (datetime('now')),
        updated_at TEXT DEFAULT (datetime('now')),
        deleted_at TEXT,
        FOREIGN KEY (currency_code) REFERENCES currencies (code),
        FOREIGN KEY (category_id) REFERENCES categories (id)
      );

      -- 4. Debts Table (Owe & Receivables)
      CREATE TABLE IF NOT EXISTS debts (
        id TEXT PRIMARY KEY NOT NULL,
        contact_name TEXT NOT NULL,
        amount REAL NOT NULL,
        remaining_amount REAL NOT NULL,
        currency_code TEXT NOT NULL,
        gold_type TEXT CHECK (gold_type IN ('gram', 'ceyrek', 'yarim', 'tam') OR gold_type IS NULL),
        type TEXT NOT NULL CHECK (type IN ('OWE', 'RECEIVABLE')),
        due_date TEXT,
        reminder_date TEXT,
        notification_id TEXT,
        note TEXT,
        is_settled INTEGER DEFAULT 0,
        settled_at TEXT,
        created_at TEXT DEFAULT (datetime('now')),
        updated_at TEXT DEFAULT (datetime('now')),
        FOREIGN KEY (currency_code) REFERENCES currencies (code)
      );
    `);

    // Simple Migration Check: Add columns if they don't exist
    // This is a naive migration strategy suitable for this stage.
    try {
      await db.execAsync(`ALTER TABLE transactions ADD COLUMN due_date TEXT;`);
    } catch (e) { /* Ignore if exists */ }
    try {
      await db.execAsync(`ALTER TABLE transactions ADD COLUMN reminder_date TEXT;`);
    } catch (e) { /* Ignore if exists */ }
    try {
      await db.execAsync(`ALTER TABLE transactions ADD COLUMN notification_id TEXT;`);
    } catch (e) { /* Ignore if exists */ }

    try {
      await db.execAsync(`ALTER TABLE debts ADD COLUMN reminder_date TEXT;`);
    } catch (e) { /* Ignore if exists */ }
    try {
      await db.execAsync(`ALTER TABLE debts ADD COLUMN notification_id TEXT;`);
    } catch (e) { /* Ignore if exists */ }


    // Seed Initial Data (Currencies)
    await seedCurrencies();
    // Seed Initial Data (Categories)
    await seedCategories();

    console.log('Database initialized successfully');
  } catch (error) {
    console.error('Error initializing database:', error);
    throw error;
  }
};

const seedCurrencies = async () => {
  // Check if currencies exist
  const result = await db.getFirstAsync<{ count: number }>('SELECT count(*) as count FROM currencies');
  if (result && result.count === 0) {
    await db.execAsync(`
            INSERT INTO currencies (code, symbol, name_tr) VALUES
            ('TRY', '₺', 'Türk Lirası'),
            ('USD', '$', 'Amerikan Doları'),
            ('EUR', '€', 'Euro'),
            ('GOLD', 'Altın', 'Altın');
        `);
    console.log('Seeded default currencies');
  }
};

const seedCategories = async () => {
  const result = await db.getFirstAsync<{ count: number }>('SELECT count(*) as count FROM categories');
  if (result && result.count === 0) {
    // Use fixed UUIDs for default categories to ensure consistency if needed, 
    // or just let them be random if we had a UUID generator here. 
    // For simplicity in SQL, we can use hardcoded UUID-like strings or just random text since ID is text.
    await db.execAsync(`
            INSERT INTO categories (id, name, type, icon, color) VALUES
            ('cat_salary', 'Maaş', 'INCOME', 'cash', '#4CAF50'),
            ('cat_gift', 'Hediye', 'INCOME', 'gift', '#9C27B0'),
            ('cat_market', 'Market', 'EXPENSE', 'cart', '#F44336'),
            ('cat_bills', 'Faturalar', 'EXPENSE', 'file', '#FF9800'),
            ('cat_rent', 'Kira', 'EXPENSE', 'home', '#2196F3'),
            ('cat_transport', 'Ulaşım', 'EXPENSE', 'bus', '#00BCD4'),
            ('cat_debt', 'Borç Ödemesi', 'EXPENSE', 'credit-card', '#795548');
        `);
    console.log('Seeded default categories');
  }
};

/**
 * DANGER: Deletes all user data (transactions, debts, categories) 
 * and reseeds the deafult data.
 */
export const clearAllData = async () => {
  try {
    await db.execAsync(`
            DELETE FROM transactions;
            DELETE FROM debts;
            DELETE FROM reminders;
            DELETE FROM categories;
            -- We keep currencies mostly static, but could delete if we wanted a full hard reset.
            -- Deleting categories triggers needing a re-seed.
        `);

    // Re-seed default tables
    await seedCategories();
    // seedCurrencies check is safe generally.

    console.log('All user data cleared and defaults restored.');
  } catch (error) {
    console.error('Failed to clear data:', error);
    throw error;
  }
};

// Export the database instance for direct access if needed
export const getDB = () => db;
