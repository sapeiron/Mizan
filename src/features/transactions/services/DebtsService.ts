import * as Crypto from 'expo-crypto';
import { getDB } from '../../../core/database/db';
import { CreateDebtDTO, Debt, DebtPayment, DebtTotal, DebtType } from '../types';

import { NotificationService } from '../../../core/services/NotificationService';
import { roundAmount, toLocalDateString } from '../../../core/utils/format';

const TABLE_NAME = 'debts';

/**
 * Inserts the cash flow of a debt payment: paying what I owe is an expense,
 * collecting what I'm owed is income. Linked back via debt_id.
 * Must run inside the caller's transaction.
 */
const insertPaymentTransaction = async (debt: Debt, amount: number, accountId: string | null = null) => {
    const db = getDB();
    const isOwe = debt.type === 'OWE';
    await db.runAsync(
        `
    INSERT INTO transactions
      (id, amount, currency_code, gold_type, category_id, note, date, type, debt_id, account_id)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `,
        [
            Crypto.randomUUID(),
            amount,
            debt.currency_code,
            debt.gold_type,
            isOwe ? 'cat_debt' : 'cat_debt_collection',
            `${debt.contact_name} · ${isOwe ? 'borç ödemesi' : 'alacak tahsilatı'}`,
            toLocalDateString(new Date()),
            isOwe ? 'EXPENSE' : 'INCOME',
            debt.id,
            accountId,
        ]
    );
};

export const DebtsService = {
    /**
     * Adds a new debt record.
     */
    addDebt: async (data: CreateDebtDTO): Promise<string> => {
        const db = getDB();
        const id = Crypto.randomUUID();

        // specific validation for debts if needed
        if (data.currency_code === 'GOLD' && !data.gold_type) {
            throw new Error('Gold debts must have a gold_type specified.');
        }

        await db.runAsync(
            `
      INSERT INTO ${TABLE_NAME}
        (id, contact_name, amount, remaining_amount, currency_code, gold_type, type, due_date, reminder_date, notification_id, note)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `,
            [
                id,
                data.contact_name,
                data.amount,
                data.amount, // remaining_amount starts equal to total amount
                data.currency_code,
                data.currency_code === 'GOLD' ? data.gold_type : null,
                data.type,
                data.due_date ?? null,
                data.reminder_date ?? null,
                data.notification_id ?? null,
                data.note ?? null,
            ]
        );

        return id;
    },

    /**
     * Overwrites the editable fields of a debt. The amount already paid is
     * preserved: remaining = new total - paid. The previous reminder is
     * cancelled; the caller schedules the new one and passes its id.
     */
    updateDebt: async (id: string, data: CreateDebtDTO): Promise<void> => {
        const db = getDB();

        if (data.currency_code === 'GOLD' && !data.gold_type) {
            throw new Error('Gold debts must have a gold_type specified.');
        }

        const existing = await db.getFirstAsync<{ amount: number; remaining_amount: number; notification_id: string | null }>(
            `SELECT amount, remaining_amount, notification_id FROM ${TABLE_NAME} WHERE id = ?`,
            [id]
        );
        if (!existing) {
            throw new Error('Kayıt bulunamadı.');
        }

        const paid = roundAmount(existing.amount - existing.remaining_amount, data.currency_code, data.gold_type);
        if (data.amount <= paid) {
            throw new Error(
                `Toplam tutar, şimdiye kadar ödenen tutardan (${paid.toLocaleString('tr-TR')}) büyük olmalı.`
            );
        }

        if (existing.notification_id) {
            await NotificationService.cancelNotification(existing.notification_id);
        }

        await db.runAsync(
            `
      UPDATE ${TABLE_NAME}
      SET contact_name = ?, amount = ?, remaining_amount = ?, currency_code = ?, gold_type = ?,
          due_date = ?, reminder_date = ?, notification_id = ?, note = ?, updated_at = datetime('now')
      WHERE id = ?
      `,
            [
                data.contact_name,
                data.amount,
                roundAmount(data.amount - paid, data.currency_code, data.gold_type),
                data.currency_code,
                data.currency_code === 'GOLD' ? data.gold_type : null,
                data.due_date ?? null,
                data.reminder_date ?? null,
                data.notification_id ?? null,
                data.note ?? null,
                id,
            ]
        );
    },

    /**
     * Permanently deletes a debt and cancels its reminder.
     */
    deleteDebt: async (id: string): Promise<void> => {
        const db = getDB();

        const debt = await db.getFirstAsync<{ notification_id: string | null }>(
            `SELECT notification_id FROM ${TABLE_NAME} WHERE id = ?`,
            [id]
        );
        if (debt?.notification_id) {
            await NotificationService.cancelNotification(debt.notification_id);
        }

        await db.runAsync(`DELETE FROM ${TABLE_NAME} WHERE id = ?`, [id]);
    },

    /**
     * Fetches all unresolved debts (active).
     */
    getActiveDebts: async (): Promise<Debt[]> => {
        const db = getDB();
        return db.getAllAsync<Debt>(
            `
      SELECT * FROM ${TABLE_NAME}
      WHERE is_settled = 0
      ORDER BY created_at DESC
      `
        );
    },

    getDebt: async (id: string): Promise<Debt | null> => {
        const db = getDB();
        return db.getFirstAsync<Debt>(`SELECT * FROM ${TABLE_NAME} WHERE id = ?`, [id]);
    },

    /** Settled debts, most recently closed first (history list). */
    getSettledDebts: async (): Promise<Debt[]> => {
        const db = getDB();
        return db.getAllAsync<Debt>(
            `SELECT * FROM ${TABLE_NAME} WHERE is_settled = 1 ORDER BY settled_at DESC`
        );
    },

    /** Payments/collections recorded against a debt (via addPayment), newest first. */
    getPayments: async (debtId: string): Promise<DebtPayment[]> => {
        const db = getDB();
        return db.getAllAsync<DebtPayment>(
            `
      SELECT t.id, t.amount, t.date, a.name AS account_name
      FROM transactions t
      LEFT JOIN accounts a ON a.id = t.account_id
      WHERE t.debt_id = ? AND t.deleted_at IS NULL
      ORDER BY t.date DESC, t.created_at DESC
      `,
            [debtId]
        );
    },

    /**
     * Records a (partial or full) payment against a debt, reducing remaining_amount,
     * and records it as an expense (OWE) or income (RECEIVABLE).
     * If the remaining amount reaches zero, the debt is fully settled and any
     * pending reminder notification is cancelled.
     * accountId: account the money left / arrived in (same currency as the debt).
     */
    addPayment: async (id: string, amount: number, accountId: string | null = null): Promise<void> => {
        const db = getDB();

        if (amount <= 0) {
            throw new Error('Ödeme tutarı sıfırdan büyük olmalıdır.');
        }

        const debt = await db.getFirstAsync<Debt>(`SELECT * FROM ${TABLE_NAME} WHERE id = ?`, [id]);

        if (!debt) {
            throw new Error('Kayıt bulunamadı.');
        }

        if (amount > debt.remaining_amount) {
            throw new Error('Ödeme tutarı kalan borçtan büyük olamaz.');
        }

        const newRemaining = Math.max(0, roundAmount(debt.remaining_amount - amount, debt.currency_code, debt.gold_type));
        const now = new Date().toISOString();

        if (newRemaining <= 0 && debt.notification_id) {
            // Fully paid: cancel reminder
            await NotificationService.cancelNotification(debt.notification_id);
        }

        await db.withTransactionAsync(async () => {
            await insertPaymentTransaction(debt, amount, accountId);

            if (newRemaining <= 0) {
                await db.runAsync(
                    `
                    UPDATE ${TABLE_NAME}
                    SET remaining_amount = 0,
                        is_settled = 1,
                        settled_at = ?,
                        updated_at = ?
                    WHERE id = ?
                    `,
                    [now, now, id]
                );
            } else {
                await db.runAsync(
                    `
                    UPDATE ${TABLE_NAME}
                    SET remaining_amount = ?,
                        updated_at = ?
                    WHERE id = ?
                    `,
                    [newRemaining, now, id]
                );
            }
        });
    },

    /**
     * Undoes a payment created by addPayment: soft-deletes the
     * income/expense record and adds its amount back to the debt (reopening
     * it if it was settled). If the debt was deleted, only the record is removed.
     */
    revertPayment: async (transactionId: string): Promise<void> => {
        const db = getDB();

        const tx = await db.getFirstAsync<{ amount: number; debt_id: string | null }>(
            `SELECT amount, debt_id FROM transactions WHERE id = ? AND deleted_at IS NULL`,
            [transactionId]
        );
        if (!tx) {
            throw new Error('Kayıt bulunamadı.');
        }

        await db.withTransactionAsync(async () => {
            await db.runAsync(
                `UPDATE transactions SET deleted_at = datetime('now') WHERE id = ?`,
                [transactionId]
            );
            if (tx.debt_id) {
                await db.runAsync(
                    `
            UPDATE ${TABLE_NAME}
            SET remaining_amount = ROUND(
                    MIN(amount, remaining_amount + ?),
                    CASE WHEN currency_code = 'GOLD' AND IFNULL(gold_type, 'gram') = 'gram' THEN 3 ELSE 2 END
                ),
                is_settled = 0,
                settled_at = NULL,
                updated_at = datetime('now')
            WHERE id = ?
            `,
                    [tx.amount, tx.debt_id]
                );
            }
        });
    },

    /**
     * Open (unsettled) remaining totals for a debt type, per currency and
     * gold type (gram and çeyrek must not be summed together).
     */
    getDebtSummary: async (type: DebtType): Promise<DebtTotal[]> => {
        const db = getDB();
        return db.getAllAsync<DebtTotal>(
            `
          SELECT currency_code, gold_type, SUM(remaining_amount) as total
          FROM ${TABLE_NAME}
          WHERE type = ? AND is_settled = 0
          GROUP BY currency_code, gold_type
          ORDER BY currency_code = 'TRY' DESC, currency_code
          `,
            [type]
        );
    }
};
