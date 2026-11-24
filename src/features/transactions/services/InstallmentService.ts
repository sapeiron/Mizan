import * as Crypto from 'expo-crypto';
import { getDB } from '../../../core/database/db';
import { roundAmount } from '../../../core/utils/format';
import { CreateInstallmentPlanDTO, Installment, InstallmentPlanSummary } from '../types';
import { addMonthsClamped, splitInstallments, statementDueDate } from '../installmentCalc';
import { NotificationService } from '../../../core/services/NotificationService';

const TABLE_NAME = 'installment_plans';

interface UnpaidRow {
    id: string;
    plan_id: string;
    installment_no: number;
    amount: number;
    description: string;
    category_id: string;
    currency_code: string;
}

// Unpaid installments of active plans with what their expense needs
const UNPAID_ROWS_SQL = `
    SELECT i.id, i.plan_id, i.installment_no, i.amount, p.description, p.category_id, a.currency_code
    FROM installments i
    JOIN installment_plans p ON p.id = i.plan_id
    JOIN accounts a ON a.id = p.account_id
    WHERE p.deleted_at IS NULL AND i.paid_at IS NULL`;

/** Turns unpaid installments into expenses on the paying account, in one transaction. */
const payRows = async (rows: UnpaidRow[], accountId: string | null, date: string) => {
    const db = getDB();
    if (accountId) {
        const source = await db.getFirstAsync<{ type: string; currency_code: string }>(
            'SELECT type, currency_code FROM accounts WHERE id = ?',
            [accountId]
        );
        if (!source || source.type === 'CREDIT_CARD' || rows.some(r => r.currency_code !== source.currency_code)) {
            throw new Error('Kart borcu, kartla aynı para biriminde bir banka veya nakit hesabından ödenebilir.');
        }
    }
    await db.withTransactionAsync(async () => {
        for (const row of rows) {
            const transactionId = Crypto.randomUUID();
            await db.runAsync(
                `
        INSERT INTO transactions
          (id, amount, currency_code, gold_type, category_id, note, date, type, account_id, installment_plan_id, installment_no)
        VALUES (?, ?, ?, NULL, ?, ?, ?, 'EXPENSE', ?, ?, ?)
        `,
                [transactionId, row.amount, row.currency_code, row.category_id, row.description, date, accountId, row.plan_id, row.installment_no]
            );
            await db.runAsync('UPDATE installments SET paid_at = ?, transaction_id = ? WHERE id = ?', [date, transactionId, row.id]);
        }
    });
};

/**
 * Card installment plans (K10). A plan and its installments are created
 * unpaid: they raise the card debt (see BALANCE_SQL) but are not expenses.
 * "Taksit Öde" (payInstallments) turns the next installment(s) into expenses
 * on the account the money came from, which also lowers the card debt.
 */
export const InstallmentService = {
    createPlan: async (data: CreateInstallmentPlanDTO): Promise<string> => {
        const db = getDB();

        // 1 = single (one-shot) card purchase (K12)
        if (!Number.isInteger(data.installment_count) || data.installment_count < 1 || data.installment_count > 36) {
            throw new Error('Taksit sayısı 1 ile 36 arasında olmalıdır.');
        }
        if (data.total_amount <= 0) {
            throw new Error('Tutar sıfırdan büyük olmalıdır.');
        }
        if (!Number.isInteger(data.paid_count) || data.paid_count < 0 || data.paid_count >= data.installment_count) {
            throw new Error('Ödenmiş taksit sayısı, taksit sayısından küçük olmalıdır.');
        }

        const account = await db.getFirstAsync<{ type: string }>('SELECT type FROM accounts WHERE id = ?', [data.account_id]);
        if (account?.type !== 'CREDIT_CARD') {
            throw new Error('Taksit yalnızca kredi kartına yapılabilir.');
        }

        const planId = Crypto.randomUUID();
        const amounts = splitInstallments(data.total_amount, data.installment_count);
        // Dates count from the first unpaid one so its day of month is kept exactly
        const dueDate = (i: number) => addMonthsClamped(data.next_due_date, i - data.paid_count);

        await db.withTransactionAsync(async () => {
            await db.runAsync(
                `
        INSERT INTO ${TABLE_NAME} (id, account_id, description, category_id, total_amount, installment_count, first_date, purchase_date)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        `,
                [planId, data.account_id, data.description, data.category_id, data.total_amount, data.installment_count, dueDate(0), data.purchase_date ?? null]
            );

            for (let i = 0; i < data.installment_count; i++) {
                // Paid before the plan was entered: no expense (it is already in the past)
                const paidAt = i < data.paid_count ? dueDate(i) : null;
                await db.runAsync(
                    `INSERT INTO installments (id, plan_id, installment_no, due_date, amount, paid_at) VALUES (?, ?, ?, ?, ?, ?)`,
                    [Crypto.randomUUID(), planId, i + 1, dueDate(i), amounts[i], paidAt]
                );
            }
        });
        return planId;
    },

    /** Installments due in a month (YYYY-MM): total and paid part, per currency. */
    getMonthlyTotals: async (
        year: number,
        month: number
    ): Promise<{ currency_code: string; total: number; paid: number }[]> => {
        const db = getDB();
        const datePattern = `${year}-${month.toString().padStart(2, '0')}%`;
        return db.getAllAsync<{ currency_code: string; total: number; paid: number }>(
            `
      SELECT a.currency_code, SUM(i.amount) AS total,
             SUM(CASE WHEN i.paid_at IS NOT NULL THEN i.amount ELSE 0 END) AS paid
      FROM installments i
      JOIN ${TABLE_NAME} p ON p.id = i.plan_id
      JOIN accounts a ON a.id = p.account_id
      WHERE p.deleted_at IS NULL AND i.due_date LIKE ?
      GROUP BY a.currency_code
      ORDER BY a.currency_code = 'TRY' DESC
      `,
            [datePattern]
        );
    },

    getInstallments: async (planId: string): Promise<Installment[]> => {
        const db = getDB();
        return db.getAllAsync<Installment>(
            `
      SELECT i.*, a.name AS account_name
      FROM installments i
      LEFT JOIN transactions t ON t.id = i.transaction_id
      LEFT JOIN accounts a ON a.id = t.account_id
      WHERE i.plan_id = ?
      ORDER BY i.installment_no
      `,
            [planId]
        );
    },

    /**
     * Pays the next `count` unpaid installments of a plan: one expense per
     * installment, dated `date`, on `accountId` (null = untracked cash). The
     * card debt drops because the installments are no longer unpaid.
     */
    payInstallments: async (planId: string, count: number, accountId: string | null, date: string): Promise<void> => {
        const rows = await getDB().getAllAsync<UnpaidRow>(
            `${UNPAID_ROWS_SQL} AND i.plan_id = ? ORDER BY i.installment_no LIMIT ?`,
            [planId, count]
        );
        if (count < 1 || rows.length < count) {
            throw new Error('Ödenecek bu kadar taksit yok.');
        }
        await payRows(rows, accountId, date);
    },

    /**
     * Pays every unpaid installment of a card due on or before `upTo`
     * (the statement: single purchases and installments together).
     */
    payDue: async (cardId: string, upTo: string, accountId: string | null, date: string): Promise<number> => {
        const rows = await getDB().getAllAsync<UnpaidRow>(
            `${UNPAID_ROWS_SQL} AND p.account_id = ? AND i.due_date <= ? ORDER BY i.due_date, i.installment_no`,
            [cardId, upTo]
        );
        if (rows.length === 0) {
            throw new Error('Bu tarihe kadar ödenecek kart borcu yok.');
        }
        await payRows(rows, accountId, date);
        return rows.length;
    },

    /** A card's unpaid plan amounts: due on or before `upTo`, and later. */
    getCardDues: async (cardId: string, upTo: string): Promise<{ due: number; later: number }> => {
        const row = await getDB().getFirstAsync<{ due: number | null; later: number | null }>(
            `
      SELECT SUM(CASE WHEN i.due_date <= ? THEN i.amount END) AS due,
             SUM(CASE WHEN i.due_date > ? THEN i.amount END) AS later
      FROM installments i
      JOIN ${TABLE_NAME} p ON p.id = i.plan_id
      WHERE p.account_id = ? AND p.deleted_at IS NULL AND i.paid_at IS NULL
      `,
            [upTo, upTo, cardId]
        );
        return { due: roundAmount(row?.due ?? 0, 'TRY'), later: roundAmount(row?.later ?? 0, 'TRY') };
    },

    /** Unpaid installments due on or before `upTo`, summed per card. */
    getDueByCard: async (upTo: string): Promise<{ account_id: string; account_name: string; currency_code: string; total: number; count: number }[]> => {
        return getDB().getAllAsync(
            `
      SELECT p.account_id, a.name AS account_name, a.currency_code, SUM(i.amount) AS total, COUNT(*) AS count
      FROM installments i
      JOIN ${TABLE_NAME} p ON p.id = i.plan_id
      JOIN accounts a ON a.id = p.account_id
      WHERE p.deleted_at IS NULL AND i.paid_at IS NULL AND i.due_date <= ?
      GROUP BY p.account_id
      ORDER BY a.rowid
      `,
            [upTo]
        );
    },

    /**
     * Moves an ordinary expense on a credit card (entered before K12, or
     * edited onto a card) to the Kart tab as an unpaid single purchase due
     * with its statement. The card debt is unchanged (the expense leaves, the
     * unpaid installment comes in); the expense reappears when paid.
     * Only for expenses not yet paid: a paid one would be paid twice.
     */
    convertExpenseToCardPurchase: async (transactionId: string): Promise<void> => {
        const db = getDB();
        const tx = await db.getFirstAsync<{
            amount: number; date: string; note: string | null; category_id: string; type: string;
            account_id: string | null; installment_plan_id: string | null; debt_id: string | null;
            notification_id: string | null; category_name: string | null;
            account_type: string | null; statement_day: number | null; due_day: number | null;
        }>(
            `SELECT t.amount, t.date, t.note, t.category_id, t.type, t.account_id, t.installment_plan_id, t.debt_id,
                    t.notification_id, c.name AS category_name, a.type AS account_type, a.statement_day, a.due_day
             FROM transactions t
             LEFT JOIN categories c ON c.id = t.category_id
             LEFT JOIN accounts a ON a.id = t.account_id
             WHERE t.id = ? AND t.deleted_at IS NULL`,
            [transactionId]
        );
        if (!tx || tx.type !== 'EXPENSE' || tx.account_type !== 'CREDIT_CARD' || tx.installment_plan_id || tx.debt_id) {
            throw new Error('Yalnızca kredi kartına yazılmış sıradan bir gider kart harcamasına çevrilebilir.');
        }

        const planId = Crypto.randomUUID();
        const dueDate = statementDueDate(tx.date, tx.statement_day, tx.due_day);
        await db.withTransactionAsync(async () => {
            await db.runAsync(
                `INSERT INTO ${TABLE_NAME} (id, account_id, description, category_id, total_amount, installment_count, first_date, purchase_date)
                 VALUES (?, ?, ?, ?, ?, 1, ?, ?)`,
                [planId, tx.account_id, tx.note || tx.category_name || 'Kart harcaması', tx.category_id, tx.amount, dueDate, tx.date]
            );
            await db.runAsync(
                'INSERT INTO installments (id, plan_id, installment_no, due_date, amount) VALUES (?, ?, 1, ?, ?)',
                [Crypto.randomUUID(), planId, dueDate, tx.amount]
            );
            await db.runAsync(`UPDATE transactions SET deleted_at = datetime('now') WHERE id = ?`, [transactionId]);
        });
        // The card's due reminder covers it now
        if (tx.notification_id) {
            await NotificationService.cancelNotification(tx.notification_id);
        }
    },

    /**
     * Marks an unpaid installment as paid before the plan was entered (e.g.
     * paid before using the app): no expense is created, the card debt drops.
     */
    markPaidBefore: async (installmentId: string): Promise<void> => {
        await getDB().runAsync(
            'UPDATE installments SET paid_at = due_date WHERE id = ? AND paid_at IS NULL',
            [installmentId]
        );
    },

    /** Undoes markPaidBefore (only for installments paid without an expense). */
    markUnpaid: async (installmentId: string): Promise<void> => {
        await getDB().runAsync(
            'UPDATE installments SET paid_at = NULL WHERE id = ? AND transaction_id IS NULL',
            [installmentId]
        );
    },

    /** Undoes one "Taksit Öde": deletes its expense and marks the installment unpaid again. */
    revertPayment: async (transactionId: string): Promise<void> => {
        const db = getDB();
        await db.withTransactionAsync(async () => {
            await db.runAsync(`UPDATE transactions SET deleted_at = datetime('now') WHERE id = ?`, [transactionId]);
            await db.runAsync('UPDATE installments SET paid_at = NULL, transaction_id = NULL WHERE transaction_id = ?', [transactionId]);
        });
    },

    /** Soft-deletes a plan (its unpaid installments stop counting) and the expenses of its payments. */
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

    /** Active plans with progress; unfinished first, then by next due date. */
    getPlans: async (): Promise<InstallmentPlanSummary[]> => {
        const db = getDB();
        const rows = await db.getAllAsync<InstallmentPlanSummary>(
            `
      SELECT p.id, p.account_id, a.name AS account_name, a.currency_code, p.description, p.category_id,
             p.total_amount, p.installment_count, p.first_date, p.purchase_date,
             (SELECT COUNT(*) FROM installments i WHERE i.plan_id = p.id AND i.paid_at IS NOT NULL) AS paid_count,
             COALESCE((SELECT SUM(i.amount) FROM installments i WHERE i.plan_id = p.id AND i.paid_at IS NULL), 0) AS remaining_amount,
             n.due_date AS next_date, n.installment_no AS next_no, n.amount AS next_amount
      FROM ${TABLE_NAME} p
      LEFT JOIN accounts a ON a.id = p.account_id
      LEFT JOIN installments n ON n.id = (
          SELECT i.id FROM installments i WHERE i.plan_id = p.id AND i.paid_at IS NULL ORDER BY i.installment_no LIMIT 1)
      WHERE p.deleted_at IS NULL
      ORDER BY (n.due_date IS NULL), n.due_date, p.created_at DESC
      `
        );
        return rows.map(r => ({ ...r, remaining_amount: roundAmount(r.remaining_amount, 'TRY') }));
    },
};
