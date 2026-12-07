// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { baseStyles } from './base.js';
import { resetStyles } from './reset.js';
import { themeStyles } from './theme.js';

/**
 * Styles of every element of the wallet, in its shadow root. Lit adopts them as constructed
 * stylesheets, so a strict `style-src 'self'` policy allows them.
 */
export const sharedStyles = [themeStyles, resetStyles, baseStyles];

export { pageStyles } from './page.js';
