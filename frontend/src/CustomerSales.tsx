import { useState, useEffect } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { api, message, money } from "./lib/api";
import { useDiscovery } from "./lib/shop";
import {
  useRead,
  useSave,
  useSales,
  variants,
  putDrink,
  type Address,
} from "./lib/sales";
import { useAuth, useCart, normalizeItem } from "./lib/store";
import { useListParams } from "./lib/navigation";
import { Pager } from "./components";
import type { Page, Order, Product, Topping } from "./types";

export function Addresses() {
  const { data, isError } = useRead<Address[]>("/addresses");
  const [edit, set] = useState<Address>();
  const save = useSave();
  return (
    <section className="section member-page ops">
      <h1>Sổ địa chỉ</h1>
      <form
        className="panel form-grid"
        key={edit?.id || 0}
        onSubmit={(e) => {
          e.preventDefault();
          const f = e.currentTarget;
          const body = new FormData(f);
          save.mutate(
            {
              url: edit ? "/addresses/" + edit.id : "/addresses",
              method: edit ? "put" : "post",
              data: {
                ...Object.fromEntries(body),
                is_default: body.has("is_default"),
              },
            },
            {
              onSuccess: () => {
                f.reset();
                set(undefined);
              },
            },
          );
        }}
      >
        <label>
          Tên địa chỉ
          <input
            name="label"
            placeholder="Nhà riêng, công ty…"
            maxLength={50}
            defaultValue={edit?.label}
            required
          />
        </label>
        <label>
          Người nhận
          <input name="recipient" required defaultValue={edit?.recipient} />
        </label>
        <label>
          Điện thoại
          <input name="phone" type="tel" required defaultValue={edit?.phone} />
        </label>
        <label>
          Địa chỉ
          <input
            name="address"
            minLength={5}
            required
            defaultValue={edit?.address}
          />
        </label>
        <label>
          <input
            style={{ width: "auto" }}
            type="checkbox"
            name="is_default"
            defaultChecked={edit?.is_default}
            disabled={edit?.is_default}
          />{" "}
          Đặt làm mặc định
        </label>
        <button disabled={save.isPending} className="btn">
          {edit ? "Lưu thay đổi" : "Thêm địa chỉ"}
        </button>
        {edit && (
          <button type="button" onClick={() => set(undefined)}>
            Hủy sửa
          </button>
        )}
      </form>
      {isError && "Không tải được địa chỉ."}
      {data?.map((a) => (
        <article className="panel" key={a.id}>
          <b>
            {a.label} {a.is_default && "· Mặc định"}
          </b>
          <p>
            {a.recipient} · {a.phone}
            <br />
            {a.address}
          </p>
          <div className="ops-line">
            <button onClick={() => set(a)}>Sửa</button>
            {!a.is_default && (
              <button
                onClick={() =>
                  save.mutate({
                    url: "/addresses/" + a.id,
                    method: "put",
                    data: { ...a, is_default: true },
                  })
                }
              >
                Đặt mặc định
              </button>
            )}
            <button
              onClick={() => {
                if (confirm("Xóa địa chỉ này?"))
                  save.mutate(
                    { url: "/addresses/" + a.id, method: "delete" },
                    { onSuccess: () => set(undefined) },
                  );
              }}
            >
              Xóa
            </button>
          </div>
        </article>
      ))}
      <Link to="/checkout">Quay lại thanh toán →</Link>
    </section>
  );
}
export function Delivery({
  pickup,
  change,
}: {
  pickup: boolean;
  change: (v: boolean) => void;
}) {
  const { data } = useRead<Address[]>("/addresses");
  const user = useAuth((s) => s.user);
  const { data: s } = useSales();
  const [selected, set] = useState<number>();
  const addr = data?.find((a) =>
    selected === undefined ? a.is_default : a.id === selected,
  );
  return (
    <>
      <label>
        Hình thức nhận
        <select
          name="fulfillment"
          value={pickup ? "pickup" : "delivery"}
          onChange={(e) => change(e.target.value === "pickup")}
        >
          <option
            value="delivery"
            disabled={
              s?.settings.restrict_delivery && !s.settings.delivery_zones.length
            }
          >
            Giao tận nơi
          </option>
          <option value="pickup">Nhận tại cửa hàng</option>
        </select>
      </label>
      {!pickup && (
        <>
          {s?.settings.restrict_delivery && (
            <label>
              Vùng giao
              <select name="delivery_zone" required defaultValue="">
                <option value="">Chọn vùng giao</option>
                {s.settings.delivery_zones.map((zone) => (
                  <option key={zone}>{zone}</option>
                ))}
              </select>
            </label>
          )}
          <label>
            Sổ địa chỉ
            <select
              value={addr?.id || 0}
              onChange={(e) => set(Number(e.target.value))}
            >
              <option value={0}>Nhập địa chỉ khác</option>
              {data?.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.label} · {a.address}
                </option>
              ))}
            </select>
          </label>
          <Link to="/addresses">Quản lý địa chỉ →</Link>
        </>
      )}
      <div className="form-grid" key={addr?.id || 0}>
        <label>
          Người nhận
          <input
            name="recipient"
            defaultValue={addr?.recipient || user?.name}
            required
            maxLength={100}
          />
        </label>
        <label>
          Số điện thoại
          <input
            name="phone"
            type="tel"
            defaultValue={addr?.phone || user?.phone}
            required
            minLength={9}
            maxLength={20}
          />
        </label>
        {!pickup && (
          <label>
            Địa chỉ giao hàng
            <textarea
              name="address"
              defaultValue={addr?.address || user?.address}
              required
              minLength={5}
            />
          </label>
        )}
      </div>
      <label>
        Hẹn giờ nhận (giờ Việt Nam)
        <input type="datetime-local" name="scheduled_at" />
      </label>
      <small>
        Để trống để nhận sớm nhất. Đặt trước 15 phút đến 7 ngày.{" "}
        {s &&
          (s.settings.opens === s.settings.closes
            ? "Mở cả ngày."
            : "Giờ nhận " + s.settings.opens + " – " + s.settings.closes)}
      </small>
    </>
  );
}
export function OrderActions({ order }: { order: Order }) {
  const save = useSave();
  const navigate = useNavigate();
  const [busy, set] = useState(false);
  async function repeat() {
    set(true);
    try {
      const [menu, toppings] = await Promise.all([
        api.get<Product[]>("/discovery"),
        api.get<Topping[]>("/toppings"),
      ]);
      const list = variants(menu.data);
      const items = order.items.map((i) => {
        const v = list.find((x) => x.id === i.product_variant_id);
        const extras = toppings.data.filter((t) =>
          i.toppings?.some((x) => x.id === t.id),
        );
        if (!v || extras.length !== (i.toppings || []).length)
          throw new Error("unavailable");
        return normalizeItem({
          variant_id: v.id,
          product_id: v.product.id,
          image: v.image || v.product.image,
          name: v.product.name,
          price: v.price,
          size: v.size,
          sugar: i.sugar,
          ice: i.ice,
          toppings: extras,
          quantity: i.quantity,
        });
      });
      items.forEach((i) => useCart.getState().add(i));
      navigate("/cart");
      toast.success("Đã thêm món theo giá hiện tại");
    } catch (e) {
      toast.error(
        e instanceof Error && e.message === "unavailable"
          ? "Có món hoặc topping đã ngừng bán. Vui lòng chọn lại trong thực đơn."
          : message(e),
      );
    } finally {
      set(false);
    }
  }
  return (
    <div className="ops-line">
      <button className="btn" disabled={busy} onClick={repeat}>
        Đặt lại
      </button>
      {order.status === "pending" && (
        <button
          disabled={save.isPending}
          onClick={() => {
            if (confirm("Hủy đơn #" + order.code + "?"))
              save.mutate({ url: "/orders/" + order.id + "/cancel" });
          }}
        >
          Hủy đơn
        </button>
      )}
    </div>
  );
}
type Ticket = {
  id: number;
  name?: string;
  subject: string;
  message: string;
  reply?: string;
  created_at: string;
};
export function Feedback({ admin = false }: { admin?: boolean }) {
  const [params] = useSearchParams();
  const topic = params.get("topic");
  const subject =
    topic === "event"
      ? "Yêu cầu tổ chức sự kiện"
      : topic === "career"
        ? params.get("position")
          ? "Ứng tuyển · " + params.get("position")!.slice(0, 90)
          : "Quan tâm tuyển dụng"
        : "";
  const { page, setPage } = useListParams();
  const { data, isError } = useRead<Page<Ticket>>(
    admin ? "/admin/feedback" : "/feedback",
    page,
    true,
  );
  const save = useSave();
  return (
    <section
      className={admin ? "admin-content ops" : "section member-page ops"}
    >
      <h1>Phản hồi</h1>
      {!admin && (
        <form
          className="panel form-grid"
          onSubmit={(e) => {
            e.preventDefault();
            const f = e.currentTarget;
            save.mutate(
              { url: "/feedback", data: Object.fromEntries(new FormData(f)) },
              {
                onSuccess: () => {
                  f.reset();
                  setPage(1);
                },
              },
            );
          }}
        >
          <label>
            Chủ đề
            <input
              key={subject}
              name="subject"
              required
              maxLength={120}
              defaultValue={subject}
            />
          </label>
          <label>
            Nội dung
            <textarea name="message" required maxLength={2000} />
          </label>
          <button className="btn" disabled={save.isPending}>
            Gửi phản hồi
          </button>
        </form>
      )}
      {!data
        ? isError
          ? "Không tải được phản hồi."
          : "Đang tải…"
        : !data.total
          ? "Chưa có phản hồi."
          : data.data.map((t) => (
              <article key={t.id} className="panel">
                <small>
                  {t.name} · {t.created_at}
                </small>
                <h3>{t.subject}</h3>
                <p>{t.message}</p>
                {admin ? (
                  <form
                    className="form-grid"
                    onSubmit={(e) => {
                      e.preventDefault();
                      save.mutate({
                        url: "/admin/feedback/" + t.id,
                        method: "patch",
                        data: Object.fromEntries(new FormData(e.currentTarget)),
                      });
                    }}
                  >
                    <textarea
                      name="reply"
                      aria-label="Trả lời khách"
                      required
                      maxLength={2000}
                      defaultValue={t.reply || ""}
                    />
                    <button className="btn" disabled={save.isPending}>
                      {t.reply ? "Cập nhật trả lời" : "Gửi trả lời"}
                    </button>
                  </form>
                ) : (
                  <p className="notice">
                    {t.reply ? "ZenTea · " + t.reply : "Đang chờ trả lời"}
                  </p>
                )}
              </article>
            ))}
      <Pager page={page} last={data?.last_page || 1} onChange={setPage} />
    </section>
  );
}
export function Specials() {
  const { data } = useSales();
  const drinks = variants(useDiscovery().data || []);
  const [now, set] = useState(Date.now());
  useEffect(() => {
    if (!data?.deals.length) return;
    const timer = setInterval(() => set(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [data]);
  return (
    <>
      {data?.deals.map((d) => {
        const secs = Math.ceil((Date.parse(d.ends_at) - now) / 1000);
        const items = drinks.filter(
          (v) => v.id === d.first_id || v.id === d.second_id,
        );
        if (secs <= 0 || items.length !== (d.second_id ? 2 : 1)) return null;
        const amount = items.reduce((n, v) => n + v.price, 0);
        return (
          <div className="panel ops-line" key={d.id}>
            <div>
              <strong>
                {d.second_id ? "Combo" : "Flash Sale"} · {d.name} −{d.percent}%
              </strong>
              <p>{items.map((i) => i.label).join(" + ")}</p>
              <b>{money(amount - Math.floor((amount * d.percent) / 100))}</b> ·
              Còn {Math.floor(secs / 3600)}h {Math.floor((secs % 3600) / 60)}m{" "}
              {secs % 60}s
            </div>
            <button
              className="btn"
              onClick={() => {
                items.forEach((v) => putDrink(v.product, v.id));
                toast.success("Đã thêm vào giỏ. Tự áp dụng ưu đãi tốt nhất.");
              }}
            >
              Thêm vào giỏ
            </button>
          </div>
        );
      })}
    </>
  );
}
