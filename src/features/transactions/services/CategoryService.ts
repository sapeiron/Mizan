import * as Crypto from 'expo-crypto';
import { getDB } from '../../../core/database/db';
import { Category, CategoryWithStatus, TransactionType } from '../types';

/** Used by debt payments/collections; archiving them would hide those records' category. */
export const SYSTEM_CATEGORY_IDS = ['cat_debt', 'cat_debt_collection'];

export interface CategoryInput {
    name: string;
    icon: string;
    color: string;
}

export const CategoryService = {
    /**
     * Active (non-archived) categories of a type, in seed/creation order.
     * `includeId` keeps an archived category visible (the one a record being
     * edited already uses).
     */
    getCategories: async (type: TransactionType, includeId?: string | null): Promise<Category[]> => {
        const db = getDB();
        return db.getAllAsync<Category>(
            `
      SELECT id, name, type, icon, color
      FROM categories
      WHERE type = ? AND (is_archived = 0 OR id = ?)
      ORDER BY rowid
      `,
            [type, includeId ?? null]
        );
    },

    /** Every category of a type, archived ones included (management screen). */
    getAllCategories: async (type: TransactionType): Promise<CategoryWithStatus[]> => {
        const db = getDB();
        return db.getAllAsync<CategoryWithStatus>(
            'SELECT id, name, type, icon, color, is_archived FROM categories WHERE type = ? ORDER BY rowid',
            [type]
        );
    },

    addCategory: async (type: TransactionType, data: CategoryInput): Promise<string> => {
        const db = getDB();
        const id = Crypto.randomUUID();
        await db.runAsync(
            'INSERT INTO categories (id, name, type, icon, color) VALUES (?, ?, ?, ?, ?)',
            [id, data.name, type, data.icon, data.color]
        );
        return id;
    },

    updateCategory: async (id: string, data: CategoryInput): Promise<void> => {
        const db = getDB();
        await db.runAsync(
            `UPDATE categories SET name = ?, icon = ?, color = ?, updated_at = datetime('now') WHERE id = ?`,
            [data.name, data.icon, data.color, id]
        );
    },

    /** Categories are never deleted: past records keep pointing at them. */
    setArchived: async (id: string, archived: boolean): Promise<void> => {
        const db = getDB();
        await db.runAsync(
            `UPDATE categories SET is_archived = ?, updated_at = datetime('now') WHERE id = ?`,
            [archived ? 1 : 0, id]
        );
    },
};
