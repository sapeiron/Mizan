import React, { useState, useCallback } from 'react';
import {
    View,
    Text,
    StyleSheet,
    FlatList,
    TouchableOpacity,
    TextInput,
    Alert,
    ActivityIndicator,
    Modal,
    Platform
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { Picker } from '@react-native-picker/picker';
import DateTimePicker, { DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { DebtsService } from '../features/transactions/services/DebtsService';
import { Debt, CurrencyCode, GoldType, DebtType } from '../features/transactions/types';
import { NotificationService } from '../core/services/NotificationService';
import { parseAmount } from '../core/utils/format';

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

export default function DebtsScreen() {
    const [activeTab, setActiveTab] = useState<DebtType>('OWE'); // OWE (Borçlarım) or RECEIVABLE (Alacaklarım)
    const [debts, setDebts] = useState<Debt[]>([]);
    const [loading, setLoading] = useState(false);
    const [modalVisible, setModalVisible] = useState(false);

    // Form State
    const [contactName, setContactName] = useState('');
    const [amount, setAmount] = useState('');
    const [currency, setCurrency] = useState<CurrencyCode>('TRY');
    const [goldType, setGoldType] = useState<GoldType | null>(null);
    const [note, setNote] = useState('');
    const [saving, setSaving] = useState(false);

    // Date State for Modal
    const [dueDate, setDueDate] = useState<Date | null>(null);
    const [reminderDate, setReminderDate] = useState<Date | null>(null);
    const [showDuePicker, setShowDuePicker] = useState(false);
    const [showReminderPicker, setShowReminderPicker] = useState(false);

    // Partial Payment State
    const [paymentModalVisible, setPaymentModalVisible] = useState(false);
    const [selectedDebt, setSelectedDebt] = useState<Debt | null>(null);
    const [paymentAmount, setPaymentAmount] = useState('');
    const [payingLoading, setPayingLoading] = useState(false);


    const fetchDebts = async () => {
        try {
            setLoading(true);
            const allDebts = await DebtsService.getActiveDebts();
            // Filter by active tab in memory or fetch separated? 
            // Service returns all active. We filter in UI for smooth switching.
            setDebts(allDebts);
        } catch (error) {
            console.error(error);
            Alert.alert('Hata', 'Borçlar yüklenemedi');
        } finally {
            setLoading(false);
        }
    };

    useFocusEffect(
        useCallback(() => {
            fetchDebts();
        }, [])
    );

    const handleDateChange = (event: DateTimePickerEvent, selectedDate: Date | undefined, type: 'DUE' | 'REMINDER') => {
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

    const scheduleReminderIfNeeded = async (name: string): Promise<string | undefined> => {
        if (!reminderDate) return undefined;
        try {
            return await NotificationService.scheduleNotification(
                'Ödeme Hatırlatması',
                `${name} için ödeme zamanı yaklaşıyor.`,
                reminderDate,
                { screen: 'Debts', type: activeTab }
            );
        } catch (e) {
            console.warn('Failed to schedule', e);
            return undefined;
        }
    };

    const handleSave = async () => {
        if (!contactName || !amount) {
            Alert.alert('Eksik Bilgi', 'Lütfen isim ve tutar giriniz.');
            return;
        }

        const value = parseAmount(amount);
        if (value === null) {
            Alert.alert('Hata', 'Geçerli bir tutar giriniz.');
            return;
        }

        if (currency === 'GOLD' && !goldType) {
            Alert.alert('Eksik Bilgi', 'Altın türü seçmelisiniz.');
            return;
        }

        try {
            setSaving(true);

            const notifId = await scheduleReminderIfNeeded(contactName);

            await DebtsService.addDebt({
                contact_name: contactName,
                amount: value,
                currency_code: currency,
                gold_type: currency === 'GOLD' ? goldType : null,
                type: activeTab, // Add debt based on current tab context
                note: note || undefined,
                due_date: dueDate?.toISOString(),
                reminder_date: reminderDate?.toISOString(),
                notification_id: notifId
            });

            Alert.alert('✅ Başarılı', 'Kayıt eklendi');
            setModalVisible(false);
            resetForm();
            fetchDebts();
        } catch (error) {
            Alert.alert('❌ Hata', 'Kaydedilemedi');
        } finally {
            setSaving(false);
        }
    };

    const handleSettle = async (id: string, name: string) => {
        Alert.alert(
            'Ödeme Onayı',
            `"${name}" adlı kaydı ödendi/tamamlandı olarak işaretlemek istiyor musunuz?`,
            [
                { text: 'İptal', style: 'cancel' },
                {
                    text: 'Evet, Tamamla',
                    onPress: async () => {
                        try {
                            await DebtsService.settleDebt(id);
                            fetchDebts();
                        } catch (e) {
                            Alert.alert('Hata', 'İşlem başarısız');
                        }
                    }
                }
            ]
        );
    };

    const openPaymentModal = (debt: Debt) => {
        setSelectedDebt(debt);
        setPaymentAmount('');
        setPaymentModalVisible(true);
    };

    const handlePartialPayment = async () => {
        if (!selectedDebt) return;

        const value = parseAmount(paymentAmount);
        if (value === null) {
            Alert.alert('Hata', 'Geçerli bir tutar giriniz.');
            return;
        }
        if (value > selectedDebt.remaining_amount) {
            Alert.alert('Hata', 'Ödeme tutarı kalan borçtan büyük olamaz.');
            return;
        }

        try {
            setPayingLoading(true);
            await DebtsService.addPayment(selectedDebt.id, value);
            setPaymentModalVisible(false);
            setSelectedDebt(null);
            setPaymentAmount('');
            fetchDebts();
        } catch (e: any) {
            Alert.alert('Hata', e?.message || 'Ödeme kaydedilemedi');
        } finally {
            setPayingLoading(false);
        }
    };

    const resetForm = () => {
        setContactName('');
        setAmount('');
        setCurrency('TRY');
        setGoldType(null);
        setNote('');
        setDueDate(null);
        setReminderDate(null);
    };

    // Filter displayed debts based on active tab
    const displayedDebts = debts.filter(d => d.type === activeTab);

    const formatDebtAmount = (value: number, item: Debt): string => {
        if (item.currency_code === 'GOLD') {
            const typeLabel = item.gold_type ? GOLD_LABELS[item.gold_type] : 'Altın';
            if (item.gold_type === 'gram') return `${value.toFixed(2)} Gr`;
            return `${value} Adet ${typeLabel}`;
        }
        return `${value.toLocaleString('tr-TR', { minimumFractionDigits: 2 })} ${CURRENCY_SYMBOLS[item.currency_code]}`;
    };

    const renderItem = ({ item }: { item: Debt }) => {
        const isPartiallyPaid = item.remaining_amount < item.amount;

        return (
            <View style={[styles.card, activeTab === 'OWE' ? styles.cardOwe : styles.cardReceivable]}>
                <View style={styles.cardHeader}>
                    <Text style={styles.contactName}>{item.contact_name}</Text>
                    <Text style={styles.amountText}>{formatDebtAmount(item.remaining_amount, item)}</Text>
                </View>

                {isPartiallyPaid && (
                    <Text style={styles.paidInfo}>
                        Toplam: {formatDebtAmount(item.amount, item)} (kalan tutar gösteriliyor)
                    </Text>
                )}

                {item.note && <Text style={styles.note}>{item.note}</Text>}

                <View style={styles.cardFooter}>
                    <Text style={styles.date}>{new Date(item.created_at).toLocaleDateString('tr-TR')}</Text>
                    <View style={styles.footerButtons}>
                        <TouchableOpacity
                            style={styles.payButton}
                            onPress={() => openPaymentModal(item)}
                        >
                            <Text style={styles.payButtonText}>Kısmi Öde</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                            style={styles.settleButton}
                            onPress={() => handleSettle(item.id, item.contact_name)}
                        >
                            <Text style={styles.settleButtonText}>
                                {activeTab === 'OWE' ? 'Ödendi İşaretle' : 'Tahsil Et'}
                            </Text>
                        </TouchableOpacity>
                    </View>
                </View>
            </View>
        );
    };

    return (
        <View style={styles.container}>
            {/* Tabs */}
            <View style={styles.tabContainer}>
                <TouchableOpacity
                    style={[styles.tab, activeTab === 'OWE' && styles.activeTabOwe]}
                    onPress={() => setActiveTab('OWE')}
                >
                    <Text style={[styles.tabText, activeTab === 'OWE' && styles.activeTabText]}>Borçlarım</Text>
                </TouchableOpacity>

                <TouchableOpacity
                    style={[styles.tab, activeTab === 'RECEIVABLE' && styles.activeTabRec]}
                    onPress={() => setActiveTab('RECEIVABLE')}
                >
                    <Text style={[styles.tabText, activeTab === 'RECEIVABLE' && styles.activeTabText]}>Alacaklarım</Text>
                </TouchableOpacity>
            </View>

            {/* List */}
            {loading ? (
                <View style={styles.center}>
                    <ActivityIndicator size="large" color="#555" />
                </View>
            ) : (
                <FlatList
                    data={displayedDebts}
                    renderItem={renderItem}
                    keyExtractor={item => item.id}
                    contentContainerStyle={styles.listContent}
                    ListEmptyComponent={
                        <View style={styles.emptyState}>
                            <Text style={styles.emptyText}>
                                {activeTab === 'OWE' ? 'Hiç borcunuz yok.' : 'Hiç alacağınız yok.'}
                            </Text>
                        </View>
                    }
                />
            )}

            {/* FAB Add Button */}
            <TouchableOpacity style={styles.fab} onPress={() => setModalVisible(true)}>
                <Text style={styles.fabText}>+</Text>
            </TouchableOpacity>

            {/* Add Modal */}
            <Modal
                animationType="slide"
                transparent={true}
                visible={modalVisible}
                onRequestClose={() => setModalVisible(false)}
            >
                <View style={styles.modalOverlay}>
                    <View style={styles.modalContent}>
                        <Text style={styles.modalTitle}>
                            {activeTab === 'OWE' ? 'Borç Ekle' : 'Alacak Ekle'}
                        </Text>

                        <Text style={styles.label}>Kişi / Kurum Adı</Text>
                        <TextInput style={styles.input} value={contactName} onChangeText={setContactName} placeholder="Örn: Ahmet Yılmaz" />

                        <Text style={styles.label}>Tutar</Text>
                        <TextInput style={styles.input} value={amount} onChangeText={setAmount} keyboardType="numeric" placeholder="0" />

                        <Text style={styles.label}>Para Birimi</Text>
                        <View style={styles.pickerWrapper}>
                            <Picker selectedValue={currency} onValueChange={setCurrency}>
                                <Picker.Item label="TRY - Türk Lirası" value="TRY" />
                                <Picker.Item label="USD - Dolar" value="USD" />
                                <Picker.Item label="EUR - Euro" value="EUR" />
                                <Picker.Item label="Altın" value="GOLD" />
                            </Picker>
                        </View>

                        {currency === 'GOLD' && (
                            <View style={styles.pickerWrapper}>
                                <Picker selectedValue={goldType} onValueChange={setGoldType}>
                                    <Picker.Item label="Seçiniz" value={null} />
                                    <Picker.Item label="Gram" value="gram" />
                                    <Picker.Item label="Çeyrek" value="ceyrek" />
                                    <Picker.Item label="Yarım" value="yarim" />
                                    <Picker.Item label="Tam" value="tam" />
                                </Picker>
                            </View>
                        )}

                        {/* Date Pickers Row */}
                        <View style={{ flexDirection: 'row', gap: 12, marginTop: 12 }}>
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

                        <Text style={styles.label}>Not (Opsiyonel)</Text>
                        <TextInput style={styles.input} value={note} onChangeText={setNote} placeholder="..." />

                        <View style={styles.modalButtons}>
                            <TouchableOpacity style={styles.cancelButton} onPress={() => setModalVisible(false)}>
                                <Text style={styles.cancelButtonText}>İptal</Text>
                            </TouchableOpacity>
                            <TouchableOpacity style={styles.saveButton} onPress={handleSave} disabled={saving}>
                                {saving ? <ActivityIndicator color="#fff" /> : <Text style={styles.saveButtonText}>Kaydet</Text>}
                            </TouchableOpacity>
                        </View>
                    </View>
                </View>
            </Modal>

            {/* Partial Payment Modal */}
            <Modal
                animationType="fade"
                transparent={true}
                visible={paymentModalVisible}
                onRequestClose={() => setPaymentModalVisible(false)}
            >
                <View style={styles.modalOverlay}>
                    <View style={styles.modalContent}>
                        <Text style={styles.modalTitle}>Ödeme Ekle</Text>

                        {selectedDebt && (
                            <Text style={styles.paymentInfo}>
                                {selectedDebt.contact_name} · Kalan: {formatDebtAmount(selectedDebt.remaining_amount, selectedDebt)}
                            </Text>
                        )}

                        <Text style={styles.label}>Ödenen Tutar</Text>
                        <TextInput
                            style={styles.input}
                            value={paymentAmount}
                            onChangeText={setPaymentAmount}
                            keyboardType="numeric"
                            placeholder="0"
                            autoFocus
                        />

                        <View style={styles.modalButtons}>
                            <TouchableOpacity style={styles.cancelButton} onPress={() => setPaymentModalVisible(false)}>
                                <Text style={styles.cancelButtonText}>İptal</Text>
                            </TouchableOpacity>
                            <TouchableOpacity style={styles.saveButton} onPress={handlePartialPayment} disabled={payingLoading}>
                                {payingLoading ? <ActivityIndicator color="#fff" /> : <Text style={styles.saveButtonText}>Öde</Text>}
                            </TouchableOpacity>
                        </View>
                    </View>
                </View>
            </Modal>
        </View>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: '#f5f5f5' },
    center: { flex: 1, justifyContent: 'center', alignItems: 'center' },

    // Tabs
    tabContainer: { flexDirection: 'row', backgroundColor: '#fff', elevation: 2 },
    tab: { flex: 1, paddingVertical: 16, alignItems: 'center', borderBottomWidth: 2, borderBottomColor: 'transparent' },
    activeTabOwe: { borderBottomColor: '#D32F2F' },
    activeTabRec: { borderBottomColor: '#2196F3' },
    tabText: { fontSize: 16, fontWeight: '600', color: '#999' },
    activeTabText: { color: '#333' },

    // List
    listContent: { padding: 16, paddingBottom: 80 },
    card: { backgroundColor: '#fff', borderRadius: 12, padding: 16, marginBottom: 12, shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.1, shadowRadius: 4, elevation: 2, borderLeftWidth: 5 },
    cardOwe: { borderLeftColor: '#D32F2F' },
    cardReceivable: { borderLeftColor: '#2196F3' },

    cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
    contactName: { fontSize: 18, fontWeight: 'bold', color: '#333' },
    amountText: { fontSize: 18, fontWeight: 'bold', color: '#333' },
    paidInfo: { fontSize: 12, color: '#888', marginBottom: 6 },
    note: { fontSize: 14, color: '#666', marginBottom: 8, fontStyle: 'italic' },
    cardFooter: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 8 },
    date: { fontSize: 12, color: '#999' },
    footerButtons: { flexDirection: 'row', gap: 8 },
    payButton: { backgroundColor: '#e3f2fd', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 6 },
    payButtonText: { fontSize: 12, fontWeight: '600', color: '#1976D2' },
    settleButton: { backgroundColor: '#eee', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 6 },
    settleButtonText: { fontSize: 12, fontWeight: '600', color: '#555' },
    paymentInfo: { fontSize: 14, color: '#555', textAlign: 'center', marginBottom: 12 },

    emptyState: { alignItems: 'center', marginTop: 50 },
    emptyText: { color: '#999', fontSize: 16 },

    // FAB
    fab: { position: 'absolute', bottom: 24, right: 24, width: 56, height: 56, borderRadius: 28, backgroundColor: '#1e293b', justifyContent: 'center', alignItems: 'center', elevation: 6 },
    fabText: { color: '#fff', fontSize: 32, marginTop: -4 },

    // Modal
    modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', padding: 20 },
    modalContent: { backgroundColor: '#fff', borderRadius: 16, padding: 20 },
    modalTitle: { fontSize: 20, fontWeight: 'bold', textAlign: 'center', marginBottom: 20, color: '#333' },
    label: { fontSize: 14, color: '#666', marginBottom: 6, marginTop: 10 },
    input: { borderWidth: 1, borderColor: '#ddd', borderRadius: 8, padding: 10, fontSize: 16 },
    pickerWrapper: { borderWidth: 1, borderColor: '#ddd', borderRadius: 8, overflow: 'hidden', marginTop: 6 },

    modalButtons: { flexDirection: 'row', marginTop: 24, gap: 12 },
    cancelButton: { flex: 1, padding: 14, borderRadius: 8, backgroundColor: '#f1f5f9', alignItems: 'center' },
    cancelButtonText: { color: '#64748b', fontWeight: '600' },
    saveButton: { flex: 1, padding: 14, borderRadius: 8, backgroundColor: '#1e293b', alignItems: 'center' },
    saveButtonText: { color: '#fff', fontWeight: '600' },
    dateButton: { borderWidth: 1, borderColor: '#ddd', borderRadius: 8, padding: 12, alignItems: 'center', backgroundColor: '#f9f9f9', marginTop: 4 },
    dateButtonText: { fontSize: 13, color: '#333' }
});
