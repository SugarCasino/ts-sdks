// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

/**
 * Sugar MCP server and CLI entrypoints for agent integrations.
 *
 * @module
 */

export {
	createSugarMcpServer,
	startSugarMcpServer,
	type SugarMcpServerOptions,
} from './server/index.js';
export { runSugarCli } from './cli.js';
