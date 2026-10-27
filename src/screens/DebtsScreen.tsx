import React, { useState, useCallback } from 'react';
import {
    View,
    Text,
    StyleSheet,
    FlatList,
    TouchableOpacity,
    TextInput,
    ActivityIndicator,
    Modal,
    Platform
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import DateTimePicker, { DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { DebtsService } from '../features/transactions/services/DebtsService';
import { Debt, CurrencyCode, GoldType, DebtType } from '../features/transactions/types';
import { NotificationService } from '../core/services/NotificationService';
import { parseAmount } from '../core/utils/format';
import { pickDateTimeAndroid } from '../core/utils/pickDateTime';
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

export default function DebtsScreen() {
    const { colors } = useTheme();
    const [activeTab, setActiveTab] = useState<DebtType>('OWE'); // OWE (Borçlarım) or RECEIVABLE (Alacaklarım)
    const [debts, setDebts] = useState<Debt[]>([]);
    const [loading, setLoading] = useState(false);
    const [modalVisible, setModalVisible] = useState(false);

    // Form State
    const [contactName, setContactName] = useState('');
    const [amount, setAmount] = useState('');
    const [currency, setCurrency] = useState<CurrencyCode>('TRY');
    const [goldType, setGoldType] = useState<GoldType>('gram');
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
            AppAlert.alert('Hata', 'Borçlar yüklenemedi.', undefined, 'error');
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

    // Inline datetime picker is iOS-only; Android uses two native dialogs
    const openReminderPicker = async () => {
        if (Platform.OS !== 'android') {
            setShowReminderPicker(true);
            return;
        }
        const picked = await pickDateTimeAndroid(reminderDate || new Date(), new Date());
        if (picked) setReminderDate(picked);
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
            AppAlert.alert('Eksik bilgi', 'Lütfen isim ve tutar giriniz.', undefined, 'warning');
            return;
        }

        const value = parseAmount(amount);
        if (value === null) {
            AppAlert.alert('Geçersiz tutar', 'Lütfen sıfırdan büyük bir tutar giriniz.', undefined, 'warning');
            return;
        }

        if (reminderDate && reminderDate.getTime() <= Date.now()) {
            AppAlert.alert('Geçersiz hatırlatma', 'Hatırlatma zamanı ileri bir tarih ve saat olmalı.', undefined, 'warning');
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

            setModalVisible(false);
            resetForm();
            fetchDebts();
            AppAlert.alert('Kayıt eklendi', `${contactName} listeye eklendi.`, undefined, 'success');
        } catch (error) {
            AppAlert.alert('Kaydedilemedi', 'Kayıt eklenirken bir hata oluştu.', undefined, 'error');
        } finally {
            setSaving(false);
        }
    };

    const handleSettle = async (id: string, name: string) => {
        AppAlert.alert(
            activeTab === 'OWE' ? 'Ödendi olarak işaretle' : 'Tahsil edildi olarak işaretle',
            `"${name}" kaydı tamamlanmış sayılacak ve listeden kalkacak.`,
            [
                { text: 'İptal', style: 'cancel' },
                {
                    text: 'Tamamla',
                    onPress: async () => {
                        try {
                            await DebtsService.settleDebt(id);
                            fetchDebts();
                        } catch (e) {
                            AppAlert.alert('Hata', 'İşlem başarısız oldu.', undefined, 'error');
                        }
                    }
                }
            ],
            'info'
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
            AppAlert.alert('Geçersiz tutar', 'Lütfen sıfırdan büyük bir tutar giriniz.', undefined, 'warning');
            return;
        }
        if (value > selectedDebt.remaining_amount) {
            AppAlert.alert('Tutar çok yüksek', 'Ödeme tutarı kalan borçtan büyük olamaz.', undefined, 'warning');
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
            AppAlert.alert('Hata', e?.message || 'Ödeme kaydedilemedi.', undefined, 'error');
        } finally {
            setPayingLoading(false);
        }
    };

    const resetForm = () => {
        setContactName('');
        setAmount('');
        setCurrency('TRY');
        setGoldType('gram');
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

    const styles = createStyles(colors);
    const tabColor = activeTab === 'OWE' ? colors.owe : colors.receivable;

    const renderItem = ({ item }: { item: Debt }) => {
        const isPartiallyPaid = item.remaining_amount < item.amount;

        return (
            <View style={[styles.card, { borderLeftColor: tabColor }]}>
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
                    style={[styles.tab, activeTab === 'OWE' && { borderBottomColor: colors.owe }]}
                    onPress={() => setActiveTab('OWE')}
                >
                    <Text style={[styles.tabText, activeTab === 'OWE' && styles.activeTabText]}>Borçlarım</Text>
                </TouchableOpacity>

                <TouchableOpacity
                    style={[styles.tab, activeTab === 'RECEIVABLE' && { borderBottomColor: colors.receivable }]}
                    onPress={() => setActiveTab('RECEIVABLE')}
                >
                    <Text style={[styles.tabText, activeTab === 'RECEIVABLE' && styles.activeTabText]}>Alacaklarım</Text>
                </TouchableOpacity>
            </View>

            {/* List */}
            {loading ? (
                <View style={styles.center}>
                    <ActivityIndicator size="large" color={colors.primary} />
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
                        <TextInput
                            style={styles.input}
                            value={contactName}
                            onChangeText={setContactName}
                            placeholder="Örn: Ahmet Yılmaz"
                            placeholderTextColor={colors.textTertiary}
                        />

                        <Text style={styles.label}>Tutar</Text>
                        <TextInput
                            style={styles.input}
                            value={amount}
                            onChangeText={setAmount}
                            keyboardType="numeric"
                            placeholder="0"
                            placeholderTextColor={colors.textTertiary}
                        />

                        <Text style={styles.label}>Para Birimi</Text>
                        <SegmentedControl options={CURRENCY_OPTIONS} value={currency} onChange={setCurrency} />

                        {currency === 'GOLD' && (
                            <View style={{ marginTop: 8 }}>
                                <SegmentedControl
                                    options={GOLD_TYPE_OPTIONS}
                                    value={goldType}
                                    onChange={setGoldType}
                                    activeColor={colors.gold}
                                />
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
                                    onPress={openReminderPicker}
                                >
                                    <Text style={styles.dateButtonText}>
                                        {reminderDate ? reminderDate.toLocaleDateString('tr-TR') + ' ' + reminderDate.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' }) : 'Yok'}
                                    </Text>
                                </TouchableOpacity>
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

                        <Text style={styles.label}>Not (Opsiyonel)</Text>
                        <TextInput
                            style={styles.input}
                            value={note}
                            onChangeText={setNote}
                            placeholder="..."
                            placeholderTextColor={colors.textTertiary}
                        />

                        <View style={styles.modalButtons}>
                            <TouchableOpacity style={styles.cancelButton} onPress={() => setModalVisible(false)}>
                                <Text style={styles.cancelButtonText}>İptal</Text>
                            </TouchableOpacity>
                            <TouchableOpacity style={styles.saveButton} onPress={handleSave} disabled={saving}>
                                {saving ? <ActivityIndicator color={colors.onPrimary} /> : <Text style={styles.saveButtonText}>Kaydet</Text>}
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
                            placeholderTextColor={colors.textTertiary}
                            autoFocus
                        />

                        <View style={styles.modalButtons}>
                            <TouchableOpacity style={styles.cancelButton} onPress={() => setPaymentModalVisible(false)}>
                                <Text style={styles.cancelButtonText}>İptal</Text>
                            </TouchableOpacity>
                            <TouchableOpacity style={styles.saveButton} onPress={handlePartialPayment} disabled={payingLoading}>
                                {payingLoading ? <ActivityIndicator color={colors.onPrimary} /> : <Text style={styles.saveButtonText}>Öde</Text>}
                            </TouchableOpacity>
                        </View>
                    </View>
                </View>
            </Modal>
        </View>
    );
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },
    center: { flex: 1, justifyContent: 'center', alignItems: 'center' },

    // Tabs
    tabContainer: { flexDirection: 'row', backgroundColor: colors.surface, borderBottomWidth: 1, borderBottomColor: colors.border },
    tab: { flex: 1, paddingVertical: 16, alignItems: 'center', borderBottomWidth: 2, borderBottomColor: 'transparent' },
    tabText: { fontSize: 16, fontWeight: '600', color: colors.textTertiary },
    activeTabText: { color: colors.text },

    // List
    listContent: { padding: 16, paddingBottom: 80 },
    card: { backgroundColor: colors.surface, borderRadius: 12, padding: 16, marginBottom: 12, borderWidth: 1, borderColor: colors.border, borderLeftWidth: 5 },

    cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
    contactName: { fontSize: 18, fontWeight: 'bold', color: colors.text },
    amountText: { fontSize: 18, fontWeight: 'bold', color: colors.text },
    paidInfo: { fontSize: 12, color: colors.textTertiary, marginBottom: 6 },
    note: { fontSize: 14, color: colors.textSecondary, marginBottom: 8, fontStyle: 'italic' },
    cardFooter: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 8 },
    date: { fontSize: 12, color: colors.textTertiary },
    footerButtons: { flexDirection: 'row', gap: 8 },
    payButton: { backgroundColor: colors.receivable + '1F', paddingHorizontal: 12, paddingVertical: 8, borderRadius: 8 },
    payButtonText: { fontSize: 12, fontWeight: '600', color: colors.receivable },
    settleButton: { backgroundColor: colors.surfaceMuted, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 8 },
    settleButtonText: { fontSize: 12, fontWeight: '600', color: colors.textSecondary },
    paymentInfo: { fontSize: 14, color: colors.textSecondary, textAlign: 'center', marginBottom: 12 },

    emptyState: { alignItems: 'center', marginTop: 50 },
    emptyText: { color: colors.textTertiary, fontSize: 16 },

    // FAB
    fab: { position: 'absolute', bottom: 24, right: 24, width: 56, height: 56, borderRadius: 28, backgroundColor: colors.primary, justifyContent: 'center', alignItems: 'center', elevation: 6 },
    fabText: { color: colors.onPrimary, fontSize: 32, marginTop: -4 },

    // Modal
    modalOverlay: { flex: 1, backgroundColor: colors.overlay, justifyContent: 'center', padding: 20 },
    modalContent: { backgroundColor: colors.surface, borderRadius: 20, padding: 20, borderWidth: 1, borderColor: colors.border },
    modalTitle: { fontSize: 20, fontWeight: 'bold', textAlign: 'center', marginBottom: 20, color: colors.text },
    label: { fontSize: 14, color: colors.textSecondary, marginBottom: 6, marginTop: 10 },
    input: { borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surfaceMuted, color: colors.text, borderRadius: 10, padding: 12, fontSize: 16 },

    modalButtons: { flexDirection: 'row', marginTop: 24, gap: 12 },
    cancelButton: { flex: 1, padding: 14, borderRadius: 10, backgroundColor: colors.surfaceMuted, alignItems: 'center' },
    cancelButtonText: { color: colors.textSecondary, fontWeight: '600' },
    saveButton: { flex: 1, padding: 14, borderRadius: 10, backgroundColor: colors.primary, alignItems: 'center' },
    saveButtonText: { color: colors.onPrimary, fontWeight: '600' },
    dateButton: { borderWidth: 1, borderColor: colors.border, borderRadius: 10, padding: 12, alignItems: 'center', backgroundColor: colors.surfaceMuted, marginTop: 4 },
    dateButtonText: { fontSize: 13, color: colors.text }
});
