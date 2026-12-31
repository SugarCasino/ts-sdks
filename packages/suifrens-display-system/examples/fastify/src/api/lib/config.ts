// Copyright (c) Sugar (modifications)
// SPDX-License-Identifier: Apache-2.0
// Adapted by Sugar from the SuiFrens Display System by Mysten Labs.

import { parseNetwork } from './network.js';

type Config = {
	packageId: string;
	packageIdV2: string;
	accessoriesPackageId: string;
};

export const NETWORK = parseNetwork(process.argv.slice(2));

const MAINNET: Config = {
	packageId: '0xee496a0cc04d06a345982ba6697c90c619020de9e274408c7819f787ff66e1a1',
	packageIdV2: '0x8894fa02fc6f36cbc485ae9145d05f247a78e220814fb8419ab261bd81f08f32',
	accessoriesPackageId: '0x7aee872d77cade27e7d9b79bf9c67ac40bfb1b797e8b7438ee73f0af21bb4664',
};

const TESTNET: Config = {
	packageId: '0x80d7de9c4a56194087e0ba0bf59492aa8e6a5ee881606226930827085ddf2332',
	packageIdV2: '0x297d8afb6ede450529d347cf9254caeea2b685c8baef67b084122291ebaefb38',
	accessoriesPackageId: '0x15a2fe781ae848c3f108eddc0298649ed9e76da4e9103b5e0bd6f363cca1d56d',
};

const CONFIG = {
	mainnet: MAINNET,
	testnet: TESTNET,
};

export const CAPY_TYPE = `${CONFIG[NETWORK].packageId}::capy::Capy`;
export const BULLSHARK_TYPE = `${CONFIG[NETWORK].packageIdV2}::bullshark::Bullshark`;
export const ACCESSORIES_KEY_TYPE = `${CONFIG[NETWORK].accessoriesPackageId}::accessories::AccessoryKey`;

export const SUIFREN_TYPE = `${CONFIG[NETWORK].packageId}::suifrens::SuiFren`;
export const ACCESSORY_TYPE = `${CONFIG[NETWORK].accessoriesPackageId}::accessories::Accessory`;
