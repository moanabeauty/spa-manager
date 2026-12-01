-- 103: Đặt lịch ngay trên website moanabeauty.vn (01/12/2026)
-- Khách KHÔNG cần đăng nhập: nhập tên + SĐT + cơ sở + giờ + (liệu trình hoặc tư vấn).
-- Lịch vào app như lịch online bình thường (source = 'online', chờ xác nhận) → lễ tân/KTV nhận thông báo.
-- Gọi từ hàm máy chủ của website (website/api/dat-lich.js) bằng khoá publishable (vai trò anon).

alter table public.appointments add column if not exists web_contact_name text;

create or replace function public.web_book(
  p_branch_id uuid, p_start_at timestamptz, p_name text, p_phone text,
  p_service_id uuid default null, p_note text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_name text := left(nullif(trim(p_name), ''), 80);
  v_phone text := public.normalize_phone(p_phone);
  v_local timestamp := p_start_at at time zone 'Asia/Ho_Chi_Minh';
  v_min int := extract(hour from v_local)::int * 60 + extract(minute from v_local)::int;
  v_svc record;
  v_customer uuid;
  v_appt uuid;
  v_dur int := 60;
  v_note text := left(nullif(trim(p_note), ''), 500);
begin
  if v_name is null then raise exception 'Vui lòng nhập họ tên'; end if;
  if v_phone is null or length(v_phone) < 10 or length(v_phone) > 11 or left(v_phone, 1) <> '0' then
    raise exception 'Số điện thoại chưa đúng (10 số, ví dụ 0912345678)';
  end if;
  if not exists (select 1 from public.branches where id = p_branch_id and is_active) then
    raise exception 'Vui lòng chọn cơ sở';
  end if;
  if p_start_at is null then raise exception 'Vui lòng chọn ngày và giờ'; end if;
  if p_start_at < now() + interval '60 minutes' then
    raise exception 'Vui lòng chọn giờ cách hiện tại ít nhất 60 phút';
  end if;
  if p_start_at > now() + interval '60 days' then
    raise exception 'Chỉ đặt được lịch trong vòng 60 ngày tới';
  end if;
  if v_min < 9 * 60 or v_min > 17 * 60 or v_min % 30 <> 0 or extract(second from v_local) <> 0 then
    raise exception 'Giờ đặt trên web từ 9:00 đến 17:00, mỗi suất cách nhau 30 phút';
  end if;

  -- chống spam: mỗi SĐT tối đa 3 lịch online đang chờ; toàn hệ thống tối đa 30 lịch từ web / giờ
  if (select count(*) from public.appointments a join public.customers c on c.id = a.customer_id
       where c.phone = v_phone and a.source = 'online' and a.status = 'pending' and a.start_at > now()) >= 3 then
    raise exception 'Số điện thoại này đã có 3 lịch đang chờ xác nhận. Moana sẽ liên hệ bạn sớm, hoặc bạn nhắn Zalo hotline giúp Moana nhé';
  end if;
  if (select count(*) from public.appointments where web_contact_name is not null and created_at > now() - interval '1 hour') >= 30 then
    raise exception 'Hệ thống đang bận, bạn vui lòng gọi hoặc nhắn Zalo hotline để đặt lịch';
  end if;

  if p_service_id is not null then
    select id, duration_minutes into v_svc from public.services
     where id = p_service_id and is_active and menu_tier = 'public';
    if not found then raise exception 'Liệu trình này cần tư vấn trước – vui lòng chọn "Chưa chọn liệu trình – đặt lịch tư vấn"'; end if;
    v_dur := v_svc.duration_minutes;
  end if;

  v_customer := public._booking_customer(null, v_name, v_phone, p_branch_id);

  insert into public.appointments (customer_id, branch_id, start_at, end_at, status, source, note,
                                   is_consultation, web_contact_name, created_by)
  values (v_customer, p_branch_id, p_start_at, p_start_at + make_interval(mins => v_dur), 'pending', 'online',
          concat_ws(' · ', 'Đặt trên website: ' || v_name, v_note), -- không ghi SĐT vào ghi chú (KTV không được thấy SĐT khách)
          p_service_id is null, v_name, null)
  returning id into v_appt;

  if p_service_id is not null then
    insert into public.appointment_services (appointment_id, service_id, start_at, end_at)
    values (v_appt, p_service_id, p_start_at, p_start_at + make_interval(mins => v_dur));
  end if;

  return jsonb_build_object('ok', true,
    'branch', (select name from public.branches where id = p_branch_id),
    'start', to_char(v_local, 'HH24:MI "ngày" DD/MM/YYYY'));
end $$;

revoke execute on function public.web_book(uuid, timestamptz, text, text, uuid, text) from public;
grant execute on function public.web_book(uuid, timestamptz, text, text, uuid, text) to anon, authenticated;
