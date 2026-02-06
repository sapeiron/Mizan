import React, { useState } from 'react';
import {
    View,
    Text,
    TextInput,
    TouchableOpacity,
    StyleSheet,
    Alert,
    ActivityIndicator,
    Platform
} from 'react-native';
import { Picker } from '@react-native-picker/picker';
import DateTimePicker, { DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { ExpenseService } from '../features/transactions/services/ExpenseService';
import { CurrencyCode, GoldType } from '../features/transactions/types';
import { NotificationService } from '../core/services/NotificationService';

export default function ExpenseScreen() {
    const [amount, setAmount] = useState('');
    const [currency, setCurrency] = useState<CurrencyCode>('TRY');
    const [goldType, setGoldType] = useState<GoldType | null>(null);
    const [note, setNote] = useState('');
    const [loading, setLoading] = useState(false);

    // Date State
    const [showDuePicker, setShowDuePicker] = useState(false);
    const [showReminderPicker, setShowReminderPicker] = useState(false);
    const [dueDate, setDueDate] = useState<Date | null>(null);
    const [reminderDate, setReminderDate] = useState<Date | null>(null);

    const today = new Date().toISOString().split('T')[0];

    const scheduleReminderIfNeeded = async (description: string): Promise<string | undefined> => {
        if (!reminderDate) return undefined;
        try {
            return await NotificationService.scheduleNotification(
                'Ödeme Hatırlatması',
                `${description} için ödeme zamanı yaklaşıyor.`,
                reminderDate,
                { screen: 'Dashboard' }
            );
        } catch (e) {
            console.warn('Failed to schedule', e);
            return undefined;
        }
    };

    const handleSave = async () => {
        if (!amount) {
            Alert.alert('Hata', 'Tutar boş olamaz');
            return;
        }

        if (currency === 'GOLD' && !goldType) {
            Alert.alert('Hata', 'Altın türü seçmelisiniz');
            return;
        }

        try {
            setLoading(true);

            const desc = note || 'Gider';
            const notifId = await scheduleReminderIfNeeded(desc);

            await ExpenseService.addExpense({
                amount: Number(amount),
                currency_code: currency,
                gold_type: currency === 'GOLD' ? goldType : null,
                category_id: 'cat_market',
                date: today,
                note: note || undefined,
                due_date: dueDate?.toISOString(),
                reminder_date: reminderDate?.toISOString(),
                notification_id: notifId
            });

            Alert.alert('✅ Başarılı', 'Gider kaydedildi');

            setAmount('');
            setNote('');
            setCurrency('TRY');
            setGoldType(null);
            setDueDate(null);
            setReminderDate(null);
        } catch (error) {
            Alert.alert('❌ Hata', 'Gider kaydedilemedi');
            console.error(error);
        } finally {
            setLoading(false);
        }
    };

    const handleDateChange = (
        event: DateTimePickerEvent,
        selectedDate: Date | undefined,
        type: 'DUE' | 'REMINDER'
    ) => {
        // Always hide the picker first
        if (type === 'DUE') {
            setShowDuePicker(false);
        } else {
            setShowReminderPicker(false);
        }

        // Only update the date if user confirmed (not cancelled)
        if (event.type === 'set' && selectedDate) {
            if (type === 'DUE') {
                setDueDate(selectedDate);
            } else {
                setReminderDate(selectedDate);
            }
        }
        // If user cancelled (event.type === 'dismissed'), do nothing
    };

    return (
        <View style={styles.container}>
            <Text style={styles.title}>Gider Ekle</Text>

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

            {/* Date Pickers */}
            <View style={{ flexDirection: 'row', gap: 12 }}>
                <View style={{ flex: 1 }}>
                    <Text style={styles.label}>Vade Tarihi</Text>
                    <TouchableOpacity
                        style={styles.dateButton}
                        onPress={() => setShowDuePicker(true)}
                    >
                        <Text style={styles.dateButtonText}>
                            {dueDate ? dueDate.toLocaleDateString('tr-TR') : 'Seçiniz'}
                        </Text>
                    </TouchableOpacity>
                    {showDuePicker && (
                        <DateTimePicker
                            value={dueDate || new Date()}
                            mode="date"
                            display={Platform.OS === 'ios' ? 'spinner' : 'default'}
                            onChange={(e, d) => handleDateChange(e, d, 'DUE')}
                        />
                    )}
                </View>

                <View style={{ flex: 1 }}>
                    <Text style={styles.label}>Hatırlatma</Text>
                    <TouchableOpacity
                        style={styles.dateButton}
                        onPress={() => setShowReminderPicker(true)}
                    >
                        <Text style={styles.dateButtonText}>
                            {reminderDate ? reminderDate.toLocaleDateString('tr-TR') + ' ' + reminderDate.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' }) : 'Yok'}
                        </Text>
                    </TouchableOpacity>
                    {showReminderPicker && (
                        <DateTimePicker
                            value={reminderDate || new Date()}
                            mode="datetime"
                            display={Platform.OS === 'ios' ? 'spinner' : 'default'}
                            onChange={(e, d) => handleDateChange(e, d, 'REMINDER')}
                        />
                    )}
                </View>
            </View>

            <Text style={styles.label}>Not</Text>
            <TextInput
                style={[styles.input, { height: 80 }]}
                value={note}
                onChangeText={setNote}
                placeholder="İsteğe bağlı"
                multiline
            />

            <TouchableOpacity style={[styles.button, styles.expenseButton]} onPress={handleSave} disabled={loading}>
                {loading ? (
                    <ActivityIndicator color="#fff" />
                ) : (
                    <Text style={styles.buttonText}>Gider Kaydet</Text>
                )}
            </TouchableOpacity>
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        padding: 16,
        backgroundColor: '#fff',
    },
    title: {
        fontSize: 22,
        fontWeight: '600',
        marginBottom: 20,
        color: '#D32F2F', // Red for Expenses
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
    button: {
        marginTop: 24,
        padding: 14,
        borderRadius: 10,
        alignItems: 'center',
    },
    expenseButton: {
        backgroundColor: '#D32F2F', // Red button for expenses
    },
    buttonText: {
        color: '#fff',
        fontSize: 16,
        fontWeight: '600',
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
});
