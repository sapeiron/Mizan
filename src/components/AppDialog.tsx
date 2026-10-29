import React, { useEffect, useState, ReactNode } from 'react';
import { Modal, View, Text, Pressable, StyleSheet, Alert } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../core/theme/ThemeContext';
import { ThemeColors, readableTextOn } from '../core/theme/colors';

export interface DialogButton {
    text: string;
    style?: 'default' | 'cancel' | 'destructive';
    onPress?: () => void;
}

export type DialogVariant = 'info' | 'success' | 'error' | 'warning';

interface DialogState {
    title: string;
    message?: string;
    buttons: DialogButton[];
    variant: DialogVariant;
}

let showDialog: ((state: DialogState) => void) | null = null;

/**
 * Drop-in replacement for Alert.alert that renders a themed dialog.
 * Falls back to the native Alert if AppDialogHost is not mounted.
 */
export const AppAlert = {
    alert: (title: string, message?: string, buttons?: DialogButton[], variant: DialogVariant = 'info') => {
        const finalButtons = buttons && buttons.length > 0 ? buttons : [{ text: 'Tamam' }];
        if (!showDialog) {
            Alert.alert(title, message, finalButtons);
            return;
        }
        showDialog({ title, message, buttons: finalButtons, variant });
    },
};

const VARIANT_ICONS: Record<DialogVariant, keyof typeof Ionicons.glyphMap> = {
    info: 'information-circle',
    success: 'checkmark-circle',
    error: 'close-circle',
    warning: 'alert-circle',
};

const variantColor = (variant: DialogVariant, colors: ThemeColors) =>
    ({ info: colors.info, success: colors.success, error: colors.error, warning: colors.warning })[variant];

/** Mount once inside ThemeProvider. */
export function AppDialogHost({ children }: { children: ReactNode }) {
    const { colors } = useTheme();
    const [dialog, setDialog] = useState<DialogState | null>(null);

    useEffect(() => {
        showDialog = setDialog;
        return () => {
            showDialog = null;
        };
    }, []);

    const handlePress = (button?: DialogButton) => {
        setDialog(null);
        button?.onPress?.();
    };

    const styles = createStyles(colors);
    const accent = dialog ? variantColor(dialog.variant, colors) : colors.primary;
    const cancelButton = dialog?.buttons.find(b => b.style === 'cancel');
    // More than two buttons don't fit side by side
    const stacked = (dialog?.buttons.length ?? 0) > 2;

    return (
        <>
            {children}
            <Modal
                visible={dialog !== null}
                transparent
                animationType="fade"
                statusBarTranslucent
                onRequestClose={() => handlePress(cancelButton)}
            >
                <View style={styles.overlay}>
                    {dialog && (
                        <View style={styles.card} accessibilityRole="alert">
                            <View style={[styles.iconCircle, { backgroundColor: accent + '22' }]}>
                                <Ionicons name={VARIANT_ICONS[dialog.variant]} size={32} color={accent} />
                            </View>

                            <Text style={styles.title}>{dialog.title}</Text>
                            {dialog.message ? <Text style={styles.message}>{dialog.message}</Text> : null}

                            <View style={[styles.buttons, stacked && styles.buttonsStacked]}>
                                {dialog.buttons.map((button, index) => {
                                    const isCancel = button.style === 'cancel';
                                    const isDestructive = button.style === 'destructive';
                                    const bg = isCancel ? colors.surfaceMuted : isDestructive ? colors.error : colors.primary;
                                    const fg = isCancel ? colors.text : readableTextOn(bg);
                                    return (
                                        <Pressable
                                            key={`${button.text}-${index}`}
                                            onPress={() => handlePress(button)}
                                            android_ripple={{ color: 'rgba(255,255,255,0.2)' }}
                                            accessibilityRole="button"
                                            style={({ pressed }) => [
                                                styles.button,
                                                !stacked && styles.buttonInRow,
                                                { backgroundColor: bg, opacity: pressed ? 0.85 : 1 },
                                            ]}
                                        >
                                            <Text style={[styles.buttonText, { color: fg }]}>{button.text}</Text>
                                        </Pressable>
                                    );
                                })}
                            </View>
                        </View>
                    )}
                </View>
            </Modal>
        </>
    );
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
    overlay: {
        flex: 1,
        backgroundColor: colors.overlay,
        justifyContent: 'center',
        padding: 24,
    },
    card: {
        backgroundColor: colors.surface,
        borderRadius: 20,
        padding: 24,
        alignItems: 'center',
        borderWidth: 1,
        borderColor: colors.border,
    },
    iconCircle: {
        width: 56,
        height: 56,
        borderRadius: 28,
        alignItems: 'center',
        justifyContent: 'center',
        marginBottom: 16,
    },
    title: {
        fontSize: 18,
        fontWeight: '700',
        color: colors.text,
        textAlign: 'center',
    },
    message: {
        fontSize: 15,
        lineHeight: 22,
        color: colors.textSecondary,
        textAlign: 'center',
        marginTop: 8,
    },
    buttons: {
        flexDirection: 'row',
        gap: 12,
        marginTop: 24,
        alignSelf: 'stretch',
    },
    buttonsStacked: {
        flexDirection: 'column',
    },
    button: {
        minHeight: 48,
        borderRadius: 12,
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: 12,
        overflow: 'hidden',
    },
    // Only side by side: in a column, flex: 1 (basis 0) made the card ignore
    // the buttons' height and they overflowed below it
    buttonInRow: {
        flex: 1,
    },
    buttonText: {
        fontSize: 16,
        fontWeight: '600',
    },
});
