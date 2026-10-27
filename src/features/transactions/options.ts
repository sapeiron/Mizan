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
