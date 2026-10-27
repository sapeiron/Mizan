// Pure investment math and rate parsing (no DB/native imports, so it can be
// unit-tested with plain Node).
import { Holding, InvestmentAsset, InvestmentTransaction, Rate } from '../transactions/types';
import { ASSET_ORDER, INVESTMENT_ASSETS, roundQuantity } from './investmentAssets';

/**
 * Positions by the average cost method. Transactions must be in
 * chronological order. A sale removes cost at the current average and
 * realizes (price − average) × quantity.
 */
export const computeHoldings = (transactions: InvestmentTransaction[]): Holding[] => {
    const byAsset = new Map<InvestmentAsset, Holding>();
    for (const t of transactions) {
        const h = byAsset.get(t.asset) ?? { asset: t.asset, quantity: 0, cost: 0, averageCost: 0, realized: 0 };
        if (t.side === 'BUY') {
            h.cost += t.quantity * t.unit_price;
            h.quantity = roundQuantity(h.quantity + t.quantity, t.asset);
        } else {
            const average = h.quantity > 0 ? h.cost / h.quantity : 0;
            h.realized += (t.unit_price - average) * t.quantity;
            h.cost -= average * t.quantity;
            h.quantity = roundQuantity(h.quantity - t.quantity, t.asset);
        }
        if (h.quantity <= 0) h.cost = 0; // fully sold: no residual cost from float noise
        h.averageCost = h.quantity > 0 ? h.cost / h.quantity : 0;
        byAsset.set(t.asset, h);
    }
    return Array.from(byAsset.values());
};

export type FetchedRate = Omit<Rate, 'fetched_at'>;

export const GRAMS_PER_TROY_OUNCE = 31.1034768;

const isPrice = (value: unknown): value is number =>
    typeof value === 'number' && Number.isFinite(value) && value > 0;

/** Truncgil v4 today.json -> rates for our assets (invalid/zero prices skipped). */
export const parseTruncgil = (json: any): FetchedRate[] => {
    const rates: FetchedRate[] = [];
    for (const asset of ASSET_ORDER) {
        const row = json?.[INVESTMENT_ASSETS[asset].truncgilKey];
        // Some entries come with 0 or missing prices; skip rather than store garbage
        if (!row || !isPrice(row.Buying) || !isPrice(row.Selling)) continue;
        rates.push({
            asset,
            buying: row.Buying,
            selling: row.Selling,
            change_pct: typeof row.Change === 'number' ? row.Change : null,
            source: 'truncgil',
            provider_time: typeof json.Update_Date === 'string' ? json.Update_Date : null,
        });
    }
    return rates;
};

/**
 * fawazahmed0 currency-api try.json ("units per 1 TRY") -> TRY prices for
 * USD, EUR and gram gold/silver from ounce prices. No çeyrek/yarım/tam and
 * no Turkish market premium; buying = selling.
 */
export const parseFallbackRates = (json: any): FetchedRate[] => {
    const perTry = json?.try;
    if (!perTry) return [];
    const prices: Partial<Record<InvestmentAsset, number>> = {
        USD: isPrice(perTry.usd) ? 1 / perTry.usd : undefined,
        EUR: isPrice(perTry.eur) ? 1 / perTry.eur : undefined,
        GOLD_GRAM: isPrice(perTry.xau) ? 1 / perTry.xau / GRAMS_PER_TROY_OUNCE : undefined,
        SILVER_GRAM: isPrice(perTry.xag) ? 1 / perTry.xag / GRAMS_PER_TROY_OUNCE : undefined,
    };
    return (Object.entries(prices) as [InvestmentAsset, number | undefined][])
        .filter((entry): entry is [InvestmentAsset, number] => isPrice(entry[1]))
        .map(([asset, price]) => ({
            asset,
            buying: price,
            selling: price,
            change_pct: null,
            source: 'currency-api',
            provider_time: typeof json.date === 'string' ? json.date : null,
        }));
};
