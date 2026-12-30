import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { Bell } from "lucide-react";
import { toast } from "sonner";
import { api, money, message } from "./lib/api";
import { useAuth } from "./lib/store";
import { useListParams } from "./lib/navigation";
import { Pager } from "./components";
import type { Page, Order } from "./types";

export type Content = Partial<
  Record<
    | "image"
    | "title"
    | "caption"
    | "intro"
    | "address"
    | "hours"
    | "email"
    | "phone"
    | "seller"
    | "tax_id"
    | "delivery_policy"
    | "refund_policy"
    | "privacy_policy"
    | "events_intro",
    string
  >
> & {
  product_id?: number;
  latitude?: number | string | null;
  longitude?: number | string | null;
};
export function useContent() {
  return useQuery({
    queryKey: ["content"],
    queryFn: async () => (await api.get<Content>("/content")).data,
  });
}
type Membership = {
  balance: number;
  earned: number;
  tier: string;
  value: number;
  next?: { threshold: number; name: string };
  history: Page<Order>;
};
export function useMember(page = 1) {
  const id = useAuth((s) => s.user?.id);
  return useQuery({
    queryKey: ["membership", id, page],
    enabled: !!id,
    staleTime: 0,
    queryFn: async () =>
      (await api.get<Membership>("/membership", { params: { page } })).data,
  });
}
type Notice = {
  id: number;
  order_id: number;
  message: string;
  created_at: string;
  read_at?: string;
};
function useNotices(page = 1) {
  const id = useAuth((s) => s.user?.id);
  return useQuery({
    queryKey: ["notices", id, page],
    enabled: !!id,
    refetchInterval: 20000,
    queryFn: async () =>
      (
        await api.get<{ unread: number; entries: Page<Notice> }>("/notices", {
          params: { page },
        })
      ).data,
  });
}
export function NoticeBell() {
  const { data } = useNotices();
  return (
    <Link
      className="notice-bell"
      to="/notices"
      aria-label={`Thông báo, ${data?.unread || 0} chưa đọc`}
    >
      <Bell size={21} />
      {!!data?.unread && <b>{data.unread > 99 ? "99+" : data.unread}</b>}
    </Link>
  );
}
export function Notices() {
  const { page, setPage } = useListParams();
  const { data, isError } = useNotices(page);
  const client = useQueryClient();
  async function mark(id?: number) {
    try {
      await api.patch("/notices/read" + (id ? "/" + id : ""));
      await client.invalidateQueries({ queryKey: ["notices"] });
    } catch (e) {
      toast.error(message(e));
    }
  }
  return (
    <section className="section member-page">
      <div className="row-between">
        <h1>Thông báo</h1>
        <Link to="/membership">Thẻ thành viên →</Link>
      </div>
      {isError ? (
        "Không tải được thông báo."
      ) : !data ? (
        "Đang tải…"
      ) : (
        <>
          <button
            className="btn light"
            disabled={!data.unread}
            onClick={() => mark()}
          >
            Đánh dấu tất cả đã đọc
          </button>
          <div className="panel">
            {!data.entries.total && "Chưa có thông báo."}
            {data.entries.data.map((n) => (
              <Link
                className={"ops-line " + (!n.read_at ? "unread" : "")}
                key={n.id}
                to={"/orders/" + n.order_id}
                onClick={() => {
                  if (!n.read_at) void mark(n.id);
                }}
              >
                <span>
                  {!n.read_at && "● "}
                  {n.message}
                </span>
                <small>{n.created_at}</small>
              </Link>
            ))}
          </div>
          <Pager page={page} last={data.entries.last_page} onChange={setPage} />
        </>
      )}
    </section>
  );
}
export function Member() {
  const { page, setPage } = useListParams();
  const { data: m, isError } = useMember(page);
  const user = useAuth((s) => s.user);
  return (
    <section className="section member-page">
      <div className="row-between">
        <h1>Thẻ thành viên</h1>
        <Link to="/notices">Thông báo →</Link>
      </div>
      {isError ? (
        "Không tải được điểm."
      ) : !m ? (
        "Đang tải…"
      ) : (
        <>
          <div className="member-card">
            <div className="row-between">
              <strong>ZenTea · {user?.name}</strong>
              <b>{m.tier}</b>
            </div>
            <h2>{m.balance} điểm khả dụng</h2>
            <progress
              value={m.earned}
              max={m.next?.threshold || m.earned || 1}
            />
            <p>
              {m.earned} điểm tích lũy ·{" "}
              {m.next
                ? "Còn " +
                  (m.next.threshold - m.earned) +
                  " điểm để lên hạng " +
                  m.next.name
                : "Đã đạt hạng cao nhất"}
            </p>
          </div>
          <p>
            Mỗi 10.000 đ trên từng đơn hoàn tất được 1 điểm. Đổi 1 điểm lấy{" "}
            {money(m.value)} khi thanh toán. Đổi điểm không làm giảm hạng.
          </p>
          <Link className="btn" to="/menu">
            Chọn món
          </Link>
          <h2>Lịch sử điểm</h2>
          <div className="panel">
            {!m.history.total && "Chưa có giao dịch điểm."}
            {m.history.data.map((o) => (
              <Link key={o.id} className="ops-line" to={"/orders/" + o.id}>
                <span>
                  #{o.code} ·{" "}
                  {new Date(o.created_at).toLocaleDateString("vi-VN")}
                </span>
                <strong>
                  {o.points_used > 0 && "−" + o.points_used + " "}
                  {o.status === "cancelled"
                    ? "· Đã hoàn " + o.points_used
                    : o.points_earned > 0
                      ? "+" + o.points_earned
                      : ""}{" "}
                  điểm
                </strong>
              </Link>
            ))}
          </div>
          <Pager page={page} last={m.history.last_page} onChange={setPage} />
        </>
      )}
    </section>
  );
}
