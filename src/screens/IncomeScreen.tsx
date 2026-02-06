import React, { useState } from 'react';
import {
    View,
    Text,
    TextInput,
    TouchableOpacity,
    StyleSheet,
    Alert,
    ActivityIndicator,
} from 'react-native';
import { Picker } from '@react-native-picker/picker';
import { IncomeService } from '../features/transactions/services/IncomeService';
import { CurrencyCode, GoldType } from '../features/transactions/types';

export default function IncomeScreen() {
    const [amount, setAmount] = useState('');
    const [currency, setCurrency] = useState<CurrencyCode>('TRY');
    const [goldType, setGoldType] = useState<GoldType | null>(null);
    const [note, setNote] = useState('');
    const [loading, setLoading] = useState(false);

    const today = new Date().toISOString().split('T')[0];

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

            await IncomeService.addIncome({
                amount: Number(amount),
                currency_code: currency,
                gold_type: currency === 'GOLD' ? goldType : null,
                category_id: 'cat_salary', // Geçici olarak varsayılan bir kategori (Maaş)
                date: today,
                note: note || undefined,
            });

            Alert.alert('✅ Başarılı', 'Gelir kaydedildi');

            // Reset
            setAmount('');
            setNote('');
            setCurrency('TRY');
            setGoldType(null);
        } catch (error) {
            Alert.alert('❌ Hata', 'Gelir kaydedilemedi');
            console.error(error);
        } finally {
            setLoading(false);
        }
    };

    return (
        <View style={styles.container}>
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
});
