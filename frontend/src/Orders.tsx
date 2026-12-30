import { Delivery, OrderActions } from "./CustomerSales";
import { useSales, promo, refreshPrices } from "./lib/sales";
import { createPortal, flushSync } from "react-dom";
import { useMember, useContent } from "./Member";
import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ShoppingBasket, Trash2, Check } from "lucide-react";
import axios from "axios";
import { toast } from "sonner";
import { api, message, money, statusLabel } from "./lib/api";
import {
  useAuth,
  useCart,
  cartTotal,
  cartPayload,
  unitPrice,
  sugarText,
  iceLabel,
} from "./lib/store";
import { Offers } from "./Storefront";
import { photo } from "./lib/shop";
import { Empty, Loading, Pager } from "./components";
import { useListParams } from "./lib/navigation";
import { useLive } from "./Realtime";
import type { Order, Page, Sugar, Ice, Topping } from "./types";
/** Mô tả ngắn tùy chọn của một ly: "50% đường · Ít đá · Trân châu". */
export function optionText(o: {
  sugar?: Sugar;
  ice?: Ice;
  toppings?: Topping[] | null;
}) {
  return [
    o.sugar && o.sugar !== "100" ? sugarText(o.sugar) : null,
    o.ice && o.ice !== "100" ? iceLabel[o.ice] : null,
    ...(o.toppings || []).map((t) => t.name),
  ]
    .filter(Boolean)
    .join(" · ");
}
export function Cart() {
  const { items, quantity } = useCart();
  const total = cartTotal(items);
  const { data: sales } = useSales();
  const deal = promo(items, sales?.deals);
  const fee = sales?.settings.fee || 0;
  const user = useAuth((s) => s.user);

  return (
    <div className="section">
      <h1>Giỏ hàng của bạn</h1>
      {!items.length ? (
        <Empty>
          <ShoppingBasket size={42} />
          <h2>Chọn một chút tươi mát nhé.</h2>
          <Link className="btn" to="/menu">
            Khám phá thực đơn
          </Link>
        </Empty>
      ) : (
        <div className="checkout-grid">
          <div>
            {items.map((item) => (
              <article className="cart-item" key={item.key}>
                <img src={photo(item)} alt={item.name} />
                <div>
                  <h3>{item.name}</h3>
                  <span className="muted">
                    {item.size === "Phần" ? "Giá/phần" : "Size " + item.size} ·{" "}
                    {money(unitPrice(item))}
                  </span>
                  {optionText(item) && (
                    <small className="options">{optionText(item)}</small>
                  )}
                </div>
                <div className="quantity">
                  <button
                    onClick={() => quantity(item.key, item.quantity - 1)}
                    aria-label="Giảm số lượng"
                  >
                    −
                  </button>
                  {item.quantity}
                  <button
                    onClick={() => quantity(item.key, item.quantity + 1)}
                    aria-label="Tăng số lượng"
                  >
                    +
                  </button>
                </div>
                <strong>{money(item.quantity * unitPrice(item))}</strong>
                <button
                  aria-label="Xóa sản phẩm"
                  onClick={() => quantity(item.key, 0)}
                >
                  <Trash2 size={18} />
                </button>
              </article>
            ))}
          </div>
          <aside className="panel summary">
            <h2>Tóm tắt đơn hàng</h2>
            <p>
              <span>Tạm tính</span>
              <strong>{money(total)}</strong>
            </p>
            <p>
              <span>Phí giao hàng</span>
              <span>{fee ? money(fee) : "Miễn phí"}</span>
            </p>
            {!!deal.discount && (
              <p className="discount">
                <span>{deal.name}</span>−{money(deal.discount)}
              </p>
            )}
            <hr />
            <p>
              <strong>Tổng giao tận nơi</strong>
              <strong>{money(total + fee - deal.discount)}</strong>
            </p>
            <Link className="btn" to={user ? "/checkout" : "/login"}>
              {user ? "Tiến hành thanh toán" : "Đăng nhập để đặt hàng"}
            </Link>
            <Link to="/menu">Chọn thêm món</Link>
          </aside>
        </div>
      )}
    </div>
  );
}
export function Checkout() {
  const { items, clear } = useCart();
  const [busy, setBusy] = useState(false);
  const key = useRef(crypto.randomUUID());
  const navigate = useNavigate();
  const [receiveAtShop, change] = useState(false);
  const saleQuery = useSales();
  const sales = saleQuery.data;
  const pickup =
    receiveAtShop ||
    !!(
      sales?.settings.restrict_delivery && !sales.settings.delivery_zones.length
    );
  const { data: content } = useContent();
  const deal = promo(items, sales?.deals);
  const fee = pickup ? 0 : sales?.settings.fee || 0;
  const subtotal = cartTotal(items) - deal.discount;
  const [code, setCode] = useState("");
  const [voucher, setVoucher] = useState<{
    code: string;
    description?: string | null;
    discount: number;
    subtotal: number;
  } | null>(null);
  const [checking, setChecking] = useState(false);
  // Giỏ thay đổi thì giảm giá cũ không còn đúng, phải áp dụng lại.
  useEffect(() => {
    if (voucher && voucher.subtotal !== subtotal) setVoucher(null);
  }, [subtotal, voucher]);
  const discount = voucher?.subtotal === subtotal ? voucher.discount : 0;
  const { data: member } = useMember();
  const [requested, setRequested] = useState(0);
  const value = member?.value || 500;
  const maximum = Math.min(
    member?.balance || 0,
    Math.floor((subtotal - discount) / value),
  );
  const points = Math.min(maximum, requested);
  const total = subtotal - discount - points * value + fee;
  async function applyVoucher(input = code) {
    if (!input.trim()) return;
    setChecking(true);
    try {
      const { data } = await api.post("/vouchers/check", {
        code: input.trim(),
        subtotal,
      });
      setVoucher({ ...data, subtotal });
      toast.success("Đã áp dụng mã " + data.code);
    } catch (e) {
      setVoucher(null);
      toast.error(message(e));
    } finally {
      setChecking(false);
    }
  }
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    try {
      const fields = Object.fromEntries(new FormData(e.currentTarget));
      const { data } = await api.post<Order>("/orders", {
        ...fields,
        expected_total: total,
        scheduled_at: fields.scheduled_at || null,
        idempotency_key: key.current,
        points_used: points,
        voucher_code: voucher?.subtotal === subtotal ? voucher.code : null,
        items: cartPayload(items),
      });
      clear();
      toast.success("Zentea đã nhận đơn của bạn", {
        icon: <Check className="success-tick" />,
      });
      navigate("/orders/" + data.id);
    } catch (e) {
      toast.error(message(e));
      void saleQuery.refetch();
      if (axios.isAxiosError(e) && e.response?.data?.errors?.expected_total) {
        setVoucher(null);
        try {
          useCart
            .getState()
            .replace(await refreshPrices(useCart.getState().items));
        } catch {
          toast.error(
            "Không cập nhật được giá giỏ hàng. Vui lòng kiểm tra lại món và topping trong thực đơn.",
          );
        }
      }
      // Server đã từ chối (422, ví dụ mã hết lượt) thì lần gửi sau là yêu cầu mới.
      // Lỗi mạng giữ nguyên khóa để không tạo trùng đơn.
      if (axios.isAxiosError(e) && e.response?.status === 422)
        key.current = crypto.randomUUID();
    } finally {
      setBusy(false);
    }
  }
  if (!items.length)
    return (
      <Empty>
        Giỏ hàng đang trống. <Link to="/menu">Chọn món</Link>
      </Empty>
    );
  return (
    <div className="section">
      <h1>Thêm một bước, trà đến bên bạn.</h1>
      <form className="checkout-grid" onSubmit={submit}>
        <div className="panel form-grid">
          <h2>Thông tin nhận hàng</h2>
          <Delivery pickup={pickup} change={change} />
          {pickup && <p>Nhận tại {content?.address || "TP. Hồ Chí Minh"}</p>}
          <label>
            Ghi chú cho quán
            <textarea
              name="note"
              placeholder="Giao trước 10 giờ, gọi trước khi đến…"
            />
          </label>
          <h2>Phương thức thanh toán</h2>
          <label>
            Chọn phương thức
            <select name="payment_method">
              <option value="cod">
                {pickup ? "Tiền mặt tại quán" : "Tiền mặt khi nhận hàng"}
              </option>
              {sales?.settings.bank_transfer && (
                <option value="bank_transfer">
                  Chuyển khoản ngân hàng · VietQR
                </option>
              )}
              {sales?.settings.demo_payments && (
                <>
                  {" "}
                  <option value="momo">MoMo · Mô phỏng</option>
                  <option value="vnpay">VNPay · Mô phỏng</option>
                  <option value="zalopay">ZaloPay · Mô phỏng</option>
                </>
              )}
            </select>
          </label>
        </div>
        <aside className="panel summary">
          <h2>Đơn hàng của bạn</h2>
          {items.map((i) => (
            <p key={i.key}>
              <span>
                {i.quantity} × {i.name} ({i.size})
                {optionText(i) && (
                  <small className="options">{optionText(i)}</small>
                )}
              </span>
              <strong>{money(unitPrice(i) * i.quantity)}</strong>
            </p>
          ))}
          {!voucher && (
            <Offers
              apply={(value) => {
                setCode(value);
                void applyVoucher(value);
              }}
            />
          )}
          <div className="voucher-row">
            <input
              aria-label="Mã giảm giá"
              placeholder="Mã giảm giá"
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  void applyVoucher();
                }
              }}
            />
            {voucher ? (
              <button
                type="button"
                className="btn light"
                onClick={() => {
                  setVoucher(null);
                  setCode("");
                }}
              >
                Bỏ mã
              </button>
            ) : (
              <button
                type="button"
                className="btn light"
                disabled={checking || !code.trim()}
                onClick={() => applyVoucher()}
              >
                Áp dụng
              </button>
            )}
          </div>
          {voucher?.description && (
            <p className="muted">{voucher.description}</p>
          )}
          {!!member?.balance && (
            <label>
              Dùng điểm · tối đa {maximum} điểm ({money(value)}/điểm)
              <input
                type="number"
                min={0}
                max={maximum}
                value={points || ""}
                placeholder="0"
                onChange={(e) =>
                  setRequested(
                    Math.min(
                      maximum,
                      Math.max(0, Math.trunc(Number(e.target.value))),
                    ),
                  )
                }
              />
            </label>
          )}
          <hr />
          <p>
            <span>Tạm tính</span>
            <span>{money(cartTotal(items))}</span>
          </p>
          {!!deal.discount && (
            <p className="discount">
              <span>{deal.name}</span>−{money(deal.discount)}
            </p>
          )}
          {!pickup && (
            <p>
              <span>Phí giao hàng</span>
              {money(fee)}
            </p>
          )}
          {discount > 0 && (
            <p className="discount">
              <span>Giảm giá ({voucher?.code})</span>
              <span>−{money(discount)}</span>
            </p>
          )}
          {points > 0 && (
            <p className="discount">
              <span>Đổi {points} điểm</span>
              <span>−{money(points * value)}</span>
            </p>
          )}
          <p>
            <strong>Tổng cộng</strong>
            <strong>{money(total)}</strong>
          </p>
          <p className="muted">
            {sales?.settings.accepting
              ? "Giá và ưu đãi được xác nhận lại khi tạo đơn."
              : saleQuery.isError
                ? "Không tải được thông tin cửa hàng."
                : sales
                  ? "Tạm ngừng nhận đơn."
                  : "Đang kiểm tra giờ mở cửa…"}
          </p>
          <Link to="/policies" target="_blank" rel="noopener">
            Thông tin giao nhận, hủy đơn và bảo mật
          </Link>
          <button className="btn" disabled={busy || !sales?.settings.accepting}>
            {busy ? "Đang gửi đơn…" : "Xác nhận đặt hàng"}
          </button>
        </aside>
      </form>
    </div>
  );
}
export function OrderDetail({
  order,
  onChange,
}: {
  order: Order;
  onChange?: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [printing, setPrinting] = useState(false);
  const { data: content } = useContent();
  const { data: sales } = useSales();
  const paymentMethod =
    order.payment_method === "bank_transfer"
      ? "Chuyển khoản ngân hàng"
      : order.payment_method.toUpperCase();
  const stages = [
    "pending",
    "preparing",
    ...(order.ready_at ? ["ready"] : []),
    ...(order.fulfillment === "pickup" ? [] : ["delivering"]),
    "completed",
  ];
  const index = stages.indexOf(
    order.status === "preparing" && order.ready_at ? "ready" : order.status,
  );
  async function pay(result: string) {
    setBusy(true);
    try {
      await api.post("/orders/" + order.id + "/mock-payment", { result });
      toast.success(
        result === "success"
          ? "Thanh toán mô phỏng thành công"
          : "Đã mô phỏng thanh toán thất bại",
      );
      onChange?.();
    } catch (e) {
      toast.error(message(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <article className="panel order-card">
      <div className="row-between">
        <h3>#{order.code}</h3>
        <span className={"badge " + order.status}>
          {order.ready_at && order.status === "preparing"
            ? "Đã pha xong"
            : statusLabel[order.status]}
        </span>
      </div>
      <p className="muted">
        {new Date(order.created_at).toLocaleString("vi-VN")}
      </p>
      {order.status !== "cancelled" && (
        <div className="tracking">
          {stages.map((s, i) => (
            <div className={i <= index ? "done" : ""} key={s}>
              <span>{i < index ? <Check size={15} /> : i + 1}</span>
              <small>{s === "ready" ? "Pha xong" : statusLabel[s]}</small>
            </div>
          ))}
        </div>
      )}
      <details className="order-history">
        <summary>Lịch sử đơn hàng</summary>
        {Object.entries(order.timeline || { pending: order.created_at }).map(
          ([key, time]) => (
            <p key={key}>
              {key === "ready" ? "Đã pha xong" : statusLabel[key]} ·{" "}
              {new Date(time).toLocaleString("vi-VN")}
            </p>
          ),
        )}
        {!order.timeline && <small>Đơn cũ chưa lưu thời gian từng bước.</small>}
      </details>
      <div className="order-lines">
        {order.items?.map((i) => (
          <p key={i.id}>
            <span>
              {i.quantity} × {i.name} · {i.size}
              {optionText(i) && (
                <small className="options">{optionText(i)}</small>
              )}
            </span>
            <strong>{money(i.price * i.quantity)}</strong>
          </p>
        ))}
      </div>
      {order.delivery_zone && <p>Vùng giao · {order.delivery_zone}</p>}
      {!!order.shipping_fee && (
        <p>Phí giao hàng · {money(order.shipping_fee)}</p>
      )}
      {order.scheduled_at && (
        <p>
          Hẹn nhận ·{" "}
          {new Date(order.scheduled_at).toLocaleString("vi-VN", {
            timeZone: "Asia/Ho_Chi_Minh",
          })}
        </p>
      )}
      {order.discount > 0 && (
        <div className="row-between discount">
          <span>
            Giảm giá{" "}
            {[
              order.deal_name,
              order.voucher_code,
              order.points_used > 0 ? order.points_used + " điểm" : null,
            ]
              .filter(Boolean)
              .join(" · ")}
          </span>
          <span>−{money(order.discount)}</span>
        </div>
      )}
      <div className="row-between">
        <strong>Tổng cộng</strong>
        <strong>{money(order.total)}</strong>
      </div>
      <p>
        {order.recipient} · {order.phone}
        <br />
        {order.address}
      </p>
      {order.note && <p>Ghi chú · {order.note}</p>}
      <p className="muted">
        {paymentMethod} ·{" "}
        {
          {
            unpaid: "Chưa thanh toán",
            paid: "Đã thanh toán",
            failed: "Thanh toán thất bại",
            refunded: "Đã hoàn tiền mô phỏng",
          }[order.payment_status]
        }
      </p>
      <button
        type="button"
        className="btn light"
        onClick={() => {
          flushSync(() => setPrinting(true));
          window.print();
          setPrinting(false);
        }}
      >
        In hóa đơn
      </button>
      {printing &&
        createPortal(
          <article className="receipt">
            <h2>ZenTea · Hóa đơn bán hàng</h2>
            <p>
              {content?.address} {content?.phone}
            </p>
            <p>
              #{order.code} ·{" "}
              {new Date(order.created_at).toLocaleString("vi-VN")}
            </p>
            <p>
              {order.recipient} · {order.phone}
              <br />
              {order.address}
            </p>
            {order.items.map((i) => (
              <p key={i.id}>
                {i.quantity} × {i.name} ({i.size}) · {money(i.price)} ={" "}
                {money(i.quantity * i.price)}
                <br />
                {optionText(i)}
              </p>
            ))}
            <hr />
            <p>
              Tạm tính {money(order.subtotal)}
              <br />
              Giảm giá {money(order.discount)} {order.voucher_code}{" "}
              {order.points_used > 0 && " · " + order.points_used + " điểm"}
            </p>
            <p>
              Phí giao hàng {money(order.shipping_fee)} {order.deal_name}
            </p>
            <strong>Tổng cộng {money(order.total)}</strong>
            <p>
              {order.ready_at && order.status === "preparing"
                ? "Đã pha xong"
                : statusLabel[order.status]}{" "}
              · {paymentMethod} ·{" "}
              {
                {
                  paid: "Đã thu",
                  unpaid: "Chưa thu",
                  failed: "Thất bại",
                  refunded: "Đã hoàn tiền mô phỏng",
                }[order.payment_status]
              }
            </p>
            <p>Cảm ơn bạn đã chọn ZenTea!</p>
          </article>,
          document.body,
        )}
      {order.payment_method === "bank_transfer" &&
        order.status === "pending" &&
        order.payment_status === "unpaid" &&
        order.bank_payment && (
          <div className="notice">
            <strong>Quét VietQR để thanh toán</strong>
            <p>
              ZenTea cập nhật đơn tự động khi nhận đúng số tiền và nội dung.
            </p>
            <img
              width={220}
              height={220}
              alt="Mã VietQR chuyển khoản cho đơn hàng"
              src={
                "https://vietqr.app/img?" +
                new URLSearchParams({
                  acc: order.bank_payment.account,
                  bank: order.bank_payment.bank,
                  amount: String(order.total),
                  des: order.code,
                  template: "qronly",
                })
              }
              referrerPolicy="no-referrer"
            />
            <p>
              Ngân hàng <strong>{order.bank_payment.bank}</strong>
            </p>
            <p>
              Số tài khoản <strong>{order.bank_payment.account}</strong>
            </p>
            <p>
              Chủ tài khoản <strong>{order.bank_payment.name}</strong>
            </p>
            <p>
              Số tiền <strong>{money(order.total)}</strong>
            </p>
            <p>
              Nội dung chuyển khoản <strong>{order.code}</strong>
            </p>
          </div>
        )}
      {sales?.settings.demo_payments &&
        ["momo", "vnpay", "zalopay"].includes(order.payment_method) &&
        order.status === "pending" &&
        order.payment_status !== "paid" && (
          <div className="notice">
            <strong>Thanh toán mô phỏng</strong>
            <p>Chọn kết quả để kiểm tra luồng thanh toán.</p>
            <button
              className="btn"
              disabled={busy}
              onClick={() => pay("success")}
            >
              Mô phỏng thành công
            </button>
            <button
              className="btn light"
              disabled={busy}
              onClick={() => pay("failed")}
            >
              Mô phỏng thất bại
            </button>
          </div>
        )}
    </article>
  );
}
export function MyOrders() {
  const { id } = useParams();
  const { page, setPage } = useListParams();
  const { connected } = useLive();
  const { data, isPending, isError, refetch } = useQuery({
    queryKey: ["orders", id, page],
    queryFn: async () =>
      id
        ? [(await api.get<Order>("/orders/" + id)).data]
        : (await api.get<Page<Order>>("/orders?page=" + page)).data,
    refetchInterval: connected ? false : 15000,
  });
  if (isPending) return <Loading />;
  if (isError)
    return (
      <Empty>
        Không tải được đơn hàng.{" "}
        <button onClick={() => refetch()}>Thử lại</button>
      </Empty>
    );
  const orders = Array.isArray(data) ? data : data?.data;
  return (
    <div className="section narrow">
      <div className="section-title">
        <h1>Đơn hàng của tôi</h1>
        <span className="muted">
          {connected ? "Đang cập nhật trực tiếp" : "Đồng bộ mỗi 15 giây"}
        </span>
      </div>
      {id && <Link to="/orders">Xem tất cả đơn hàng</Link>}
      {orders?.length ? (
        orders.map((order) => (
          <div key={order.id}>
            <OrderDetail order={order} onChange={() => refetch()} />
            <OrderActions order={order} />
            {!id && <Link to={"/orders/" + order.id}>Theo dõi đơn hàng</Link>}
          </div>
        ))
      ) : (
        <Empty>
          Bạn chưa có đơn hàng. <Link to="/menu">Chọn món đầu tiên</Link>
        </Empty>
      )}
      {!Array.isArray(data) && data && (
        <Pager page={page} last={data.last_page} onChange={setPage} />
      )}
    </div>
  );
}
