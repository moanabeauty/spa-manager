-- Cho khách nợ gắn với hoá đơn (03/12/2026, chủ spa chốt)
--   Quy trình: KTV / lễ tân lên hoá đơn (gói, dịch vụ…) →
--     (1) khách trả đủ  → chốt ngay như cũ;
--     (2) khách trả thiếu → hoá đơn được LƯU ở trạng thái "Chờ duyệt nợ" (draft) + gửi chủ spa / quản lý duyệt.
--         Gói chưa vào hồ sơ khách, chưa chọn buổi được.
--         Duyệt  → hoá đơn tự chốt (ngày bán = ngày lên hoá đơn), gói vào hồ sơ khách, ghi công nợ.
--         Từ chối → hoá đơn bị huỷ, tiền trừ thẻ (nếu có) được hoàn lại; nhân viên lên lại hoá đơn.
--   Chủ spa / quản lý tự bán: ghi nợ ngay (ghi lý do), không chờ duyệt.
--   Gói của hoá đơn còn nợ: tổng giá niêm yết các buổi đã chọn làm không được vượt số tiền khách đã trả
--   cho gói. Thu hết nợ thì làm bình thường.

-- ── 1. Có cần duyệt nợ không ─────────────────────────────────────────────
create or replace function public._debt_needs_approval(p_invoice uuid, p_debt numeric)
returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare v_cod numeric; v_channel text;
begin
  if coalesce(p_debt, 0) <= 0 then return false; end if;
  if public.has_role('owner', 'manager') then return false; end if;
  -- đường cũ: đã có yêu cầu cho nợ được duyệt trước
  if nullif(current_setting('app.debt_request', true), '') is not null then return false; end if;
  select channel into v_channel from public.invoices where id = p_invoice;
  if v_channel = 'online' then
    select cod_amount into v_cod from public.invoice_shipments where invoice_id = p_invoice;
    if coalesce(v_cod, 0) >= p_debt then return false; end if;   -- nợ chỉ là tiền ship thu hộ
  end if;
  return true;
end $$;
revoke execute on function public._debt_needs_approval(uuid, numeric) from public, anon;
grant execute on function public._debt_needs_approval(uuid, numeric) to authenticated;

-- ── 2. Giữ hoá đơn ở trạng thái "Chờ duyệt nợ" + tạo yêu cầu gắn hoá đơn ──
create or replace function public._hold_invoice_for_debt(p_invoice uuid, p_debt numeric)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_inv public.invoices;
  v_reason text := nullif(trim(current_setting('app.debt_reason', true)), '');
begin
  select * into v_inv from public.invoices where id = p_invoice for update;
  if not found or v_inv.status <> 'draft' then raise exception 'Hoá đơn không hợp lệ'; end if;
  if v_inv.created_by is distinct from (select auth.uid()) then raise exception 'Hoá đơn không hợp lệ'; end if;
  if v_inv.customer_id is null then raise exception 'Ghi nợ cần chọn khách hàng'; end if;
  if v_reason is null then raise exception 'Vui lòng ghi lý do cho khách nợ'; end if;
  update public.invoices
     set debt_amount = round(p_debt),
         debt_reason = v_reason,
         discount_request_id = nullif(current_setting('app.discount_request', true), '')::uuid,
         discount_reason = nullif(trim(current_setting('app.discount_reason', true)), '')
   where id = p_invoice;
  insert into public.discount_requests (branch_id, customer_id, appointment_id, amount, reason, kind, invoice_id)
  values (v_inv.branch_id, v_inv.customer_id, v_inv.appointment_id, round(p_debt), v_reason, 'debt', p_invoice);
end $$;
revoke execute on function public._hold_invoice_for_debt(uuid, numeric) from public, anon;
grant execute on function public._hold_invoice_for_debt(uuid, numeric) to authenticated;

-- ── 3. Thu tiền: khách trả thiếu (KTV / lễ tân) → giữ hoá đơn chờ duyệt thay vì báo lỗi ──
do $do$
declare v_def text; v_old text; v_new text;
begin
  v_def := pg_get_functiondef('public.checkout_invoice(uuid, uuid, uuid, jsonb, jsonb, numeric, text)'::regprocedure);
  v_old := $o$  update public.invoices set status = 'paid' where id = v_inv;$o$;
  v_new := $n$  if public._debt_needs_approval(v_inv, v_debt) then
    perform public._hold_invoice_for_debt(v_inv, v_debt);
    return v_inv;   -- chờ chủ spa / quản lý duyệt nợ: gói chưa vào hồ sơ khách
  end if;
  update public.invoices set status = 'paid' where id = v_inv;$n$;
  if position(v_old in v_def) = 0 then raise exception 'checkout_invoice: không tìm thấy đoạn cần sửa'; end if;
  if position('_hold_invoice_for_debt' in v_def) = 0 then
    execute replace(v_def, v_old, v_new);
  end if;
end $do$;

-- ── 4. Duyệt / từ chối cho nợ: tự chốt hoặc huỷ hoá đơn đang chờ ──────────
create or replace function public._finish_debt_invoice(p_req uuid, p_approve boolean, p_note text)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_req public.discount_requests;
  v_inv public.invoices;
  v_rec record;
begin
  select * into v_req from public.discount_requests where id = p_req;
  if v_req.invoice_id is null then return; end if;
  select * into v_inv from public.invoices where id = v_req.invoice_id for update;
  if not found or v_inv.status <> 'draft' then return; end if;

  if p_approve then
    perform set_config('app.debt_request', v_req.id::text, true);
    perform set_config('app.debt_reason', coalesce(v_inv.debt_reason, ''), true);
    perform set_config('app.discount_request', coalesce(v_inv.discount_request_id::text, ''), true);
    perform set_config('app.discount_reason', coalesce(v_inv.discount_reason, ''), true);
    -- ngày bán = ngày nhân viên lên hoá đơn (tiền khách trả đã thu từ lúc đó)
    update public.invoices set paid_at = v_inv.created_at, status = 'paid' where id = v_inv.id;
    perform set_config('app.debt_request', '', true);
    perform set_config('app.discount_request', '', true);
    if v_inv.appointment_id is not null then
      update public.appointments set status = 'completed'
       where id = v_inv.appointment_id and status not in ('completed', 'cancelled', 'no_show');
    end if;
  else
    -- tiền đã trừ thẻ: hoàn lại
    for v_rec in select card_id, sum(amount) amt from public.card_transactions
                  where invoice_id = v_inv.id and txn_type = 'charge' group by card_id loop
      insert into public.card_transactions (card_id, txn_type, amount, invoice_id, note)
      values (v_rec.card_id, 'refund', -v_rec.amt, v_inv.id, 'Hoàn tiền do không duyệt nợ – ' || v_inv.code);
    end loop;
    update public.invoices
       set status = 'cancelled',
           void_reason = 'Không duyệt cho nợ' || coalesce(': ' || nullif(trim(p_note), ''), ''),
           voided_at = now(), voided_by = (select auth.uid())
     where id = v_inv.id;
    -- lịch hẹn: bỏ đánh dấu trừ gói để thu lại
    if v_inv.appointment_id is not null then
      update public.appointment_services set customer_package_item_id = null, customer_package_id = null
       where appointment_id = v_inv.appointment_id and customer_package_item_id is not null
         and (select status from public.appointments where id = v_inv.appointment_id) <> 'completed';
    end if;
  end if;
end $$;
revoke execute on function public._finish_debt_invoice(uuid, boolean, text) from public, anon, authenticated;

create or replace function public.review_discount(p_id uuid, p_approve boolean, p_amount numeric default null, p_note text default null)
returns void
language plpgsql security definer set search_path = '' as $$
declare v_req record;
begin
  select * into v_req from public.discount_requests where id = p_id for update;
  if not found then raise exception 'Không tìm thấy yêu cầu'; end if;
  if v_req.kind = 'debt' then
    if not public.has_role('owner','manager') then raise exception 'Chỉ chủ spa / quản lý được duyệt cho nợ'; end if;
  elsif not public.has_role('owner') then raise exception 'Chỉ chủ spa được duyệt giảm giá'; end if;
  if v_req.status <> 'pending' then raise exception 'Yêu cầu đã được xử lý'; end if;
  if p_approve and p_amount is not null and (p_amount <= 0 or p_amount > v_req.amount) then
    raise exception 'Số tiền duyệt phải lớn hơn 0 và không quá số xin (%)', v_req.amount;
  end if;
  if p_approve and v_req.invoice_id is not null and p_amount is not null and round(p_amount) <> v_req.amount then
    raise exception 'Hoá đơn ghi nợ đúng % – chỉ duyệt đủ số này hoặc từ chối (nhân viên lên lại hoá đơn)',
      public.vn_money(v_req.amount);
  end if;
  update public.discount_requests
     set status = case when p_approve then 'approved' else 'rejected' end::public.discount_request_status,
         amount = case when p_approve and p_amount is not null then round(p_amount) else amount end,
         reviewed_by = (select auth.uid()), reviewed_at = now(), review_note = nullif(trim(p_note), '')
   where id = p_id;
  if v_req.kind = 'debt' then
    perform public._finish_debt_invoice(p_id, p_approve, p_note);
  end if;
end $$;
revoke execute on function public.review_discount(uuid, boolean, numeric, text) from public, anon;
grant execute on function public.review_discount(uuid, boolean, numeric, text) to authenticated;

-- Người lập (hoặc chủ / quản lý) huỷ hoá đơn đang chờ duyệt nợ, vd khách quay lại trả đủ
create or replace function public.cancel_debt_invoice(p_invoice uuid)
returns void
language plpgsql security definer set search_path = '' as $$
declare v_inv public.invoices; v_req uuid;
begin
  select * into v_inv from public.invoices where id = p_invoice for update;
  if not found or v_inv.status <> 'draft' then raise exception 'Hoá đơn không còn chờ duyệt nợ'; end if;
  if not (public.has_role('owner', 'manager') or v_inv.created_by = (select auth.uid())) then
    raise exception 'Chỉ người lập hoá đơn hoặc chủ spa / quản lý được huỷ';
  end if;
  select id into v_req from public.discount_requests
   where invoice_id = p_invoice and kind = 'debt' and status = 'pending' for update;
  if v_req is null then raise exception 'Hoá đơn không còn chờ duyệt nợ'; end if;
  update public.discount_requests
     set status = 'rejected', review_note = 'Người lập huỷ hoá đơn',
         reviewed_by = (select auth.uid()), reviewed_at = now()
   where id = v_req;
  perform public._finish_debt_invoice(v_req, false, 'Người lập huỷ hoá đơn');
end $$;
revoke execute on function public.cancel_debt_invoice(uuid) from public, anon;
grant execute on function public.cancel_debt_invoice(uuid) to authenticated;

-- ── 5. Gói của hoá đơn còn nợ: chỉ làm trong số tiền khách đã trả (giá niêm yết) ──
-- outstanding = còn nợ; credit = tiền khách đã trả cho phần gói; used = giá niêm yết các buổi đã chọn làm
create or replace function public.package_debt_info(p_customer_package uuid, p_exclude_aps uuid default null)
returns table(invoice_id uuid, invoice_code text, outstanding numeric, credit numeric, used numeric)
language plpgsql stable security definer set search_path = '' as $$
declare v_inv uuid; v_code text; v_left numeric; v_total numeric; v_nonpkg numeric; v_used numeric;
begin
  select ii.invoice_id into v_inv
    from public.customer_packages cp join public.invoice_items ii on ii.id = cp.invoice_item_id
   where cp.id = p_customer_package;
  if v_inv is null then return; end if;
  select d.outstanding, d.code into v_left, v_code from public.invoice_debts d where d.invoice_id = v_inv;
  if coalesce(v_left, 0) <= 0 then return; end if;
  select coalesce(sum(ii.amount), 0) - max(i.discount),
         coalesce(sum(ii.amount) filter (where ii.item_type <> 'package'), 0)
    into v_total, v_nonpkg
    from public.invoices i left join public.invoice_items ii on ii.invoice_id = i.id
   where i.id = v_inv group by i.id;
  -- tiền khách đã trả được tính trước cho các món khác trong hoá đơn, phần còn lại cho gói
  select coalesce(sum(coalesce(sv.price, ci.unit_price, 0)), 0) into v_used
    from public.appointment_services s
    join public.appointments a on a.id = s.appointment_id
    join public.services sv on sv.id = s.service_id
    join public.customer_package_items ci on ci.id = s.customer_package_item_id
    join public.customer_packages cp on cp.id = ci.customer_package_id
    join public.invoice_items ii on ii.id = cp.invoice_item_id
   where ii.invoice_id = v_inv and s.is_active and a.status not in ('cancelled', 'no_show')
     and (p_exclude_aps is null or s.id <> p_exclude_aps);
  return query select v_inv, v_code, v_left, greatest(0, v_total - v_left - v_nonpkg), v_used;
end $$;
revoke execute on function public.package_debt_info(uuid, uuid) from public, anon;
grant execute on function public.package_debt_info(uuid, uuid) to authenticated;

create or replace function public.package_debt_note(p_customer_package uuid)
returns text
language sql stable security definer set search_path = '' as $$
  select 'Khách còn nợ ' || public.vn_money(d.outstanding) || ' · được làm thêm '
         || public.vn_money(greatest(0, d.credit - d.used)) || ' (giá niêm yết)'
    from public.package_debt_info(p_customer_package) d;
$$;
revoke execute on function public.package_debt_note(uuid) from public, anon;
grant execute on function public.package_debt_note(uuid) to authenticated;

create or replace function public._aps_debt_cap()
returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_cp uuid; v_price numeric; v_svc text; d record;
begin
  if new.customer_package_item_id is null or not new.is_active then return new; end if;
  if tg_op = 'UPDATE' and old.customer_package_item_id is not distinct from new.customer_package_item_id
     and old.service_id is not distinct from new.service_id and old.is_active then
    return new;
  end if;
  select ci.customer_package_id, ci.unit_price into v_cp, v_price
    from public.customer_package_items ci where ci.id = new.customer_package_item_id;
  select * into d from public.package_debt_info(v_cp, new.id);
  if d.invoice_id is null then return new; end if;
  select coalesce(price, v_price, 0), coalesce(nullif(name_en, ''), name) into v_price, v_svc
    from public.services where id = new.service_id;
  if d.used + v_price > d.credit then
    raise exception 'Gói này khách còn nợ % (hoá đơn %). Theo tiền khách đã trả chỉ được làm thêm % (giá niêm yết), buổi "%" là %. Thu thêm nợ trước khi làm buổi này.',
      public.vn_money(d.outstanding), d.invoice_code, public.vn_money(greatest(0, d.credit - d.used)),
      v_svc, public.vn_money(v_price);
  end if;
  return new;
end $$;
drop trigger if exists aps_debt_cap on public.appointment_services;
create trigger aps_debt_cap before insert or update of customer_package_item_id, service_id, is_active
  on public.appointment_services for each row execute function public._aps_debt_cap();

-- KTV thấy ngay hạn mức khi chọn trừ buổi combo
do $do$
declare v_def text; v_old text; v_new text;
begin
  v_def := pg_get_functiondef('public.ktv_payment_options(uuid)'::regprocedure);
  v_old := $o$'left', case when i.total_qty is null then null else i.total_qty - i.used_qty end)$o$;
  v_new := $n$'left', case when i.total_qty is null then null else i.total_qty - i.used_qty end,
              'debt', public.package_debt_note(cp.id))$n$;
  if position(v_old in v_def) = 0 then raise exception 'ktv_payment_options: không tìm thấy đoạn cần sửa'; end if;
  if position('package_debt_note' in v_def) = 0 then execute replace(v_def, v_old, v_new); end if;
end $do$;

-- ── 6. Thông báo: ghi kèm các món trên hoá đơn; kết quả mở thẳng hoá đơn ──
do $do$
declare v_def text; v_old text; v_new text;
begin
  v_def := pg_get_functiondef('private.on_request_change()'::regprocedure);
  v_old := $o$v_body := concat_ws(' · ', v_name, (select full_name from public.customers where id = new.customer_id), public.vn_money(new.amount), new.reason);
    v_url := '/quan-ly/duyet-giam-gia'; v_result_url := '/quan-ly/thu-tien';$o$;
  v_new := $n$v_body := concat_ws(' · ', v_name, (select full_name from public.customers where id = new.customer_id),
                        (select string_agg(description, ', ') from public.invoice_items where invoice_id = new.invoice_id and new.kind = 'debt'),
                        public.vn_money(new.amount), new.reason);
    v_url := '/quan-ly/duyet-giam-gia';
    v_result_url := case when new.kind = 'debt' and new.invoice_id is not null then '/quan-ly/hoa-don/' || new.invoice_id else '/quan-ly/thu-tien' end;$n$;
  if position(v_old in v_def) = 0 then raise exception 'on_request_change: không tìm thấy đoạn cần sửa'; end if;
  if position('string_agg(description' in v_def) = 0 then execute replace(v_def, v_old, v_new); end if;
end $do$;
