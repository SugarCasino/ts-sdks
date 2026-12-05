// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { DAppKitProvider } from '@mysten/dapp-kit-react';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App.js';
import { dAppKit } from './dapp-kit.js';
import './style.css';

createRoot(document.querySelector('#root')!).render(
	<StrictMode>
		<DAppKitProvider dAppKit={dAppKit}>
			<App />
		</DAppKitProvider>
	</StrictMode>,
);
