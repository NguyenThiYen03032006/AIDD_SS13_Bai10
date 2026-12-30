import {after, before, describe, it} from 'node:test';
import assert from 'node:assert/strict';
import {INVALID_CAPACITY_MESSAGE, parseMinCapacity} from '../src/capacity.js';
import {startServer} from './server-helper.js';

describe('parseMinCapacity helper', () => {
  it('treats empty, whitespace, null, and undefined as no filter', () => {
    for (const input of [undefined, null, '', '   ']) {
      assert.deepEqual(parseMinCapacity(input), {ok: true, value: null});
    }
  });

  it('parses valid positive integer strings', () => {
    assert.deepEqual(parseMinCapacity('1'), {ok: true, value: 1});
    assert.deepEqual(parseMinCapacity('8'), {ok: true, value: 8});
    assert.deepEqual(parseMinCapacity(' 10 '), {ok: true, value: 10});
    assert.deepEqual(parseMinCapacity('08'), {ok: true, value: 8});
  });

  it('rejects zero, negative, decimal, text, and unsafe numbers', () => {
    for (const input of ['0', '-1', '-8', '8.5', 'abc', '8 người', '1e2', '+8', '999999999999999999999']) {
      assert.deepEqual(parseMinCapacity(input), {
        ok: false,
        value: null,
        error: INVALID_CAPACITY_MESSAGE,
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

  it('returns only rooms with capacity >= 8 when minCapacity=8', async () => {
    const res = await server.api('/api/rooms?minCapacity=8');
    assert.equal(res.status, 200);
    assert.deepEqual(
      res.body.map((r) => ({id: r.id, name: r.name, capacity: r.capacity})),
      [
        {id: 2, name: 'Phòng Trúc', capacity: 10},
        {id: 3, name: 'Phòng Mai', capacity: 20},
      ],
    );
  });

  it('treats boundary capacity inclusively and returns empty array when none match', async () => {
    const eq10 = await server.api('/api/rooms?minCapacity=10');
    assert.equal(eq10.status, 200);
    assert.deepEqual(eq10.body.map((r) => r.id), [2, 3]);

    const eq20 = await server.api('/api/rooms?minCapacity=20');
    assert.equal(eq20.status, 200);
    assert.deepEqual(eq20.body.map((r) => r.id), [3]);

    const gt20 = await server.api('/api/rooms?minCapacity=21');
    assert.equal(gt20.status, 200);
    assert.deepEqual(gt20.body, []);
  });

  it('returns all rooms when minCapacity is blank', async () => {
    for (const query of ['?minCapacity=', '?minCapacity=%20%20']) {
      const res = await server.api(`/api/rooms${query}`);
      assert.equal(res.status, 200);
      assert.deepEqual(res.body.map((r) => r.id), [1, 2, 3]);
    }
  });

  it('combines date and minCapacity while returning bookedSlots', async () => {
    const date = '2030-06-15';
    const createRes = await server.api('/api/bookings', {
      method: 'POST',
      body: JSON.stringify({
        roomId: 2,
        owner: 'Nam',
        title: 'Họp lọc sức chứa',
        date,
        startTime: '09:00',
        endTime: '10:30',
      }),
    });
    assert.equal(createRes.status, 201);

    const res = await server.api(`/api/rooms?date=${date}&minCapacity=8`);
    assert.equal(res.status, 200);
    assert.deepEqual(res.body.map((r) => r.id), [2, 3]);
    assert.deepEqual(res.body.find((r) => r.id === 2).bookedSlots, [
      {startTime: '09:00', endTime: '10:30'},
    ]);
    assert.deepEqual(res.body.find((r) => r.id === 3).bookedSlots, []);
  });

  it('rejects invalid minCapacity values with 400 and Vietnamese message while staying alive', async () => {
    for (const raw of ['-5', '0', 'abc', '8.5', '1e2', '10%20OR%201=1']) {
      const res = await server.api(`/api/rooms?minCapacity=${raw}`);
      assert.equal(res.status, 400, `Expected 400 for minCapacity=${raw}`);
      assert.equal(res.body.error, INVALID_CAPACITY_MESSAGE);
    }

    const health = await server.api('/api/health');
    assert.equal(health.status, 200);
    assert.deepEqual(health.body, {ok: true});
  });
});
