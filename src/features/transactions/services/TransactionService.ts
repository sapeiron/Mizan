import { getDB } from '../../../core/database/db';
import { Transaction } from '../types';

export const TransactionService = {
    /**
     * All income and expense records of a month (YYYY-MM), newest first,
     * with their category joined.
     */
    getMonthlyTransactions: async (year: number, month: number): Promise<Transaction[]> => {
        const db = getDB();
        const datePattern = `${year}-${month.toString().padStart(2, '0')}%`;

        return db.getAllAsync<Transaction>(
            `
      SELECT t.*, c.name AS category_name, c.icon AS category_icon, c.color AS category_color,
             a.name AS account_name, p.installment_count
      FROM transactions t
      LEFT JOIN categories c ON c.id = t.category_id
      LEFT JOIN accounts a ON a.id = t.account_id
      LEFT JOIN installment_plans p ON p.id = t.installment_plan_id
      WHERE t.date LIKE ?
        AND t.deleted_at IS NULL
      ORDER BY t.date DESC, t.created_at DESC
      `,
            [datePattern]
        );
    },
};
