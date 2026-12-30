# Báo cáo thực hiện — Ex09 (Characterization Tests & Refactor `server/bookings.js`)

## 1. Bảng phân tích route API & trường hợp chưa có test (Pha 1)

| Route / Method | Chức năng | Trạng thái test ban đầu (27 tests) | Đề xuất / Test đã bổ sung ở Pha 1 |
|---|---|---|---|
| `GET /api/health` | Kiểm tra server đang sống, trả `{ ok: true }` | Đã kiểm gián tiếp status `200` trong `safety.api.test.js` (chưa kiểm body) | Kiểm tra `200` và body đúng `{ ok: true }` |
| `GET /api/rooms` | Lấy danh sách phòng sắp xếp theo `id` (không kèm `bookedSlots`) | **Chưa có test** | Test không truyền `?date`, kiểm tra thứ tự `id` và không có thuộc tính `bookedSlots` |
| `GET /api/rooms?date=YYYY-MM-DD` | Lấy phòng kèm `bookedSlots` (`status = 'booked'`, sắp theo `start_time ASC`) | Test một phần (`booking.api.test.js` chỉ kiểm 1 slot ở phòng 1) | Test nhiều slot đã đặt (kiểm sort `startTime ASC`), loại trừ lịch đã hủy, và phòng trống `bookedSlots: []`; ghi nhận hành vi `?date=not-a-date` vẫn trả `200` |
| `GET /api/bookings` | Lấy toàn bộ lịch họp join tên phòng, sắp `date, start_time, id ASC` | Chỉ gọi phụ trợ để tìm ID | Test format đủ 10 trường JSON và kiểm chứng thứ tự sắp xếp |
| `GET /api/bookings?owner=<name>` | Lọc lịch theo người đặt (`owner`) | Chỉ gọi phụ trợ `?owner=Nam` | Test lọc chính xác theo `owner` (`Hà`), `owner` không tồn tại trả `[]`, `?owner=` rỗng trả tất cả |
| `POST /api/bookings` (đặt 1 lịch) | Tạo 1 lịch đặt mới, kiểm tra hợp lệ và trùng giờ | Đã test happy path, lỗi `400` (`title` rỗng/khoảng trắng, ngày sai/không tồn tại, phòng không tồn tại, giờ bằng/ngược), trùng giờ `409`, JSON lỗi | Bổ sung test `owner` chỉ có khoảng trắng (`400`) và characterization test hành vi lưu nguyên `owner`/`title` chưa `trim()` |
| `POST /api/bookings` (lặp hằng tuần) | Tạo chuỗi lặp 2–12 tuần trong transaction, hỗ trợ `skipConflicts` | Đã test `weeks: 1` (`400`), trùng một phần (`409`), `skipConflicts: true` (`201`) | Bổ sung test chuỗi sạch không trùng (`201`), trùng toàn bộ tuần (`409`), `weeks` > 12 / số thực / chuỗi / thiếu (`400`) |
| `PATCH /api/bookings/:id/cancel` | Hủy 1 lịch hoặc hủy từ lịch đó trở về sau (`scope: 'following'`) | Đã test hủy đơn, hủy chuỗi từ lịch 2, hủy chuỗi qua quá khứ–hiện tại–tương lai, `404`, JSON lỗi `400`, `409` quá khứ/đang diễn ra | Bổ sung test body rỗng mặc định `single`, hủy lại lịch tương lai đã hủy (idempotent `200`, `cancelledIds: []`), `following` trên lịch đơn, `scope` lạ (`'all'`) rơi về `single`, `following` khi mọi lịch còn lại đều đã qua (`409`) |
| `POST /api/bookings/:id/cancel` | Cũng được route hỗ trợ song song với `PATCH` | **Chưa có test** | Test gọi `POST` không kèm body, hủy thành công như `PATCH` |
| `PATCH /api/bookings/:id/reschedule` | Đổi `startTime`/`endTime` cho lịch `booked` chưa bắt đầu | Đã test `404`, `400` giờ sai, `409` lịch đã hủy/quá khứ/đang diễn ra, `200` đổi giờ trống, `409` trùng giờ khác | Bổ sung test đổi sang khung giờ vừa được hủy (`200`), JSON lỗi (`400`), kiểm tra giờ trước khi tra DB (`400` thay vì `404` với ID không tồn tại) |
| `POST /api/bookings/:id/reschedule` | Method không được hỗ trợ | **Chưa có test** | Test xác nhận trả `404 { error: 'Không tìm thấy' }` (không phải `405`) |
| `GET /api/*` (route không tồn tại) | Fallback API | **Chưa có test** | Test `GET /api/unknown` trả `404 { error: 'Không tìm thấy' }` |

Tổng cộng đã bổ sung **16 characterization tests** trong [`tests/booking.characterization.test.js`](tests/booking.characterization.test.js) (vượt yêu cầu tối thiểu 3 trường hợp).

## 2. Danh sách hành vi lạ / bug tiềm ẩn phát hiện được (KHÔNG sửa trong refactor)

Trong quá trình đọc `server/index.js` và viết test giữ hành vi, đã phát hiện các điểm lạ sau (đã giữ nguyên 100% khi refactor):

1. **`GET /api/rooms?date=<invalid>` không kiểm tra định dạng ngày:** Truyền `?date=not-a-date` vẫn trả `200` với `bookedSlots: []` cho tất cả phòng thay vì `400`.
2. **`POST /api/bookings` cho phép tạo lịch ở quá khứ hoặc đang diễn ra:** Không kiểm tra `isBookingNotStarted`, trong khi hủy và đổi giờ lại chặn (`409`). *(Lưu ý: bộ test gốc cũng dựa vào hành vi này để seed dữ liệu quá khứ/đang diễn ra.)*
3. **`POST /api/bookings` không `trim()` `owner` và `title` khi lưu DB:** Hàm `isFilled()` có gọi `.trim()` để kiểm tra rỗng, nhưng câu lệnh `INSERT` vẫn ghi nguyên chuỗi có khoảng trắng đầu/cuối.
4. **`POST /api/bookings` (đặt 1 lịch) không trả về `id` bản ghi mới:** Chỉ trả `{ ok: true }`, buộc client/test phải gọi thêm `GET /api/bookings`.
5. **`POST /api/bookings` kiểm tra `repeatWeekly` kiểu truthy, không ép boolean nghiêm ngặt:** Giá trị chuỗi như `"false"` vẫn bị coi là `true`.
6. **`POST /api/bookings` dùng `Number(roomId) || 0` khi kiểm phòng tồn tại nhưng truyền `roomId` thô vào `clashStmt`/`INSERT`:** Dựa vào type affinity của SQLite.
7. **`PATCH|POST /api/bookings/:id/cancel` idempotent khi lịch tương lai đã hủy (`200`, `cancelledIds: []`):** Khác với `/reschedule` (trả `409`). Với lịch quá khứ đã hủy: `scope: 'single'` trả `409`, còn `scope: 'following'` không có `candidates` lại trả `200`.
8. **`/cancel` âm thầm coi `scope` lạ (ví dụ `'all'`) là `'single'`:** Không báo lỗi `400`.
9. **`/cancel` hỗ trợ cả `POST` lẫn `PATCH`:** Hai method cho cùng một thao tác cập nhật trạng thái.
10. **`/cancel` với `scope: 'following'` luôn trả `{ ok: true, id: bookingId, status: 'cancelled', cancelledIds }`:** Ngay cả khi chính `bookingId` đó đã bắt đầu/qua và vẫn giữ nguyên trạng thái `'booked'` trong DB.
11. **`/reschedule` kiểm tra `isValidTimeRange` trước khi kiểm tra ID có tồn tại:** Gửi giờ sai lên ID `999999` trả `400` thay vì `404`.
12. **`/reschedule` với sai HTTP method (`POST`) trả `404` thay vì `405 Method Not Allowed`.**
13. **`/reschedule` với body rỗng trả `'Giờ kết thúc phải sau giờ bắt đầu'` thay vì `'Dữ liệu không hợp lệ'`.**
14. **Ghi chú kiến trúc:** `package.json` không cài `express`; server dùng `node:http`. Do đó ở Pha 2, `server/bookings.js` được tách thành module ESM export `handleBookingRoutes(request, response, url, {db, send})` thay vì cài thêm dependency mới.

## 3. So sánh số test trước và sau refactor

| Giai đoạn | Lệnh chạy | Số suite | Tổng test | Pass | Fail | Skipped | File bằng chứng |
|---|---|---:|---:|---:|---:|---:|---|
| Starter ban đầu (trước Pha 1) | `npm test` | 3 | 27 | 27 | 0 | 0 | (baseline trước khi thêm test) |
| Sau Pha 1 (sau khi thêm characterization tests, trước refactor) | `npm test` | 4 | 43 | 43 | 0 | 0 | `evidence/test-before-refactor.txt` |
| Sau Pha 2 (sau khi tách `server/bookings.js`, **không sửa file test**) | `npm test` | 4 | 43 | 43 | 0 | 0 | `evidence/test-after-refactor.txt` |

## 4. Lịch sử commit & danh sách file đã đổi

Các commit được tách riêng đúng theo từng pha:

1. `8632a63` — `chore: initial starter booking app` (baseline mã nguồn ban đầu)
2. `41b7f43` — `test: add characterization tests for booking routes` (Pha 1)
   - `tests/booking.characterization.test.js` (mới)
   - `evidence/test-before-refactor.txt` (mới)
3. `c5b55a2` — `refactor: extract booking routes to server/bookings.js` (Pha 2)
   - `server/bookings.js` (mới, 250 dòng)
   - `server/index.js` (sửa: rút gọn từ 301 dòng xuống 89 dòng, `-215/+3` trong diff pha 2)
   - `evidence/test-after-refactor.txt` (mới)
   - `evidence/git-diff-stat.txt` (mới)
4. Commit Pha 3 (tài liệu & `.gitignore`): `answers.md`, `ai-log.md`, `.gitignore`.

Trích nội dung `evidence/git-diff-stat.txt` (tại thời điểm Pha 2):

```text
=== git status ===
On branch main
Changes not staged for commit:
	modified:   server/index.js

Untracked files:
	evidence/git-diff-stat.txt
	evidence/test-after-refactor.txt
	server/bookings.js

=== git diff --stat ===
 server/index.js | 218 +-------------------------------------------------------
 1 file changed, 3 insertions(+), 215 deletions(-)
```

**Xác nhận:** Không có bất kỳ file test nào trong `tests/` bị chỉnh sửa ở Pha 2.

## 5. Hướng dẫn kiểm tra thủ công trên web & ảnh chụp cần lưu vào `evidence/`

Chạy ứng dụng để kiểm tra trên trình duyệt:

```bash
npm install
npm run build
npm start
```

Mở `http://localhost:5191` (hoặc chạy song song `npm run server` và `npm run dev` tại `http://localhost:5190`), kiểm tra các luồng sau và **chụp màn hình lưu vào thư mục `evidence/`**:

1. **Đặt lịch đơn (`evidence/manual-create-single.png`):**
   - Ở màn `Phòng họp`, chọn một ngày tương lai (hiển thị dạng `DD/MM/YYYY`), bấm `Đặt phòng này`.
   - Điền tiêu đề, giờ bắt đầu–kết thúc, bấm `Đặt phòng`.
   - Xác nhận thẻ lịch mới xuất hiện ở màn `Lịch của tôi` với trạng thái `Đã đặt` và khung giờ đó hiện `HH:MM–HH:MM đã đặt` ở `Phòng họp`.
2. **Hủy một lịch (`evidence/manual-cancel-single.png`):**
   - Ở màn `Lịch của tôi`, bấm `Hủy lịch` trên một thẻ `Đã đặt`.
   - Xác nhận hộp thoại hỏi xác nhận bằng tiếng Việt xuất hiện; thử bấm hủy bỏ thao tác để kiểm tra lịch vẫn giữ `Đã đặt`.
   - Bấm lại `Hủy lịch` → xác nhận đồng ý → tải lại trang (`F5`).
   - Xác nhận thẻ vẫn còn hiển thị với nhãn `Đã hủy`, không còn nút `Hủy lịch`, và khung giờ ở `Phòng họp` được mở lại.
3. **Hủy chuỗi lặp (`evidence/manual-cancel-series.png`):**
   - Đặt một lịch lặp hằng tuần (ví dụ 3 tuần liên tiếp).
   - Ở màn `Lịch của tôi`, chọn hủy từ buổi thứ 2 trở đi (`following`).
   - Xác nhận buổi 1 vẫn `Đã đặt`, buổi 2 và buổi 3 chuyển thành `Đã hủy` (tải lại trang vẫn đúng).
4. **Kiểm tra hiển thị `AGENTS.md` (tuỳ chọn, gộp chung ảnh trên):**
   - Thanh điều hướng trên cùng: `Đặt phòng họp` (`#b3121b`), 3 mục `Đặt phòng`, `Phòng họp`, `Lịch của tôi`.
   - Mọi ngày hiển thị dạng `DD/MM/YYYY`, danh sách dùng thẻ (card), không có `<table>`.
   - Không có màn đăng nhập, không có chức năng thêm/sửa/xóa phòng họp.
