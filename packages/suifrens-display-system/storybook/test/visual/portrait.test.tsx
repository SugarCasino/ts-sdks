// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import { describe, expect, it } from 'vitest';
import { ExpressionCard } from '../../src/components/suifrens/ExpressionCard.js';
import '../../src/tailwind.css';

describe('Storybook Bullshark portrait', () => {
	it.each(['light', 'dark'])('renders the Bullshark portrait in the %s theme', async (theme) => {
		const host = document.createElement('div');
		document.body.append(host);
		host.className = 'story-page';
		host.dataset['theme'] = theme;
		host.style.width = '176px';
		const root = createRoot(host);
		try {
			flushSync(() => {
				root.render(
					<ExpressionCard
						detail="head"
						style={{ width: 112, height: 112 }}
						attributes={{
							finStyle: 'classic',
							skin: 'basic',
							expression: 'happy',
							mainColor: '6fbbee',
							secondaryColor: 'e6fbff',
						}}
					/>,
				);
			});
			const portrait = host.querySelector('svg');
			expect.assert(portrait != null, 'Bullshark portrait did not render');
			await expect.element(portrait).toMatchScreenshot(`bullshark-${theme}`);
		} finally {
			root.unmount();
			host.remove();
		}
	});
});
