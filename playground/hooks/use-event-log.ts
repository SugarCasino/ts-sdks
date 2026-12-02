'use client';

import { useShallow } from 'zustand/react/shallow';
import { useEventLogStore } from '@/components/providers/event-log-provider';

export function useEventLog() {
	return useEventLogStore(
		useShallow((state) => ({
			rows: state.rows,
			addRows: state.addRows,
			clearRows: state.clearRows,
		})),
	);
}
