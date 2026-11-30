-- KTV kết thúc buổi liệu trình TRƯỚC giờ dự kiến (30/11/2026)
-- Bấm "Hoàn thành buổi" sớm -> giờ kết thúc của liệu trình rút về lúc bấm, khung giờ còn lại được trả
-- (không còn tính là kín 4 khách / chi nhánh, đặt lịch mới vào được). Giờ dự kiến cũ lưu ở planned_end_at.
alter table public.appointment_services add column if not exists planned_end_at timestamptz;

do $$
begin
  execute replace(pg_get_functiondef('public.ktv_progress(uuid,text,jsonb)'::regprocedure),
    $old$    update public.appointment_services
       set work_done_at = coalesce(work_done_at, now()), steps_done = greatest(steps_done, v_total)
     where id = p_aps returning * into v;$old$,
    $new$    update public.appointment_services
       set work_done_at = coalesce(work_done_at, now()), steps_done = greatest(steps_done, v_total),
           -- kết thúc sớm: trả lại thời gian còn lại
           planned_end_at = case when work_done_at is null and now() > start_at and now() < end_at then end_at else planned_end_at end,
           end_at = case when work_done_at is null and now() > start_at and now() < end_at then now() else end_at end
     where id = p_aps returning * into v;
    update public.appointments a
       set end_at = greatest(a.start_at + interval '5 minutes',
                             (select max(s.end_at) from public.appointment_services s where s.appointment_id = a.id and s.is_active))
     where a.id = v.appointment_id
       and not exists (select 1 from public.appointment_services s
                        where s.appointment_id = a.id and s.is_active and s.work_done_at is null);$new$);
end $$;
