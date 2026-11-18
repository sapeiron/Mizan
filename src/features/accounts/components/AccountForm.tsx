import React, { useEffect, useState } from 'react';
import {
    View,
    Text,
    TextInput,
    StyleSheet,
    ActivityIndicator,
    ScrollView,
    Modal
} from 'react-native';
import { Touchable } from '../../../components/Touchable';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AccountService } from '../services/AccountService';
import { InstallmentService } from '../../transactions/services/InstallmentService';
import { Account, AccountCurrency, AccountType } from '../../transactions/types';
import { amountToInput, formatMoney, parseAmount, roundAmount } from '../../../core/utils/format';
import { useTheme } from '../../../core/theme/ThemeContext';
import { ThemeColors } from '../../../core/theme/colors';
import { SegmentedControl, SegmentOption } from '../../../components/SegmentedControl';
import { AppAlert } from '../../../components/AppDialog';

const TYPE_OPTIONS: SegmentOption<AccountType>[] = [
    { label: 'Banka', value: 'BANK' },
    { label: 'Nakit', value: 'CASH' },
    { label: 'Kredi Kartı', value: 'CREDIT_CARD' },
];

const CURRENCY_OPTIONS: SegmentOption<AccountCurrency>[] = [
    { label: '₺ TL', value: 'TRY' },
    { label: '$ USD', value: 'USD' },
    { label: '€ EUR', value: 'EUR' },
];

/**
 * Like parseAmount, but a balance may be empty/zero (-> 0) or negative
 * (overdraft). Returns null for invalid input.
 */
const parseBalance = (input: string): number | null => {
    const trimmed = input.trim();
    if (!trimmed) return 0;
    const negative = trimmed.startsWith('-');
    const rest = negative ? trimmed.slice(1) : trimmed;
    if (/^[0\s.,]+$/.test(rest)) return 0;
    const value = parseAmount(rest);
    return value === null ? null : negative ? -value : value;
};

/** Optional day of month 1-31; empty -> null, invalid -> undefined. */
const parseDay = (input: string): number | null | undefined => {
    if (!input.trim()) return null;
    const day = Number(input.trim());
    return Number.isInteger(day) && day >= 1 && day <= 31 ? day : undefined;
};

interface Props {
    visible: boolean;
    editing: Account | null;
    onClose: () => void;
    onSaved: () => void;
}

export function AccountForm({ visible, editing, onClose, onSaved }: Props) {
    const { colors } = useTheme();
    const insets = useSafeAreaInsets();

    const [name, setName] = useState('');
    const [type, setType] = useState<AccountType>('BANK');
    const [currency, setCurrency] = useState<AccountCurrency>('TRY');
    const [balance, setBalance] = useState('');
    const [creditLimit, setCreditLimit] = useState('');
    const [statementDay, setStatementDay] = useState('');
    const [dueDay, setDueDay] = useState('');
    const [saving, setSaving] = useState(false);
    // Card: unpaid single purchases/installments (Kart tab). They are added to
    // the debt automatically, so the form edits only the rest (no double count).
    const [planDebt, setPlanDebt] = useState(0);

    // Fill the form each time it opens
    useEffect(() => {
        if (!visible) return;
        if (editing) {
            const isCard = editing.type === 'CREDIT_CARD';
            setName(editing.name);
            setType(editing.type);
            setCurrency(editing.currency_code);
            // Cards are edited as a positive debt
            setPlanDebt(0);
            const shown = isCard ? -editing.balance : editing.balance;
            setBalance(shown === 0 ? '' : amountToInput(shown));
            if (isCard) {
                InstallmentService.getCardDues(editing.id, '9999-12-31')
                    .then(({ due }) => {
                        setPlanDebt(due);
                        const other = roundAmount(-editing.balance - due, editing.currency_code);
                        setBalance(other === 0 ? '' : amountToInput(other));
                    })
                    .catch(error => console.error('Failed to load card plans', error));
            }
            setCreditLimit(editing.credit_limit ? amountToInput(editing.credit_limit) : '');
            setStatementDay(editing.statement_day ? String(editing.statement_day) : '');
            setDueDay(editing.due_day ? String(editing.due_day) : '');
        } else {
            setName('');
            setType('BANK');
            setCurrency('TRY');
            setBalance('');
            setCreditLimit('');
            setStatementDay('');
            setDueDay('');
        }
    }, [visible, editing]);

    const isCard = type === 'CREDIT_CARD';

    const handleSave = async () => {
        if (!name.trim()) {
            AppAlert.alert('Eksik bilgi', 'Lütfen hesaba bir ad verin.', undefined, 'warning');
            return;
        }

        const enteredBalance = parseBalance(balance);
        if (enteredBalance === null) {
            AppAlert.alert('Geçersiz tutar', isCard ? 'Kart borcunu kontrol edin.' : 'Bakiyeyi kontrol edin.', undefined, 'warning');
            return;
        }

        const limit = creditLimit.trim() ? parseAmount(creditLimit) : null;
        const statement = parseDay(statementDay);
        const due = parseDay(dueDay);
        if (isCard && creditLimit.trim() && limit === null) {
            AppAlert.alert('Geçersiz limit', 'Kart limitini kontrol edin.', undefined, 'warning');
            return;
        }
        if (isCard && (statement === undefined || due === undefined)) {
            AppAlert.alert('Geçersiz gün', 'Kesim ve son ödeme günü 1 ile 31 arasında olmalı.', undefined, 'warning');
            return;
        }

        // A card's debt is stored as a negative balance
        const signedBalance = isCard ? -(enteredBalance + (editing ? planDebt : 0)) : enteredBalance;

        try {
            setSaving(true);
            const common = {
                name: name.trim(),
                type,
                credit_limit: isCard ? limit : null,
                statement_day: isCard ? statement ?? null : null,
                due_day: isCard ? due ?? null : null,
            };

            if (editing) {
                await AccountService.updateAccount(editing.id, { ...common, current_balance: signedBalance });
            } else {
                await AccountService.addAccount({ ...common, currency_code: currency, opening_balance: signedBalance });
            }
            onSaved();
        } catch (error) {
            AppAlert.alert('Kaydedilemedi', 'Hesap kaydedilirken bir hata oluştu.', undefined, 'error');
            console.error(error);
        } finally {
            setSaving(false);
        }
    };

    const handleArchive = () => {
        if (!editing) return;
        AppAlert.alert(
            'Hesabı arşivle',
            `"${editing.name}" listeden kaldırılacak. Geçmiş işlemleri raporlarda kalmaya devam eder.`,
            [
                { text: 'İptal', style: 'cancel' },
                {
                    text: 'Arşivle',
                    style: 'destructive',
                    onPress: async () => {
                        try {
                            await AccountService.archiveAccount(editing.id);
                            onSaved();
                        } catch (e) {
                            AppAlert.alert('Hata', 'Hesap arşivlenemedi.', undefined, 'error');
                        }
                    },
                },
            ],
            'warning'
        );
    };

    const styles = createStyles(colors);

    return (
        <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
            <View style={[styles.container, { paddingTop: insets.top }]}>
                {/* Header */}
                <View style={styles.header}>
                    <Touchable onPress={onClose} style={styles.headerButton} accessibilityLabel="Kapat">
                        <Ionicons name="close" size={24} color={colors.text} />
                    </Touchable>
                    <Text style={styles.headerTitle}>{editing ? 'Hesabı Düzenle' : 'Yeni Hesap'}</Text>
                    <View style={styles.headerButton} />
                </View>

                <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
                    <Text style={[styles.label, styles.firstLabel]}>Hesap Adı</Text>
                    <TextInput
                        style={styles.input}
                        value={name}
                        onChangeText={setName}
                        placeholder={isCard ? 'Örn: Bonus Kart' : 'Örn: Ziraat Vadesiz'}
                        placeholderTextColor={colors.textTertiary}
                    />

                    <Text style={styles.label}>Tür</Text>
                    <SegmentedControl options={TYPE_OPTIONS} value={type} onChange={setType} />

                    <Text style={styles.label}>Para Birimi</Text>
                    {editing ? (
                        <Text style={styles.readonly}>
                            {CURRENCY_OPTIONS.find(o => o.value === currency)?.label} · hesap açıldıktan sonra değiştirilemez
                        </Text>
                    ) : (
                        <SegmentedControl options={CURRENCY_OPTIONS} value={currency} onChange={setCurrency} />
                    )}

                    <Text style={styles.label}>{isCard ? 'Diğer Borç' : 'Güncel Bakiye'}</Text>
                    <TextInput
                        style={styles.input}
                        keyboardType="numbers-and-punctuation"
                        value={balance}
                        onChangeText={setBalance}
                        placeholder="0"
                        placeholderTextColor={colors.textTertiary}
                    />
                    <Text style={styles.hint}>
                        {isCard
                            ? `Uygulamaya Kart harcaması veya taksit olarak girmediğiniz borç (örn. eski ekstre). Kart sekmesindeki ödenmemiş harcama ve taksitler${planDebt > 0 ? ` (${formatMoney(planDebt, currency)})` : ''} buna ayrıca eklenir; onları buraya yazmayın.`
                            : editing
                                ? 'Değiştirirseniz geçmiş işlemler korunur, fark açılış bakiyesine yansır.'
                                : 'Hesapta şu an bulunan tutar. Ek hesap (KMH) kullanıyorsanız eksi girebilirsiniz.'}
                    </Text>

                    {isCard && (
                        <>
                            <Text style={styles.label}>Kart Limiti (isteğe bağlı)</Text>
                            <TextInput
                                style={styles.input}
                                keyboardType="numeric"
                                value={creditLimit}
                                onChangeText={setCreditLimit}
                                placeholder="0"
                                placeholderTextColor={colors.textTertiary}
                            />

                            <View style={styles.dayRow}>
                                <View style={styles.dayColumn}>
                                    <Text style={styles.label}>Hesap Kesim Günü</Text>
                                    <TextInput
                                        style={styles.input}
                                        keyboardType="number-pad"
                                        value={statementDay}
                                        onChangeText={setStatementDay}
                                        placeholder="Örn: 15"
                                        placeholderTextColor={colors.textTertiary}
                                        maxLength={2}
                                    />
                                </View>
                                <View style={styles.dayColumn}>
                                    <Text style={styles.label}>Son Ödeme Günü</Text>
                                    <TextInput
                                        style={styles.input}
                                        keyboardType="number-pad"
                                        value={dueDay}
                                        onChangeText={setDueDay}
                                        placeholder="Örn: 25"
                                        placeholderTextColor={colors.textTertiary}
                                        maxLength={2}
                                    />
                                </View>
                            </View>
                        </>
                    )}

                    {editing && (
                        <Touchable style={styles.archiveButton} onPress={handleArchive}>
                            <Ionicons name="archive-outline" size={16} color={colors.error} />
                            <Text style={styles.archiveText}>Hesabı Arşivle</Text>
                        </Touchable>
                    )}
                </ScrollView>

                {/* Footer */}
                <View style={[styles.footer, { paddingBottom: insets.bottom + 12 }]}>
                    <Touchable style={styles.saveButton} onPress={handleSave} disabled={saving}>
                        {saving ? (
                            <ActivityIndicator color={colors.onPrimary} />
                        ) : (
                            <Text style={styles.saveButtonText}>{editing ? 'Güncelle' : 'Kaydet'}</Text>
                        )}
                    </Touchable>
                </View>
            </View>
        </Modal>
    );
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },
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
    headerButton: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
    headerTitle: { fontSize: 18, fontWeight: '700', color: colors.text },
    content: { padding: 16, paddingBottom: 24 },
    label: { fontSize: 14, marginTop: 16, marginBottom: 6, color: colors.textSecondary },
    firstLabel: { marginTop: 0 },
    input: {
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: colors.surface,
        color: colors.text,
        borderRadius: 10,
        padding: 12,
        fontSize: 16,
    },
    readonly: { fontSize: 14, color: colors.textTertiary, paddingVertical: 4 },
    hint: { fontSize: 12, color: colors.textTertiary, marginTop: 6, lineHeight: 17 },
    dayRow: { flexDirection: 'row', gap: 12 },
    dayColumn: { flex: 1 },
    archiveButton: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
        marginTop: 28,
        minHeight: 44,
    },
    archiveText: { color: colors.error, fontWeight: '600', fontSize: 14 },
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
        backgroundColor: colors.primary,
    },
    saveButtonText: { color: colors.onPrimary, fontSize: 16, fontWeight: '700' },
});
