import React, { useEffect, useState } from 'react';
import {
    View,
    Text,
    TextInput,
    StyleSheet,
    ActivityIndicator,
    ScrollView,
    Platform,
    Modal
} from 'react-native';
import { Touchable } from '../../../components/Touchable';
import DateTimePicker, { DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { IncomeService } from '../services/IncomeService';
import { ExpenseService } from '../services/ExpenseService';
import { CategoryService } from '../services/CategoryService';
import { InstallmentService } from '../services/InstallmentService';
import { nextDueDate, splitInstallments } from '../installmentCalc';
import { Category, CurrencyCode, GoldType, Transaction, TransactionType } from '../types';
import { CURRENCY_OPTIONS, GOLD_TYPE_OPTIONS } from '../options';
import { NotificationService } from '../../../core/services/NotificationService';
import { amountToInput, formatMoney, parseAmount, parseLocalDate, toLocalDateString } from '../../../core/utils/format';
import { pickDateTimeAndroid } from '../../../core/utils/pickDateTime';
import { useTheme } from '../../../core/theme/ThemeContext';
import { ThemeColors, readableTextOn } from '../../../core/theme/colors';
import { SegmentedControl, SegmentOption } from '../../../components/SegmentedControl';
import { CategoryPicker } from '../../../components/CategoryPicker';
import { AccountPicker } from '../../../components/AccountPicker';
import { AccountService } from '../../accounts/services/AccountService';
import { Account } from '../types';
import { AppAlert } from '../../../components/AppDialog';

const TYPE_OPTIONS: SegmentOption<TransactionType>[] = [
    { label: 'Gider', value: 'EXPENSE' },
    { label: 'Gelir', value: 'INCOME' },
];

const PAYMENT_OPTIONS: SegmentOption<'SINGLE' | 'INSTALLMENT'>[] = [
    { label: 'Tek çekim', value: 'SINGLE' },
    { label: 'Taksitli', value: 'INSTALLMENT' },
];

// Quick picks; any count in range can be typed
const INSTALLMENT_COUNT_OPTIONS: SegmentOption<string>[] = ['3', '6', '9', '12', '18', '24'].map(n => ({ label: n, value: n }));
// installment_plans CHECK (migration v6)
const MIN_INSTALLMENTS = 2;
const MAX_INSTALLMENTS = 36;

/** Typed installment count, or null when not a whole number in range. */
const parseInstallmentCount = (input: string): number | null => {
    const trimmed = input.trim();
    if (!/^\d+$/.test(trimmed)) return null;
    const count = Number(trimmed);
    return count >= MIN_INSTALLMENTS && count <= MAX_INSTALLMENTS ? count : null;
};

interface Props {
    visible: boolean;
    /** Type preselected for a new record; ignored when editing. */
    initialType: TransactionType;
    /** Open a new expense as a card installment purchase (first card preselected). */
    presetInstallment?: boolean;
    /** Record being edited, or null for a new one. */
    editing: Transaction | null;
    onClose: () => void;
    onSaved: () => void;
}

/**
 * Full-screen add/edit form for income and expense records.
 * Due date and reminder exist only for expenses.
 */
export function TransactionForm({ visible, initialType, presetInstallment = false, editing, onClose, onSaved }: Props) {
    const { colors } = useTheme();
    const insets = useSafeAreaInsets();

    const [type, setType] = useState<TransactionType>(initialType);
    const [amount, setAmount] = useState('');
    const [currency, setCurrency] = useState<CurrencyCode>('TRY');
    const [goldType, setGoldType] = useState<GoldType>('gram');
    const [note, setNote] = useState('');
    const [categories, setCategories] = useState<Category[]>([]);
    const [categoryId, setCategoryId] = useState<string | null>(null);
    const [txDate, setTxDate] = useState<Date>(new Date());
    const [dueDate, setDueDate] = useState<Date | null>(null);
    const [reminderDate, setReminderDate] = useState<Date | null>(null);
    const [showTxDatePicker, setShowTxDatePicker] = useState(false);
    const [showDuePicker, setShowDuePicker] = useState(false);
    const [showReminderPicker, setShowReminderPicker] = useState(false);
    const [saving, setSaving] = useState(false);
    const [accounts, setAccounts] = useState<Account[]>([]);
    const [accountId, setAccountId] = useState<string | null>(null);
    // Card installment purchase (new expenses on a credit card only)
    const [installment, setInstallment] = useState(false);
    const [installmentCount, setInstallmentCount] = useState('3');
    // Installments paid before the plan is entered (e.g. an older purchase)
    const [paidCount, setPaidCount] = useState('');

    // Accounts to choose from; an archived account of the edited record stays selectable
    useEffect(() => {
        if (!visible) return;
        const load = async () => {
            const active = await AccountService.getAccounts();
            const editedId = editing?.account_id;
            if (editedId && !active.some(a => a.id === editedId)) {
                const archived = await AccountService.getAccount(editedId);
                if (archived) active.push(archived);
            }
            setAccounts(active);
            // Opened from the installments tab: start on the first card
            const card = active.find(a => a.type === 'CREDIT_CARD');
            if (!editing && presetInstallment && card) {
                setAccountId(card.id);
                setCurrency(card.currency_code);
            }
        };
        load().catch(error => console.error('Failed to load accounts', error));
    }, [visible, editing, presetInstallment]);

    // Fill the form each time it opens
    useEffect(() => {
        if (!visible) return;
        if (editing) {
            const reminder = editing.reminder_date ? new Date(editing.reminder_date) : null;
            setType(editing.type);
            setAmount(amountToInput(editing.amount));
            setCurrency(editing.currency_code);
            setGoldType(editing.gold_type ?? 'gram');
            setCategoryId(editing.category_id);
            setTxDate(parseLocalDate(editing.date));
            setNote(editing.note ?? '');
            setDueDate(editing.due_date ? new Date(editing.due_date) : null);
            // A reminder that already fired is dropped, otherwise saving would be blocked
            setReminderDate(reminder && reminder.getTime() > Date.now() ? reminder : null);
            setAccountId(editing.account_id ?? null);
        } else {
            setAccountId(null);
            setInstallment(presetInstallment);
            setInstallmentCount('3');
            setPaidCount('');
            setType(presetInstallment ? 'EXPENSE' : initialType);
            setAmount('');
            setCurrency('TRY');
            setGoldType('gram');
            setCategoryId(null);
            setTxDate(new Date());
            setNote('');
            setDueDate(null);
            setReminderDate(null);
        }
    }, [visible, editing, initialType, presetInstallment]);

    useEffect(() => {
        if (!visible) return;
        CategoryService.getCategories(type, editing?.category_id)
            .then(setCategories)
            .catch(error => console.error('Failed to load categories', error));
    }, [visible, type, editing]);

    const changeType = (next: TransactionType) => {
        setType(next);
        setCategoryId(null); // Categories are per type
    };

    const handleDateChange = (
        event: DateTimePickerEvent,
        selectedDate: Date | undefined,
        field: 'TX' | 'DUE' | 'REMINDER'
    ) => {
        // Always hide the picker first
        if (field === 'TX') setShowTxDatePicker(false);
        else if (field === 'DUE') setShowDuePicker(false);
        else setShowReminderPicker(false);

        // Only update the date if user confirmed (not cancelled)
        if (event.type === 'set' && selectedDate) {
            if (field === 'TX') {
                // A record cannot be in the future, but a first installment can
                const today = new Date();
                setTxDate(!useInstallment && selectedDate > today ? today : selectedDate);
            } else if (field === 'DUE') {
                setDueDate(selectedDate);
            } else {
                setReminderDate(selectedDate);
            }
        }
    };

    // Inline datetime picker is iOS-only; Android uses two native dialogs
    const openReminderPicker = async () => {
        if (Platform.OS !== 'android') {
            setShowReminderPicker(true);
            return;
        }
        const picked = await pickDateTimeAndroid(reminderDate || new Date(), new Date());
        if (picked) setReminderDate(picked);
    };

    const scheduleReminderIfNeeded = async (description: string): Promise<string | undefined> => {
        if (!reminderDate) return undefined;
        try {
            return await NotificationService.schedulePaymentReminder(
                description,
                reminderDate,
                { screen: 'Dashboard' }
            );
        } catch (e) {
            console.warn('Failed to schedule', e);
            return undefined;
        }
    };

    const selectedAccount = accounts.find(a => a.id === accountId) ?? null;
    // Installments: only for new expenses paid with a credit card
    const canInstall = type === 'EXPENSE' && !editing && selectedAccount?.type === 'CREDIT_CARD';
    const useInstallment = canInstall && installment;
    const paidBefore = Number(paidCount) || 0;
    const validCount = parseInstallmentCount(installmentCount);

    // Installments fall on the card's due day: start from the next one
    useEffect(() => {
        if (useInstallment && selectedAccount?.due_day) {
            setTxDate(parseLocalDate(nextDueDate(toLocalDateString(new Date()), selectedAccount.due_day)));
        }
    }, [useInstallment, selectedAccount?.id]);

    const saveInstallmentPlan = async (total: number, category: string) => {
        try {
            setSaving(true);
            const categoryName = categories.find(c => c.id === category)?.name ?? 'Taksitli alışveriş';
            await InstallmentService.createPlan({
                account_id: accountId!,
                description: note.trim() || categoryName,
                category_id: category,
                total_amount: total,
                installment_count: validCount!,
                paid_count: paidBefore,
                next_due_date: toLocalDateString(txDate),
            });
            onSaved();
        } catch (error: any) {
            AppAlert.alert('Kaydedilemedi', error?.message || 'Taksit planı oluşturulamadı.', undefined, 'error');
        } finally {
            setSaving(false);
        }
    };

    const handleSave = async () => {
        const value = parseAmount(amount);
        if (value === null) {
            AppAlert.alert('Geçersiz tutar', 'Lütfen sıfırdan büyük bir tutar giriniz.', undefined, 'warning');
            return;
        }

        if (!categoryId) {
            AppAlert.alert('Kategori seçilmedi', 'Lütfen bir kategori seçiniz.', undefined, 'warning');
            return;
        }

        if (useInstallment) {
            if (validCount === null) {
                AppAlert.alert('Geçersiz taksit sayısı', `Taksit sayısı ${MIN_INSTALLMENTS} ile ${MAX_INSTALLMENTS} arasında olmalı.`, undefined, 'warning');
                return;
            }
            if (!/^\d*$/.test(paidCount.trim()) || paidBefore >= validCount) {
                AppAlert.alert('Geçersiz sayı', 'Ödenmiş taksit sayısı, taksit sayısından küçük olmalı.', undefined, 'warning');
                return;
            }
            await saveInstallmentPlan(value, categoryId);
            return;
        }

        const isExpense = type === 'EXPENSE';
        if (isExpense && reminderDate && reminderDate.getTime() <= Date.now()) {
            AppAlert.alert('Geçersiz hatırlatma', 'Hatırlatma zamanı ileri bir tarih ve saat olmalı.', undefined, 'warning');
            return;
        }

        try {
            setSaving(true);

            const base = {
                amount: value,
                currency_code: currency,
                gold_type: currency === 'GOLD' ? goldType : null,
                category_id: categoryId,
                date: toLocalDateString(txDate),
                note: note || undefined,
                // Gold is not held in accounts
                account_id: currency === 'GOLD' ? null : accountId,
            };

            if (isExpense) {
                const notifId = await scheduleReminderIfNeeded(note || 'Gider');
                const data = {
                    ...base,
                    due_date: dueDate?.toISOString(),
                    reminder_date: reminderDate?.toISOString(),
                    notification_id: notifId,
                };
                if (editing) {
                    // Service cancels the record's previous reminder
                    await ExpenseService.updateExpense(editing.id, data);
                } else {
                    await ExpenseService.addExpense(data);
                }
            } else if (editing) {
                await IncomeService.updateIncome(editing.id, base);
            } else {
                await IncomeService.addIncome(base);
            }

            onSaved();
        } catch (error) {
            AppAlert.alert('Kaydedilemedi', 'Kayıt kaydedilirken bir hata oluştu.', undefined, 'error');
            console.error(error);
        } finally {
            setSaving(false);
        }
    };

    const styles = createStyles(colors);
    const isExpense = type === 'EXPENSE';
    const saveColor = isExpense ? colors.error : colors.primary;
    const title = editing
        ? (isExpense ? 'Gideri Düzenle' : 'Geliri Düzenle')
        : useInstallment ? 'Taksitli Alışveriş' : (isExpense ? 'Yeni Gider' : 'Yeni Gelir');
    const parsedTotal = parseAmount(amount);
    const perInstallment = useInstallment && parsedTotal !== null && validCount !== null
        ? splitInstallments(parsedTotal, validCount)[0]
        : null;

    return (
        <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
            <View style={[styles.container, { paddingTop: insets.top }]}>
                {/* Header */}
                <View style={styles.header}>
                    <Touchable onPress={onClose} style={styles.headerButton} accessibilityLabel="Kapat">
                        <Ionicons name="close" size={24} color={colors.text} />
                    </Touchable>
                    <Text style={styles.headerTitle}>{title}</Text>
                    <View style={styles.headerButton} />
                </View>

                <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
                    {!editing && (
                        <SegmentedControl
                            options={TYPE_OPTIONS}
                            value={type}
                            onChange={changeType}
                            activeColor={isExpense ? colors.error : colors.income}
                        />
                    )}

                    <Text style={styles.label}>{useInstallment ? 'Toplam Tutar' : 'Tutar'}</Text>
                    <TextInput
                        style={styles.input}
                        keyboardType="numeric"
                        value={amount}
                        onChangeText={setAmount}
                        placeholder="0"
                        placeholderTextColor={colors.textTertiary}
                    />

                    {accounts.length > 0 && (
                        <>
                            <Text style={styles.label}>{isExpense ? 'Hangi hesaptan?' : 'Hangi hesaba?'}</Text>
                            <AccountPicker
                                accounts={accounts}
                                value={accountId}
                                noneLabel="Hesapsız"
                                onChange={account => {
                                    setAccountId(account?.id ?? null);
                                    // A record has the currency of its account
                                    if (account) setCurrency(account.currency_code);
                                }}
                            />
                        </>
                    )}

                    {canInstall && (
                        <>
                            <Text style={styles.label}>Ödeme Şekli</Text>
                            <SegmentedControl
                                options={PAYMENT_OPTIONS}
                                value={installment ? 'INSTALLMENT' : 'SINGLE'}
                                onChange={value => setInstallment(value === 'INSTALLMENT')}
                            />
                            {installment && (
                                <>
                                    <Text style={styles.label}>Taksit Sayısı (ay)</Text>
                                    <TextInput
                                        style={styles.input}
                                        keyboardType="number-pad"
                                        value={installmentCount}
                                        onChangeText={setInstallmentCount}
                                        placeholder={`${MIN_INSTALLMENTS}–${MAX_INSTALLMENTS}`}
                                        placeholderTextColor={colors.textTertiary}
                                        maxLength={2}
                                    />
                                    <View style={styles.quickPicks}>
                                        <SegmentedControl
                                            options={INSTALLMENT_COUNT_OPTIONS}
                                            value={installmentCount.trim()}
                                            onChange={setInstallmentCount}
                                        />
                                    </View>
                                    <Text style={styles.hint}>
                                        {validCount === null && installmentCount.trim() !== ''
                                            ? `Taksit sayısı ${MIN_INSTALLMENTS} ile ${MAX_INSTALLMENTS} arasında olmalı.`
                                            : perInstallment !== null
                                            ? `Aylık ${formatMoney(perInstallment, currency)} × ${validCount}. Ödenmemiş taksitler kart borcunda görünür; her taksit Borçlar > Taksitler'den "Taksit Öde" ile ödendiğinde gider olur.`
                                            : 'Toplam tutarı girin; aylık taksit burada hesaplanır.'}
                                    </Text>

                                    <Text style={styles.label}>Daha Önce Ödenmiş Taksit</Text>
                                    <TextInput
                                        style={styles.input}
                                        keyboardType="number-pad"
                                        value={paidCount}
                                        onChangeText={setPaidCount}
                                        placeholder="0"
                                        placeholderTextColor={colors.textTertiary}
                                        maxLength={2}
                                    />
                                    <Text style={styles.hint}>
                                        Eski bir alışverişi giriyorsanız ödediğiniz taksit sayısı. Bunlar gidere ve kart borcuna eklenmez.
                                    </Text>
                                </>
                            )}
                        </>
                    )}

                    <Text style={styles.label}>Para Birimi</Text>
                    {accountId ? (
                        <Text style={styles.readonly}>
                            {CURRENCY_OPTIONS.find(o => o.value === currency)?.label} · hesabın para birimi
                        </Text>
                    ) : (
                        <SegmentedControl options={CURRENCY_OPTIONS} value={currency} onChange={setCurrency} />
                    )}

                    {currency === 'GOLD' && (
                        <>
                            <Text style={styles.label}>Altın Türü</Text>
                            <SegmentedControl
                                options={GOLD_TYPE_OPTIONS}
                                value={goldType}
                                onChange={setGoldType}
                                activeColor={colors.gold}
                            />
                        </>
                    )}

                    <Text style={styles.label}>Kategori</Text>
                    <CategoryPicker categories={categories} value={categoryId} onChange={setCategoryId} />

                    <Text style={styles.label}>
                        {useInstallment ? (paidBefore > 0 ? `${paidBefore + 1}. Taksit Tarihi` : 'İlk Taksit Tarihi') : 'İşlem Tarihi'}
                    </Text>
                    <Touchable style={styles.dateButton} onPress={() => setShowTxDatePicker(true)}>
                        <Text style={styles.dateButtonText}>{txDate.toLocaleDateString('tr-TR')}</Text>
                    </Touchable>
                    {showTxDatePicker && (
                        <DateTimePicker
                            value={txDate}
                            mode="date"
                            maximumDate={useInstallment ? undefined : new Date()}
                            display={Platform.OS === 'ios' ? 'spinner' : 'default'}
                            onChange={(e, d) => handleDateChange(e, d, 'TX')}
                        />
                    )}

                    {isExpense && !useInstallment && (
                        <View style={styles.dateRow}>
                            <View style={styles.dateColumn}>
                                <Text style={styles.label}>Vade Tarihi</Text>
                                <Touchable style={styles.dateButton} onPress={() => setShowDuePicker(true)}>
                                    <Text style={styles.dateButtonText}>
                                        {dueDate ? dueDate.toLocaleDateString('tr-TR') : 'Seçiniz'}
                                    </Text>
                                    {dueDate && (
                                        <Touchable
                                            style={styles.clearButton}
                                            onPress={() => setDueDate(null)}
                                            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                                            accessibilityLabel="Vade tarihini temizle"
                                        >
                                            <Ionicons name="close-circle" size={18} color={colors.textTertiary} />
                                        </Touchable>
                                    )}
                                </Touchable>
                                {showDuePicker && (
                                    <DateTimePicker
                                        value={dueDate || new Date()}
                                        mode="date"
                                        display={Platform.OS === 'ios' ? 'spinner' : 'default'}
                                        onChange={(e, d) => handleDateChange(e, d, 'DUE')}
                                    />
                                )}
                            </View>

                            <View style={styles.dateColumn}>
                                <Text style={styles.label}>Hatırlatma</Text>
                                <Touchable style={styles.dateButton} onPress={openReminderPicker}>
                                    <Text style={styles.dateButtonText}>
                                        {reminderDate
                                            ? reminderDate.toLocaleDateString('tr-TR') + ' ' +
                                              reminderDate.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })
                                            : 'Yok'}
                                    </Text>
                                    {reminderDate && (
                                        <Touchable
                                            style={styles.clearButton}
                                            onPress={() => setReminderDate(null)}
                                            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                                            accessibilityLabel="Hatırlatmayı kaldır"
                                        >
                                            <Ionicons name="close-circle" size={18} color={colors.textTertiary} />
                                        </Touchable>
                                    )}
                                </Touchable>
                                {showReminderPicker && (
                                    <DateTimePicker
                                        value={reminderDate || new Date()}
                                        mode="datetime"
                                        minimumDate={new Date()}
                                        display="spinner"
                                        onChange={(e, d) => handleDateChange(e, d, 'REMINDER')}
                                    />
                                )}
                            </View>
                        </View>
                    )}

                    <Text style={styles.label}>Not</Text>
                    <TextInput
                        style={[styles.input, styles.noteInput]}
                        value={note}
                        onChangeText={setNote}
                        placeholder="İsteğe bağlı"
                        placeholderTextColor={colors.textTertiary}
                        multiline
                    />
                </ScrollView>

                {/* Footer */}
                <View style={[styles.footer, { paddingBottom: insets.bottom + 12 }]}>
                    <Touchable
                        style={[styles.saveButton, { backgroundColor: saveColor }]}
                        onPress={handleSave}
                        disabled={saving}
                    >
                        {saving ? (
                            <ActivityIndicator color={readableTextOn(saveColor)} />
                        ) : (
                            <Text style={[styles.saveButtonText, { color: readableTextOn(saveColor) }]}>
                                {editing ? 'Güncelle' : useInstallment ? `${validCount ?? ''} Taksit Oluştur`.trim() : 'Kaydet'}
                            </Text>
                        )}
                    </Touchable>
                </View>
            </View>
        </Modal>
    );
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: colors.background,
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 8,
        paddingVertical: 4,
        backgroundColor: colors.surface,
        borderBottomWidth: 1,
        borderBottomColor: colors.border,
    },
    headerButton: {
        width: 48,
        height: 48,
        alignItems: 'center',
        justifyContent: 'center',
    },
    headerTitle: {
        fontSize: 18,
        fontWeight: '700',
        color: colors.text,
    },
    content: {
        padding: 16,
        paddingBottom: 24,
    },
    label: {
        fontSize: 14,
        marginTop: 16,
        marginBottom: 6,
        color: colors.textSecondary,
    },
    input: {
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: colors.surface,
        color: colors.text,
        borderRadius: 10,
        padding: 12,
        fontSize: 16,
    },
    readonly: {
        fontSize: 14,
        color: colors.textTertiary,
        paddingVertical: 4,
    },
    quickPicks: { marginTop: 8 },
    hint: {
        fontSize: 12,
        color: colors.textTertiary,
        marginTop: 6,
        lineHeight: 17,
    },
    noteInput: {
        height: 80,
        textAlignVertical: 'top',
    },
    dateRow: {
        flexDirection: 'row',
        gap: 12,
    },
    dateColumn: {
        flex: 1,
    },
    dateButton: {
        borderWidth: 1,
        borderColor: colors.border,
        borderRadius: 10,
        padding: 12,
        alignItems: 'center',
        backgroundColor: colors.surfaceMuted,
    },
    dateButtonText: {
        fontSize: 14,
        color: colors.text,
    },
    clearButton: {
        position: 'absolute',
        right: 8,
        top: 0,
        bottom: 0,
        justifyContent: 'center',
    },
    footer: {
        paddingHorizontal: 16,
        paddingTop: 12,
        backgroundColor: colors.surface,
        borderTopWidth: 1,
        borderTopColor: colors.border,
    },
    saveButton: {
        minHeight: 50,
        borderRadius: 12,
        alignItems: 'center',
        justifyContent: 'center',
    },
    saveButtonText: {
        color: colors.onPrimary,
        fontSize: 16,
        fontWeight: '700',
    },
});
