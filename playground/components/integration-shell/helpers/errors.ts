export function parseError(error: unknown) {
	if (error instanceof Error) {
		return error.message;
	}

	return 'Unknown error';
}

/** Unlike `parseError`, keeps the text of non-Error rejections. */
export function getErrorMessage(error: unknown) {
	return error instanceof Error ? error.message : String(error);
}
