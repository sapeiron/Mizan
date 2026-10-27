import * as SQLite from 'expo-sqlite';
import { runMigrations } from './migrations';
import { NotificationService } from '../services/NotificationService';

// Database name
const DB_NAME = 'mizan.db';

// Open the database asynchronously
const db = SQLite.openDatabaseSync(DB_NAME);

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
    // Reminders of deleted records must not fire
    await NotificationService.cancelAll();

    await db.execAsync(`
            DELETE FROM transactions;
            DELETE FROM debts;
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
