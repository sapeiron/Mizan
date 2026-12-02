import * as Crypto from 'expo-crypto';
import { getDB } from '../../../core/database/db';
import { CreateInvestmentDTO, Holding, InvestmentAsset, InvestmentRecord, InvestmentTransaction } from '../../transactions/types';
import { roundQuantity } from '../investmentAssets';
import { computeHoldings } from '../investmentCalc';

const TABLE_NAME = 'investment_transactions';

const getAllChronological = async (): Promise<InvestmentTransaction[]> => {
    const db = getDB();
    return db.getAllAsync<InvestmentTransaction>(
        `SELECT * FROM ${TABLE_NAME} WHERE deleted_at IS NULL ORDER BY date ASC, created_at ASC`
    );
};

export const InvestmentService = {
    /** Every asset ever traded, with current quantity (0 if all sold). */
    getHoldings: async (): Promise<Holding[]> => computeHoldings(await getAllChronological()),

    /**
     * Buys and sells of a month (YYYY-MM), newest first, with the TRY
     * account they moved money through. Shown next to income/expense, but
     * they are not income/expense: money becomes gold/currency and back.
     */
    getMonthly: async (year: number, month: number): Promise<InvestmentRecord[]> => {
        const db = getDB();
        return db.getAllAsync<InvestmentRecord>(
            `SELECT it.*, a.name AS account_name
             FROM ${TABLE_NAME} it
             LEFT JOIN accounts a ON a.id = it.account_id
             WHERE it.date LIKE ? AND it.deleted_at IS NULL
             ORDER BY it.date DESC, it.created_at DESC`,
            [`${year}-${month.toString().padStart(2, '0')}%`]
        );
    },

    /** Transactions of one asset, newest first. */
    getTransactions: async (asset: InvestmentAsset): Promise<InvestmentTransaction[]> => {
        const db = getDB();
        return db.getAllAsync<InvestmentTransaction>(
            `SELECT * FROM ${TABLE_NAME} WHERE asset = ? AND deleted_at IS NULL ORDER BY date DESC, created_at DESC`,
            [asset]
        );
    },

    /**
     * Records a buy or sell. A sale cannot exceed the quantity held. If an
     * account is given it must be a TRY account; its balance moves by
     * quantity × unit_price (see AccountService balance).
     */
    addTransaction: async (data: CreateInvestmentDTO): Promise<string> => {
        if (data.quantity <= 0) throw new Error('Miktar sıfırdan büyük olmalıdır.');
        if (data.unit_price < 0) throw new Error('Birim fiyat negatif olamaz.');

        const db = getDB();

        if (data.side === 'SELL') {
            const held = computeHoldings(await getAllChronological()).find(h => h.asset === data.asset)?.quantity ?? 0;
            if (data.quantity > held) {
                throw new Error(`Elinizde bundan fazlası yok (mevcut: ${held.toLocaleString('tr-TR')}).`);
            }
        }

        if (data.account_id) {
            const account = await db.getFirstAsync<{ currency_code: string }>(
                'SELECT currency_code FROM accounts WHERE id = ?',
                [data.account_id]
            );
            if (account?.currency_code !== 'TRY') {
                throw new Error('Yatırım işlemleri yalnızca TL hesaplarına bağlanabilir.');
            }
        }

        const id = Crypto.randomUUID();
        await db.runAsync(
            `
      INSERT INTO ${TABLE_NAME} (id, asset, side, quantity, unit_price, date, account_id, note)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `,
            [id, data.asset, data.side, data.quantity, data.unit_price, data.date, data.account_id ?? null, data.note ?? null]
        );
        return id;
    },

    /**
     * Soft-deletes a transaction, unless that would leave a later sale
     * selling more than was held.
     */
    deleteTransaction: async (id: string): Promise<void> => {
        const remaining = (await getAllChronological()).filter(t => t.id !== id);
        // Replay without it: quantity must never go negative along the way
        const running = new Map<InvestmentAsset, number>();
        for (const t of remaining) {
            const next = roundQuantity((running.get(t.asset) ?? 0) + (t.side === 'BUY' ? t.quantity : -t.quantity), t.asset);
            if (next < 0) {
                throw new Error('Bu alım silinirse sonraki bir satış elinizdekinden fazla olur. Önce o satışı silin.');
            }
            running.set(t.asset, next);
        }

        const db = getDB();
        await db.runAsync(`UPDATE ${TABLE_NAME} SET deleted_at = datetime('now') WHERE id = ?`, [id]);
    },
};
