'use client';

import { DAppKitProvider } from '@mysten/dapp-kit-react';
import { ThemeProvider } from 'next-themes';
import { EventLogProvider } from '@/components/providers/event-log-provider';
import { Toaster } from '@/components/ui/sonner';
import { dAppKit } from '@/lib/dapp-kit';

export function AppProviders({ children }: { children: React.ReactNode }) {
	return (
		<ThemeProvider attribute="class" defaultTheme="dark" enableSystem>
			<DAppKitProvider dAppKit={dAppKit}>
				<EventLogProvider>{children}</EventLogProvider>
			</DAppKitProvider>
			<Toaster richColors />
		</ThemeProvider>
	);
}
