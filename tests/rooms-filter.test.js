import {after, before, describe, it} from 'node:test';
import assert from 'node:assert/strict';
import {
  CAPACITY_TOO_LARGE_MESSAGE,
  DUPLICATE_CAPACITY_MESSAGE,
  INVALID_CAPACITY_MESSAGE,
  parseMinCapacity,
} from '../src/capacity.js';
import {startServer} from './server-helper.js';

describe('parseMinCapacity helper', () => {
  it('treats empty, ASCII whitespace, null, and undefined as no filter', () => {
    for (const input of [undefined, null, '', '   ', '\t\r\n']) {
      assert.deepEqual(parseMinCapacity(input), {ok: true, value: null});
    }
  });

  it('parses valid positive integer strings including MAX_SAFE_INTEGER', () => {
    assert.deepEqual(parseMinCapacity('1'), {ok: true, value: 1});
    assert.deepEqual(parseMinCapacity('8'), {ok: true, value: 8});
    assert.deepEqual(parseMinCapacity(' 10 '), {ok: true, value: 10});
    assert.deepEqual(parseMinCapacity('\t08\n'), {ok: true, value: 8});
    assert.deepEqual(parseMinCapacity(String(Number.MAX_SAFE_INTEGER)), {
      ok: true,
      value: Number.MAX_SAFE_INTEGER,
    });
  });

  it('rejects zero, negative, decimal, text, NBSP, fullwidth digits, null byte, and non-strings safely', () => {
    const invalidInputs = [
      '0',
      '0000',
      '-0',
      '-1',
      '-8',
      '+8',
      '8.0',
      '8.5',
      '8,5',
      '1 0',
      'abc',
      '8 người',
      '1e2',
      'NaN',
      'Infinity',
      '８',
      '8\0',
      '8\u00a0',
      '\u00a08\u00a0',
      [],
      [8],
      true,
      false,
      8,
      {},
      Object.create(null),
    ];

    for (const input of invalidInputs) {
      assert.deepEqual(parseMinCapacity(input), {
        ok: false,
        value: null,
        error: INVALID_CAPACITY_MESSAGE,
      });
    }
  });

  it('returns dedicated error when integer exceeds MAX_SAFE_INTEGER', () => {
    for (const input of ['9007199254740992', '10000000000000000000', '9'.repeat(500)]) {
      assert.deepEqual(parseMinCapacity(input), {
        ok: false,
        value: null,
        error: CAPACITY_TOO_LARGE_MESSAGE,
      });
    }
  });
});

describe('GET /api/rooms minCapacity filter', () => {
  let server;

  before(async () => {
    server = await startServer();
  });

  after(async () => {
    await server.stop();
  });

  it('returns only rooms with capacity >= minCapacity and omits bookedSlots when date is absent', async () => {
    const min8 = await server.api('/api/rooms?minCapacity=8');
    assert.equal(min8.status, 200);
    assert.deepEqual(min8.body, [
      {id: 2, name: 'Phòng Trúc', capacity: 10},
      {id: 3, name: 'Phòng Mai', capacity: 20},
    ]);
    for (const room of min8.body) {
      assert.equal('bookedSlots' in room, false);
    }

    for (const query of ['?minCapacity=1', '?minCapacity=6', '?minCapacity=08', '?minCapacity=%208%20']) {
      const res = await server.api(`/api/rooms${query}`);
      assert.equal(res.status, 200, `Expected 200 for ${query}`);
    }
    assert.deepEqual((await server.api('/api/rooms?minCapacity=1')).body.map((r) => r.id), [1, 2, 3]);
    assert.deepEqual((await server.api('/api/rooms?minCapacity=6')).body.map((r) => r.id), [1, 2, 3]);
    assert.deepEqual((await server.api('/api/rooms?minCapacity=7')).body.map((r) => r.id), [2, 3]);
  });

  it('treats boundary capacity inclusively and returns empty array when none match', async () => {
    assert.deepEqual((await server.api('/api/rooms?minCapacity=10')).body.map((r) => r.id), [2, 3]);
    assert.deepEqual((await server.api('/api/rooms?minCapacity=20')).body.map((r) => r.id), [3]);

    for (const value of ['21', String(Number.MAX_SAFE_INTEGER)]) {
      const res = await server.api(`/api/rooms?minCapacity=${value}`);
      assert.equal(res.status, 200);
      assert.deepEqual(res.body, []);
    }
  });

  it('returns all rooms when minCapacity is blank', async () => {
    for (const query of ['?minCapacity=', '?minCapacity=%20%20']) {
      const res = await server.api(`/api/rooms${query}`);
      assert.equal(res.status, 200);
      assert.deepEqual(res.body.map((r) => r.id), [1, 2, 3]);
    }
  });

  it('combines date and minCapacity while returning bookedSlots and excluding cancelled bookings', async () => {
    const date = '2030-06-15';
    assert.equal(
      (
        await server.api('/api/bookings', {
          method: 'POST',
          body: JSON.stringify({
            roomId: 2,
            owner: 'Nam',
            title: 'Họp lọc sức chứa',
            date,
            startTime: '09:00',
            endTime: '10:30',
          }),
        })
      ).status,
      201,
    );
    assert.equal(
      (
        await server.api('/api/bookings', {
          method: 'POST',
          body: JSON.stringify({
            roomId: 3,
            owner: 'Nam',
            title: 'Họp sẽ hủy phòng Mai',
            date,
            startTime: '11:00',
            endTime: '12:00',
          }),
        })
      ).status,
      201,
    );
    const toCancel = (await server.api('/api/bookings')).body.find(
      (b) => b.date === date && b.title === 'Họp sẽ hủy phòng Mai',
    );
    assert.ok(toCancel);
    assert.equal((await server.api(`/api/bookings/${toCancel.id}/cancel`, {method: 'PATCH'})).status, 200);

    const res = await server.api(`/api/rooms?date=${date}&minCapacity=8`);
    assert.equal(res.status, 200);
    assert.deepEqual(res.body.map((r) => r.id), [2, 3]);
    assert.deepEqual(res.body.find((r) => r.id === 2).bookedSlots, [
      {startTime: '09:00', endTime: '10:30'},
    ]);
    assert.deepEqual(res.body.find((r) => r.id === 3).bookedSlots, []);
  });

  it('rejects duplicate minCapacity query params with 400 (prevents HPP)', async () => {
    for (const query of [
      '?minCapacity=8&minCapacity=abc',
      '?minCapacity=1&minCapacity=20',
      '?minCapacity=&minCapacity=abc',
      '?minCapacity=8&min%43apacity=20',
    ]) {
      const res = await server.api(`/api/rooms${query}`);
      assert.equal(res.status, 400, `Expected 400 for ${query}`);
      assert.equal(res.body.error, DUPLICATE_CAPACITY_MESSAGE);
    }
  });

  it('rejects raw +8 consistently with %2B8 and rejects invalid/malicious values with 400', async () => {
    const invalidQueries = [
      '?minCapacity=+8',
      '?minCapacity=%2B8',
      '?minCapacity=-5',
      '?minCapacity=-0',
      '?minCapacity=0',
      '?date=2030-06-15&minCapacity=-1',
      '?minCapacity=abc',
      '?minCapacity=8.0',
      '?minCapacity=8.5',
      '?minCapacity=1e2',
      '?minCapacity=NaN',
      '?minCapacity=Infinity',
      '?minCapacity=%EF%BC%98',
      '?minCapacity=8%00',
      '?minCapacity=__proto__',
      '?minCapacity=10%20OR%201=1',
      "?minCapacity=8'%20OR%20'1'='1",
      '?minCapacity=1;DROP%20TABLE%20rooms;--',
    ];

    for (const query of invalidQueries) {
      const res = await server.api(`/api/rooms${query}`);
      assert.equal(res.status, 400, `Expected 400 for ${query}`);
      assert.equal(res.body.error, INVALID_CAPACITY_MESSAGE);
    }

    for (const tooLarge of ['9007199254740992', '10000000000000000000', '9'.repeat(500)]) {
      const res = await server.api(`/api/rooms?minCapacity=${tooLarge}`);
      assert.equal(res.status, 400);
      assert.equal(res.body.error, CAPACITY_TOO_LARGE_MESSAGE);
    }

    const health = await server.api('/api/health');
    assert.equal(health.status, 200);
    assert.deepEqual(health.body, {ok: true});
  });
});
