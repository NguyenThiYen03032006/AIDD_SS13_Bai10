export const INVALID_CAPACITY_MESSAGE = 'Số người dự họp phải là số nguyên dương (từ 1 trở lên)';

export function parseMinCapacity(raw) {
  if (raw === null || raw === undefined) {
    return {ok: true, value: null};
  }
  const trimmed = String(raw).trim();
  if (trimmed === '') {
    return {ok: true, value: null};
  }
  if (!/^\d+$/.test(trimmed)) {
    return {ok: false, value: null, error: INVALID_CAPACITY_MESSAGE};
  }
  const parsed = Number(trimmed);
  if (!Number.isSafeInteger(parsed) || parsed < 1) {
    return {ok: false, value: null, error: INVALID_CAPACITY_MESSAGE};
  }
  return {ok: true, value: parsed};
}
