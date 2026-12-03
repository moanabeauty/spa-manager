import Link from "next/link";
import { fillPhones } from "@/lib/phones";
import { getCurrentUser } from "@/lib/supabase/server";
import { formatShortDate, formatTime, formatVnd } from "@/lib/format";
import ReviewButtons from "./ReviewButtons";
import PushToggle from "@/components/PushToggle";

export const metadata = { title: "Duyệt giảm giá & cho nợ – Moana Beauty" };

type Req = {
  id: string;
  kind: string;
  amount: number;
  reason: string;
  status: string;
  review_note: string | null;
  created_at: string;
  appointment_id: string | null;
  invoice_id: string | null;
  branches: { name: string } | null;
  customers: { id: string; full_name: string; phone: string | null } | null;
  requester: { full_name: string | null } | null;
  invoice: {
    id: string;
    code: string;
    status: string;
    invoice_items: { description: string | null; quantity: number; amount: number }[];
    payments: { amount: number }[];
  } | null;
};

const STATUS: Record<string, string> = { approved: "Đã duyệt", rejected: "Từ chối", used: "Đã dùng" };

const shortDate = formatShortDate;

export default async function DiscountApprovalPage() {
  const { supabase, profile } = await getCurrentUser();
  if (profile?.role !== "owner" && profile?.role !== "manager") {
    return <p className="card text-sm">Trang dành cho chủ spa.</p>;
  }
  const { data } = await supabase
    .from("discount_requests")
    .select(
      "id, kind, amount, reason, status, review_note, created_at, appointment_id, invoice_id, branches(name), customers(id, full_name), requester:profiles!discount_requests_requested_by_fkey(full_name), invoice:invoices!discount_requests_invoice_id_fkey(id, code, status, invoice_items(description, quantity, amount), payments(amount))",
    )
    .order("created_at", { ascending: false })
    .limit(60);
  const rows = (data ?? []) as unknown as Req[];
  await fillPhones(supabase, rows.map((r) => r.customers));
  const pending = rows.filter((r) => r.status === "pending");
  const done = rows.filter((r) => r.status !== "pending");
  const isOwner = profile?.role === "owner";
  const vapidKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? process.env.VAPID_PUBLIC_KEY ?? "";

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold text-navy">Duyệt giảm giá & cho nợ</h1>
        <p className="text-sm text-ink/70">Lễ tân / KTV xin giảm giá (chủ spa duyệt) hoặc xin cho khách nợ (chủ spa / quản lý duyệt) rồi mới thu được.</p>
      </div>
      {isOwner && vapidKey && <PushToggle publicKey={vapidKey} />}
      {pending.length === 0 && <p className="card text-sm text-ink/60">Không có yêu cầu nào đang chờ.</p>}
      {pending.map((r) => (
        <div key={r.id} className="card border-l-4 border-l-[#E0A526] p-4 text-sm">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <p className="text-lg font-bold text-navy">{r.kind === "debt" ? "Cho nợ" : "Giảm"} {formatVnd(Number(r.amount))}</p>
              <p>Lý do: {r.reason}</p>
              <p className="text-xs text-ink/60">
                {r.requester?.full_name ?? "?"} xin lúc {formatTime(r.created_at)} {shortDate(r.created_at)} · {r.branches?.name}
              </p>
            </div>
            {r.customers && (
              <Link href={`/quan-ly/khach-hang?id=${r.customers.id}`} className="text-right text-navy underline">
                {r.customers.full_name}
                <span className="block text-xs text-ink/60">{r.customers.phone}</span>
              </Link>
            )}
          </div>
          {r.kind === "debt" && r.invoice && (
            <div className="mt-3 rounded-xl bg-cream/60 p-3 text-sm">
              <p className="mb-1 text-xs font-semibold text-navy">
                Hoá đơn{" "}
                <Link href={`/quan-ly/hoa-don/${r.invoice.id}`} className="underline">{r.invoice.code}</Link> (chờ duyệt)
              </p>
              <ul className="space-y-0.5">
                {r.invoice.invoice_items.map((it, k) => (
                  <li key={k} className="flex justify-between gap-3">
                    <span className="min-w-0">{it.description}{it.quantity > 1 ? ` × ${it.quantity}` : ""}</span>
                    <span className="shrink-0">{formatVnd(Number(it.amount))}</span>
                  </li>
                ))}
              </ul>
              <div className="mt-2 flex justify-between border-t border-beige pt-1 text-xs">
                <span>Khách đã trả</span>
                <b>{formatVnd(r.invoice.payments.reduce((a, p) => a + Number(p.amount), 0))}</b>
              </div>
              <div className="flex justify-between text-xs text-[#8A2323]">
                <span>Xin nợ</span>
                <b>{formatVnd(Number(r.amount))}</b>
              </div>
              <p className="mt-1 text-xs text-ink/60">
                Duyệt → hoá đơn tự chốt, gói vào hồ sơ khách. Khách chỉ được làm các buổi trong số tiền đã trả (giá niêm yết) cho tới khi trả hết nợ.
                Từ chối → hoá đơn bị huỷ.
              </p>
            </div>
          )}
          {r.kind === "debt" && !r.invoice && (
            <p className="mt-2 text-xs text-[#7A5600]">Yêu cầu kiểu cũ (chưa gắn hoá đơn).</p>
          )}
          {isOwner || r.kind === "debt" ? (
            <ReviewButtons id={r.id} amount={Number(r.amount)} fixed={!!r.invoice} />
          ) : (
            <p className="mt-2 text-xs text-ink/60">Chờ chủ spa duyệt.</p>
          )}
        </div>
      ))}

      {done.length > 0 && (
        <div className="card p-0">
          <p className="px-4 pt-3 text-sm font-semibold text-navy">Đã xử lý gần đây</p>
          <ul className="divide-y divide-beige text-sm">
            {done.map((r) => (
              <li key={r.id} className="flex justify-between gap-3 px-4 py-2">
                <span className="min-w-0">
                  <span className="text-ink/50">{shortDate(r.created_at)}</span> {r.kind === "debt" ? "Cho nợ · " : ""}{r.customers?.full_name ?? "Khách lẻ"} · {r.reason}
                  <span className="block text-xs text-ink/50">
                    {r.requester?.full_name}
                    {r.review_note ? ` · ${r.review_note}` : ""}
                  </span>
                </span>
                <span className="shrink-0 text-right">
                  {formatVnd(Number(r.amount))}
                  <span className={`block text-xs ${r.status === "rejected" ? "text-[#8A2323]" : "text-[#22612A]"}`}>
                    {r.invoice_id ? <Link href={`/quan-ly/hoa-don/${r.invoice_id}`} className="underline">{STATUS[r.status]}</Link> : STATUS[r.status]}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
