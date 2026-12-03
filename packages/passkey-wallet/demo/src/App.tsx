// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { useCurrentAccount, useDAppKit, useWallets } from '@mysten/dapp-kit-react';
import { Transaction } from '@mysten/sui/transactions';
import { fromBase64 } from '@mysten/sui/utils';
import { verifyPersonalMessageSignature, verifyTransactionSignature } from '@mysten/sui/verify';
import { useState } from 'react';
import { passkeyWallet } from './dapp-kit.js';

const EXPLORER_URL = 'https://suiscan.xyz/testnet';

/** Sends 1 MIST to the connected address, the smallest transaction that needs a signature. */
function selfTransfer(address: string) {
	const transaction = new Transaction();
	const [coin] = transaction.splitCoins(transaction.gas, [1]);
	transaction.transferObjects([coin], address);
	return transaction;
}

type Status = { pending: string } | { result: string } | { error: string } | null;

export function App() {
	const dAppKit = useDAppKit();
	const account = useCurrentAccount();
	const wallet = useWallets().find(({ name }) => name === passkeyWallet.name);
	const [status, setStatus] = useState<Status>(null);

	async function run(label: string, action: () => Promise<string>) {
		setStatus({ pending: label });
		try {
			setStatus({ result: await action() });
		} catch (error) {
			setStatus({ error: error instanceof Error ? error.message : String(error) });
		}
	}

	async function connect(prepare?: () => Promise<unknown>) {
		if (wallet == null) {
			throw new Error('The passkey wallet is not registered.');
		}

		await prepare?.();
		const { accounts } = await dAppKit.connectWallet({ wallet });
		return `Connected ${accounts[0]?.address ?? ''}`;
	}

	return (
		<main style={{ fontFamily: 'system-ui', maxWidth: 720, margin: '40px auto', lineHeight: 1.5 }}>
			<h1>Passkey wallet demo</h1>

			{account == null ? (
				<section>
					<p>
						Your passkey unlocks your wallet for 7 days on this browser, then actions need no more
						prompts. This app never sees the key and cannot recover a lost passkey.
					</p>
					{passkeyWallet.knownAddress != null && (
						<p>Last wallet on this browser: {passkeyWallet.knownAddress}</p>
					)}
					<button
						type="button"
						onClick={() => void run('Creating', () => connect(() => passkeyWallet.create()))}
					>
						Create a passkey wallet
					</button>{' '}
					<button
						type="button"
						onClick={() => void run('Recovering', () => connect(() => passkeyWallet.recover()))}
					>
						Use an existing passkey
					</button>{' '}
					{passkeyWallet.knownAddress != null && (
						<button type="button" onClick={() => void run('Reconnecting', () => connect())}>
							Reconnect
						</button>
					)}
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
							href={`https://faucet.sui.io/?address=${account.address}`}
							target="_blank"
							rel="noreferrer"
						>
							Open the faucet
						</a>
					</p>
					<button
						type="button"
						onClick={() =>
							void run('Signing message', async () => {
								const message = new TextEncoder().encode(`Sign in at ${new Date().toISOString()}`);
								const { signature } = await dAppKit.signPersonalMessage({ message });
								await verifyPersonalMessageSignature(message, signature, {
									address: account.address,
									offline: true,
								});
								return `Message signature verified for ${account.address}\n${signature}`;
							})
						}
					>
						Sign a message
					</button>{' '}
					<button
						type="button"
						onClick={() =>
							void run('Signing transaction', async () => {
								const { bytes, signature } = await dAppKit.signTransaction({
									transaction: selfTransfer(account.address),
								});
								await verifyTransactionSignature(fromBase64(bytes), signature, {
									address: account.address,
									offline: true,
								});
								return `Transaction signature verified, not executed\n${signature}`;
							})
						}
					>
						Sign a transaction
					</button>{' '}
					<button
						type="button"
						onClick={() =>
							void run('Executing transaction', async () => {
								const result = await dAppKit.signAndExecuteTransaction({
									transaction: selfTransfer(account.address),
								});
								const executed = result.Transaction ?? result.FailedTransaction;
								const outcome = executed.status.success ? 'succeeded' : 'failed';
								return `Transaction ${outcome}: ${EXPLORER_URL}/tx/${executed.digest}`;
							})
						}
					>
						Sign and execute a transaction
					</button>{' '}
					<button
						type="button"
						onClick={() =>
							void run('Disconnecting', async () => {
								await dAppKit.disconnectWallet();
								return 'Disconnected. The wallet stays known on this browser.';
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
