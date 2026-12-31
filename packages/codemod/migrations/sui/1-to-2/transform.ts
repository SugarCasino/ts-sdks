// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import type { Edit, SgNode, SgRoot } from 'codemod/ast-grep';
import type TSX from 'codemod/ast-grep/langs/tsx';
import {
	callOf,
	codeChildren,
	countChange,
	finishEdits,
	hasTypeModifier,
	isCommonJsRequire,
	memberOf,
	referencesInFile,
	reporter,
	requote,
	stringValue,
} from '../../ast.ts';
import { networkArgument } from '../endpoints.ts';
import { JSON_RPC_EXPORTS } from './json-rpc-exports.ts';

type Node = SgNode<TSX>;
const CLIENT = '@mysten/sui/client';
const JSON_RPC = '@mysten/sui/jsonRpc';

const STABLE_EXPORTS = new Map([
	['Experimental_BaseClient', 'BaseClient'],
	['Experimental_CoreClient', 'CoreClient'],
	['Experimental_SuiClientTypes', 'SuiClientTypes'],
	['Experimental_CoreClientOptions', 'CoreClientOptions'],
	// v2 keeps these under the same name in @mysten/sui/client.
	...[
		'ClientCache',
		'ClientCacheOptions',
		'ClientWithCoreApi',
		'ClientWithExtensions',
		'SuiClientRegistration',
		'parseTransactionBcs',
		'parseTransactionEffectsBcs',
	].map((name) => [name, name] as const),
]);

// Client exports that v2 removed without a JSON-RPC equivalent.
const REMOVED_CLIENT_EXPORTS = new Set(['SuiTransportSubscribeOptions', 'Unsubscribe']);
const VERSIONED_SCHEMA = /^@mysten\/sui\/graphql\/schemas\/(?:2024\.[14]|latest)$/u;

function renamedSpecifier({ spec, name, renamed }: { spec: Node; name: Node; renamed: string }) {
	// Preserve local bindings, shorthand properties and public re-exports.
	return name.replace(spec.field('alias') == null ? `${renamed} as ${name.text()}` : renamed);
}

function references(spec: Node) {
	return referencesInFile(spec.field('alias') ?? spec.field('name'));
}

function span(node: Node) {
	const { start, end } = node.range();
	return `${start.index}:${end.index}`;
}

function networkLiterals(helpers: Array<Node>) {
	const literals = new Map<string, string>();
	for (const spec of helpers) {
		for (const ref of references(spec)) {
			const call = callOf(ref);
			const value = call == null ? null : networkArgument(call);
			if (call != null && value != null) {
				literals.set(span(call), value.text());
			}
		}
	}
	return literals;
}

function propertyName(node: Node) {
	const key = node.field('key') ?? node.field('name') ?? node;
	return key.is('string') ? stringValue(key) : key.text();
}

function readsLegacyClientExport(call: Node) {
	const [awaited, assignment] = call
		.ancestors()
		.filter((node) => !node.is('parenthesized_expression'));
	if (awaited?.kind() !== 'await_expression') {
		return false;
	}
	if (assignment?.kind() === 'subscript_expression') {
		const index = assignment.field('index');
		return index?.kind() === 'string' && JSON_RPC_EXPORTS.has(stringValue(index));
	}
	if (assignment?.kind() === 'member_expression') {
		return JSON_RPC_EXPORTS.has(assignment.field('property')?.text() ?? '');
	}
	if (
		assignment?.kind() !== 'variable_declarator' &&
		assignment?.kind() !== 'assignment_expression'
	) {
		return false;
	}
	const pattern = assignment.field('name') ?? assignment.field('left');
	return (
		pattern?.kind() === 'object_pattern' &&
		pattern.children().some((prop) => {
			const entry = prop.field('left') ?? prop;
			const key = entry.field('key');
			if (key?.kind() === 'computed_property_name') {
				const [value] = codeChildren(key);
				return value?.kind() === 'string' && JSON_RPC_EXPORTS.has(stringValue(value));
			}
			return JSON_RPC_EXPORTS.has(propertyName(entry));
		})
	);
}

function addNetwork({
	call,
	urls,
	edits,
	report,
}: {
	call: Node;
	urls: Map<string, string>;
	edits: Array<Edit>;
	report: (node: Node, message: string) => void;
}) {
	const [options] = codeChildren(call.field('arguments'));
	const properties = codeChildren(options);
	if (options?.kind() === 'object' && properties.some((prop) => propertyName(prop) === 'network')) {
		return;
	}
	const urlProperties = properties.filter((prop) => propertyName(prop) === 'url');
	const [pair] = urlProperties;
	const value = pair?.field('value');
	const network = value == null ? undefined : urls.get(span(value));
	if (
		options?.kind() !== 'object' ||
		pair == null ||
		urlProperties.length !== 1 ||
		network == null ||
		properties.some(
			(prop) =>
				propertyName(prop).includes('\\') ||
				(!prop.is('shorthand_property_identifier') &&
					(!prop.is('pair') || prop.field('key').kind() === 'computed_property_name')),
		)
	) {
		report(call, 'Provide the Sui network explicitly in these client options.');
		return;
	}
	const { endPos } = pair.replace('');
	edits.push({ startPos: endPos, endPos, insertedText: `, network: ${network}` });
	countChange('client-network');
}

function updateImports({
	statement,
	literal,
	specs,
	names,
	target,
	edits,
}: {
	statement: Node;
	literal: Node;
	specs: Array<Node>;
	names: Map<string, string>;
	target: string;
	edits: Array<Edit>;
}) {
	const clause = statement.find({ rule: { kind: 'import_clause' } });
	if (
		specs.length === 0 ||
		clause?.children().some((part) => part.kind() === 'identifier') === true
	) {
		return false;
	}
	const renames: Array<Edit> = [];
	for (const spec of specs) {
		const name = spec.field('name');
		const renamed = name == null ? undefined : names.get(name.text());
		if (name == null || renamed == null) {
			return false;
		}
		if (name.text() !== renamed) {
			renames.push(renamedSpecifier({ spec, name, renamed }));
		}
	}
	edits.push(...renames, literal.replace(requote(literal, target)));
	countChange('module-import');
	return true;
}

export function migrate(root: SgRoot<TSX>) {
	if (!root.source().includes('@mysten/sui/')) {
		return null;
	}
	const program = root.root();
	const report = reporter(root);
	const edits: Array<Edit> = [];
	function rewriteSchema(literal: Node) {
		edits.push(literal.replace(requote(literal, '@mysten/sui/graphql/schema')));
		countChange('graphql-schema');
	}
	const constructors: Array<Node> = [];
	const helpers: Array<Node> = [];
	for (const statement of program.children()) {
		const literal = statement.field('source');
		if (literal == null || !literal.is('string')) {
			continue;
		}
		const source = stringValue(literal);
		const specs = statement.findAll({
			rule: { any: [{ kind: 'import_specifier' }, { kind: 'export_specifier' }] },
		});
		if (VERSIONED_SCHEMA.test(source)) {
			rewriteSchema(literal);
		} else if (source === '@mysten/sui/experimental') {
			if (
				!updateImports({ statement, literal, specs, names: STABLE_EXPORTS, target: CLIENT, edits })
			) {
				report(statement, 'Review experimental exports against the v2 @mysten/sui/client API.');
			}
		} else if (source === CLIENT || source === JSON_RPC) {
			if (source === CLIENT) {
				const moved = updateImports({
					statement,
					literal,
					specs,
					names: JSON_RPC_EXPORTS,
					target: JSON_RPC,
					edits,
				});
				if (
					!moved &&
					(specs.length === 0 ||
						specs.some((spec) => {
							const name = spec.field('name')?.text() ?? '';
							return (
								JSON_RPC_EXPORTS.has(name) ||
								REMOVED_CLIENT_EXPORTS.has(name) ||
								name.endsWith('Response')
							);
						}))
				) {
					report(
						statement,
						'Check these client exports against the v2 client and JSON-RPC entry points.',
					);
				}
			}
			if (statement.is('import_statement') && !hasTypeModifier(statement)) {
				const values = specs.filter((spec) => !hasTypeModifier(spec));
				const urlName = source === CLIENT ? 'getFullnodeUrl' : 'getJsonRpcFullnodeUrl';
				const clientName = source === CLIENT ? 'SuiClient' : 'SuiJsonRpcClient';
				helpers.push(...values.filter((spec) => spec.field('name')?.text() === urlName));
				constructors.push(...values.filter((spec) => spec.field('name')?.text() === clientName));
			}
		} else if (source === '@mysten/sui/transactions') {
			const namespace = statement.find({
				rule: { kind: 'identifier', inside: { kind: 'namespace_import' } },
			});
			for (const reference of referencesInFile(namespace)) {
				const member = memberOf(reference);
				if (member?.field('property').text() === 'Commands') {
					report(member, 'Use TransactionCommands instead of Commands on this namespace.');
				}
			}
			for (const spec of specs) {
				const name = spec.field('name');
				if (name?.text() === 'Commands') {
					edits.push(renamedSpecifier({ spec, name, renamed: 'TransactionCommands' }));
					countChange('transaction-commands');
				} else if (
					name?.text() === 'namedPackagesPlugin' ||
					name?.text() === 'NamedPackagesPluginOptions'
				) {
					report(spec, 'Move the named packages plugin configuration to the client MVR options.');
				}
			}
		} else if (
			source === '@mysten/sui/bcs' &&
			specs.some((spec) => spec.field('name')?.text() === 'ObjectBcs')
		) {
			report(
				statement,
				'Use bcs.Object and review the v2 BCS variants before serializing existing data.',
			);
		}
	}
	const urls = networkLiterals(helpers);
	for (const spec of constructors) {
		for (const ref of references(spec)) {
			const call = ref.parent();
			if (
				call != null &&
				call.is('new_expression') &&
				call.field('constructor').id() === ref.id()
			) {
				addNetwork({ call, urls, edits, report });
			}
		}
	}
	for (const literal of program.findAll({
		rule: { kind: 'string', regex: '^["\']@mysten/sui/', inside: { kind: 'arguments' } },
	})) {
		const call = literal.parent()?.parent();
		const callee = call?.field('function');
		if (isCommonJsRequire(callee)) {
			report(literal, 'Migrate this CommonJS SDK import to ESM for Sui v2.');
		} else if (call != null && callee?.kind() === 'import') {
			const source = stringValue(literal);
			if (VERSIONED_SCHEMA.test(source)) {
				rewriteSchema(literal);
			} else if (source === CLIENT && readsLegacyClientExport(call)) {
				report(literal, 'Review legacy client exports in this dynamic import for Sui v2.');
			}
		}
	}
	return finishEdits(root, edits);
}
