import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * Profiles (K13): fully separate data sets, like accounts in a social app.
 * Each profile has its own SQLite file; the list and the active one live in
 * AsyncStorage. No React here, so services (notifications) can read it.
 */
export interface Profile {
    id: string;
    name: string;
}

interface StoredProfiles {
    profiles: Profile[];
    activeId: string;
}

const STORAGE_KEY = 'PROFILES';

export const DEFAULT_PROFILE: Profile = { id: 'default', name: 'Birincil' };

/** The original database stays the first profile's, so existing data is kept. */
export const databaseName = (id: string) => (id === DEFAULT_PROFILE.id ? 'mizan.db' : `mizan-${id}.db`);

export const newProfileId = () => `p${Date.now().toString(36)}`;

let state: StoredProfiles = { profiles: [DEFAULT_PROFILE], activeId: DEFAULT_PROFILE.id };

export const ProfileStore = {
    load: async (): Promise<StoredProfiles> => {
        try {
            const raw = await AsyncStorage.getItem(STORAGE_KEY);
            const saved = raw ? JSON.parse(raw) : null;
            if (saved && Array.isArray(saved.profiles) && saved.profiles.length > 0) {
                state = saved;
            }
        } catch (error) {
            console.warn('Failed to load profiles', error);
        }
        if (!state.profiles.some(p => p.id === state.activeId)) {
            state = { ...state, activeId: state.profiles[0].id };
        }
        return state;
    },

    save: async (next: StoredProfiles): Promise<void> => {
        state = next;
        await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    },

    get: (): StoredProfiles => state,

    active: (): Profile => state.profiles.find(p => p.id === state.activeId) ?? state.profiles[0],
};
