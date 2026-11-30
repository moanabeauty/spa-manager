-- Tự trừ thẻ / buổi combo khi KTV bấm Hoàn thành – Chủ spa / Quản lý duyệt (30/11/2026)
--   Khi MỌI liệu trình (đang hiệu lực) của 1 lịch đã Hoàn thành và đều chọn "Trừ thẻ" hoặc "Trừ buổi combo",
--   hệ thống tạo 1 yêu cầu "Trừ thẻ / combo" gửi chủ spa + quản lý chi nhánh.
--   Duyệt  = hệ thống tự lập hoá đơn (như màn Thu tiền) → trừ thẻ theo giá member / trừ buổi combo.
--   Không duyệt = không trừ gì; lễ tân / quản lý thu tiền ở màn Thu tiền như cũ.
--   Lịch có liệu trình trả tiền mặt (hoặc chưa chọn cách trả) → vẫn thu ở màn Thu tiền như cũ.

create table if not exists public.session_charge_requests (
  id uuid primary key default gen_random_uuid(),
  appointment_id uuid not null references public.appointments(id) on delete cascade,
  customer_id uuid references public.customers(id),
  branch_id uuid references public.branches(id),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'withdrawn')),
  summary text,
  card_amount numeric not null default 0,   -- ảnh chụp lúc tạo, màn duyệt tính lại theo dữ liệu hiện tại
  invoice_id uuid references public.invoices(id),
  created_at timestamptz not null default now(),
  reviewed_by uuid references public.profiles(id),
  reviewed_at timestamptz,
  review_note text
);
create unique index if not exists session_charge_requests_one_pending
  on public.session_charge_requests (appointment_id) where status = 'pending';
create index if not exists session_charge_requests_status on public.session_charge_requests (status, created_at);

alter table public.session_charge_requests enable row level security;
drop policy if exists "charge req read" on public.session_charge_requests;
create policy "charge req read" on public.session_charge_requests for select to authenticated
  using ((select public.has_role('owner', 'manager')) or (select public._is_my_appointment(appointment_id)));
revoke insert, update, delete on public.session_charge_requests from anon, authenticated;

-- Tóm tắt các dòng sẽ trừ của 1 lịch (dùng cho thông báo + màn duyệt)
create or replace function public.session_charge_preview(p_appt uuid)
returns table(aps_id uuid, service_name text, pay_with text, amount numeric, package_name text, left_qty integer,
              technician text, card_balance numeric)
language sql stable security definer set search_path = '' as $$
  select s.id, coalesce(nullif(sv.name_en, ''), sv.name), s.pay_with,
         case when s.pay_with = 'card' then sv.member_price else 0 end,
         p.name,
         case when i.total_qty is null then null else i.total_qty - i.used_qty end,
         pr.full_name,
         (select coalesce(sum(b.balance), 0) from public.service_card_balances b
            join public.service_cards sc on sc.id = b.card_id and sc.is_active
           where b.customer_id = a.customer_id)
    from public.appointments a
    join public.appointment_services s on s.appointment_id = a.id and s.is_active
    join public.services sv on sv.id = s.service_id
    left join public.customer_package_items i on i.id = s.customer_package_item_id
    left join public.customer_packages cp on cp.id = i.customer_package_id
    left join public.packages p on p.id = cp.package_id
    left join public.profiles pr on pr.id = s.technician_id
   where a.id = p_appt
     and (public.has_role('owner', 'manager') or public._is_my_appointment(p_appt))
   order by s.start_at
$$;
revoke execute on function public.session_charge_preview(uuid) from public, anon;
grant execute on function public.session_charge_preview(uuid) to authenticated;

-- Lịch đủ điều kiện tự trừ chưa? Đủ thì tạo yêu cầu + báo chủ spa / quản lý
create or replace function private.maybe_session_charge(p_appt uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  a public.appointments;
  v_id uuid; v_sum text; v_card numeric; v_name text;
begin
  select * into a from public.appointments where id = p_appt;
  if not found or a.customer_id is null or a.status in ('completed', 'cancelled', 'no_show') then return; end if;
  if not exists (select 1 from public.appointment_services where appointment_id = p_appt and is_active) then return; end if;
  -- tất cả liệu trình đã xong + đều trừ thẻ / combo
  if exists (select 1 from public.appointment_services
              where appointment_id = p_appt and is_active
                and (work_done_at is null or pay_with is null or pay_with not in ('card', 'combo')
                     or (pay_with = 'combo' and customer_package_item_id is null))) then
    return;
  end if;
  if exists (select 1 from public.invoices where appointment_id = p_appt and status <> 'cancelled') then return; end if;
  if exists (select 1 from public.session_charge_requests where appointment_id = p_appt and status = 'pending') then return; end if;

  select string_agg(coalesce(nullif(sv.name_en, ''), sv.name) || case when s.pay_with = 'card' then ' (thẻ)' else ' (combo)' end, ' + ' order by s.start_at),
         coalesce(sum(case when s.pay_with = 'card' then sv.member_price else 0 end), 0)
    into v_sum, v_card
    from public.appointment_services s join public.services sv on sv.id = s.service_id
   where s.appointment_id = p_appt and s.is_active;
  select full_name into v_name from public.customers where id = a.customer_id;

  insert into public.session_charge_requests (appointment_id, customer_id, branch_id, summary, card_amount)
  values (p_appt, a.customer_id, a.branch_id, v_sum, v_card)
  returning id into v_id;

  perform public.notify_users(public.staff_recipients(array['owner', 'manager']::public.user_role[], a.branch_id),
    'approval', 'Duyệt trừ thẻ / combo sau buổi làm',
    concat_ws(' · ', v_name, v_sum, case when v_card > 0 then 'trừ thẻ ' || replace(to_char(v_card, 'FM999G999G999'), ',', '.') || 'đ' end),
    '/quan-ly/cho-duyet#tru-the', 'session_charge_requests-' || v_id);
end $$;
revoke execute on function private.maybe_session_charge(uuid) from public, anon, authenticated;

-- KTV bấm Hoàn thành / đổi cách trả sau khi xong → kiểm tra lại
create or replace function private.aps_session_charge_trg()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.work_done_at is not null then
    perform private.maybe_session_charge(new.appointment_id);
  end if;
  -- yêu cầu đang chờ mà KTV đổi sang trả tiền mặt / bỏ trừ → tự đóng
  if new.pay_with is distinct from old.pay_with and coalesce(new.pay_with, '') not in ('card', 'combo') then
    update public.session_charge_requests set status = 'withdrawn', reviewed_at = now(),
           review_note = 'KTV đổi cách thanh toán – thu ở màn Thu tiền'
     where appointment_id = new.appointment_id and status = 'pending';
  end if;
  return null;
end $$;
drop trigger if exists aps_session_charge on public.appointment_services;
create trigger aps_session_charge after update of work_done_at, pay_with, customer_package_item_id, is_active
  on public.appointment_services for each row execute function private.aps_session_charge_trg();

-- Lịch đã thu tiền / huỷ ở nơi khác → yêu cầu đang chờ tự đóng
create or replace function private.close_session_charge()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.status in ('completed', 'cancelled', 'no_show') then
    update public.session_charge_requests set status = 'withdrawn', reviewed_at = now(),
           review_note = coalesce(review_note, 'Lịch đã được thu tiền / xử lý ở nơi khác')
     where appointment_id = new.id and status = 'pending';
  end if;
  return null;
end $$;
drop trigger if exists appointments_close_session_charge on public.appointments;
create trigger appointments_close_session_charge after update of status on public.appointments
  for each row execute function private.close_session_charge();

-- CHỦ SPA / QUẢN LÝ duyệt
create or replace function public.review_session_charge(p_id uuid, p_approve boolean, p_note text default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  r public.session_charge_requests;
  a public.appointments;
  v_items jsonb; v_inv uuid; v_bad int; v_ktv uuid[];
begin
  if not public.has_role('owner', 'manager') then raise exception 'Chỉ chủ spa / quản lý được duyệt trừ thẻ'; end if;
  select * into r from public.session_charge_requests where id = p_id for update;
  if not found or r.status <> 'pending' then raise exception 'Yêu cầu không còn chờ duyệt'; end if;
  select * into a from public.appointments where id = r.appointment_id;

  if p_approve then
    select count(*) into v_bad from public.appointment_services
     where appointment_id = r.appointment_id and is_active
       and (work_done_at is null or coalesce(pay_with, '') not in ('card', 'combo'));
    if v_bad > 0 then raise exception 'Lịch đã thay đổi (có liệu trình chưa xong / không trừ thẻ) – thu ở màn Thu tiền'; end if;

    select jsonb_agg(jsonb_build_object(
             'type', 'service',
             'appointment_service_id', s.id,
             'service_id', s.service_id,
             'technician_id', s.technician_id,
             'quantity', 1,
             'discount', 0,
             'paid_with_card', s.pay_with = 'card',
             'customer_package_item_id', case when s.pay_with = 'combo' then s.customer_package_item_id end,
             'sellers', '[]'::jsonb) order by s.start_at)
      into v_items
      from public.appointment_services s
     where s.appointment_id = r.appointment_id and s.is_active;

    -- lập hoá đơn y như màn Thu tiền (kiểm tra số dư thẻ, buổi combo, bảo hành… trong đó)
    v_inv := public.checkout_invoice_v3(a.branch_id, a.customer_id, a.id, v_items, '[]'::jsonb, 0,
                                        'Tự động: KTV hoàn thành – trừ thẻ / combo đã duyệt');
  end if;

  update public.session_charge_requests
     set status = case when p_approve then 'approved' else 'rejected' end,
         invoice_id = v_inv,
         reviewed_by = (select auth.uid()), reviewed_at = now(), review_note = nullif(trim(p_note), '')
   where id = p_id;

  select array_agg(distinct technician_id) into v_ktv from public.appointment_services
   where appointment_id = r.appointment_id and technician_id is not null;
  if v_ktv is not null then
    perform public.notify_users(v_ktv, 'result',
      case when p_approve then '✓ Đã trừ thẻ / combo' else '✗ Không duyệt trừ thẻ – lễ tân sẽ thu tiền' end,
      concat_ws(' · ', r.summary, nullif(trim(p_note), '')),
      '/quan-ly/ktv/lich/' || r.appointment_id, 'session_charge_result-' || p_id);
  end if;
  return v_inv;
end $$;
revoke execute on function public.review_session_charge(uuid, boolean, text) from public, anon;
grant execute on function public.review_session_charge(uuid, boolean, text) to authenticated;
