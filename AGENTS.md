---
description: Quy trình kiểm tra, deploy Cloudflare Worker và commit/push GitHub cho dự án Klaswell.
---

# Klaswell Post-Change Release Workflow

Sau khi hoàn tất các thay đổi code theo yêu cầu của người dùng trong dự án Klaswell (trừ khi người dùng nói rõ chỉ sửa thử/chưa commit hoặc chưa deploy):

1. **Kiểm tra bắt buộc trước khi release:**
   - Chạy `npm test` và `npm run build` ở thư mục gốc để đảm bảo toàn bộ test và TypeScript/Vite build đều pass.
   - Nếu có sửa file trong `worker/`, chạy thêm `npm --prefix worker run check`.
2. **Deploy Cloudflare Worker (khi `worker/` có thay đổi):**
   - Chạy `npm --prefix worker run deploy` và xác nhận deploy thành công trước khi kết thúc.
3. **Commit & Push lên GitHub:**
   - Kiểm tra `git status -s` và chỉ stage các file mã nguồn/tài liệu liên quan (tuyệt đối không stage `.env*`, `.wrangler/`, `node_modules/`, hoặc file bí mật).
   - Commit với message rõ ràng theo chuẩn Conventional Commits (ví dụ `feat: ...`, `fix: ...`) và `git push origin main` để Vercel tự cập nhật bản production.
