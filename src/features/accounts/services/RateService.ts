import { getDB } from '../../../core/database/db';
import { InvestmentAsset, Rate } from '../../transactions/types';
import { FetchedRate, parseFallbackRates, parseTruncgil } from '../investmentCalc';

// Primary: Turkish market prices incl. çeyrek/yarım/tam (free, no key).
// Observed 2026-10: requests intermittently fail or return an empty body,
// and responses carry a 10-year Cache-Control; hence retries + cache busting.
const TRUNCGIL_URL = 'https://finans.truncgil.com/v4/today.json';
const TRUNCGIL_ATTEMPTS = 3;
// Fallback: only USD, EUR and gram gold/silver, without the Turkish market
// premium (see parseFallbackRates).
const FALLBACK_URL = 'https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/try.json';
const TIMEOUT_MS = 10000;
/** Cached rates younger than this are not refetched automatically. */
const MAX_AGE_MS = 30 * 60 * 1000;
/** A Truncgil price this recent is kept rather than replaced by the fallback. */
const KEEP_MARKET_PRICE_MS = 24 * 60 * 60 * 1000;

const fetchJson = async (url: string): Promise<any> => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    try {
        const response = await fetch(url, { signal: controller.signal, headers: { 'Cache-Control': 'no-cache' } });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        return await response.json();
    } finally {
        clearTimeout(timer);
    }
};

const wait = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

const fetchTruncgil = async (): Promise<FetchedRate[]> => {
    let lastError: unknown = null;
    for (let attempt = 0; attempt < TRUNCGIL_ATTEMPTS; attempt++) {
        try {
            // Query string defeats any HTTP cache honoring the long max-age
            const rates = parseTruncgil(await fetchJson(`${TRUNCGIL_URL}?_=${Date.now()}`));
            if (rates.length > 0) return rates;
            lastError = new Error('No usable prices');
        } catch (error) {
            lastError = error;
        }
        if (attempt < TRUNCGIL_ATTEMPTS - 1) await wait(800 * (attempt + 1));
    }
    throw lastError;
};

export const RateService = {
    /** Last stored rate per asset (may be missing for never-fetched assets). */
    getCachedRates: async (): Promise<Partial<Record<InvestmentAsset, Rate>>> => {
        const db = getDB();
        const rows = await db.getAllAsync<Rate>('SELECT * FROM rates');
        return Object.fromEntries(rows.map(r => [r.asset, r]));
    },

    /**
     * Downloads fresh rates and stores them. Truncgil first (with retries);
     * if it fails, the fallback fills only assets without a recent Truncgil
     * price. Throws only if both sources fail.
     */
    refreshRates: async (): Promise<Partial<Record<InvestmentAsset, Rate>>> => {
        let fetched: FetchedRate[] = [];
        try {
            fetched = await fetchTruncgil();
        } catch (error) {
            console.warn('Truncgil rates failed, trying fallback', error);
            const fallback = parseFallbackRates(await fetchJson(FALLBACK_URL));
            if (fallback.length === 0) {
                throw new Error('Kurlar alınamadı.');
            }
            const cached = await RateService.getCachedRates();
            const marketCutoff = Date.now() - KEEP_MARKET_PRICE_MS;
            fetched = fallback.filter(r => {
                const c = cached[r.asset];
                return !(c && c.source === 'truncgil' && Date.parse(c.fetched_at) > marketCutoff);
            });
        }

        const db = getDB();
        const now = new Date().toISOString();
        await db.withTransactionAsync(async () => {
            for (const r of fetched) {
                await db.runAsync(
                    `INSERT OR REPLACE INTO rates (asset, buying, selling, change_pct, source, provider_time, fetched_at)
                     VALUES (?, ?, ?, ?, ?, ?, ?)`,
                    [r.asset, r.buying, r.selling, r.change_pct, r.source, r.provider_time, now]
                );
            }
        });
        return RateService.getCachedRates();
    },

    /**
     * Cached rates, refreshed first when older than 30 minutes. Offline the
     * cached values are returned unchanged.
     */
    getRates: async (): Promise<Partial<Record<InvestmentAsset, Rate>>> => {
        const cached = await RateService.getCachedRates();
        const newest = Math.max(0, ...Object.values(cached).map(r => Date.parse(r!.fetched_at)));
        if (Date.now() - newest < MAX_AGE_MS) return cached;
        try {
            return await RateService.refreshRates();
        } catch (error) {
            console.warn('Rate refresh failed, using cache', error);
            return cached;
        }
    },
};
