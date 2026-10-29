import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, Modal, Pressable, ScrollView } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { DebtsService } from '../services/DebtsService';
import { Debt, DebtPayment } from '../types';
import { formatMoney, parseLocalDate, roundAmount } from '../../../core/utils/format';
import { useTheme } from '../../../core/theme/ThemeContext';
import { ThemeColors } from '../../../core/theme/colors';
import { AppAlert } from '../../../components/AppDialog';

interface Props {
    /** Debt to show; null hides the modal. */
    debtId: string | null;
    onClose: () => void;
    /** A payment was reverted or the debt deleted: the list must reload. */
    onChanged: () => void;
}

/** Payment history of a debt: totals, each payment (tap = undo), delete when settled. */
export function DebtHistoryModal({ debtId, onClose, onChanged }: Props) {
    const { colors } = useTheme();
    const [debt, setDebt] = useState<Debt | null>(null);
    const [payments, setPayments] = useState<DebtPayment[]>([]);

    const load = async (id: string) => {
        try {
            const [d, p] = await Promise.all([DebtsService.getDebt(id), DebtsService.getPayments(id)]);
            setDebt(d);
            setPayments(p);
        } catch (error) {
            console.error('Failed to load debt history', error);
        }
    };

    useEffect(() => {
        if (debtId) load(debtId);
        else {
            setDebt(null);
            setPayments([]);
        }
    }, [debtId]);

    const money = (value: number) => (debt ? formatMoney(value, debt.currency_code, debt.gold_type) : '');
    const isOwe = debt?.type === 'OWE';

    const handleRevert = (payment: DebtPayment) => {
        if (!debt) return;
        AppAlert.alert(
            isOwe ? 'Ödemeyi geri al' : 'Tahsilatı geri al',
            `${money(payment.amount)} tutarındaki ${isOwe ? 'gider' : 'gelir'} kaydı silinecek ve tutar kalana geri eklenecek.`,
            [
                { text: 'İptal', style: 'cancel' },
                {
                    text: 'Geri Al',
                    style: 'destructive',
                    onPress: async () => {
                        try {
                            await DebtsService.revertPayment(payment.id);
                            await load(debt.id);
                            onChanged();
                        } catch (e) {
                            AppAlert.alert('Geri alınamadı', 'Kayıt güncellenirken bir hata oluştu.', undefined, 'error');
                        }
                    },
                },
            ],
            'warning'
        );
    };

    const handleDelete = () => {
        if (!debt) return;
        AppAlert.alert(
            'Kaydı sil',
            `"${debt.contact_name}" kaydı silinecek. ${isOwe ? 'Ödeme' : 'Tahsilat'} kayıtları İşlemler'de kalır.`,
            [
                { text: 'İptal', style: 'cancel' },
                {
                    text: 'Sil',
                    style: 'destructive',
                    onPress: async () => {
                        try {
                            await DebtsService.deleteDebt(debt.id);
                            onChanged();
                            onClose();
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
    const paid = debt ? roundAmount(debt.amount - debt.remaining_amount, debt.currency_code, debt.gold_type) : 0;
    const settled = debt?.is_settled === 1;

    return (
        <Modal animationType="fade" transparent visible={debtId !== null} onRequestClose={onClose}>
            <View style={styles.overlay}>
                <View style={styles.content}>
                    <View style={styles.header}>
                        <Text style={styles.title} numberOfLines={1}>{debt?.contact_name ?? ''}</Text>
                        <Pressable onPress={onClose} style={styles.closeButton} accessibilityLabel="Kapat" hitSlop={4}>
                            <Ionicons name="close" size={22} color={colors.text} />
                        </Pressable>
                    </View>

                    {debt && (
                        <>
                            <View style={styles.summary}>
                                <View style={styles.summaryItem}>
                                    <Text style={styles.summaryLabel}>Toplam</Text>
                                    <Text style={styles.summaryValue}>{money(debt.amount)}</Text>
                                </View>
                                <View style={styles.summaryItem}>
                                    <Text style={styles.summaryLabel}>{isOwe ? 'Ödenen' : 'Tahsil edilen'}</Text>
                                    <Text style={styles.summaryValue}>{money(paid)}</Text>
                                </View>
                                <View style={styles.summaryItem}>
                                    <Text style={styles.summaryLabel}>Kalan</Text>
                                    <Text style={styles.summaryValue}>{money(debt.remaining_amount)}</Text>
                                </View>
                            </View>
                            {settled && debt.settled_at && (
                                <Text style={styles.settledText}>
                                    {new Date(debt.settled_at).toLocaleDateString('tr-TR')} tarihinde kapandı.
                                </Text>
                            )}

                            <Text style={styles.sectionTitle}>{isOwe ? 'Ödemeler' : 'Tahsilatlar'}</Text>
                            <ScrollView style={styles.list}>
                                {payments.length === 0 ? (
                                    <Text style={styles.emptyText}>
                                        Kayıtlı {isOwe ? 'ödeme' : 'tahsilat'} yok. Bu özellikten önce kapatılan kayıtların geçmişi tutulmamış olabilir.
                                    </Text>
                                ) : (
                                    payments.map((p, index) => (
                                        <Pressable
                                            key={p.id}
                                            onPress={() => handleRevert(p)}
                                            android_ripple={{ color: colors.surfaceMuted }}
                                            style={[styles.row, index > 0 && styles.rowDivider]}
                                            accessibilityHint="Geri almak için dokunun"
                                        >
                                            <View style={styles.rowText}>
                                                <Text style={styles.rowDate}>{parseLocalDate(p.date).toLocaleDateString('tr-TR')}</Text>
                                                <Text style={styles.rowMeta}>{p.account_name ?? 'Hesapsız'}</Text>
                                            </View>
                                            <Text style={[styles.rowAmount, { color: isOwe ? colors.expense : colors.income }]}>
                                                {isOwe ? '−' : '+'}{money(p.amount)}
                                            </Text>
                                        </Pressable>
                                    ))
                                )}
                            </ScrollView>
                            {payments.length > 0 && <Text style={styles.hint}>Geri almak için bir kayda dokunun.</Text>}

                            {settled && (
                                <Pressable style={styles.deleteButton} onPress={handleDelete} hitSlop={4}>
                                    <Ionicons name="trash-outline" size={16} color={colors.error} />
                                    <Text style={styles.deleteText}>Kaydı Sil</Text>
                                </Pressable>
                            )}
                        </>
                    )}
                </View>
            </View>
        </Modal>
    );
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
    overlay: { flex: 1, backgroundColor: colors.overlay, justifyContent: 'center', padding: 20 },
    content: { backgroundColor: colors.surface, borderRadius: 20, padding: 20, borderWidth: 1, borderColor: colors.border, maxHeight: '85%' },
    header: { flexDirection: 'row', alignItems: 'center', marginBottom: 12 },
    title: { flex: 1, fontSize: 20, fontWeight: '700', color: colors.text },
    closeButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', marginRight: -10 },
    summary: { flexDirection: 'row', gap: 8 },
    summaryItem: { flex: 1, backgroundColor: colors.surfaceMuted, borderRadius: 12, padding: 10 },
    summaryLabel: { fontSize: 12, color: colors.textSecondary },
    summaryValue: { fontSize: 14, fontWeight: '700', color: colors.text, marginTop: 2, fontVariant: ['tabular-nums'] },
    settledText: { fontSize: 13, color: colors.income, marginTop: 10 },
    sectionTitle: { fontSize: 15, fontWeight: '700', color: colors.text, marginTop: 18, marginBottom: 6 },
    list: { flexGrow: 0 },
    emptyText: { fontSize: 13, color: colors.textTertiary, fontStyle: 'italic', paddingVertical: 8 },
    row: { flexDirection: 'row', alignItems: 'center', minHeight: 52, paddingVertical: 6 },
    rowDivider: { borderTopWidth: 1, borderTopColor: colors.divider },
    rowText: { flex: 1 },
    rowDate: { fontSize: 14, fontWeight: '600', color: colors.text },
    rowMeta: { fontSize: 12, color: colors.textTertiary, marginTop: 2 },
    rowAmount: { fontSize: 15, fontWeight: '700', fontVariant: ['tabular-nums'] },
    hint: { fontSize: 12, color: colors.textTertiary, marginTop: 6 },
    deleteButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, marginTop: 16, minHeight: 44 },
    deleteText: { color: colors.error, fontWeight: '600', fontSize: 14 },
});
