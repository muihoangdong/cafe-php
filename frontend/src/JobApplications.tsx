import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, useParams } from "react-router-dom";
import { toast } from "sonner";
import { api, message } from "./lib/api";
import { useListParams } from "./lib/navigation";
import { useRead, useSave } from "./lib/sales";
import { useAuth } from "./lib/store";
import { Empty, Loading, Pager } from "./components";
import type { CafePost } from "./CafePages";
import type { Page } from "./types";

const statuses = {
  pending: "Chờ duyệt",
  approved: "Hồ sơ được duyệt",
  rejected: "Hồ sơ bị từ chối",
};
type Application = {
  id: number;
  position: string;
  name: string;
  email: string;
  phone: string;
  introduction: string;
  status: keyof typeof statuses;
  reply: string | null;
  has_cv: number;
  created_at: string;
};

export function ApplyForJob() {
  const { id } = useParams();
  const user = useAuth((s) => s.user);
  const vacancy = useRead<CafePost>("/cafe/careers/" + id);
  const save = useSave();
  const [sent, setSent] = useState<number>();
  return (
    <section className="section narrow cafe-public">
      <Link to={"/careers/" + id}>← Về vị trí tuyển dụng</Link>
      <h1>Ứng tuyển</h1>
      {vacancy.isPending ? (
        <Loading />
      ) : !vacancy.data ? (
        <Empty>Vị trí này hiện không nhận hồ sơ.</Empty>
      ) : (
        <>
          <h2>{vacancy.data.title}</h2>
          {sent ? (
            <div className="panel" role="status">
              <p>Đã gửi hồ sơ #{sent}.</p>
              <Link className="btn" to="/applications">
                Theo dõi hồ sơ
              </Link>
            </div>
          ) : (
            <form
              className="panel form-grid cafe-form"
              onSubmit={(e) => {
                e.preventDefault();
                const fields = new FormData(e.currentTarget);
                const cv = fields.get("cv");
                if (cv instanceof File && cv.size > 4194304) {
                  toast.error("CV phải nhỏ hơn hoặc bằng 4 MB.");
                  return;
                }
                if (cv instanceof File && !cv.size && !cv.name)
                  fields.delete("cv");
                save.mutate(
                  { url: "/careers/" + id + "/apply", data: fields },
                  { onSuccess: (response) => setSent(response.data.id) },
                );
              }}
            >
              <label>
                Họ và tên
                <input
                  name="name"
                  autoComplete="name"
                  required
                  maxLength={100}
                  defaultValue={user?.name}
                />
              </label>
              <label>
                Email liên hệ
                <input
                  name="email"
                  type="email"
                  autoComplete="email"
                  required
                  maxLength={255}
                  defaultValue={user?.email}
                />
              </label>
              <label>
                Số điện thoại
                <input
                  name="phone"
                  type="tel"
                  autoComplete="tel"
                  required
                  minLength={9}
                  maxLength={20}
                  defaultValue={user?.phone}
                />
              </label>
              <label>
                Giới thiệu và kinh nghiệm
                <textarea
                  name="introduction"
                  rows={5}
                  minLength={10}
                  maxLength={4000}
                  required
                />
              </label>
              <label>
                CV (PDF, tối đa 4 MB, tùy chọn)
                <input type="file" name="cv" accept=".pdf,application/pdf" />
              </label>
              <p>
                ZenTea sử dụng thông tin này để xem xét hồ sơ và liên hệ về vị
                trí bạn chọn. Mỗi tài khoản nộp một hồ sơ cho mỗi vị trí.{" "}
                <Link to="/policies">Chính sách dữ liệu</Link>
              </p>
              <button className="btn" disabled={save.isPending}>
                {save.isPending ? "Đang gửi…" : "Nộp hồ sơ"}
              </button>
            </form>
          )}
        </>
      )}
      <Link to="/applications">Hồ sơ của tôi →</Link>
    </section>
  );
}

function ApplicationCard({
  item,
  admin,
}: {
  item: Application;
  admin: boolean;
}) {
  const save = useSave();
  const [downloading, setDownloading] = useState(false);
  async function download() {
    setDownloading(true);
    try {
      const response = await api.get<Blob>("/applications/" + item.id + "/cv", {
        responseType: "blob",
      });
      const url = URL.createObjectURL(response.data);
      const link = document.createElement("a");
      link.href = url;
      link.download = "CV-ZenTea-" + item.id + ".pdf";
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      toast.error("Không tải được CV. Vui lòng thử lại.");
    } finally {
      setDownloading(false);
    }
  }
  return (
    <article className="panel event-card">
      <div className="row-between">
        <h2>
          #{item.id} · {item.position}
        </h2>
        <span className="ops-tag">{statuses[item.status]}</span>
      </div>
      <p className="muted">
        Nộp ngày{" "}
        {new Date(
          item.created_at.replace(" ", "T") + "+07:00",
        ).toLocaleDateString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" })}
      </p>
      <p>
        {item.name} · {item.email} · {item.phone}
      </p>
      <div className="cafe-prose">{item.introduction}</div>
      {!!item.has_cv && (
        <p>
          <button
            className="btn light"
            disabled={downloading}
            onClick={download}
          >
            {downloading ? "Đang tải…" : "Tải CV"}
          </button>
        </p>
      )}
      {item.reply && (
        <p className="notice cafe-prose">
          <strong>Phản hồi ZenTea</strong>
          <br />
          {item.reply}
        </p>
      )}
      {admin && item.status === "pending" && (
        <form
          className="form-grid"
          onSubmit={(e) => {
            e.preventDefault();
            save.mutate({
              url: "/admin/applications/" + item.id,
              method: "patch",
              data: Object.fromEntries(new FormData(e.currentTarget)),
            });
          }}
        >
          <label>
            Kết quả
            <select name="status" required defaultValue="">
              <option value="" disabled>
                Chọn kết quả
              </option>
              <option value="approved">Duyệt hồ sơ</option>
              <option value="rejected">Từ chối hồ sơ</option>
            </select>
          </label>
          <label>
            Phản hồi cho ứng viên
            <textarea name="reply" rows={3} required maxLength={2000} />
          </label>
          <button className="btn" disabled={save.isPending}>
            Lưu kết quả
          </button>
        </form>
      )}
    </article>
  );
}

export function JobApplications({ admin = false }: { admin?: boolean }) {
  const { page, setPage, filter } = useListParams();
  const [status, setStatus] = filter("status");
  const userId = useAuth((s) => s.user?.id);
  const data = useQuery({
    queryKey: [
      admin ? "admin" : "sales",
      "applications",
      userId,
      page,
      admin ? status : "",
    ],
    queryFn: async () =>
      (
        await api.get<Page<Application>>(
          admin ? "/admin/applications" : "/applications",
          { params: { page, status: admin ? status : undefined } },
        )
      ).data,
    refetchInterval: 15000,
  });
  return (
    <section
      className={admin ? "admin-content ops" : "section narrow cafe-public"}
    >
      <div className="row-between">
        <h1>{admin ? "Hồ sơ ứng tuyển" : "Hồ sơ của tôi"}</h1>
        <Link to={admin ? "/admin/careers" : "/careers"}>
          {admin ? "Quản lý vị trí" : "Xem vị trí tuyển dụng"} →
        </Link>
      </div>
      {admin && (
        <label>
          Trạng thái{" "}
          <select value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">Tất cả</option>
            {Object.entries(statuses).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>
        </label>
      )}
      {data.isPending ? (
        <Loading />
      ) : data.isError ? (
        <Empty>{message(data.error)}</Empty>
      ) : !data.data.total ? (
        <Empty>Chưa có hồ sơ phù hợp.</Empty>
      ) : (
        data.data.data.map((item) => (
          <ApplicationCard key={item.id} item={item} admin={admin} />
        ))
      )}
      <Pager page={page} last={data.data?.last_page || 1} onChange={setPage} />
    </section>
  );
}
