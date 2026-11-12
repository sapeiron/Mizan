// Pure installment math (no DB/native imports, so it can be unit-tested).

const pad = (n: number) => n.toString().padStart(2, '0');

/**
 * YYYY-MM-DD shifted by whole months, keeping the day but clamping it to
 * the target month's length (Jan 31 + 1 month = Feb 28/29, not Mar 3).
 */
export const addMonthsClamped = (date: string, months: number): string => {
    const [y, m, d] = date.split('-').map(Number);
    const target = new Date(y, m - 1 + months, 1);
    const daysInMonth = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
    return `${target.getFullYear()}-${pad(target.getMonth() + 1)}-${pad(Math.min(d, daysInMonth))}`;
};

/**
 * Splits a total into `count` installments rounded to kuruş; the last one
 * absorbs the rounding difference so the parts always add up to the total.
 */
export const splitInstallments = (total: number, count: number): number[] => {
    const base = Math.floor((total / count) * 100) / 100;
    const parts = Array.from({ length: count }, () => base);
    parts[count - 1] = Math.round((total - base * (count - 1)) * 100) / 100;
    return parts;
};

/**
 * First date on or after `today` (YYYY-MM-DD) whose day is `dueDay`,
 * clamped to the month's length (due day 31 -> Nov 30).
 */
export const nextDueDate = (today: string, dueDay: number): string => {
    const [y, m] = today.split('-').map(Number);
    const base = `${y}-${pad(m)}-${pad(dueDay)}`;
    const thisMonth = addMonthsClamped(base, 0);
    return thisMonth >= today ? thisMonth : addMonthsClamped(base, 1);
};
