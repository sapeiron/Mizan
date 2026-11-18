import React from 'react';
import { View, Pressable, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../core/theme/ThemeContext';
import { useProfiles } from '../core/profile/ProfileContext';
import { Calculator } from './Calculator';
import { ProfileAvatar, ProfileSwitcher } from './ProfileSwitcher';

/** Right side of every tab header: calculator and the active profile. */
export function HeaderActions() {
    const { colors } = useTheme();
    const { profiles, active } = useProfiles();
    return (
        <View style={styles.row}>
            <Pressable
                onPress={() => Calculator.open()}
                style={styles.button}
                hitSlop={4}
                accessibilityLabel="Hesap makinesi"
                android_ripple={{ color: colors.surfaceMuted, borderless: true }}
            >
                <Ionicons name="calculator-outline" size={24} color={colors.text} />
            </Pressable>
            <Pressable
                onPress={() => ProfileSwitcher.open()}
                style={styles.button}
                hitSlop={4}
                accessibilityLabel={`Profil: ${active.name}. Değiştirmek için dokunun`}
            >
                <ProfileAvatar name={active.name} index={profiles.findIndex(p => p.id === active.id)} size={30} />
            </Pressable>
        </View>
    );
}

const styles = StyleSheet.create({
    row: { flexDirection: 'row', alignItems: 'center', marginRight: 8 },
    button: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
});
