// SDK 54 moved this API (documentDirectory, EncodingType, read/writeAsStringAsync) to /legacy
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import * as DocumentPicker from 'expo-document-picker';
import { getDB, deleteAllUserData, seedCategories } from '../database/db';
import { toLocalDateString } from '../utils/format';
import { NotificationService } from './NotificationService';
import { AccountService } from '../../features/accounts/services/AccountService';
import { BackupFormatError, parseBackup } from './backupValidation';

/**
 * Schedules fresh notifications for imported records whose reminder is still
 * in the future, and clears notification_id on all others.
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
            const notifId = await NotificationService.schedulePaymentReminder(
                t.note || 'Gider',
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
            const notifId = await NotificationService.schedulePaymentReminder(
                d.contact_name,
                new Date(d.reminder_date),
                { screen: 'Debts', type: d.type }
            );
            await db.runAsync('UPDATE debts SET notification_id = ? WHERE id = ?', [notifId, d.id]);
        } catch (e) {
            console.warn('Failed to reschedule debt reminder', d.id, e);
        }
    }
};

/**
 * Same conversion as migration v7 (kept separate: shipped migrations never
 * change). Installment expenses dated up to today stay as paid, later ones
 * become unpaid installment rows.
 */
const convertLegacyInstallments = async () => {
    await getDB().execAsync(`
        INSERT INTO installments (id, plan_id, installment_no, due_date, amount, paid_at, transaction_id)
        SELECT lower(hex(randomblob(16))), t.installment_plan_id, t.installment_no, t.date, t.amount,
               CASE WHEN t.date <= date('now', 'localtime') THEN t.date END,
               CASE WHEN t.date <= date('now', 'localtime') THEN t.id END
        FROM transactions t
        WHERE t.installment_plan_id IS NOT NULL AND t.deleted_at IS NULL;

        DELETE FROM transactions
        WHERE installment_plan_id IS NOT NULL AND date > date('now', 'localtime');
    `);
};

export const BackupService = {
    /**
     * Exports all core data (Transactions, Debts, Categories, Accounts,
     * Transfers, Investments) to a JSON file: either saved into a folder the
     * user picks ('device', Android) or handed to the share sheet ('share').
     * Cached rates are not exported (refetched anyway). Returns false if the
     * user cancelled the folder picker.
     */
    exportData: async (target: 'share' | 'device' = 'share'): Promise<boolean> => {
        try {
            const db = getDB();

            // 1. Fetch all data concurrently
            const [transactions, categories, debts, accounts, transfers, investments, installmentPlans, installments] = await Promise.all([
                db.getAllAsync('SELECT * FROM transactions'),
                db.getAllAsync('SELECT * FROM categories'),
                db.getAllAsync('SELECT * FROM debts'),
                db.getAllAsync('SELECT * FROM accounts'),
                db.getAllAsync('SELECT * FROM transfers'),
                db.getAllAsync('SELECT * FROM investment_transactions'),
                db.getAllAsync('SELECT * FROM installment_plans'),
                db.getAllAsync('SELECT * FROM installments')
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
                    installmentPlans,
                    installments
                }
            };

            const baseName = `mizan-backup-${toLocalDateString(new Date())}`;
            const jsonString = JSON.stringify(backupData, null, 2);

            // 3a. Save into a folder the user picks (Android). The app's own
            // documentDirectory is private: files there can't be picked again.
            if (target === 'device') {
                const SAF = FileSystem.StorageAccessFramework;
                const permission = await SAF.requestDirectoryPermissionsAsync();
                if (!permission.granted) return false;
                // Android adds ".json" from the MIME type
                const uri = await SAF.createFileAsync(permission.directoryUri, baseName, 'application/json');
                await FileSystem.writeAsStringAsync(uri, jsonString, { encoding: FileSystem.EncodingType.UTF8 });
                return true;
            }

            // 3b. Write a temporary copy and open the share sheet
            const fileUri = FileSystem.documentDirectory + `${baseName}.json`;
            await FileSystem.writeAsStringAsync(fileUri, jsonString, {
                encoding: FileSystem.EncodingType.UTF8
            });
            if (await Sharing.isAvailableAsync()) {
                await Sharing.shareAsync(fileUri, {
                    mimeType: 'application/json',
                    dialogTitle: 'Mizan Verilerini Dışa Aktar'
                });
            } else {
                throw new Error('Paylaşım özelliği bu cihazda kullanılamıyor.');
            }
            return true;

        } catch (error) {
            console.error('Backup failed:', error);
            throw error;
        }
    },

    /**
     * Imports data from a user-selected JSON file. Every row is checked
     * first; then the data is replaced in one transaction, so a bad file
     * leaves the current data untouched. Returns false if the user cancelled
     * file selection.
     */
    importData: async (): Promise<boolean> => {
        const result = await DocumentPicker.getDocumentAsync({
            // Not just application/json: files saved from WhatsApp or the
            // Downloads folder often carry octet-stream/text MIME types and
            // would be greyed out. parseBackup checks the content anyway.
            type: '*/*',
            copyToCacheDirectory: true
        });
        if (result.canceled) {
            return false;
        }

        const fileContent = await FileSystem.readAsStringAsync(result.assets[0].uri);
        const data = parseBackup(fileContent);

        const db = getDB();
        try {
            // Same connection as the app (not withExclusiveTransactionAsync):
            // foreign_keys is enabled per connection, and references must be
            // checked. Other screens only read meanwhile.
            await db.withTransactionAsync(async () => {
                await deleteAllUserData();

                // Parents before children (foreign keys)
                for (const a of data.accounts) {
                    await db.runAsync(
                        `INSERT INTO accounts (id, name, type, currency_code, opening_balance, credit_limit, statement_day, due_day, is_archived, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                        [a.id, a.name, a.type, a.currency_code, a.opening_balance, a.credit_limit ?? null, a.statement_day ?? null, a.due_day ?? null, a.is_archived ?? 0, a.created_at ?? null, a.updated_at ?? null]
                    );
                }

                for (const tr of data.transfers) {
                    await db.runAsync(
                        `INSERT INTO transfers (id, from_account_id, to_account_id, amount, to_amount, date, note, created_at, deleted_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                        [tr.id, tr.from_account_id, tr.to_account_id, tr.amount, tr.to_amount, tr.date, tr.note ?? null, tr.created_at ?? null, tr.deleted_at ?? null]
                    );
                }

                for (const it of data.investments) {
                    await db.runAsync(
                        `INSERT INTO investment_transactions (id, asset, side, quantity, unit_price, date, account_id, note, created_at, deleted_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                        [it.id, it.asset, it.side, it.quantity, it.unit_price, it.date, it.account_id ?? null, it.note ?? null, it.created_at ?? null, it.deleted_at ?? null]
                    );
                }

                for (const cat of data.categories) {
                    await db.runAsync(
                        `INSERT INTO categories (id, name, type, icon, color, is_archived, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
                        [cat.id, cat.name, cat.type, cat.icon ?? null, cat.color ?? null, cat.is_archived ?? 0, cat.created_at ?? null, cat.updated_at ?? null]
                    );
                }
                // Defaults missing from older backups (debt payments need them)
                await seedCategories();

                for (const p of data.installmentPlans) {
                    await db.runAsync(
                        `INSERT INTO installment_plans (id, account_id, description, category_id, total_amount, installment_count, first_date, purchase_date, created_at, deleted_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                        [p.id, p.account_id, p.description, p.category_id, p.total_amount, p.installment_count, p.first_date, p.purchase_date ?? null, p.created_at ?? null, p.deleted_at ?? null]
                    );
                }

                for (const t of data.transactions) {
                    await db.runAsync(
                        `INSERT INTO transactions (id, amount, currency_code, gold_type, category_id, note, date, type, due_date, reminder_date, notification_id, debt_id, account_id, installment_plan_id, installment_no, created_at, updated_at, deleted_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                        [t.id, t.amount, t.currency_code, t.gold_type ?? null, t.category_id, t.note ?? null, t.date, t.type, t.due_date ?? null, t.reminder_date ?? null, t.notification_id ?? null, t.debt_id ?? null, t.account_id ?? null, t.installment_plan_id ?? null, t.installment_no ?? null, t.created_at ?? null, t.updated_at ?? null, t.deleted_at ?? null]
                    );
                }

                for (const i of data.installments) {
                    await db.runAsync(
                        `INSERT INTO installments (id, plan_id, installment_no, due_date, amount, paid_at, transaction_id) VALUES (?, ?, ?, ?, ?, ?, ?)`,
                        [i.id, i.plan_id, i.installment_no, i.due_date, i.amount, i.paid_at ?? null, i.transaction_id ?? null]
                    );
                }
                // Backups made before v7 have no installments: their plans
                // carry pre-generated expenses. Convert them like migration v7.
                if (data.installments.length === 0 && data.installmentPlans.length > 0) {
                    await convertLegacyInstallments();
                }

                for (const d of data.debts) {
                    await db.runAsync(
                        `INSERT INTO debts (id, contact_name, amount, remaining_amount, currency_code, gold_type, type, due_date, reminder_date, notification_id, note, is_settled, settled_at, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                        [d.id, d.contact_name, d.amount, d.remaining_amount, d.currency_code, d.gold_type ?? null, d.type, d.due_date ?? null, d.reminder_date ?? null, d.notification_id ?? null, d.note ?? null, d.is_settled ?? 0, d.settled_at ?? null, d.created_at ?? null, d.updated_at ?? null]
                    );
                }
            });
        } catch (error) {
            // Rolled back: the previous data is still there
            console.error('Import failed:', error);
            throw new BackupFormatError('Yedek dosyası bu sürümle uyumsuz veya bozuk. Mevcut verileriniz değiştirilmedi.');
        }

        // Old reminders belong to the replaced data, and imported
        // notification ids are not valid on this device.
        await NotificationService.cancelProfile();
        await rescheduleReminders();
        await AccountService.rescheduleDueReminders();
        return true;
    }
};
