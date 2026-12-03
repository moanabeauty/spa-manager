-- Website (khoá công khai = anon) không được gọi has_role() nên chính sách đọc bài cũ bị lỗi
-- "permission denied for function has_role" -> website build ra 0 bài. Tách riêng:
-- anon chỉ đọc bài đã bật Đăng; tài khoản đăng nhập giữ quy tắc cũ (quản lý xem cả bài nháp).
alter policy "public read published" on public.posts to authenticated;
create policy "anon read published" on public.posts for select to anon using (is_published);
