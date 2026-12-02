'use client';

import * as React from 'react';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import type { EventLogRow } from '@/lib/sugar-types';

const STORAGE_KEY = 'sugar-playground:event:logs';

type EventLogStore = {
	rows: Array<EventLogRow>;
	addRows: (rows: Array<EventLogRow>) => void;
	clearRows: () => void;
};

export const useEventLogStore = create<EventLogStore>()(
	persist(
		(set) => ({
			rows: [],
			addRows: (incomingRows) => {
				set((state) => ({
					rows: [...incomingRows, ...state.rows],
				}));
			},
			clearRows: () => {
				set({ rows: [] });
			},
		}),
		{
			name: STORAGE_KEY,
			storage: createJSONStorage(() => localStorage),
			skipHydration: true,
		},
	),
);

/** Restores the persisted log after hydration so server and client markup match. */
export function EventLogProvider({ children }: { children: React.ReactNode }) {
	React.useEffect(() => {
		void useEventLogStore.persist.rehydrate();
	}, []);

	return children;
}
