import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, useParams } from "react-router-dom";
import { CalendarDays, MapPin } from "lucide-react";
import { Empty, Loading, Pager } from "./components";
import { api, message } from "./lib/api";
import { useListParams } from "./lib/navigation";
import { useRead, useSave } from "./lib/sales";
import { useAuth } from "./lib/store";
import type { Page } from "./types";
import { toast } from "sonner";

export type CafeKind = "news" | "careers";
export type CafePost = {
  id: number;
  title: string;
  summary: string;
  body?: string;
  image?: string | null;
  location?: string | null;
  employment?: string | null;
  published_at?: string | null;
};
type EventStatus = "pending" | "approved" | "rejected";
type EventRequest = {
  id: number;
  title: string;
  starts_at: string;
  guests: number;
  duration_minutes: number;
  status: EventStatus;
  reply?: string;
  reviewed_at?: string;
  contact_name?: string;
  phone?: string;
  email?: string;
  description?: string;
};
const labels = {
  pending: "Chờ duyệt",
  approved: "Đã duyệt",
  rejected: "Từ chối",
};
const headings = { news: "Tin tức ZenTea", careers: "Tuyển dụng ZenTea" };

function dateTime(value: string, time = false) {
  const timestamp = value.includes("T")
    ? value
    : value.replace(" ", "T") + "+07:00";
  return new Intl.DateTimeFormat("vi-VN", {
    timeZone: "Asia/Ho_Chi_Minh",
    dateStyle: "medium",
    ...(time ? { timeStyle: "short" } : {}),
  }).format(new Date(timestamp));
}

export function CafePosts({ kind }: { kind: CafeKind }) {
  const { page, setPage } = useListParams();
  const result = useRead<Page<CafePost>>("/cafe/" + kind, page);
  return (
    <section className="section cafe-public">
      <div className="row-between">
        <h1>{headings[kind]}</h1>
        {kind === "careers" && <Link to="/applications">Hồ sơ của tôi →</Link>}
      </div>
      {result.isPending ? (
        <Loading />
      ) : result.isError ? (
        <Empty>Không tải được danh sách.</Empty>
      ) : !result.data.total ? (
        <Empty>
          {kind === "news"
            ? "Chưa có bài viết."
            : "Chưa có vị trí tuyển dụng được công bố."}
        </Empty>
      ) : (
        <div className="cafe-post-grid">
          {result.data.data.map((post) => (
            <article className="panel cafe-post-card" key={post.id}>
              <Link to={`/${kind}/${post.id}`}>
                {post.image && <img src={post.image} alt="" loading="lazy" />}
                <div>
                  <small>
                    {post.published_at && dateTime(post.published_at)}
                  </small>
                  <h2>{post.title}</h2>
                  <p>{post.summary}</p>
                  {kind === "careers" && (
                    <small>
                      {[post.location, post.employment]
                        .filter(Boolean)
                        .join(" · ")}
                    </small>
                  )}
                  <strong>Xem chi tiết →</strong>
                </div>
              </Link>
            </article>
          ))}
        </div>
      )}
      <Pager
        page={page}
        last={result.data?.last_page || 1}
        onChange={setPage}
      />
    </section>
  );
}

export function CafePostDetail({ kind }: { kind: CafeKind }) {
  const { id } = useParams();
  const result = useRead<CafePost>(`/cafe/${kind}/${id}`);
  const post = result.data;
  if (result.isPending) return <Loading />;
  if (!post)
    return (
      <Empty>
        Nội dung không có hoặc đã được gỡ. <Link to={"/" + kind}>Quay lại</Link>
      </Empty>
    );
  return (
    <article className="section narrow cafe-public cafe-post-detail">
      <Link to={"/" + kind}>← {headings[kind]}</Link>
      <h1>{post.title}</h1>
      <p className="muted">
        <CalendarDays size={16} />{" "}
        {post.published_at && dateTime(post.published_at)}
        {post.location && (
          <>
            {" "}
            · <MapPin size={16} /> {post.location}
          </>
        )}
        {post.employment && " · " + post.employment}
      </p>
      <p>
        <strong>{post.summary}</strong>
      </p>
      {post.image && <img src={post.image} alt="" />}
      <div className="cafe-prose">{post.body}</div>
      {kind === "careers" && (
        <Link className="btn" to={"/careers/" + post.id + "/apply"}>
          Ứng tuyển
        </Link>
      )}
    </article>
  );
}

export function EventRegistration() {
  const user = useAuth((s) => s.user);
  const save = useSave();
  const [submitted, setSubmitted] = useState<number>();
  return (
    <section className="section narrow cafe-public">
      <div className="row-between">
        <h1>Đăng ký sự kiện</h1>
        <Link to="/events/requests">Yêu cầu của tôi →</Link>
      </div>
      <p>
        Chọn ngày giờ theo giờ Việt Nam. Bạn có thể xem kết quả duyệt tại mục
        Yêu cầu của tôi.
      </p>
      {submitted ? (
        <div className="panel" role="status">
          <h2>Đã gửi yêu cầu #{submitted}</h2>
          <Link className="btn" to="/events/requests">
            Theo dõi yêu cầu
          </Link>
        </div>
      ) : (
        <form
          className="panel form-grid cafe-form"
          onSubmit={(e) => {
            e.preventDefault();
            const fields = Object.fromEntries(new FormData(e.currentTarget));
            save.mutate(
              {
                url: "/events",
                data: { ...fields, starts_at: fields.starts_at + ":00+07:00" },
              },
              { onSuccess: (response) => setSubmitted(response.data.id) },
            );
          }}
        >
          <label>
            Tên sự kiện
            <input name="title" required maxLength={150} />
          </label>
          <label>
            Người liên hệ
            <input
              name="contact_name"
              required
              maxLength={100}
              defaultValue={user?.name}
            />
          </label>
          <label>
            Số điện thoại
            <input
              name="phone"
              type="tel"
              required
              minLength={9}
              maxLength={20}
              defaultValue={user?.phone}
            />
          </label>
          <label>
            Thời gian bắt đầu (giờ Việt Nam)
            <input name="starts_at" type="datetime-local" required />
          </label>
          <label>
            Số người dự kiến
            <input name="guests" type="number" min={1} max={300} required />
          </label>
          <label>
            Thời lượng dự kiến (phút)
            <input
              name="duration_minutes"
              type="number"
              min={30}
              max={480}
              defaultValue={90}
              required
            />
          </label>
          <label>
            Nội dung và nhu cầu hỗ trợ
            <textarea
              name="description"
              rows={4}
              minLength={5}
              maxLength={3000}
              required
            />
          </label>
          <button className="btn" disabled={save.isPending}>
            {save.isPending ? "Đang gửi…" : "Gửi yêu cầu"}
          </button>
        </form>
      )}
    </section>
  );
}

export function EventRequests() {
  const { page, setPage } = useListParams();
  const { data, isPending, isError } = useRead<Page<EventRequest>>(
    "/events",
    page,
    true,
  );
  return (
    <section className="section narrow cafe-public">
      <div className="row-between">
        <h1>Yêu cầu của tôi</h1>
        <Link to="/events/register">Đăng ký sự kiện →</Link>
      </div>
      {isPending ? (
        <Loading />
      ) : isError ? (
        <Empty>Không tải được yêu cầu.</Empty>
      ) : !data?.total ? (
        <Empty>Chưa có yêu cầu sự kiện.</Empty>
      ) : (
        data.data.map((event) => <EventCard key={event.id} event={event} />)
      )}
      <Pager page={page} last={data?.last_page || 1} onChange={setPage} />
    </section>
  );
}

function EventCard({
  event,
  admin = false,
}: {
  event: EventRequest;
  admin?: boolean;
}) {
  const save = useSave();
  const elapsed =
    Date.parse(event.starts_at.replace(" ", "T") + "+07:00") <= Date.now();
  return (
    <article className="panel event-card">
      <div className="row-between">
        <h2>
          #{event.id} · {event.title}
        </h2>
        <span className="ops-tag">{labels[event.status]}</span>
      </div>
      <p>
        {dateTime(event.starts_at, true)} · {event.guests} người ·{" "}
        {event.duration_minutes} phút
      </p>
      {admin && (
        <>
          <p>
            {event.contact_name} · {event.phone} · {event.email}
          </p>
          <div className="cafe-prose">{event.description}</div>
        </>
      )}
      {event.reply && (
        <p className="notice cafe-prose">
          <strong>Phản hồi ZenTea</strong>
          <br />
          {event.reply}
        </p>
      )}
      {admin && event.status === "pending" && (
        <form
          className="form-grid"
          onSubmit={(e) => {
            e.preventDefault();
            save.mutate({
              url: "/admin/events/" + event.id,
              method: "patch",
              data: Object.fromEntries(new FormData(e.currentTarget)),
            });
          }}
        >
          <label>
            Kết quả
            <select
              name="status"
              defaultValue={elapsed ? "rejected" : "approved"}
            >
              <option value="approved" disabled={elapsed}>
                Duyệt
              </option>
              <option value="rejected">Từ chối</option>
            </select>
          </label>
          <label>
            Phản hồi cho khách
            <textarea name="reply" required maxLength={2000} rows={3} />
          </label>
          <button className="btn" disabled={save.isPending}>
            Lưu kết quả
          </button>
        </form>
      )}
    </article>
  );
}

export function AdminEventRequests() {
  const { page, setPage, filter } = useListParams();
  const [status, setStatus] = filter("status");
  const result = useQuery({
    queryKey: ["admin", "events", page, status],
    queryFn: async () =>
      (
        await api.get<Page<EventRequest>>("/admin/events", {
          params: { page, status },
        })
      ).data,
    refetchInterval: 15000,
  });
  return (
    <section className="admin-content ops">
      <div className="row-between">
        <h1>Yêu cầu sự kiện</h1>
        <Link to="/admin/content">Sửa giới thiệu hoạt động</Link>
      </div>
      <label>
        Trạng thái{" "}
        <select value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">Tất cả</option>
          {Object.entries(labels).map(([id, label]) => (
            <option value={id} key={id}>
              {label}
            </option>
          ))}
        </select>
      </label>
      {result.isPending ? (
        <Loading />
      ) : result.isError ? (
        <Empty>Không tải được yêu cầu.</Empty>
      ) : !result.data.total ? (
        <Empty>Không có yêu cầu phù hợp.</Empty>
      ) : (
        result.data.data.map((event) => (
          <EventCard key={event.id} event={event} admin />
        ))
      )}
      <Pager
        page={page}
        last={result.data?.last_page || 1}
        onChange={setPage}
      />
    </section>
  );
}

export function AdminCafePosts({ kind }: { kind: CafeKind }) {
  const { page, setPage } = useListParams();
  const result = useRead<Page<CafePost>>("/admin/cafe/" + kind, page);
  const [editing, setEditing] = useState<CafePost>();
  const save = useSave();
  return (
    <section className="admin-content ops">
      <div className="row-between">
        <h1>{headings[kind]}</h1>
        <Link to={"/" + kind}>Xem trang công khai →</Link>
      </div>
      <h2>
        {editing
          ? "Chỉnh sửa nội dung"
          : kind === "news"
            ? "Thêm bài viết"
            : "Thêm vị trí"}
      </h2>
      <PostEditor
        key={editing?.id || 0}
        kind={kind}
        post={editing}
        close={() => setEditing(undefined)}
        onSaved={() => {
          setEditing(undefined);
          setPage(1);
        }}
      />
      {result.isPending ? (
        <Loading />
      ) : result.isError ? (
        <Empty>Không tải được nội dung.</Empty>
      ) : !result.data.total ? (
        <Empty>Chưa có nội dung.</Empty>
      ) : (
        result.data.data.map((post) => (
          <div className="panel ops-line" key={post.id}>
            <div>
              <strong>{post.title}</strong>
              <br />
              <small>
                {post.published_at
                  ? "Đã xuất bản · " + dateTime(post.published_at)
                  : "Bản nháp"}
              </small>
            </div>
            <button onClick={() => setEditing(post)}>Sửa</button>
            <button
              disabled={save.isPending}
              onClick={() => {
                if (confirm("Xóa nội dung “" + post.title + "”?"))
                  save.mutate(
                    { url: `/admin/cafe/${kind}/${post.id}`, method: "delete" },
                    {
                      onSuccess: () => {
                        setPage(1);
                        if (editing?.id === post.id) setEditing(undefined);
                      },
                    },
                  );
              }}
            >
              Xóa
            </button>
          </div>
        ))
      )}
      <Pager
        page={page}
        last={result.data?.last_page || 1}
        onChange={setPage}
      />
    </section>
  );
}

function PostEditor({
  kind,
  post,
  close,
  onSaved,
}: {
  kind: CafeKind;
  post?: CafePost;
  close: () => void;
  onSaved: () => void;
}) {
  const [image, setImage] = useState(post?.image || "");
  const [uploading, setUploading] = useState(false);
  const save = useSave();
  return (
    <form
      className="panel form-grid cafe-form"
      onSubmit={(e) => {
        e.preventDefault();
        const form = e.currentTarget;
        const fields = new FormData(form);
        save.mutate(
          {
            url: `/admin/cafe/${kind}${post ? "/" + post.id : ""}`,
            method: post ? "put" : "post",
            data: {
              ...Object.fromEntries(fields),
              image: image || null,
              published: fields.has("published"),
            },
          },
          {
            onSuccess: () => {
              form.reset();
              setImage("");
              onSaved();
            },
          },
        );
      }}
    >
      <label>
        Tiêu đề
        <input
          name="title"
          required
          maxLength={180}
          defaultValue={post?.title}
        />
      </label>
      <label>
        Tóm tắt
        <textarea
          name="summary"
          rows={2}
          required
          maxLength={300}
          defaultValue={post?.summary}
        />
      </label>
      {kind === "careers" && (
        <>
          <label>
            Nơi làm việc
            <input
              name="location"
              maxLength={160}
              defaultValue={post?.location || ""}
            />
          </label>
          <label>
            Hình thức làm việc
            <input
              name="employment"
              maxLength={80}
              defaultValue={post?.employment || ""}
            />
          </label>
        </>
      )}
      <label>
        Nội dung
        <textarea
          name="body"
          rows={8}
          required
          maxLength={16000}
          defaultValue={post?.body}
        />
      </label>
      <label>
        Ảnh bìa
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp"
          disabled={uploading || save.isPending}
          onChange={async (e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (!file) return;
            const data = new FormData();
            data.append("image", file);
            setUploading(true);
            try {
              setImage(
                (await api.post<{ url: string }>("/admin/uploads", data)).data
                  .url,
              );
            } catch (error) {
              toast.error(message(error));
            } finally {
              setUploading(false);
            }
          }}
        />
      </label>
      {image && (
        <div>
          <img className="ops-preview" src={image} alt="Ảnh bìa" />
          <button type="button" onClick={() => setImage("")}>
            Bỏ ảnh
          </button>
        </div>
      )}
      <label className="cafe-check">
        <input
          type="checkbox"
          name="published"
          defaultChecked={!!post?.published_at}
        />{" "}
        Xuất bản công khai
      </label>
      <div className="cafe-actions">
        <button className="btn" disabled={uploading || save.isPending}>
          Lưu nội dung
        </button>
        {post && (
          <button type="button" onClick={close}>
            Hủy sửa
          </button>
        )}
      </div>
    </form>
  );
}
