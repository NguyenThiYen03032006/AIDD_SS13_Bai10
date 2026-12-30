# Nhật ký giao việc — Ex10

*(Bám cấu trúc mẫu `ai-log.md` của môn học — repo không có sẵn file `templates/ai-log.md`.)*

## 1. Lời giao đã dùng

| Lần | Lời giao (tóm tắt / nguyên văn ý chính) | Agent trả về gì | Bạn kiểm thế nào |
|---|---|---|---|
| 1 — Pha 1 (Triển khai) | Đọc `ex10/docs/feature-request.md` và mã nguồn; triển khai đầy đủ backend/frontend/validate cho tính năng lọc phòng theo số người; chạy test/build lưu `evidence/test-after-feature.txt`; kiểm tra `.gitignore`; commit riêng `feat: filter rooms by capacity`. | Tạo `src/capacity.js`, cập nhật `server/bookings.js`, `src/RoomsView.jsx`, `src/styles.css`, thêm `tests/rooms-filter.test.js`, lưu `evidence/test-after-feature.txt` (51/51 pass, `vite build` ok), commit `e9d663e`. | Chạy `git rev-parse --short HEAD`, `git show --stat`, đối chiếu `evidence/test-after-feature.txt`. |
| 2 — Lượt A (Review cùng hội thoại) | Review commit `e9d663e` (chỉ đọc, không sửa file); kiểm tra logic nghiệp vụ, edge cases, validate, bảo mật, UI/UX, test coverage; trả bảng kết quả và liệt kê case sai đã tự chạy. Thời gian: `~2 phút`. | 10 mục trong bảng gộp (9 lỗi/cải tiến đúng + 1 giả định nghiệp vụ về `0`, 0 sai), lưu tại [`evidence/review-turn-a.txt`](evidence/review-turn-a.txt). | Đọc đối chiếu trực tiếp với code và kết quả probe (`8&abc`, `6&20`, `[8]`, `9007199254740992`…). |
| 3 — Lượt B (Review hội thoại mới) | Mở hội thoại mới review độc lập commit `e9d663e` (chỉ đọc, không sửa file). Thời gian: `Chưa điền ([số phút])`. | 11 phát hiện (10 đúng — thêm `+8` vs `%2B8`, `date=` rỗng, `Object.create(null)` throw `TypeError`, trùng màu focus/invalid, mobile ≤360px; 1 lệch bối cảnh bài tập là gợi ý ignore `evidence/test-after-feature.txt`), lưu tại [`evidence/review-turn-b.txt`](evidence/review-turn-b.txt). | Tự chạy lại probe xác minh `+8` (`200`) vs `%2B8` (`400`), `[]`, `[8]`, `Object.create(null)`, `8\u00a0`, `=&abc`, `date=&minCapacity=8` trước khi sửa. |
| 4 — Pha hoàn thiện Ex10 | Gộp bảng phát hiện, so sánh Lượt A vs B theo 4 tiêu chí, rút kết luận, sửa các lỗi đã xác nhận, chạy test/build lưu `evidence/test-after-fix.txt`, cập nhật `answers.md` + `ai-log.md`, hoàn nguyên `package-lock.json`, commit `"Submit homework"`, thêm remote `github` và push. | Đã sửa `src/capacity.js`, `server/bookings.js`, `src/RoomsView.jsx`, `src/styles.css`, mở rộng `tests/rooms-filter.test.js` (53/53 pass, build ok), lưu `evidence/test-after-fix.txt`, cập nhật `answers.md` & `ai-log.md`. | Chạy `npm test`, `npm run build`, `git status`, `git log --oneline`, kiểm tra remote và push GitHub. |

## 2. Quyết định sửa lỗi từ 2 lượt review

- **Đã sửa:**
  - Chặn tham số `minCapacity` bị lặp (HTTP Parameter Pollution) và dấu `+` chưa encode (`?minCapacity=+8`) ở `server/bookings.js`.
  - Siết kiểm tra kiểu chuỗi (`typeof raw !== 'string'`), chỉ trim whitespace ASCII (từ chối NBSP `\u00a0`), tách riêng thông báo `CAPACITY_TOO_LARGE_MESSAGE` ở `src/capacity.js`.
  - Chống nhấp nháy dữ liệu cũ bằng `loadedKey`, thêm debounce `200ms`, nút `Thử lại` khi lỗi API, trả focus về ô nhập khi bấm `Xóa lọc`, gắn `aria-describedby` cho cả lỗi API, nhắc chọn ngày khi `date` rỗng ở `src/RoomsView.jsx`.
  - Mở rộng `.filter-input` lên `176px`, tách màu focus vs invalid, chỉnh bố cục mobile ≤360px ở `src/styles.css`.
  - Bổ sung test helper & API cho toàn bộ case biên ở `tests/rooms-filter.test.js`.
- **Chủ đích không sửa (kèm lý do):**
  - **Không chuyển `evidence/test-after-feature.txt` sang `.gitignore`** (gợi ý #15 của Lượt B): vì đề bài Ex10 yêu cầu nộp bằng chứng log test trong thư mục `evidence/`.
  - **Không đổi hành vi `GET /api/rooms` khi thiếu/sai `date` ở backend**: giữ nguyên để không phá characterization test của Ex09 (`tests/booking.characterization.test.js`); xử lý cảnh báo người dùng ở frontend khi xóa trắng ngày.
  - **Giữ chặn `minCapacity=0` (`400`)** và **giữ ẩn thẻ phòng cũ khi input lỗi**: cần xác nhận lại nếu chị Linh muốn đổi quy ước nghiệp vụ.

## 3. Liên kết bằng chứng

- Review Lượt A: [`evidence/review-turn-a.txt`](evidence/review-turn-a.txt)
- Review Lượt B: [`evidence/review-turn-b.txt`](evidence/review-turn-b.txt)
- Test & build sau Pha 1: [`evidence/test-after-feature.txt`](evidence/test-after-feature.txt) (51/51 pass)
- Test & build sau khi sửa lỗi: [`evidence/test-after-fix.txt`](evidence/test-after-fix.txt) (53/53 pass)
- Bảng tổng hợp & so sánh 2 lượt review: [`answers.md`](answers.md)

## 4. Điểm agent làm lệch hoặc cần lưu ý thêm

- **Lệch / thiếu gì:**
  1. Ở Pha 1, Lượt A (cùng hội thoại) bỏ sót các góc khuất như `?minCapacity=+8` (`200` vs `%2B8` `400`), `Object.create(null)` làm helper ném `TypeError`, và `date=` rỗng khiến UI hiện sai `"Còn trống cả ngày"`.
  2. Repo không có sẵn `templates/ai-log.md` nên đã bám theo cấu trúc file `ai-log.md` hiện có.
  3. Thời gian Lượt B trong lời giao còn để placeholder `[số phút]` nên chưa tự điền số liệu giả; cần cập nhật số phút thực tế.
  4. Chưa có bộ test UI/E2E tự động (`@testing-library/react` / Playwright chưa cài) nên các luồng hiển thị trên trình duyệt cần được kiểm tra thủ công thêm.
- **Đã xử lý ra sao:** Mở hội thoại mới cho Lượt B, tự chạy probe kiểm chứng độc lập từng phát hiện rồi mới sửa, giữ minh bạch mọi placeholder chưa có số liệu thật và chạy lại toàn bộ 53/53 tests + `vite build`.
