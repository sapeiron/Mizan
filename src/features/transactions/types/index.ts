export type CurrencyCode = 'TRY' | 'USD' | 'EUR' | 'GOLD';
export type GoldType = 'gram' | 'ceyrek' | 'yarim' | 'tam';
export type TransactionType = 'INCOME' | 'EXPENSE';

export interface Transaction {
    id: string;
    amount: number;
    currency_code: CurrencyCode;
    gold_type: GoldType | null; // Only for GOLD
    category_id: string;
    note: string | null;
    date: string; // ISO YYYY-MM-DD
    type: TransactionType;
    due_date?: string | null;
    reminder_date?: string | null;
    notification_id?: string | null;
    // Set when the record was created by a debt payment/collection
    debt_id?: string | null;
    // Account the money moved in/out of (optional)
    account_id?: string | null;
    // Joined from accounts in list queries
    account_name?: string | null;
    created_at: string;
    updated_at: string;
    deleted_at: string | null;
    // Joined from categories in list queries
    category_name?: string | null;
    category_icon?: string | null;
    category_color?: string | null;
}

export interface Category {
    id: string;
    name: string;
    type: TransactionType;
    icon: string | null;
    color: string | null;
}

export interface CreateIncomeDTO {
    amount: number;
    currency_code: CurrencyCode;
    gold_type: GoldType | null;
    category_id: string;
    note?: string;
    date: string; // ISO YYYY-MM-DD
    due_date?: string;
    reminder_date?: string;
    notification_id?: string;
    // Must have the same currency as the transaction
    account_id?: string | null;
}


export interface IncomeSummary {
    currency_code: CurrencyCode;
    gold_type: GoldType | null;
    total_amount: number;
}

export interface CategoryTotal {
    category_id: string;
    name: string | null;
    icon: string | null;
    color: string | null;
    total: number;
}

export interface DebtTotal {
    currency_code: CurrencyCode;
    gold_type: GoldType | null;
    total: number;
}

export interface ExpenseSummary {
    currency_code: CurrencyCode;
    gold_type: GoldType | null;
    total_amount: number;
}

export type AccountType = 'BANK' | 'CASH' | 'CREDIT_CARD';
export type AccountCurrency = Exclude<CurrencyCode, 'GOLD'>;

export interface Account {
    id: string;
    name: string;
    type: AccountType;
    currency_code: AccountCurrency;
    opening_balance: number;
    credit_limit: number | null;
    statement_day: number | null;
    due_day: number | null;
    is_archived: number;
    created_at: string;
    updated_at: string;
    /** Derived: opening_balance + income − expense ± transfers. Negative = card debt. */
    balance: number;
}

export interface CreateAccountDTO {
    name: string;
    type: AccountType;
    currency_code: AccountCurrency;
    opening_balance: number;
    credit_limit?: number | null;
    statement_day?: number | null;
    due_day?: number | null;
}

export type DebtType = 'OWE' | 'RECEIVABLE';

export interface Debt {
    id: string;
    contact_name: string;
    amount: number;
    remaining_amount: number;
    currency_code: CurrencyCode;
    gold_type: GoldType | null;
    type: DebtType;
    due_date: string | null;
    reminder_date: string | null;
    notification_id: string | null;
    note: string | null;
    is_settled: number; // 0 or 1
    settled_at: string | null;
    created_at: string;
    updated_at: string;
}

export interface CreateDebtDTO {
    contact_name: string;
    amount: number;
    currency_code: CurrencyCode;
    gold_type: GoldType | null;
    type: DebtType;
    due_date?: string;
    reminder_date?: string;
    notification_id?: string;
    note?: string;
}
