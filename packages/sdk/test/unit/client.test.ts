// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { bcs } from '@mysten/sui/bcs';
import { CoreClient, type SuiClientTypes } from '@mysten/sui/client';
import { SuiGrpcClient } from '@mysten/sui/grpc';
import { Transaction } from '@mysten/sui/transactions';
import {
	deriveDynamicFieldID,
	fromHex,
	MOVE_STDLIB_ADDRESS,
	normalizeStructTag,
	normalizeSuiAddress,
	SUI_ADDRESS_LENGTH,
	SUI_FRAMEWORK_ADDRESS,
	SUI_TYPE_ARG,
} from '@mysten/sui/utils';
import { afterEach, assert, describe, expect, expectTypeOf, it, vi } from 'vitest';
import { sugar, type SugarClient } from '../../src/client.js';
import { COINS, OBJECT_IDS } from '../../src/configs/index.js';
import type * as CoinflipContract from '../../src/contracts/coinflip/coinflip.js';
import {
	CoinFlipSettingsKey,
	Parameters as GeneratedCoinflipParameters,
} from '../../src/contracts/coinflip/coinflip.js';
import { RedeemRequestCreatedEvent as GeneratedRedeemRequestCreatedEvent } from '../../src/contracts/core/sweethouse.js';
import {
	Parameters as GeneratedLimboParameters,
	LimboSettingsKey,
} from '../../src/contracts/limbo/limbo.js';
import {
	Game as GeneratedPvPCoinflipGame,
	PvpCoinflipRegistryKey,
} from '../../src/contracts/pvp-coinflip/pvp_coinflip.js';
import { TypeName } from '../../src/contracts/stdlib/type_name.js';
import { Coin } from '../../src/contracts/sui/coin.js';
import type { CreateGameBetOptions, SugarConfigOverrides } from '../../src/types/index.js';
import { createContractCallMock, getFirstMockArg, TEST_CONFIG } from '../utils.js';

const testAddress = (fill: string) => `0x${fill.repeat(64)}`;
const TEST_ADDRESS = testAddress('a');
const TEST_OBJECT_ID = testAddress('b');
const TEST_SPEC_ID = testAddress('c');

const COINFLIP_SETTINGS_FIELD_BCS = serializeDummyFieldKey(CoinFlipSettingsKey);
const LIMBO_SETTINGS_FIELD_BCS = serializeDummyFieldKey(LimboSettingsKey);
const PVP_COINFLIP_REGISTRY_FIELD_BCS = serializeDummyFieldKey(PvpCoinflipRegistryKey);

const SUI_TYPE_NAME_FIELD_BCS = TypeName.serialize({
	name: normalizeStructTag(COINS.testnet.sui.coinType).replace(/^0x/u, ''),
}).toBytes();

const TEST_MVR_PACKAGES: Record<string, string> = {
	'@suigar/core': TEST_CONFIG.packageIds.core,
	'@suigar/referral': TEST_CONFIG.packageIds.referral,
	'@suigar/coinflip': TEST_CONFIG.packageIds.coinflip,
	'@suigar/limbo': TEST_CONFIG.packageIds.limbo,
	'@suigar/plinko': TEST_CONFIG.packageIds.plinko,
	'@suigar/pvp-coinflip': TEST_CONFIG.packageIds.pvpCoinflip,
	'@suigar/range': TEST_CONFIG.packageIds.range,
	'@suigar/soccer': TEST_CONFIG.packageIds.soccer,
	'@suigar/wheel': TEST_CONFIG.packageIds.wheel,
};

const BASE_BET = { owner: '0x123', coinType: COINS.testnet.sui.coinType, stake: 1000 };

afterEach(() => {
	vi.resetModules();
});

function serializeDummyFieldKey(
	key: typeof CoinFlipSettingsKey | typeof LimboSettingsKey | typeof PvpCoinflipRegistryKey,
): Uint8Array {
	return key.serialize({ dummy_field: false }).toBytes();
}

function resolveTestMvrType(type: string): string {
	return normalizeStructTag(
		Object.entries(TEST_MVR_PACKAGES).reduce(
			(result, [name, address]) => result.replaceAll(name, address),
			type,
		),
	);
}

function createDynamicField(childId: string): SuiClientTypes.DynamicFieldEntry {
	return {
		fieldId: `${childId}-field`,
		name: {
			type: 'address',
			bcs: new Uint8Array(),
		},
		type: 'DynamicObject',
		valueType: `${SUI_FRAMEWORK_ADDRESS}::object::ID`,
		value: undefined,
		$kind: 'DynamicObject',
		childId,
	};
}

function createTypeNameDynamicField(
	childId: string,
	coinType = SUI_TYPE_ARG,
): SuiClientTypes.DynamicFieldEntry {
	return {
		fieldId: `${childId}-field`,
		name: {
			type: normalizeStructTag(`${MOVE_STDLIB_ADDRESS}::type_name::TypeName`),
			bcs: TypeName.serialize({ name: coinType }).toBytes(),
		},
		type: 'DynamicObject',
		valueType: `${TEST_CONFIG.packageIds.coinflip}::coinflip::Parameters<${coinType}>`,
		value: undefined,
		$kind: 'DynamicObject',
		childId,
	};
}

function createPvPCoinflipGameObject(gameId: string): SuiClientTypes.Object<{ content: true }> {
	return {
		objectId: gameId,
		version: '1',
		digest: `${gameId}-digest`,
		owner: {
			$kind: 'AddressOwner',
			AddressOwner: '0xowner',
		},
		type: `${TEST_CONFIG.packageIds.pvpCoinflip}::pvp_coinflip::Game<${SUI_TYPE_ARG}>`,
		content: new Uint8Array([1]),
		previousTransaction: undefined,
		objectBcs: undefined,
		json: undefined,
		display: undefined,
	};
}

function createCoinflipParametersObject({
	objectId,
	minStake,
}: {
	objectId: string;
	minStake: number | bigint;
}): SuiClientTypes.Object<{ content: true }> {
	return {
		objectId,
		version: '1',
		digest: `${objectId}-digest`,
		owner: {
			$kind: 'AddressOwner',
			AddressOwner: '0xowner',
		},
		type: `${TEST_CONFIG.packageIds.coinflip}::coinflip::Parameters<${SUI_TYPE_ARG}>`,
		content: GeneratedCoinflipParameters.serialize({
			id: objectId,
			house_edge: 100n,
			min_stake: BigInt(minStake),
			max_stake: 10_000n,
		}).toBytes(),
		previousTransaction: undefined,
		objectBcs: undefined,
		json: undefined,
		display: undefined,
	};
}

function createLimboParametersObject(objectId: string): SuiClientTypes.Object<{ content: true }> {
	return {
		objectId,
		version: '1',
		digest: `${objectId}-digest`,
		owner: {
			$kind: 'AddressOwner',
			AddressOwner: '0xowner',
		},
		type: `${TEST_CONFIG.packageIds.limbo}::limbo::Parameters<${SUI_TYPE_ARG}>`,
		content: GeneratedLimboParameters.serialize({
			id: objectId,
			min_stake: 25n,
			max_stake: 10_000n,
			max_payout: 100_000n,
			min_target_multiplier: {
				mant: 1n,
				exp: { bits: 52n },
				is_negative: false,
			},
			max_target_multiplier: {
				mant: 2n,
				exp: { bits: 52n },
				is_negative: false,
			},
			max_number_of_games: 10n,
			min_rtp: { mant: 95n, exp: { bits: 52n }, is_negative: false },
			max_rtp: { mant: 99n, exp: { bits: 52n }, is_negative: false },
		}).toBytes(),
		previousTransaction: undefined,
		objectBcs: undefined,
		json: undefined,
		display: undefined,
	};
}

function createObjectWithoutContent(objectId: string): SuiClientTypes.Object {
	return {
		objectId,
		version: '1',
		digest: `${objectId}-digest`,
		owner: {
			$kind: 'AddressOwner',
			AddressOwner: '0xowner',
		},
		type: `${TEST_CONFIG.packageIds.coinflip}::coinflip::Parameters<${SUI_TYPE_ARG}>`,
		content: undefined,
		previousTransaction: undefined,
		objectBcs: undefined,
		json: undefined,
		display: undefined,
	};
}

function createDynamicObjectFieldObject({
	childId,
	fieldId,
	nameBcs,
	nameType,
}: {
	childId: string;
	fieldId: string;
	nameBcs: Uint8Array;
	nameType: string;
}): SuiClientTypes.Object<{ content: true }> {
	const content = new Uint8Array(SUI_ADDRESS_LENGTH + nameBcs.length + SUI_ADDRESS_LENGTH);
	content.set(bcs.Address.serialize(normalizeSuiAddress(fieldId)).toBytes());
	content.set(nameBcs, SUI_ADDRESS_LENGTH);
	content.set(
		bcs.Address.serialize(normalizeSuiAddress(childId)).toBytes(),
		SUI_ADDRESS_LENGTH + nameBcs.length,
	);

	return {
		objectId: fieldId,
		version: '1',
		digest: `${fieldId}-digest`,
		owner: {
			$kind: 'AddressOwner',
			AddressOwner: '0xowner',
		},
		type: `${SUI_FRAMEWORK_ADDRESS}::dynamic_object_field::Field<${nameType}, ${SUI_FRAMEWORK_ADDRESS}::object::ID>`,
		content,
		previousTransaction: undefined,
		objectBcs: undefined,
		json: undefined,
		display: undefined,
	};
}

function createPvPCoinflipGameObjectWithoutContent(gameId: string): SuiClientTypes.Object {
	return {
		objectId: gameId,
		version: '1',
		digest: `${gameId}-digest`,
		owner: {
			$kind: 'AddressOwner',
			AddressOwner: '0xowner',
		},
		type: `${TEST_CONFIG.packageIds.pvpCoinflip}::pvp_coinflip::Game<${SUI_TYPE_ARG}>`,
		content: undefined,
		previousTransaction: undefined,
		objectBcs: undefined,
		json: undefined,
		display: undefined,
	};
}

type DecodedPvPCoinflipGame = ReturnType<typeof GeneratedPvPCoinflipGame.parse>;

function createDecodedPvPCoinflipGame(gameId: string): DecodedPvPCoinflipGame {
	return {
		id: gameId,
		creator: '0xcreator',
		creator_is_tails: false,
		is_private: false,
		creator_metadata: { contents: [] },
		joiner: '0xjoiner',
		winner: '0xwinner',
		stake_per_player: '1',
		house_edge_bps: '100',
		stake_pot: { value: '2' },
	};
}

type SugarTestClient = TestClient & { sugar: SugarClient };

class TestClient extends CoreClient {
	mockObjects: Array<Error | SuiClientTypes.Object | SuiClientTypes.Object<{ content: true }>> = [];

	mockDynamicFields: Array<SuiClientTypes.DynamicFieldEntry> = [];

	mockPage: { hasNextPage: boolean; cursor: string | null } = { hasNextPage: false, cursor: null };

	mockDynamicFieldsWithValues: Array<SuiClientTypes.DynamicFieldEntry<{ value: true }>> = [];

	mockDynamicFieldLookups: Array<{
		childId: string;
		nameBcs?: Uint8Array;
		nameType: string;
		parentId: string;
	}> = [];

	getDynamicObjectFieldCalls: Array<SuiClientTypes.GetDynamicObjectFieldOptions> = [];

	listDynamicFieldsCalls: Array<SuiClientTypes.ListDynamicFieldsOptions> = [];

	getObjectsCalls: Array<SuiClientTypes.GetObjectsOptions> = [];

	simulateTransactionCalls: Array<unknown> = [];

	mockSimulationResult: unknown;

	dynamicFieldObjectReads = 0;

	constructor() {
		super({
			network: 'testnet',
			base: new SuiGrpcClient({ network: 'testnet', baseUrl: 'https://sui.test' }),
		});
	}

	override mvr: SuiClientTypes.MvrMethods = {
		resolvePackage: ({ package: packageName }) =>
			Promise.resolve({
				package: TEST_MVR_PACKAGES[packageName] ?? packageName,
			}),
		resolveType: ({ type }) =>
			Promise.resolve({
				type: resolveTestMvrType(type),
			}),
		resolve: ({ packages = [], types = [] }) =>
			Promise.resolve({
				packages: Object.fromEntries(
					packages.map((packageName) => [
						packageName,
						{ package: TEST_MVR_PACKAGES[packageName] ?? packageName },
					]),
				),
				types: Object.fromEntries(types.map((type) => [type, { type: resolveTestMvrType(type) }])),
			}),
	};

	getObjects<Include extends SuiClientTypes.ObjectInclude = Record<string, never>>(
		options: SuiClientTypes.GetObjectsOptions<Include>,
	): Promise<SuiClientTypes.GetObjectsResponse<Include>>;
	getObjects(options: SuiClientTypes.GetObjectsOptions<SuiClientTypes.ObjectInclude>) {
		return Promise.try(() => {
			this.getObjectsCalls.push(options);
			return {
				objects: options.objectIds.map((objectId, index) => {
					const object = this.mockObjects.find((candidate) => {
						return (
							!(candidate instanceof Error) &&
							normalizeSuiAddress(candidate.objectId) === normalizeSuiAddress(objectId)
						);
					});
					if (object) {
						return object;
					}

					const dynamicFieldLookup =
						this.mockDynamicFieldLookups.find((lookup) => {
							if (!lookup.nameBcs) {
								return false;
							}

							return [lookup.parentId, normalizeSuiAddress(lookup.parentId)].some(
								(parentId) =>
									deriveDynamicFieldID(parentId, lookup.nameType, lookup.nameBcs!) === objectId,
							);
						}) ??
						(() => {
							const lookups = this.mockDynamicFieldLookups.filter((lookup) => lookup.nameBcs);
							return lookups[this.dynamicFieldObjectReads++ % lookups.length];
						})();
					if (dynamicFieldLookup?.nameBcs) {
						return createDynamicObjectFieldObject({
							childId: dynamicFieldLookup.childId,
							fieldId: objectId,
							nameBcs: dynamicFieldLookup.nameBcs,
							nameType: dynamicFieldLookup.nameType,
						});
					}

					return this.mockObjects[index] ?? new Error(`No object found for id ${objectId}`);
				}),
			};
		});
	}

	listCoins: CoreClient['listCoins'] = () =>
		Promise.resolve({
			objects: [],
			hasNextPage: false,
			cursor: null,
		});

	listOwnedObjects: CoreClient['listOwnedObjects'] = <
		Include extends SuiClientTypes.ObjectInclude,
	>() =>
		Promise.resolve({
			objects: [] as Array<SuiClientTypes.Object<Include>>,
			hasNextPage: false,
			cursor: null,
		});

	getBalance: CoreClient['getBalance'] = () =>
		Promise.resolve({
			balance: {
				coinType: SUI_TYPE_ARG,
				balance: '0',
				coinBalance: '0',
				addressBalance: '0',
			},
		});

	listBalances: CoreClient['listBalances'] = () =>
		Promise.resolve({
			balances: [],
			hasNextPage: false,
			cursor: null,
		});

	getCoinMetadata: CoreClient['getCoinMetadata'] = () =>
		Promise.resolve({
			coinMetadata: null,
		});

	getTransaction: CoreClient['getTransaction'] = () => {
		return Promise.try(() => {
			throw new Error('Not implemented.');
		});
	};

	executeTransaction: CoreClient['executeTransaction'] = () => {
		return Promise.try(() => {
			throw new Error('Not implemented.');
		});
	};

	simulateTransaction<
		Include extends SuiClientTypes.SimulateTransactionInclude = Record<string, never>,
	>(
		options: SuiClientTypes.SimulateTransactionOptions<Include>,
	): Promise<SuiClientTypes.SimulateTransactionResult<Include>>;
	simulateTransaction(
		options: SuiClientTypes.SimulateTransactionOptions<SuiClientTypes.SimulateTransactionInclude>,
	) {
		return Promise.try(() => {
			this.simulateTransactionCalls.push(options);
			return this.mockSimulationResult;
		});
	}

	getReferenceGasPrice: CoreClient['getReferenceGasPrice'] = () =>
		Promise.resolve({
			referenceGasPrice: '0',
			price: '1',
		});

	getCurrentSystemState: CoreClient['getCurrentSystemState'] = () =>
		Promise.resolve({
			systemState: {
				systemStateVersion: '1',
				epoch: '1',
				protocolVersion: '1',
				referenceGasPrice: '1',
				epochStartTimestampMs: '0',
				safeMode: false,
				safeModeStorageRewards: '0',
				safeModeComputationRewards: '0',
				safeModeStorageRebates: '0',
				safeModeNonRefundableStorageFee: '0',
				parameters: {
					epochDurationMs: '0',
					stakeSubsidyStartEpoch: '0',
					maxValidatorCount: '0',
					minValidatorJoiningStake: '0',
					validatorLowStakeThreshold: '0',
					validatorLowStakeGracePeriod: '0',
				},
				storageFund: {
					totalObjectStorageRebates: '0',
					nonRefundableBalance: '0',
				},
				stakeSubsidy: {
					balance: '0',
					distributionCounter: '0',
					currentDistributionAmount: '0',
					stakeSubsidyPeriodLength: '0',
					stakeSubsidyDecreaseRate: 0,
				},
			},
		} satisfies SuiClientTypes.GetCurrentSystemStateResponse);

	getProtocolConfig: CoreClient['getProtocolConfig'] = () =>
		Promise.resolve({
			protocolConfig: { protocolVersion: '1', featureFlags: {}, attributes: {} },
		});

	getChainIdentifier: CoreClient['getChainIdentifier'] = () =>
		Promise.resolve({
			chainIdentifier: 'testnet',
		} satisfies SuiClientTypes.GetChainIdentifierResponse);

	listDynamicFields<Include extends SuiClientTypes.DynamicFieldInclude = Record<string, never>>(
		options: SuiClientTypes.ListDynamicFieldsOptions<Include>,
	): Promise<SuiClientTypes.ListDynamicFieldsResponse<Include>>;
	listDynamicFields(
		options: SuiClientTypes.ListDynamicFieldsOptions<SuiClientTypes.DynamicFieldInclude>,
	) {
		return Promise.try(() => {
			this.listDynamicFieldsCalls.push(options);
			if (options.include?.value === true && this.mockDynamicFields.length > 0) {
				throw new Error('Missing value for dynamic field');
			}
			return {
				dynamicFields:
					options.include?.value === true
						? this.mockDynamicFieldsWithValues
						: this.mockDynamicFields,
				...this.mockPage,
			};
		});
	}

	override getDynamicObjectField<
		Include extends SuiClientTypes.ObjectInclude = Record<string, never>,
	>(
		options: SuiClientTypes.GetDynamicObjectFieldOptions<Include>,
	): Promise<SuiClientTypes.GetDynamicObjectFieldResponse<Include>>;
	override getDynamicObjectField(
		options: SuiClientTypes.GetDynamicObjectFieldOptions<SuiClientTypes.ObjectInclude>,
	) {
		return Promise.try(() => {
			const resolvedOptions = {
				...options,
				name: {
					...options.name,
					type: resolveTestMvrType(options.name.type),
				},
			};
			this.getDynamicObjectFieldCalls.push(resolvedOptions);
			const lookup = this.mockDynamicFieldLookups.find((entry) => {
				const nameTypes = [
					entry.nameType,
					`${SUI_FRAMEWORK_ADDRESS}::dynamic_object_field::Wrapper<${entry.nameType}>`,
				].map((type) => normalizeStructTag(type));
				return (
					entry.parentId === resolvedOptions.parentId &&
					nameTypes.includes(resolvedOptions.name.type)
				);
			});

			if (!lookup) {
				throw new Error(`No dynamic object field found for ${resolvedOptions.name.type}`);
			}

			const object = this.mockObjects.find((entry) => {
				return !(entry instanceof Error) && entry.objectId === lookup.childId;
			}) ?? {
				objectId: lookup.childId,
				version: '1',
				digest: `${lookup.childId}-digest`,
				owner: {
					$kind: 'AddressOwner',
					AddressOwner: '0xowner',
				},
				type: resolvedOptions.name.type,
				previousTransaction: undefined,
				objectBcs: undefined,
				json: undefined,
				display: undefined,
			};

			if (object instanceof Error) {
				throw object;
			}

			return {
				object,
			};
		});
	}

	resolveTransactionPlugin: CoreClient['resolveTransactionPlugin'] = () => async () => {};

	verifySignature: CoreClient['verifySignature'] = () => {
		throw new Error('Not implemented.');
	};

	getMoveFunction: CoreClient['getMoveFunction'] = () => {
		return Promise.try(() => {
			throw new Error('Not implemented.');
		});
	};

	defaultNameServiceName: CoreClient['defaultNameServiceName'] = () =>
		Promise.resolve({
			data: {
				name: null,
			},
		} satisfies SuiClientTypes.DefaultNameServiceNameResponse);

	resolveNameServiceAddress: CoreClient['resolveNameServiceAddress'] = () =>
		Promise.resolve({
			address: null,
		} satisfies SuiClientTypes.ResolveNameServiceAddressResponse);

	listTransactions: CoreClient['listTransactions'] = () => {
		throw new Error('Not implemented.');
	};

	listEvents: CoreClient['listEvents'] = () => {
		throw new Error('Not implemented.');
	};

	listCheckpoints: CoreClient['listCheckpoints'] = () => {
		throw new Error('Not implemented.');
	};
}

function createSugarTestClient({
	objects = [],
	dynamicFields = [],
	dynamicFieldLookups = [],
	...options
}: {
	objects?: SugarTestClient['mockObjects'];
	dynamicFields?: Array<SuiClientTypes.DynamicFieldEntry>;
	dynamicFieldLookups?: TestClient['mockDynamicFieldLookups'];
	partner?: string;
	cacheTtl?: number;
	config?: SugarConfigOverrides;
} = {}): SugarTestClient {
	const client = new TestClient();
	const pvpCoinflipPackageId =
		options.config?.packageIds?.pvpCoinflip ?? TEST_CONFIG.packageIds.pvpCoinflip;
	client.mockObjects = objects;
	client.mockDynamicFields = dynamicFields;
	client.mockDynamicFieldLookups = [
		{
			childId: TEST_CONFIG.registryIds.pvpCoinflip,
			parentId: OBJECT_IDS.testnet.sweetHouse,
			nameType: `${pvpCoinflipPackageId}::pvp_coinflip::PvpCoinflipRegistryKey`,
		},
		...dynamicFieldLookups,
	];

	return client.$extend(sugar(options));
}

async function refreshRegistryWhilePending() {
	const client = createSugarTestClient();
	const pending = Promise.withResolvers<void>();
	const getField = client.core.getDynamicObjectField.bind(client.core);
	const rpc = vi
		.spyOn(client.core, 'getDynamicObjectField')
		.mockImplementationOnce(async (options) => {
			await pending.promise;
			const { object } = await getField(options);
			return { object: { ...object, objectId: testAddress('a') } };
		});
	const initial = client.sugar.getPvPCoinflipGames();
	client.sugar.reset();
	await client.sugar.getPvPCoinflipGames();
	return { client, initial, pending, rpc };
}

describe('SugarClient', () => {
	it('isolates nested configuration returned for inspection', () => {
		const client = createSugarTestClient().sugar;
		const before = client.getConfig();
		const inspected = client.getConfig();
		inspected.packageIds.core = '0x123';
		inspected.objectIds.sweetHouse = '0x123';
		inspected.coins.sui.decimals = 0;
		expect(client.getConfig()).toEqual(before);
		expect(Object.getPrototypeOf(inspected.coins)).toBeNull();
	});
	it('treats explicit undefined extension and bet options like omitted options', () => {
		const defaultClient = new TestClient().$extend(
			sugar({ config: undefined, partner: undefined, cacheTtl: undefined }),
		);
		expect(defaultClient.sugar.getConfig()).toEqual(createSugarTestClient().sugar.getConfig());
		const client = new TestClient().$extend(
			sugar({
				config: { packageIds: { coinflip: TEST_CONFIG.packageIds.coinflip } },
				partner: undefined,
				cacheTtl: undefined,
			}),
		);
		const bet = {
			game: 'coinflip',
			owner: '0x123',
			coinType: COINS.testnet.sui.coinType,
			stake: 1000n,
			side: 'heads',
		} as const;

		expect(
			client.sugar.tx
				.createGameBet({
					...bet,
					metadata: undefined,
					gasBudget: undefined,
					cashStake: undefined,
					betCount: undefined,
					useGasCoin: undefined,
				})
				.getData(),
		).toEqual(client.sugar.tx.createGameBet(bet).getData());
	});

	it('creates an extension-compatible client surface', () => {
		const client = createSugarTestClient();

		expect(client.sugar).toBeDefined();
		expect(typeof client.sugar.serializeTransactionToBase64).toBe('function');
	});

	it('gets referral claim amounts by simulating the complete claim transaction', async () => {
		const client = createSugarTestClient();
		const claimCoinBcs = Coin.serialize({ id: TEST_OBJECT_ID, balance: { value: 123n } }).toBytes();
		client.mockSimulationResult = {
			$kind: 'Transaction',
			Transaction: {},
			commandResults: [
				{
					returnValues: [{ bcs: claimCoinBcs }],
					mutatedReferences: [],
				},
			],
		};

		await expect(
			client.sugar.view.referral.getCommission({
				owner: '0x123',
				coinType: SUI_TYPE_ARG,
			}),
		).resolves.toBe(123n);
		await expect(
			client.sugar.view.referral.getLevelUpUsdRewards({
				owner: '0x123',
			}),
		).resolves.toBe(123n);

		expect(client.simulateTransactionCalls).toHaveLength(2);

		client.mockSimulationResult = {
			$kind: 'FailedTransaction',
			FailedTransaction: {},
			commandResults: undefined,
		};
		await expect(
			client.sugar.view.referral.getCommission({
				owner: '0x123',
				coinType: SUI_TYPE_ARG,
			}),
		).resolves.toBe(0n);
	});

	it('rejects without simulating when a referral claim transaction fails to build', async () => {
		const client = createSugarTestClient();
		const owner = 'invalid-address';

		await expect(
			client.sugar.view.referral.getCommission({ owner, coinType: SUI_TYPE_ARG }),
		).rejects.toThrow('Invalid Sui address');
		await expect(client.sugar.view.referral.getLevelUpUsdRewards({ owner })).rejects.toThrow(
			'Invalid Sui address',
		);

		expect(client.simulateTransactionCalls).toHaveLength(0);
	});

	it('rejects referral claim reads when the provider fails', async () => {
		const client = createSugarTestClient();
		const error = new Error('provider unavailable');
		vi.spyOn(client.core, 'simulateTransaction').mockRejectedValueOnce(error);

		await expect(
			client.sugar.view.referral.getCommission({ owner: '0x123', coinType: SUI_TYPE_ARG }),
		).rejects.toBe(error);
	});

	it('injects the configured partner into standard-game metadata', async () => {
		const playV2 = createContractCallMock();

		vi.resetModules();
		vi.doMock('../../src/contracts/coinflip/coinflip.js', async (importOriginal) => {
			const actual = await importOriginal<typeof CoinflipContract>();
			return { ...actual, playV2 };
		});
		for (const contractPath of [
			'../../src/contracts/limbo/limbo.js',
			'../../src/contracts/plinko/plinko.js',
			'../../src/contracts/range/range.js',
			'../../src/contracts/wheel/wheel.js',
		]) {
			vi.doMock(contractPath, async (importOriginal) => importOriginal());
		}
		await import('../../src/transactions/coinflip.js');
		vi.doMock('../../src/contracts/pvp-coinflip/pvp_coinflip.js', async (importOriginal) =>
			importOriginal(),
		);
		const { sugar: mockedSugar } = await import('../../src/client.js');
		const partner = normalizeSuiAddress('0x456');
		const client = new TestClient().$extend(mockedSugar({ partner }));
		const coinType = client.sugar.getConfig().coins.sui.coinType;
		client.sugar.tx.createGameBet({
			game: 'coinflip',
			owner: '0x123',
			coinType,
			stake: 1000,
			side: 'heads',
		});

		const options = getFirstMockArg(playV2);
		expect(options.arguments[5]).toEqual(['partner']);
		expect(options.arguments[6]).toEqual([Array.from(fromHex(partner))]);
	});

	it.each([
		['not-an-address', 'Invalid partner address'],
		['', 'Partner must be a non-empty string'],
		[null, 'Partner must be a non-empty string'],
		[123, 'Partner must be a non-empty string'],
		[true, 'Partner must be a non-empty string'],
		[{}, 'Partner must be a non-empty string'],
	])('rejects an invalid configured partner address: %j', (partner, message) => {
		expect(() => new TestClient().$extend(Reflect.apply(sugar, undefined, [{ partner }]))).toThrow(
			new TypeError(message),
		);
	});

	it.each<CreateGameBetOptions>([
		{ ...BASE_BET, game: 'coinflip', side: 'heads' },
		{ ...BASE_BET, game: 'keno', configId: 0, picks: [1, 2] },
		{ ...BASE_BET, game: 'limbo', targetMultiplier: 2 },
		{ ...BASE_BET, game: 'plinko', configId: 0 },
		{ ...BASE_BET, game: 'range', leftPoint: 10, rightPoint: 20 },
		{ ...BASE_BET, game: 'soccer', configId: 0, countryId: 1, shotZoneId: 2 },
		{ ...BASE_BET, game: 'wheel', configId: 0 },
	])('routes a $game bet to its play_v2 call', (options) => {
		const client = createSugarTestClient({ config: { packageIds: TEST_CONFIG.packageIds } });
		const command = client.sugar.tx.createGameBet(options).getData().commands[1];

		assert(command?.$kind === 'MoveCall');
		expect(command.MoveCall.module).toBe(options.game);
		expect(command.MoveCall.function).toBe('play_v2');
	});

	it.each(['unknown', 'toString'])('rejects the unsupported standard game %s', (game) => {
		const client = createSugarTestClient().sugar;

		expect(() => {
			Reflect.apply(client.tx.createGameBet, undefined, [{ ...BASE_BET, game }]);
		}).toThrow(new RangeError(`Unsupported game: ${game}`));
	});

	it('exposes standard, PvP, and NFT transaction factories', () => {
		const coinType = COINS.testnet.sui.coinType;
		const client = createSugarTestClient({
			objects: [
				{
					...createPvPCoinflipGameObject('0x456'),
					type: `${TEST_CONFIG.packageIds.pvpCoinflip}::pvp_coinflip::Game<${coinType}>`,
					content: GeneratedPvPCoinflipGame.serialize({
						id: '0x456',
						creator: TEST_ADDRESS,
						creator_is_tails: false,
						is_private: false,
						creator_metadata: { contents: [] },
						joiner: '0x0',
						winner: '0x0',
						stake_per_player: '1',
						house_edge_bps: '100',
						stake_pot: { value: '2' },
					}).toBytes(),
				},
			],
		});

		expect(client.sugar.tx.createGameBet).toBeTypeOf('function');
		expect(client.sugar.tx.pvpCoinflip.createGame).toBeTypeOf('function');
		expect(client.sugar.tx.pvpCoinflip.joinGame).toBeTypeOf('function');
		expect(client.sugar.tx.pvpCoinflip.cancelGame).toBeTypeOf('function');
		expect(client.sugar.tx.nftV1.mint).toBeTypeOf('function');
		expect(client.sugar.tx.sweetHouse.deposit).toBeTypeOf('function');
		expect(client.sugar.tx.sweetHouse.redeemRequest).toBeTypeOf('function');
		expect(client.sugar.tx.sweetHouse.claimOwnRedeemRequestAfterDelay).toBeTypeOf('function');
		expect(
			client.sugar.tx.pvpCoinflip.createGame({
				owner: '0x123',
				coinType,
				stake: 1000,
				side: 'heads',
			}),
		).toBeInstanceOf(Transaction);
		expect(
			client.sugar.tx.pvpCoinflip.joinGame({
				owner: '0x123',
				coinType,
				gameId: '0x456',
			}),
		).toBeInstanceOf(Transaction);
		expect(
			client.sugar.tx.pvpCoinflip.cancelGame({
				owner: '0x123',
				coinType,
				gameId: '0x456',
			}),
		).toBeInstanceOf(Transaction);
		expect(
			client.sugar.tx.sweetHouse.deposit({
				owner: '0x123',
				coinType,
				amount: 1000,
			}),
		).toBeInstanceOf(Transaction);
		expect(
			client.sugar.tx.sweetHouse.redeemRequest({
				owner: '0x123',
				coinType,
				amount: 1000,
			}),
		).toBeInstanceOf(Transaction);
		expect(
			client.sugar.tx.sweetHouse.claimOwnRedeemRequestAfterDelay({
				owner: '0x123',
				coinType,
				requestId: '0x456',
			}),
		).toBeInstanceOf(Transaction);
	});

	it('loads typed game parameters through the SweetHouse settings object', async () => {
		const client = createSugarTestClient({
			objects: [createCoinflipParametersObject({ objectId: '0x111', minStake: 25n })],
			dynamicFields: [
				createTypeNameDynamicField('0x111', normalizeStructTag(COINS.testnet.sui.coinType)),
			],
			dynamicFieldLookups: [
				{
					nameBcs: COINFLIP_SETTINGS_FIELD_BCS,
					parentId: OBJECT_IDS.testnet.sweetHouse,
					nameType: `${TEST_CONFIG.packageIds.coinflip}::coinflip::CoinFlipSettingsKey`,
					childId: '0x222',
				},
				{
					nameBcs: SUI_TYPE_NAME_FIELD_BCS,
					parentId: '0x222',
					nameType: TypeName.name,
					childId: '0x111',
				},
			],
		});

		const parameters = await client.sugar.getGameParameters({
			game: 'coinflip',
			coinType: COINS.testnet.sui.coinType,
		});

		expect(parameters.min_stake).toBe('25');
		expect(parameters.house_edge).toBe('100');
		expect(client.getDynamicObjectFieldCalls).toHaveLength(2);
		expect(client.getDynamicObjectFieldCalls[0]?.name).toEqual({
			type: normalizeStructTag(
				CoinFlipSettingsKey.typeTag({
					package: TEST_CONFIG.packageIds.coinflip,
				}),
			),
			bcs: COINFLIP_SETTINGS_FIELD_BCS,
		});
		expect(client.getDynamicObjectFieldCalls[1]?.name).toEqual({
			type: TypeName.name,
			bcs: SUI_TYPE_NAME_FIELD_BCS,
		});
		const parametersCall = client.getDynamicObjectFieldCalls[1];
		assert.isDefined(parametersCall);
		expect(TypeName.parse(parametersCall.name.bcs).name).toBe(
			normalizeStructTag(COINS.testnet.sui.coinType).replace(/^0x/u, ''),
		);
		expect(client.listDynamicFieldsCalls).toHaveLength(0);
		expect(client.getObjectsCalls).toHaveLength(0);
	});

	it('loads game parameters with an overridden settings package key type', async () => {
		const coinflipPackageId = testAddress('1');
		const client = createSugarTestClient({
			config: {
				packageIds: {
					coinflip: coinflipPackageId,
				},
			},
			objects: [createCoinflipParametersObject({ objectId: '0x111', minStake: 25n })],
			dynamicFieldLookups: [
				{
					nameBcs: COINFLIP_SETTINGS_FIELD_BCS,
					parentId: OBJECT_IDS.testnet.sweetHouse,
					nameType: `${coinflipPackageId}::coinflip::CoinFlipSettingsKey`,
					childId: '0x222',
				},
				{
					nameBcs: SUI_TYPE_NAME_FIELD_BCS,
					parentId: '0x222',
					nameType: TypeName.name,
					childId: '0x111',
				},
			],
		});

		const parameters = await client.sugar.getGameParameters({
			game: 'coinflip',
			coinType: COINS.testnet.sui.coinType,
		});

		expect(parameters.min_stake).toBe('25');
		expect(client.getDynamicObjectFieldCalls[0]?.name).toEqual({
			type: normalizeStructTag(
				CoinFlipSettingsKey.typeTag({
					package: coinflipPackageId,
				}),
			),
			bcs: COINFLIP_SETTINGS_FIELD_BCS,
		});
	});

	it('decodes generated Move floats in game parameters into numbers', async () => {
		const client = createSugarTestClient({
			objects: [createLimboParametersObject('0x111')],
			dynamicFieldLookups: [
				{
					nameBcs: LIMBO_SETTINGS_FIELD_BCS,
					parentId: OBJECT_IDS.testnet.sweetHouse,
					nameType: `${TEST_CONFIG.packageIds.limbo}::limbo::LimboSettingsKey`,
					childId: '0x222',
				},
				{
					nameBcs: SUI_TYPE_NAME_FIELD_BCS,
					parentId: '0x222',
					nameType: TypeName.name,
					childId: '0x111',
				},
			],
		});

		const parameters = await client.sugar.getGameParameters({
			game: 'limbo',
			coinType: COINS.testnet.sui.coinType,
		});

		expectTypeOf(parameters.min_target_multiplier).toEqualTypeOf<number>();
		expectTypeOf(parameters.max_target_multiplier).toEqualTypeOf<number>();
		expect(parameters.min_target_multiplier).toBe(1);
		expect(parameters.max_target_multiplier).toBe(2);
		expect(parameters.min_rtp).toBe(95);
		expect(parameters.max_rtp).toBe(99);
	});

	it.each([undefined, null])(
		'throws the game and coin type when parameters content is %s',
		async (content) => {
			const object = createObjectWithoutContent('0x111');
			Reflect.set(object, 'content', content);
			const client = createSugarTestClient({
				objects: [object],
				dynamicFieldLookups: [
					{
						nameBcs: COINFLIP_SETTINGS_FIELD_BCS,
						parentId: OBJECT_IDS.testnet.sweetHouse,
						nameType: `${TEST_CONFIG.packageIds.coinflip}::coinflip::CoinFlipSettingsKey`,
						childId: '0x222',
					},
					{
						nameBcs: SUI_TYPE_NAME_FIELD_BCS,
						parentId: '0x222',
						nameType: TypeName.name,
						childId: '0x111',
					},
				],
			});

			await expect(
				client.sugar.getGameParameters({
					game: 'coinflip',
					coinType: COINS.testnet.sui.coinType,
				}),
			).rejects.toThrow(
				`Missing parameters object content for coinflip and coin type ${normalizeStructTag(
					COINS.testnet.sui.coinType,
				)}`,
			);
		},
	);

	it('rejects an unsupported game', async () => {
		await expect(
			createSugarTestClient().sugar.getGameParameters({
				// @ts-expect-error -- Untyped callers can pass an unknown game.
				game: 'roulette',
				coinType: COINS.testnet.sui.coinType,
			}),
		).rejects.toThrow(new RangeError('Unsupported game: roulette'));
	});

	it('caches settings ids and game parameters until ignored', async () => {
		const client = createSugarTestClient({
			objects: [createCoinflipParametersObject({ objectId: '0x111', minStake: 25n })],
			dynamicFields: [
				createTypeNameDynamicField('0x111', normalizeStructTag(COINS.testnet.sui.coinType)),
			],
			dynamicFieldLookups: [
				{
					nameBcs: COINFLIP_SETTINGS_FIELD_BCS,
					parentId: OBJECT_IDS.testnet.sweetHouse,
					nameType: `${TEST_CONFIG.packageIds.coinflip}::coinflip::CoinFlipSettingsKey`,
					childId: '0x222',
				},
				{
					nameBcs: SUI_TYPE_NAME_FIELD_BCS,
					parentId: '0x222',
					nameType: TypeName.name,
					childId: '0x111',
				},
			],
		});

		await client.sugar.getGameParameters({
			game: 'coinflip',
			coinType: COINS.testnet.sui.coinType,
		});
		await client.sugar.getGameParameters({
			game: 'coinflip',
			coinType: COINS.testnet.sui.coinType,
		});

		expect(client.getDynamicObjectFieldCalls).toHaveLength(2);
		expect(client.listDynamicFieldsCalls).toHaveLength(0);
		expect(client.getObjectsCalls).toHaveLength(0);

		client.mockObjects = [createCoinflipParametersObject({ objectId: '0x333', minStake: 50n })];
		client.mockDynamicFieldLookups.at(-1)!.childId = '0x333';

		const refreshed = await client.sugar.getGameParameters({
			game: 'coinflip',
			coinType: COINS.testnet.sui.coinType,
			ignoreCache: true,
		});

		expect(refreshed.min_stake).toBe('50');
		expect(client.getDynamicObjectFieldCalls).toHaveLength(4);
		expect(client.listDynamicFieldsCalls).toHaveLength(0);
		expect(client.getObjectsCalls).toHaveLength(0);
	});

	it.each([
		['first', 'second'],
		['second', 'first'],
	] as const)(
		'keeps the shared parameter read when the %s caller aborts',
		async (abortingCaller, remainingCaller) => {
			const client = createSugarTestClient({
				objects: [createCoinflipParametersObject({ objectId: '0x111', minStake: 25n })],
				dynamicFieldLookups: [
					{
						parentId: OBJECT_IDS.testnet.sweetHouse,
						nameType: `${TEST_CONFIG.packageIds.coinflip}::coinflip::CoinFlipSettingsKey`,
						childId: '0x222',
					},
					{ parentId: '0x222', nameType: TypeName.name, childId: '0x111' },
				],
			});
			const pending = Promise.withResolvers<void>();
			const getField = client.core.getDynamicObjectField.bind(client.core);
			const rpc = vi
				.spyOn(client.core, 'getDynamicObjectField')
				.mockImplementationOnce(async (options) => {
					await pending.promise;
					options.signal?.throwIfAborted();
					return getField(options);
				});
			const options = { game: 'coinflip', coinType: COINS.testnet.sui.coinType } as const;
			const controllers = { first: new AbortController(), second: new AbortController() };
			const reads = {
				first: client.sugar.getGameParameters({ ...options, signal: controllers.first.signal }),
				second: client.sugar.getGameParameters({ ...options, signal: controllers.second.signal }),
			};
			const reason = new Error('Cancelled parameter read');
			controllers[abortingCaller].abort(reason);
			try {
				expect(rpc).toHaveBeenCalledTimes(1);
				await expect(reads[abortingCaller]).rejects.toBe(reason);
			} finally {
				pending.resolve();
			}
			const parameters = await reads[remainingCaller];
			expect(parameters.min_stake).toBe('25');
			await expect(client.sugar.getGameParameters(options)).resolves.toBe(parameters);
			expect(rpc).toHaveBeenCalledTimes(2);
		},
	);

	it('resets the extension cache', async () => {
		const client = createSugarTestClient({
			objects: [createCoinflipParametersObject({ objectId: '0x111', minStake: 25n })],
			dynamicFields: [
				createTypeNameDynamicField('0x111', normalizeStructTag(COINS.testnet.sui.coinType)),
			],
			dynamicFieldLookups: [
				{
					nameBcs: COINFLIP_SETTINGS_FIELD_BCS,
					parentId: OBJECT_IDS.testnet.sweetHouse,
					nameType: `${TEST_CONFIG.packageIds.coinflip}::coinflip::CoinFlipSettingsKey`,
					childId: '0x222',
				},
				{
					nameBcs: SUI_TYPE_NAME_FIELD_BCS,
					parentId: '0x222',
					nameType: TypeName.name,
					childId: '0x111',
				},
			],
		});

		const first = await client.sugar.getGameParameters({
			game: 'coinflip',
			coinType: COINS.testnet.sui.coinType,
		});

		client.mockObjects = [createCoinflipParametersObject({ objectId: '0x111', minStake: 50n })];
		client.sugar.reset();

		const second = await client.sugar.getGameParameters({
			game: 'coinflip',
			coinType: COINS.testnet.sui.coinType,
		});

		expect(first.min_stake).toBe('25');
		expect(second.min_stake).toBe('50');
		expect(client.getDynamicObjectFieldCalls).toHaveLength(4);
		expect(client.listDynamicFieldsCalls).toHaveLength(0);
		expect(client.getObjectsCalls).toHaveLength(0);
	});

	it.each([{ cacheTtl: 0 }, { cacheTtl: -1 }])(
		'does not cache game parameters when cacheTtl is $cacheTtl',
		async ({ cacheTtl }) => {
			const client = createSugarTestClient({
				cacheTtl,
				objects: [createCoinflipParametersObject({ objectId: '0x111', minStake: 25n })],
				dynamicFields: [
					createTypeNameDynamicField('0x111', normalizeStructTag(COINS.testnet.sui.coinType)),
				],
				dynamicFieldLookups: [
					{
						nameBcs: COINFLIP_SETTINGS_FIELD_BCS,
						parentId: OBJECT_IDS.testnet.sweetHouse,
						nameType: `${TEST_CONFIG.packageIds.coinflip}::coinflip::CoinFlipSettingsKey`,
						childId: '0x222',
					},
					{
						nameBcs: SUI_TYPE_NAME_FIELD_BCS,
						parentId: '0x222',
						nameType: TypeName.name,
						childId: '0x111',
					},
				],
			});

			const first = await client.sugar.getGameParameters({
				game: 'coinflip',
				coinType: COINS.testnet.sui.coinType,
			});

			client.mockObjects = [createCoinflipParametersObject({ objectId: '0x111', minStake: 50n })];

			const second = await client.sugar.getGameParameters({
				game: 'coinflip',
				coinType: COINS.testnet.sui.coinType,
			});

			expect(client.getDynamicObjectFieldCalls).toHaveLength(4);
			expect(first.min_stake).toBe('25');
			expect(second.min_stake).toBe('50');
			expect(client.listDynamicFieldsCalls).toHaveLength(0);
			expect(client.getObjectsCalls).toHaveLength(0);
		},
	);

	it('shares game parameter cache by extension name through the base Mysten client', async () => {
		const baseClient = new TestClient();
		baseClient.mockObjects = [createCoinflipParametersObject({ objectId: '0x111', minStake: 25n })];
		baseClient.mockDynamicFields = [
			createTypeNameDynamicField('0x111', normalizeStructTag(COINS.testnet.sui.coinType)),
		];
		baseClient.mockDynamicFieldLookups = [
			{
				nameBcs: COINFLIP_SETTINGS_FIELD_BCS,
				parentId: OBJECT_IDS.testnet.sweetHouse,
				nameType: `${TEST_CONFIG.packageIds.coinflip}::coinflip::CoinFlipSettingsKey`,
				childId: '0x222',
			},
			{
				nameBcs: SUI_TYPE_NAME_FIELD_BCS,
				parentId: '0x222',
				nameType: TypeName.name,
				childId: '0x111',
			},
		];
		const first = baseClient.$extend(sugar({ name: 'shared' }));
		const second = baseClient.$extend(sugar({ name: 'shared' }));

		await first.shared.getGameParameters({
			game: 'coinflip',
			coinType: COINS.testnet.sui.coinType,
		});
		await second.shared.getGameParameters({
			game: 'coinflip',
			coinType: COINS.testnet.sui.coinType,
		});

		expect(baseClient.getDynamicObjectFieldCalls).toHaveLength(2);
		expect(baseClient.listDynamicFieldsCalls).toHaveLength(0);
		expect(baseClient.getObjectsCalls).toHaveLength(0);
	});

	it('keeps game parameter cache entries separate across extension names', async () => {
		const baseClient = new TestClient();
		baseClient.mockObjects = [createCoinflipParametersObject({ objectId: '0x111', minStake: 25n })];
		baseClient.mockDynamicFields = [
			createTypeNameDynamicField('0x111', normalizeStructTag(COINS.testnet.sui.coinType)),
		];
		baseClient.mockDynamicFieldLookups = [
			{
				nameBcs: COINFLIP_SETTINGS_FIELD_BCS,
				parentId: OBJECT_IDS.testnet.sweetHouse,
				nameType: `${TEST_CONFIG.packageIds.coinflip}::coinflip::CoinFlipSettingsKey`,
				childId: '0x222',
			},
			{
				nameBcs: SUI_TYPE_NAME_FIELD_BCS,
				parentId: '0x222',
				nameType: TypeName.name,
				childId: '0x111',
			},
		];
		const first = baseClient.$extend(sugar({ name: 'first' }));
		const second = baseClient.$extend(sugar({ name: 'second' }));

		await first.first.getGameParameters({
			game: 'coinflip',
			coinType: COINS.testnet.sui.coinType,
		});
		await second.second.getGameParameters({
			game: 'coinflip',
			coinType: COINS.testnet.sui.coinType,
		});

		expect(baseClient.getDynamicObjectFieldCalls).toHaveLength(4);
		expect(baseClient.listDynamicFieldsCalls).toHaveLength(0);
		expect(baseClient.getObjectsCalls).toHaveLength(0);
	});

	it('keeps game parameter cache entries separate across settings package overrides', async () => {
		const coinflipPackageId = testAddress('1');
		const baseClient = new TestClient();
		baseClient.mockObjects = [createCoinflipParametersObject({ objectId: '0x111', minStake: 25n })];
		baseClient.mockDynamicFieldLookups = [
			{
				nameBcs: COINFLIP_SETTINGS_FIELD_BCS,
				parentId: OBJECT_IDS.testnet.sweetHouse,
				nameType: `${TEST_CONFIG.packageIds.coinflip}::coinflip::CoinFlipSettingsKey`,
				childId: '0x222',
			},
			{
				nameBcs: SUI_TYPE_NAME_FIELD_BCS,
				parentId: '0x222',
				nameType: TypeName.name,
				childId: '0x111',
			},
			{
				nameBcs: COINFLIP_SETTINGS_FIELD_BCS,
				parentId: OBJECT_IDS.testnet.sweetHouse,
				nameType: `${coinflipPackageId}::coinflip::CoinFlipSettingsKey`,
				childId: '0x333',
			},
			{
				nameBcs: SUI_TYPE_NAME_FIELD_BCS,
				parentId: '0x333',
				nameType: TypeName.name,
				childId: '0x111',
			},
		];
		const first = baseClient.$extend(sugar({ name: 'shared' }));
		const second = baseClient.$extend(
			sugar({
				name: 'shared',
				config: {
					packageIds: {
						coinflip: coinflipPackageId,
					},
				},
			}),
		);

		await first.shared.getGameParameters({
			game: 'coinflip',
			coinType: COINS.testnet.sui.coinType,
		});
		await second.shared.getGameParameters({
			game: 'coinflip',
			coinType: COINS.testnet.sui.coinType,
		});

		expect(baseClient.getDynamicObjectFieldCalls).toHaveLength(4);
		expect(baseClient.getDynamicObjectFieldCalls[0]?.name.type).toBe(
			normalizeStructTag(`${TEST_CONFIG.packageIds.coinflip}::coinflip::CoinFlipSettingsKey`),
		);
		expect(baseClient.getDynamicObjectFieldCalls[2]?.name.type).toBe(
			normalizeStructTag(`${coinflipPackageId}::coinflip::CoinFlipSettingsKey`),
		);
		expect(baseClient.listDynamicFieldsCalls).toHaveLength(0);
		expect(baseClient.getObjectsCalls).toHaveLength(0);
	});

	it.each([undefined, {}, { signal: new AbortController().signal }])(
		'uses the default PvP page size for options %o',
		async (options) => {
			const client = createSugarTestClient();
			await client.sugar.getPvPCoinflipGamesPage(options);
			expect(client.listDynamicFieldsCalls[0]).toMatchObject({ limit: 50 });
		},
	);

	it('decodes PvP Coinflip games from one registry page without fetching their objects', async () => {
		const client = createSugarTestClient();
		const signal = new AbortController().signal;
		const coinType = COINS.testnet.sui.coinType;
		const valueType = `${TEST_CONFIG.packageIds.pvpCoinflip}::pvp_coinflip::Game<${coinType}>`;
		const game = {
			...createDecodedPvPCoinflipGame(TEST_OBJECT_ID),
			creator: TEST_ADDRESS,
			joiner: normalizeSuiAddress('0x0'),
			winner: normalizeSuiAddress('0x0'),
		};
		client.mockPage = { hasNextPage: true, cursor: 'next' };
		const page = await client.sugar.getPvPCoinflipGamesPage();
		expect(page).toEqual({ games: [], cursor: 'next', hasNextPage: true });
		client.mockPage = { hasNextPage: false, cursor: 'last' };
		client.mockDynamicFieldsWithValues = [
			{
				...createDynamicField(TEST_OBJECT_ID),
				$kind: 'DynamicObject',
				childId: TEST_OBJECT_ID,
				valueType,
				value: { type: valueType, bcs: GeneratedPvPCoinflipGame.serialize(game).toBytes() },
			},
		];

		const options = { limit: 1, cursor: page.cursor, signal };
		const games = [{ ...game, coin_type: normalizeStructTag(coinType) }];
		await expect(client.sugar.getPvPCoinflipGamesPage(options)).resolves.toEqual({
			games,
			hasNextPage: false,
			cursor: 'last',
		});
		await expect(client.sugar.getPvPCoinflipGames(options)).resolves.toEqual(games);
		expect(client.listDynamicFieldsCalls).toHaveLength(3);
		expect(client.listDynamicFieldsCalls.at(-1)).toEqual({
			parentId: TEST_CONFIG.registryIds.pvpCoinflip,
			...options,
			include: { value: true },
		});
		expect(client.getObjectsCalls).toHaveLength(0);
	});

	it('resolves the pvp coinflip registry with the default package key type', async () => {
		const client = createSugarTestClient();

		await client.sugar.getPvPCoinflipGames();

		expect(client.getDynamicObjectFieldCalls[0]?.name).toEqual({
			type: normalizeStructTag(
				PvpCoinflipRegistryKey.typeTag({
					package: TEST_CONFIG.packageIds.pvpCoinflip,
				}),
			),
			bcs: PVP_COINFLIP_REGISTRY_FIELD_BCS,
		});
		expect(client.listDynamicFieldsCalls[0]?.parentId).toBe(TEST_CONFIG.registryIds.pvpCoinflip);
	});

	it('resolves the pvp coinflip registry with an overridden package key type', async () => {
		const pvpCoinflipPackageId = testAddress('2');
		const client = createSugarTestClient({
			config: {
				packageIds: {
					pvpCoinflip: pvpCoinflipPackageId,
				},
			},
		});

		await client.sugar.getPvPCoinflipGames();

		expect(client.getDynamicObjectFieldCalls[0]?.name).toEqual({
			type: normalizeStructTag(
				PvpCoinflipRegistryKey.typeTag({
					package: pvpCoinflipPackageId,
				}),
			),
			bcs: PVP_COINFLIP_REGISTRY_FIELD_BCS,
		});
		expect(client.listDynamicFieldsCalls[0]?.parentId).toBe(TEST_CONFIG.registryIds.pvpCoinflip);
	});

	it('caches the pvp coinflip registry id through the base Mysten client', async () => {
		const client = createSugarTestClient();

		await client.sugar.getPvPCoinflipGames();
		await client.sugar.getPvPCoinflipGames();

		expect(client.getDynamicObjectFieldCalls).toHaveLength(1);
		expect(client.listDynamicFieldsCalls).toHaveLength(2);
		expect(client.listDynamicFieldsCalls[0]?.parentId).toBe(TEST_CONFIG.registryIds.pvpCoinflip);
		expect(client.listDynamicFieldsCalls[1]?.parentId).toBe(TEST_CONFIG.registryIds.pvpCoinflip);
	});

	it.each([
		['first', 'second'],
		['second', 'first'],
	] as const)(
		'keeps the shared registry lookup when the %s caller aborts',
		async (abortingCaller, remainingCaller) => {
			const client = createSugarTestClient();
			const pending = Promise.withResolvers<void>();
			const getField = client.core.getDynamicObjectField.bind(client.core);
			const rpc = vi
				.spyOn(client.core, 'getDynamicObjectField')
				.mockImplementationOnce(async (options) => {
					await pending.promise;
					options.signal?.throwIfAborted();
					return getField(options);
				});
			const controllers = { first: new AbortController(), second: new AbortController() };
			const reads = {
				first: client.sugar.getPvPCoinflipGames({ signal: controllers.first.signal }),
				second: client.sugar.getPvPCoinflipGames({ signal: controllers.second.signal }),
			};
			const reason = new Error('Cancelled lobby read');
			controllers[abortingCaller].abort(reason);
			try {
				await expect(reads[abortingCaller]).rejects.toBe(reason);
				expect(client.listDynamicFieldsCalls).toHaveLength(0);
			} finally {
				pending.resolve();
			}
			await expect(reads[remainingCaller]).resolves.toEqual([]);
			expect(client.listDynamicFieldsCalls).toHaveLength(1);
			expect(client.listDynamicFieldsCalls[0]?.signal).toBe(controllers[remainingCaller].signal);
			await client.sugar.getPvPCoinflipGames();
			expect(rpc).toHaveBeenCalledTimes(1);
			expect(rpc.mock.calls[0]?.[0].signal).toBeUndefined();
		},
	);

	describe('registry reads across reset', () => {
		it('keeps the refreshed registry when the previous lookup resolves', async () => {
			const { client, initial, pending, rpc } = await refreshRegistryWhilePending();
			pending.resolve();
			await initial;
			expect(client.listDynamicFieldsCalls.at(-1)?.parentId).toBe(testAddress('a'));
			await client.sugar.getPvPCoinflipGames();
			expect(rpc).toHaveBeenCalledTimes(2);
			expect(client.listDynamicFieldsCalls.at(-1)?.parentId).toBe(
				TEST_CONFIG.registryIds.pvpCoinflip,
			);
		});

		it('keeps the refreshed registry when the previous lookup rejects', async () => {
			const { client, initial, pending, rpc } = await refreshRegistryWhilePending();
			const error = new Error('Superseded registry read failed');
			pending.reject(error);
			await expect(initial).rejects.toBe(error);
			await client.sugar.getPvPCoinflipGames();
			expect(rpc).toHaveBeenCalledTimes(2);
			expect(client.listDynamicFieldsCalls.at(-1)?.parentId).toBe(
				TEST_CONFIG.registryIds.pvpCoinflip,
			);
		});
	});

	it('rejects an already aborted lobby read before requesting the registry', async () => {
		const client = createSugarTestClient();
		const reason = new Error('Cancelled lobby read');
		await expect(
			client.sugar.getPvPCoinflipGames({ signal: AbortSignal.abort(reason) }),
		).rejects.toBe(reason);
		expect(client.getDynamicObjectFieldCalls).toHaveLength(0);
		expect(client.listDynamicFieldsCalls).toHaveLength(0);
	});

	it('keeps pvp coinflip registry cache entries separate across package overrides', async () => {
		const pvpCoinflipPackageId = testAddress('2');
		const baseClient = new TestClient();
		baseClient.mockDynamicFieldLookups = [
			{
				childId: '0x111',
				parentId: OBJECT_IDS.testnet.sweetHouse,
				nameType: `${TEST_CONFIG.packageIds.pvpCoinflip}::pvp_coinflip::PvpCoinflipRegistryKey`,
			},
			{
				childId: '0x222',
				parentId: OBJECT_IDS.testnet.sweetHouse,
				nameType: `${pvpCoinflipPackageId}::pvp_coinflip::PvpCoinflipRegistryKey`,
			},
		];
		const first = baseClient.$extend(sugar({ name: 'shared' }));
		const second = baseClient.$extend(
			sugar({
				name: 'shared',
				config: {
					packageIds: {
						pvpCoinflip: pvpCoinflipPackageId,
					},
				},
			}),
		);

		await first.shared.getPvPCoinflipGames();
		await second.shared.getPvPCoinflipGames();

		expect(baseClient.getDynamicObjectFieldCalls).toHaveLength(2);
		expect(baseClient.listDynamicFieldsCalls.map(({ parentId }) => parentId)).toEqual([
			'0x111',
			'0x222',
		]);
	});

	it('forwards signal from getPvPCoinflipGames options into getObjects', async () => {
		const client = createSugarTestClient({
			objects: [createPvPCoinflipGameObject('0xopen')],
			dynamicFields: [createDynamicField('0xopen')],
		});
		const controller = new AbortController();
		const getObjectsSpy = vi.spyOn(client, 'getObjects');
		vi.spyOn(client.sugar.bcs.PvPCoinflipGame, 'parse').mockReturnValueOnce(
			createDecodedPvPCoinflipGame('0xopen'),
		);

		await client.sugar.getPvPCoinflipGames({
			limit: 1,
			signal: controller.signal,
		});

		expect(getObjectsSpy).toHaveBeenCalledWith(
			expect.objectContaining({
				objectIds: ['0xopen'],
				signal: controller.signal,
				include: { content: true },
			}),
		);
	});

	it('falls back to object reads and skips unavailable games when field values are missing', async () => {
		const client = createSugarTestClient({
			objects: [
				createPvPCoinflipGameObject('0xopen'),
				new Error('boom'),
				createPvPCoinflipGameObject('0xpending'),
			],
			dynamicFields: [
				createDynamicField('0xopen'),
				createDynamicField('0xbroken'),
				createDynamicField('0xpending'),
			],
		});
		vi.spyOn(client.sugar.bcs.PvPCoinflipGame, 'parse')
			.mockReturnValueOnce(createDecodedPvPCoinflipGame('0xopen'))
			.mockReturnValueOnce(createDecodedPvPCoinflipGame('0xpending'));

		client.mockPage = { hasNextPage: true, cursor: 'after-fallback' };
		const { games, cursor, hasNextPage } = await client.sugar.getPvPCoinflipGamesPage();
		expect({ cursor, hasNextPage }).toEqual(client.mockPage);
		expect(games).toHaveLength(2);
		expect(games.map((game) => game.id)).toEqual(['0xopen', '0xpending']);
		expect(client.listDynamicFieldsCalls.map(({ include }) => include?.value)).toEqual([
			true,
			false,
		]);
		expect(client.getObjectsCalls).toHaveLength(1);
	});

	it('exposes BCS schemas under their current event keys', () => {
		const client = createSugarTestClient();

		expect(client.sugar.bcs.NftV1Factory).toBeDefined();
		expect(client.sugar.bcs.NftV1).toBeDefined();
		expect(
			client.sugar.bcs.NftV1Factory.parse(
				client.sugar.bcs.NftV1Factory.serialize({
					id: TEST_OBJECT_ID,
					specs: {
						contents: [
							{
								key: TEST_SPEC_ID,
								value: {
									id: TEST_SPEC_ID,
									name: 'Sugar Cane',
									description: 'A Sugar NFT V1',
									url: { url: 'https://sugar.win/cane.png' },
									supply: 500n,
									available: 494n,
									price: 15n,
								},
							},
						],
					},
				}).toBytes(),
			).specs.contents[0]?.value.url.url,
		).toBe('https://sugar.win/cane.png');
		expect(client.sugar.bcs.PvPCoinflipGame).toBeDefined();
		expect(client.sugar.bcs.BetResultEvent).toBeDefined();
		expect(client.sugar.bcs.PvPCoinflipGameCreatedEvent).toBeDefined();
		expect(client.sugar.bcs.PvPCoinflipGameResolvedEvent).toBeDefined();
		expect(client.sugar.bcs.PvPCoinflipGameCancelledEvent).toBeDefined();
		const redeemRequestEvent = client.sugar.bcs.RedeemRequestCreatedEvent.parse(
			GeneratedRedeemRequestCreatedEvent.serialize({
				request_id: TEST_OBJECT_ID,
				player: TEST_ADDRESS,
				coin_type: { name: SUI_TYPE_ARG },
				staked_amount: 10n,
				created_at_ms: 20n,
			}).toBytes(),
		);
		expect(redeemRequestEvent.request_id).toBe(TEST_OBJECT_ID);
	});

	it.each([undefined, null])(
		'rejects PvP Coinflip games with %s content when throwOnError is true',
		async (content) => {
			const object = createPvPCoinflipGameObjectWithoutContent('0xbroken');
			Reflect.set(object, 'content', content);
			const client = createSugarTestClient({
				objects: [object],
				dynamicFields: [createDynamicField('0xbroken')],
			});
			await expect(client.sugar.getPvPCoinflipGames({ throwOnError: true })).rejects.toThrow(
				'Unable to resolve PvP Coinflip game from retrieved object',
			);
		},
	);

	it('forwards object lookup options when resolving PvP Coinflip registry games', async () => {
		const client = createSugarTestClient({
			objects: [createPvPCoinflipGameObject('0xopen')],
			dynamicFields: [createDynamicField('0xopen')],
		});
		const controller = new AbortController();
		const getObjectsSpy = vi.spyOn(client, 'getObjects');
		vi.spyOn(client.sugar.bcs.PvPCoinflipGame, 'parse').mockReturnValueOnce(
			createDecodedPvPCoinflipGame('0xopen'),
		);

		await client.sugar.getPvPCoinflipGames({
			signal: controller.signal,
		});

		expect(getObjectsSpy).toHaveBeenCalledWith({
			objectIds: ['0xopen'],
			signal: controller.signal,
			include: { content: true },
		});
	});
});
