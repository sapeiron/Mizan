import { InvestmentAsset } from '../transactions/types';

export interface AssetMeta {
    label: string;
    /** Unit shown after quantities. */
    unit: string;
    /** Decimals allowed/shown for quantities. */
    decimals: number;
    group: 'Altın' | 'Gümüş' | 'Döviz';
    icon: 'diamond' | 'logo-usd' | 'logo-euro' | 'ellipse';
    /** Key in Truncgil's v4 today.json. */
    truncgilKey: string;
}

// Order = display order
export const INVESTMENT_ASSETS: Record<InvestmentAsset, AssetMeta> = {
    GOLD_GRAM: { label: 'Gram altın', unit: 'gr', decimals: 3, group: 'Altın', icon: 'diamond', truncgilKey: 'GRA' },
    GOLD_CEYREK: { label: 'Çeyrek altın', unit: 'adet', decimals: 0, group: 'Altın', icon: 'diamond', truncgilKey: 'CEYREKALTIN' },
    GOLD_YARIM: { label: 'Yarım altın', unit: 'adet', decimals: 0, group: 'Altın', icon: 'diamond', truncgilKey: 'YARIMALTIN' },
    GOLD_TAM: { label: 'Tam altın', unit: 'adet', decimals: 0, group: 'Altın', icon: 'diamond', truncgilKey: 'TAMALTIN' },
    SILVER_GRAM: { label: 'Gram gümüş', unit: 'gr', decimals: 3, group: 'Gümüş', icon: 'ellipse', truncgilKey: 'GUMUS' },
    USD: { label: 'Dolar', unit: 'USD', decimals: 2, group: 'Döviz', icon: 'logo-usd', truncgilKey: 'USD' },
    EUR: { label: 'Euro', unit: 'EUR', decimals: 2, group: 'Döviz', icon: 'logo-euro', truncgilKey: 'EUR' },
};

export const ASSET_ORDER = Object.keys(INVESTMENT_ASSETS) as InvestmentAsset[];

export const formatQuantity = (quantity: number, asset: InvestmentAsset): string => {
    const meta = INVESTMENT_ASSETS[asset];
    const formatted = quantity.toLocaleString('tr-TR', { maximumFractionDigits: meta.decimals });
    return `${formatted} ${meta.unit}`;
};

/** Rounds away float noise in quantities (e.g. 0.1 + 0.2 gram). */
export const roundQuantity = (quantity: number, asset: InvestmentAsset): number => {
    const factor = Math.pow(10, Math.max(INVESTMENT_ASSETS[asset].decimals, 2));
    return Math.round(quantity * factor) / factor;
};
