// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { type UiWallet, useCurrentAccount, useDAppKit, useWallets } from '@mysten/dapp-kit-react';
import { Transaction } from '@mysten/sui/transactions';
import { fromBase64 } from '@mysten/sui/utils';
import { verifyPersonalMessageSignature, verifyTransactionSignature } from '@mysten/sui/verify';
import { useState } from 'react';
import { createPasskeyWallet, isPasskeyWallet } from '@sugarcasino/passkey-wallet';

type Status = { pending: string } | { result: string } | { error: string } | null;

const EXPLORER_URL = 'https://suiscan.xyz/testnet';

/**
 * Sends 1 MIST to the connected address, the smallest transaction that needs a signature. The coin
 * and gas come from the address balance when it has enough, so no coin object is locked.
 */
function selfTransfer(address: string) {
	const transaction = new Transaction();
	transaction.transferObjects([transaction.coin({ balance: 1 })], address);
	return transaction;
}

export function App() {
	const dAppKit = useDAppKit();
	const account = useCurrentAccount();
	const wallet = useWallets().find((uiWallet) => isPasskeyWallet(uiWallet));
	const [status, setStatus] = useState<Status>(null);

	/** Runs an action and shows its result. A connect shows nothing: the account appears instead. */
	async function run({ label, action }: { label: string; action: () => Promise<string | void> }) {
		setStatus({ pending: label });
		try {
			const result = await action();
			setStatus(result == null ? null : { result });
		} catch (error) {
			setStatus({ error: error instanceof Error ? error.message : String(error) });
		}
	}

	async function connect(prepare?: (wallet: UiWallet) => Promise<unknown>) {
		if (wallet == null) {
			throw new Error('The passkey wallet is not registered.');
		}

		await prepare?.(wallet);
		await dAppKit.connectWallet({ wallet });
	}

	return (
		<main style={{ fontFamily: 'system-ui', maxWidth: 720, margin: '40px auto', lineHeight: 1.5 }}>
			<h1>Passkey wallet demo</h1>

			{account == null ? (
				<section>
					<p>
						Your passkey is your wallet: you confirm each action with it. This app never sees the
						key and cannot recover a lost passkey.
					</p>
					<button
						type="button"
						onClick={() =>
							void run({
								label: 'Creating',
								action: () => connect((uiWallet) => createPasskeyWallet({ wallet: uiWallet })),
							})
						}
					>
						Create a passkey wallet
					</button>{' '}
					<button
						type="button"
						onClick={() => void run({ label: 'Connecting', action: () => connect() })}
					>
						Use an existing passkey
					</button>
				</section>
			) : (
				<section>
					<p>
						Connected:{' '}
						<a href={`${EXPLORER_URL}/account/${account.address}`} target="_blank" rel="noreferrer">
							{account.address}
						</a>
					</p>
					<p>
						Need testnet SUI for gas?{' '}
						<a
							href={`https://faucet.sugar.win/?network=testnet&recipient=${account.address}`}
							target="_blank"
							rel="noreferrer"
						>
							Open the faucet
						</a>
					</p>
					<button
						type="button"
						onClick={() =>
							void run({
								label: 'Signing message',
								action: async () => {
									const message = new TextEncoder().encode(
										`Sign in at ${new Date().toISOString()}`,
									);
									const { signature } = await dAppKit.signPersonalMessage({ message });
									await verifyPersonalMessageSignature(message, signature, {
										address: account.address,
										offline: true,
									});
									return `Message signature verified for ${account.address}\n${signature}`;
								},
							})
						}
					>
						Sign a message
					</button>{' '}
					<button
						type="button"
						onClick={() =>
							void run({
								label: 'Signing transaction',
								action: async () => {
									const { bytes, signature } = await dAppKit.signTransaction({
										transaction: selfTransfer(account.address),
									});
									await verifyTransactionSignature(fromBase64(bytes), signature, {
										address: account.address,
										offline: true,
									});
									return `Transaction signature verified, not executed\n${signature}`;
								},
							})
						}
					>
						Sign a transaction
					</button>{' '}
					<button
						type="button"
						onClick={() =>
							void run({
								label: 'Executing transaction',
								action: async () => {
									const result = await dAppKit.signAndExecuteTransaction({
										transaction: selfTransfer(account.address),
									});
									const executed = result.Transaction ?? result.FailedTransaction;
									const outcome = executed.status.success ? 'succeeded' : 'failed';
									return `Transaction ${outcome}: ${EXPLORER_URL}/tx/${executed.digest}`;
								},
							})
						}
					>
						Sign and execute a transaction
					</button>{' '}
					<button
						type="button"
						onClick={() =>
							void run({
								label: 'Disconnecting',
								action: async () => {
									await dAppKit.disconnectWallet();
									return 'Disconnected. This browser no longer remembers the wallet.';
								},
							})
						}
					>
						Disconnect
					</button>
				</section>
			)}

			{status != null && (
				<output
					style={{
						display: 'block',
						whiteSpace: 'pre-wrap',
						wordBreak: 'break-all',
						fontFamily: 'monospace',
					}}
				>
					{'pending' in status && `${status.pending}…`}
					{'result' in status && status.result}
					{'error' in status && `Error: ${status.error}`}
				</output>
			)}
		</main>
	);
}
