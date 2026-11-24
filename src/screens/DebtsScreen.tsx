import React, { useState, useCallback } from 'react';
import {
    View,
    Text,
    StyleSheet,
    FlatList,
    TextInput,
    ActivityIndicator,
    Modal,
    Platform
} from 'react-native';
import { Touchable } from '../components/Touchable';
import { useFocusEffect } from '@react-navigation/native';
import DateTimePicker, { DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { DebtsService } from '../features/transactions/services/DebtsService';
import { Debt, CurrencyCode, GoldType, DebtType } from '../features/transactions/types';
import { NotificationService } from '../core/services/NotificationService';
import { Ionicons } from '@expo/vector-icons';
import { AccountPicker } from '../components/AccountPicker';
import { InstallmentsPanel } from '../features/transactions/components/InstallmentsPanel';
import { DebtHistoryModal } from '../features/transactions/components/DebtHistoryModal';
import { TransactionForm } from '../features/transactions/components/TransactionForm';
import { AccountService } from '../features/accounts/services/AccountService';
import { Account } from '../features/transactions/types';
import { amountToInput, formatMoney, parseAmount } from '../core/utils/format';
import { pickDateTimeAndroid } from '../core/utils/pickDateTime';
import { useTheme } from '../core/theme/ThemeContext';
import { ThemeColors } from '../core/theme/colors';
import { SegmentedControl } from '../components/SegmentedControl';
import { AppAlert } from '../components/AppDialog';
import { CURRENCY_OPTIONS, GOLD_TYPE_OPTIONS } from '../features/transactions/options';

const formatDebtAmount = (value: number, debt: Debt) => formatMoney(value, debt.currency_code, debt.gold_type);

export default function DebtsScreen() {
    const { colors } = useTheme();
    // OWE (Borçlarım), RECEIVABLE (Alacaklarım) or INSTALLMENTS (card installment plans)
    const [activeTab, setActiveTab] = useState<DebtType | 'INSTALLMENTS'>('OWE');
    // Debt type that new debts get (the installments tab never adds debts)
    const debtTab: DebtType = activeTab === 'INSTALLMENTS' ? 'OWE' : activeTab;
    const [installmentFormVisible, setInstallmentFormVisible] = useState(false);
    const [installmentReloadKey, setInstallmentReloadKey] = useState(0);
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
    // Set while the modal is editing an existing debt
    const [editingDebt, setEditingDebt] = useState<Debt | null>(null);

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
    // Accounts in the debt's currency, and the one the money moves through
    const [paymentAccounts, setPaymentAccounts] = useState<Account[]>([]);
    const [paymentAccountId, setPaymentAccountId] = useState<string | null>(null);
    // Payment history modal and the closed (settled) records list
    const [historyDebtId, setHistoryDebtId] = useState<string | null>(null);
    const [settledDebts, setSettledDebts] = useState<Debt[]>([]);
    const [showSettled, setShowSettled] = useState(false);


    const fetchDebts = async () => {
        try {
            setLoading(true);
            // All types at once; the tab filters in memory for smooth switching
            const [allDebts, settled] = await Promise.all([DebtsService.getActiveDebts(), DebtsService.getSettledDebts()]);
            setDebts(allDebts);
            setSettledDebts(settled);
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
            return await NotificationService.schedulePaymentReminder(
                name,
                reminderDate,
                { screen: 'Debts', type: editingDebt?.type ?? debtTab }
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

            const data = {
                contact_name: contactName,
                amount: value,
                currency_code: currency,
                gold_type: currency === 'GOLD' ? goldType : null,
                type: editingDebt?.type ?? debtTab, // New debts follow the current tab
                note: note || undefined,
                due_date: dueDate?.toISOString(),
                reminder_date: reminderDate?.toISOString(),
                notification_id: notifId
            };

            if (editingDebt) {
                // Service keeps the paid part and cancels the old reminder
                await DebtsService.updateDebt(editingDebt.id, data);
                closeFormModal();
            } else {
                await DebtsService.addDebt(data);
                closeFormModal();
                AppAlert.alert('Kayıt eklendi', `${contactName} listeye eklendi.`, undefined, 'success');
            }
            fetchDebts();
        } catch (error: any) {
            AppAlert.alert(
                'Kaydedilemedi',
                editingDebt ? error?.message || 'Kayıt güncellenemedi.' : 'Kayıt eklenirken bir hata oluştu.',
                undefined,
                'error'
            );
        } finally {
            setSaving(false);
        }
    };

    const openAddModal = () => {
        resetForm();
        setModalVisible(true);
    };

    const startEdit = (debt: Debt) => {
        const reminder = debt.reminder_date ? new Date(debt.reminder_date) : null;
        setEditingDebt(debt);
        setContactName(debt.contact_name);
        setAmount(amountToInput(debt.amount));
        setCurrency(debt.currency_code);
        setGoldType(debt.gold_type ?? 'gram');
        setNote(debt.note ?? '');
        setDueDate(debt.due_date ? new Date(debt.due_date) : null);
        // A reminder that already fired is dropped, otherwise saving would be blocked
        setReminderDate(reminder && reminder.getTime() > Date.now() ? reminder : null);
        setModalVisible(true);
    };

    const closeFormModal = () => {
        setModalVisible(false);
        resetForm();
    };

    const handleDeleteDebt = () => {
        if (!editingDebt) return;
        const debt = editingDebt;
        AppAlert.alert(
            'Kaydı Sil',
            `"${debt.contact_name}" kaydı kalıcı olarak silinecek. Ödendiyse silmek yerine "${debt.type === 'OWE' ? 'Ödendi İşaretle' : 'Tahsil Et'}" kullanın.`,
            [
                { text: 'İptal', style: 'cancel' },
                {
                    text: 'Sil',
                    style: 'destructive',
                    onPress: async () => {
                        try {
                            await DebtsService.deleteDebt(debt.id);
                            closeFormModal();
                            fetchDebts();
                        } catch (e) {
                            AppAlert.alert('Silinemedi', 'Kayıt silinirken bir hata oluştu.', undefined, 'error');
                        }
                    },
                },
            ],
            'warning'
        );
    };

    /**
     * Opens the payment modal. With `full`, the amount is prefilled with the
     * remaining amount, which settles the debt (replaces the old confirm-only flow
     * so the account can be chosen).
     */
    const openPaymentModal = (debt: Debt, full = false) => {
        setSelectedDebt(debt);
        setPaymentAmount(full ? amountToInput(debt.remaining_amount) : '');
        setPaymentAccountId(null);
        setPaymentAccounts([]);
        setPaymentModalVisible(true);
        AccountService.getAccounts()
            // Not credit cards: card spending goes through the Kart tab (K12)
            .then(all => setPaymentAccounts(all.filter(a => a.currency_code === debt.currency_code && a.type !== 'CREDIT_CARD')))
            .catch(error => console.error('Failed to load accounts', error));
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
            await DebtsService.addPayment(selectedDebt.id, value, paymentAccountId);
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
        setEditingDebt(null);
    };

    // Filter displayed debts based on active tab
    const displayedDebts = debts.filter(d => d.type === activeTab);
    const displayedSettled = settledDebts.filter(d => d.type === activeTab);

    const openHistory = (debt: Debt) => {
        closeFormModal();
        setHistoryDebtId(debt.id);
    };

    const renderSettledFooter = () => {
        if (displayedSettled.length === 0) return null;
        return (
            <View style={styles.settledSection}>
                <Touchable
                    style={styles.settledToggle}
                    onPress={() => setShowSettled(v => !v)}
                    accessibilityState={{ expanded: showSettled }}
                >
                    <Text style={styles.settledToggleText}>Kapanan kayıtlar ({displayedSettled.length})</Text>
                    <Ionicons name={showSettled ? 'chevron-up' : 'chevron-down'} size={18} color={colors.textSecondary} />
                </Touchable>
                {showSettled &&
                    displayedSettled.map(item => (
                        <Touchable
                            key={item.id}
                            style={styles.settledRow}
                            onPress={() => setHistoryDebtId(item.id)}
                            accessibilityHint="Ödeme geçmişini açar"
                        >
                            <View style={styles.settledText}>
                                <Text style={styles.settledName} numberOfLines={1}>{item.contact_name}</Text>
                                <Text style={styles.date}>
                                    {item.settled_at ? new Date(item.settled_at).toLocaleDateString('tr-TR') + ' · ' : ''}
                                    {activeTab === 'OWE' ? 'ödendi' : 'tahsil edildi'}
                                </Text>
                            </View>
                            <Text style={styles.settledAmount}>{formatDebtAmount(item.amount, item)}</Text>
                            <Ionicons name="chevron-forward" size={16} color={colors.textTertiary} />
                        </Touchable>
                    ))}
            </View>
        );
    };

    const styles = createStyles(colors);
    const tabColor = activeTab === 'OWE' ? colors.owe : colors.receivable;

    const renderItem = ({ item }: { item: Debt }) => {
        const isPartiallyPaid = item.remaining_amount < item.amount;

        return (
            <Touchable
                style={[styles.card, { borderLeftColor: tabColor }]}
                onPress={() => startEdit(item)}
                accessibilityHint="Düzenlemek için dokunun"
            >
                <View style={styles.cardHeader}>
                    <Text style={styles.contactName}>{item.contact_name}</Text>
                    <Text style={styles.amountText}>{formatDebtAmount(item.remaining_amount, item)}</Text>
                </View>

                {isPartiallyPaid && (
                    <Touchable onPress={() => openHistory(item)} hitSlop={8} accessibilityHint="Ödeme geçmişini açar">
                        <Text style={styles.paidInfo}>
                            Toplam: {formatDebtAmount(item.amount, item)} · kalan gösteriliyor ·{' '}
                            <Text style={styles.historyLink}>Geçmiş</Text>
                        </Text>
                    </Touchable>
                )}

                {item.note && <Text style={styles.note}>{item.note}</Text>}

                <View style={styles.cardFooter}>
                    <Text style={styles.date}>{new Date(item.created_at).toLocaleDateString('tr-TR')}</Text>
                    <View style={styles.footerButtons}>
                        <Touchable
                            style={styles.payButton}
                            onPress={() => openPaymentModal(item)}
                        >
                            <Text style={styles.payButtonText}>Kısmi Öde</Text>
                        </Touchable>
                        <Touchable
                            style={styles.settleButton}
                            onPress={() => openPaymentModal(item, true)}
                        >
                            <Text style={styles.settleButtonText}>
                                {activeTab === 'OWE' ? 'Ödendi İşaretle' : 'Tahsil Et'}
                            </Text>
                        </Touchable>
                    </View>
                </View>
            </Touchable>
        );
    };

    return (
        <View style={styles.container}>
            {/* Tabs */}
            <View style={styles.tabContainer}>
                <Touchable
                    style={[styles.tab, activeTab === 'OWE' && { borderBottomColor: colors.owe }]}
                    onPress={() => setActiveTab('OWE')}
                >
                    <Text style={[styles.tabText, activeTab === 'OWE' && styles.activeTabText]}>Borçlarım</Text>
                </Touchable>

                <Touchable
                    style={[styles.tab, activeTab === 'RECEIVABLE' && { borderBottomColor: colors.receivable }]}
                    onPress={() => setActiveTab('RECEIVABLE')}
                >
                    <Text style={[styles.tabText, activeTab === 'RECEIVABLE' && styles.activeTabText]}>Alacaklarım</Text>
                </Touchable>

                <Touchable
                    style={[styles.tab, activeTab === 'INSTALLMENTS' && { borderBottomColor: colors.primary }]}
                    onPress={() => setActiveTab('INSTALLMENTS')}
                >
                    <Text style={[styles.tabText, activeTab === 'INSTALLMENTS' && styles.activeTabText]}>Kart</Text>
                </Touchable>
            </View>

            {/* List */}
            {activeTab === 'INSTALLMENTS' ? (
                <InstallmentsPanel reloadKey={installmentReloadKey} />
            ) : loading ? (
                <View style={styles.center}>
                    <ActivityIndicator size="large" color={colors.primary} />
                </View>
            ) : (
                <FlatList
                    data={displayedDebts}
                    renderItem={renderItem}
                    keyExtractor={item => item.id}
                    contentContainerStyle={styles.listContent}
                    ListFooterComponent={renderSettledFooter}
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
            <Touchable
                style={styles.fab}
                onPress={activeTab === 'INSTALLMENTS' ? () => setInstallmentFormVisible(true) : openAddModal}
                accessibilityLabel={activeTab === 'INSTALLMENTS' ? 'Kart harcaması ekle' : 'Kayıt ekle'}
            >
                <Text style={styles.fabText}>+</Text>
            </Touchable>

            {/* Card installment purchase (same form as İşlemler, preset to installments) */}
            <TransactionForm
                visible={installmentFormVisible}
                initialType="EXPENSE"
                presetInstallment
                editing={null}
                onClose={() => setInstallmentFormVisible(false)}
                onSaved={() => {
                    setInstallmentFormVisible(false);
                    setInstallmentReloadKey(k => k + 1);
                }}
            />

            {/* Add / Edit Modal */}
            <Modal
                animationType="slide"
                transparent={true}
                visible={modalVisible}
                onRequestClose={closeFormModal}
            >
                <View style={styles.modalOverlay}>
                    <View style={styles.modalContent}>
                        <Text style={styles.modalTitle}>
                            {(editingDebt?.type ?? activeTab) === 'OWE'
                                ? (editingDebt ? 'Borcu Düzenle' : 'Borç Ekle')
                                : (editingDebt ? 'Alacağı Düzenle' : 'Alacak Ekle')}
                        </Text>
                        {editingDebt && editingDebt.remaining_amount < editingDebt.amount && (
                            <Text style={styles.paymentInfo}>
                                Ödenen kısım korunur; kalan tutar yeni toplama göre hesaplanır.
                            </Text>
                        )}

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
                                <Touchable
                                    style={styles.dateButton}
                                    onPress={() => setShowDuePicker(true)}
                                >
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

                            <View style={{ flex: 1 }}>
                                <Text style={styles.label}>Hatırlatma</Text>
                                <Touchable
                                    style={styles.dateButton}
                                    onPress={openReminderPicker}
                                >
                                    <Text style={styles.dateButtonText}>
                                        {reminderDate ? reminderDate.toLocaleDateString('tr-TR') + ' ' + reminderDate.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' }) : 'Yok'}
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

                        <Text style={styles.label}>Not (Opsiyonel)</Text>
                        <TextInput
                            style={styles.input}
                            value={note}
                            onChangeText={setNote}
                            placeholder="..."
                            placeholderTextColor={colors.textTertiary}
                        />

                        <View style={styles.modalButtons}>
                            <Touchable style={styles.cancelButton} onPress={closeFormModal}>
                                <Text style={styles.cancelButtonText}>İptal</Text>
                            </Touchable>
                            <Touchable style={styles.saveButton} onPress={handleSave} disabled={saving}>
                                {saving ? <ActivityIndicator color={colors.onPrimary} /> : <Text style={styles.saveButtonText}>{editingDebt ? 'Güncelle' : 'Kaydet'}</Text>}
                            </Touchable>
                        </View>

                        {editingDebt && editingDebt.remaining_amount < editingDebt.amount && (
                            <Touchable style={styles.deleteDebtButton} onPress={() => openHistory(editingDebt)}>
                                <Ionicons name="time-outline" size={16} color={colors.primary} />
                                <Text style={[styles.deleteDebtText, { color: colors.primary }]}>Ödeme Geçmişi</Text>
                            </Touchable>
                        )}

                        {editingDebt && (
                            <Touchable style={styles.deleteDebtButton} onPress={handleDeleteDebt}>
                                <Ionicons name="trash-outline" size={16} color={colors.error} />
                                <Text style={styles.deleteDebtText}>Kaydı Sil</Text>
                            </Touchable>
                        )}
                    </View>
                </View>
            </Modal>

            <DebtHistoryModal
                debtId={historyDebtId}
                onClose={() => setHistoryDebtId(null)}
                onChanged={fetchDebts}
            />

            {/* Partial Payment Modal */}
            <Modal
                animationType="fade"
                transparent={true}
                visible={paymentModalVisible}
                onRequestClose={() => setPaymentModalVisible(false)}
            >
                <View style={styles.modalOverlay}>
                    <View style={styles.modalContent}>
                        <Text style={styles.modalTitle}>
                            {selectedDebt?.type === 'RECEIVABLE' ? 'Tahsilat Al' : 'Ödeme Yap'}
                        </Text>

                        {selectedDebt && (
                            <>
                                <Text style={styles.paymentInfo}>
                                    {selectedDebt.contact_name} · Kalan: {formatDebtAmount(selectedDebt.remaining_amount, selectedDebt)}
                                </Text>
                                <Text style={styles.paymentHint}>
                                    Tutar otomatik olarak {selectedDebt.type === 'OWE' ? 'gider' : 'gelir'} kaydına da işlenir. Kalanın tamamı girilirse kayıt kapanır.
                                </Text>
                            </>
                        )}

                        {paymentAccounts.length > 0 && (
                            <>
                                <Text style={styles.label}>
                                    {selectedDebt?.type === 'RECEIVABLE' ? 'Hangi hesaba?' : 'Hangi hesaptan?'}
                                </Text>
                                <AccountPicker
                                    accounts={paymentAccounts}
                                    value={paymentAccountId}
                                    noneLabel="Hesapsız"
                                    onChange={account => setPaymentAccountId(account?.id ?? null)}
                                />
                            </>
                        )}

                        <Text style={styles.label}>Tutar</Text>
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
                            <Touchable style={styles.cancelButton} onPress={() => setPaymentModalVisible(false)}>
                                <Text style={styles.cancelButtonText}>İptal</Text>
                            </Touchable>
                            <Touchable style={styles.saveButton} onPress={handlePartialPayment} disabled={payingLoading}>
                                {payingLoading ? <ActivityIndicator color={colors.onPrimary} /> : <Text style={styles.saveButtonText}>{selectedDebt?.type === 'RECEIVABLE' ? 'Tahsil Et' : 'Öde'}</Text>}
                            </Touchable>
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
    payButton: { backgroundColor: colors.receivable + '1F', paddingHorizontal: 12, minHeight: 44, justifyContent: 'center', borderRadius: 8 },
    payButtonText: { fontSize: 12, fontWeight: '600', color: colors.receivable },
    settleButton: { backgroundColor: colors.surfaceMuted, paddingHorizontal: 12, minHeight: 44, justifyContent: 'center', borderRadius: 8 },
    settleButtonText: { fontSize: 12, fontWeight: '600', color: colors.textSecondary },
    paymentInfo: { fontSize: 14, color: colors.textSecondary, textAlign: 'center', marginBottom: 12 },
    paymentHint: { fontSize: 12, color: colors.textTertiary, textAlign: 'center', marginTop: -6, marginBottom: 8 },

    historyLink: { color: colors.primary, fontWeight: '600' },
    settledSection: { marginTop: 8 },
    settledToggle: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 44, paddingHorizontal: 4 },
    settledToggleText: { fontSize: 15, fontWeight: '600', color: colors.textSecondary },
    settledRow: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: colors.surface, borderRadius: 12, borderWidth: 1, borderColor: colors.border, paddingHorizontal: 14, minHeight: 56, marginTop: 8 },
    settledText: { flex: 1 },
    settledName: { fontSize: 15, fontWeight: '600', color: colors.textSecondary },
    settledAmount: { fontSize: 14, fontWeight: '600', color: colors.textSecondary, fontVariant: ['tabular-nums'] },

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
    dateButtonText: { fontSize: 13, color: colors.text },
    clearButton: { position: 'absolute', right: 8, top: 0, bottom: 0, justifyContent: 'center' },
    deleteDebtButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, marginTop: 16, minHeight: 44 },
    deleteDebtText: { color: colors.error, fontWeight: '600', fontSize: 14 }
});
