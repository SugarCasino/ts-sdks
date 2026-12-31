import { FileCodeCorner } from 'lucide-react';
import type { ReactNode } from 'react';
import { AppHeader } from '@/components/app-header';
import { CodeBlock } from '@/components/code-block';
import { Button } from '@/components/ui/button';
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
	DialogTrigger,
} from '@/components/ui/dialog';
import { cn } from '@/lib/utils';

type PageCode = {
	/** Names the code in the copy messages, such as `referral code`; the dialog title capitalizes it. */
	name: string;
	description: string;
	source: string;
};

function CodeDialog({ code: { name, description, source } }: { code: PageCode }) {
	return (
		<Dialog>
			<DialogTrigger asChild>
				<Button variant="outline">
					<FileCodeCorner />
					View code
				</Button>
			</DialogTrigger>
			<DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto" size="xl">
				<DialogHeader>
					<DialogTitle className="text-xl md:text-2xl">
						{name.charAt(0).toUpperCase() + name.slice(1)}
					</DialogTitle>
					<DialogDescription>{description}</DialogDescription>
				</DialogHeader>
				<CodeBlock
					code={source}
					copyDescription={`The ${name} was copied.`}
					copyTitle={`Copy ${name}`}
				/>
			</DialogContent>
		</Dialog>
	);
}

/** Frame of the pages outside the game playground: app header, page title and code dialog. */
export function PageShell({
	title,
	description,
	descriptionClassName,
	code,
	actions,
	children,
}: {
	title: string;
	description: string;
	descriptionClassName?: string | undefined;
	code: PageCode;
	/** Buttons beside the code dialog. */
	actions?: ReactNode;
	children: ReactNode;
}) {
	const codeDialog = <CodeDialog code={code} />;

	return (
		<div className="min-h-dvh">
			<div className="fixed inset-x-0 top-0 z-40 px-3 pt-3 md:px-5 md:pt-4 lg:px-8">
				<div className="mx-auto max-w-[1500px]">
					<AppHeader />
				</div>
			</div>

			<main className="mx-auto mt-2 w-full max-w-[1500px] px-3 pt-20 pb-8 md:px-5 md:pt-24 lg:px-8">
				<section className="border-border/70 bg-card/80 mb-6 rounded-4xl border p-6 shadow-[0_28px_80px_-48px_rgba(8,47,91,0.42)] backdrop-blur-xl">
					<div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
						<div>
							<h1 className="text-2xl leading-none md:text-4xl xl:text-5xl">{title}</h1>
							<p className={cn('text-muted-foreground mt-3 max-w-2xl', descriptionClassName)}>
								{description}
							</p>
						</div>
						{actions == null ? (
							codeDialog
						) : (
							<div className="flex gap-2">
								{codeDialog}
								{actions}
							</div>
						)}
					</div>
				</section>

				{children}
			</main>
		</div>
	);
}
