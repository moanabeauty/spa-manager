import { redirect } from "next/navigation";
import Link from "next/link";
import { fillPhones } from "@/lib/phones";
import { getCurrentUser } from "@/lib/supabase/server";
import { formatDate, formatShortDate, formatTime, formatVnd } from "@/lib/format";
import { METHOD_LABEL } from "@/lib/billing";
import PrintButton from "./PrintButton";
import VoidButton from "./VoidButton";
import DebtCollect from "./DebtCollect";
import CancelDebtInvoice from "./CancelDebtInvoice";
import ShipmentEditor, { type Shipment } from "./ShipmentEditor";
import OnlineReceipt from "./OnlineReceipt";
import { SHIP_STATUS } from "@/lib/shipping";
import { canCheckout } from "@/lib/staff";

export const metadata = { title: "Hoá đơn – Moana Beauty" };

type Inv = {
  id: string;
  code: string;
  status: string;
  paid_at: string | null;
  created_at: string;
  note: string | null;
  void_reason: string | null;
  discount_reason: string | null;
  voided_at: string | null;
  appointment_id: string | null;
  branches: { name: string; address: string } | null;
  customers: { id: string; full_name: string; phone: string | null } | null;
  creator: { full_name: string | null } | null;
  invoice_items: {
    id: string;
    item_type: string;
    description: string | null;
    quantity: number;
    unit_price: number;
    discount: number;
    amount: number;
    paid_with_card: boolean;
    customer_package_id: string | null;
    invoice_item_sellers: { amount: number; profiles: { full_name: string | null } | null }[];
  }[];
  payments: { id: string; method: string; amount: number }[];
  channel: string;
  debt_amount: number;
  debt_reason: string | null;
  debt_payments: { id: string; method: string; amount: number; created_at: string; note: string | null }[];
  invoice_shipments: Shipment | null;
};

export default async function InvoicePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ moi?: string }>;
}) {
  const { id } = await params;
  const sp = await searchParams;
  const { supabase, profile } = await getCurrentUser();
  if (profile?.role === "marketing") redirect("/quan-ly/marketing"); // Marketing không xem khách hàng
  const { data } = await supabase
    .from("invoices")
    .select(
      `id, code, status, paid_at, created_at, note, void_reason, discount_reason, voided_at, appointment_id,
       branches(name, address), customers(id, full_name), creator:profiles!invoices_created_by_fkey(full_name),
       invoice_items(id, item_type, description, quantity, unit_price, discount, amount, paid_with_card, customer_package_id,
         invoice_item_sellers(amount, profiles(full_name))),
       payments(id, method, amount), channel, debt_amount, debt_reason,
       debt_payments(id, method, amount, created_at, note),
       invoice_shipments(carrier, tracking_code, recipient_name, recipient_phone, address, shipping_fee, cod_amount, status, note, stock_out_at, stock_back_at, ship_fee_payer)`,
    )
    .eq("id", id)
    .maybeSingle();
  if (!data) return <p className="card text-sm">Không tìm thấy hoá đơn.</p>;
  const inv = data as unknown as Inv;
  if (inv) await fillPhones(supabase, [inv.customers]);
  const total = inv.invoice_items.reduce((a, i) => a + Number(i.amount), 0);
  const gross = inv.invoice_items.reduce((a, i) => a + Number(i.unit_price) * i.quantity, 0);
  const discount = gross - total;
  const cancelled = inv.status === "cancelled";
  const pendingDebt = inv.status === "draft"; // chờ chủ spa / quản lý duyệt cho nợ
  const paidNow = inv.payments.reduce((a, p) => a + Number(p.amount), 0);
  const collected = inv.debt_payments.reduce((a, p) => a + Number(p.amount), 0);
  const owed = cancelled ? 0 : Math.max(0, total - paidNow - collected);
  const sh = inv.invoice_shipments;
  const showSellers = profile?.role === "owner" || profile?.role === "manager" || profile?.role === "receptionist";
  const onlineReceipt = inv.channel === "online" && !!sh;
  const { data: allBranches } = onlineReceipt
    ? await supabase.from("branches").select("id, name, address, phone").eq("is_active", true).order("created_at")
    : { data: null };

  return (
    <div className="space-y-4">
      {pendingDebt && (
        <div className="card space-y-2 border-l-4 border-l-[#E0A526] p-4 text-sm print:hidden">
          <p className="font-semibold text-[#7A5600]">
            ⏳ Hoá đơn đang chờ chủ spa / quản lý duyệt cho nợ {formatVnd(Number(inv.debt_amount))}
          </p>
          <p className="text-xs text-ink/70">
            Hoá đơn đã được lưu{inv.debt_reason ? ` (lý do: ${inv.debt_reason})` : ""}. Duyệt xong hoá đơn tự chốt, gói vào hồ sơ khách
            và mới chọn buổi được. Không duyệt thì hoá đơn bị huỷ. Bạn sẽ nhận thông báo kết quả.
          </p>
          {(profile?.role === "owner" || profile?.role === "manager") && (
            <Link href="/quan-ly/duyet-giam-gia" className="btn-primary inline-block py-2">Đi tới duyệt</Link>
          )}
          <CancelDebtInvoice id={inv.id} />
        </div>
      )}
      {sp.moi && !cancelled && !pendingDebt && (
        <div className="card flex flex-wrap items-center justify-between gap-2 border-l-4 border-l-[#22612A] p-4 text-sm print:hidden">
          <span>{inv.channel === "online" ? "✓ Đã lên đơn online. In hoá đơn gửi kèm hàng cho khách." : "✓ Đã thu tiền và chốt hoá đơn."}</span>
          <span className="flex gap-2">
            {inv.channel === "online" && <PrintButton />}
            <Link
              href={inv.channel === "online" ? "/quan-ly/ban-online" : inv.appointment_id ? "/quan-ly/lich-hen" : "/quan-ly/thu-tien"}
              className="btn-outline py-2"
            >
              {inv.channel === "online" ? "Về Bán hàng online" : inv.appointment_id ? "Về lịch hẹn" : "Thu hoá đơn khác"}
            </Link>
            {inv.customers && <Link href={`/quan-ly/khach-hang?id=${inv.customers.id}`} className="btn-ghost py-2">Hồ sơ khách</Link>}
          </span>
        </div>
      )}

      {onlineReceipt && sh && (
        <OnlineReceipt
          code={inv.code}
          at={inv.paid_at ?? inv.created_at}
          items={inv.invoice_items}
          payments={inv.payments}
          debtPayments={inv.debt_payments}
          sh={sh}
          owed={owed}
          cancelled={cancelled}
          staff={inv.creator?.full_name ?? null}
          branches={(allBranches ?? []) as { id: string; name: string; address: string | null; phone: string | null }[]}
        />
      )}

      {!onlineReceipt && (
      <div className={`card space-y-4 print:border-0 print:shadow-none ${cancelled ? "opacity-70" : ""}`}>
        <div className="text-center">
          <p className="text-lg font-bold tracking-[0.2em] text-navy">MOANA BEAUTY</p>
          {inv.branches && <p className="text-xs text-ink/60">{inv.branches.address}</p>}
          <p className="mt-2 font-semibold">HOÁ ĐƠN {inv.code}{inv.channel === "online" ? " · ĐƠN ONLINE" : ""}</p>
          <p className="text-xs text-ink/60">
            {inv.paid_at ? `${formatTime(inv.paid_at)} · ${formatDate(inv.paid_at)}` : formatDate(inv.created_at)}
          </p>
          {cancelled && (
            <p className="mt-2 rounded-lg bg-[#F6D5D5] px-3 py-2 text-sm font-semibold text-[#8A2323]">
              ĐÃ HUỶ{inv.void_reason ? ` – ${inv.void_reason}` : ""}
            </p>
          )}
        </div>

        <div className="text-sm">
          <p>Khách: <b>{inv.customers?.full_name ?? "Khách lẻ"}</b> {inv.customers?.phone && `· ${inv.customers.phone}`}</p>
          {inv.creator?.full_name && <p className="text-ink/60">Thu ngân: {inv.creator.full_name}</p>}
        </div>

        <table className="w-full text-sm">
          <tbody>
            {inv.invoice_items.map((it) => (
              <tr key={it.id} className="border-t border-beige align-top">
                <td className="py-2 pr-2">
                  <p>
                    {it.description}
                    {it.quantity > 1 && ` ×${it.quantity}`}
                  </p>
                  {Number(it.discount) > 0 && (
                    <p className="text-xs text-ink/50">
                      {formatVnd(Number(it.unit_price) * it.quantity)} − giảm {formatVnd(Number(it.discount))}
                    </p>
                  )}
                  {it.paid_with_card && <p className="text-xs text-navy">Trả bằng thẻ tài khoản</p>}
                  {showSellers && it.invoice_item_sellers.length > 0 && (
                    <p className="text-xs text-ink/50 print:hidden">
                      Doanh số: {it.invoice_item_sellers.map((s) => `${s.profiles?.full_name ?? "?"} ${formatVnd(Number(s.amount))}`).join(", ")}
                    </p>
                  )}
                </td>
                <td className="py-2 text-right whitespace-nowrap">{it.customer_package_id ? "Trừ gói" : formatVnd(Number(it.amount))}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="space-y-1 border-t border-beige pt-3 text-sm">
          {discount > 0 && (
            <>
              <p className="flex justify-between"><span>Tổng tiền</span><span>{formatVnd(gross)}</span></p>
              <p className="flex justify-between"><span>Giảm giá</span><span>−{formatVnd(discount)}</span></p>
              {inv.discount_reason && <p className="text-xs text-ink/60 print:hidden">Lý do giảm: {inv.discount_reason}</p>}
            </>
          )}
          <p className="flex justify-between text-base font-bold text-navy"><span>Thanh toán</span><span>{formatVnd(total)}</span></p>
          {inv.payments.map((p) => (
            <p key={p.id} className="flex justify-between text-ink/70">
              <span>{METHOD_LABEL[p.method] ?? p.method}</span>
              <span>{formatVnd(Number(p.amount))}</span>
            </p>
          ))}
          {inv.debt_payments.map((p) => (
            <p key={p.id} className="flex justify-between text-[#22612A]">
              <span>Thu nợ {formatShortDate(p.created_at)} · {METHOD_LABEL[p.method] ?? p.method}</span>
              <span>{formatVnd(Number(p.amount))}</span>
            </p>
          ))}
          {Number(inv.debt_amount) > 0 && (
            <div className="mt-2 grid grid-cols-3 gap-2 rounded-xl bg-cream p-2 text-center text-xs">
              <div><p className="text-ink/60">Phải trả</p><p className="font-bold">{formatVnd(total)}</p></div>
              <div><p className="text-ink/60">Đã trả</p><p className="font-bold text-[#22612A]">{formatVnd(paidNow + collected)}</p></div>
              <div><p className="text-ink/60">Còn nợ</p><p className={`font-bold ${owed > 0 ? "text-[#8A2323]" : "text-[#22612A]"}`}>{owed > 0 ? formatVnd(owed) : "Đã trả đủ"}</p></div>
            </div>
          )}
          {inv.debt_reason && <p className="text-xs text-ink/60 print:hidden">Lý do nợ: {inv.debt_reason}</p>}
        </div>
        {sh && (
          <div className="space-y-0.5 border-t border-beige pt-3 text-sm">
            <p className="flex items-center justify-between">
              <b>Giao hàng</b>
              <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${SHIP_STATUS[sh.status]?.cls ?? ""}`}>{SHIP_STATUS[sh.status]?.label}</span>
            </p>
            <p>{[sh.recipient_name, sh.recipient_phone].filter(Boolean).join(" · ")}</p>
            {sh.address && <p className="text-ink/70">{sh.address}</p>}
            <p className="text-ink/70">
              {[sh.carrier, sh.tracking_code ? `Mã vận đơn ${sh.tracking_code}` : "Chưa có mã vận đơn"].filter(Boolean).join(" · ")}
            </p>
            {(Number(sh.shipping_fee) > 0 || Number(sh.cod_amount) > 0) && (
              <p className="text-ink/70">
                {Number(sh.shipping_fee) > 0 && `Phí ship ${formatVnd(Number(sh.shipping_fee))}`}
                {Number(sh.shipping_fee) > 0 && Number(sh.cod_amount) > 0 && " · "}
                {Number(sh.cod_amount) > 0 && `Thu hộ COD ${formatVnd(Number(sh.cod_amount))}`}
              </p>
            )}
            {sh.note && <p className="text-xs text-ink/60">{sh.note}</p>}
            {!cancelled && owed > 0 && sh.status !== "returned" && (
              <p className="mt-2 rounded-lg border-2 border-navy px-3 py-2 text-center text-base font-bold text-navy">
                Khách cần thanh toán khi nhận hàng: {formatVnd(owed)}
              </p>
            )}
            {!cancelled && owed === 0 && <p className="mt-1 text-center font-semibold text-[#22612A]">Khách đã thanh toán đủ</p>}
          </div>
        )}
        {inv.note && <p className="text-sm text-ink/70">Ghi chú: {inv.note}</p>}
        <p className="text-center text-xs text-ink/50">Cảm ơn quý khách!</p>
      </div>
      )}

      {owed > 0 && !pendingDebt && canCheckout(profile?.role) && <DebtCollect invoiceId={inv.id} owed={owed} />}
      {sh && !cancelled && canCheckout(profile?.role) && <ShipmentEditor invoiceId={inv.id} initial={sh} owed={owed} />}

      <div className="flex flex-wrap justify-between gap-2 print:hidden">
        <Link href="/quan-ly/hoa-don" className="btn-ghost">‹ Danh sách hoá đơn</Link>
        <span className="flex gap-2">
          {profile?.role === "owner" && !cancelled && <VoidButton id={inv.id} />}
          <PrintButton />
        </span>
      </div>
    </div>
  );
}
