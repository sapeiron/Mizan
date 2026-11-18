import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, Modal, Pressable, ScrollView, ActivityIndicator } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { InstallmentService } from '../services/InstallmentService';
import { AccountService } from '../../accounts/services/AccountService';
import { Account, Installment, InstallmentPlanSummary } from '../types';
import { formatMoney, parseLocalDate, roundAmount, toLocalDateString } from '../../../core/utils/format';
import { useTheme } from '../../../core/theme/ThemeContext';
import { ThemeColors } from '../../../core/theme/colors';
import { AppAlert } from '../../../components/AppDialog';
import { AccountPicker } from '../../../components/AccountPicker';

interface Props {
    /** Plan to show; null hides the modal. */
    plan: InstallmentPlanSummary | null;
    onClose: () => void;
    /** Something was paid, reverted or deleted: the list must reload. */
    onChanged: () => void;
}

const formatDate = (date: string) => parseLocalDate(date).toLocaleDateString('tr-TR');

/** A card installment plan: pay the next installment(s), see and undo payments, delete. */
export function InstallmentPlanModal({ plan, onClose, onChanged }: Props) {
    const { colors } = useTheme();
    const insets = useSafeAreaInsets();
    const [installments, setInstallments] = useState<Installment[]>([]);
    const [sources, setSources] = useState<Account[]>([]);
    const [sourceId, setSourceId] = useState<string | null>(null);
    const [count, setCount] = useState(1);
    const [paying, setPaying] = useState(false);

    const load = async (planId: string) => {
        try {
            setInstallments(await InstallmentService.getInstallments(planId));
        } catch (error) {
            console.error('Failed to load installments', error);
        }
    };

    useEffect(() => {
        if (!plan) return;
        setCount(1);
        setSourceId(null);
        load(plan.id);
        // Paid from a bank or cash account in the card's currency
        AccountService.getAccounts()
            .then(all => setSources(all.filter(a => a.type !== 'CREDIT_CARD' && a.currency_code === plan.currency_code)))
            .catch(error => console.error('Failed to load accounts', error));
    }, [plan]);

    const today = toLocalDateString(new Date());
    const unpaid = installments.filter(i => i.paid_at === null);
    const selected = unpaid.slice(0, count);
    const selectedTotal = roundAmount(selected.reduce((sum, i) => sum + i.amount, 0), 'TRY');
    const money = (value: number) => formatMoney(value, plan?.currency_code ?? 'TRY');

    const handlePay = async () => {
        if (!plan || selected.length === 0) return;
        try {
            setPaying(true);
            await InstallmentService.payInstallments(plan.id, selected.length, sourceId, today);
            setCount(1);
            await load(plan.id);
            onChanged();
        } catch (error: any) {
            AppAlert.alert('Ödenemedi', error?.message || 'Taksit ödenirken bir hata oluştu.', undefined, 'error');
        } finally {
            setPaying(false);
        }
    };

    const runAndReload = async (action: () => Promise<void>) => {
        if (!plan) return;
        try {
            await action();
            await load(plan.id);
            onChanged();
        } catch (e) {
            AppAlert.alert('Güncellenemedi', 'Kayıt güncellenirken bir hata oluştu.', undefined, 'error');
        }
    };

    /** Row tap: undo a payment, or correct the paid-before-the-app state. */
    const handleRowPress = (inst: Installment) => {
        if (inst.transaction_id) {
            handleRevert(inst);
        } else if (inst.paid_at) {
            AppAlert.alert(
                'Ödenmedi olarak işaretle',
                `${inst.installment_no}. taksit (${money(inst.amount)}) yeniden ödenmemiş olacak ve kart borcuna eklenecek.`,
                [
                    { text: 'İptal', style: 'cancel' },
                    { text: 'İşaretle', onPress: () => runAndReload(() => InstallmentService.markUnpaid(inst.id)) },
                ],
                'warning'
            );
        } else {
            AppAlert.alert(
                `${inst.installment_no}. taksit`,
                `Bu taksiti uygulamayı kullanmaya başlamadan önce ödediyseniz "Önceden ödendi" deyin: gider yazılmaz, kart borcundan düşer. Şimdi ödüyorsanız yukarıdaki "Öde"yi kullanın.`,
                [
                    { text: 'İptal', style: 'cancel' },
                    { text: 'Önceden Ödendi', onPress: () => runAndReload(() => InstallmentService.markPaidBefore(inst.id)) },
                ],
                'info'
            );
        }
    };

    const handleRevert = (inst: Installment) => {
        if (!plan || !inst.transaction_id) return;
        const transactionId = inst.transaction_id;
        AppAlert.alert(
            'Ödemeyi geri al',
            `${inst.installment_no}. taksitin ${money(inst.amount)} tutarındaki gider kaydı silinecek ve taksit yeniden ödenmemiş olacak.`,
            [
                { text: 'İptal', style: 'cancel' },
                {
                    text: 'Geri Al',
                    style: 'destructive',
                    onPress: async () => {
                        try {
                            await InstallmentService.revertPayment(transactionId);
                            await load(plan.id);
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
        if (!plan) return;
        AppAlert.alert(
            'Taksit planını sil',
            `"${plan.description}" planı silinecek. Ödenmemiş taksitler kart borcundan düşer, bu plan için yaptığınız ödemelerin gider kayıtları da silinir.`,
            [
                { text: 'İptal', style: 'cancel' },
                {
                    text: 'Sil',
                    style: 'destructive',
                    onPress: async () => {
                        try {
                            await InstallmentService.deletePlan(plan.id);
                            onChanged();
                            onClose();
                        } catch (e) {
                            AppAlert.alert('Silinemedi', 'Plan silinirken bir hata oluştu.', undefined, 'error');
                        }
                    },
                },
            ],
            'warning'
        );
    };

    const styles = createStyles(colors);
    const single = plan?.installment_count === 1;
    const range =
        selected.length === 0
            ? ''
            : selected.length === 1
                ? `${selected[0].installment_no}. taksit`
                : `${selected[0].installment_no}–${selected[selected.length - 1].installment_no}. taksitler`;

    return (
        <Modal visible={plan !== null} animationType="slide" onRequestClose={onClose}>
            <View style={[styles.container, { paddingTop: insets.top }]}>
                <View style={styles.header}>
                    <Pressable onPress={onClose} style={styles.headerButton} accessibilityLabel="Kapat" hitSlop={4}>
                        <Ionicons name="close" size={24} color={colors.text} />
                    </Pressable>
                    <Text style={styles.headerTitle} numberOfLines={1}>{plan?.description ?? ''}</Text>
                    <View style={styles.headerButton} />
                </View>

                {plan && (
                    <ScrollView contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 24 }]}>
                        <Text style={styles.meta}>
                            {plan.account_name ?? 'Kart'} · toplam {money(plan.total_amount)} · {plan.installment_count} taksit
                        </Text>

                        {unpaid.length > 0 ? (
                            <View style={styles.payCard}>
                                <Text style={styles.sectionTitle}>{single ? 'Öde' : 'Taksit Öde'}</Text>

                                <View style={styles.stepperRow}>
                                    <Pressable
                                        onPress={() => setCount(c => Math.max(1, c - 1))}
                                        disabled={count <= 1}
                                        style={[styles.stepButton, count <= 1 && styles.disabled]}
                                        accessibilityLabel="Bir taksit azalt"
                                    >
                                        <Ionicons name="remove" size={22} color={colors.text} />
                                    </Pressable>
                                    <View style={styles.stepValue}>
                                        <Text style={styles.stepRange}>{range}</Text>
                                        <Text style={styles.stepAmount}>{money(selectedTotal)}</Text>
                                    </View>
                                    <Pressable
                                        onPress={() => setCount(c => Math.min(unpaid.length, c + 1))}
                                        disabled={count >= unpaid.length}
                                        style={[styles.stepButton, count >= unpaid.length && styles.disabled]}
                                        accessibilityLabel="Bir taksit artır"
                                    >
                                        <Ionicons name="add" size={22} color={colors.text} />
                                    </Pressable>
                                </View>

                                {sources.length > 0 && (
                                    <>
                                        <Text style={styles.label}>Hangi hesaptan?</Text>
                                        <AccountPicker
                                            accounts={sources}
                                            value={sourceId}
                                            noneLabel="Hesapsız"
                                            onChange={account => setSourceId(account?.id ?? null)}
                                        />
                                    </>
                                )}

                                <Text style={styles.hint}>
                                    Bugünün tarihiyle gider kaydı oluşur ve kart borcundan düşer. Kart ekstresini bankadan karta transferle öderken bu tutarı transfere dahil etmeyin.
                                </Text>

                                <Pressable style={styles.payButton} onPress={handlePay} disabled={paying}>
                                    {paying ? (
                                        <ActivityIndicator color={colors.onPrimary} />
                                    ) : (
                                        <Text style={styles.payButtonText}>
                                            {single ? 'Öde' : selected.length > 1 ? `${selected.length} Taksit Öde` : 'Taksiti Öde'} · {money(selectedTotal)}
                                        </Text>
                                    )}
                                </Pressable>
                            </View>
                        ) : (
                            <View style={styles.doneBox}>
                                <Ionicons name="checkmark-circle" size={20} color={colors.income} />
                                <Text style={styles.doneText}>Tüm taksitler ödendi.</Text>
                            </View>
                        )}

                        <Text style={[styles.sectionTitle, styles.listTitle]}>{single ? 'Ödeme' : 'Taksitler'}</Text>
                        <View style={styles.listCard}>
                            {installments.map((inst, index) => {
                                const paid = inst.paid_at !== null;
                                const overdue = !paid && inst.due_date < today;
                                const status = paid
                                    ? inst.transaction_id
                                        ? `Ödendi ${formatDate(inst.paid_at!)} · ${inst.account_name ?? 'Hesapsız'}`
                                        : 'Önceden ödendi'
                                    : overdue
                                        ? 'Gecikti'
                                        : 'Bekliyor';
                                return (
                                    <Pressable
                                        key={inst.id}
                                        onPress={() => handleRowPress(inst)}
                                        android_ripple={{ color: colors.surfaceMuted }}
                                        style={[styles.row, index > 0 && styles.rowDivider]}
                                        accessibilityHint={inst.transaction_id ? 'Ödemeyi geri almak için dokunun' : 'Ödendi durumunu değiştirmek için dokunun'}
                                    >
                                        <Ionicons
                                            name={paid ? 'checkmark-circle' : overdue ? 'alert-circle' : 'ellipse-outline'}
                                            size={20}
                                            color={paid ? colors.income : overdue ? colors.expense : colors.textTertiary}
                                        />
                                        <View style={styles.rowText}>
                                            <Text style={styles.rowTitle}>
                                                {inst.installment_no}. taksit · {formatDate(inst.due_date)}
                                            </Text>
                                            <Text style={[styles.rowMeta, overdue && { color: colors.expense }]}>{status}</Text>
                                        </View>
                                        <Text style={[styles.rowAmount, paid && styles.rowAmountPaid]}>{money(inst.amount)}</Text>
                                    </Pressable>
                                );
                            })}
                        </View>
                        {installments.length > 0 && (
                            <Text style={styles.hint}>Bir taksite dokunarak ödemeyi geri alabilir veya uygulamadan önce ödediğiniz taksitleri "Önceden ödendi" yapabilirsiniz.</Text>
                        )}

                        <Pressable style={styles.deleteButton} onPress={handleDelete} hitSlop={4}>
                            <Ionicons name="trash-outline" size={16} color={colors.error} />
                            <Text style={styles.deleteText}>Planı Sil</Text>
                        </Pressable>
                    </ScrollView>
                )}
            </View>
        </Modal>
    );
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 8,
        paddingVertical: 4,
        backgroundColor: colors.surface,
        borderBottomWidth: 1,
        borderBottomColor: colors.border,
    },
    headerButton: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
    headerTitle: { flex: 1, textAlign: 'center', fontSize: 18, fontWeight: '700', color: colors.text },
    content: { padding: 16 },
    meta: { fontSize: 13, color: colors.textSecondary, marginBottom: 16, textAlign: 'center' },
    sectionTitle: { fontSize: 17, fontWeight: '700', color: colors.text },
    listTitle: { marginTop: 24, marginBottom: 10, marginLeft: 4 },
    payCard: {
        backgroundColor: colors.surface,
        borderRadius: 16,
        padding: 16,
        borderWidth: 1,
        borderColor: colors.border,
    },
    stepperRow: { flexDirection: 'row', alignItems: 'center', marginTop: 14, gap: 12 },
    stepButton: {
        width: 48,
        height: 48,
        borderRadius: 24,
        backgroundColor: colors.surfaceMuted,
        alignItems: 'center',
        justifyContent: 'center',
    },
    disabled: { opacity: 0.4 },
    stepValue: { flex: 1, alignItems: 'center' },
    stepRange: { fontSize: 14, color: colors.textSecondary },
    stepAmount: { fontSize: 24, fontWeight: '800', color: colors.text, marginTop: 2, fontVariant: ['tabular-nums'] },
    label: { fontSize: 14, marginTop: 16, marginBottom: 6, color: colors.textSecondary },
    hint: { fontSize: 12, color: colors.textTertiary, marginTop: 10, lineHeight: 17 },
    payButton: {
        minHeight: 50,
        borderRadius: 12,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: colors.primary,
        marginTop: 16,
    },
    payButtonText: { color: colors.onPrimary, fontSize: 16, fontWeight: '700' },
    doneBox: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        backgroundColor: colors.surface,
        borderRadius: 16,
        padding: 16,
        borderWidth: 1,
        borderColor: colors.border,
    },
    doneText: { fontSize: 15, fontWeight: '600', color: colors.text },
    listCard: {
        backgroundColor: colors.surface,
        borderRadius: 16,
        borderWidth: 1,
        borderColor: colors.border,
        overflow: 'hidden',
    },
    row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, paddingHorizontal: 14, paddingVertical: 8 },
    rowDivider: { borderTopWidth: 1, borderTopColor: colors.divider },
    rowText: { flex: 1 },
    rowTitle: { fontSize: 14, fontWeight: '600', color: colors.text },
    rowMeta: { fontSize: 12, color: colors.textTertiary, marginTop: 2 },
    rowAmount: { fontSize: 14, fontWeight: '700', color: colors.text, fontVariant: ['tabular-nums'] },
    rowAmountPaid: { color: colors.textSecondary },
    deleteButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, marginTop: 24, minHeight: 44 },
    deleteText: { color: colors.error, fontWeight: '600', fontSize: 14 },
});
