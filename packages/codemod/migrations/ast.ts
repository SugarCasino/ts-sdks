// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { type Edit, parse, type SgNode, type SgRoot } from 'codemod/ast-grep';
import type TSX from 'codemod/ast-grep/langs/tsx';
import { symbols } from 'codemod/semantic';
import type { WorkflowFile } from 'codemod/workflow';

type Node = SgNode<TSX>;

type Changes = Record<string, number>;

const changes = new Map<string, number>();

/** Returns the contents of a string literal without its quotes. */
export function stringValue(node: Node) {
	return node.text().slice(1, -1);
}

/**
 * The file name to print, with control characters replaced so a crafted name cannot drive the
 * terminal.
 */
export function sourceName(root: SgRoot<TSX>) {
	return (root.relativeFilename() || root.filename()).replaceAll(/\p{Cc}/gu, '?');
}

/** Returns a function that warns with the file name and the node's line. */
export function reporter(root: SgRoot<TSX>) {
	const filename = sourceName(root);
	return (node: Node, message: string) => {
		console.warn(`${filename}:${node.range().start.line + 1} ${message}`);
	};
}

/** Wraps `value` in the quote character that `literal` uses. */
export function requote(literal: Node, value: string) {
	const quote = literal.text().charAt(0);
	return quote + value + quote;
}

/** Named children without comments. */
export function codeChildren(node: Node | null | undefined) {
	return node?.children().filter((child) => child.isNamed() && !child.is('comment')) ?? [];
}

export function hasTypeModifier(node: Node) {
	return node.children().some((part) => part.kind() === 'type');
}

export function referencesInFile(binding: Node | null) {
	if (binding == null) {
		return [];
	}
	const filename = binding.getRoot().filename();
	return (
		(symbols('tsx').references.get(binding.key()) ?? [])
			// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the lookups are not generic, so restore the language of the parsed file
			.map(({ node }) => node as unknown as Node)
			.filter((node) => node.getRoot().filename() === filename)
	);
}

export function callOf(callee: Node) {
	const call = callee.parent();
	return call != null && call.is('call_expression') && call.field('function').id() === callee.id()
		? call
		: null;
}

export function memberOf(object: Node) {
	const member = object.parent();
	return member != null &&
		member.is('member_expression') &&
		member.field('object').id() === object.id()
		? member
		: null;
}

export function isCommonJsRequire(callee: Node | null | undefined) {
	if (callee?.text() !== 'require') {
		return false;
	}
	const definition = symbols('tsx').definition.get(callee.key())?.[0];
	if (definition?.kind !== 'local') {
		return true;
	}
	let binding = definition.node;
	let parent = binding.parent();
	if (parent?.kind() === 'function_declaration' && parent.field('name')?.id() === binding.id()) {
		return false;
	}
	if (parent?.kind() === 'variable_declarator') {
		const initializer = parent.field('value')?.kind();
		if (
			(initializer === 'arrow_function' || initializer === 'function_expression') &&
			parent.parent()?.field('kind')?.text() === 'const'
		) {
			return false;
		}
	}
	// JS exposes the binding inside the pattern. TypeScript can resolve the whole parameter.
	while (
		parent != null &&
		(parent.kind().endsWith('_pattern') ||
			parent.is('required_parameter') ||
			parent.is('optional_parameter'))
	) {
		binding = parent;
		parent = binding.parent();
	}
	return (
		parent?.is('formal_parameters') !== true && parent?.field('parameter')?.id() !== binding.id()
	);
}

export function countChange(change: string, by = 1) {
	changes.set(change, (changes.get(change) ?? 0) + by);
}

export function finishEdits(root: SgRoot<TSX>, edits: Array<Edit>) {
	const data: Changes = Object.fromEntries(changes);
	changes.clear();
	if (edits.length === 0) {
		return null;
	}
	// Overlapping edits throw by default. Keep the first one so one file cannot stop the migration.
	return { edit: root.root().commitEdits(edits, { overlaps: 'first-wins' }), data };
}

export function applyMigration({
	file,
	migrate,
	print,
}: {
	file: WorkflowFile;
	migrate: (root: SgRoot<TSX>) => ReturnType<typeof finishEdits>;
	print: boolean;
}) {
	const root = parse<TSX>(file);
	const result = migrate(root);
	if (result == null) {
		return;
	}
	file.write(result.edit);
	if (print) {
		console.log(`${sourceName(root)}\n${result.edit}`);
	}
	return result.data;
}
