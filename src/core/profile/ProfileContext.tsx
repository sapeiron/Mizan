import React, { createContext, ReactNode, useContext, useEffect, useState } from 'react';
import { deleteDatabaseFile, initDatabase, selectDatabase } from '../database/db';
import { NotificationService } from '../services/NotificationService';
import { databaseName, newProfileId, Profile, ProfileStore } from './profiles';

interface ProfileContextValue {
    /** False while the profile's database opens (startup and switching). */
    ready: boolean;
    error: string | null;
    profiles: Profile[];
    active: Profile;
    switchTo: (id: string) => Promise<void>;
    /** Creates a profile and switches to it. */
    add: (name: string) => Promise<void>;
    rename: (id: string, name: string) => Promise<void>;
    /** Deletes a non-active profile with all its data. */
    remove: (id: string) => Promise<void>;
}

const ProfileContext = createContext<ProfileContextValue | undefined>(undefined);

const openProfile = async (id: string) => {
    selectDatabase(databaseName(id));
    await initDatabase();
};

export function ProfileProvider({ children }: { children: ReactNode }) {
    const [ready, setReady] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [stored, setStored] = useState(ProfileStore.get());

    useEffect(() => {
        const start = async () => {
            const loaded = await ProfileStore.load();
            await openProfile(loaded.activeId);
            setStored({ ...loaded });
            setReady(true);
        };
        start().catch(e => setError(e?.message || 'Veritabanı açılamadı'));
    }, []);

    const switchTo = async (id: string) => {
        if (id === ProfileStore.get().activeId) return;
        setReady(false);
        try {
            await openProfile(id);
            const next = { ...ProfileStore.get(), activeId: id };
            await ProfileStore.save(next);
            setStored(next);
        } catch (e: any) {
            // Stay on the previous profile
            await openProfile(ProfileStore.get().activeId);
            setError(null);
            throw e;
        } finally {
            setReady(true);
        }
    };

    const add = async (name: string) => {
        const profile = { id: newProfileId(), name };
        const next = { ...ProfileStore.get(), profiles: [...ProfileStore.get().profiles, profile] };
        await ProfileStore.save(next);
        setStored(next);
        await switchTo(profile.id);
    };

    const rename = async (id: string, name: string) => {
        const current = ProfileStore.get();
        const next = { ...current, profiles: current.profiles.map(p => (p.id === id ? { ...p, name } : p)) };
        await ProfileStore.save(next);
        setStored(next);
    };

    const remove = async (id: string) => {
        const current = ProfileStore.get();
        if (id === current.activeId || current.profiles.length < 2) {
            throw new Error('Kullanılan profil silinemez.');
        }
        await NotificationService.cancelProfile(id);
        await deleteDatabaseFile(databaseName(id));
        const next = { ...current, profiles: current.profiles.filter(p => p.id !== id) };
        await ProfileStore.save(next);
        setStored(next);
    };

    const active = stored.profiles.find(p => p.id === stored.activeId) ?? stored.profiles[0];

    return (
        <ProfileContext.Provider value={{ ready, error, profiles: stored.profiles, active, switchTo, add, rename, remove }}>
            {children}
        </ProfileContext.Provider>
    );
}

export const useProfiles = (): ProfileContextValue => {
    const context = useContext(ProfileContext);
    if (!context) {
        throw new Error('useProfiles must be used within a ProfileProvider');
    }
    return context;
};
