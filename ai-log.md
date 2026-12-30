# Nhật ký giao việc

## 1. Lời giao đã dùng

| Lần | Lời giao (chép nguyên văn) | Agent trả về gì | Bạn kiểm thế nào |
|---|---|---|---|
| 1 | Bạn là Senior Software Engineer Hãy thực hiện tuần tự theo đúng các pha dưới đây — tuyệt đối không gộp bước 1 và bước 2 vào chung một commit. Pha 1: Phân tích API thiếu test, viết characterization test & commit TRƯỚC. Pha 2: Refactor tách lịch sang `server/bookings.js` (KHÔNG sửa file test). Pha 3: Hoàn thiện tài liệu nộp bài (KHÔNG đụng .env, secrets, node_modules). | Đã thực hiện tuần tự 3 pha với các commit tách biệt: (1) `8632a63` baseline starter; (2) `41b7f43` thêm 16 characterization tests trong `tests/booking.characterization.test.js` + `evidence/test-before-refactor.txt` (27 → 43 tests pass); (3) `c5b55a2` tách toàn bộ route/logic phòng & lịch sang `server/bookings.js`, rút gọn `server/index.js` (301 → 89 dòng), không sửa file test, lưu `evidence/test-after-refactor.txt` và `evidence/git-diff-stat.txt` (43/43 pass); (4) Tạo `answers.md`, `ai-log.md`, củng cố `.gitignore`. | Chạy lại `git log --oneline`, `git show --stat 41b7f43 c5b55a2`, đối chiếu `evidence/test-before-refactor.txt` và `evidence/test-after-refactor.txt`, tự kiểm tra thủ công các luồng đặt lịch / hủy một lịch / hủy chuỗi lặp trên trình duyệt và chụp ảnh vào `evidence/`. |

### Ghi chú quyết định kỹ thuật & hành vi lạ

- **Không cài `express`:** `package.json` chỉ có `react`, `react-dom` (server dùng `node:http` và `node:sqlite`). Đã chọn cách tách `server/bookings.js` thành module ESM export `handleBookingRoutes(request, response, url, {db, send})` gắn vào `server/index.js` để không thêm dependency ngoài phạm vi.
- **Không sửa file test trong Pha 2:** Các test mới được viết ở file riêng `tests/booking.characterization.test.js` trong Pha 1 và giữ nguyên hoàn toàn ở Pha 2.
- **Các hành vi lạ đã ghi nhận (không sửa khi refactor):**
  - `GET /api/rooms?date=not-a-date` không validate ngày, trả `200` với `bookedSlots: []`.
  - `POST /api/bookings` cho phép tạo lịch ở quá khứ/đang diễn ra, không `trim()` `owner`/`title` khi lưu DB, đặt đơn không trả `id`, kiểm `repeatWeekly` theo truthy.
  - `/cancel` nhận cả `POST` và `PATCH`, mặc định body rỗng hoặc `scope` lạ là `'single'`, idempotent `200` khi hủy lại lịch tương lai đã hủy, luôn trả `status: 'cancelled'` ở top level kể cả khi `bookingId` tham chiếu đã qua và chưa đổi trạng thái.
  - `/reschedule` kiểm tra khung giờ (`400`) trước khi kiểm tra ID tồn tại (`404`), trả `404` thay vì `405` khi gọi `POST`.

## 2. Một chỗ agent làm lệch hoặc làm thiếu

- Lệch gì: Thư mục `starter-booking-app` ban đầu chưa khởi tạo git repository (`.git` chưa tồn tại) và chưa có `node_modules` (tuy nhiên `npm test` vẫn chạy được bằng Node 24 built-in `node --test` và `node:sqlite`). Ngoài ra, agent không thể tự chụp ảnh màn hình kiểm tra thủ công trên trình duyệt để hoàn thiện toàn bộ minh chứng UI.
- Phát hiện bằng cách nào: Khi chạy `git status` báo `fatal: not a git repository`, và khi kiểm tra `Test-Path node_modules` trả `False`.
- Đã xử lý và kiểm lại ra sao: Đã chạy `git init -b main` và tạo commit baseline `8632a63` (`chore: initial starter booking app`) trước khi thực hiện Pha 1 (`41b7f43`) và Pha 2 (`c5b55a2`), để đảm bảo lịch sử git tách bạch rõ từng pha. Ghi rõ hướng dẫn chạy `npm install`, `npm run build`, `npm start` và danh sách ảnh cần tự chụp trên trình duyệt vào `answers.md`.
