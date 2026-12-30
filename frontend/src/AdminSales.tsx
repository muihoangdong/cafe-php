import { Pager } from "./components";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api, money } from "./lib/api";
import {
  useRead,
  useSave,
  useSales,
  variants,
  localDate,
  type Deal,
  type Settings,
} from "./lib/sales";
import type { Page, Product } from "./types";

function useVariants() {
  const { data } = useQuery({
    queryKey: ["admin", "products", "recipe-options"],
    queryFn: async () => {
      const read = async (page: number) =>
        (await api.get<Page<Product>>("/admin/products", { params: { page } }))
          .data;
      const first = await read(1);
      return first.data.concat(
        (
          await Promise.all(
            Array.from({ length: first.last_page - 1 }, (_, i) => read(i + 2)),
          )
        ).flatMap((p) => p.data),
      );
    },
  });
  return variants(data || []);
}
export function SettingsPage() {
  const { data, isError } = useSales();
  return (
    <section className="admin-content ops">
      <h1>Cài đặt cửa hàng</h1>
      {data ? (
        <SettingsForm initial={data.settings} />
      ) : isError ? (
        "Không tải được cài đặt."
      ) : (
        "Đang tải…"
      )}
    </section>
  );
}
function SettingsForm({ initial }: { initial: Settings }) {
  const save = useSave();
  return (
    <form
      className="panel form-grid"
      onSubmit={(e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        save.mutate({
          url: "/admin/settings",
          method: "put",
          data: {
            ...Object.fromEntries(data),
            accepting: data.has("accepting"),
            delivery_zones: [
              ...new Set(
                String(data.get("zones") || "")
                  .split(/\r?\n/)
                  .map((z) => z.trim())
                  .filter(Boolean),
              ),
            ],
          },
        });
      }}
    >
      <label>
        <input
          type="checkbox"
          name="accepting"
          defaultChecked={initial.accepting}
        />{" "}
        Đang nhận đơn
      </label>
      <label>
        Giờ mở cửa
        <input type="time" name="opens" required defaultValue={initial.opens} />
      </label>
      <label>
        Giờ đóng cửa
        <input
          type="time"
          name="closes"
          required
          defaultValue={initial.closes}
        />
      </label>
      <p>Giờ Việt Nam. Đặt hai giờ trùng nhau để nhận đơn cả ngày.</p>
      <label>
        Phí giao hàng (đ)
        <input
          name="fee"
          type="number"
          min={0}
          max={10000000}
          required
          defaultValue={initial.fee}
        />
      </label>
      <label>
        Vùng giao hàng
        <textarea
          name="zones"
          rows={5}
          defaultValue={initial.delivery_zones.join("\n")}
          placeholder="Mỗi dòng một phường hoặc khu vực kèm tên tỉnh/thành"
        />
      </label>
      <small>
        Chỉ giao tới vùng đã cấu hình. Nếu để trống, khách có thể nhận tại quán.
      </small>
      <button className="btn" disabled={save.isPending}>
        Lưu cài đặt
      </button>
    </form>
  );
}
export function Deals() {
  const list = useVariants();
  const { data, isError } = useRead<Deal[]>("/admin/deals");
  const [edit, set] = useState<Deal>();
  const save = useSave();
  return (
    <section className="admin-content ops">
      <h1>Flash Sale & combo</h1>
      <p>
        Chọn một món cho Flash Sale hoặc hai món cho combo. Giỏ tự áp dụng ưu
        đãi giảm nhiều nhất.
      </p>
      <form
        className="panel ops-form"
        key={edit?.id || 0}
        onSubmit={(e) => {
          e.preventDefault();
          const form = e.currentTarget;
          const fields = Object.fromEntries(new FormData(form));
          save.mutate(
            {
              url: edit ? "/admin/deals/" + edit.id : "/admin/deals",
              method: edit ? "put" : "post",
              data: {
                ...fields,
                starts_at: fields.starts_at + ":00+07:00",
                ends_at: fields.ends_at + ":00+07:00",
              },
            },
            {
              onSuccess: () => {
                form.reset();
                set(undefined);
              },
            },
          );
        }}
      >
        <label>
          Tên chương trình
          <input
            name="name"
            required
            maxLength={80}
            defaultValue={edit?.name}
          />
        </label>
        <label>
          Món thứ nhất
          <select name="first_id" required defaultValue={edit?.first_id || ""}>
            <option value="">Chọn món</option>
            {list.map((v) => (
              <option key={v.id} value={v.id}>
                {v.label}
              </option>
            ))}
          </select>
        </label>
        <label>
          Món thứ hai
          <select name="second_id" defaultValue={edit?.second_id || ""}>
            <option value="">Chỉ một món (Flash Sale)</option>
            {list.map((v) => (
              <option key={v.id} value={v.id}>
                {v.label}
              </option>
            ))}
          </select>
        </label>
        <label>
          Giảm (%)
          <input
            name="percent"
            type="number"
            min={1}
            max={100}
            required
            defaultValue={edit?.percent}
          />
        </label>
        <label>
          Bắt đầu (giờ Việt Nam)
          <input
            name="starts_at"
            type="datetime-local"
            required
            defaultValue={edit && localDate(edit.starts_at)}
          />
        </label>
        <label>
          Kết thúc (giờ Việt Nam)
          <input
            name="ends_at"
            type="datetime-local"
            required
            defaultValue={edit && localDate(edit.ends_at)}
          />
        </label>
        <button className="btn" disabled={save.isPending}>
          Lưu ưu đãi
        </button>
        {edit && (
          <button type="button" onClick={() => set(undefined)}>
            Hủy sửa
          </button>
        )}
      </form>
      {!data
        ? isError
          ? "Không tải được ưu đãi."
          : "Đang tải…"
        : !data.length
          ? "Chưa có chương trình."
          : data.map((d) => (
              <article className="panel ops-line" key={d.id}>
                <div>
                  <strong>
                    {d.name} · −{d.percent}%
                  </strong>
                  <p>
                    {list.find((v) => v.id === d.first_id)?.label}
                    {d.second_id &&
                      " + " + list.find((v) => v.id === d.second_id)?.label}
                  </p>
                  <small>
                    {localDate(d.starts_at).replace("T", " ")} –{" "}
                    {localDate(d.ends_at).replace("T", " ")}
                  </small>
                </div>
                <button onClick={() => set(d)}>Sửa</button>
                <button
                  onClick={() => {
                    if (confirm("Xóa ưu đãi " + d.name + "?"))
                      save.mutate(
                        { url: "/admin/deals/" + d.id, method: "delete" },
                        { onSuccess: () => set(undefined) },
                      );
                  }}
                >
                  Xóa
                </button>
              </article>
            ))}
    </section>
  );
}
type Report = {
  previous: number;
  revenue: number;
  fees: number;
  orders: number;
  new: number;
  returning: number;
  hours: Record<string, number>;
  products: {
    product_id: number;
    name: string;
    qty: number;
    sales: number | null;
    cost: number | null;
    missing: number;
  }[];
};
export function Analytics() {
  const [month, setMonth] = useState(
    localDate(new Date().toISOString()).slice(0, 7),
  );
  const r = useQuery({
    queryKey: ["admin", "insights", month],
    queryFn: async () =>
      (await api.get<Report>("/admin/insights", { params: { month } })).data,
  });
  const data = r.data;
  return (
    <section className="admin-content ops">
      <div className="row-between">
        <h1>Phân tích & AI</h1>
        <input
          type="month"
          aria-label="Tháng báo cáo"
          value={month}
          onChange={(e) => e.target.value && setMonth(e.target.value)}
        />
      </div>
      {!data ? (
        r.isError ? (
          "Không tải được báo cáo."
        ) : (
          "Đang tải…"
        )
      ) : (
        <>
          <div className="ops-metrics">
            {[
              ["Doanh thu tháng", money(data.revenue)],
              ["Tháng trước", money(data.previous)],
              ["Đơn hoàn tất", data.orders],
              ["Khách mới / quay lại", data.new + " / " + data.returning],
            ].map(([k, v]) => (
              <article className="panel" key={k}>
                {k}
                <h2>{v}</h2>
              </article>
            ))}
          </div>
          <section className="panel">
            <h2>Đơn hoàn tất theo giờ</h2>
            {Object.keys(data.hours).length === 0
              ? "Chưa có đơn hoàn tất."
              : Array.from({ length: 24 }, (_, hour) => {
                  const key = String(hour).padStart(2, "0");
                  const n = data.hours[key] || 0;
                  return (
                    n > 0 && (
                      <div className="ops-line" key={hour}>
                        <span>{key}:00</span>
                        <progress
                          aria-label={key + " giờ"}
                          value={n}
                          max={Math.max(...Object.values(data.hours))}
                        />
                        <b>{n} đơn</b>
                      </div>
                    )
                  );
                })}
          </section>
          <section className="panel">
            <h2>Lợi nhuận theo món</h2>
            <p>
              Trừ giá vốn công thức từ tiền món sau ưu đãi, voucher và điểm. Các
              món thiếu giá vốn chưa có ước tính.
            </p>
            {data.products.length === 0
              ? "Chưa có dữ liệu."
              : data.products.map((p) => (
                  <div className="ops-line" key={p.product_id}>
                    <strong>
                      {p.name} · {p.qty} ly
                    </strong>
                    <span>{p.sales !== null && money(Number(p.sales))}</span>
                    <span>
                      {Number(p.missing) > 0
                        ? "Thiếu dữ liệu " + p.missing + " ly"
                        : "Lãi gộp " + money(Number(p.sales) - Number(p.cost))}
                    </span>
                  </div>
                ))}
          </section>
          <Assistant month={month} key={month} />
        </>
      )}
    </section>
  );
}
function Assistant({ month }: { month: string }) {
  const [answer, set] = useState<{ answer: string; ai: boolean }>();
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <form
      className="panel form-grid"
      onSubmit={async (e) => {
        e.preventDefault();
        const body = new FormData(e.currentTarget);
        setBusy(true);
        setStatus("");
        try {
          set(
            (
              await api.post("/admin/insights", {
                month,
                question: body.get("question"),
              })
            ).data,
          );
        } catch {
          setStatus("Không tạo được phân tích. Vui lòng thử lại.");
        } finally {
          setBusy(false);
        }
      }}
    >
      <h2>Hỏi AI về số liệu tháng</h2>
      <label>
        Câu hỏi
        <textarea
          name="question"
          required
          maxLength={400}
          placeholder="Món nào bán nhiều nhất tháng này?"
        />
      </label>
      <button className="btn" disabled={busy}>
        {busy ? "Đang phân tích…" : "Phân tích"}
      </button>
      {status && <p role="alert">{status}</p>}
      {answer && (
        <div className="notice" role="status">
          <strong>
            {answer.ai ? "Phân tích Gemini" : "Tóm tắt tự động từ báo cáo"}
          </strong>
          <p style={{ whiteSpace: "pre-wrap" }}>{answer.answer}</p>
        </div>
      )}
    </form>
  );
}

export function CodReport() {
  const [day, setDay] = useState(
    localDate(new Date().toISOString()).slice(0, 10),
  );
  const [page, setPage] = useState(1);
  const { data, isError } = useQuery({
    queryKey: ["admin", "cod", day, page],
    queryFn: async () =>
      (
        await api.get<{
          total: number;
          entries: Page<{
            id: number;
            code: string;
            total: number;
            cod_collected_at: string;
            fulfillment: string;
          }>;
        }>("/admin/cod", { params: { day, page } })
      ).data,
  });
  return (
    <section className="admin-content ops">
      <div className="row-between">
        <h1>Đối soát COD</h1>
        <input
          aria-label="Ngày đối soát"
          type="date"
          value={day}
          onChange={(e) => {
            if (e.target.value) {
              setDay(e.target.value);
              setPage(1);
            }
          }}
        />
      </div>
      {!data ? (
        isError ? (
          "Không tải được báo cáo."
        ) : (
          "Đang tải…"
        )
      ) : (
        <div className="panel">
          <h2>Đã xác nhận thu {money(data.total)}</h2>
          {!data.entries.total && (
            <p>Chưa ghi nhận khoản thu COD trong ngày.</p>
          )}
          {data.entries.data.map((o) => (
            <div key={o.id} className="ops-line">
              <strong>#{o.code}</strong>
              <span>
                {o.fulfillment === "pickup" ? "Tại quán" : "Giao tận nơi"} ·{" "}
                {new Date(o.cod_collected_at).toLocaleTimeString("vi-VN", {
                  timeZone: "Asia/Ho_Chi_Minh",
                })}
              </span>
              <strong>{money(o.total)}</strong>
            </div>
          ))}
          <Pager page={page} last={data.entries.last_page} onChange={setPage} />
        </div>
      )}
    </section>
  );
}
