"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { vnError, formatTime, formatShortDate } from "@/lib/format";

export type CancelReq = {
  id: string;
  kind: "cancel" | "delete";
  reason: string;
  status: "pending" | "approved" | "rejected" | "withdrawn";
  review_note: string | null;
  reviewed_at: string | null;
  created_at: string;
};

const KIND = {
  cancel: { label: "Huỷ lịch", hint: "Khách báo huỷ / không đến – lịch chuyển \"Đã huỷ\", vẫn lưu trong lịch sử khách." },
  delete: { label: "Xoá lịch", hint: "Đặt nhầm / trùng lịch – xoá hẳn khỏi hệ thống." },
} as const;
const QUICK = ["Khách báo huỷ", "Khách đổi sang ngày khác", "Khách không đến", "Đặt nhầm / trùng lịch"];

/** KTV xin huỷ / xoá lịch – chủ spa duyệt mới có hiệu lực */
export default function CancelRequest({ appointmentId, last, started }: { appointmentId: string; last: CancelReq | null; started: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<"cancel" | "delete">("cancel");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function send() {
    if (!reason.trim()) return setError("Nhập lý do huỷ / xoá lịch.");
    setBusy(true);
    setError(null);
    const { error: e } = await createClient().rpc("request_appointment_cancel", { p_appt: appointmentId, p_kind: kind, p_reason: reason.trim() });
    setBusy(false);
    if (e) return setError(vnError(e.message));
    setOpen(false);
    setReason("");
    router.refresh();
  }

  async function withdraw(id: string) {
    setBusy(true);
    setError(null);
    const { error: e } = await createClient().rpc("withdraw_appointment_cancel", { p_id: id });
    setBusy(false);
    if (e) return setError(vnError(e.message));
    router.refresh();
  }

  if (last?.status === "pending") {
    return (
      <div className="space-y-1.5 rounded-xl border border-[#F0DFB4] bg-[#FFF8E8] px-3.5 py-3 text-[13px]">
        <p className="font-bold text-[#7A5A12]">⏳ Đang chờ chủ spa duyệt {KIND[last.kind].label.toLowerCase()}</p>
        <p>Lý do: {last.reason} · gửi {formatTime(last.created_at)} {formatShortDate(last.created_at)}</p>
        <button className="text-xs font-semibold text-navy underline disabled:opacity-50" disabled={busy} onClick={() => withdraw(last.id)}>
          Rút yêu cầu
        </button>
        {error && <p className="text-xs text-[#B3261E]">{error}</p>}
      </div>
    );
  }

  return (
    <div className="space-y-2">
      {last?.status === "rejected" && (
        <div className="rounded-xl bg-[#FDECEA] px-3.5 py-2.5 text-[13px] text-[#8C1D18]">
          Chủ spa không duyệt {KIND[last.kind].label.toLowerCase()}
          {last.review_note ? `: ${last.review_note}` : ""}. Lịch vẫn giữ nguyên.
        </div>
      )}
      {!open ? (
        started ? (
          <p className="text-xs text-[#646464]">Lịch đã bắt đầu làm – muốn huỷ hãy báo quản lý.</p>
        ) : (
          <button className="min-h-11 w-full rounded-[14px] border-[1.5px] border-[#B3261E]/40 bg-white text-sm font-semibold text-[#8C1D18]" onClick={() => setOpen(true)}>
            Xin huỷ / xoá lịch
          </button>
        )
      ) : (
        <div className="space-y-2.5 rounded-[14px] bg-white p-3.5">
          <p className="text-[15px] font-bold">Xin huỷ / xoá lịch</p>
          <div className="grid grid-cols-2 gap-2">
            {(Object.keys(KIND) as ("cancel" | "delete")[]).map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => setKind(k)}
                className={`min-h-11 rounded-xl border-[1.5px] text-sm font-semibold ${kind === k ? "border-navy bg-navy text-white" : "border-[#E6DDCC] text-navy"}`}
              >
                {KIND[k].label}
              </button>
            ))}
          </div>
          <p className="text-xs text-[#646464]">{KIND[kind].hint}</p>
          <div className="flex flex-wrap gap-1.5">
            {QUICK.map((q) => (
              <button key={q} type="button" onClick={() => setReason(q)} className={`rounded-full px-3 py-1 text-xs ${reason === q ? "bg-beige font-semibold" : "bg-cream"}`}>
                {q}
              </button>
            ))}
          </div>
          <textarea className="input min-h-[70px] text-sm" placeholder="Lý do (bắt buộc)" value={reason} onChange={(e) => setReason(e.target.value)} />
          <p className="text-xs text-[#646464]">Yêu cầu được gửi tới chủ spa. Chỉ khi chủ spa duyệt, lịch mới bị {kind === "delete" ? "xoá" : "huỷ"}.</p>
          {error && <p className="text-xs text-[#B3261E]">{error}</p>}
          <div className="flex gap-2">
            <button className="min-h-11 flex-1 rounded-xl border-[1.5px] border-navy text-sm font-semibold text-navy" onClick={() => { setOpen(false); setError(null); }}>
              Đóng
            </button>
            <button className="min-h-11 flex-[2] rounded-xl bg-[#8C1D18] text-sm font-semibold text-white disabled:opacity-50" disabled={busy} onClick={send}>
              {busy ? "Đang gửi…" : "Gửi chủ spa duyệt"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
