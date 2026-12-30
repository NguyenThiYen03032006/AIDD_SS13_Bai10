# Báo cáo thực hiện — Ex10 (Review 2 lượt & Sửa lỗi tính năng lọc phòng theo số người)

- **Commit tính năng được review (Pha 1):** `e9d663e` (`feat: filter rooms by capacity`)
- **Yêu cầu gốc:** [`ex10/docs/feature-request.md`](../ex10/docs/feature-request.md)
- **Bằng chứng review:** [`evidence/review-turn-a.txt`](evidence/review-turn-a.txt), [`evidence/review-turn-b.txt`](evidence/review-turn-b.txt)
- **Bằng chứng test/build:** [`evidence/test-after-feature.txt`](evidence/test-after-feature.txt) (51/51 pass), [`evidence/test-after-fix.txt`](evidence/test-after-fix.txt) (**53/53 pass**, `vite build` pass)

---

## 1. Bảng gộp toàn bộ phát hiện từ Lượt A và Lượt B

| Phát hiện | Lượt nào thấy (A / B / Cả hai) | Đã tự kiểm chứng chưa | Đúng hay sai | Ghi chú kiểm chứng |
|---|---|---|---|---|
| 1. `GET /api/rooms` bỏ qua tham số `minCapacity` bị lặp (HTTP Parameter Pollution) — `server/bookings.js:24` | Cả hai (A & B) | Đã tự kiểm chứng | **Đúng** | Đã chạy `?minCapacity=8&minCapacity=abc` → `200 [2,3]`, `?minCapacity=1&minCapacity=20` → `200 [1,2,3]`, `?minCapacity=&minCapacity=abc` → `200 [1,2,3]`. Đã sửa: trả `400` (`DUPLICATE_CAPACITY_MESSAGE`). |
| 2. Xử lý dấu `+` không nhất quán giữa URL thô và URL encode (`?minCapacity=+8` vs `%2B8`) — `server/bookings.js:24`, `src/capacity.js:7` | B | Đã tự kiểm chứng | **Đúng** | Đã chạy `?minCapacity=+8` → `200 [2,3]` (do `URLSearchParams` đổi `+` thành `' '`), còn `?minCapacity=%2B8` → `400`. Đã sửa: kiểm tra query thô, từ chối `+` chưa encode trong `minCapacity` (`400`). |
| 3. Nhấp nháy dữ liệu cũ (stale rooms / empty state) khi chuyển `hợp lệ → không hợp lệ → hợp lệ` — `src/RoomsView.jsx:16-20, 111-118` | Cả hai (A & B) | Đã tự kiểm chứng (đọc luồng render React) | **Đúng** | Nhánh `!capacityResult.ok` không xóa `rooms` nên khi quay lại giá trị hợp lệ, 1 frame đầu trước effect vẫn hiện danh sách cũ. Đã sửa bằng `loadedKey` (`currentKey`) và reset `rooms` + `loadedKey`. |
| 4. Thiếu test UI/component và nhiều edge case API (`param lặp`, `+8`, `1/6/7`, `08`, `%208%20`, `MAX_SAFE_INTEGER`, `cancelled`, `-0`, `NaN`, `Infinity`, `８`, `8%00`, không có `bookedSlots` khi thiếu `date`) — `tests/rooms-filter.test.js` | Cả hai (A & B) | Đã tự kiểm chứng | **Đúng** | Đã bổ sung toàn bộ unit & API edge case vào `tests/rooms-filter.test.js` (51 → 53 tests). Ghi chú: repo chưa cài `@testing-library/react`/Playwright nên chưa có test DOM tự động cho `RoomsView.jsx`. |
| 5. Không debounce khi gõ `minCapacityInput` (gõ `100` bắn 3 request `1`, `10`, `100`) — `src/RoomsView.jsx:16-62` | A | Đã tự kiểm chứng (đọc `useEffect`) | **Đúng** | Đã sửa bằng debounce `200ms` cho `minCapacity`, vẫn validate lỗi và xóa lọc tức thì. |
| 6. `parseMinCapacity` thiếu kiểm tra `typeof raw === 'string'` và chấp nhận NBSP `\u00a0` (`[]` → `null`, `[8]` → `8`, `Object.create(null)` ném `TypeError`, `'8\u00a0'` → `8`) — `src/capacity.js:7` | Cả hai (A & B) *(B sâu hơn)* | Đã tự kiểm chứng | **Đúng** | Đã chạy trực tiếp: `parseMinCapacity([8])` → `8`, `[]` → `null`, `Object.create(null)` throw `TypeError`, `'8\u00a0'` → `8`. Đã sửa: chặn non-string (trừ `null`/`undefined`) và chỉ trim whitespace ASCII `[ \t\r\n]+`. |
| 7. Thông báo lỗi sai ngữ nghĩa khi số nguyên dương vượt `Number.MAX_SAFE_INTEGER` (ví dụ `9007199254740992`, `10000000000000000000`) — `src/capacity.js:15-17` | Cả hai (A & B) | Đã tự kiểm chứng | **Đúng** | Trước đây báo `"phải là số nguyên dương (từ 1 trở lên)"`. Đã sửa: tách riêng `CAPACITY_TOO_LARGE_MESSAGE = 'Số người dự họp quá lớn'`. |
| 8. *(Lỗi cũ liên quan)* Xóa trắng ngày lọc khiến phòng đã đặt bị hiển thị `"Còn trống cả ngày"` (`date=&minCapacity=8` thiếu `bookedSlots`, UI fallback `[]`) — `server/bookings.js:33`, `src/RoomsView.jsx:28, 121` | B | Đã tự kiểm chứng | **Đúng** | Đã chạy `/api/rooms?date=&minCapacity=8` → `200` không có `bookedSlots`. Đã sửa ở `RoomsView.jsx` (hiện `"Vui lòng chọn ngày để xem khung giờ đã đặt."` thay vì `"Còn trống cả ngày"`, không sửa backend để giữ nguyên characterization test `GET /api/rooms` không `date`). |
| 9. `width: 150px` trên `.filter-input` hơi hẹp cho `placeholder="Tất cả (VD: 8)"` — `src/styles.css:113-122` | A | Đã tự kiểm chứng (đọc CSS) | **Đúng** | Nội dung chỉ còn ~126px dễ cắt chữ. Đã sửa thành `width: 176px`. |
| 10. Trạng thái focus và invalid dùng chung màu viền `#b3121b` — `src/styles.css:124-131` | B | Đã tự kiểm chứng (đọc CSS) | **Đúng** | Đã tách: focus hợp lệ dùng viền/outline xám `#4b5563`; invalid (kể cả khi focus) dùng `#b3121b` + nền `#fef2f2`. |
| 11. Bố cục mobile hẹp (≤360px) khiến nút `Xóa lọc` rớt dòng lẻ loi — `src/styles.css:470-483` | B | Đã tự kiểm chứng (đọc CSS) | **Đúng** | Đã bọc input + `Xóa lọc` trong `.capacity-filter-controls` và xếp nhãn lên trên ở `@media (max-width: 600px)`. |
| 12. UX/a11y nhỏ: `aria-describedby` không gắn cho `apiError`, mất focus khi bấm `Xóa lọc`, thiếu nút `Thử lại` khi lỗi API, nút `Xóa lọc` hiện cả khi chỉ có khoảng trắng — `src/RoomsView.jsx:88-112` | Cả hai (A & B) *(mỗi lượt thấy một phần)* | Đã tự kiểm chứng (đọc JSX) | **Đúng** | Đã sửa: gắn `aria-describedby={activeError ? 'room-filter-error' : undefined}`, trả focus về `inputRef` khi xóa lọc, thêm nút `Thử lại` với `retryToken`. Giữ hiện `Xóa lọc` khi `minCapacityInput !== ''` để người dùng vẫn xóa được dấu cách thừa. |
| 13. Ẩn toàn bộ danh sách phòng khi nhập sai (`-5`/`abc`) — `src/RoomsView.jsx:111` | A | Đã tự kiểm chứng | **Đúng (trade-off UX)** | Không phải lỗi màn trắng (vẫn có tiêu đề, thanh lọc và báo lỗi đỏ rõ ràng); giữ nguyên để tránh hiển thị thẻ phòng gây hiểu nhầm với bộ lọc sai. |
| 14. Giả định nghiệp vụ: nhập `0` bị từ chối (`400`, từ 1 trở lên) — `src/capacity.js:15` | A | Đã tự kiểm chứng | **Cần xác nhận nghiệp vụ** | Phù hợp với ngữ cảnh "số người dự họp" ≥ 1; cần hỏi lại chị Linh nếu muốn coi `0` là "không lọc". |
| 15. Commit file log `evidence/test-after-feature.txt` vào git dễ lỗi thời — `evidence/test-after-feature.txt` | B | Đã tự kiểm chứng (đối chiếu đề bài) | **Sai (lệch bối cảnh bài tập)** | Đề bài Ex10 bắt buộc lưu và nộp `evidence/test-after-feature.txt` và `evidence/test-after-fix.txt` trong repo nên không chuyển sang `.gitignore`. |

---

## 2. Bảng so sánh Lượt A (cùng hội thoại) vs Lượt B (hội thoại mới)

*(Ghi chú cách đếm: theo từng mục trong bảng gộp mục 1; một số phát hiện gộp chung như #4 gồm cả test UI lẫn test API biên.)*

| Tiêu chí | Lượt A (cùng hội thoại) | Lượt B (hội thoại mới) |
|---|---|---|
| **Số phát hiện đúng** | **9** phát hiện đúng (#1, #3, #4, #5, #6, #7, #9, #12, #13) + **1** giả định nghiệp vụ cần xác nhận (#14) | **10** phát hiện đúng (#1, #2, #3, #4, #6, #7, #8, #10, #11, #12) — trong đó có **4 phát hiện mới** mà A bỏ sót (#2 `+8` vs `%2B8`, #8 `date=` rỗng, #10 trùng màu focus/invalid, #11 mobile ≤360px) và bắt sâu hơn ở #6 (`Object.create(null)` throw `TypeError`) |
| **Số phát hiện sai** | **0** | **1** (#15 lệch bối cảnh bài tập vì yêu cầu Ex10 bắt buộc nộp file log trong `evidence/`) |
| **Đường sai có được thử không?** | **Có.** Tự chạy probe cho `parseMinCapacity` (`""`, `"   "`, `\t8\n`, `\u00a08\u00a0`, `-0`, `0`, `00`, `8.0`, `8,5`, `８`, `NaN`, `Infinity`, `[8]`, `true`, `{}`, `9007199254740992`…) và API (`8&abc`, `6&20`, `abc&8`, `date`+`-1`, SQLi, `__proto__`, `/api/health`). | **Có (rộng hơn).** Chạy `npm test` (51/51 pass), probe thêm cả **`+8` vs `%2B8`**, **`=&abc`**, **`date=&minCapacity=8`**, **`[]`**, **`Object.create(null)`**, **`8\0`**, **chuỗi 500/1000 số**, và **`POST /api/rooms`**. |
| **Thời gian** | `~2 phút` | `Chưa điền ([số phút])` *(cần bổ sung thời gian thực tế bạn đo được cho Lượt B)* |

### Kết luận: Khi nào review cùng hội thoại, khi nào mở hội thoại mới?
- **Nên review ngay cùng hội thoại (Lượt A)** khi:
  - Thay đổi nhỏ, cần phản hồi nhanh để tự kiểm tra logic vừa viết, độ rộng CSS, hoặc giả định nghiệp vụ (`0`, debounce, trải nghiệm nhập liệu) vì agent đã nắm rõ bối cảnh đề bài và quy ước bài nộp (không gợi ý sai việc bỏ `evidence/*.txt`).
- **Nên mở hội thoại mới (Lượt B)** khi:
  - Cần review độc lập, không bị thiên kiến xác nhận (*confirmation bias*) từ quá trình tự code. Thực tế ở Ex10, **Lượt B không bị "quen tay"** nên đã phát hiện được những góc khuất nghiêm trọng/tinh vi mà Lượt A bỏ sót: **HTTP `+8` vs `%2B8`**, **`Object.create(null)` gây `TypeError`**, **xóa trắng `date` hiện `"Còn trống cả ngày"`**, **màu focus trùng màu invalid**, và **rớt dòng nút `Xóa lọc` trên mobile hẹp**.
- **Kết hợp tốt nhất:** Dùng Lượt A để rà nhanh ngay sau khi code xong; sau đó mở Lượt B để soát độc lập trước khi merge/nộp bài (kèm dán lại quy tắc dự án/ngữ cảnh nộp bài để tránh cảnh báo lệch bối cảnh như #15).

---

## 3. Tóm tắt các sửa lỗi đã thực hiện

1. [`src/capacity.js`](src/capacity.js): Thêm `CAPACITY_TOO_LARGE_MESSAGE` và `DUPLICATE_CAPACITY_MESSAGE`; kiểm tra `typeof raw !== 'string'` (an toàn với `[]`, `[8]`, `Object.create(null)`); chỉ trim whitespace ASCII (từ chối NBSP `\u00a0`).
2. [`server/bookings.js`](server/bookings.js): Thêm `extractRawMinCapacityValues(url.search)` để chặn tham số `minCapacity` bị lặp (`400`) và từ chối dấu `+` chưa encode trong `?minCapacity=+8` (`400`), vẫn giữ `?minCapacity=%208%20` (`200`).
3. [`src/RoomsView.jsx`](src/RoomsView.jsx): Thêm `loadedKey` chống chớp dữ liệu cũ; debounce `200ms`; nút `Thử lại` khi lỗi API; trả focus về input khi bấm `Xóa lọc`; gắn `aria-describedby` theo `activeError`; hiển thị nhắc chọn ngày khi `date` rỗng thay vì báo `"Còn trống cả ngày"`.
4. [`src/styles.css`](src/styles.css): Tăng `.filter-input` lên `176px`; tách màu focus vs invalid; bổ sung `.capacity-filter-controls` và `.error-row` để hiển thị gọn trên mobile ≤360px.
5. [`tests/rooms-filter.test.js`](tests/rooms-filter.test.js): Bổ sung test helper & API cho toàn bộ case biên (param lặp, `+8` vs `%2B8`, `MAX_SAFE_INTEGER` / vượt ngưỡng, `Object.create(null)`, `[]`, `[8]`, NBSP, `8%00`, `cancelled` cùng ngày, kiểm không có `bookedSlots` khi thiếu `date`, SQLi).

### Kết quả kiểm thử & build sau khi sửa
Xem chi tiết tại [`evidence/test-after-fix.txt`](evidence/test-after-fix.txt):
- `npm test`: **53/53 pass**, `0 fail`, `6 suites` (`554.88ms`).
- `npm run build`: **Thành công** (`dist/assets/index-on3sXUde.js` 200.71 kB, `518ms`).
