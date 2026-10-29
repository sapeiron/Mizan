// SDK 54 moved this API (documentDirectory, EncodingType, read/writeAsStringAsync) to /legacy
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import * as DocumentPicker from 'expo-document-picker';
import { getDB, clearAllData } from '../database/db';
import { toLocalDateString } from '../utils/format';
import { NotificationService } from './NotificationService';
import { AccountService } from '../../features/accounts/services/AccountService';

/**
 * Schedules fresh notifications for imported records whose reminder is still
 * in the future, and clears notification_id on all others.
 * Texts mirror the ones used in TransactionForm / DebtsScreen.
 */
const rescheduleReminders = async () => {
    const db = getDB();
    const now = new Date().toISOString();

    await db.execAsync('UPDATE transactions SET notification_id = NULL; UPDATE debts SET notification_id = NULL;');

    const expenses = await db.getAllAsync<{ id: string; note: string | null; reminder_date: string }>(
        `SELECT id, note, reminder_date FROM transactions
         WHERE type = 'EXPENSE' AND deleted_at IS NULL AND reminder_date > ?`,
        [now]
    );
    for (const t of expenses) {
        try {
            const notifId = await NotificationService.scheduleNotification(
                'Ödeme Hatırlatması',
                `${t.note || 'Gider'} için ödeme zamanı yaklaşıyor.`,
                new Date(t.reminder_date),
                { screen: 'Dashboard' }
            );
            await db.runAsync('UPDATE transactions SET notification_id = ? WHERE id = ?', [notifId, t.id]);
        } catch (e) {
            console.warn('Failed to reschedule expense reminder', t.id, e);
        }
    }

    const debts = await db.getAllAsync<{ id: string; contact_name: string; type: string; reminder_date: string }>(
        `SELECT id, contact_name, type, reminder_date FROM debts
         WHERE is_settled = 0 AND reminder_date > ?`,
        [now]
    );
    for (const d of debts) {
        try {
            const notifId = await NotificationService.scheduleNotification(
                'Ödeme Hatırlatması',
                `${d.contact_name} için ödeme zamanı yaklaşıyor.`,
                new Date(d.reminder_date),
                { screen: 'Debts', type: d.type }
            );
            await db.runAsync('UPDATE debts SET notification_id = ? WHERE id = ?', [notifId, d.id]);
        } catch (e) {
            console.warn('Failed to reschedule debt reminder', d.id, e);
        }
    }
};

export const BackupService = {
    /**
     * Exports all core data (Transactions, Debts, Categories, Accounts,
     * Transfers, Investments) to a JSON file and prompts the user to
     * share/save it. Cached rates are not exported (refetched anyway).
     */
    exportData: async (): Promise<void> => {
        try {
            const db = getDB();

            // 1. Fetch all data concurrently
            const [transactions, categories, debts, accounts, transfers, investments, installmentPlans] = await Promise.all([
                db.getAllAsync('SELECT * FROM transactions'),
                db.getAllAsync('SELECT * FROM categories'),
                db.getAllAsync('SELECT * FROM debts'),
                db.getAllAsync('SELECT * FROM accounts'),
                db.getAllAsync('SELECT * FROM transfers'),
                db.getAllAsync('SELECT * FROM investment_transactions'),
                db.getAllAsync('SELECT * FROM installment_plans')
            ]);

            // 2. Prepare JSON structure
            const backupData = {
                meta: {
                    app: "Mizan",
                    version: "1.0",
                    exported_at: new Date().toISOString(),
                    platform: "expo-sqlite"
                },
                data: {
                    transactions,
                    categories,
                    debts,
                    accounts,
                    transfers,
                    investments,
                    installmentPlans
                }
            };

            // 3. Define file path
            const dateStr = toLocalDateString(new Date());
            const fileName = `mizan-backup-${dateStr}.json`;
            const fileUri = FileSystem.documentDirectory + fileName;

            // 4. Write data to file
            const jsonString = JSON.stringify(backupData, null, 2);
            await FileSystem.writeAsStringAsync(fileUri, jsonString, {
                encoding: FileSystem.EncodingType.UTF8
            });

            // 5. Share the file
            if (await Sharing.isAvailableAsync()) {
                await Sharing.shareAsync(fileUri, {
                    mimeType: 'application/json',
                    dialogTitle: 'Mizan Verilerini Dışa Aktar'
                });
            } else {
                throw new Error('Paylaşım özelliği bu cihazda kullanılamıyor.');
            }

        } catch (error) {
            console.error('Backup failed:', error);
            throw error;
        }
    },

    /**
     * Imports data from a user-selected JSON file.
     * Validates structure, clears DB, and repopulates tables.
     * Returns false if the user cancelled file selection.
     */
    importData: async (): Promise<boolean> => {
        try {
            // 1. Pick a file
            const result = await DocumentPicker.getDocumentAsync({
                type: 'application/json',
                copyToCacheDirectory: true
            });

            if (result.canceled) {
                return false; // User cancelled
            }

            const fileUri = result.assets[0].uri;

            // 2. Read and Parse
            const fileContent = await FileSystem.readAsStringAsync(fileUri);
            const backupData = JSON.parse(fileContent);

            // 3. Validate
            if (!backupData.meta || !backupData.data ||
                !Array.isArray(backupData.data.transactions) ||
                !Array.isArray(backupData.data.categories) ||
                !Array.isArray(backupData.data.debts)) {
                throw new Error('Geçersiz yedek dosyası formatı.');
            }

            // Backups made before accounts existed have no such arrays
            const accounts: any[] = Array.isArray(backupData.data.accounts) ? backupData.data.accounts : [];
            const transfers: any[] = Array.isArray(backupData.data.transfers) ? backupData.data.transfers : [];
            const investments: any[] = Array.isArray(backupData.data.investments) ? backupData.data.investments : [];
            const installmentPlans: any[] = Array.isArray(backupData.data.installmentPlans) ? backupData.data.installmentPlans : [];

            // 4. Import to DB
            // We use clearAllData which deletes everything and reseeds defaults.
            // But here we want to REPLACE with backup data.
            // So we delete explicitly first.

            const db = getDB();

            // Start Transaction-like sequence
            await db.execAsync('BEGIN TRANSACTION;');

            try {
                // Clear tables
                await db.execAsync(`
                    DELETE FROM transactions;
                    DELETE FROM debts;
                    DELETE FROM categories;
                    DELETE FROM transfers;
                    DELETE FROM investment_transactions;
                    DELETE FROM installment_plans;
                    DELETE FROM accounts;
                `);

                // Insert Accounts (before transfers, which reference them)
                for (const a of accounts) {
                    await db.runAsync(
                        `INSERT INTO accounts (id, name, type, currency_code, opening_balance, credit_limit, statement_day, due_day, is_archived, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                        [a.id, a.name, a.type, a.currency_code, a.opening_balance, a.credit_limit ?? null, a.statement_day ?? null, a.due_day ?? null, a.is_archived ?? 0, a.created_at, a.updated_at]
                    );
                }

                // Insert Transfers
                for (const tr of transfers) {
                    await db.runAsync(
                        `INSERT INTO transfers (id, from_account_id, to_account_id, amount, to_amount, date, note, created_at, deleted_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                        [tr.id, tr.from_account_id, tr.to_account_id, tr.amount, tr.to_amount, tr.date, tr.note ?? null, tr.created_at, tr.deleted_at ?? null]
                    );
                }

                // Insert Investment transactions (after accounts, which they reference)
                for (const it of investments) {
                    await db.runAsync(
                        `INSERT INTO investment_transactions (id, asset, side, quantity, unit_price, date, account_id, note, created_at, deleted_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                        [it.id, it.asset, it.side, it.quantity, it.unit_price, it.date, it.account_id ?? null, it.note ?? null, it.created_at, it.deleted_at ?? null]
                    );
                }

                // Insert Categories
                for (const cat of backupData.data.categories) {
                    await db.runAsync(
                        `INSERT INTO categories (id, name, type, icon, color, is_archived, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
                        [cat.id, cat.name, cat.type, cat.icon, cat.color, cat.is_archived, cat.created_at, cat.updated_at]
                    );
                }

                // Insert Installment plans (after accounts and categories, which they reference)
                for (const p of installmentPlans) {
                    await db.runAsync(
                        `INSERT INTO installment_plans (id, account_id, description, category_id, total_amount, installment_count, first_date, created_at, deleted_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                        [p.id, p.account_id, p.description, p.category_id, p.total_amount, p.installment_count, p.first_date, p.created_at, p.deleted_at ?? null]
                    );
                }

                // Insert Transactions
                for (const t of backupData.data.transactions) {
                    await db.runAsync(
                        `INSERT INTO transactions (id, amount, currency_code, gold_type, category_id, note, date, type, due_date, reminder_date, notification_id, debt_id, account_id, installment_plan_id, installment_no, created_at, updated_at, deleted_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                        [t.id, t.amount, t.currency_code, t.gold_type, t.category_id, t.note, t.date, t.type, t.due_date ?? null, t.reminder_date ?? null, t.notification_id ?? null, t.debt_id ?? null, t.account_id ?? null, t.installment_plan_id ?? null, t.installment_no ?? null, t.created_at, t.updated_at, t.deleted_at]
                    );
                }

                // Insert Debts
                for (const d of backupData.data.debts) {
                    await db.runAsync(
                        `INSERT INTO debts (id, contact_name, amount, remaining_amount, currency_code, gold_type, type, due_date, reminder_date, notification_id, note, is_settled, settled_at, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                        [d.id, d.contact_name, d.amount, d.remaining_amount, d.currency_code, d.gold_type, d.type, d.due_date, d.reminder_date ?? null, d.notification_id ?? null, d.note, d.is_settled, d.settled_at, d.created_at, d.updated_at]
                    );
                }

                await db.execAsync('COMMIT;');

            } catch (err) {
                await db.execAsync('ROLLBACK;');
                throw err;
            }

            // Old reminders belong to the replaced data, and imported
            // notification ids are not valid on this device.
            await NotificationService.cancelAll();
            await rescheduleReminders();
            await AccountService.rescheduleDueReminders();
            return true;

        } catch (error) {
            console.error('Import failed:', error);
            throw error;
        }
    }
};
