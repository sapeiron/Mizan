import { getDB } from '../../../core/database/db';
import { Category, TransactionType } from '../types';

export const CategoryService = {
    /**
     * Active (non-archived) categories of a type, in seed/creation order.
     */
    getCategories: async (type: TransactionType): Promise<Category[]> => {
        const db = getDB();
        return db.getAllAsync<Category>(
            `
      SELECT id, name, type, icon, color
      FROM categories
      WHERE type = ? AND is_archived = 0
      ORDER BY rowid
      `,
            [type]
        );
    },
};
