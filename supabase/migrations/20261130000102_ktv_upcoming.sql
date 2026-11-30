-- Lịch sắp tới của KTV (từ ngày mai, p_days ngày) – để mở Chi tiết lịch, xin huỷ / xoá lịch. Không có SĐT khách.
create or replace function public.ktv_my_upcoming(p_days int default 14)
returns table(appointment_id uuid, start_at timestamptz, status text, customer_name text, services text, minutes int,
              ktv_confirmed_at timestamptz, is_consultation boolean, cancel_pending text)
language sql stable security definer set search_path = '' as $$
  with d as (select (now() at time zone 'Asia/Ho_Chi_Minh')::date + 1 as day),
  mine as (
    select a.* from public.appointments a, d
     where a.start_at >= (d.day::timestamp at time zone 'Asia/Ho_Chi_Minh')
       and a.start_at < ((d.day + least(greatest(p_days, 1), 60))::timestamp at time zone 'Asia/Ho_Chi_Minh')
       and a.status not in ('cancelled', 'no_show', 'completed')
       and (a.consult_technician_id = (select auth.uid())
            or exists (select 1 from public.appointment_services s
                        where s.appointment_id = a.id and s.technician_id = (select auth.uid())))
  )
  select m.id, m.start_at, m.status::text, c.full_name,
         coalesce((select string_agg(sv.name_en, ' + ' order by s.start_at)
                     from public.appointment_services s join public.services sv on sv.id = s.service_id
                    where s.appointment_id = m.id and s.technician_id = (select auth.uid())), ''),
         coalesce((select sum(extract(epoch from (s.end_at - s.start_at)) / 60)::int
                     from public.appointment_services s
                    where s.appointment_id = m.id and s.technician_id = (select auth.uid())), 0),
         m.ktv_confirmed_at,
         m.is_consultation or not exists (select 1 from public.appointment_services s where s.appointment_id = m.id),
         (select r.kind from public.appointment_cancel_requests r where r.appointment_id = m.id and r.status = 'pending' limit 1)
    from mine m join public.customers c on c.id = m.customer_id
   where (select public.is_staff())
   order by m.start_at
$$;
revoke execute on function public.ktv_my_upcoming(int) from public, anon;
grant execute on function public.ktv_my_upcoming(int) to authenticated;
