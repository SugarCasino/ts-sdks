'use client';

import { Copy, ExternalLink, ListTree, Trash } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import {
	Card,
	CardAction,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from '@/components/ui/card';
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from '@/components/ui/table';
import { useEventLog } from '@/hooks/use-event-log';
import { compactAddress } from '@/lib/sugar-app';

const EXPLORER_BASE_URL = 'https://testnet.suivision.xyz';

const EVENT_TIMESTAMP_FORMATTER = new Intl.DateTimeFormat('en-US', {
	day: 'numeric',
	hour: '2-digit',
	minute: '2-digit',
	month: 'short',
	second: '2-digit',
	timeZone: 'UTC',
	timeZoneName: 'short',
	year: 'numeric',
});

function toTitleCase(value: string) {
	return value.replaceAll(/\b\w/gu, (character) => character.toUpperCase());
}

function toExplorerUrl(path: string, identifier: string, search?: string) {
	const url = new URL(`${path}/${encodeURIComponent(identifier)}`, EXPLORER_BASE_URL);
	if (search != null && search !== '') {
		url.search = search;
	}
	return url.toString();
}

function toTransactionUrl(digest: string) {
	return toExplorerUrl('/txblock', digest, 'tab=Changes');
}

function toAccountUrl(address: string) {
	return toExplorerUrl('/account', address);
}

function formatEventTimestamp(timestamp: string) {
	return EVENT_TIMESTAMP_FORMATTER.format(new Date(timestamp));
}

function handleCopied(label: string) {
	const titleCaseLabel = toTitleCase(label);

	toast.success('Copied to clipboard', {
		description: `${titleCaseLabel} copied.`,
	});
}

function CopyableValue({
	label,
	value,
	explorerHref,
	onCopied,
}: {
	label: string;
	value?: string | undefined;
	explorerHref?: string | undefined;
	onCopied: (label: string) => void;
}) {
	if (value == null || value === '') {
		return <span>{compactAddress(value)}</span>;
	}

	const displayValue = value;

	async function copyValue() {
		try {
			await navigator.clipboard.writeText(displayValue);
			onCopied(label);
		} catch {
			toast.error('Unable to copy to clipboard', {
				description: `Could not copy ${label}.`,
			});
		}
	}

	return (
		<div className="flex items-center gap-2">
			<span className="text-muted-foreground font-mono">{compactAddress(displayValue)}</span>
			<Button
				type="button"
				variant="outline"
				size="icon-sm"
				className="text-muted-foreground size-7 rounded-full"
				onClick={() => {
					void copyValue();
				}}
				title={`Copy ${label}`}
				aria-label={`Copy ${label}`}
			>
				<Copy className="size-3.5" />
			</Button>
			{explorerHref != null && explorerHref !== '' ? (
				<Button
					asChild
					variant="outline"
					size="icon-sm"
					className="text-muted-foreground size-7 rounded-full"
				>
					<a
						href={explorerHref}
						target="_blank"
						rel="noreferrer"
						title={`Open ${label} in SuiVision`}
						aria-label={`Open ${label} in SuiVision`}
					>
						<ExternalLink className="size-3.5" />
					</a>
				</Button>
			) : null}
		</div>
	);
}

export function EventsTable() {
	const { rows, clearRows } = useEventLog();

	return (
		<Card className="shadow-[0_28px_80px_-48px_rgba(8,47,91,0.42)] dark:shadow-[0_28px_80px_-48px_rgba(0,0,0,0.6)]">
			<CardHeader className="relative">
				<div className="space-y-2">
					<CardTitle className="flex items-center gap-2">
						<ListTree className="text-secondary dark:text-primary size-5" />
						Decoded events
					</CardTitle>
					<CardDescription>
						Event history stays available when you switch games. Clear it whenever you want a fresh
						log.
					</CardDescription>
				</div>
				<CardAction className="absolute top-6 right-6">
					<Button variant="destructive" size="sm" onClick={clearRows}>
						<Trash className="size-4" />
						Clear
					</Button>
				</CardAction>
			</CardHeader>
			<CardContent className="min-h-[12rem]">
				<div className="border-border/70 overflow-hidden rounded-2xl border">
					<div className="max-h-[28rem] overflow-auto">
						<Table className="bg-background min-w-[44rem] md:min-w-full">
							<TableHeader className="bg-accent">
								<TableRow className="hover:bg-transparent">
									<TableHead className="bg-accent sticky top-0 z-10">Type</TableHead>
									<TableHead className="bg-accent sticky top-0 z-10">Date</TableHead>
									<TableHead className="bg-accent sticky top-0 z-10">Digest</TableHead>
									<TableHead className="bg-accent sticky top-0 z-10">Game ID</TableHead>
									<TableHead className="bg-accent sticky top-0 z-10">Player</TableHead>
									<TableHead className="bg-accent sticky top-0 z-10">Details</TableHead>
								</TableRow>
							</TableHeader>
							<TableBody>
								{rows.length === 0 ? (
									<TableRow>
										<TableCell colSpan={6} className="text-muted-foreground py-10 text-center">
											Execute a transaction to start filling the shared event log.
										</TableCell>
									</TableRow>
								) : (
									rows.map((row) => (
										<TableRow key={row.id} className="odd:bg-accent/35 even:bg-card/55 align-top">
											<TableCell className="font-medium">{row.eventType}</TableCell>
											<TableCell className="text-muted-foreground">
												{formatEventTimestamp(row.timestamp)}
											</TableCell>
											<TableCell className="text-xs">
												<CopyableValue
													label="digest"
													value={row.digest}
													explorerHref={toTransactionUrl(row.digest)}
													onCopied={handleCopied}
												/>
											</TableCell>
											<TableCell className="text-xs">
												<CopyableValue label="game id" value={row.gameId} onCopied={handleCopied} />
											</TableCell>
											<TableCell className="text-muted-foreground text-xs">
												<CopyableValue
													label="player"
													value={row.actor}
													explorerHref={
														row.actor != null && row.actor !== ''
															? toAccountUrl(row.actor)
															: undefined
													}
													onCopied={handleCopied}
												/>
											</TableCell>
											<TableCell className="text-muted-foreground">
												<ul className="list-disc space-y-1 pl-4">
													{row.details.split(' | ').map((detail) => (
														<li key={detail}>{detail}</li>
													))}
												</ul>
											</TableCell>
										</TableRow>
									))
								)}
							</TableBody>
						</Table>
					</div>
				</div>
			</CardContent>
		</Card>
	);
}
