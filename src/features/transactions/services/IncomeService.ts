import * as Crypto from 'expo-crypto';
import { getDB } from '../../../core/database/db';
import { CreateIncomeDTO, IncomeSummary, Transaction } from '../types';

const TABLE_NAME = 'transactions';
// NOTE: We use a single transactions table for income & expense records.
// Type is differentiated by the "type" column (INCOME | EXPENSE)

export const IncomeService = {
  /**
   * Adds a new income record to the database.
   */
  addIncome: async (data: CreateIncomeDTO): Promise<string> => {
    const db = getDB();
    const id = Crypto.randomUUID();
    const type = 'INCOME';

    // Validate Gold logic
    if (data.currency_code === 'GOLD' && !data.gold_type) {
      throw new Error('Gold transactions must have a gold_type specified.');
    }

    await db.runAsync(
      `
      INSERT INTO ${TABLE_NAME}
        (id, amount, currency_code, gold_type, category_id, note, date, type, account_id)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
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
        data.account_id ?? null,
      ]
    );

    return id;
  },

  /**
   * Overwrites the editable fields of an existing income record.
   */
  updateIncome: async (id: string, data: CreateIncomeDTO): Promise<void> => {
    const db = getDB();

    if (data.currency_code === 'GOLD' && !data.gold_type) {
      throw new Error('Gold transactions must have a gold_type specified.');
    }

    await db.runAsync(
      `
      UPDATE ${TABLE_NAME}
      SET amount = ?, currency_code = ?, gold_type = ?, category_id = ?, note = ?, date = ?,
          account_id = ?, updated_at = datetime('now')
      WHERE id = ? AND type = 'INCOME'
      `,
      [
        data.amount,
        data.currency_code,
        data.currency_code === 'GOLD' ? data.gold_type : null,
        data.category_id,
        data.note ?? null,
        data.date,
        data.account_id ?? null,
        id,
      ]
    );
  },

  /**
   * Fetches all income records for a specific month (YYYY-MM).
   */
  getMonthlyIncomes: async (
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
      WHERE t.type = 'INCOME'
        AND t.date LIKE ?
        AND t.deleted_at IS NULL
      ORDER BY t.date DESC, t.created_at DESC
      `,
      [datePattern]
    );
  },

  /**
   * Calculates total income grouped by currency and gold type.
   */
  getMonthlyIncomeSummary: async (
    year: number,
    month: number
  ): Promise<IncomeSummary[]> => {
    const db = getDB();
    const monthStr = month.toString().padStart(2, '0');
    const datePattern = `${year}-${monthStr}%`;

    return db.getAllAsync<IncomeSummary>(
      `
      SELECT
        currency_code,
        gold_type,
        SUM(amount) as total_amount
      FROM ${TABLE_NAME}
      WHERE type = 'INCOME'
        AND date LIKE ?
        AND deleted_at IS NULL
      GROUP BY currency_code, gold_type
      `,
      [datePattern]
    );
  },

  /**
   * Soft-deletes an income record by setting deleted_at.
   * Existing queries filter on `deleted_at IS NULL`, so the record
   * immediately disappears from lists and summaries.
   */
  deleteIncome: async (id: string): Promise<void> => {
    const db = getDB();
    await db.runAsync(
      `UPDATE ${TABLE_NAME} SET deleted_at = datetime('now') WHERE id = ?`,
      [id]
    );
  },
};
