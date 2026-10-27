import type { SQLiteDatabase } from 'expo-sqlite';

/**
 * Ordered schema migrations. MIGRATIONS[i] upgrades the database from
 * version i to version i + 1; the current version is stored in
 * `PRAGMA user_version`.
 *
 * Rules:
 * - Never edit or reorder a migration that has shipped; append a new one.
 * - Each migration runs inside a transaction together with the version bump.
 * - Do not change PRAGMA foreign_keys here (it is a no-op inside a transaction).
 */
type Migration = (db: SQLiteDatabase) => Promise<void>;

const addColumnIfMissing = async (db: SQLiteDatabase, table: string, column: string, definition: string) => {
    const columns = await db.getAllAsync<{ name: string }>(`PRAGMA table_info(${table})`);
    if (!columns.some(c => c.name === column)) {
        await db.execAsync(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition};`);
    }
};

const MIGRATIONS: Migration[] = [
    // v1 — Baseline: the schema as of 2026-10. Safe on both fresh installs and
    // pre-versioning databases (user_version 0) that already have these tables,
    // possibly without the reminder/notification columns added later.
    async (db) => {
        await db.execAsync(`
            CREATE TABLE IF NOT EXISTS currencies (
                code TEXT PRIMARY KEY NOT NULL,
                symbol TEXT NOT NULL,
                name_tr TEXT NOT NULL,
                is_active INTEGER DEFAULT 1
            );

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

        // Columns added before versioning existed
        await addColumnIfMissing(db, 'transactions', 'due_date', 'TEXT');
        await addColumnIfMissing(db, 'transactions', 'reminder_date', 'TEXT');
        await addColumnIfMissing(db, 'transactions', 'notification_id', 'TEXT');
        await addColumnIfMissing(db, 'debts', 'reminder_date', 'TEXT');
        await addColumnIfMissing(db, 'debts', 'notification_id', 'TEXT');
    },

    // v2 — Seeded category icons that do not exist in Ionicons
    async (db) => {
        await db.execAsync(`
            UPDATE categories SET icon = 'document-text' WHERE id = 'cat_bills' AND icon = 'file';
            UPDATE categories SET icon = 'card' WHERE id = 'cat_debt' AND icon = 'credit-card';
        `);
    },

    // v3 — Debt payments create income/expense records linked via debt_id
    // (no FK: a debt can be deleted while its past payments remain).
    async (db) => {
        await addColumnIfMissing(db, 'transactions', 'debt_id', 'TEXT');
        await db.execAsync(`
            INSERT OR IGNORE INTO categories (id, name, type, icon, color)
            VALUES ('cat_debt_collection', 'Alacak Tahsilatı', 'INCOME', 'wallet', '#0D9488');
        `);
    },
];

export const LATEST_SCHEMA_VERSION = MIGRATIONS.length;

/** Applies all pending migrations in order. Returns the resulting version. */
export const runMigrations = async (db: SQLiteDatabase): Promise<number> => {
    const row = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
    const current = row?.user_version ?? 0;

    if (current > LATEST_SCHEMA_VERSION) {
        throw new Error(
            `Veritabanı sürümü (${current}) uygulamanın desteklediğinden (${LATEST_SCHEMA_VERSION}) yeni.`
        );
    }

    for (let version = current; version < LATEST_SCHEMA_VERSION; version++) {
        const target = version + 1;
        await db.withTransactionAsync(async () => {
            await MIGRATIONS[version](db);
            await db.execAsync(`PRAGMA user_version = ${target}`);
        });
        console.log(`Database migrated to v${target}`);
    }

    return LATEST_SCHEMA_VERSION;
};
