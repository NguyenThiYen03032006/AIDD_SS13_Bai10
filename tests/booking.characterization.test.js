import {after, before, describe, it} from 'node:test';
import assert from 'node:assert/strict';
import {startServer} from './server-helper.js';

describe('Booking API characterization tests', () => {
  let server;

  before(async () => {
    server = await startServer();
  });

  after(async () => {
    await server.stop();
  });

  const postBooking = (payload) =>
    server.api('/api/bookings', {
      method: 'POST',
      body: JSON.stringify(payload),
    });

  const findBooking = async (predicate) => {
    const res = await server.api('/api/bookings');
    assert.equal(res.status, 200);
    return res.body.find(predicate);
  };

  it('GET /api/health returns 200 with { ok: true }', async () => {
    const res = await server.api('/api/health');
    assert.equal(res.status, 200);
    assert.deepEqual(res.body, {ok: true});
  });

  it('GET /api/rooms without date returns rooms ordered by id without bookedSlots', async () => {
    const res = await server.api('/api/rooms');
    assert.equal(res.status, 200);
    assert.deepEqual(res.body, [
      {id: 1, name: 'Phòng Sen', capacity: 6},
      {id: 2, name: 'Phòng Trúc', capacity: 10},
      {id: 3, name: 'Phòng Mai', capacity: 20},
    ]);
    for (const room of res.body) {
      assert.equal('bookedSlots' in room, false);
    }
  });

  it('GET /api/rooms with date returns bookedSlots sorted by startTime and excludes cancelled bookings', async () => {
    const date = '2032-04-10';
    assert.equal(
      (await postBooking({roomId: 1, owner: 'Nam', title: 'Ca chiều', date, startTime: '14:00', endTime: '15:00'})).status,
      201,
    );
    assert.equal(
      (await postBooking({roomId: 1, owner: 'Hà', title: 'Ca sáng', date, startTime: '08:00', endTime: '09:00'})).status,
      201,
    );
    assert.equal(
      (await postBooking({roomId: 1, owner: 'Nam', title: 'Ca bị hủy', date, startTime: '10:00', endTime: '11:00'})).status,
      201,
    );

    const toCancel = await findBooking((b) => b.date === date && b.title === 'Ca bị hủy');
    assert.ok(toCancel);
    assert.equal((await server.api(`/api/bookings/${toCancel.id}/cancel`, {method: 'PATCH'})).status, 200);

    const res = await server.api(`/api/rooms?date=${date}`);
    assert.equal(res.status, 200);
    assert.deepEqual(res.body.find((r) => r.id === 1).bookedSlots, [
      {startTime: '08:00', endTime: '09:00'},
      {startTime: '14:00', endTime: '15:00'},
    ]);
    assert.deepEqual(res.body.find((r) => r.id === 2).bookedSlots, []);
  });

  it('GET /api/rooms with invalid date does not validate format and returns 200 with empty bookedSlots', async () => {
    // Current behavior: date query param is passed directly to SQLite without validation.
    const res = await server.api('/api/rooms?date=not-a-date');
    assert.equal(res.status, 200);
    assert.equal(res.body.length, 3);
    for (const room of res.body) {
      assert.deepEqual(room.bookedSlots, []);
    }
  });

  it('GET /api/bookings filters strictly by owner, treats empty owner as all, and returns sorted joined shape', async () => {
    const unknown = await server.api('/api/bookings?owner=KhongTonTai');
    assert.equal(unknown.status, 200);
    assert.deepEqual(unknown.body, []);

    const ha = await server.api('/api/bookings?owner=H%C3%A0');
    assert.equal(ha.status, 200);
    assert.ok(ha.body.length >= 1);
    assert.ok(ha.body.every((b) => b.owner === 'Hà'));
    assert.deepEqual(Object.keys(ha.body[0]).sort(), [
      'date',
      'endTime',
      'id',
      'owner',
      'roomId',
      'roomName',
      'seriesId',
      'startTime',
      'status',
      'title',
    ]);

    const all = await server.api('/api/bookings');
    const emptyOwner = await server.api('/api/bookings?owner=');
    assert.equal(emptyOwner.status, 200);
    assert.deepEqual(emptyOwner.body, all.body);

    for (let i = 1; i < all.body.length; i += 1) {
      const prev = all.body[i - 1];
      const curr = all.body[i];
      const prevKey = `${prev.date}|${prev.startTime}|${String(prev.id).padStart(10, '0')}`;
      const currKey = `${curr.date}|${curr.startTime}|${String(curr.id).padStart(10, '0')}`;
      assert.ok(prevKey <= currKey, `Expected sorted order: ${prevKey} <= ${currKey}`);
    }
  });

  it('POST /api/bookings creates a clean weekly recurring series when no conflicts exist', async () => {
    const res = await postBooking({
      roomId: 2,
      owner: 'Nam',
      title: 'Họp lặp không trùng',
      date: '2032-05-03',
      startTime: '10:00',
      endTime: '11:00',
      repeatWeekly: true,
      weeks: 3,
    });
    assert.equal(res.status, 201);
    assert.equal(res.body.ok, true);
    assert.equal(res.body.createdCount, 3);
    assert.ok(typeof res.body.seriesId === 'string' && res.body.seriesId.length > 0);
    assert.deepEqual(res.body.dates, ['2032-05-03', '2032-05-10', '2032-05-17']);
  });

  it('POST /api/bookings rejects recurring series when all weeks conflict with 409', async () => {
    for (const date of ['2032-06-01', '2032-06-08']) {
      assert.equal(
        (await postBooking({roomId: 3, owner: 'Hà', title: 'Chặn hết', date, startTime: '09:00', endTime: '10:00'})).status,
        201,
      );
    }

    const res = await postBooking({
      roomId: 3,
      owner: 'Nam',
      title: 'Lặp trùng toàn bộ',
      date: '2032-06-01',
      startTime: '09:00',
      endTime: '10:00',
      repeatWeekly: true,
      weeks: 2,
      skipConflicts: true,
    });
    assert.equal(res.status, 409);
    assert.equal(res.body.error, 'Tất cả các tuần được chọn đều đã có lịch đặt');
  });

  it('POST /api/bookings rejects weeks > 12 or non-integer weeks and blank owner with 400', async () => {
    const base = {roomId: 1, owner: 'Nam', title: 'Kiểm tra tham số', date: '2032-07-01', startTime: '09:00', endTime: '10:00'};
    for (const weeks of [13, 2.5, '3', undefined]) {
      const res = await postBooking({...base, repeatWeekly: true, weeks});
      assert.equal(res.status, 400);
      assert.equal(res.body.error, 'Số tuần lặp phải là số nguyên từ 2 đến 12');
    }

    const blankOwner = await postBooking({...base, owner: '   '});
    assert.equal(blankOwner.status, 400);
    assert.equal(blankOwner.body.error, 'Thông tin chưa hợp lệ');
  });

  it('POST /api/bookings currently stores untrimmed owner and title verbatim', async () => {
    // Current behavior: isFilled() trims for validation, but INSERT stores raw strings.
    const date = '2032-07-15';
    const res = await postBooking({
      roomId: 1,
      owner: '  An  ',
      title: '  Họp có khoảng trắng  ',
      date,
      startTime: '15:00',
      endTime: '16:00',
    });
    assert.equal(res.status, 201);
    assert.deepEqual(res.body, {ok: true});

    const created = await findBooking((b) => b.date === date && b.startTime === '15:00');
    assert.ok(created);
    assert.equal(created.owner, '  An  ');
    assert.equal(created.title, '  Họp có khoảng trắng  ');
  });

  it('POST /api/bookings/:id/cancel works like PATCH and empty body defaults to single scope', async () => {
    const date = '2032-08-01';
    assert.equal(
      (await postBooking({roomId: 2, owner: 'Nam', title: 'Hủy bằng POST', date, startTime: '09:00', endTime: '10:00'})).status,
      201,
    );
    const created = await findBooking((b) => b.date === date && b.title === 'Hủy bằng POST');
    assert.ok(created);

    const cancelRes = await server.api(`/api/bookings/${created.id}/cancel`, {method: 'POST'});
    assert.equal(cancelRes.status, 200);
    assert.deepEqual(cancelRes.body, {
      ok: true,
      id: created.id,
      status: 'cancelled',
      cancelledIds: [created.id],
    });
  });

  it('PATCH /api/bookings/:id/cancel is idempotent for already-cancelled future booking and falls back to single on non-series or unknown scope', async () => {
    const date = '2032-08-05';
    assert.equal(
      (await postBooking({roomId: 2, owner: 'Nam', title: 'Hủy lặp lại', date, startTime: '11:00', endTime: '12:00'})).status,
      201,
    );
    const created = await findBooking((b) => b.date === date && b.title === 'Hủy lặp lại');
    assert.ok(created);

    const first = await server.api(`/api/bookings/${created.id}/cancel`, {
      method: 'PATCH',
      body: JSON.stringify({scope: 'following'}),
    });
    assert.equal(first.status, 200);
    assert.deepEqual(first.body, {ok: true, id: created.id, status: 'cancelled', cancelledIds: [created.id]});

    // Current behavior: cancelling an already-cancelled future booking returns 200 with cancelledIds: [].
    const second = await server.api(`/api/bookings/${created.id}/cancel`, {
      method: 'PATCH',
      body: JSON.stringify({scope: 'unknown-scope'}),
    });
    assert.equal(second.status, 200);
    assert.deepEqual(second.body, {ok: true, id: created.id, status: 'cancelled', cancelledIds: []});
  });

  it('PATCH /api/bookings/:id/cancel with scope following returns 409 when all remaining occurrences have passed', async () => {
    const seriesRes = await postBooking({
      roomId: 3,
      owner: 'Nam',
      title: 'Chuỗi quá khứ',
      date: '2020-01-01',
      startTime: '09:00',
      endTime: '10:00',
      repeatWeekly: true,
      weeks: 2,
    });
    assert.equal(seriesRes.status, 201);

    const occurrences = (await server.api('/api/bookings')).body.filter(
      (b) => b.seriesId === seriesRes.body.seriesId,
    );
    assert.equal(occurrences.length, 2);

    const res = await server.api(`/api/bookings/${occurrences[0].id}/cancel`, {
      method: 'PATCH',
      body: JSON.stringify({scope: 'following'}),
    });
    assert.equal(res.status, 409);
    assert.equal(res.body.error, 'Không thể hủy lịch đã bắt đầu hoặc đã qua');
  });

  it('PATCH /api/bookings/:id/reschedule allows moving onto a cancelled slot or adjacent slot, and rejects broken JSON or POST method', async () => {
    const date = '2032-09-10';
    assert.equal(
      (await postBooking({roomId: 1, owner: 'Nam', title: 'Slot sẽ hủy', date, startTime: '09:00', endTime: '10:00'})).status,
      201,
    );
    assert.equal(
      (await postBooking({roomId: 1, owner: 'Nam', title: 'Lịch cần đổi', date, startTime: '10:00', endTime: '11:00'})).status,
      201,
    );
    const cancelledTarget = await findBooking((b) => b.date === date && b.title === 'Slot sẽ hủy');
    const movable = await findBooking((b) => b.date === date && b.title === 'Lịch cần đổi');
    assert.equal((await server.api(`/api/bookings/${cancelledTarget.id}/cancel`, {method: 'PATCH'})).status, 200);

    // Move onto cancelled slot (09:00-10:00)
    const moved = await server.api(`/api/bookings/${movable.id}/reschedule`, {
      method: 'PATCH',
      body: JSON.stringify({startTime: '09:00', endTime: '10:00'}),
    });
    assert.equal(moved.status, 200);
    assert.deepEqual(moved.body, {ok: true, id: movable.id, startTime: '09:00', endTime: '10:00'});

    // Broken JSON -> 400
    const broken = await server.api(`/api/bookings/${movable.id}/reschedule`, {
      method: 'PATCH',
      body: '{invalid',
    });
    assert.equal(broken.status, 400);
    assert.equal(broken.body.error, 'Dữ liệu không hợp lệ');

    // POST is not supported on /reschedule -> falls through to 404 (not 405)
    const wrongMethod = await server.api(`/api/bookings/${movable.id}/reschedule`, {
      method: 'POST',
      body: JSON.stringify({startTime: '11:00', endTime: '12:00'}),
    });
    assert.equal(wrongMethod.status, 404);
    assert.equal(wrongMethod.body.error, 'Không tìm thấy');
  });

  it('PATCH /api/bookings/:id/reschedule validates time range before checking existence (400 instead of 404)', async () => {
    // Current behavior: invalid time range checked before DB lookup.
    const res = await server.api('/api/bookings/999999/reschedule', {
      method: 'PATCH',
      body: JSON.stringify({startTime: '12:00', endTime: '11:00'}),
    });
    assert.equal(res.status, 400);
    assert.equal(res.body.error, 'Giờ kết thúc phải sau giờ bắt đầu');
  });

  it('PATCH /api/bookings/:id/cancel with unknown scope silently treats it as single, leaving other series rows booked', async () => {
    const seriesRes = await postBooking({
      roomId: 1,
      owner: 'Nam',
      title: 'Chuỗi scope lạ',
      date: '2032-10-01',
      startTime: '13:00',
      endTime: '14:00',
      repeatWeekly: true,
      weeks: 2,
    });
    assert.equal(seriesRes.status, 201);

    const occurrences = (await server.api('/api/bookings')).body.filter(
      (b) => b.seriesId === seriesRes.body.seriesId,
    );
    assert.equal(occurrences.length, 2);

    const res = await server.api(`/api/bookings/${occurrences[0].id}/cancel`, {
      method: 'PATCH',
      body: JSON.stringify({scope: 'all'}),
    });
    assert.equal(res.status, 200);
    assert.deepEqual(res.body.cancelledIds, [occurrences[0].id]);

    const after = (await server.api('/api/bookings')).body.filter(
      (b) => b.seriesId === seriesRes.body.seriesId,
    );
    assert.equal(after.find((b) => b.id === occurrences[0].id).status, 'cancelled');
    assert.equal(after.find((b) => b.id === occurrences[1].id).status, 'booked');
  });

  it('GET /api/unknown returns 404 with Vietnamese error', async () => {
    const res = await server.api('/api/unknown');
    assert.equal(res.status, 404);
    assert.deepEqual(res.body, {error: 'Không tìm thấy'});
  });
});
