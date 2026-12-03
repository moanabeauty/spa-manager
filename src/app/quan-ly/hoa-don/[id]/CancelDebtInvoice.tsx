"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { vnError } from "@/lib/format";

/** Người lập (hoặc chủ / quản lý) huỷ hoá đơn đang chờ duyệt nợ – vd khách quay lại trả đủ */
export default function CancelDebtInvoice({ id }: { id: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) {
    return (
      <button className="btn-ghost py-2 text-[#8A2323]" onClick={() => setOpen(true)}>
        Huỷ hoá đơn chờ duyệt
      </button>
    );
  }
  async function run() {
    setBusy(true);
    setError(null);
    const { error } = await createClient().rpc("cancel_debt_invoice", { p_invoice: id });
    setBusy(false);
    if (error) return setError(vnError(error.message));
    router.refresh();
  }
  return (
    <div className="w-full space-y-2 text-sm">
      <p className="text-xs text-ink/70">
        Huỷ hoá đơn này (vd khách trả đủ thì lên lại hoá đơn mới). Tiền trừ thẻ (nếu có) được hoàn lại; tiền mặt / chuyển khoản đã thu
        bạn tự xử lý với khách.
      </p>
      {error && <p className="text-xs text-[#8A2323]">{error}</p>}
      <div className="flex justify-end gap-2">
        <button className="btn-ghost py-2" onClick={() => setOpen(false)}>Thôi</button>
        <button className="btn-primary bg-[#8A2323] py-2 hover:bg-[#6d1b1b]" disabled={busy} onClick={run}>
          {busy ? "…" : "Huỷ hoá đơn"}
        </button>
      </div>
    </div>
  );
}
