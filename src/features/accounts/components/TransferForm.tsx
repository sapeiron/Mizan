import React, { useEffect, useState } from 'react';
import {
    View,
    Text,
    TextInput,
    StyleSheet,
    ActivityIndicator,
    ScrollView,
    Modal,
    Platform
} from 'react-native';
import { Touchable } from '../../../components/Touchable';
import DateTimePicker, { DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { TransferService } from '../services/TransferService';
import { Account } from '../../transactions/types';
import { formatMoney, parseAmount, toLocalDateString } from '../../../core/utils/format';
import { useTheme } from '../../../core/theme/ThemeContext';
import { ThemeColors } from '../../../core/theme/colors';
import { AccountPicker } from '../../../components/AccountPicker';
import { AppAlert } from '../../../components/AppDialog';

interface Props {
    visible: boolean;
    accounts: Account[];
    /** Preselected source account (e.g. from an account's detail screen). */
    initialFromId?: string | null;
    onClose: () => void;
    onSaved: () => void;
}

export function TransferForm({ visible, accounts, initialFromId, onClose, onSaved }: Props) {
    const { colors } = useTheme();
    const insets = useSafeAreaInsets();

    const [fromId, setFromId] = useState<string | null>(null);
    const [toId, setToId] = useState<string | null>(null);
    const [amount, setAmount] = useState('');
    const [toAmount, setToAmount] = useState('');
    const [date, setDate] = useState<Date>(new Date());
    const [showDatePicker, setShowDatePicker] = useState(false);
    const [note, setNote] = useState('');
    const [saving, setSaving] = useState(false);

    // Reset each time it opens
    useEffect(() => {
        if (!visible) return;
        setFromId(initialFromId ?? null);
        setToId(null);
        setAmount('');
        setToAmount('');
        setDate(new Date());
        setNote('');
    }, [visible, initialFromId]);

    const from = accounts.find(a => a.id === fromId) ?? null;
    const to = accounts.find(a => a.id === toId) ?? null;
    const crossCurrency = !!from && !!to && from.currency_code !== to.currency_code;

    const handleSave = async () => {
        if (!from || !to) {
            AppAlert.alert('Eksik bilgi', 'Kaynak ve hedef hesabı seçin.', undefined, 'warning');
            return;
        }
        const value = parseAmount(amount);
        const arriving = crossCurrency ? parseAmount(toAmount) : value;
        if (value === null || arriving === null) {
            AppAlert.alert('Geçersiz tutar', 'Lütfen sıfırdan büyük bir tutar giriniz.', undefined, 'warning');
            return;
        }

        try {
            setSaving(true);
            await TransferService.addTransfer({
                from_account_id: from.id,
                to_account_id: to.id,
                amount: value,
                to_amount: arriving,
                date: toLocalDateString(date),
                note: note.trim() || undefined,
            });
            onSaved();
        } catch (error: any) {
            AppAlert.alert('Kaydedilemedi', error?.message || 'Transfer kaydedilemedi.', undefined, 'error');
        } finally {
            setSaving(false);
        }
    };

    const handleDateChange = (event: DateTimePickerEvent, selected: Date | undefined) => {
        setShowDatePicker(false);
        if (event.type === 'set' && selected) {
            const today = new Date();
            setDate(selected > today ? today : selected);
        }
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
                    <Text style={styles.headerTitle}>Transfer</Text>
                    <View style={styles.headerButton} />
                </View>

                <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
                    <Text style={[styles.label, styles.firstLabel]}>Nereden?</Text>
                    <AccountPicker
                        accounts={accounts}
                        value={fromId}
                        onChange={account => {
                            setFromId(account?.id ?? null);
                            if (account && account.id === toId) setToId(null);
                        }}
                    />
                    {from && (
                        <Text style={styles.hint}>
                            {from.type === 'CREDIT_CARD'
                                ? `Kart borcu: ${formatMoney(Math.max(0, -from.balance), from.currency_code)}`
                                : `Bakiye: ${formatMoney(from.balance, from.currency_code)}`}
                        </Text>
                    )}

                    <Text style={styles.label}>Nereye?</Text>
                    <AccountPicker
                        accounts={accounts.filter(a => a.id !== fromId)}
                        value={toId}
                        onChange={account => setToId(account?.id ?? null)}
                    />
                    {to?.type === 'CREDIT_CARD' && (
                        <Text style={styles.hint}>
                            Kart borcu ödemesi · güncel borç {formatMoney(Math.max(0, -to.balance), to.currency_code)}.
                            Kart harcamalarını ve taksitleri Borçlar &gt; Kart'tan "Ekstreyi Öde" ile ödeyin; o tutarı bu transfere dahil etmeyin.
                        </Text>
                    )}

                    <Text style={styles.label}>
                        {crossCurrency ? `Çıkan Tutar (${from!.currency_code})` : 'Tutar'}
                    </Text>
                    <TextInput
                        style={styles.input}
                        keyboardType="numeric"
                        value={amount}
                        onChangeText={setAmount}
                        placeholder="0"
                        placeholderTextColor={colors.textTertiary}
                    />

                    {crossCurrency && (
                        <>
                            <Text style={styles.label}>Giren Tutar ({to!.currency_code})</Text>
                            <TextInput
                                style={styles.input}
                                keyboardType="numeric"
                                value={toAmount}
                                onChangeText={setToAmount}
                                placeholder="0"
                                placeholderTextColor={colors.textTertiary}
                            />
                            <Text style={styles.hint}>Farklı para birimi: hedef hesaba geçen tutarı girin (döviz alım/satımı).</Text>
                        </>
                    )}

                    <Text style={styles.label}>Tarih</Text>
                    <Touchable style={styles.dateButton} onPress={() => setShowDatePicker(true)}>
                        <Text style={styles.dateButtonText}>{date.toLocaleDateString('tr-TR')}</Text>
                    </Touchable>
                    {showDatePicker && (
                        <DateTimePicker
                            value={date}
                            mode="date"
                            maximumDate={new Date()}
                            display={Platform.OS === 'ios' ? 'spinner' : 'default'}
                            onChange={handleDateChange}
                        />
                    )}

                    <Text style={styles.label}>Not</Text>
                    <TextInput
                        style={styles.input}
                        value={note}
                        onChangeText={setNote}
                        placeholder="İsteğe bağlı"
                        placeholderTextColor={colors.textTertiary}
                    />
                </ScrollView>

                {/* Footer */}
                <View style={[styles.footer, { paddingBottom: insets.bottom + 12 }]}>
                    <Touchable style={styles.saveButton} onPress={handleSave} disabled={saving}>
                        {saving ? (
                            <ActivityIndicator color={colors.onPrimary} />
                        ) : (
                            <Text style={styles.saveButtonText}>Transferi Kaydet</Text>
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
    hint: { fontSize: 12, color: colors.textTertiary, marginTop: 6 },
    input: {
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: colors.surface,
        color: colors.text,
        borderRadius: 10,
        padding: 12,
        fontSize: 16,
    },
    dateButton: {
        borderWidth: 1,
        borderColor: colors.border,
        borderRadius: 10,
        padding: 12,
        alignItems: 'center',
        backgroundColor: colors.surfaceMuted,
    },
    dateButtonText: { fontSize: 14, color: colors.text },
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
