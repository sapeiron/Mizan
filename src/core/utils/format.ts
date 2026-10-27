/**
 * Returns the date as YYYY-MM-DD in the device's local timezone.
 * Do not use toISOString() for this: it converts to UTC, which shifts
 * entries made between 00:00 and 02:59 (UTC+3) to the previous day.
 */
export const toLocalDateString = (date: Date): string => {
    const y = date.getFullYear();
    const m = (date.getMonth() + 1).toString().padStart(2, '0');
    const d = date.getDate().toString().padStart(2, '0');
    return `${y}-${m}-${d}`;
};

const CURRENCY_SYMBOLS: Record<string, string> = { TRY: '₺', USD: '$', EUR: '€' };
const GOLD_UNIT_LABELS: Record<string, string> = { ceyrek: 'çeyrek', yarim: 'yarım', tam: 'tam' };

/**
 * Formats an amount with its unit: "1.250,50 ₺", "12,5 gr altın", "3 çeyrek".
 */
export const formatMoney = (value: number, currency: string, goldType?: string | null): string => {
    if (currency === 'GOLD') {
        if (!goldType || goldType === 'gram') {
            return `${value.toLocaleString('tr-TR', { maximumFractionDigits: 2 })} gr altın`;
        }
        return `${value.toLocaleString('tr-TR')} ${GOLD_UNIT_LABELS[goldType] ?? goldType}`;
    }
    const formatted = value.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    return `${formatted} ${CURRENCY_SYMBOLS[currency] ?? currency}`;
};

/**
 * Removes floating-point noise after arithmetic on stored amounts (they are
 * REAL, see TD-03): 2 decimals, 3 for gram gold.
 */
export const roundAmount = (value: number, currency: string, goldType?: string | null): number => {
    const factor = currency === 'GOLD' && (!goldType || goldType === 'gram') ? 1000 : 100;
    return Math.round(value * factor) / factor;
};

/**
 * Parses a stored YYYY-MM-DD as a local date.
 * new Date('YYYY-MM-DD') would be UTC midnight instead.
 */
export const parseLocalDate = (value: string): Date => {
    const [y, m, d] = value.split('-').map(Number);
    return new Date(y, m - 1, d);
};

/** Formats a stored amount for an input field, with a Turkish decimal comma. */
export const amountToInput = (value: number): string => String(value).replace('.', ',');

/**
 * Parses a user-typed amount, accepting both Turkish ("1.250,50", "12,5")
 * and dotted ("1250.50") input. A separator that appears more than once,
 * or before the other separator, is treated as a thousands separator.
 * Returns null if the input is not a positive number.
 */
export const parseAmount = (input: string): number | null => {
    let s = input.trim().replace(/\s/g, '');
    if (!s) return null;

    const lastComma = s.lastIndexOf(',');
    const lastDot = s.lastIndexOf('.');

    if (lastComma !== -1 && lastDot !== -1) {
        // Both present: the last one is the decimal separator
        const thousands = lastComma > lastDot ? '.' : ',';
        s = s.split(thousands).join('');
    } else {
        // Only one kind: repeated means thousands, single means decimal
        const sep = lastComma !== -1 ? ',' : lastDot !== -1 ? '.' : null;
        if (sep && s.split(sep).length > 2) {
            s = s.split(sep).join('');
        }
    }
    s = s.replace(',', '.');

    if (!/^\d+(\.\d+)?$/.test(s)) return null;
    const value = Number(s);
    return value > 0 ? value : null;
};
