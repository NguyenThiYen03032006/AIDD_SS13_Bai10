import {useEffect, useState} from 'react';
import DateField from './DateField.jsx';
import {parseMinCapacity} from './capacity.js';

export default function RoomsView({onBookRoom}) {
  const [date, setDate] = useState('2027-03-15');
  const [minCapacityInput, setMinCapacityInput] = useState('');
  const [rooms, setRooms] = useState([]);
  const [loading, setLoading] = useState(true);
  const [apiError, setApiError] = useState('');

  const capacityResult = parseMinCapacity(minCapacityInput);
  const activeError = capacityResult.ok ? apiError : capacityResult.error;
  const minCapacity = capacityResult.ok ? capacityResult.value : null;

  useEffect(() => {
    if (!capacityResult.ok) {
      setLoading(false);
      setApiError('');
      return undefined;
    }

    const controller = new AbortController();
    let cancelled = false;
    setLoading(true);
    setApiError('');

    const params = new URLSearchParams({date});
    if (minCapacity !== null) {
      params.set('minCapacity', String(minCapacity));
    }

    fetch(`/api/rooms?${params.toString()}`, {signal: controller.signal})
      .then(async (response) => {
        const payload = await response.json().catch(() => null);
        if (!response.ok) {
          throw new Error(payload?.error || 'Không tải được danh sách phòng');
        }
        if (!Array.isArray(payload)) {
          throw new Error('Dữ liệu phòng họp không hợp lệ');
        }
        return payload;
      })
      .then((data) => {
        if (!cancelled) setRooms(data);
      })
      .catch((err) => {
        if (err.name === 'AbortError') return;
        if (!cancelled) {
          setRooms([]);
          setApiError(err.message || 'Không tải được danh sách phòng');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [date, minCapacity, capacityResult.ok]);

  return (
    <section className="page-section">
      <h1 className="page-title">Phòng họp</h1>

      <div className="filter-bar">
        <DateField
          value={date}
          onChange={setDate}
          prefix="Ngày: "
          className="date-pill"
          ariaLabel="Lọc theo ngày"
        />

        <div className="capacity-filter">
          <label htmlFor="room-capacity-filter" className="filter-label">
            Số người dự họp:
          </label>
          <input
            id="room-capacity-filter"
            type="text"
            inputMode="numeric"
            className={`filter-input ${!capacityResult.ok ? 'invalid' : ''}`}
            placeholder="Tất cả (VD: 8)"
            value={minCapacityInput}
            onChange={(event) => setMinCapacityInput(event.target.value)}
            aria-invalid={!capacityResult.ok}
            aria-describedby={!capacityResult.ok ? 'room-filter-error' : undefined}
          />
          {minCapacityInput !== '' && (
            <button
              type="button"
              className="btn-secondary btn-clear-filter"
              onClick={() => setMinCapacityInput('')}
            >
              Xóa lọc
            </button>
          )}
        </div>
      </div>

      {activeError && (
        <p id="room-filter-error" className="feedback error filter-feedback" role="alert">
          {activeError}
        </p>
      )}

      {!capacityResult.ok ? null : loading ? (
        <p className="muted-text">Đang tải danh sách phòng...</p>
      ) : apiError ? null : rooms.length === 0 ? (
        <p className="muted-text empty-state">
          {minCapacity !== null
            ? `Không có phòng họp nào đủ sức chứa từ ${minCapacity} người.`
            : 'Hiện chưa có phòng họp nào.'}
        </p>
      ) : (
        <div className="card-grid">
          {rooms.map((room) => {
            const slots = room.bookedSlots || [];
            return (
              <article key={room.id} className="card">
                <h2 className="card-title">{room.name}</h2>
                <p className="card-meta">Sức chứa: {room.capacity} người</p>
                <div className="slot-list">
                  {slots.length === 0 ? (
                    <p className="slot-empty">Còn trống cả ngày</p>
                  ) : (
                    slots.map((slot, index) => (
                      <p key={`${slot.startTime}-${slot.endTime}-${index}`} className="slot-booked">
                        {slot.startTime}–{slot.endTime} đã đặt
                      </p>
                    ))
                  )}
                </div>
                <div className="card-actions">
                  <button
                    type="button"
                    className="btn-primary"
                    onClick={() => onBookRoom(String(room.id), date)}
                  >
                    Đặt phòng này
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
