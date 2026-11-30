-- KTV xin HUỶ / XOÁ lịch hẹn – chủ spa duyệt (30/11/2026)
--   Huỷ lịch  = khách báo huỷ / không đến: lịch chuyển "Đã huỷ", vẫn còn trong lịch sử.
--   Xoá lịch  = đặt nhầm / trùng: xoá hẳn lịch khỏi hệ thống (chỉ khi chưa làm, chưa có hoá đơn, chưa có ảnh, chưa xin xuất kho).
-- KTV không tự huỷ được nữa: chỉ gửi yêu cầu, chủ spa bấm Duyệt thì hệ thống mới huỷ / xoá.

alter table public.appointments
  add column if not exists cancel_reason text,
  add column if not exists cancelled_by uuid references public.profiles(id),
  add column if not exists cancelled_at timestamptz;

create table if not exists public.appointment_cancel_requests (
  id uuid primary key default gen_random_uuid(),
  appointment_id uuid references public.appointments(id) on delete set null,
  kind text not null check (kind in ('cancel', 'delete')),
  reason text not null check (length(trim(reason)) > 0),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'withdrawn')),
  branch_id uuid references public.branches(id),
  -- ảnh chụp thông tin lịch lúc xin (lịch bị xoá vẫn đọc được lịch sử)
  customer_name text,
  appt_start timestamptz,
  summary text,
  requested_by uuid not null references public.profiles(id) default auth.uid(),
  created_at timestamptz not null default now(),
  reviewed_by uuid references public.profiles(id),
  reviewed_at timestamptz,
  review_note text
);
create unique index if not exists appointment_cancel_requests_one_pending
  on public.appointment_cancel_requests (appointment_id) where status = 'pending';
create index if not exists appointment_cancel_requests_status on public.appointment_cancel_requests (status, created_at);

alter table public.appointment_cancel_requests enable row level security;
drop policy if exists "cancel req read" on public.appointment_cancel_requests;
create policy "cancel req read" on public.appointment_cancel_requests for select to authenticated
  using (requested_by = (select auth.uid()) or (select public.has_role('owner', 'manager')));
-- ghi / sửa chỉ qua các hàm bên dưới
revoke insert, update, delete on public.appointment_cancel_requests from anon, authenticated;

-- Lý do không huỷ / xoá được (null = được)
create or replace function private.appt_cancel_block(p_appt uuid, p_kind text)
returns text language plpgsql stable security definer set search_path = '' as $$
declare v_status public.appointment_status;
begin
  select status into v_status from public.appointments where id = p_appt;
  if not found then return 'Không tìm thấy lịch hẹn'; end if;
  if v_status in ('completed', 'cancelled', 'no_show') then return 'Lịch đã đóng (đã xong / đã huỷ / khách không đến)'; end if;
  if exists (select 1 from public.appointment_services where appointment_id = p_appt and work_started_at is not null) then
    return 'Lịch đã bắt đầu làm liệu trình – không huỷ / xoá được, báo quản lý';
  end if;
  if exists (select 1 from public.invoices where appointment_id = p_appt and status <> 'cancelled')
     or exists (select 1 from public.invoice_items ii join public.appointment_services s on s.id = ii.appointment_service_id
                 where s.appointment_id = p_appt) then
    return 'Lịch đã lập hoá đơn – báo lễ tân xử lý hoá đơn trước';
  end if;
  if p_kind = 'delete' then
    if exists (select 1 from public.invoices where appointment_id = p_appt) then
      return 'Lịch có hoá đơn (kể cả đã huỷ) – chỉ HUỶ được, không xoá';
    end if;
    if exists (select 1 from public.session_photos where appointment_id = p_appt) then
      return 'Lịch đã có ảnh Trước – Sau – chỉ HUỶ được, không xoá';
    end if;
    if exists (select 1 from public.stock_requests where appointment_id = p_appt) then
      return 'Lịch đã có phiếu xin xuất kho – chỉ HUỶ được, không xoá';
    end if;
  end if;
  return null;
end $$;
revoke execute on function private.appt_cancel_block(uuid, text) from public, anon, authenticated;

-- KTV gửi yêu cầu huỷ / xoá lịch của mình
create or replace function public.request_appointment_cancel(p_appt uuid, p_kind text, p_reason text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  a public.appointments;
  v_block text; v_id uuid; v_name text; v_req text;
begin
  if p_kind not in ('cancel', 'delete') then raise exception 'Loại yêu cầu không hợp lệ'; end if;
  if coalesce(trim(p_reason), '') = '' then raise exception 'Nhập lý do huỷ / xoá lịch'; end if;
  select * into a from public.appointments where id = p_appt for update;
  if not found then raise exception 'Không tìm thấy lịch hẹn'; end if;
  if not (public._is_my_appointment(p_appt) or public.has_role('owner', 'manager', 'receptionist')) then
    raise exception 'Đây không phải lịch của bạn';
  end if;
  v_block := private.appt_cancel_block(p_appt, p_kind);
  if v_block is not null then raise exception '%', v_block; end if;
  if exists (select 1 from public.appointment_cancel_requests where appointment_id = p_appt and status = 'pending') then
    raise exception 'Lịch này đã có yêu cầu huỷ / xoá đang chờ chủ spa duyệt';
  end if;

  select full_name into v_name from public.customers where id = a.customer_id;
  insert into public.appointment_cancel_requests (appointment_id, kind, reason, branch_id, customer_name, appt_start, summary)
  values (p_appt, p_kind, trim(p_reason), a.branch_id, v_name, a.start_at, public.appointment_summary(p_appt))
  returning id into v_id;

  select full_name into v_req from public.profiles where id = (select auth.uid());
  perform public.notify_users(public.staff_recipients(array['owner']::public.user_role[], a.branch_id),
    'approval',
    case when p_kind = 'delete' then 'KTV xin XOÁ lịch hẹn' else 'KTV xin HUỶ lịch hẹn' end,
    concat_ws(' · ', v_req, v_name, public.vn_time(a.start_at), trim(p_reason)),
    '/quan-ly/cho-duyet#huy-lich', 'appointment_cancel_requests-' || v_id);
  return v_id;
end $$;
revoke execute on function public.request_appointment_cancel(uuid, text, text) from public, anon;
grant execute on function public.request_appointment_cancel(uuid, text, text) to authenticated;

-- KTV rút yêu cầu khi chưa được duyệt
create or replace function public.withdraw_appointment_cancel(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.appointment_cancel_requests set status = 'withdrawn', reviewed_at = now()
   where id = p_id and status = 'pending' and requested_by = (select auth.uid());
  if not found then raise exception 'Yêu cầu không còn chờ duyệt'; end if;
end $$;
revoke execute on function public.withdraw_appointment_cancel(uuid) from public, anon;
grant execute on function public.withdraw_appointment_cancel(uuid) to authenticated;

-- CHỦ SPA duyệt / không duyệt
create or replace function public.review_appointment_cancel(p_id uuid, p_approve boolean, p_note text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  r public.appointment_cancel_requests;
  v_block text; v_title text;
begin
  if not public.has_role('owner') then raise exception 'Chỉ chủ spa được duyệt huỷ / xoá lịch'; end if;
  select * into r from public.appointment_cancel_requests where id = p_id for update;
  if not found or r.status <> 'pending' then raise exception 'Yêu cầu không còn chờ duyệt'; end if;

  if p_approve then
    if r.appointment_id is null then raise exception 'Lịch hẹn không còn tồn tại'; end if;
    v_block := private.appt_cancel_block(r.appointment_id, r.kind);
    if v_block is not null then raise exception 'Không duyệt được: %', v_block; end if;
  end if;

  update public.appointment_cancel_requests
     set status = case when p_approve then 'approved' else 'rejected' end,
         reviewed_by = (select auth.uid()), reviewed_at = now(), review_note = nullif(trim(p_note), '')
   where id = p_id;

  if p_approve then
    perform set_config('moana.appt_cancel_ok', 'on', true);
    if r.kind = 'delete' then
      delete from public.appointments where id = r.appointment_id;
    else
      update public.appointments
         set status = 'cancelled', cancel_reason = r.reason, cancelled_by = r.requested_by, cancelled_at = now()
       where id = r.appointment_id;
    end if;
    perform set_config('moana.appt_cancel_ok', 'off', true);
  end if;

  v_title := case when p_approve then '✓ Đã duyệt ' else '✗ Không duyệt ' end
          || case when r.kind = 'delete' then 'xoá lịch' else 'huỷ lịch' end;
  perform public.notify_users(array[r.requested_by], 'result', v_title,
    concat_ws(' · ', r.customer_name, public.vn_time(r.appt_start), nullif(trim(p_note), '')),
    case when p_approve then '/quan-ly' else '/quan-ly/ktv/lich/' || r.appointment_id end,
    'appointment_cancel_result-' || p_id);
end $$;
revoke execute on function public.review_appointment_cancel(uuid, boolean, text) from public, anon;
grant execute on function public.review_appointment_cancel(uuid, boolean, text) to authenticated;

-- Chặn KTV tự huỷ lịch (kể cả gọi thẳng API) – phải qua duyệt của chủ spa.
-- Ngoại lệ: lịch chính KTV vừa tạo trong 10 phút (tạo lỗi -> huỷ lại), hoặc đang chạy từ hàm duyệt.
create or replace function private.guard_ktv_cancel()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.status = 'cancelled' and old.status is distinct from 'cancelled'
     and coalesce(current_setting('moana.appt_cancel_ok', true), 'off') <> 'on'
     and (select auth.uid()) is not null
     and public.has_role('technician')
     and not public.has_role('owner', 'manager', 'receptionist')
     and not (old.created_by = (select auth.uid()) and old.created_at > now() - interval '10 minutes') then
    raise exception 'KTV không tự huỷ lịch được – bấm "Xin huỷ / xoá lịch" để gửi chủ spa duyệt';
  end if;
  if new.status = 'cancelled' and old.status is distinct from 'cancelled' then
    new.cancelled_at := coalesce(new.cancelled_at, now());
    new.cancelled_by := coalesce(new.cancelled_by, (select auth.uid()));
  end if;
  return new;
end $$;
drop trigger if exists appointments_guard_ktv_cancel on public.appointments;
create trigger appointments_guard_ktv_cancel before update of status on public.appointments
  for each row execute function private.guard_ktv_cancel();

-- KTV cũng không tự xoá lịch (RLS delete vốn chỉ cho chủ / quản lý – giữ nguyên).

-- Lịch bị huỷ / xoá ở nơi khác thì yêu cầu đang chờ của lịch đó tự đóng
create or replace function private.close_cancel_requests()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'DELETE' or new.status in ('cancelled', 'completed', 'no_show') then
    update public.appointment_cancel_requests set status = 'withdrawn', reviewed_at = now(),
           review_note = coalesce(review_note, 'Lịch đã được xử lý ở nơi khác')
     where appointment_id = old.id and status = 'pending';
  end if;
  return case when tg_op = 'DELETE' then old else null end;
end $$;
drop trigger if exists appointments_close_cancel_requests on public.appointments;
create trigger appointments_close_cancel_requests after update of status on public.appointments
  for each row execute function private.close_cancel_requests();
drop trigger if exists appointments_close_cancel_requests_del on public.appointments;
create trigger appointments_close_cancel_requests_del before delete on public.appointments
  for each row execute function private.close_cancel_requests();
