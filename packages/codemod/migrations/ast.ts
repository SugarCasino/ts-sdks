// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import type { Edit, SgNode } from 'codemod:ast-grep';
import type TSX from 'codemod:ast-grep/langs/tsx';

type Node = SgNode<TSX>;

export function hasTypeModifier(node: Node) {
	return node.children().some((part) => part.kind() === 'type');
}

export function referencesInFile(binding: Node | null) {
	if (binding == null) {
		return [];
	}
	const filename = binding.getRoot().filename();
	return binding.references().find((file) => file.root.filename() === filename)?.nodes ?? [];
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
	const definition = callee.definition({ resolveExternal: false });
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
		if (initializer === 'arrow_function' || initializer === 'function_expression') {
			const kind = parent.parent()?.field('kind')?.text();
			if (kind === 'const') {
				return false;
			}
			const isVar = parent.parent()?.kind() === 'variable_declaration';
			if (kind === 'let' || isVar) {
				if (isVar && callee.range().start.index < parent.range().end.index) {
					return true;
				}
				const uses = referencesInFile(binding);
				// Direct calls cannot reassign the loader. Keep the diagnostic for uncertain uses.
				return uses.length === 0 || !uses.every((use) => callOf(use) != null);
			}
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

export function finishEdits(
	program: Node,
	edits: Array<Edit>,
	filename: string,
	printSource: boolean,
) {
	if (edits.length === 0) {
		return null;
	}
	const result = program.commitEdits(edits);
	if (printSource) {
		console.log(`${filename}\n${result}`);
	}
	return result;
}
