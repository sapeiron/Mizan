import * as Crypto from 'expo-crypto';
import { getDB } from '../../../core/database/db';
import { CategoryTotal, CreateIncomeDTO, CurrencyCode, IncomeSummary, Transaction } from '../types';
import { NotificationService } from '../../../core/services/NotificationService';

// Reusing types from Income (CreateIncomeDTO) for simplicity since fields are identical
// Ideally we would export a specialized CreateExpenseDTO
export type CreateExpenseDTO = CreateIncomeDTO;
export type ExpenseSummary = IncomeSummary;

const TABLE_NAME = 'transactions';

export const ExpenseService = {
    /**
     * Adds a new expense record to the database.
     */
    addExpense: async (data: CreateExpenseDTO): Promise<string> => {
        const db = getDB();
        const id = Crypto.randomUUID();
        const type = 'EXPENSE';

        // Validate Gold logic
        if (data.currency_code === 'GOLD' && !data.gold_type) {
            throw new Error('Gold transactions must have a gold_type specified.');
        }

        await db.runAsync(
            `
      INSERT INTO ${TABLE_NAME}
        (id, amount, currency_code, gold_type, category_id, note, date, type, due_date, reminder_date, notification_id, account_id)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `,
            [
                id,
                data.amount,
                data.currency_code,
                data.currency_code === 'GOLD' ? data.gold_type : null,
                data.category_id,
                data.note ?? null,
                data.date,
                type,
                data.due_date ?? null,
                data.reminder_date ?? null,
                data.notification_id ?? null,
                data.account_id ?? null
            ]
        );

        return id;
    },

    /**
     * Overwrites the editable fields of an existing expense record.
     * The previous reminder is cancelled; the caller schedules the new one
     * (if any) and passes its id in data.notification_id.
     */
    updateExpense: async (id: string, data: CreateExpenseDTO): Promise<void> => {
        const db = getDB();

        if (data.currency_code === 'GOLD' && !data.gold_type) {
            throw new Error('Gold transactions must have a gold_type specified.');
        }

        const record = await db.getFirstAsync<{ notification_id: string | null }>(
            `SELECT notification_id FROM ${TABLE_NAME} WHERE id = ?`,
            [id]
        );
        if (record?.notification_id) {
            await NotificationService.cancelNotification(record.notification_id);
        }

        await db.runAsync(
            `
      UPDATE ${TABLE_NAME}
      SET amount = ?, currency_code = ?, gold_type = ?, category_id = ?, note = ?, date = ?,
          due_date = ?, reminder_date = ?, notification_id = ?, account_id = ?, updated_at = datetime('now')
      WHERE id = ? AND type = 'EXPENSE'
      `,
            [
                data.amount,
                data.currency_code,
                data.currency_code === 'GOLD' ? data.gold_type : null,
                data.category_id,
                data.note ?? null,
                data.date,
                data.due_date ?? null,
                data.reminder_date ?? null,
                data.notification_id ?? null,
                data.account_id ?? null,
                id,
            ]
        );
    },

    /**
     * Fetches all expense records for a specific month (YYYY-MM).
     */
    getMonthlyExpenses: async (
        year: number,
        month: number
    ): Promise<Transaction[]> => {
        const db = getDB();
        const monthStr = month.toString().padStart(2, '0');
        const datePattern = `${year}-${monthStr}%`;

        return db.getAllAsync<Transaction>(
            `
      SELECT t.*, c.name AS category_name, c.icon AS category_icon, c.color AS category_color
      FROM ${TABLE_NAME} t
      LEFT JOIN categories c ON c.id = t.category_id
      WHERE t.type = 'EXPENSE'
        AND t.date LIKE ?
        AND t.deleted_at IS NULL
      ORDER BY t.date DESC, t.created_at DESC
      `,
            [datePattern]
        );
    },

    /**
     * Monthly expense totals per category for one currency, largest first.
     * Currencies are not mixed: there is no exchange-rate conversion yet.
     */
    getMonthlyCategoryBreakdown: async (
        year: number,
        month: number,
        currency: CurrencyCode
    ): Promise<CategoryTotal[]> => {
        const db = getDB();
        const datePattern = `${year}-${month.toString().padStart(2, '0')}%`;

        return db.getAllAsync<CategoryTotal>(
            `
      SELECT t.category_id, c.name, c.icon, c.color, SUM(t.amount) AS total
      FROM ${TABLE_NAME} t
      LEFT JOIN categories c ON c.id = t.category_id
      WHERE t.type = 'EXPENSE'
        AND t.currency_code = ?
        AND t.date LIKE ?
        AND t.deleted_at IS NULL
      GROUP BY t.category_id
      ORDER BY total DESC
      `,
            [currency, datePattern]
        );
    },

    /**
     * Calculates total expense grouped by currency and gold type.
     */
    getMonthlyExpenseSummary: async (
        year: number,
        month: number
    ): Promise<ExpenseSummary[]> => {
        const db = getDB();
        const monthStr = month.toString().padStart(2, '0');
        const datePattern = `${year}-${monthStr}%`;

        return db.getAllAsync<ExpenseSummary>(
            `
      SELECT
        currency_code,
        gold_type,
        SUM(amount) as total_amount
      FROM ${TABLE_NAME}
      WHERE type = 'EXPENSE'
        AND date LIKE ?
        AND deleted_at IS NULL
      GROUP BY currency_code, gold_type
      `,
            [datePattern]
        );
    },

    /**
     * Soft-deletes an expense record and cancels its reminder notification
     * if one was scheduled. Existing queries filter on `deleted_at IS NULL`.
     */
    deleteExpense: async (id: string): Promise<void> => {
        const db = getDB();

        // Cancel any pending reminder before removing the record
        const record = await db.getFirstAsync<{ notification_id: string | null }>(
            `SELECT notification_id FROM ${TABLE_NAME} WHERE id = ?`,
            [id]
        );

        if (record?.notification_id) {
            await NotificationService.cancelNotification(record.notification_id);
        }

        await db.runAsync(
            `UPDATE ${TABLE_NAME} SET deleted_at = datetime('now') WHERE id = ?`,
            [id]
        );
    },
};
