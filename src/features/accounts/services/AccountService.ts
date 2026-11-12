import * as Crypto from 'expo-crypto';
import { getDB } from '../../../core/database/db';
import { roundAmount } from '../../../core/utils/format';
import { NotificationService } from '../../../core/services/NotificationService';
import { Account, CreateAccountDTO } from '../../transactions/types';

const TABLE_NAME = 'accounts';

// Balance is derived from the opening balance and every movement on the account;
// a card also owes its unpaid installments (paying one moves it to an expense)
const BALANCE_SQL = `
    a.opening_balance
    + COALESCE((SELECT SUM(CASE WHEN t.type = 'INCOME' THEN t.amount ELSE -t.amount END)
                FROM transactions t WHERE t.account_id = a.id AND t.deleted_at IS NULL), 0)
    + COALESCE((SELECT SUM(tr.to_amount)
                FROM transfers tr WHERE tr.to_account_id = a.id AND tr.deleted_at IS NULL), 0)
    - COALESCE((SELECT SUM(tr.amount)
                FROM transfers tr WHERE tr.from_account_id = a.id AND tr.deleted_at IS NULL), 0)
    - COALESCE((SELECT SUM(CASE WHEN it.side = 'BUY' THEN it.quantity * it.unit_price ELSE -it.quantity * it.unit_price END)
                FROM investment_transactions it WHERE it.account_id = a.id AND it.deleted_at IS NULL), 0)
    - COALESCE((SELECT SUM(i.amount)
                FROM installments i JOIN installment_plans p ON p.id = i.plan_id
                WHERE p.account_id = a.id AND p.deleted_at IS NULL AND i.paid_at IS NULL), 0)
`;

const withRoundedBalance = (account: Account): Account => ({
    ...account,
    balance: roundAmount(account.balance, account.currency_code),
});

// Last day every month has
const MAX_MONTHLY_DAY = 28;

/**
 * Keeps a credit card's monthly "payment due" reminder in line with the
 * account: cancels the old one, schedules a new one the day before due_day
 * (on the day itself when due_day is 1, on the 28th for due days 30-31) at 10:00, or none for other
 * account types, cards without a due day and archived accounts.
 */
const syncDueReminder = async (id: string): Promise<void> => {
    const db = getDB();
    const acc = await db.getFirstAsync<{
        name: string; type: string; due_day: number | null; is_archived: number; due_notification_id: string | null;
    }>(`SELECT name, type, due_day, is_archived, due_notification_id FROM ${TABLE_NAME} WHERE id = ?`, [id]);
    if (!acc) return;

    if (acc.due_notification_id) {
        await NotificationService.cancelNotification(acc.due_notification_id);
    }

    let notificationId: string | null = null;
    if (acc.type === 'CREDIT_CARD' && acc.due_day && !acc.is_archived) {
        // Monthly triggers on day 29-31 are skipped in shorter months (BUG-22),
        // so later due days are reminded on the 28th instead
        const reminderDay = acc.due_day > 1 ? Math.min(acc.due_day - 1, MAX_MONTHLY_DAY) : 1;
        const body =
            acc.due_day === 1
                ? `${acc.name} kartının son ödeme günü bugün.`
                : reminderDay === acc.due_day - 1
                    ? `${acc.name} kartının son ödeme günü yarın (ayın ${acc.due_day}'i).`
                    : `${acc.name} kartının son ödeme günü yaklaşıyor (her ayın ${acc.due_day}. günü).`;
        try {
            notificationId = await NotificationService.scheduleMonthly(
                'Kart ödemesi yaklaşıyor',
                body,
                reminderDay,
                10,
                0,
                { screen: 'Assets' }
            );
        } catch (error) {
            console.warn('Failed to schedule card due reminder', error);
        }
    }
    await db.runAsync(`UPDATE ${TABLE_NAME} SET due_notification_id = ? WHERE id = ?`, [notificationId, id]);
};

export const AccountService = {
    /**
     * Active (non-archived) accounts with their current balance, in creation order.
     */
    getAccounts: async (): Promise<Account[]> => {
        const db = getDB();
        const rows = await db.getAllAsync<Account>(
            `SELECT a.*, ${BALANCE_SQL} AS balance FROM ${TABLE_NAME} a WHERE a.is_archived = 0 ORDER BY a.rowid`
        );
        return rows.map(withRoundedBalance);
    },

    getAccount: async (id: string): Promise<Account | null> => {
        const db = getDB();
        const row = await db.getFirstAsync<Account>(
            `SELECT a.*, ${BALANCE_SQL} AS balance FROM ${TABLE_NAME} a WHERE a.id = ?`,
            [id]
        );
        return row ? withRoundedBalance(row) : null;
    },

    addAccount: async (data: CreateAccountDTO): Promise<string> => {
        const db = getDB();
        const id = Crypto.randomUUID();
        const isCard = data.type === 'CREDIT_CARD';

        await db.runAsync(
            `
      INSERT INTO ${TABLE_NAME}
        (id, name, type, currency_code, opening_balance, credit_limit, statement_day, due_day)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `,
            [
                id,
                data.name,
                data.type,
                data.currency_code,
                data.opening_balance,
                isCard ? data.credit_limit ?? null : null,
                isCard ? data.statement_day ?? null : null,
                isCard ? data.due_day ?? null : null,
            ]
        );
        await syncDueReminder(id);
        return id;
    },

    /**
     * Updates an account. The currency cannot change (existing movements are
     * in that currency). To correct the balance, pass the balance the user
     * expects now: opening_balance is shifted by the difference, so past
     * movements stay untouched.
     */
    updateAccount: async (
        id: string,
        data: Omit<CreateAccountDTO, 'currency_code' | 'opening_balance'> & { current_balance: number }
    ): Promise<void> => {
        const db = getDB();
        const existing = await AccountService.getAccount(id);
        if (!existing) {
            throw new Error('Hesap bulunamadı.');
        }

        const isCard = data.type === 'CREDIT_CARD';
        const openingBalance = roundAmount(
            existing.opening_balance + (data.current_balance - existing.balance),
            existing.currency_code
        );

        await db.runAsync(
            `
      UPDATE ${TABLE_NAME}
      SET name = ?, type = ?, opening_balance = ?, credit_limit = ?, statement_day = ?, due_day = ?,
          updated_at = datetime('now')
      WHERE id = ?
      `,
            [
                data.name,
                data.type,
                openingBalance,
                isCard ? data.credit_limit ?? null : null,
                isCard ? data.statement_day ?? null : null,
                isCard ? data.due_day ?? null : null,
                id,
            ]
        );
        await syncDueReminder(id);
    },

    /**
     * Hides an account. Its transactions keep their account_id and still
     * count in income/expense reports.
     */
    archiveAccount: async (id: string): Promise<void> => {
        const db = getDB();
        await db.runAsync(
            `UPDATE ${TABLE_NAME} SET is_archived = 1, updated_at = datetime('now') WHERE id = ?`,
            [id]
        );
        await syncDueReminder(id);
    },

    /** Re-creates every card's due reminder (after a backup import). */
    rescheduleDueReminders: async (): Promise<void> => {
        const db = getDB();
        await db.runAsync(`UPDATE ${TABLE_NAME} SET due_notification_id = NULL`);
        const cards = await db.getAllAsync<{ id: string }>(
            `SELECT id FROM ${TABLE_NAME} WHERE type = 'CREDIT_CARD' AND due_day IS NOT NULL AND is_archived = 0`
        );
        for (const card of cards) {
            await syncDueReminder(card.id);
        }
    },
};
