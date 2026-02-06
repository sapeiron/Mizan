import * as Crypto from 'expo-crypto';
import { getDB } from '../../../core/database/db';
import { CreateIncomeDTO, IncomeSummary, Transaction } from '../types';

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
        (id, amount, currency_code, gold_type, category_id, note, date, type, due_date, reminder_date, notification_id)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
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
                data.notification_id ?? null
            ]
        );

        return id;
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
      SELECT *
      FROM ${TABLE_NAME}
      WHERE type = 'EXPENSE'
        AND date LIKE ?
        AND deleted_at IS NULL
      ORDER BY date DESC, created_at DESC
      `,
            [datePattern]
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
};
