import * as Crypto from 'expo-crypto';
import { getDB } from '../../../core/database/db';
import { AccountMovement, CreateTransferDTO } from '../../transactions/types';

const TABLE_NAME = 'transfers';

export const TransferService = {
    /**
     * Moves money between two of the user's accounts. Not income or expense,
     * so it does not appear in monthly reports. Paying a credit card from a
     * bank account is a transfer into the card.
     */
    addTransfer: async (data: CreateTransferDTO): Promise<string> => {
        if (data.from_account_id === data.to_account_id) {
            throw new Error('Kaynak ve hedef hesap aynı olamaz.');
        }
        if (data.amount <= 0 || data.to_amount <= 0) {
            throw new Error('Tutar sıfırdan büyük olmalıdır.');
        }

        const db = getDB();
        const id = Crypto.randomUUID();
        await db.runAsync(
            `
      INSERT INTO ${TABLE_NAME} (id, from_account_id, to_account_id, amount, to_amount, date, note)
      VALUES (?, ?, ?, ?, ?, ?, ?)
      `,
            [id, data.from_account_id, data.to_account_id, data.amount, data.to_amount, data.date, data.note ?? null]
        );
        return id;
    },

    /** Soft-deletes a transfer; both balances revert automatically. */
    deleteTransfer: async (id: string): Promise<void> => {
        const db = getDB();
        await db.runAsync(`UPDATE ${TABLE_NAME} SET deleted_at = datetime('now') WHERE id = ?`, [id]);
    },

    /**
     * Full history of an account, newest first: its income/expense records
     * and the transfers in and out of it.
     */
    getAccountMovements: async (accountId: string): Promise<AccountMovement[]> => {
        const db = getDB();
        return db.getAllAsync<AccountMovement>(
            `
      -- Compound SELECT: ORDER BY only matches aliased result columns
      SELECT 'TX' AS kind, t.id AS id, t.date AS date, t.created_at AS created_at,
             CASE WHEN t.type = 'INCOME' THEN t.amount ELSE -t.amount END AS signed_amount,
             t.note, c.name AS category_name, c.icon AS category_icon, c.color AS category_color,
             t.debt_id, NULL AS direction, NULL AS other_account_name, NULL AS asset, NULL AS side,
             NULL AS installment_count, NULL AS installment_no, NULL AS unpaid_count, NULL AS next_due_date,
             t.installment_plan_id AS plan_id
      FROM transactions t
      LEFT JOIN categories c ON c.id = t.category_id
      WHERE t.account_id = ? AND t.deleted_at IS NULL

      UNION ALL

      SELECT 'TRANSFER' AS kind, tr.id AS id, tr.date AS date, tr.created_at AS created_at,
             CASE WHEN tr.to_account_id = ? THEN tr.to_amount ELSE -tr.amount END AS signed_amount,
             tr.note, NULL, NULL, NULL, NULL,
             CASE WHEN tr.to_account_id = ? THEN 'IN' ELSE 'OUT' END AS direction,
             o.name AS other_account_name, NULL, NULL, NULL, NULL, NULL, NULL, NULL
      FROM ${TABLE_NAME} tr
      LEFT JOIN accounts o
        ON o.id = CASE WHEN tr.to_account_id = ? THEN tr.from_account_id ELSE tr.to_account_id END
      WHERE (tr.from_account_id = ? OR tr.to_account_id = ?) AND tr.deleted_at IS NULL

      UNION ALL

      -- Buying spends TRY from the account, selling brings TRY in
      SELECT 'INVESTMENT' AS kind, it.id AS id, it.date AS date, it.created_at AS created_at,
             CASE WHEN it.side = 'SELL' THEN it.quantity * it.unit_price ELSE -it.quantity * it.unit_price END AS signed_amount,
             it.note, NULL, NULL, NULL, NULL, NULL, NULL, it.asset, it.side, NULL, NULL, NULL, NULL, NULL
      FROM investment_transactions it
      WHERE it.account_id = ? AND it.deleted_at IS NULL

      UNION ALL

      -- Balance/debt entered when the account was opened (or shifted by a correction)
      SELECT 'OPENING' AS kind, a.id AS id, date(a.created_at, 'localtime') AS date, a.created_at AS created_at,
             a.opening_balance AS signed_amount, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL,
             NULL, NULL, NULL, NULL, NULL
      FROM accounts a
      WHERE a.id = ? AND a.opening_balance <> 0

      UNION ALL

      -- Card plans (K12) at their full amount, except legacy installments
      -- whose expense is on the card itself (listed above as TX)
      SELECT 'CARD_PURCHASE' AS kind, p.id AS id, COALESCE(p.purchase_date, p.first_date) AS date,
             p.created_at AS created_at,
             -COALESCE((SELECT SUM(i.amount) FROM installments i LEFT JOIN transactions pt ON pt.id = i.transaction_id
                        WHERE i.plan_id = p.id
                          AND NOT (i.transaction_id IS NOT NULL AND COALESCE(pt.account_id, '') = p.account_id)), 0)
               AS signed_amount,
             p.description, c.name, c.icon, c.color, NULL, NULL, NULL, NULL, NULL,
             p.installment_count, NULL,
             (SELECT COUNT(*) FROM installments i WHERE i.plan_id = p.id AND i.paid_at IS NULL),
             (SELECT MIN(i.due_date) FROM installments i WHERE i.plan_id = p.id AND i.paid_at IS NULL),
             p.id
      FROM installment_plans p
      LEFT JOIN categories c ON c.id = p.category_id
      WHERE p.account_id = ? AND p.deleted_at IS NULL

      UNION ALL

      -- Installments paid before the plan was entered ("önceden ödendi"), one row per plan
      SELECT 'CARD_PREPAID' AS kind, p.id || '-prepaid' AS id, MAX(i.due_date) AS date, p.created_at AS created_at,
             SUM(i.amount) AS signed_amount, p.description, c.name, c.icon, c.color, NULL, NULL, NULL, NULL, NULL,
             p.installment_count, COUNT(*), NULL, NULL, p.id
      FROM installments i
      JOIN installment_plans p ON p.id = i.plan_id
      LEFT JOIN categories c ON c.id = p.category_id
      WHERE p.account_id = ? AND p.deleted_at IS NULL AND i.paid_at IS NOT NULL AND i.transaction_id IS NULL
      GROUP BY p.id

      UNION ALL

      -- "Öde" payments made from another account lower the card debt
      SELECT 'CARD_PAYMENT' AS kind, i.id AS id, i.paid_at AS date, pt.created_at AS created_at,
             i.amount AS signed_amount, p.description, c.name, c.icon, c.color, NULL, NULL,
             src.name AS other_account_name, NULL, NULL,
             p.installment_count, i.installment_no, NULL, NULL, i.plan_id
      FROM installments i
      JOIN installment_plans p ON p.id = i.plan_id
      JOIN transactions pt ON pt.id = i.transaction_id
      LEFT JOIN accounts src ON src.id = pt.account_id
      LEFT JOIN categories c ON c.id = p.category_id
      WHERE p.account_id = ? AND p.deleted_at IS NULL AND pt.deleted_at IS NULL
        AND (pt.account_id IS NULL OR pt.account_id <> p.account_id)

      ORDER BY date DESC, created_at DESC
      `,
            [accountId, accountId, accountId, accountId, accountId, accountId, accountId, accountId, accountId, accountId, accountId]
        ).then(rows => rows.filter(r => !(r.kind === 'CARD_PURCHASE' && Math.abs(r.signed_amount) < 0.005)));
    },
};
