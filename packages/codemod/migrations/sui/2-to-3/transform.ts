// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import type { Codemod, Edit, SgNode } from 'codemod:ast-grep';
import type TSX from 'codemod:ast-grep/langs/tsx';
import { useMetricAtom as createMetric } from 'codemod:metrics';
import {
	callOf,
	finishEdits,
	hasTypeModifier,
	isCommonJsRequire,
	memberOf,
	referencesInFile,
	sourceName,
	stringValue,
} from '../../ast.ts';
import { endpoints } from '../endpoints.ts';

type Node = SgNode<TSX>;
const metric = createMetric('sui-2-to-3');
const jsonRpc = '@mysten/sui/jsonRpc';
const bcs = '@mysten/sui/bcs';
const urlHelper = 'getJsonRpcFullnodeUrl';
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
	const url = endpoints.get(stringValue(network));
	return url == null ? null : call.replace(literal.charAt(0) + url + literal.charAt(0));
}

const decoders = new Set(['parse', 'fromBase64', 'fromBase58', 'fromHex']);

function renameDecodedFields(reference: Node, indirect: Array<Node>): Array<Edit> {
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
	const schemaName = schema.field('property').text();
	if (field == null) {
		// Destructured or stored results keep the v2 field names; only direct reads are renamed.
		if (call != null && (schemaName === 'MultiSig' || schemaName === 'MultiSigPublicKey')) {
			indirect.push(call);
		}
		return [];
	}
	const edits: Array<Edit> = [];
	switch (schemaName) {
		case 'MultiSig': {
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
	indirect: Array<Node>,
) {
	const references = referencesInFile(binding);
	let converted = 0;
	for (const reference of references) {
		const use = namespace ? memberOf(reference) : reference;
		if (use == null || (namespace && use.field('property')?.text() !== symbol)) {
			continue;
		}
		if (source === bcs) {
			const fields = renameDecodedFields(use, indirect);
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

function migrateImport(statement: Node, source: string, edits: Array<Edit>, indirect: Array<Node>) {
	const symbol = source === jsonRpc ? urlHelper : 'bcs';
	const specs = statement.findAll<'import_specifier'>({ rule: { kind: 'import_specifier' } });
	const namespace = statement.find({ rule: { kind: 'namespace_import' } });
	const bindings = specs
		.filter((spec) => spec.field('name').text() === symbol && !hasTypeModifier(spec))
		.map((spec): Node | null => spec.field('alias') ?? spec.field('name'));
	if (namespace != null) {
		bindings.push(namespace.find({ rule: { kind: 'identifier' } }));
	}
	let converted = false;
	for (const binding of bindings) {
		converted =
			binding != null &&
			migrateBinding(binding, namespace != null, source, symbol, edits, indirect);
	}
	// Remove only a dedicated helper import. A mixed declaration may still bind a live client or type.
	return (
		bindings.length === 1 &&
		converted &&
		(specs.length === 1 || namespace != null) &&
		statement
			.find({ rule: { kind: 'import_clause' } })
			?.children()
			.filter((part) => part.isNamed()).length === 1 &&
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
	const indirect: Array<Node> = [];
	const modules: Array<Node> = program
		.children()
		.filter((node) => node.is('import_statement') || node.is('export_statement'));
	const filename = sourceName(root);
	function warn(node: Node, message: string) {
		console.warn(`${filename}:${node.range().start.line + 1} ${message}`);
	}
	function report(node: Node, source: string) {
		const message = manualReview.get(source);
		if (message != null) {
			warn(node, message);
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
		const callee = call?.field('function');
		if (isCommonJsRequire(callee) || callee?.text() === 'import') {
			report(literal, stringValue(literal));
		}
	}
	for (const statement of modules) {
		const sourceNode = statement.field('source');
		const source = sourceNode == null ? undefined : stringValue(sourceNode);
		if (source !== jsonRpc && source !== bcs && source !== '@mysten/dapp-kit') {
			continue;
		}
		const valueImport = statement.is('import_statement') && !hasTypeModifier(statement);
		if (
			valueImport &&
			source !== '@mysten/dapp-kit' &&
			migrateImport(statement, source, edits, indirect)
		) {
			removals.push(statement);
		} else {
			report(statement, source);
		}
	}
	for (const call of indirect) {
		warn(
			call,
			'Rename multisig_pk and pk_map to multisigPk and pkMap where this decoded value is read.',
		);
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
	return finishEdits(root, edits, options);
};

export default codemod;
