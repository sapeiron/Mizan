import React, { useState, useCallback } from 'react';
import {
    View,
    Text,
    TextInput,
    TouchableOpacity,
    StyleSheet,
    Alert,
    ActivityIndicator,
    ScrollView,
    Platform,
} from 'react-native';
import { Picker } from '@react-native-picker/picker';
import DateTimePicker, { DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { useFocusEffect } from '@react-navigation/native';
import { IncomeService } from '../features/transactions/services/IncomeService';
import { CurrencyCode, GoldType, Transaction } from '../features/transactions/types';
import { parseAmount, toLocalDateString } from '../core/utils/format';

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
    const [amount, setAmount] = useState('');
    const [currency, setCurrency] = useState<CurrencyCode>('TRY');
    const [goldType, setGoldType] = useState<GoldType | null>(null);
    const [note, setNote] = useState('');
    const [loading, setLoading] = useState(false);

    // Transaction date (defaults to today, can be back-dated)
    const [txDate, setTxDate] = useState<Date>(new Date());
    const [showDatePicker, setShowDatePicker] = useState(false);

    // This month's income records
    const [records, setRecords] = useState<Transaction[]>([]);
    const [listLoading, setListLoading] = useState(false);

    const loadRecords = async () => {
        try {
            setListLoading(true);
            const now = new Date();
            const data = await IncomeService.getMonthlyIncomes(now.getFullYear(), now.getMonth() + 1);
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
        }, [])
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
            Alert.alert('Hata', 'Geçerli bir tutar giriniz');
            return;
        }

        if (currency === 'GOLD' && !goldType) {
            Alert.alert('Hata', 'Altın türü seçmelisiniz');
            return;
        }

        try {
            setLoading(true);

            await IncomeService.addIncome({
                amount: value,
                currency_code: currency,
                gold_type: currency === 'GOLD' ? goldType : null,
                category_id: 'cat_salary', // Geçici olarak varsayılan bir kategori (Maaş)
                date: toLocalDateString(txDate),
                note: note || undefined,
            });

            // Reset
            setAmount('');
            setNote('');
            setCurrency('TRY');
            setGoldType(null);
            setTxDate(new Date());
            await loadRecords();
        } catch (error) {
            Alert.alert('❌ Hata', 'Gelir kaydedilemedi');
            console.error(error);
        } finally {
            setLoading(false);
        }
    };

    const handleDelete = (item: Transaction) => {
        Alert.alert(
            'Kaydı Sil',
            `${formatTransactionAmount(item)} tutarındaki gelir kaydını silmek istiyor musunuz?`,
            [
                { text: 'İptal', style: 'cancel' },
                {
                    text: 'Sil',
                    style: 'destructive',
                    onPress: async () => {
                        try {
                            await IncomeService.deleteIncome(item.id);
                            await loadRecords();
                        } catch (e) {
                            Alert.alert('Hata', 'Kayıt silinemedi');
                        }
                    },
                },
            ]
        );
    };

    return (
        <ScrollView style={styles.container} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
            <Text style={styles.title}>Gelir Ekle</Text>

            <Text style={styles.label}>Tutar</Text>
            <TextInput
                style={styles.input}
                keyboardType="numeric"
                value={amount}
                onChangeText={setAmount}
                placeholder="0"
            />

            <Text style={styles.label}>Para Birimi</Text>
            <View style={styles.pickerWrapper}>
                <Picker selectedValue={currency} onValueChange={setCurrency}>
                    <Picker.Item label="Türk Lirası (₺)" value="TRY" />
                    <Picker.Item label="Dolar ($)" value="USD" />
                    <Picker.Item label="Euro (€)" value="EUR" />
                    <Picker.Item label="Altın" value="GOLD" />
                </Picker>
            </View>

            {currency === 'GOLD' && (
                <>
                    <Text style={styles.label}>Altın Türü</Text>
                    <View style={styles.pickerWrapper}>
                        <Picker
                            selectedValue={goldType}
                            onValueChange={setGoldType}
                        >
                            <Picker.Item label="Seçiniz" value={null} />
                            <Picker.Item label="Gram" value="gram" />
                            <Picker.Item label="Çeyrek" value="ceyrek" />
                            <Picker.Item label="Yarım" value="yarim" />
                            <Picker.Item label="Tam" value="tam" />
                        </Picker>
                    </View>
                </>
            )}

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
                multiline
            />

            <TouchableOpacity style={styles.button} onPress={handleSave} disabled={loading}>
                {loading ? (
                    <ActivityIndicator color="#fff" />
                ) : (
                    <Text style={styles.buttonText}>Kaydet</Text>
                )}
            </TouchableOpacity>

            {/* This month's income history */}
            <View style={styles.historyHeader}>
                <Text style={styles.historyTitle}>Bu Ayki Gelirler</Text>
                {listLoading && <ActivityIndicator size="small" color="#1e293b" />}
            </View>

            {records.length === 0 ? (
                <Text style={styles.emptyText}>Bu ay gelir kaydı yok.</Text>
            ) : (
                records.map(item => (
                    <View key={item.id} style={styles.recordCard}>
                        <View style={styles.recordInfo}>
                            <Text style={styles.recordAmount}>{formatTransactionAmount(item)}</Text>
                            <Text style={styles.recordMeta}>
                                {new Date(item.date).toLocaleDateString('tr-TR')}
                                {item.note ? ` · ${item.note}` : ''}
                            </Text>
                        </View>
                        <TouchableOpacity style={styles.deleteButton} onPress={() => handleDelete(item)}>
                            <Text style={styles.deleteButtonText}>Sil</Text>
                        </TouchableOpacity>
                    </View>
                ))
            )}
        </ScrollView>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#fff',
    },
    content: {
        padding: 16,
        paddingBottom: 40,
    },
    title: {
        fontSize: 22,
        fontWeight: '600',
        marginBottom: 20,
    },
    label: {
        fontSize: 14,
        marginTop: 12,
        marginBottom: 4,
        color: '#444',
    },
    input: {
        borderWidth: 1,
        borderColor: '#ddd',
        borderRadius: 8,
        padding: 10,
        fontSize: 16,
    },
    pickerWrapper: {
        borderWidth: 1,
        borderColor: '#ddd',
        borderRadius: 8,
        overflow: 'hidden',
    },
    dateButton: {
        borderWidth: 1,
        borderColor: '#ddd',
        borderRadius: 8,
        padding: 12,
        alignItems: 'center',
        backgroundColor: '#f9f9f9',
    },
    dateButtonText: {
        fontSize: 14,
        color: '#333',
    },
    button: {
        marginTop: 24,
        backgroundColor: '#1e293b',
        padding: 14,
        borderRadius: 10,
        alignItems: 'center',
    },
    buttonText: {
        color: '#fff',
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
    historyTitle: {
        fontSize: 18,
        fontWeight: '600',
        color: '#333',
    },
    emptyText: {
        color: '#999',
        fontStyle: 'italic',
        marginTop: 4,
    },
    recordCard: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        backgroundColor: '#f9fafb',
        borderRadius: 10,
        padding: 14,
        marginBottom: 10,
        borderLeftWidth: 4,
        borderLeftColor: '#4CAF50',
    },
    recordInfo: {
        flex: 1,
        marginRight: 12,
    },
    recordAmount: {
        fontSize: 16,
        fontWeight: '700',
        color: '#333',
    },
    recordMeta: {
        fontSize: 12,
        color: '#888',
        marginTop: 2,
    },
    deleteButton: {
        backgroundColor: '#fee2e2',
        paddingHorizontal: 14,
        paddingVertical: 8,
        borderRadius: 8,
    },
    deleteButtonText: {
        color: '#D32F2F',
        fontSize: 13,
        fontWeight: '600',
    },
});
