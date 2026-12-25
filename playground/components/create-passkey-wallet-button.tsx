'use client';

import { useDAppKit, useWallets } from '@mysten/dapp-kit-react';
import { FingerprintPattern } from 'lucide-react';
import * as React from 'react';
import { toast } from 'sonner';
import {
	createPasskeyWallet,
	isPasskeyWallet,
	PasskeyCancelledError,
} from '@sugarcasino/passkey-wallet';
import { getErrorMessage } from '@/components/integration-shell/helpers/errors';
import { Button } from '@/components/ui/button';

/** Creates a passkey wallet and connects it. Existing passkeys connect from the wallet list. */
export function CreatePasskeyWalletButton() {
	const dAppKit = useDAppKit();
	const wallet = useWallets().find((candidate) => isPasskeyWallet(candidate));
	const [isCreating, setIsCreating] = React.useState(false);

	if (wallet == null) {
		return null;
	}

	async function create(passkeyWallet: NonNullable<typeof wallet>) {
		setIsCreating(true);
		try {
			await createPasskeyWallet({ wallet: passkeyWallet });
			await dAppKit.connectWallet({ wallet: passkeyWallet });
		} catch (error) {
			if (!(error instanceof PasskeyCancelledError)) {
				toast.error('Unable to create a passkey wallet', { description: getErrorMessage(error) });
			}
		} finally {
			setIsCreating(false);
		}
	}

	return (
		<Button
			variant="outline"
			className="h-10 rounded-full"
			disabled={isCreating}
			onClick={() => void create(wallet)}
		>
			<FingerprintPattern />
			{isCreating ? 'Creating...' : 'Create passkey wallet'}
		</Button>
	);
}
