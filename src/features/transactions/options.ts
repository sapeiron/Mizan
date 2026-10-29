import { SegmentOption } from '../../components/SegmentedControl';
import { CurrencyCode, GoldType } from './types';

export const CURRENCY_OPTIONS: SegmentOption<CurrencyCode>[] = [
    { label: '₺ TL', value: 'TRY' },
    { label: '$ USD', value: 'USD' },
    { label: '€ EUR', value: 'EUR' },
    { label: 'Altın', value: 'GOLD' },
];

export const GOLD_TYPE_OPTIONS: SegmentOption<GoldType>[] = [
    { label: 'Gram', value: 'gram' },
    { label: 'Çeyrek', value: 'ceyrek' },
    { label: 'Yarım', value: 'yarim' },
    { label: 'Tam', value: 'tam' },
];

/** Icons offered when creating/editing a category (Ionicons names). */
export const CATEGORY_ICONS = [
    'cart', 'restaurant', 'cafe', 'fast-food', 'document-text', 'home', 'bus', 'car',
    'airplane', 'medkit', 'fitness', 'shirt', 'game-controller', 'film', 'school', 'book',
    'paw', 'gift', 'heart', 'phone-portrait', 'wifi', 'flash', 'water', 'construct',
    'cash', 'briefcase', 'wallet', 'card', 'trending-up', 'business', 'pricetag', 'ellipsis-horizontal',
] as const;

/**
 * Category colors are user data stored in the DB (like the seeded ones in
 * db.ts), not theme tokens; they are only used as tints with an icon.
 */
export const CATEGORY_COLORS = [
    '#EF4444', '#F97316', '#F59E0B', '#22C55E', '#0D9488', '#0EA5E9',
    '#2196F3', '#6366F1', '#A855F7', '#EC4899', '#795548', '#64748B',
];
