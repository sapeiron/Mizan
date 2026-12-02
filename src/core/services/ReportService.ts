// SDK 54 moved this API (cacheDirectory, EncodingType, writeAsStringAsync) to /legacy
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import * as XLSX from 'xlsx';
import { AccountService } from '../../features/accounts/services/AccountService';
import { DebtsService } from '../../features/transactions/services/DebtsService';
import { InstallmentService } from '../../features/transactions/services/InstallmentService';
import { TransactionService } from '../../features/transactions/services/TransactionService';
import { InvestmentService } from '../../features/accounts/services/InvestmentService';
import { INVESTMENT_ASSETS, formatQuantity } from '../../features/accounts/investmentAssets';
import { InvestmentAsset } from '../../features/transactions/types';
import { buildMonthlyReport, CarryItem, InvestmentLine, Sheet, unitLabel } from '../utils/report';
import { roundAmount, toLocalDateString } from '../utils/format';

const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

/** What is still open at the end of the month: balances, card debt (this statement / later), debts. */
const loadCarryOver = async (monthEnd: string): Promise<CarryItem[]> => {
    const items: CarryItem[] = [];
    const accounts = await AccountService.getAccounts();
    for (const a of accounts) {
        const unit = unitLabel(a.currency_code);
        if (a.type === 'CREDIT_CARD') {
            const debt = Math.max(0, -a.balance);
            if (debt === 0) continue;
            const { later } = await InstallmentService.getCardDues(a.id, monthEnd);
            items.push({ label: `Kart: ${a.name} — toplam kalan borç`, unit, amount: debt });
            items.push({ label: `Kart: ${a.name} — ay sonuna kadar ödenecek`, unit, amount: roundAmount(debt - later, a.currency_code) });
            items.push({ label: `Kart: ${a.name} — sonraki aylara kalan`, unit, amount: later });
        } else {
            items.push({ label: `${a.type === 'CASH' ? 'Nakit' : 'Hesap'}: ${a.name} — bakiye`, unit, amount: a.balance });
        }
    }
    for (const [type, label] of [['OWE', 'Borçlarım'], ['RECEIVABLE', 'Alacaklarım']] as const) {
        for (const d of await DebtsService.getDebtSummary(type)) {
            items.push({ label: `${label} (açık)`, unit: unitLabel(d.currency_code, d.gold_type), amount: d.total });
        }
    }
    return items;
};

const toWorkbook = (sheets: Sheet[]): XLSX.WorkBook => {
    const workbook = XLSX.utils.book_new();
    for (const sheet of sheets) {
        const ws = XLSX.utils.aoa_to_sheet(
            sheet.rows.map(row => row.map(cell => (cell !== null && typeof cell === 'object' ? { t: 'n', v: cell.v, z: cell.z } : cell)))
        );
        ws['!cols'] = sheet.widths.map(wch => ({ wch }));
        XLSX.utils.book_append_sheet(workbook, ws, sheet.name);
    }
    return workbook;
};

export const ReportService = {
    /**
     * Builds the monthly report (summary + every record) as an .xlsx file and
     * opens the share sheet (Excel, Drive, WhatsApp, save to device...).
     */
    exportMonth: async (year: number, month: number): Promise<void> => {
        const monthEnd = toLocalDateString(new Date(year, month, 0));
        const [transactions, carry, investmentRecords] = await Promise.all([
            TransactionService.getMonthlyTransactions(year, month),
            loadCarryOver(monthEnd),
            InvestmentService.getMonthly(year, month),
        ]);
        const investments: InvestmentLine[] = investmentRecords.map(r => ({
            date: r.date,
            asset: INVESTMENT_ASSETS[r.asset as InvestmentAsset].label,
            side: r.side,
            quantity: formatQuantity(r.quantity, r.asset as InvestmentAsset),
            account: r.account_name,
            total: r.quantity * r.unit_price,
            createdAt: r.created_at,
        }));

        const workbook = toWorkbook(buildMonthlyReport(year, month, transactions, carry, new Date(), investments));
        const base64 = XLSX.write(workbook, { type: 'base64', bookType: 'xlsx' });

        const fileUri = `${FileSystem.cacheDirectory}mizan-rapor-${year}-${String(month).padStart(2, '0')}.xlsx`;
        await FileSystem.writeAsStringAsync(fileUri, base64, { encoding: FileSystem.EncodingType.Base64 });

        if (!(await Sharing.isAvailableAsync())) {
            throw new Error('Paylaşım özelliği bu cihazda kullanılamıyor.');
        }
        await Sharing.shareAsync(fileUri, { mimeType: XLSX_MIME, dialogTitle: 'Aylık raporu paylaş', UTI: 'org.openxmlformats.spreadsheetml.sheet' });
    },
};
