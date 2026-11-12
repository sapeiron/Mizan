// Pure backup file checks (no native imports, so it can be tested with plain Node).

type FieldType = 'string' | 'number';

/** Required fields per table; other fields are optional and default to NULL. */
const REQUIRED: Record<string, Record<string, FieldType>> = {
    transactions: { id: 'string', amount: 'number', currency_code: 'string', category_id: 'string', date: 'string', type: 'string' },
    categories: { id: 'string', name: 'string', type: 'string' },
    debts: { id: 'string', contact_name: 'string', amount: 'number', remaining_amount: 'number', currency_code: 'string', type: 'string' },
    accounts: { id: 'string', name: 'string', type: 'string', currency_code: 'string', opening_balance: 'number' },
    transfers: { id: 'string', from_account_id: 'string', to_account_id: 'string', amount: 'number', to_amount: 'number', date: 'string' },
    investments: { id: 'string', asset: 'string', side: 'string', quantity: 'number', unit_price: 'number', date: 'string' },
    installmentPlans: { id: 'string', account_id: 'string', description: 'string', category_id: 'string', total_amount: 'number', installment_count: 'number', first_date: 'string' },
    installments: { id: 'string', plan_id: 'string', installment_no: 'number', due_date: 'string', amount: 'number' },
};

/** Tables that may be missing in backups made by older versions. */
const OPTIONAL_TABLES = ['accounts', 'transfers', 'investments', 'installmentPlans', 'installments'];

export type BackupTables = Record<keyof typeof REQUIRED, any[]>;

export class BackupFormatError extends Error {}

const isValid = (value: unknown, type: FieldType) =>
    type === 'number' ? typeof value === 'number' && Number.isFinite(value) : typeof value === 'string' && value.length > 0;

/**
 * Parses a backup file's text and checks every row before anything touches
 * the database. Throws BackupFormatError with a user-facing message.
 */
export const parseBackup = (text: string): BackupTables => {
    let json: any;
    try {
        json = JSON.parse(text);
    } catch {
        throw new BackupFormatError('Dosya okunamadı. Bir Mizan yedek dosyası (.json) seçtiğinizden emin olun.');
    }
    if (!json || typeof json !== 'object' || json.meta?.app !== 'Mizan' || !json.data || typeof json.data !== 'object') {
        throw new BackupFormatError('Bu dosya bir Mizan yedeği değil.');
    }

    const tables = {} as BackupTables;
    for (const [table, fields] of Object.entries(REQUIRED)) {
        const rows = json.data[table];
        if (rows === undefined && OPTIONAL_TABLES.includes(table)) {
            tables[table] = [];
            continue;
        }
        if (!Array.isArray(rows)) {
            throw new BackupFormatError(`Yedek dosyası eksik veya bozuk ("${table}" bölümü yok).`);
        }
        rows.forEach((row, index) => {
            const bad = Object.entries(fields).find(([key, type]) => !isValid(row?.[key], type));
            if (bad) {
                throw new BackupFormatError(`Yedek dosyası bozuk: "${table}" bölümünün ${index + 1}. kaydında "${bad[0]}" alanı geçersiz.`);
            }
        });
        tables[table] = rows;
    }
    return tables;
};
