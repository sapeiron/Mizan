import React from 'react';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { DashboardScreen } from '../screens/DashboardScreen';
import IncomeScreen from '../screens/IncomeScreen';
import ExpenseScreen from '../screens/ExpenseScreen';
import DebtsScreen from '../screens/DebtsScreen';
import SettingsScreen from '../screens/SettingsScreen';

const Tab = createBottomTabNavigator();

export const TabNavigator = () => {
    const insets = useSafeAreaInsets();

    return (
        <Tab.Navigator
            screenOptions={{
                tabBarActiveTintColor: '#2196F3',
                tabBarInactiveTintColor: '#9CA3AF',
                tabBarStyle: {
                    paddingBottom: insets.bottom + 5,
                    paddingTop: 5,
                    height: 60 + insets.bottom,
                },
            }}
        >
            <Tab.Screen
                name="Dashboard"
                component={DashboardScreen}
                options={{
                    title: 'Genel Bakış',
                    tabBarIcon: ({ color, size }) => (
                        <Ionicons name="home" size={size} color={color} />
                    ),
                }}
            />
            <Tab.Screen
                name="Income"
                component={IncomeScreen}
                options={{
                    title: 'Gelir',
                    tabBarIcon: ({ color, size }) => (
                        <Ionicons name="arrow-down-circle" size={size} color={color} />
                    ),
                }}
            />
            <Tab.Screen
                name="Expense"
                component={ExpenseScreen}
                options={{
                    title: 'Gider',
                    tabBarIcon: ({ color, size }) => (
                        <Ionicons name="arrow-up-circle" size={size} color={color} />
                    ),
                }}
            />
            <Tab.Screen
                name="Debts"
                component={DebtsScreen}
                options={{
                    title: 'Borçlar',
                    tabBarIcon: ({ color, size }) => (
                        <Ionicons name="swap-horizontal" size={size} color={color} />
                    ),
                }}
            />
            <Tab.Screen
                name="Settings"
                component={SettingsScreen}
                options={{
                    title: 'Ayarlar',
                    tabBarIcon: ({ color, size }) => (
                        <Ionicons name="settings" size={size} color={color} />
                    ),
                }}
            />
        </Tab.Navigator>
    );
};
