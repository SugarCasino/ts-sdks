import type { Metadata } from 'next';
import { PlaySessionPage } from '@/components/play-session-page';

export const metadata: Metadata = {
	title: 'Sugar Play Sessions Playground',
	description: 'Open, inspect and end Sugar play sessions that bet without wallet prompts.',
};

export default function SessionRoute() {
	return <PlaySessionPage />;
}
