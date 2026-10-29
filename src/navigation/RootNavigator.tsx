import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { TabNavigator } from './TabNavigator';
import AccountDetailScreen from '../screens/AccountDetailScreen';
import InvestmentDetailScreen from '../screens/InvestmentDetailScreen';
import CategoriesScreen from '../screens/CategoriesScreen';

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
            {/* Title is set to the asset label by the screen */}
            <Stack.Screen
                name="InvestmentDetail"
                component={InvestmentDetailScreen}
                options={{ headerShown: true, title: 'Yatırım', headerShadowVisible: false }}
            />
            <Stack.Screen
                name="Categories"
                component={CategoriesScreen}
                options={{ headerShown: true, title: 'Kategoriler', headerShadowVisible: false }}
            />
        </Stack.Navigator>
    );
};
