import React, { useState, useCallback, useRef } from 'react';
import {
    View,
    Text,
    TextInput,
    TouchableOpacity,
    StyleSheet,
    ActivityIndicator,
    ScrollView,
    Platform,
} from 'react-native';
import DateTimePicker, { DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { IncomeService } from '../features/transactions/services/IncomeService';
import { CategoryService } from '../features/transactions/services/CategoryService';
import { DebtsService } from '../features/transactions/services/DebtsService';
import { Category, CurrencyCode, GoldType, Transaction } from '../features/transactions/types';
import { CategoryPicker } from '../components/CategoryPicker';
import { MonthSelector } from '../components/MonthSelector';
import { amountToInput, parseAmount, parseLocalDate, toLocalDateString } from '../core/utils/format';
import { useTheme } from '../core/theme/ThemeContext';
import { ThemeColors } from '../core/theme/colors';
import { SegmentedControl } from '../components/SegmentedControl';
import { AppAlert } from '../components/AppDialog';
import { CURRENCY_OPTIONS, GOLD_TYPE_OPTIONS } from '../features/transactions/options';

const CURRENCY_SYMBOLS: Record<string, string> = {
    TRY: '₺',
    USD: '$',
    EUR: '€',
    GOLD: 'Altın',
};

const GOLD_LABELS: Record<string, string> = {
    gram: 'Gram',
    ceyrek: 'Çeyrek',
    yarim: 'Yarım',
    tam: 'Tam',
};

const formatTransactionAmount = (item: Transaction): string => {
    if (item.currency_code === 'GOLD') {
        const typeLabel = item.gold_type ? GOLD_LABELS[item.gold_type] : 'Altın';
        if (item.gold_type === 'gram') return `${item.amount.toFixed(2)} Gr`;
        return `${item.amount} Adet ${typeLabel}`;
    }
    return `${item.amount.toLocaleString('tr-TR', { minimumFractionDigits: 2 })} ${CURRENCY_SYMBOLS[item.currency_code]}`;
};

export default function IncomeScreen() {
    const { colors } = useTheme();
    const [amount, setAmount] = useState('');
    const [currency, setCurrency] = useState<CurrencyCode>('TRY');
    const [goldType, setGoldType] = useState<GoldType>('gram');
    const [note, setNote] = useState('');
    const [loading, setLoading] = useState(false);
    const [categories, setCategories] = useState<Category[]>([]);
    const [categoryId, setCategoryId] = useState<string | null>(null);

    // Set while the form is editing an existing record
    const [editingId, setEditingId] = useState<string | null>(null);
    const scrollRef = useRef<ScrollView>(null);

    // Transaction date (defaults to today, can be back-dated)
    const [txDate, setTxDate] = useState<Date>(new Date());
    const [showDatePicker, setShowDatePicker] = useState(false);

    // Income records of the month selected under the form
    const [records, setRecords] = useState<Transaction[]>([]);
    const [listLoading, setListLoading] = useState(false);
    const [listMonth, setListMonth] = useState<Date>(new Date());

    const loadRecords = async () => {
        try {
            setListLoading(true);
            const data = await IncomeService.getMonthlyIncomes(listMonth.getFullYear(), listMonth.getMonth() + 1);
            setRecords(data);
        } catch (error) {
            console.error('Failed to load incomes', error);
        } finally {
            setListLoading(false);
        }
    };

    useFocusEffect(
        useCallback(() => {
            loadRecords();
            CategoryService.getCategories('INCOME')
                .then(setCategories)
                .catch(error => console.error('Failed to load categories', error));
        }, [listMonth])
    );

    const handleDateChange = (event: DateTimePickerEvent, selectedDate: Date | undefined) => {
        setShowDatePicker(false);
        if (event.type === 'set' && selectedDate) {
            // Prevent future dates: clamp to today
            const today = new Date();
            setTxDate(selectedDate > today ? today : selectedDate);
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

        try {
            setLoading(true);

            const data = {
                amount: value,
                currency_code: currency,
                gold_type: currency === 'GOLD' ? goldType : null,
                category_id: categoryId,
                date: toLocalDateString(txDate),
                note: note || undefined,
            };

            if (editingId) {
                await IncomeService.updateIncome(editingId, data);
            } else {
                await IncomeService.addIncome(data);
            }

            resetForm();
            await loadRecords();
        } catch (error) {
            AppAlert.alert('Kaydedilemedi', 'Gelir kaydedilirken bir hata oluştu.', undefined, 'error');
            console.error(error);
        } finally {
            setLoading(false);
        }
    };

    const resetForm = () => {
        setAmount('');
        setNote('');
        setCurrency('TRY');
        setGoldType('gram');
        setCategoryId(null);
        setTxDate(new Date());
        setEditingId(null);
    };

    const startEdit = (item: Transaction) => {
        if (item.debt_id) {
            AppAlert.alert(
                'Otomatik kayıt',
                'Bu kayıt bir alacak tahsilatından otomatik oluşturuldu. Değiştirmek için Borçlar ekranını kullanın; silerseniz tahsilat geri alınır.',
                undefined,
                'info'
            );
            return;
        }
        setEditingId(item.id);
        setAmount(amountToInput(item.amount));
        setCurrency(item.currency_code);
        setGoldType(item.gold_type ?? 'gram');
        setCategoryId(item.category_id);
        setTxDate(parseLocalDate(item.date));
        setNote(item.note ?? '');
        scrollRef.current?.scrollTo({ y: 0, animated: true });
    };

    const handleDelete = (item: Transaction) => {
        AppAlert.alert(
            'Kaydı Sil',
            item.debt_id
                ? `${formatTransactionAmount(item)} tutarındaki tahsilat geri alınacak ve alacak tekrar açılacak.`
                : `${formatTransactionAmount(item)} tutarındaki gelir kaydını silmek istiyor musunuz?`,
            [
                { text: 'İptal', style: 'cancel' },
                {
                    text: 'Sil',
                    style: 'destructive',
                    onPress: async () => {
                        try {
                            if (item.debt_id) {
                                await DebtsService.revertPayment(item.id);
                            } else {
                                await IncomeService.deleteIncome(item.id);
                            }
                            if (item.id === editingId) resetForm();
                            await loadRecords();
                        } catch (e) {
                            AppAlert.alert('Silinemedi', 'Kayıt silinirken bir hata oluştu.', undefined, 'error');
                        }
                    },
                },
            ],
            'warning'
        );
    };

    const styles = createStyles(colors);

    return (
        <ScrollView ref={scrollRef} style={styles.container} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
            {editingId && (
                <View style={styles.editBanner}>
                    <Ionicons name="create-outline" size={18} color={colors.primary} />
                    <Text style={styles.editBannerText}>Kaydı düzenliyorsunuz</Text>
                    <TouchableOpacity onPress={resetForm} hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}>
                        <Text style={styles.editBannerAction}>Vazgeç</Text>
                    </TouchableOpacity>
                </View>
            )}

            <Text style={styles.label}>Tutar</Text>
            <TextInput
                style={styles.input}
                keyboardType="numeric"
                value={amount}
                onChangeText={setAmount}
                placeholder="0"
                placeholderTextColor={colors.textTertiary}
            />

            <Text style={styles.label}>Para Birimi</Text>
            <SegmentedControl options={CURRENCY_OPTIONS} value={currency} onChange={setCurrency} />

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

            <Text style={styles.label}>İşlem Tarihi</Text>
            <TouchableOpacity style={styles.dateButton} onPress={() => setShowDatePicker(true)}>
                <Text style={styles.dateButtonText}>{txDate.toLocaleDateString('tr-TR')}</Text>
            </TouchableOpacity>
            {showDatePicker && (
                <DateTimePicker
                    value={txDate}
                    mode="date"
                    maximumDate={new Date()}
                    display={Platform.OS === 'ios' ? 'spinner' : 'default'}
                    onChange={handleDateChange}
                />
            )}

            <Text style={styles.label}>Not</Text>
            <TextInput
                style={[styles.input, { height: 80 }]}
                value={note}
                onChangeText={setNote}
                placeholder="İsteğe bağlı"
                placeholderTextColor={colors.textTertiary}
                multiline
            />

            <TouchableOpacity style={styles.button} onPress={handleSave} disabled={loading}>
                {loading ? (
                    <ActivityIndicator color={colors.onPrimary} />
                ) : (
                    <Text style={styles.buttonText}>{editingId ? 'Güncelle' : 'Kaydet'}</Text>
                )}
            </TouchableOpacity>

            {/* Income history of the selected month */}
            <View style={styles.historyHeader}>
                <Text style={styles.historyTitle}>Gelirler</Text>
                {listLoading && <ActivityIndicator size="small" color={colors.primary} />}
            </View>
            <View style={styles.monthSelector}>
                <MonthSelector value={listMonth} onChange={setListMonth} />
            </View>

            {records.length === 0 ? (
                <Text style={styles.emptyText}>Bu ay için gelir kaydı yok.</Text>
            ) : (
                records.map(item => (
                    <TouchableOpacity
                        key={item.id}
                        style={[styles.recordCard, item.id === editingId && styles.recordCardEditing]}
                        onPress={() => startEdit(item)}
                        accessibilityHint="Düzenlemek için dokunun"
                    >
                        <View style={[styles.recordIcon, { backgroundColor: (item.category_color ?? colors.income) + '26' }]}>
                            <Ionicons
                                name={(item.category_icon ?? 'pricetag') as keyof typeof Ionicons.glyphMap}
                                size={18}
                                color={item.category_color ?? colors.income}
                            />
                        </View>
                        <View style={styles.recordInfo}>
                            <Text style={styles.recordAmount}>{formatTransactionAmount(item)}</Text>
                            <Text style={styles.recordMeta}>
                                {item.category_name ? `${item.category_name} · ` : ''}
                                {new Date(item.date).toLocaleDateString('tr-TR')}
                                {item.note ? ` · ${item.note}` : ''}
                            </Text>
                        </View>
                        <TouchableOpacity style={styles.deleteButton} onPress={() => handleDelete(item)}>
                            <Text style={styles.deleteButtonText}>Sil</Text>
                        </TouchableOpacity>
                    </TouchableOpacity>
                ))
            )}
        </ScrollView>
    );
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: colors.background,
    },
    content: {
        padding: 16,
        paddingBottom: 40,
    },
    label: {
        fontSize: 14,
        marginTop: 12,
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
    button: {
        marginTop: 24,
        backgroundColor: colors.primary,
        padding: 14,
        borderRadius: 10,
        alignItems: 'center',
    },
    buttonText: {
        color: colors.onPrimary,
        fontSize: 16,
        fontWeight: '600',
    },
    historyHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginTop: 32,
        marginBottom: 12,
    },
    monthSelector: {
        marginBottom: 12,
    },
    historyTitle: {
        fontSize: 18,
        fontWeight: '600',
        color: colors.text,
    },
    emptyText: {
        color: colors.textTertiary,
        fontStyle: 'italic',
        marginTop: 4,
    },
    recordCard: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        backgroundColor: colors.surface,
        borderRadius: 10,
        padding: 14,
        marginBottom: 10,
        borderLeftWidth: 4,
        borderLeftColor: colors.income,
    },
    recordCardEditing: {
        borderWidth: 1.5,
        borderColor: colors.primary,
    },
    editBanner: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        backgroundColor: colors.primary + '1A',
        borderRadius: 10,
        paddingHorizontal: 12,
        paddingVertical: 10,
        marginTop: 4,
    },
    editBannerText: {
        flex: 1,
        color: colors.text,
        fontSize: 14,
        fontWeight: '600',
    },
    editBannerAction: {
        color: colors.primary,
        fontSize: 14,
        fontWeight: '700',
    },
    recordIcon: {
        width: 36,
        height: 36,
        borderRadius: 18,
        alignItems: 'center',
        justifyContent: 'center',
        marginRight: 12,
    },
    recordInfo: {
        flex: 1,
        marginRight: 12,
    },
    recordAmount: {
        fontSize: 16,
        fontWeight: '700',
        color: colors.text,
    },
    recordMeta: {
        fontSize: 12,
        color: colors.textTertiary,
        marginTop: 2,
    },
    deleteButton: {
        backgroundColor: colors.error + '1F',
        paddingHorizontal: 14,
        paddingVertical: 8,
        borderRadius: 8,
    },
    deleteButtonText: {
        color: colors.error,
        fontSize: 13,
        fontWeight: '600',
    },
});
