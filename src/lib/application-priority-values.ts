export const hasMeaningfulPriorityValue = (value: unknown): boolean => {
	if (typeof value !== 'string') return false;
	const normalized = value.trim().toUpperCase().replace(/[\s/_.-]+/g, '');
	return !['', 'NO', 'NA', 'NONE', 'NOTAPPLICABLE', '0', 'FALSE'].includes(normalized);
};
