import React, { useEffect, useState } from 'react';
import {
    View,
    Text,
    TextInput,
    TouchableOpacity,
    Pressable,
    StyleSheet,
    ActivityIndicator,
    ScrollView,
    Modal,
    Platform,
} from 'react-native';
import DateTimePicker, { DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { InvestmentService } from '../services/InvestmentService';
import { ASSET_ORDER, INVESTMENT_ASSETS, formatQuantity } from '../investmentAssets';
import { Account, Holding, InvestmentAsset, InvestmentSide, Rate } from '../../transactions/types';
import { amountToInput, formatMoney, parseAmount, roundAmount, toLocalDateString } from '../../../core/utils/format';
import { useTheme } from '../../../core/theme/ThemeContext';
import { ThemeColors, readableTextOn } from '../../../core/theme/colors';
import { SegmentedControl, SegmentOption } from '../../../components/SegmentedControl';
import { AccountPicker } from '../../../components/AccountPicker';
import { AppAlert } from '../../../components/AppDialog';

const SIDE_OPTIONS: SegmentOption<InvestmentSide>[] = [
    { label: 'Al', value: 'BUY' },
    { label: 'Sat', value: 'SELL' },
];

interface Props {
    visible: boolean;
    rates: Partial<Record<InvestmentAsset, Rate>>;
    holdings: Holding[];
    /** TRY accounts the money can come from / go to. */
    accounts: Account[];
    initialAsset?: InvestmentAsset;
    initialSide?: InvestmentSide;
    onClose: () => void;
    onSaved: () => void;
}

export function InvestmentForm({ visible, rates, holdings, accounts, initialAsset, initialSide, onClose, onSaved }: Props) {
    const { colors } = useTheme();
    const insets = useSafeAreaInsets();

    const [side, setSide] = useState<InvestmentSide>('BUY');
    const [asset, setAsset] = useState<InvestmentAsset>('GOLD_GRAM');
    const [quantity, setQuantity] = useState('');
    const [unitPrice, setUnitPrice] = useState('');
    const [accountId, setAccountId] = useState<string | null>(null);
    const [date, setDate] = useState<Date>(new Date());
    const [showDatePicker, setShowDatePicker] = useState(false);
    const [note, setNote] = useState('');
    const [saving, setSaving] = useState(false);

    // Reset each time it opens
    useEffect(() => {
        if (!visible) return;
        setSide(initialSide ?? 'BUY');
        setAsset(initialAsset ?? 'GOLD_GRAM');
        setQuantity('');
        setAccountId(null);
        setDate(new Date());
        setNote('');
    }, [visible, initialAsset, initialSide]);

    // Suggest the market price: you buy at "satış", you sell at "alış"
    useEffect(() => {
        if (!visible) return;
        const rate = rates[asset];
        setUnitPrice(rate ? amountToInput(side === 'BUY' ? rate.selling : rate.buying) : '');
    }, [visible, asset, side, rates]);

    const meta = INVESTMENT_ASSETS[asset];
    const held = holdings.find(h => h.asset === asset)?.quantity ?? 0;
    const qtyValue = parseAmount(quantity);
    const priceValue = parseAmount(unitPrice);
    const total = qtyValue !== null && priceValue !== null ? roundAmount(qtyValue * priceValue, 'TRY') : null;

    const handleSave = async () => {
        if (qtyValue === null) {
            AppAlert.alert('Geçersiz miktar', 'Lütfen sıfırdan büyük bir miktar giriniz.', undefined, 'warning');
            return;
        }
        if (meta.decimals === 0 && !Number.isInteger(qtyValue)) {
            AppAlert.alert('Geçersiz miktar', `${meta.label} adet olarak girilmeli.`, undefined, 'warning');
            return;
        }
        if (priceValue === null) {
            AppAlert.alert('Geçersiz fiyat', 'Lütfen birim fiyatı giriniz.', undefined, 'warning');
            return;
        }

        try {
            setSaving(true);
            await InvestmentService.addTransaction({
                asset,
                side,
                quantity: qtyValue,
                unit_price: priceValue,
                date: toLocalDateString(date),
                account_id: accountId,
                note: note.trim() || undefined,
            });
            onSaved();
        } catch (error: any) {
            AppAlert.alert('Kaydedilemedi', error?.message || 'İşlem kaydedilemedi.', undefined, 'error');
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
    const isBuy = side === 'BUY';
    const saveColor = isBuy ? colors.primary : colors.owe;

    return (
        <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
            <View style={[styles.container, { paddingTop: insets.top }]}>
                {/* Header */}
                <View style={styles.header}>
                    <TouchableOpacity onPress={onClose} style={styles.headerButton} accessibilityLabel="Kapat">
                        <Ionicons name="close" size={24} color={colors.text} />
                    </TouchableOpacity>
                    <Text style={styles.headerTitle}>{isBuy ? 'Yatırım Al' : 'Yatırım Sat'}</Text>
                    <View style={styles.headerButton} />
                </View>

                <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
                    <SegmentedControl
                        options={SIDE_OPTIONS}
                        value={side}
                        onChange={setSide}
                        activeColor={isBuy ? colors.primary : colors.owe}
                    />

                    <Text style={styles.label}>Varlık</Text>
                    <View style={styles.assetGrid}>
                        {ASSET_ORDER.map(key => {
                            const selected = key === asset;
                            const tint = INVESTMENT_ASSETS[key].group === 'Döviz' ? colors.income : colors.gold;
                            return (
                                <View key={key} style={styles.assetCell}>
                                    <Pressable
                                        onPress={() => setAsset(key)}
                                        android_ripple={{ color: colors.border }}
                                        accessibilityRole="radio"
                                        accessibilityState={{ selected }}
                                        style={[
                                            styles.assetChip,
                                            {
                                                backgroundColor: selected ? tint + '26' : colors.surface,
                                                borderColor: selected ? tint : colors.border,
                                            },
                                        ]}
                                    >
                                        <Ionicons name={INVESTMENT_ASSETS[key].icon} size={16} color={tint} />
                                        <Text style={styles.assetText} numberOfLines={1}>{INVESTMENT_ASSETS[key].label}</Text>
                                    </Pressable>
                                </View>
                            );
                        })}
                    </View>

                    <Text style={styles.label}>Miktar ({meta.unit})</Text>
                    <TextInput
                        style={styles.input}
                        keyboardType={meta.decimals === 0 ? 'number-pad' : 'numeric'}
                        value={quantity}
                        onChangeText={setQuantity}
                        placeholder="0"
                        placeholderTextColor={colors.textTertiary}
                    />
                    {!isBuy && <Text style={styles.hint}>Elinizde: {formatQuantity(held, asset)}</Text>}

                    <Text style={styles.label}>Birim Fiyat (₺ / {meta.unit})</Text>
                    <TextInput
                        style={styles.input}
                        keyboardType="numeric"
                        value={unitPrice}
                        onChangeText={setUnitPrice}
                        placeholder="0"
                        placeholderTextColor={colors.textTertiary}
                    />
                    <Text style={styles.hint}>
                        {rates[asset]
                            ? `Piyasa: alış ${formatMoney(rates[asset]!.buying, 'TRY')} · satış ${formatMoney(rates[asset]!.selling, 'TRY')}. Gerçekte ödediğiniz/aldığınız fiyatı girebilirsiniz.`
                            : 'Güncel fiyat yok; ödediğiniz/aldığınız fiyatı girin.'}
                    </Text>

                    {total !== null && (
                        <View style={styles.totalRow}>
                            <Text style={styles.totalLabel}>{isBuy ? 'Ödenecek' : 'Alınacak'}</Text>
                            <Text style={styles.totalValue}>{formatMoney(total, 'TRY')}</Text>
                        </View>
                    )}

                    {accounts.length > 0 && (
                        <>
                            <Text style={styles.label}>{isBuy ? 'Ödeme hangi hesaptan?' : 'Para hangi hesaba?'}</Text>
                            <AccountPicker
                                accounts={accounts}
                                value={accountId}
                                noneLabel="Hesapsız"
                                onChange={account => setAccountId(account?.id ?? null)}
                            />
                        </>
                    )}

                    <Text style={styles.label}>Tarih</Text>
                    <TouchableOpacity style={styles.dateButton} onPress={() => setShowDatePicker(true)}>
                        <Text style={styles.dateButtonText}>{date.toLocaleDateString('tr-TR')}</Text>
                    </TouchableOpacity>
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
                    <TouchableOpacity
                        style={[styles.saveButton, { backgroundColor: saveColor }]}
                        onPress={handleSave}
                        disabled={saving}
                    >
                        {saving ? (
                            <ActivityIndicator color={readableTextOn(saveColor)} />
                        ) : (
                            <Text style={[styles.saveButtonText, { color: readableTextOn(saveColor) }]}>
                                {isBuy ? 'Alımı Kaydet' : 'Satışı Kaydet'}
                            </Text>
                        )}
                    </TouchableOpacity>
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
    hint: { fontSize: 12, color: colors.textTertiary, marginTop: 6, lineHeight: 17 },
    input: {
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: colors.surface,
        color: colors.text,
        borderRadius: 10,
        padding: 12,
        fontSize: 16,
    },
    // Same exact-percentage grid as CategoryPicker (gap would overflow)
    assetGrid: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -3 },
    assetCell: { width: '33.333%', padding: 3 },
    assetChip: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        minHeight: 44,
        paddingHorizontal: 10,
        borderRadius: 10,
        borderWidth: 1.5,
        overflow: 'hidden',
    },
    assetText: { flexShrink: 1, fontSize: 13, fontWeight: '600', color: colors.text },
    totalRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginTop: 16,
        padding: 14,
        borderRadius: 12,
        backgroundColor: colors.surfaceMuted,
    },
    totalLabel: { fontSize: 14, color: colors.textSecondary },
    totalValue: { fontSize: 18, fontWeight: '800', color: colors.text, fontVariant: ['tabular-nums'] },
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
    saveButton: { minHeight: 50, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
    saveButtonText: { color: colors.onPrimary, fontSize: 16, fontWeight: '700' },
});
