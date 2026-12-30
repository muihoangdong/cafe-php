import { ApplyForJob, JobApplications } from "./JobApplications";
import {
  CafePosts,
  CafePostDetail,
  EventRegistration,
  EventRequests,
  AdminCafePosts,
  AdminEventRequests,
} from "./CafePages";
import { CafeEvents } from "./CafeExperience";
import { BranchLocator } from "./BranchLocator";
import { VisitCafe } from "./VisitCafe";
import { Addresses, Feedback } from "./CustomerSales";
import { Analytics, SettingsPage, Deals, CodReport } from "./AdminSales";
import { isAdmin } from "./lib/permissions";
import { Member, Notices, useContent } from "./Member";
import { Audit, Finance, ContentEditor, Kitchen } from "./Operations";
import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  Link,
  Navigate,
  Outlet,
  Route,
  Routes,
  useNavigate,
  useLocation,
} from "react-router-dom";
import { Leaf, MapPin, Mail, Phone } from "lucide-react";
import { useAuth, useCart, cartPayload } from "./lib/store";
import { ShopBar, Favorites, Offers } from "./Storefront";
import { ChatWidget } from "./Chat";
import { PageTransition, useScrollMemory } from "./lib/navigation";
import { api } from "./lib/api";
import { Logo } from "./components";
import { Home, MenuPage, ProductPage } from "./Catalog";
import { AuthPage, Profile } from "./Account";
import { Cart, Checkout, MyOrders } from "./Orders";
import { AdminIngredients } from "./AdminIngredients";
import {
  AdminToppings,
  AdminVouchers,
  AdminLayout,
  Dashboard,
  AdminOrders,
  AdminProducts,
  AdminCategories,
  AdminCustomers,
  AdminReviews,
  Statistics,
} from "./Admin";
function Policies() {
  const { data, isError } = useContent();
  const sections = [
    ["Giao hàng và nhận tại quán", data?.delivery_policy],
    ["Hủy đơn và hoàn tiền", data?.refund_policy],
    ["Bảo vệ dữ liệu cá nhân", data?.privacy_policy],
  ];
  return (
    <section className="section narrow ops">
      <h1>Thông tin & chính sách</h1>
      {isError ? (
        <p>Không tải được thông tin cửa hàng.</p>
      ) : !data ? (
        <p>Đang tải…</p>
      ) : (
        <>
          <div className="panel">
            <h2>Đơn vị bán</h2>
            <p>
              {data.seller || "ZenTea"} {data.tax_id && "· MST " + data.tax_id}
            </p>
            <p>
              {[data.address, data.phone, data.email]
                .filter(Boolean)
                .join(" · ")}
            </p>
          </div>
          {sections.map(([name, value]) => (
            <article key={name} className="panel">
              <h2>{name}</h2>
              <p style={{ whiteSpace: "pre-wrap" }}>
                {value || "Cửa hàng đang cập nhật."}
              </p>
            </article>
          ))}
        </>
      )}
    </section>
  );
}
function Guard({ admin = false }: { admin?: boolean }) {
  const { user } = useAuth();
  const location = useLocation();
  if (!user) {
    const query = new URLSearchParams(location.search);
    const topic = query.get("topic");
    const position = query.get("position")?.slice(0, 90);
    const returnTo =
      location.pathname === "/feedback" &&
      (topic === "event" || topic === "career")
        ? "/feedback?topic=" +
          topic +
          (topic === "career" && position
            ? "&position=" + encodeURIComponent(position)
            : "")
        : [
              "/membership",
              "/events/register",
              "/events/requests",
              "/applications",
            ].includes(location.pathname) ||
            /^\/careers\/\d+\/apply$/.test(location.pathname)
          ? location.pathname
          : undefined;
    return <Navigate to="/login" replace state={{ returnTo }} />;
  }
  if (admin && !isAdmin(user.role)) return <Navigate to="/" replace />;
  return <Outlet />;
}
function Layout() {
  const { data: content } = useContent();
  const { user, clear } = useAuth();

  const navigate = useNavigate();
  const client = useQueryClient();
  async function logout() {
    try {
      await api.post("/auth/logout");
    } finally {
      client.clear();
      clear();
      useCart.getState().clear();
      navigate("/");
    }
  }
  useEffect(() => {
    if (!user) return;
    api.get("/auth/me").catch(() => {});
    let pending = Promise.resolve();
    return useCart.subscribe((state, previous) => {
      if (state.items !== previous.items)
        pending = pending.then(() =>
          api
            .put("/cart", { items: cartPayload(state.items) })
            .then(() => {})
            .catch(() => {}),
        );
    });
  }, [user?.id]);
  return (
    <>
      <ShopBar logout={logout} />
      <main>
        <PageTransition>
          <Outlet />
        </PageTransition>
      </main>
      <footer id="contact">
        <div className="footer-grid">
          <div>
            <Logo />
            <p>
              {content?.intro || (
                <>
                  Một chút trà, một chút an yên.
                  <br />
                  Dành thời gian cho những điều dịu dàng.
                </>
              )}
            </p>
            <Link to="/orders">Đơn của tôi</Link> ·{" "}
            <Link to="/policies">Thông tin & chính sách</Link> ·{" "}
            <Link to="/visit">Ghé thăm</Link> ·{" "}
            <Link to="/feedback">Gửi phản hồi</Link>
            <p className="cafe-actions">
              <Link to="/news">Tin tức</Link>
              <Link to="/careers">Tuyển dụng</Link>
              <Link to="/events">Sự kiện</Link>
            </p>
            <div className="footer-social">
              <a
                href={
                  "https://www.facebook.com/sharer/sharer.php?u=" +
                  encodeURIComponent(window.location.origin)
                }
                target="_blank"
                rel="noreferrer"
              >
                Chia sẻ Facebook
              </a>
              <a
                href={
                  "https://zalo.me/share?url=" +
                  encodeURIComponent(window.location.origin)
                }
                target="_blank"
                rel="noreferrer"
              >
                Chia sẻ Zalo
              </a>
            </div>
          </div>
          <div>
            <h3>Ghé Zentea</h3>
            {content?.hours && <p>{content.hours}</p>}
            <p>
              <MapPin size={16} /> {content?.address || "TP. Hồ Chí Minh"}
            </p>
            <p>
              <Phone size={16} /> {content?.phone || "090 123 4567"}
            </p>
            <p>
              <Mail size={16} /> {content?.email || "zentea@gmail.com"}
            </p>
          </div>
          <iframe
            title="Bản đồ cửa hàng"
            src={
              "https://maps.google.com/maps?q=" +
              encodeURIComponent(content?.address || "Ho Chi Minh City") +
              "&output=embed"
            }
            loading="lazy"
            referrerPolicy="no-referrer-when-downgrade"
          />
        </div>
        <div className="footer-bottom">
          <span>© {new Date().getFullYear()} Zentea · Tea & Coffee</span>
          <span>
            <Leaf size={14} /> Chậm lại, thưởng trà.
          </span>
        </div>
      </footer>
      <ChatWidget />
    </>
  );
}
export default function App() {
  useScrollMemory();
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Home />} />
        <Route path="favorites" element={<Favorites />} />
        <Route path="policies" element={<Policies />} />
        <Route path="visit" element={<BranchLocator />} />
        <Route path="visit/:branchId" element={<VisitCafe />} />
        <Route path="events" element={<CafeEvents page />} />
        <Route path="news" element={<CafePosts key="news" kind="news" />} />
        <Route path="news/:id" element={<CafePostDetail kind="news" />} />
        <Route
          path="careers"
          element={<CafePosts key="careers" kind="careers" />}
        />
        <Route path="careers/:id" element={<CafePostDetail kind="careers" />} />
        <Route path="offers" element={<Offers />} />
        <Route path="menu" element={<MenuPage />} />
        <Route path="products/:id" element={<ProductPage />} />
        <Route path="login" element={<AuthPage />} />
        <Route path="register" element={<AuthPage mode="register" />} />
        <Route path="forgot-password" element={<AuthPage mode="forgot" />} />
        <Route path="reset-password" element={<AuthPage mode="reset" />} />
        <Route path="cart" element={<Cart />} />
        <Route element={<Guard />}>
          <Route path="events/register" element={<EventRegistration />} />
          <Route path="careers/:id/apply" element={<ApplyForJob />} />
          <Route path="applications" element={<JobApplications />} />
          <Route path="events/requests" element={<EventRequests />} />
          <Route path="addresses" element={<Addresses />} />
          <Route path="feedback" element={<Feedback />} />
          <Route path="membership" element={<Member />} />
          <Route path="notices" element={<Notices />} />
          <Route path="checkout" element={<Checkout />} />
          <Route path="orders" element={<MyOrders />} />
          <Route path="orders/:id" element={<MyOrders />} />
          <Route path="profile" element={<Profile />} />
        </Route>
      </Route>
      <Route element={<Guard admin />}>
        <Route path="admin" element={<AdminLayout />}>
          <Route index element={<Dashboard />} />
          <Route path="feedback" element={<Feedback admin />} />
          <Route
            path="news"
            element={<AdminCafePosts key="news" kind="news" />}
          />
          <Route
            path="careers"
            element={<AdminCafePosts key="careers" kind="careers" />}
          />
          <Route path="events" element={<AdminEventRequests />} />
          <Route path="applications" element={<JobApplications admin />} />
          <Route path="insights" element={<Analytics />} />
          <Route path="settings" element={<SettingsPage />} />
          <Route path="deals" element={<Deals />} />
          <Route path="audit" element={<Audit />} />
          <Route path="finance" element={<Finance />} />
          <Route path="content" element={<ContentEditor />} />
          <Route path="kitchen" element={<Kitchen />} />
          <Route path="orders" element={<AdminOrders />} />
          <Route path="cod" element={<CodReport />} />
          <Route path="products" element={<AdminProducts />} />
          <Route path="categories" element={<AdminCategories />} />
          <Route path="customers" element={<AdminCustomers />} />
          <Route path="reviews" element={<AdminReviews />} />
          <Route path="statistics" element={<Statistics />} />
          <Route path="vouchers" element={<AdminVouchers />} />
          <Route path="toppings" element={<AdminToppings />} />
          <Route path="ingredients" element={<AdminIngredients />} />
        </Route>
      </Route>
      <Route
        path="*"
        element={
          <div className="empty">
            <h1>Trang này chưa có</h1>
            <Link to="/">Về trang chủ</Link>
          </div>
        }
      />
    </Routes>
  );
}
