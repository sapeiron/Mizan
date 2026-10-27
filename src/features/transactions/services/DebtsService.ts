import * as Crypto from 'expo-crypto';
import { getDB } from '../../../core/database/db';
import { CreateDebtDTO, Debt } from '../types';

import { NotificationService } from '../../../core/services/NotificationService';

const TABLE_NAME = 'debts';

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

        const paid = existing.amount - existing.remaining_amount;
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
                data.amount - paid,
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

    /**
     * Marks a debt as fully settled.
     */
    settleDebt: async (id: string): Promise<void> => {
        const db = getDB();
        const now = new Date().toISOString();

        // 1. Get the debt to see if there is a notification to cancel
        const debt = await db.getFirstAsync<{ notification_id: string | null }>(
            `SELECT notification_id FROM ${TABLE_NAME} WHERE id = ?`,
            [id]
        );

        if (debt?.notification_id) {
            await NotificationService.cancelNotification(debt.notification_id);
        }

        // 2. Update as settled
        await db.runAsync(
            `
      UPDATE ${TABLE_NAME}
      SET is_settled = 1,
          remaining_amount = 0,
          settled_at = ?
      WHERE id = ?
      `,
            [now, id]
        );
    },

    /**
     * Records a (partial) payment against a debt, reducing remaining_amount.
     * If the remaining amount reaches zero, the debt is fully settled and any
     * pending reminder notification is cancelled.
     */
    addPayment: async (id: string, amount: number): Promise<void> => {
        const db = getDB();

        if (amount <= 0) {
            throw new Error('Ödeme tutarı sıfırdan büyük olmalıdır.');
        }

        const debt = await db.getFirstAsync<{ remaining_amount: number; notification_id: string | null }>(
            `SELECT remaining_amount, notification_id FROM ${TABLE_NAME} WHERE id = ?`,
            [id]
        );

        if (!debt) {
            throw new Error('Kayıt bulunamadı.');
        }

        if (amount > debt.remaining_amount) {
            throw new Error('Ödeme tutarı kalan borçtan büyük olamaz.');
        }

        const newRemaining = Math.max(0, debt.remaining_amount - amount);
        const now = new Date().toISOString();

        if (newRemaining <= 0) {
            // Fully paid: cancel reminder and mark settled
            if (debt.notification_id) {
                await NotificationService.cancelNotification(debt.notification_id);
            }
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
    },

    /**
     * Fetches the total amount for a specific debt type (e.g. Total I Owe).
     * Could be used for dashboard summaries later.
     */
    getDebtSummary: async (type: 'OWE' | 'RECEIVABLE'): Promise<{ currency_code: string, total: number }[]> => {
        const db = getDB();
        return db.getAllAsync<{ currency_code: string, total: number }>(
            `
          SELECT currency_code, SUM(remaining_amount) as total
          FROM ${TABLE_NAME}
          WHERE type = ? AND is_settled = 0
          GROUP BY currency_code
          `,
            [type]
        );
    }
};
