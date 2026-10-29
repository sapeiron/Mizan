import * as Crypto from 'expo-crypto';
import { getDB } from '../../../core/database/db';
import { toLocalDateString } from '../../../core/utils/format';
import { CreateInstallmentPlanDTO, InstallmentPlanSummary } from '../types';
import { addMonthsClamped, splitInstallments } from '../installmentCalc';

const TABLE_NAME = 'installment_plans';

export const InstallmentService = {
    /**
     * Creates a card installment plan and its N dated expense records in one
     * transaction. Each record is a normal expense on the card account, so
     * reports, balances and the card debt work without special cases.
     */
    createPlan: async (data: CreateInstallmentPlanDTO): Promise<string> => {
        const db = getDB();

        if (!Number.isInteger(data.installment_count) || data.installment_count < 2 || data.installment_count > 36) {
            throw new Error('Taksit sayısı 2 ile 36 arasında olmalıdır.');
        }
        if (data.total_amount <= 0) {
            throw new Error('Tutar sıfırdan büyük olmalıdır.');
        }

        const account = await db.getFirstAsync<{ type: string; currency_code: string }>(
            'SELECT type, currency_code FROM accounts WHERE id = ?',
            [data.account_id]
        );
        if (account?.type !== 'CREDIT_CARD') {
            throw new Error('Taksit yalnızca kredi kartına yapılabilir.');
        }

        const planId = Crypto.randomUUID();
        const amounts = splitInstallments(data.total_amount, data.installment_count);

        await db.withTransactionAsync(async () => {
            await db.runAsync(
                `
        INSERT INTO ${TABLE_NAME} (id, account_id, description, category_id, total_amount, installment_count, first_date)
        VALUES (?, ?, ?, ?, ?, ?, ?)
        `,
                [planId, data.account_id, data.description, data.category_id, data.total_amount, data.installment_count, data.first_date]
            );

            for (let i = 0; i < data.installment_count; i++) {
                await db.runAsync(
                    `
          INSERT INTO transactions
            (id, amount, currency_code, gold_type, category_id, note, date, type, account_id, installment_plan_id, installment_no)
          VALUES (?, ?, ?, NULL, ?, ?, ?, 'EXPENSE', ?, ?, ?)
          `,
                    [
                        Crypto.randomUUID(),
                        amounts[i],
                        account.currency_code,
                        data.category_id,
                        data.description,
                        addMonthsClamped(data.first_date, i),
                        data.account_id,
                        planId,
                        i + 1,
                    ]
                );
            }
        });
        return planId;
    },

    /** Installments falling in a month (YYYY-MM), summed per currency. */
    getMonthlyTotals: async (year: number, month: number): Promise<{ currency_code: string; total: number }[]> => {
        const db = getDB();
        const datePattern = `${year}-${month.toString().padStart(2, '0')}%`;
        return db.getAllAsync<{ currency_code: string; total: number }>(
            `
      SELECT currency_code, SUM(amount) AS total
      FROM transactions
      WHERE installment_plan_id IS NOT NULL AND deleted_at IS NULL AND date LIKE ?
      GROUP BY currency_code
      ORDER BY currency_code = 'TRY' DESC
      `,
            [datePattern]
        );
    },

    /** Soft-deletes a plan together with all of its installments. */
    deletePlan: async (planId: string): Promise<void> => {
        const db = getDB();
        await db.withTransactionAsync(async () => {
            await db.runAsync(`UPDATE ${TABLE_NAME} SET deleted_at = datetime('now') WHERE id = ?`, [planId]);
            await db.runAsync(
                `UPDATE transactions SET deleted_at = datetime('now') WHERE installment_plan_id = ? AND deleted_at IS NULL`,
                [planId]
            );
        });
    },

    /**
     * Active plans with progress: installments dated up to today count as
     * paid (they are on a past statement), later ones as remaining.
     * Unfinished plans first, then by next installment date.
     */
    getPlans: async (): Promise<InstallmentPlanSummary[]> => {
        const db = getDB();
        const today = toLocalDateString(new Date());
        return db.getAllAsync<InstallmentPlanSummary>(
            `
      SELECT p.id, p.account_id, a.name AS account_name, a.currency_code, p.description,
             p.total_amount, p.installment_count, p.first_date,
             (SELECT COUNT(*) FROM transactions t
                WHERE t.installment_plan_id = p.id AND t.deleted_at IS NULL AND t.date <= ?) AS paid_count,
             COALESCE((SELECT SUM(t.amount) FROM transactions t
                WHERE t.installment_plan_id = p.id AND t.deleted_at IS NULL AND t.date > ?), 0) AS remaining_amount,
             (SELECT MIN(t.date) FROM transactions t
                WHERE t.installment_plan_id = p.id AND t.deleted_at IS NULL AND t.date > ?) AS next_date,
             (SELECT t.amount FROM transactions t
                WHERE t.installment_plan_id = p.id AND t.deleted_at IS NULL AND t.date > ?
                ORDER BY t.date LIMIT 1) AS next_amount
      FROM ${TABLE_NAME} p
      LEFT JOIN accounts a ON a.id = p.account_id
      WHERE p.deleted_at IS NULL
      ORDER BY (next_date IS NULL), next_date, p.created_at DESC
      `,
            [today, today, today, today]
        );
    },
};
