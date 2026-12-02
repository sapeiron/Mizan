// Pure monthly report content (no RN/DB imports, so it can be tested with
// plain Node). The export service turns these sheets into an .xlsx file.
import type { Transaction } from '../../features/transactions/types';

/** Cell: text, number, empty, or a number with an Excel format. */
export type Cell = string | number | null | { v: number; z: string };

export interface Sheet {
    name: string;
    rows: Cell[][];
    /** Column widths in characters. */
    widths: number[];
}

/** An open item carried into next month (account balance, card debt, open debt). */
export interface CarryItem {
    label: string;
    unit: string;
    amount: number;
}

const MONEY = '#,##0.00;[Red]-#,##0.00';
const money = (v: number): Cell => ({ v: Math.round(v * 100) / 100, z: MONEY });
const percent = (v: number): Cell => ({ v, z: '0.0%' });

const GOLD_UNITS: Record<string, string> = {
    gram: 'gr altın',
    ceyrek: 'çeyrek altın',
    yarim: 'yarım altın',
    tam: 'tam altın',
};

/** Unit shown next to an amount: "TL", "USD", "gr altın"... */
export const unitLabel = (currency: string, goldType?: string | null): string => {
    if (currency === 'TRY') return 'TL';
    if (currency === 'GOLD') return GOLD_UNITS[goldType ?? 'gram'] ?? 'altın';
    return currency;
};

const MONTHS = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
export const monthTitle = (year: number, month: number) => `${MONTHS[month - 1]} ${year}`;

const formatDay = (date: string) => {
    const [y, m, d] = date.slice(0, 10).split('-');
    return `${d}.${m}.${y}`;
};

const unitOf = (t: Transaction) => unitLabel(t.currency_code, t.gold_type);

/** Sum per unit, kept in first-seen order with TL first. */
const sumByUnit = (rows: Transaction[]): Map<string, number> => {
    const totals = new Map<string, number>();
    for (const t of rows) totals.set(unitOf(t), (totals.get(unitOf(t)) ?? 0) + t.amount);
    return new Map([...totals.entries()].sort(([a], [b]) => (a === 'TL' ? -1 : b === 'TL' ? 1 : a.localeCompare(b, 'tr'))));
};

/** Category breakdown rows: [category, unit, amount, share of that unit's total], biggest first. */
const breakdown = (rows: Transaction[]): Cell[][] => {
    const totals = sumByUnit(rows);
    const byKey = new Map<string, { name: string; unit: string; amount: number }>();
    for (const t of rows) {
        const name = t.category_name ?? 'Kategorisiz';
        const key = `${unitOf(t)}|${name}`;
        const entry = byKey.get(key) ?? { name, unit: unitOf(t), amount: 0 };
        entry.amount += t.amount;
        byKey.set(key, entry);
    }
    const unitOrder = [...totals.keys()];
    return [...byKey.values()]
        .sort((a, b) => unitOrder.indexOf(a.unit) - unitOrder.indexOf(b.unit) || b.amount - a.amount)
        .map(e => [e.name, e.unit, money(e.amount), percent(totals.get(e.unit)! > 0 ? e.amount / totals.get(e.unit)! : 0)]);
};

const typeLabel = (t: Transaction) => (t.type === 'INCOME' ? 'Gelir' : 'Gider');

const statusLabel = (t: Transaction): string => {
    if (t.installment_plan_id) {
        return t.installment_count === 1 ? 'Kart ödemesi' : `Taksit ${t.installment_no}/${t.installment_count ?? '?'}`;
    }
    if (t.debt_id) return t.type === 'EXPENSE' ? 'Borç ödemesi' : 'Alacak tahsilatı';
    return '';
};

/** Sheets of the monthly report: summary (with carry-over) and every record. */
export const buildMonthlyReport = (
    year: number,
    month: number,
    transactions: Transaction[],
    carry: CarryItem[],
    createdAt: Date
): Sheet[] => {
    const incomes = transactions.filter(t => t.type === 'INCOME');
    const expenses = transactions.filter(t => t.type === 'EXPENSE');
    const incomeTotals = sumByUnit(incomes);
    const expenseTotals = sumByUnit(expenses);
    const units = [...new Set([...incomeTotals.keys(), ...expenseTotals.keys()])];

    const summary: Cell[][] = [
        ['Mizan — Aylık Rapor'],
        ['Dönem', monthTitle(year, month)],
        ['Oluşturulma', `${formatDay(createdAt.toISOString())} ${createdAt.toTimeString().slice(0, 5)}`],
        [],
        ['GENEL ÖZET'],
        ['Birim', 'Gelir', 'Gider', 'Net'],
        ...(units.length === 0
            ? [['Bu ay kayıt yok']]
            : units.map(u => [u, money(incomeTotals.get(u) ?? 0), money(expenseTotals.get(u) ?? 0), money((incomeTotals.get(u) ?? 0) - (expenseTotals.get(u) ?? 0))])),
        ['Not: hesaplar arası transferler gelir/gider sayılmaz; kart harcaması ödendiği ayda gider görünür.'],
        [],
        ['GİDERLER — KATEGORİYE GÖRE'],
        ['Kategori', 'Birim', 'Tutar', 'Pay'],
        ...(expenses.length === 0 ? [['Gider yok']] : breakdown(expenses)),
        [],
        ['GELİRLER — KATEGORİYE GÖRE'],
        ['Kategori', 'Birim', 'Tutar', 'Pay'],
        ...(incomes.length === 0 ? [['Gelir yok']] : breakdown(incomes)),
        [],
        ['SONRAKİ AYA DEVREDEN / AÇIK DURUM (rapor alındığı an)'],
        ['Kalem', 'Birim', 'Tutar'],
        ...(carry.length === 0 ? [['Kayıt yok']] : carry.map(c => [c.label, c.unit, money(c.amount)])),
    ];

    const records: Cell[][] = [
        ['Tarih', 'Tür', 'Kategori', 'Açıklama', 'Hesap', 'Birim', 'Tutar', 'Durum'],
        ...transactions
            .slice()
            .sort((a, b) => a.date.localeCompare(b.date) || a.created_at.localeCompare(b.created_at))
            .map(t => [
                formatDay(t.date),
                typeLabel(t),
                t.category_name ?? 'Kategorisiz',
                t.note ?? '',
                t.account_name ?? '',
                unitOf(t),
                // Expenses negative so the column sums to the net
                money(t.type === 'EXPENSE' ? -t.amount : t.amount),
                statusLabel(t),
            ]),
    ];

    return [
        { name: 'Özet', rows: summary, widths: [34, 14, 16, 16] },
        { name: 'İşlemler', rows: records, widths: [12, 8, 22, 32, 20, 12, 16, 18] },
    ];
};
