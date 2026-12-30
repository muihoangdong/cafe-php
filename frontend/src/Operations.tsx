import { useEffect, useState } from "react";
import { useQuery, useQueryClient, useMutation } from "@tanstack/react-query";
import { toast } from "sonner";
import { api, money, message, statusLabel } from "./lib/api";
import { useDiscovery } from "./lib/shop";
import { useContent, type Content } from "./Member";
import { optionText } from "./Orders";
import { Pager } from "./components";
import type { Page, Order } from "./types";

function useGet<T>(
  path: string,
  params: Record<string, number | string> = {},
  poll = false,
) {
  return useQuery({
    queryKey: ["admin", path, params],
    queryFn: async () => (await api.get<T>("/admin/" + path, { params })).data,
    refetchInterval: poll ? 10000 : false,
  });
}
function useWrite() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({
      method,
      url,
      data,
    }: {
      method: string;
      url: string;
      data?: unknown;
    }) => api({ method, url: "/admin/" + url, data }),
    onSuccess: async () => {
      await Promise.all(
        ["admin", "content", "orders", "membership", "notices"].map((key) =>
          client.invalidateQueries({ queryKey: [key] }),
        ),
      );
      toast.success("Đã cập nhật");
    },
    onError: (e) => toast.error(message(e)),
  });
}
function Wait({ error }: { error: boolean }) {
  return (
    <p>{error ? "Không tải được dữ liệu. Vui lòng thử lại." : "Đang tải…"}</p>
  );
}
type Log = {
  id: number;
  actor: string;
  actor_id: number;
  action: string;
  target: string;
  detail: string;
  created_at: string;
};
const areas: Record<string, string> = {
  orders: "Đơn hàng",
  products: "Sản phẩm",
  staff: "Nhân viên",
  content: "Nội dung",
  expenses: "Chi phí",
  customers: "Khách hàng",
  ingredients: "Nguyên liệu",
  cafe: "Bài viết",
  events: "Yêu cầu sự kiện",
  deals: "Flash Sale & combo",
  settings: "Cài đặt cửa hàng",
  feedback: "Phản hồi",
  "ingredient-imports": "Phiếu nhập",
  reviews: "Đánh giá",
  categories: "Danh mục",
  vouchers: "Mã giảm giá",
  uploads: "Ảnh",
  toppings: "Topping",
};
export function Audit() {
  const [params, set] = useState({ actor: "", action: "", date: "", page: 1 });
  const q = useGet<Page<Log>>("audit", params);
  return (
    <section className="admin-content ops">
      <h1>Nhật ký hoạt động</h1>
      <div className="ops-form">
        <label>
          Người thực hiện
          <input
            value={params.actor}
            onChange={(e) => set({ ...params, actor: e.target.value, page: 1 })}
          />
        </label>
        <label>
          Ngày
          <input
            type="date"
            value={params.date}
            onChange={(e) => set({ ...params, date: e.target.value, page: 1 })}
          />
        </label>
        <label>
          Thao tác
          <select
            value={params.action}
            onChange={(e) =>
              set({ ...params, action: e.target.value, page: 1 })
            }
          >
            <option value="">Tất cả</option>
            <option>Tạo</option>
            <option>Cập nhật</option>
            <option>Xóa</option>
          </select>
        </label>
      </div>
      <div className="panel">
        {!q.data ? (
          <Wait error={q.isError} />
        ) : !q.data.total ? (
          "Chưa có hoạt động phù hợp."
        ) : (
          q.data.data.map((l) => (
            <div className="ops-line" key={l.id}>
              <span>
                {l.created_at}
                <br />
                <b>
                  {l.actor} · #{l.actor_id}
                </b>
              </span>
              <span>
                {l.action} ·{" "}
                {l.target
                  .replace(/^[a-z-]+/, (a) => areas[a] || a)
                  .replace(/\/(status|ready)$/, "")}{" "}
                {l.detail && " · " + (statusLabel[l.detail] || l.detail)}
              </span>
            </div>
          ))
        )}
      </div>
      <Pager
        page={params.page}
        last={q.data?.last_page || 1}
        onChange={(page) => set({ ...params, page })}
      />
    </section>
  );
}
type Expense = {
  id: number;
  category: string;
  amount: number;
  spent_on: string;
  author: string;
  note?: string;
};
type Summary = {
  imports: number;
  cost: number;
  profit: number;
  revenue: number;
  byCategory: { category: string; amount: number }[];
  entries: Page<Expense>;
};
export function Finance() {
  const today = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Asia/Ho_Chi_Minh",
  }).format(new Date());
  const [month, setMonth] = useState(today.slice(0, 7));
  const [page, setPage] = useState(1);
  const [edit, setEdit] = useState<Expense>();
  const { data: f, isError } = useGet<Summary>("finance", { month, page });
  const save = useWrite();
  return (
    <section className="admin-content ops">
      <div className="row-between">
        <h1>Chi phí & lãi lỗ</h1>
        <input
          type="month"
          aria-label="Tháng báo cáo"
          value={month}
          onChange={(e) => {
            if (e.target.value) {
              setMonth(e.target.value);
              setPage(1);
              setEdit(undefined);
            }
          }}
        />
      </div>
      {f ? (
        <div className="ops-metrics">
          {[
            ["Doanh thu đơn hoàn tất", f.revenue],
            ["Chi phí đã ghi", f.cost],
            ["Lợi nhuận ước tính", f.profit],
            ["Tiền nhập tham khảo", f.imports],
          ].map(([name, v]) => (
            <div className="panel" key={name}>
              {name}
              <h2>{money(Number(v))}</h2>
            </div>
          ))}
        </div>
      ) : (
        <Wait error={isError} />
      )}
      <p>
        Nhập giá vốn nguyên liệu thực tế đã dùng trong tháng. Tiền nhập chỉ để
        tham khảo, không tự trừ vào lợi nhuận.
      </p>
      {f?.byCategory.map((c) => (
        <span className="ops-tag" key={c.category}>
          {c.category} · {money(Number(c.amount))}
        </span>
      ))}
      <h2>{edit ? "Sửa chi phí" : "Thêm chi phí"}</h2>
      <form
        className="panel ops-form"
        key={month + "-" + edit?.id}
        onSubmit={(e) => {
          e.preventDefault();
          const form = e.currentTarget;
          const data = Object.fromEntries(new FormData(form));
          save.mutate(
            {
              url: edit ? "expenses/" + edit.id : "expenses",
              method: edit ? "put" : "post",
              data,
            },
            {
              onSuccess: () => {
                form.reset();
                setEdit(undefined);
                setMonth(String(data.spent_on).slice(0, 7));
                setPage(1);
              },
            },
          );
        }}
      >
        <label>
          Ngày
          <input
            name="spent_on"
            type="date"
            required
            defaultValue={
              edit?.spent_on ||
              (today.startsWith(month) ? today : month + "-01")
            }
          />
        </label>
        <label>
          Loại chi phí
          <select name="category" defaultValue={edit?.category}>
            {[
              "Giá vốn nguyên liệu",
              "Mặt bằng",
              "Nhân viên",
              "Điện nước",
              "Bao bì",
              "Quảng cáo",
              "Vận chuyển",
              "Khác",
            ].map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
        <label>
          Số tiền (đ)
          <input
            type="number"
            name="amount"
            min={1}
            required
            defaultValue={edit?.amount}
          />
        </label>
        <label>
          Ghi chú
          <input name="note" maxLength={200} defaultValue={edit?.note || ""} />
        </label>
        <button className="btn" disabled={save.isPending}>
          Lưu chi phí
        </button>
        {edit && (
          <button type="button" onClick={() => setEdit(undefined)}>
            Hủy sửa
          </button>
        )}
      </form>
      <div className="panel">
        {f && !f.entries.total && "Chưa ghi chi phí tháng này."}
        {f?.entries.data.map((x) => (
          <div key={x.id} className="ops-line">
            <div>
              {x.spent_on} · {x.category}
              <br />
              <small>
                {x.author} · {x.note}
              </small>
            </div>
            <strong>{money(x.amount)}</strong>
            <button onClick={() => setEdit(x)}>Sửa</button>
            <button
              disabled={save.isPending}
              onClick={() => {
                if (confirm("Xóa chi phí " + money(x.amount) + "?"))
                  save.mutate(
                    { method: "delete", url: "expenses/" + x.id },
                    {
                      onSuccess: () => {
                        setEdit(undefined);
                        setPage(1);
                      },
                    },
                  );
              }}
            >
              Xóa
            </button>
          </div>
        ))}
      </div>
      <Pager page={page} last={f?.entries.last_page || 1} onChange={setPage} />
    </section>
  );
}

export function ContentEditor() {
  const { data, isError } = useContent();
  return (
    <section className="admin-content ops">
      <h1>Nội dung cửa hàng</h1>
      {data ? <Editor initial={data} /> : <Wait error={isError} />}
    </section>
  );
}
function Editor({ initial }: { initial: Content }) {
  const [productId, setProductId] = useState(String(initial.product_id || ""));
  const [image, setImage] = useState(initial.image || "");
  const [busy, setBusy] = useState(false);
  const save = useWrite();
  const { data = [] } = useDiscovery();
  const fields = [
    ["title", "Tiêu đề banner", 36],
    ["caption", "Mô tả banner", 100],
    ["intro", "Giới thiệu cuối trang", 250],
    ["address", "Địa chỉ trên bản đồ", 160],
    ["phone", "Điện thoại", 30],
    ["email", "Email", 160],
    ["hours", "Giờ mở cửa", 80],
    ["seller", "Tên đơn vị bán", 200],
    ["tax_id", "Mã số thuế", 32],
  ] as const;
  return (
    <form
      className="panel"
      onSubmit={(e) => {
        e.preventDefault();
        save.mutate({
          method: "put",
          url: "content",
          data: {
            ...Object.fromEntries(new FormData(e.currentTarget)),
            product_id: productId || null,
            image,
          },
        });
      }}
    >
      <h2>Banner chính & thông tin liên hệ</h2>
      <p>
        Để trống để dùng nội dung mặc định. Chọn ảnh ngang có chủ thể ở bên
        phải.
      </p>
      <img
        className="ops-preview"
        src={image || "/tea/summer.jpg"}
        alt="Ảnh banner"
      />
      <div className="ops-form">
        <label>
          Ảnh JPG, PNG, WebP · tối đa 5 MB
          <input
            type="file"
            accept="image/png,image/jpeg,image/webp"
            disabled={busy}
            onChange={async (e) => {
              const file = e.target.files?.[0];
              if (!file) return;
              const fd = new FormData();
              fd.append("image", file);
              e.target.value = "";
              setBusy(true);
              try {
                setImage((await api.post("/admin/uploads", fd)).data.url);
              } catch (err) {
                toast.error(message(err));
              } finally {
                setBusy(false);
              }
            }}
          />
        </label>
        <button type="button" onClick={() => setImage("")}>
          Dùng ảnh mặc định
        </button>
      </div>
      <div className="ops-form">
        {fields.map(([key, label, len]) => (
          <label key={key}>
            {label}
            <input
              type={key === "email" ? "email" : "text"}
              name={key}
              maxLength={len}
              defaultValue={initial[key] || ""}
            />
          </label>
        ))}
        <label>
          Đích đến khi nhấn banner
          <select
            name="product_id"
            value={productId}
            onChange={(e) => setProductId(e.target.value)}
          >
            <option value="">Tự động theo tiêu đề</option>
            {data.map((p) => (
              <option value={p.id} key={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="ops-form">
        <label>
          Vĩ độ cửa hàng
          <input
            type="number"
            name="latitude"
            min={-85}
            max={85}
            step="any"
            defaultValue={initial.latitude ?? ""}
            placeholder="Vĩ độ thập phân"
          />
        </label>
        <label>
          Kinh độ cửa hàng
          <input
            type="number"
            name="longitude"
            min={-180}
            max={180}
            step="any"
            defaultValue={initial.longitude ?? ""}
            placeholder="Kinh độ thập phân"
          />
        </label>
      </div>
      <p>
        Điền cả hai tọa độ để hiện ghim cửa hàng và vẽ tuyến trên trang Tìm
        đường.
      </p>
      <div className="form-grid">
        {(
          [
            ["events_intro", "Giới thiệu trang hoạt động"],
            ["delivery_policy", "Chính sách giao và nhận"],
            ["refund_policy", "Chính sách hủy và hoàn tiền"],
            ["privacy_policy", "Thông báo bảo vệ dữ liệu"],
          ] as const
        ).map(([key, label]) => (
          <label key={key}>
            {label}
            <textarea
              name={key}
              rows={4}
              maxLength={key === "events_intro" ? 1000 : 6000}
              defaultValue={initial[key] || ""}
            />
          </label>
        ))}
      </div>
      <button className="btn" disabled={busy || save.isPending}>
        Xuất bản
      </button>
    </form>
  );
}
export function Kitchen() {
  const { data, isError } = useGet<Order[]>("kitchen", {}, true);
  const [now, set] = useState(Date.now());
  const save = useWrite();
  useEffect(() => {
    const id = setInterval(() => set(Date.now()), 15000);
    return () => clearInterval(id);
  }, []);
  return (
    <section className="admin-content ops">
      <h1>Pha chế</h1>
      <p>
        Ưu tiên đơn cũ nhất · Đánh dấu khi chờ từ 15 phút. Chỉ hiện đơn COD hoặc
        đã thanh toán.
      </p>
      {isError && <p role="alert">Mất kết nối, đang thử tải lại danh sách.</p>}
      <div className="brew-board">
        {["Chờ nhận", "Đang pha chế", "Đã pha xong"].map((title, i) => {
          const group = data?.filter(
            (o) => (o.status === "pending" ? 0 : o.ready_at ? 2 : 1) === i,
          );
          return (
            <section key={title}>
              <h2>
                {title} · {group?.length || 0}
              </h2>
              {!group ? (
                <Wait error={isError} />
              ) : !group.length ? (
                "Không có đơn"
              ) : (
                group.map((o) => {
                  const mins = Math.max(
                    0,
                    Math.floor(
                      (now - Date.parse(o.scheduled_at || o.created_at)) /
                        60000,
                    ),
                  );
                  return (
                    <article key={o.id} className="panel">
                      <div className="row-between">
                        <strong>#{o.code}</strong>
                        <small className={mins >= 15 ? "late" : ""}>
                          {mins} phút
                        </small>
                      </div>
                      <p>
                        {o.fulfillment === "pickup" ? "Tại quán" : "Giao hàng"}{" "}
                        ·{" "}
                        {o.scheduled_at
                          ? new Date(o.scheduled_at).toLocaleString("vi-VN", {
                              timeZone: "Asia/Ho_Chi_Minh",
                            })
                          : "Sớm nhất"}
                      </p>
                      {o.items.map((item) => (
                        <p key={item.id}>
                          <b>
                            {item.quantity} × {item.name} · {item.size}
                          </b>
                          <br />
                          {optionText(item)}
                        </p>
                      ))}
                      {o.note && <p className="notice">{o.note}</p>}
                      <button
                        disabled={save.isPending}
                        className="btn"
                        onClick={() => {
                          const cod =
                            i === 2 &&
                            o.fulfillment === "pickup" &&
                            o.payment_method === "cod" &&
                            o.total > 0;
                          if (
                            cod &&
                            !window.confirm(
                              "Đã thu " +
                                money(o.total) +
                                " cho đơn #" +
                                o.code +
                                "?",
                            )
                          )
                            return;
                          save.mutate({
                            method: "patch",
                            url:
                              "orders/" +
                              o.id +
                              (i === 1 ? "/ready" : "/status"),
                            data:
                              i === 1
                                ? {}
                                : {
                                    cod_collected: cod,
                                    status:
                                      i === 0
                                        ? "preparing"
                                        : o.fulfillment === "pickup"
                                          ? "completed"
                                          : "delivering",
                                  },
                          });
                        }}
                      >
                        {
                          [
                            "Nhận đơn",
                            "Đã pha xong",
                            o.fulfillment === "pickup"
                              ? "Đã nhận tại quán"
                              : "Bắt đầu giao",
                          ][i]
                        }
                      </button>
                    </article>
                  );
                })
              )}
            </section>
          );
        })}
      </div>
    </section>
  );
}
