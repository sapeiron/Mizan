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

    // v4 — Accounts (bank, cash, credit card) and transfers between them.
    // Balances are derived, never stored: opening_balance + income − expense
    // + transfers in − transfers out. A credit card's debt is a negative balance.
    // Accounts are archived, not deleted, so transactions keep a valid account_id.
    async (db) => {
        await db.execAsync(`
            CREATE TABLE IF NOT EXISTS accounts (
                id TEXT PRIMARY KEY NOT NULL,
                name TEXT NOT NULL,
                type TEXT NOT NULL CHECK (type IN ('BANK', 'CASH', 'CREDIT_CARD')),
                currency_code TEXT NOT NULL CHECK (currency_code IN ('TRY', 'USD', 'EUR')),
                opening_balance REAL NOT NULL DEFAULT 0,
                credit_limit REAL,
                statement_day INTEGER CHECK (statement_day BETWEEN 1 AND 31 OR statement_day IS NULL),
                due_day INTEGER CHECK (due_day BETWEEN 1 AND 31 OR due_day IS NULL),
                is_archived INTEGER DEFAULT 0,
                created_at TEXT DEFAULT (datetime('now')),
                updated_at TEXT DEFAULT (datetime('now'))
            );

            -- amount leaves from_account in its currency; to_amount arrives in
            -- to_account's currency (equal when both currencies match)
            CREATE TABLE IF NOT EXISTS transfers (
                id TEXT PRIMARY KEY NOT NULL,
                from_account_id TEXT NOT NULL,
                to_account_id TEXT NOT NULL,
                amount REAL NOT NULL,
                to_amount REAL NOT NULL,
                date TEXT NOT NULL,
                note TEXT,
                created_at TEXT DEFAULT (datetime('now')),
                deleted_at TEXT,
                FOREIGN KEY (from_account_id) REFERENCES accounts (id),
                FOREIGN KEY (to_account_id) REFERENCES accounts (id)
            );
        `);
        await addColumnIfMissing(db, 'transactions', 'account_id', 'TEXT');
        await db.execAsync('CREATE INDEX IF NOT EXISTS idx_transactions_account ON transactions (account_id);');
    },

    // v5 — Investments (gold, silver, foreign currency) and cached market rates.
    // Holdings and average cost are derived from investment_transactions.
    // A transaction may move TRY in/out of a TRY account (quantity × unit_price).
    async (db) => {
        await db.execAsync(`
            CREATE TABLE IF NOT EXISTS investment_transactions (
                id TEXT PRIMARY KEY NOT NULL,
                asset TEXT NOT NULL CHECK (asset IN
                    ('USD', 'EUR', 'GOLD_GRAM', 'GOLD_CEYREK', 'GOLD_YARIM', 'GOLD_TAM', 'SILVER_GRAM')),
                side TEXT NOT NULL CHECK (side IN ('BUY', 'SELL')),
                quantity REAL NOT NULL CHECK (quantity > 0),
                unit_price REAL NOT NULL CHECK (unit_price >= 0), -- TRY per unit
                date TEXT NOT NULL,
                account_id TEXT,
                note TEXT,
                created_at TEXT DEFAULT (datetime('now')),
                deleted_at TEXT,
                FOREIGN KEY (account_id) REFERENCES accounts (id)
            );

            -- Last known TRY price per asset (one row each, overwritten on refresh)
            CREATE TABLE IF NOT EXISTS rates (
                asset TEXT PRIMARY KEY NOT NULL,
                buying REAL NOT NULL,
                selling REAL NOT NULL,
                change_pct REAL,
                source TEXT NOT NULL,
                provider_time TEXT,
                fetched_at TEXT NOT NULL
            );
        `);
    },

    // v6 — Credit card installment plans. Creating a plan pre-generates one
    // dated expense transaction per installment (linked by
    // installment_plan_id/installment_no), so monthly reports show the
    // installment of that month while the card balance carries the full debt.
    // accounts.due_notification_id holds the monthly "payment due" reminder.
    async (db) => {
        await db.execAsync(`
            CREATE TABLE IF NOT EXISTS installment_plans (
                id TEXT PRIMARY KEY NOT NULL,
                account_id TEXT NOT NULL,
                description TEXT NOT NULL,
                category_id TEXT NOT NULL,
                total_amount REAL NOT NULL CHECK (total_amount > 0),
                installment_count INTEGER NOT NULL CHECK (installment_count BETWEEN 2 AND 36),
                first_date TEXT NOT NULL,
                created_at TEXT DEFAULT (datetime('now')),
                deleted_at TEXT,
                FOREIGN KEY (account_id) REFERENCES accounts (id),
                FOREIGN KEY (category_id) REFERENCES categories (id)
            );
        `);
        await addColumnIfMissing(db, 'transactions', 'installment_plan_id', 'TEXT');
        await addColumnIfMissing(db, 'transactions', 'installment_no', 'INTEGER');
        await db.execAsync('CREATE INDEX IF NOT EXISTS idx_transactions_plan ON transactions (installment_plan_id);');
        await addColumnIfMissing(db, 'accounts', 'due_notification_id', 'TEXT');
    },

    // v7 — Installments are paid explicitly ("Taksit Öde", K10). Unpaid
    // installments live in their own table and only add to the card debt; a
    // payment creates the expense (on the account the money came from).
    // Existing plans: installments dated up to today keep their expense
    // record and count as paid, later ones become unpaid rows.
    async (db) => {
        await db.execAsync(`
            CREATE TABLE IF NOT EXISTS installments (
                id TEXT PRIMARY KEY NOT NULL,
                plan_id TEXT NOT NULL,
                installment_no INTEGER NOT NULL,
                due_date TEXT NOT NULL,
                amount REAL NOT NULL CHECK (amount > 0),
                paid_at TEXT,
                transaction_id TEXT,
                FOREIGN KEY (plan_id) REFERENCES installment_plans (id)
            );
            CREATE INDEX IF NOT EXISTS idx_installments_plan ON installments (plan_id);

            INSERT INTO installments (id, plan_id, installment_no, due_date, amount, paid_at, transaction_id)
            SELECT lower(hex(randomblob(16))), t.installment_plan_id, t.installment_no, t.date, t.amount,
                   CASE WHEN t.date <= date('now', 'localtime') THEN t.date END,
                   CASE WHEN t.date <= date('now', 'localtime') THEN t.id END
            FROM transactions t
            WHERE t.installment_plan_id IS NOT NULL AND t.deleted_at IS NULL;

            DELETE FROM transactions
            WHERE installment_plan_id IS NOT NULL AND date > date('now', 'localtime');
        `);
    },

    // v8 — Single (one-shot) card purchases are plans of one installment, paid
    // on the statement's due date like any installment (K12). SQLite cannot
    // relax a CHECK in place: rebuild installment_plans allowing 1..36, plus
    // the purchase date (due dates follow the card's statement cycle).
    // Foreign keys stay on (PRAGMA is a no-op in a transaction), so the
    // installments that reference the plans are parked in a temp table while
    // the parent is swapped, then put back.
    async (db) => {
        await db.execAsync(`
            CREATE TEMP TABLE installments_v8 AS SELECT * FROM installments;
            DELETE FROM installments;
            CREATE TABLE installment_plans_v8 (
                id TEXT PRIMARY KEY NOT NULL,
                account_id TEXT NOT NULL,
                description TEXT NOT NULL,
                category_id TEXT NOT NULL,
                total_amount REAL NOT NULL CHECK (total_amount > 0),
                installment_count INTEGER NOT NULL CHECK (installment_count BETWEEN 1 AND 36),
                first_date TEXT NOT NULL,
                purchase_date TEXT,
                created_at TEXT DEFAULT (datetime('now')),
                deleted_at TEXT,
                FOREIGN KEY (account_id) REFERENCES accounts (id),
                FOREIGN KEY (category_id) REFERENCES categories (id)
            );
            INSERT INTO installment_plans_v8 (id, account_id, description, category_id, total_amount, installment_count, first_date, created_at, deleted_at)
            SELECT id, account_id, description, category_id, total_amount, installment_count, first_date, created_at, deleted_at
            FROM installment_plans;
            DROP TABLE installment_plans;
            ALTER TABLE installment_plans_v8 RENAME TO installment_plans;
            INSERT INTO installments SELECT * FROM installments_v8;
            DROP TABLE installments_v8;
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
