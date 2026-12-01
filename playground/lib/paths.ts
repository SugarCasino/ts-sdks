const TRAILING_SLASH_PATTERN = /\/+$/u;

function normalizeBasePath(value: string): string {
	const trimmedValue = value.trim().replace(TRAILING_SLASH_PATTERN, '');

	if (!trimmedValue) {
		return '';
	}

	return trimmedValue.startsWith('/') ? trimmedValue : `/${trimmedValue}`;
}

export const basePath = normalizeBasePath(process.env['BASE_PATH'] ?? '');

export function withBasePath(assetPath: `/${string}`): string {
	return `${basePath}${assetPath}`;
}
