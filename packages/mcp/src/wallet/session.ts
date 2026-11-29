// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { chmod, readFile, writeFile } from 'node:fs/promises';
import { createServer, type IncomingMessage } from 'node:http';
import { homedir } from 'node:os';
import { join, relative } from 'node:path';
import { decodeSuiPrivateKey, type Keypair } from '@mysten/sui/cryptography';
import { Ed25519Keypair } from '@mysten/sui/keypairs/ed25519';
import { Secp256k1Keypair } from '@mysten/sui/keypairs/secp256k1';
import { Secp256r1Keypair } from '@mysten/sui/keypairs/secp256r1';
import type { Entry } from '@napi-rs/keyring';
import { generateMnemonic, validateMnemonic } from '@scure/bip39';
import { wordlist } from '@scure/bip39/wordlists/english.js';
import open from 'open';
import { randomHex, randomUuid, sameState, WALLET_STATE_TOKEN_BYTES } from '../utils/crypto.js';
import { isNonArrayRecord } from '../utils/record.js';
import {
	asyncRequestListener,
	getLoopbackServerPort,
	LOOPBACK_HOST,
	LOOPBACK_ORIGIN,
	loopbackOrigin,
} from './loopback.js';
import { ensureSugarMcpDataDirectory, SUGAR_MCP_DATA_DIRECTORY } from './storage.js';
import { resolvePositiveInteger } from './utils.js';

const KEYCHAIN_SERVICE: string = 'com.sugar.mcp';
const SESSION_WALLETS_FILE: string = join(SUGAR_MCP_DATA_DIRECTORY, 'session-wallets.json');
const DISPLAY_FILE: string = `~/${relative(homedir(), SESSION_WALLETS_FILE)}`;
export const DEFAULT_SESSION_SETUP_TIMEOUT_MS: number = 10 * 60_000;
export const SESSION_SETUP_TIMEOUT_MS_ENV: string = 'SUGAR_MCP_SESSION_SETUP_TIMEOUT_MS';
const SESSION_SETUP_CLOSE_DELAY_MS = 500;
const SESSION_FORM_MAX_CODE_UNITS = 16_384;
const SESSION_MNEMONIC_ENTROPY_BITS = 256;
const KEYCHAIN_UNAVAILABLE_MESSAGE: string =
	'Session wallet secure storage is unavailable. Configure the operating-system keychain and retry.';

export type SessionWallet = {
	id: string;
	name: string;
	address: string;
	createdAt: string;
	source: 'created' | 'imported' | 'private-key';
};

export type SessionWalletSetupOptions = {
	accountUrl?: string | undefined;
};

async function keychain(id: string): Promise<Entry> {
	try {
		const { Entry } = await import('@napi-rs/keyring');
		return new Entry(KEYCHAIN_SERVICE, `session-wallet:${id}`);
	} catch (error) {
		throw new Error(KEYCHAIN_UNAVAILABLE_MESSAGE, { cause: error });
	}
}

async function saveWalletFile(wallets: Array<SessionWallet>): Promise<void> {
	await ensureSugarMcpDataDirectory();
	await writeFile(SESSION_WALLETS_FILE, `${JSON.stringify(wallets, null, 2)}\n`, {
		mode: 0o600,
	});
	await chmod(SESSION_WALLETS_FILE, 0o600);
}

export async function listSessionWallets(): Promise<Array<SessionWallet>> {
	try {
		const stored: unknown = JSON.parse(await readFile(SESSION_WALLETS_FILE, 'utf8'));
		return Array.isArray(stored) ? stored.filter((value) => isSessionWallet(value)) : [];
	} catch (error) {
		if (error instanceof Error && 'code' in error && error.code === 'ENOENT') {
			return [];
		}
		throw error;
	}
}

export async function loadSessionWallet(id?: string): Promise<SessionWallet | null> {
	const wallets = await listSessionWallets();
	return (
		wallets.find((wallet) => wallet.id === id) ??
		(id != null && id !== '' ? null : (wallets[0] ?? null))
	);
}

export async function loadSessionSigner(id?: string): Promise<Keypair> {
	const wallet = await loadSessionWallet(id);
	if (!wallet) {
		throw new Error('No session wallet is available. Create or recover one first.');
	}
	const secret = await readSessionWalletSecret(wallet.id);
	if (secret == null || secret === '') {
		throw new Error('No session wallet is available. Create or recover one first.');
	}
	return signerFromPrivateKey(secret);
}

async function readSessionWalletSecret(id: string): Promise<string | null> {
	try {
		return (await keychain(id)).getPassword();
	} catch (error) {
		if (error instanceof Error && error.message === KEYCHAIN_UNAVAILABLE_MESSAGE) {
			throw error;
		}
		throw new Error('Unable to read the session wallet signing key from secure storage.', {
			cause: error,
		});
	}
}

function signerFromPrivateKey(privateKey: string): Keypair {
	const { scheme, secretKey } = decodeSuiPrivateKey(privateKey);
	switch (scheme) {
		case 'ED25519':
			return Ed25519Keypair.fromSecretKey(secretKey);
		case 'Secp256k1':
			return Secp256k1Keypair.fromSecretKey(secretKey);
		case 'Secp256r1':
			return Secp256r1Keypair.fromSecretKey(secretKey);
		case 'MLDSA65':
		case 'MultiSig':
		case 'Passkey':
		case 'ZkLogin':
			throw new RangeError(`Unsupported Sui private-key scheme: ${scheme}.`);
	}
}

async function persistSessionWallet({
	signer,
	source,
	name,
}: {
	signer: Keypair;
	source: SessionWallet['source'];
	name: string;
}): Promise<SessionWallet> {
	const id = randomUuid();
	await writeSessionWalletSecret({ id, secret: signer.getSecretKey() });
	const wallet: SessionWallet = {
		id,
		name: name.trim() || `Session ${new Date().toLocaleDateString('en-CA')}`,
		address: signer.toSuiAddress(),
		createdAt: new Date().toISOString(),
		source,
	};
	await saveWalletFile([...(await listSessionWallets()), wallet]);
	return wallet;
}

async function writeSessionWalletSecret({
	id,
	secret,
}: {
	id: string;
	secret: string;
}): Promise<void> {
	try {
		(await keychain(id)).setPassword(secret);
	} catch (error) {
		if (error instanceof Error && error.message === KEYCHAIN_UNAVAILABLE_MESSAGE) {
			throw error;
		}
		throw new Error('Unable to save the session wallet signing key to secure storage.', {
			cause: error,
		});
	}
}

function persistMnemonicSessionWallet({
	mnemonic,
	source,
	name,
}: {
	mnemonic: string;
	source: Extract<SessionWallet['source'], 'created' | 'imported'>;
	name: string;
}): Promise<SessionWallet> {
	return persistSessionWallet({ signer: Ed25519Keypair.deriveKeypair(mnemonic), source, name });
}

const styles = `<style>
:root{color-scheme:light dark;--background:#e4faff;--foreground:#072744;--card:#c8f1fb;--muted:#33546b;--accent:#a5e0f0;--primary:#ffbf49;--primary-foreground:#321c00;--secondary:#1fa8d8;--border:#7eb2c7;--success:#33b98d;--destructive:#de5978}@media(prefers-color-scheme:dark){:root{--background:#030914;--foreground:#edf4ff;--card:#0f1b2f;--muted:#9db3d6;--accent:#173155;--primary:#ffb547;--primary-foreground:#2d1500;--secondary:#4cc5ff;--border:#1f2d47;--success:#45c480;--destructive:#ff5f74}}*{box-sizing:border-box}body{min-height:100dvh;margin:0;background:radial-gradient(circle at top right,color-mix(in srgb,var(--secondary) 24%,transparent),transparent 38%),var(--background);color:var(--foreground);font:16px/1.55 ui-sans-serif,system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;letter-spacing:.015em}.shell{width:min(100% - 32px,720px);margin:clamp(24px,8vh,88px) auto}.card{display:grid;gap:20px;padding:clamp(24px,5vw,44px);border:1px solid var(--border);border-radius:24px;background:color-mix(in srgb,var(--card) 92%,transparent);box-shadow:0 28px 70px color-mix(in srgb,var(--background) 75%,transparent)}.eyebrow{margin:0;color:var(--muted);font-size:12px;font-weight:800;letter-spacing:.16em}.heading{display:flex;flex-wrap:wrap;align-items:center;gap:12px;margin:0;font-size:clamp(28px,5vw,40px);line-height:1.08}.badge{padding:5px 10px;border:1px solid color-mix(in srgb,var(--secondary) 70%,var(--border));border-radius:999px;background:var(--accent);font:700 13px ui-monospace,SFMono-Regular,Menlo,monospace}.lead{margin:0;color:var(--muted);font-weight:600}.notice{margin:0;padding:14px 16px;border:1px solid color-mix(in srgb,var(--destructive) 70%,var(--border));border-radius:14px;background:color-mix(in srgb,var(--destructive) 12%,transparent);font-weight:700}.recovery{display:block;overflow-wrap:anywhere;padding:18px;border:1px solid var(--border);border-radius:14px;background:color-mix(in srgb,var(--background) 76%,transparent);font:600 15px/1.7 ui-monospace,SFMono-Regular,Menlo,monospace;word-spacing:5px}form{display:grid;gap:14px;margin:0}label{display:grid;gap:6px;font-weight:700}.confirmation{display:flex;align-items:flex-start;gap:10px;font-weight:650}.confirmation input{margin-top:5px;accent-color:var(--secondary)}.actions{display:flex;flex-wrap:wrap;gap:10px}button{min-height:44px;padding:10px 18px;border:1px solid transparent;border-radius:10px;background:var(--primary);color:var(--primary-foreground);cursor:pointer;font:800 15px/1 ui-sans-serif,system-ui,sans-serif}button.secondary{border-color:var(--border);background:var(--accent);color:var(--foreground)}button:hover{filter:brightness(1.04)}hr{width:100%;height:1px;margin:4px 0;border:0;background:var(--border)}h2{margin:0;font-size:20px}input[type=text],input:not([type]),textarea{width:100%;padding:12px;border:1px solid var(--border);border-radius:10px;background:color-mix(in srgb,var(--background) 76%,transparent);color:var(--foreground);font:14px/1.5 ui-sans-serif,system-ui,sans-serif}textarea{min-height:118px;resize:vertical;font-family:ui-monospace,SFMono-Regular,Menlo,monospace}code.inline{padding:2px 5px;border-radius:5px;background:color-mix(in srgb,var(--background) 76%,transparent);font-family:ui-monospace,SFMono-Regular,Menlo,monospace}.success{display:grid;place-items:center;width:38px;height:38px;border-radius:50%;background:var(--success);color:#03150a;font-size:23px;font-weight:900}.details{display:grid;gap:8px;padding:16px;border:1px solid var(--border);border-radius:14px;background:color-mix(in srgb,var(--background) 58%,transparent)}.details p{margin:0;color:var(--muted)}@media(max-width:500px){.shell{width:min(100% - 20px,720px)}.card{padding:22px}.actions button{width:100%}}</style>`;

function layout({ title, children }: { title: string; children: string }): string {
	return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${title}</title>${styles}</head>
<body><main class="shell"><section class="card">${children}</section></main></body></html>`;
}

function escapeHtml(value: string): string {
	return value
		.replaceAll('&', '&amp;')
		.replaceAll('<', '&lt;')
		.replaceAll('>', '&gt;')
		.replaceAll('"', '&quot;');
}

function page({
	state,
	mnemonic,
	currentWallet,
}: {
	state: string;
	mnemonic: string;
	currentWallet: SessionWallet | null;
}): string {
	const existingWallets = currentWallet
		? `<p class="lead">You already have a local session wallet at <code class="inline">${escapeHtml(currentWallet.address)}</code>. Creating or importing another wallet adds it to your local wallet list.</p>`
		: '';
	return layout({
		title: 'Sugar session wallet',
		children: `<p class="eyebrow">SUGAR MCP</p><h1 class="heading">Session wallet</h1>
<p class="notice">Keep this recovery phrase private. Do not paste it into an AI chat, MCP tool, or website.</p>
<p class="lead">Each wallet is shared by Sugar mainnet and testnet. Save the phrase offline, then confirm it. You can later import it into a compatible Sui wallet to recover the session-wallet funds.</p>${existingWallets}
<code class="recovery">${escapeHtml(mnemonic)}</code>

<form method="post" action="/save"><input type="hidden" name="state" value="${escapeHtml(state)}"><label>Name <input required name="name" maxlength="80" placeholder="My session wallet" aria-label="Session wallet name"></label><label class="confirmation"><input required type="checkbox" name="confirmed"> <span>I saved this recovery phrase somewhere private.</span></label><div class="actions"><button>Create session wallet</button></div></form>
<hr><h2>Recover an existing session wallet</h2><p class="lead">Use a recovery phrase you already saved. It stays on this local page.</p><form method="post" action="/recover"><input type="hidden" name="state" value="${escapeHtml(state)}"><label>Name <input required name="name" maxlength="80" placeholder="My recovered wallet" aria-label="Session wallet name"></label><textarea required name="mnemonic" placeholder="Enter the recovery phrase locally" aria-label="Recovery phrase"></textarea><div class="actions"><button class="secondary">Recover session wallet</button></div></form>
<hr><h2>Import a Sui private key</h2><p class="lead">Paste a standard <code class="inline">suiprivkey...</code> export only if you intentionally want this MCP to sign directly for that wallet. The key stays on this local page and is stored only in your operating-system keychain.</p><form method="post" action="/import-private-key" autocomplete="off"><input type="hidden" name="state" value="${escapeHtml(state)}"><label>Name <input required name="name" maxlength="80" placeholder="My imported wallet" aria-label="Session wallet name"></label><textarea required name="privateKey" placeholder="suiprivkey..." aria-label="Sui private key" autocomplete="off" spellcheck="false"></textarea><div class="actions"><button class="secondary">Import private key</button></div></form>`,
	});
}

function success({
	wallet,
	accountUrl,
}: {
	wallet: SessionWallet;
	accountUrl?: string | undefined;
}): string {
	const destination =
		accountUrl != null && accountUrl !== ''
			? (() => {
					const url = new URL(accountUrl);
					url.searchParams.set('addSessionWallet', wallet.address);
					url.searchParams.set('sessionWalletName', wallet.name);
					return url.toString();
				})()
			: undefined;
	return layout({
		title: 'Session wallet ready',
		children: `<p class="eyebrow">SUGAR MCP</p><div class="success" aria-hidden="true">✓</div><h1 class="heading">Session wallet ready</h1>
<p class="lead">Your ${wallet.source === 'created' ? 'new' : wallet.source === 'imported' ? 'recovered' : 'imported'} session wallet is ready to use for both Sugar mainnet and testnet.</p>
<div class="details"><p>Name</p><code class="inline">${escapeHtml(wallet.name)}</code><p>Address</p><code class="recovery">${escapeHtml(wallet.address)}</code><p>Session wallet details saved to <code class="inline">${escapeHtml(DISPLAY_FILE)}</code>.</p><p>The signing key is stored in your operating-system keychain, not in that file.</p></div>
	<p class="lead">${destination != null && destination !== '' ? `This wallet will be added to your account dashboard automatically. <a id="account-link" href="${escapeHtml(destination)}">Open account now</a>.` : 'You may close this window and return to your MCP client.'}</p>${destination != null && destination !== '' ? `<script>window.setTimeout(()=>{const link=document.getElementById('account-link');if(link instanceof HTMLAnchorElement){location.assign(link.href)}},900)</script>` : ''}`,
	});
}

function failure(message: string): string {
	return layout({
		title: 'Unable to save session wallet',
		children: `<p class="eyebrow">SUGAR MCP</p><h1 class="heading">Unable to save session wallet</h1><p class="notice">${escapeHtml(message)}</p><p class="lead">Close this tab and start the setup flow again from your MCP client.</p>`,
	});
}

function readForm(request: IncomingMessage): Promise<URLSearchParams> {
	return new Promise<URLSearchParams>((resolve, reject) => {
		let body = '';
		request.setEncoding('utf8');
		request.on('data', (chunk) => {
			body += chunk;
			if (body.length > SESSION_FORM_MAX_CODE_UNITS) {
				request.destroy();
			}
		});
		request.on('end', () => {
			resolve(new URLSearchParams(body));
		});
		request.on('error', reject);
	});
}

export async function createSessionWalletSetup({
	accountUrl,
}: SessionWalletSetupOptions = {}): Promise<void> {
	const resolvedTimeoutMs = resolvePositiveInteger({
		value: process.env[SESSION_SETUP_TIMEOUT_MS_ENV],
		name: 'Session wallet setup timeout',
		defaultValue: DEFAULT_SESSION_SETUP_TIMEOUT_MS,
	});
	const state = randomHex(WALLET_STATE_TOKEN_BYTES);
	const launchToken = randomHex(WALLET_STATE_TOKEN_BYTES);
	let phase: 'launch' | 'form' | 'closed' = 'launch';
	let mnemonic = '';
	const deadline = Date.now() + resolvedTimeoutMs;
	const currentWallet = await loadSessionWallet();
	const server = createServer(
		asyncRequestListener(async (request, response) => {
			const origin = loopbackOrigin(getLoopbackServerPort(server));
			response.setHeader('cache-control', 'no-store');
			response.setHeader('referrer-policy', 'same-origin');
			response.setHeader(
				'content-security-policy',
				"default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
			);
			if (
				request.headers.host !== new URL(origin).host ||
				(request.method === 'POST' && request.headers.origin !== origin)
			) {
				response.writeHead(403).end();
				return;
			}
			const url = new URL(request.url ?? '/', LOOPBACK_ORIGIN);
			if (request.method === 'GET' && url.pathname === '/') {
				response.writeHead(200, {
					'content-type': 'text/html; charset=utf-8',
					'cache-control': 'no-store',
				});
				response.end(
					layout({
						title: 'Set up session wallet',
						children: `<form method="post" action="/begin"><input type="hidden" name="token"><button>Continue to wallet setup</button></form><script>document.forms[0].elements.token.value=location.hash.slice(1);history.replaceState(null,'','/')</script>`,
					}),
				);
				return;
			}
			if (
				request.method !== 'POST' ||
				!['/begin', '/save', '/recover', '/import-private-key'].includes(url.pathname)
			) {
				response.writeHead(404).end();
				return;
			}
			try {
				const form = await readForm(request);
				if (url.pathname === '/begin') {
					const authorized = await sameState(form.get('token') ?? '', launchToken);
					if (!authorized || phase !== 'launch' || Date.now() >= deadline) {
						response.writeHead(403).end();
						return;
					}
					phase = 'form';
					mnemonic = generateMnemonic(wordlist, SESSION_MNEMONIC_ENTROPY_BITS);
					response.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
					response.end(page({ state, mnemonic, currentWallet }));
					return;
				}
				const authorized = await sameState(form.get('state') ?? '', state);
				if (!authorized || phase !== 'form' || Date.now() >= deadline) {
					response.writeHead(403).end();
					return;
				}
				phase = 'closed';
				const wallet =
					url.pathname === '/import-private-key'
						? await persistSessionWallet({
								signer: signerFromPrivateKey(form.get('privateKey')?.trim() ?? ''),
								source: 'private-key',
								name: form.get('name')?.trim() ?? '',
							})
						: await (async () => {
								const phrase =
									url.pathname === '/save'
										? mnemonic
										: (form.get('mnemonic')?.trim().replaceAll(/\s+/gu, ' ') ?? '');
								if (!validateMnemonic(phrase, wordlist)) {
									throw new TypeError('Invalid recovery phrase.');
								}
								if (url.pathname === '/save' && form.get('confirmed') !== 'on') {
									throw new Error('Confirm that you saved the recovery phrase.');
								}
								return persistMnemonicSessionWallet({
									mnemonic: phrase,
									source: url.pathname === '/save' ? 'created' : 'imported',
									name: form.get('name')?.trim() ?? '',
								});
							})();
				response.writeHead(200, {
					'content-type': 'text/html; charset=utf-8',
					'cache-control': 'no-store',
				});
				response.end(success({ wallet, accountUrl }));
				setTimeout(() => {
					server.close();
				}, SESSION_SETUP_CLOSE_DELAY_MS).unref();
			} catch (error) {
				response.writeHead(400, {
					'content-type': 'text/html; charset=utf-8',
					'cache-control': 'no-store',
				});
				response.end(
					failure(error instanceof Error ? error.message : 'Unable to save session wallet.'),
				);
			}
		}),
	);
	await new Promise<void>((resolve, reject) => {
		server.once('error', reject);
		server.listen(0, LOOPBACK_HOST, resolve);
	});
	const port = getLoopbackServerPort(server);
	const timeout = setTimeout(() => {
		phase = 'closed';
		server.close();
	}, resolvedTimeoutMs).unref();
	server.once('close', () => {
		clearTimeout(timeout);
	});
	try {
		await open(`${loopbackOrigin(port)}/#${launchToken}`);
	} catch {
		phase = 'closed';
		server.close();
		throw new Error(
			'Unable to open the local setup browser. Start setup again on a desktop with a default browser.',
		);
	}
}

function isSessionWallet(value: unknown): value is SessionWallet {
	return (
		isNonArrayRecord(value) &&
		typeof value['id'] === 'string' &&
		typeof value['name'] === 'string' &&
		typeof value['address'] === 'string' &&
		typeof value['createdAt'] === 'string' &&
		(value['source'] === 'created' ||
			value['source'] === 'imported' ||
			value['source'] === 'private-key')
	);
}
