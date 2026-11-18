import * as SQLite from 'expo-sqlite';
import { runMigrations } from './migrations';
import { NotificationService } from '../services/NotificationService';

// One database file per profile (see core/profile). Connections stay open
// after a switch: a screen of the previous profile may still be reading.
const connections = new Map<string, SQLite.SQLiteDatabase>();
let db!: SQLite.SQLiteDatabase;

/** Makes `name` the database every service uses; call initDatabase after. */
export const selectDatabase = (name: string) => {
  let connection = connections.get(name);
  if (!connection) {
    connection = SQLite.openDatabaseSync(name);
    connections.set(name, connection);
  }
  db = connection;
};

/** Removes a (non-active) profile's database file. */
export const deleteDatabaseFile = async (name: string) => {
  const connection = connections.get(name);
  if (connection) {
    await connection.closeAsync();
    connections.delete(name);
  }
  await SQLite.deleteDatabaseAsync(name);
};

/**
 * Initializes the database: enables foreign keys, applies pending schema
 * migrations (see migrations.ts), then seeds default data.
 */
export const initDatabase = async () => {
  try {
    // Must run outside a transaction, so before migrations
    await db.execAsync('PRAGMA foreign_keys = ON;');

    await runMigrations(db);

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

// Fixed ids so defaults are stable across installs and backups.
// Icons must be valid Ionicons names.
const DEFAULT_CATEGORIES: [id: string, name: string, type: 'INCOME' | 'EXPENSE', icon: string, color: string][] = [
  ['cat_salary', 'Maaş', 'INCOME', 'cash', '#4CAF50'],
  ['cat_side_income', 'Ek Gelir', 'INCOME', 'briefcase', '#0EA5E9'],
  ['cat_gift', 'Hediye', 'INCOME', 'gift', '#9C27B0'],
  ['cat_debt_collection', 'Alacak Tahsilatı', 'INCOME', 'wallet', '#0D9488'],
  ['cat_income_other', 'Diğer', 'INCOME', 'ellipsis-horizontal', '#64748B'],
  ['cat_market', 'Market', 'EXPENSE', 'cart', '#F44336'],
  ['cat_food', 'Yeme-İçme', 'EXPENSE', 'restaurant', '#F97316'],
  ['cat_bills', 'Faturalar', 'EXPENSE', 'document-text', '#FF9800'],
  ['cat_rent', 'Kira', 'EXPENSE', 'home', '#2196F3'],
  ['cat_transport', 'Ulaşım', 'EXPENSE', 'bus', '#00BCD4'],
  ['cat_health', 'Sağlık', 'EXPENSE', 'medkit', '#EF4444'],
  ['cat_clothing', 'Giyim', 'EXPENSE', 'shirt', '#A855F7'],
  ['cat_fun', 'Eğlence', 'EXPENSE', 'game-controller', '#EC4899'],
  ['cat_debt', 'Borç Ödemesi', 'EXPENSE', 'card', '#795548'],
  ['cat_expense_other', 'Diğer', 'EXPENSE', 'ellipsis-horizontal', '#64748B'],
];

/**
 * Inserts any missing default category. Runs on every start, so categories
 * must be archived (is_archived = 1), never deleted, or defaults come back.
 * Also used by backup import (debt payments need cat_debt/cat_debt_collection).
 */
export const seedCategories = async () => {
  for (const [id, name, type, icon, color] of DEFAULT_CATEGORIES) {
    await db.runAsync(
      'INSERT OR IGNORE INTO categories (id, name, type, icon, color) VALUES (?, ?, ?, ?, ?)',
      [id, name, type, icon, color]
    );
  }
};

/**
 * Deletes every user table, children before parents (foreign keys are on:
 * installments reference installment_plans, which references categories and
 * accounts; transactions and investment_transactions reference accounts). Caller wraps it in a
 * transaction. Shared by "Tüm Verileri Sil" and backup import.
 */
export const deleteAllUserData = async () => {
  await db.execAsync(`
    DELETE FROM transactions;
    DELETE FROM installments;
    DELETE FROM installment_plans;
    DELETE FROM investment_transactions;
    DELETE FROM transfers;
    DELETE FROM debts;
    DELETE FROM categories;
    DELETE FROM accounts;
  `);
};

/**
 * DANGER: Deletes all user data (transactions, debts, categories)
 * and reseeds the deafult data.
 */
export const clearAllData = async () => {
  try {
    // Reminders of deleted records must not fire
    await NotificationService.cancelProfile();

    // All or nothing: a failure halfway must not leave half-deleted data
    await db.withTransactionAsync(async () => {
      // Currencies stay (static); categories are re-seeded below
      await deleteAllUserData();

      // Re-seed default tables
      await seedCategories();
    });
    // seedCurrencies check is safe generally.

    console.log('All user data cleared and defaults restored.');
  } catch (error) {
    console.error('Failed to clear data:', error);
    throw error;
  }
};

// Export the database instance for direct access if needed
export const getDB = () => db;
