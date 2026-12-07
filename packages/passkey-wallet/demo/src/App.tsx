// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { type UiWallet, useCurrentAccount, useDAppKit, useWallets } from '@mysten/dapp-kit-react';
import { Transaction } from '@mysten/sui/transactions';
import { fromBase64 } from '@mysten/sui/utils';
import { verifyPersonalMessageSignature, verifyTransactionSignature } from '@mysten/sui/verify';
import { useState } from 'react';
import { createPasskeyWallet, isPasskeyWallet } from '@sugarcasino/passkey-wallet';
import { APP_ICON } from './dapp-kit.js';

const EXPLORER_URL = 'https://suiscan.xyz/testnet';

/** Receives the demo's executed transfer. The wallet's demo policy only signs self-transfers. */
const RECIPIENT = '0x7a9d19d4c210663926eb549da59a54e25777fef63161bfccda08277b58b4212e';

/**
 * Sends 1 MIST to `recipient`, the smallest transaction that needs a signature. The coin and gas
 * come from the address balance when it has enough, so no coin object is locked.
 */
function transfer(recipient: string) {
	const transaction = new Transaction();
	transaction.transferObjects([transaction.coin({ balance: 1 })], recipient);
	return transaction;
}

type Status = { pending: string } | { result: string } | { error: string } | null;

export function App() {
	const dAppKit = useDAppKit();
	const account = useCurrentAccount();
	const wallet = useWallets().find((uiWallet) => isPasskeyWallet(uiWallet));
	const [status, setStatus] = useState<Status>(null);

	/** Runs an action and shows its result. A connect shows nothing: the account appears instead. */
	async function run(label: string, action: () => Promise<string | void>) {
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

	const actions: Array<{ label: string; pending: string; action: () => Promise<string> }> =
		account == null
			? []
			: [
					{
						label: 'Sign a message',
						pending: 'Signing message',
						action: async () => {
							const message = new TextEncoder().encode(`Sign in at ${new Date().toISOString()}`);
							const { signature } = await dAppKit.signPersonalMessage({ message });
							await verifyPersonalMessageSignature(message, signature, {
								address: account.address,
								offline: true,
							});
							return `Message signature verified for ${account.address}\n${signature}`;
						},
					},
					{
						label: 'Sign a transaction',
						pending: 'Signing transaction',
						action: async () => {
							const { bytes, signature } = await dAppKit.signTransaction({
								transaction: transfer(account.address),
							});
							await verifyTransactionSignature(fromBase64(bytes), signature, {
								address: account.address,
								offline: true,
							});
							return `Transaction signature verified, not executed\n${signature}`;
						},
					},
					{
						label: 'Sign and execute',
						pending: 'Executing transaction',
						action: async () => {
							// Sends to another address, so the wallet's policy asks for approval.
							const result = await dAppKit.signAndExecuteTransaction({
								transaction: transfer(RECIPIENT),
							});
							const executed = result.Transaction ?? result.FailedTransaction;
							const outcome = executed.status.success ? 'succeeded' : 'failed';
							return `Transaction ${outcome}: ${EXPLORER_URL}/tx/${executed.digest}`;
						},
					},
				];

	return (
		<main className="demo">
			<header className="demo-header">
				<img src={APP_ICON} alt="" />
				<span>Passkey wallet demo</span>
				<span className="demo-chip">Testnet</span>
			</header>

			{account == null ? (
				<section className="demo-card">
					<h1>Sign in with a passkey</h1>
					<p className="demo-muted">
						Your wallet lives on its own origin. Your passkey unlocks it in a popup, then the wallet
						signs messages and self-transfers without a prompt for 7 days. Anything else, such as
						sending to another address with Sign and execute, opens the popup again. This app never
						sees the key and cannot recover a lost passkey.
					</p>
					<div className="demo-actions">
						<button
							type="button"
							className="demo-button demo-primary"
							disabled={status != null && 'pending' in status}
							onClick={() => void run('Creating', () => connect(createPasskeyWallet))}
						>
							Create a passkey wallet
						</button>
						<button
							type="button"
							className="demo-button"
							disabled={status != null && 'pending' in status}
							onClick={() => void run('Connecting', () => connect())}
						>
							Use an existing passkey
						</button>
					</div>
				</section>
			) : (
				<section className="demo-card">
					<div className="demo-account">
						<div>
							<span className="demo-label">Connected</span>
							<a
								href={`${EXPLORER_URL}/account/${account.address}`}
								target="_blank"
								rel="noreferrer"
							>
								{account.address}
							</a>
						</div>
						<button
							type="button"
							className="demo-button demo-small"
							onClick={() =>
								void run('Disconnecting', async () => {
									await dAppKit.disconnectWallet();
									return 'Disconnected. This browser no longer remembers the wallet.';
								})
							}
						>
							Disconnect
						</button>
					</div>
					<p className="demo-muted">
						Need testnet SUI for gas?{' '}
						<a
							href={`https://faucet.sui.io/?address=${account.address}`}
							target="_blank"
							rel="noreferrer"
						>
							Open the faucet
						</a>
					</p>
					<div className="demo-actions">
						{actions.map(({ label, pending, action }) => (
							<button
								key={label}
								type="button"
								className="demo-button demo-primary"
								disabled={status != null && 'pending' in status}
								onClick={() => void run(pending, action)}
							>
								{label}
							</button>
						))}
					</div>
				</section>
			)}

			{status != null && (
				<output
					className={`demo-status ${'error' in status ? 'demo-error' : ''} ${'result' in status ? 'demo-success' : ''}`}
				>
					{'pending' in status && `${status.pending}…`}
					{'result' in status && status.result}
					{'error' in status && `Error: ${status.error}`}
				</output>
			)}
		</main>
	);
}
