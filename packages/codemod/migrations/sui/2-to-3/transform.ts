// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import type { Codemod, Edit, SgNode } from 'codemod:ast-grep';
import type TSX from 'codemod:ast-grep/langs/tsx';
import { useMetricAtom as createMetric } from 'codemod:metrics';

type Node = SgNode<TSX>;
const metric = createMetric('sui-2-to-3');
const jsonRpc = '@mysten/sui/jsonRpc';
const bcs = '@mysten/sui/bcs';
const urlHelper = 'getJsonRpcFullnodeUrl';
const endpoints = new Map([
	['mainnet', 'https://fullnode.mainnet.sui.io:443'],
	['testnet', 'https://fullnode.testnet.sui.io:443'],
	['devnet', 'https://fullnode.devnet.sui.io:443'],
	['localnet', 'http://127.0.0.1:9000'],
]);

function memberOf(object: Node) {
	const member = object.parent();
	return member != null &&
		member.is('member_expression') &&
		member.field('object').id() === object.id()
		? member
		: null;
}

function callOf(callee: Node) {
	const call = callee.parent();
	return call != null && call.is('call_expression') && call.field('function').id() === callee.id()
		? call
		: null;
}

function containsComment(node: Node) {
	return Boolean(node.find({ rule: { kind: 'comment' } }));
}

function replaceUrl(callee: Node) {
	const call = callOf(callee);
	if (call == null || containsComment(call)) {
		return null;
	}
	const args = call
		.field('arguments')
		.children()
		.filter((arg) => arg.isNamed());
	const [network] = args;
	if (args.length !== 1 || network?.kind() !== 'string') {
		return null;
	}
	const literal = network.text();
	const url = endpoints.get(literal.slice(1, -1));
	return url == null ? null : call.replace(literal.charAt(0) + url + literal.charAt(0));
}

const decoders = new Set(['parse', 'fromBase64', 'fromBase58', 'fromHex']);

function renameDecodedFields(reference: Node): Array<Edit> {
	const schema = memberOf(reference);
	if (schema == null) {
		return [];
	}
	const method = memberOf(schema);
	if (method == null || !decoders.has(method.field('property').text())) {
		return [];
	}
	const call = callOf(method);
	let field = call == null ? null : memberOf(call);
	const edits: Array<Edit> = [];
	switch (schema.field('property').text()) {
		case 'MultiSig': {
			if (field == null) {
				return [];
			}
			const key = field.field('property');
			if (key.text() === 'multisig_pk') {
				edits.push(key.replace('multisigPk'));
			} else if (key.text() !== 'multisigPk') {
				return [];
			}
			field = memberOf(field);
			break;
		}
		case 'MultiSigPublicKey':
			break;
		default:
			return [];
	}
	if (field?.field('property').text() === 'pk_map') {
		edits.push(field.field('property').replace('pkMap'));
	}
	return edits;
}

function migrateBinding(
	binding: Node,
	namespace: boolean,
	source: string,
	symbol: string,
	edits: Array<Edit>,
) {
	const filename = binding.getRoot().filename();
	const references = binding
		.references()
		.filter((file) => file.root.filename() === filename)
		.flatMap((file) => file.nodes);
	let converted = 0;
	for (const reference of references) {
		const use = namespace ? memberOf(reference) : reference;
		if (use == null || (namespace && use.field('property')?.text() !== symbol)) {
			continue;
		}
		if (source === bcs) {
			const fields = renameDecodedFields(use);
			if (fields.length > 0) {
				edits.push(...fields);
				metric.increment({ change: 'multisig-field' }, fields.length);
			}
		} else {
			const edit = replaceUrl(use);
			if (edit != null) {
				edits.push(edit);
				metric.increment({ change: 'fullnode-url' });
				converted++;
			}
		}
	}
	return converted > 0 && converted === references.length;
}

function migrateImport(statement: Node, source: string, edits: Array<Edit>) {
	const symbol = source === jsonRpc ? urlHelper : 'bcs';
	const specs = statement.findAll<'import_specifier'>({ rule: { kind: 'import_specifier' } });
	const namespace = statement.find({ rule: { kind: 'namespace_import' } });
	const bindings = specs
		.filter(
			(spec) =>
				spec.field('name').text() === symbol &&
				!spec.children().some((part) => part.kind() === 'type'),
		)
		.map((spec): Node | null => spec.field('alias') ?? spec.field('name'));
	if (namespace != null) {
		bindings.push(namespace.find({ rule: { kind: 'identifier' } }));
	}
	const conversions = bindings.map(
		(binding) =>
			binding != null && migrateBinding(binding, namespace != null, source, symbol, edits),
	);
	// Remove only a dedicated helper import. A mixed declaration may still bind a live client or type.
	const clause = statement.find({ rule: { kind: 'import_clause' } });
	return (
		conversions.length === 1 &&
		conversions[0] === true &&
		(specs.length === 1 || namespace != null) &&
		clause?.children().filter((part) => part.isNamed()).length === 1 &&
		!containsComment(statement)
	);
}

const manualReview = new Map([
	[jsonRpc, 'Migrate remaining JSON-RPC imports and calls to gRPC or GraphQL.'],
	['@mysten/dapp-kit', 'Migrate legacy dApp Kit to @mysten/dapp-kit-react before upgrading Sui.'],
]);

// oxlint-disable-next-line typescript/require-await -- JSSG requires an asynchronous entry point.
const codemod: Codemod<TSX> = async (root, options) => {
	if (!root.source().includes('@mysten/')) {
		return null;
	}
	const program = root.root();
	const edits: Array<Edit> = [];
	const removals: Array<Node> = [];
	const modules: Array<Node> = program
		.children()
		.filter((node) => node.is('import_statement') || node.is('export_statement'));
	const filename = root.relativeFilename() || root.filename();
	function report(node: Node, source: string) {
		const message = manualReview.get(source);
		if (message != null) {
			console.warn(`${filename}:${node.range().start.line + 1} ${message}`);
		}
	}
	for (const literal of program.findAll({
		rule: {
			kind: 'string',
			regex: '^["\']@mysten/(sui/jsonRpc|dapp-kit)["\']$',
			inside: { kind: 'arguments' },
		},
	})) {
		const call = literal.parent()?.parent();
		const callee = call?.field('function')?.text();
		if (callee === 'require' || callee === 'import') {
			report(literal, literal.text().slice(1, -1));
		}
	}
	for (const statement of modules) {
		const source = statement.field('source')?.text().slice(1, -1);
		if (source !== jsonRpc && source !== bcs && source !== '@mysten/dapp-kit') {
			continue;
		}
		const valueImport =
			statement.is('import_statement') &&
			!statement.children().some((part) => part.kind() === 'type');
		if (valueImport && source !== '@mysten/dapp-kit' && migrateImport(statement, source, edits)) {
			removals.push(statement);
		} else {
			report(statement, source);
		}
	}
	for (const [index, statement] of removals.entries()) {
		// An import between expressions is also a statement boundary in semicolon-free code.
		const next = statement.nextAll().find((node) => !node.is('comment'));
		let replacement = next?.kind() === 'expression_statement' ? ';' : '';
		if (index === 0 && removals.length === modules.length) {
			replacement = 'export {};';
		}
		edits.push(statement.replace(replacement));
	}
	if (edits.length === 0) {
		return null;
	}
	const result = program.commitEdits(edits);
	if (options.params['output'] === 'source') {
		console.log(`${filename}\n${result}`);
	}
	return result;
};

export default codemod;
