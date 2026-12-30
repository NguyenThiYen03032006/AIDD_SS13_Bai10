export const INVALID_CAPACITY_MESSAGE = 'Số người dự họp phải là số nguyên dương (từ 1 trở lên)';
export const CAPACITY_TOO_LARGE_MESSAGE = 'Số người dự họp quá lớn';
export const DUPLICATE_CAPACITY_MESSAGE = 'Chỉ được truyền một tham số số người dự họp (minCapacity)';

export function parseMinCapacity(raw) {
  if (raw === null || raw === undefined) {
    return {ok: true, value: null};
  }
  if (typeof raw !== 'string') {
    return {ok: false, value: null, error: INVALID_CAPACITY_MESSAGE};
  }
  const trimmed = raw.replace(/^[ \t\r\n]+|[ \t\r\n]+$/g, '');
  if (trimmed === '') {
    return {ok: true, value: null};
  }
  if (!/^\d+$/.test(trimmed)) {
    return {ok: false, value: null, error: INVALID_CAPACITY_MESSAGE};
  }
  const parsed = Number(trimmed);
  if (!Number.isSafeInteger(parsed)) {
    return {ok: false, value: null, error: CAPACITY_TOO_LARGE_MESSAGE};
  }
  if (parsed < 1) {
    return {ok: false, value: null, error: INVALID_CAPACITY_MESSAGE};
  }
  return {ok: true, value: parsed};
}
