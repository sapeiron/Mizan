import React from 'react';
import { Pressable, PressableProps, StyleProp, ViewStyle } from 'react-native';

interface Props extends Omit<PressableProps, 'style'> {
    style?: StyleProp<ViewStyle>;
    /** Opacity while pressed (TouchableOpacity's default is 0.2; 0.7 is gentler). */
    activeOpacity?: number;
}

/**
 * Pressable with TouchableOpacity-like fade feedback (TD-04). Replaces
 * TouchableOpacity app-wide; screens that want an Android ripple use
 * Pressable directly with android_ripple and overflow: 'hidden'.
 */
export function Touchable({ style, activeOpacity = 0.7, ...rest }: Props) {
    return (
        <Pressable
            {...rest}
            style={({ pressed }) => [style, pressed && !rest.disabled && { opacity: activeOpacity }]}
        />
    );
}
