import {useEffect, useRef, useState} from 'react';
import DateField from './DateField.jsx';
import {parseMinCapacity} from './capacity.js';

const FILTER_DEBOUNCE_MS = 200;

export default function RoomsView({onBookRoom}) {
  const [date, setDate] = useState('2027-03-15');
  const [minCapacityInput, setMinCapacityInput] = useState('');
  const [debouncedCapacity, setDebouncedCapacity] = useState(null);
  const [rooms, setRooms] = useState([]);
  const [loadedKey, setLoadedKey] = useState('');
  const [loading, setLoading] = useState(true);
  const [apiError, setApiError] = useState('');
  const [retryToken, setRetryToken] = useState(0);
  const inputRef = useRef(null);

  const capacityResult = parseMinCapacity(minCapacityInput);
  const minCapacity = capacityResult.ok ? capacityResult.value : null;
  const activeError = capacityResult.ok ? apiError : capacityResult.error;
  const hasDate = Boolean(date);
  const currentKey = `${date}|${minCapacity ?? ''}`;
  const isStale = loadedKey !== currentKey;

  useEffect(() => {
    if (!capacityResult.ok) {
      setDebouncedCapacity(null);
      return undefined;
    }
    if (minCapacity === null) {
      setDebouncedCapacity(null);
      return undefined;
    }
    const timer = setTimeout(() => {
      setDebouncedCapacity(minCapacity);
    }, FILTER_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [capacityResult.ok, minCapacity]);

  useEffect(() => {
    if (!capacityResult.ok || !hasDate) {
      setRooms([]);
      setLoadedKey('');
      setLoading(false);
      setApiError('');
      return undefined;
    }

    if (minCapacity !== debouncedCapacity) {
      setLoading(true);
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
        if (!cancelled) {
          setRooms(data);
          setLoadedKey(currentKey);
        }
      })
      .catch((err) => {
        if (err.name === 'AbortError') return;
        if (!cancelled) {
          setRooms([]);
          setLoadedKey('');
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
  }, [date, hasDate, minCapacity, debouncedCapacity, capacityResult.ok, currentKey, retryToken]);

  const handleClearFilter = () => {
    setMinCapacityInput('');
    setDebouncedCapacity(null);
    inputRef.current?.focus();
  };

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
          <div className="capacity-filter-controls">
            <input
              ref={inputRef}
              id="room-capacity-filter"
              type="text"
              inputMode="numeric"
              className={`filter-input ${!capacityResult.ok ? 'invalid' : ''}`}
              placeholder="Tất cả (VD: 8)"
              value={minCapacityInput}
              onChange={(event) => setMinCapacityInput(event.target.value)}
              aria-invalid={!capacityResult.ok}
              aria-describedby={activeError ? 'room-filter-error' : undefined}
            />
            {minCapacityInput !== '' && (
              <button
                type="button"
                className="btn-secondary btn-clear-filter"
                onClick={handleClearFilter}
              >
                Xóa lọc
              </button>
            )}
          </div>
        </div>
      </div>

      {activeError && (
        <div className="error-row filter-feedback">
          <p id="room-filter-error" className="feedback error" role="alert">
            {activeError}
          </p>
          {capacityResult.ok && apiError && (
            <button
              type="button"
              className="btn-secondary btn-clear-filter"
              onClick={() => setRetryToken((count) => count + 1)}
            >
              Thử lại
            </button>
          )}
        </div>
      )}

      {!hasDate ? (
        <p className="muted-text empty-state">Vui lòng chọn ngày để xem khung giờ đã đặt.</p>
      ) : !capacityResult.ok ? null : loading || isStale ? (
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
