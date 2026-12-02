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
import { jsonRpcExports } from './json-rpc-exports.ts';

type Node = SgNode<TSX>;
const metric = createMetric('sui-1-to-2');
const client = '@mysten/sui/client';
const jsonRpc = '@mysten/sui/jsonRpc';
const stableExports = new Map([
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
const removedClientExports = new Set(['SuiTransportSubscribeOptions', 'Unsubscribe']);
const versionedSchema = /^@mysten\/sui\/graphql\/schemas\/(?:2024\.[14]|latest)$/u;

function moduleEdit(literal: Node, replacement: string) {
	const quote = literal.text().charAt(0);
	return literal.replace(quote + replacement + quote);
}

function renamedSpecifier(spec: Node, name: Node, renamed: string) {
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

function codeChildren(node: Node | null | undefined) {
	return node?.children().filter((child) => child.isNamed() && !child.is('comment')) ?? [];
}

function networkLiterals(helpers: Array<Node>) {
	const literals = new Map<string, string>();
	for (const spec of helpers) {
		for (const ref of references(spec)) {
			const call = callOf(ref);
			if (call == null) {
				continue;
			}
			const args = codeChildren(call.field('arguments'));
			const [value] = args;
			if (args.length === 1 && value?.kind() === 'string' && endpoints.has(stringValue(value))) {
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
		return index?.kind() === 'string' && jsonRpcExports.has(stringValue(index));
	}
	if (assignment?.kind() === 'member_expression') {
		return jsonRpcExports.has(assignment.field('property')?.text() ?? '');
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
				return value?.kind() === 'string' && jsonRpcExports.has(stringValue(value));
			}
			return jsonRpcExports.has(propertyName(entry));
		})
	);
}

function addNetwork(
	call: Node,
	urls: Map<string, string>,
	edits: Array<Edit>,
	report: (node: Node, message: string) => void,
) {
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
	metric.increment({ change: 'client-network' });
}

function updateImports(
	statement: Node,
	literal: Node,
	specs: Array<Node>,
	names: Map<string, string>,
	target: string,
	edits: Array<Edit>,
) {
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
			renames.push(renamedSpecifier(spec, name, renamed));
		}
	}
	edits.push(...renames, moduleEdit(literal, target));
	metric.increment({ change: 'module-import' });
	return true;
}

// oxlint-disable-next-line typescript/require-await -- JSSG requires an asynchronous entry point.
const codemod: Codemod<TSX> = async (root, options) => {
	if (!root.source().includes('@mysten/sui/')) {
		return null;
	}
	const program = root.root();
	const filename = sourceName(root);
	const report = (node: Node, message: string) => {
		console.warn(`${filename}:${node.range().start.line + 1} ${message}`);
	};
	const edits: Array<Edit> = [];
	function rewriteSchema(literal: Node) {
		edits.push(moduleEdit(literal, '@mysten/sui/graphql/schema'));
		metric.increment({ change: 'graphql-schema' });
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
		if (versionedSchema.test(source)) {
			rewriteSchema(literal);
		} else if (source === '@mysten/sui/experimental') {
			if (!updateImports(statement, literal, specs, stableExports, client, edits)) {
				report(statement, 'Review experimental exports against the v2 @mysten/sui/client API.');
			}
		} else if (source === client || source === jsonRpc) {
			if (source === client) {
				const moved = updateImports(statement, literal, specs, jsonRpcExports, jsonRpc, edits);
				if (
					!moved &&
					(specs.length === 0 ||
						specs.some((spec) => {
							const name = spec.field('name')?.text() ?? '';
							return (
								jsonRpcExports.has(name) ||
								removedClientExports.has(name) ||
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
				const urlName = source === client ? 'getFullnodeUrl' : 'getJsonRpcFullnodeUrl';
				const clientName = source === client ? 'SuiClient' : 'SuiJsonRpcClient';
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
					edits.push(renamedSpecifier(spec, name, 'TransactionCommands'));
					metric.increment({ change: 'transaction-commands' });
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
				addNetwork(call, urls, edits, report);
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
			if (versionedSchema.test(source)) {
				rewriteSchema(literal);
			} else if (source === client && readsLegacyClientExport(call)) {
				report(literal, 'Review legacy client exports in this dynamic import for Sui v2.');
			}
		}
	}
	return finishEdits(root, edits, options);
};
export default codemod;
