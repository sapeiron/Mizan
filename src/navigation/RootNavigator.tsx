import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { TabNavigator } from './TabNavigator';
import AccountDetailScreen from '../screens/AccountDetailScreen';

const Stack = createNativeStackNavigator();

export const RootNavigator = () => {
    return (
        <Stack.Navigator screenOptions={{ headerShown: false }}>
            <Stack.Screen name="Root" component={TabNavigator} />
            {/* Title is set to the account name by the screen */}
            <Stack.Screen
                name="AccountDetail"
                component={AccountDetailScreen}
                options={{ headerShown: true, title: 'Hesap', headerShadowVisible: false }}
            />
        </Stack.Navigator>
    );
};
