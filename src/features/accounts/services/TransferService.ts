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
             t.debt_id, NULL AS direction, NULL AS other_account_name, NULL AS asset, NULL AS side
      FROM transactions t
      LEFT JOIN categories c ON c.id = t.category_id
      WHERE t.account_id = ? AND t.deleted_at IS NULL

      UNION ALL

      SELECT 'TRANSFER' AS kind, tr.id AS id, tr.date AS date, tr.created_at AS created_at,
             CASE WHEN tr.to_account_id = ? THEN tr.to_amount ELSE -tr.amount END AS signed_amount,
             tr.note, NULL, NULL, NULL, NULL,
             CASE WHEN tr.to_account_id = ? THEN 'IN' ELSE 'OUT' END AS direction,
             o.name AS other_account_name, NULL, NULL
      FROM ${TABLE_NAME} tr
      LEFT JOIN accounts o
        ON o.id = CASE WHEN tr.to_account_id = ? THEN tr.from_account_id ELSE tr.to_account_id END
      WHERE (tr.from_account_id = ? OR tr.to_account_id = ?) AND tr.deleted_at IS NULL

      UNION ALL

      -- Buying spends TRY from the account, selling brings TRY in
      SELECT 'INVESTMENT' AS kind, it.id AS id, it.date AS date, it.created_at AS created_at,
             CASE WHEN it.side = 'SELL' THEN it.quantity * it.unit_price ELSE -it.quantity * it.unit_price END AS signed_amount,
             it.note, NULL, NULL, NULL, NULL, NULL, NULL, it.asset, it.side
      FROM investment_transactions it
      WHERE it.account_id = ? AND it.deleted_at IS NULL

      ORDER BY date DESC, created_at DESC
      `,
            [accountId, accountId, accountId, accountId, accountId, accountId, accountId]
        );
    },
};
