// Pure net worth math (no DB/native imports, so it can be tested with plain Node).
import { Account, CurrencyCode, DebtTotal, GoldType, Holding, InvestmentAsset, Rate } from '../transactions/types';
import { INVESTMENT_ASSETS } from './investmentAssets';
import { roundAmount } from '../../core/utils/format';

type Rates = Partial<Record<InvestmentAsset, Rate>>;

export interface NetWorth {
    /** All values in TRY. Liabilities are positive numbers. */
    total: number;
    accounts: number;
    investments: number;
    receivables: number;
    cardDebt: number;
    debts: number;
    /** Labels of currencies/assets without a rate; their amounts are left out. */
    missingRates: string[];
}

const GOLD_ASSETS: Record<GoldType, InvestmentAsset> = {
    gram: 'GOLD_GRAM',
    ceyrek: 'GOLD_CEYREK',
    yarim: 'GOLD_YARIM',
    tam: 'GOLD_TAM',
};

const rateAsset = (currency: CurrencyCode, goldType: GoldType | null): InvestmentAsset | null => {
    if (currency === 'TRY') return null;
    if (currency === 'GOLD') return GOLD_ASSETS[goldType ?? 'gram'];
    return currency;
};

/**
 * Sums accounts, investments and open debts in TRY at today's buying price
 * (K7). Positive account balances are assets, negative ones (credit cards)
 * liabilities.
 */
export const computeNetWorth = (
    accounts: Account[],
    holdings: Holding[],
    owe: DebtTotal[],
    receivable: DebtTotal[],
    rates: Rates
): NetWorth => {
    const missing = new Set<string>();
    const valueOf = (quantity: number, asset: InvestmentAsset): number => {
        const rate = rates[asset];
        if (!rate) {
            missing.add(INVESTMENT_ASSETS[asset].label);
            return 0;
        }
        return quantity * rate.buying;
    };
    const toTRY = (amount: number, currency: CurrencyCode, goldType: GoldType | null): number => {
        const asset = rateAsset(currency, goldType);
        return asset === null ? amount : valueOf(amount, asset);
    };

    let accountsTotal = 0;
    let cardDebt = 0;
    for (const a of accounts) {
        const value = toTRY(a.balance, a.currency_code, null);
        if (value >= 0) accountsTotal += value;
        else cardDebt -= value;
    }
    const investments = holdings.reduce((sum, h) => sum + (h.quantity > 0 ? valueOf(h.quantity, h.asset) : 0), 0);
    const receivables = receivable.reduce((sum, d) => sum + toTRY(d.total, d.currency_code, d.gold_type), 0);
    const debts = owe.reduce((sum, d) => sum + toTRY(d.total, d.currency_code, d.gold_type), 0);

    return {
        total: roundAmount(accountsTotal + investments + receivables - cardDebt - debts, 'TRY'),
        accounts: roundAmount(accountsTotal, 'TRY'),
        investments: roundAmount(investments, 'TRY'),
        receivables: roundAmount(receivables, 'TRY'),
        cardDebt: roundAmount(cardDebt, 'TRY'),
        debts: roundAmount(debts, 'TRY'),
        missingRates: Array.from(missing),
    };
};
