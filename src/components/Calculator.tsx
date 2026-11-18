import React, { useEffect, useState } from 'react';
import { Modal, View, Text, Pressable, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../core/theme/ThemeContext';
import { ThemeColors, readableTextOn } from '../core/theme/colors';
import { backspace, evaluate, pressKey, toExpression } from '../core/utils/calc';

interface OpenOptions {
    /** Starts the calculator with this number (e.g. the amount field's value). */
    initial?: number | null;
    /** Shows "Tutara Aktar": hands the result back (rounded to kuruş). */
    onUse?: (value: number) => void;
}

let openCalculator: ((options: OpenOptions) => void) | null = null;

/** Opens the app-wide calculator (CalculatorHost must be mounted). */
export const Calculator = {
    open: (options: OpenOptions = {}) => openCalculator?.(options),
};

const KEYS = [
    ['C', '⌫', '%', '÷'],
    ['7', '8', '9', '×'],
    ['4', '5', '6', '−'],
    ['1', '2', '3', '+'],
    ['00', '0', ',', '='],
];

const formatResult = (value: number) => value.toLocaleString('tr-TR', { maximumFractionDigits: 8 });

/** Bottom-sheet calculator. Mount once inside ThemeProvider. */
export function CalculatorHost() {
    const { colors } = useTheme();
    const insets = useSafeAreaInsets();
    const [options, setOptions] = useState<OpenOptions | null>(null);
    const [expr, setExpr] = useState('');

    useEffect(() => {
        openCalculator = opts => {
            setExpr(opts.initial ? toExpression(opts.initial) : '');
            setOptions(opts);
        };
        return () => {
            openCalculator = null;
        };
    }, []);

    const close = () => setOptions(null);
    const result = evaluate(expr);

    const handleKey = (key: string) => {
        if (key === 'C') setExpr('');
        else if (key === '⌫') setExpr(backspace(expr));
        else if (key === '=') {
            if (result !== null) setExpr(toExpression(result));
        } else if (key === '00') setExpr(pressKey(pressKey(expr, '0'), '0'));
        else setExpr(pressKey(expr, key));
    };

    const handleUse = () => {
        if (result === null || !options?.onUse) return;
        options.onUse(Math.round(Math.abs(result) * 100) / 100);
        close();
    };

    const styles = createStyles(colors);

    return (
        <Modal visible={options !== null} transparent animationType="slide" onRequestClose={close} statusBarTranslucent>
            <Pressable style={styles.backdrop} onPress={close} accessibilityLabel="Hesap makinesini kapat" />
            <View style={[styles.sheet, { paddingBottom: insets.bottom + 12 }]}>
                <View style={styles.header}>
                    <Text style={styles.title}>Hesap Makinesi</Text>
                    <Pressable onPress={close} style={styles.closeButton} accessibilityLabel="Kapat" hitSlop={4}>
                        <Ionicons name="close" size={22} color={colors.text} />
                    </Pressable>
                </View>

                <View style={styles.display}>
                    <Text style={styles.expression} numberOfLines={2}>{expr || '0'}</Text>
                    <Text style={styles.result} numberOfLines={1} adjustsFontSizeToFit>
                        {result !== null ? `= ${formatResult(result)}` : ' '}
                    </Text>
                </View>

                {KEYS.map(row => (
                    <View key={row.join('')} style={styles.row}>
                        {row.map(key => {
                            const isOp = ['÷', '×', '−', '+', '%'].includes(key);
                            const isEquals = key === '=';
                            const isAction = key === 'C' || key === '⌫';
                            const bg = isEquals ? colors.primary : isOp ? colors.primary + '22' : colors.surfaceMuted;
                            const fg = isEquals ? readableTextOn(colors.primary) : isOp ? colors.primary : isAction ? colors.expense : colors.text;
                            return (
                                <Pressable
                                    key={key}
                                    onPress={() => handleKey(key)}
                                    android_ripple={{ color: colors.border }}
                                    style={({ pressed }) => [styles.key, { backgroundColor: bg, opacity: pressed ? 0.8 : 1 }]}
                                    accessibilityLabel={key === '⌫' ? 'Sil' : key === 'C' ? 'Temizle' : key}
                                >
                                    {key === '⌫' ? (
                                        <Ionicons name="backspace-outline" size={24} color={fg} />
                                    ) : (
                                        <Text style={[styles.keyText, { color: fg }]}>{key}</Text>
                                    )}
                                </Pressable>
                            );
                        })}
                    </View>
                ))}

                {options?.onUse && (
                    <Pressable
                        onPress={handleUse}
                        disabled={result === null}
                        style={[styles.useButton, result === null && styles.disabled]}
                    >
                        <Text style={styles.useText}>Tutara Aktar</Text>
                    </Pressable>
                )}
            </View>
        </Modal>
    );
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
    backdrop: { flex: 1, backgroundColor: colors.overlay },
    sheet: {
        backgroundColor: colors.surface,
        borderTopLeftRadius: 24,
        borderTopRightRadius: 24,
        paddingHorizontal: 16,
        paddingTop: 8,
        borderWidth: 1,
        borderColor: colors.border,
    },
    header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 44 },
    title: { fontSize: 17, fontWeight: '700', color: colors.text },
    closeButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', marginRight: -10 },
    display: {
        backgroundColor: colors.background,
        borderRadius: 14,
        padding: 14,
        marginBottom: 12,
        alignItems: 'flex-end',
        minHeight: 96,
        justifyContent: 'flex-end',
    },
    expression: { fontSize: 20, color: colors.textSecondary, fontVariant: ['tabular-nums'] },
    result: { fontSize: 34, fontWeight: '800', color: colors.text, marginTop: 4, fontVariant: ['tabular-nums'] },
    row: { flexDirection: 'row', gap: 10, marginBottom: 10 },
    key: { flex: 1, height: 56, borderRadius: 14, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
    keyText: { fontSize: 22, fontWeight: '600' },
    useButton: {
        minHeight: 50,
        borderRadius: 12,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: colors.primary,
        marginTop: 2,
    },
    useText: { color: colors.onPrimary, fontSize: 16, fontWeight: '700' },
    disabled: { opacity: 0.4 },
});
