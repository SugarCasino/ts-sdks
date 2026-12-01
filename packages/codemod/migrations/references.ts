// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import type { SgNode } from 'codemod:ast-grep';
import type TSX from 'codemod:ast-grep/langs/tsx';

export function referencesInFile(binding: SgNode<TSX>) {
	const filename = binding.getRoot().filename();
	return binding.references().find((file) => file.root.filename() === filename)?.nodes ?? [];
}
