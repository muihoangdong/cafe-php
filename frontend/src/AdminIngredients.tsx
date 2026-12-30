import { useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useListParams } from "./lib/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { api, message, money } from "./lib/api";
import { Empty, Loading, Pager } from "./components";
import { Modal } from "./Admin";
import type {
  Ingredient,
  IngredientImport,
  IngredientList,
  Page,
} from "./types";

const amount = (n: number) =>
  new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 2 }).format(n);
const today = () =>
  new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Ho_Chi_Minh" });

/** Nhập nguyên liệu và theo dõi chi phí. */
export function AdminIngredients() {
  const [params, setParams] = useSearchParams();
  const catalog = params.get("tab") === "catalog";
  const { data } = useQuery({
    queryKey: ["admin", "ingredients", "summary"],
    queryFn: async () =>
      (await api.get<IngredientList>("/admin/ingredients")).data,
  });
  return (
    <div className="admin-content">
      <h1>Nhập nguyên liệu</h1>
      {data && (
        <div className="stat-grid import-summary">
          <div className="stat-card">
            <span>Số nguyên liệu</span>
            <strong>{data.summary.total}</strong>
          </div>
          <div className="stat-card">
            <span>Phiếu nhập tháng này</span>
            <strong>{data.summary.month_imports}</strong>
          </div>
          <div className="stat-card">
            <span>Chi phí nhập tháng này</span>
            <strong>{money(data.summary.month_cost)}</strong>
          </div>
        </div>
      )}
      <div className="tabs">
        <button
          className={!catalog ? "selected" : ""}
          onClick={() => catalog && setParams({})}
        >
          Phiếu nhập
        </button>
        <button
          className={catalog ? "selected" : ""}
          onClick={() => !catalog && setParams({ tab: "catalog" })}
        >
          Danh mục nguyên liệu
        </button>
      </div>
      {catalog ? <Ingredients /> : <Imports />}
    </div>
  );
}

function Ingredients() {
  const client = useQueryClient();
  const [search, setSearch] = useListParams().filter("search");
  const [edit, setEdit] = useState<Ingredient | null | undefined>();
  const [busy, setBusy] = useState(false);
  const { data, isPending } = useQuery({
    queryKey: ["admin", "ingredients", "list", search],
    queryFn: async () =>
      (
        await api.get<IngredientList>("/admin/ingredients", {
          params: { search: search || undefined },
        })
      ).data,
  });
  const refresh = () =>
    void client.invalidateQueries({ queryKey: ["admin", "ingredients"] });
  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    try {
      const f = new FormData(e.currentTarget);
      await api.request({
        method: edit ? "put" : "post",
        url: "/admin/ingredients" + (edit ? "/" + edit.id : ""),
        data: {
          name: f.get("name"),
          unit: f.get("unit"),
          active: f.get("active") === "on",
        },
      });
      setEdit(undefined);
      refresh();
      toast.success("Đã lưu nguyên liệu");
    } catch (e) {
      toast.error(message(e));
    } finally {
      setBusy(false);
    }
  }
  async function remove(i: Ingredient) {
    if (
      !confirm(
        "Xóa " +
          i.name +
          "? Nếu đã có phiếu nhập, nguyên liệu chỉ chuyển sang ngừng dùng để giữ lịch sử.",
      )
    )
      return;
    try {
      await api.delete("/admin/ingredients/" + i.id);
      refresh();
    } catch (e) {
      toast.error(message(e));
    }
  }
  return (
    <>
      <div className="section-title">
        <div className="button-row">
          <input
            placeholder="Tìm nguyên liệu…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <button className="btn" onClick={() => setEdit(null)}>
          <Plus size={18} /> Thêm nguyên liệu
        </button>
      </div>
      {isPending ? (
        <Loading />
      ) : data?.data.length ? (
        <div className="panel table-wrap">
          <table>
            <thead>
              <tr>
                <th>Nguyên liệu</th>
                <th>Đơn vị</th>
                <th>Trạng thái</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {data.data.map((i) => (
                <tr key={i.id}>
                  <td>{i.name}</td>
                  <td>{i.unit}</td>
                  <td>
                    <span
                      className={
                        "badge " + (i.active ? "completed" : "cancelled")
                      }
                    >
                      {i.active ? "Đang dùng" : "Ngừng dùng"}
                    </span>
                  </td>
                  <td>
                    <button onClick={() => setEdit(i)}>Sửa</button>{" "}
                    <button className="danger" onClick={() => remove(i)}>
                      Xóa
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <Empty>Chưa có nguyên liệu phù hợp.</Empty>
      )}
      {edit !== undefined && data && (
        <Modal
          title={edit ? "Sửa nguyên liệu" : "Thêm nguyên liệu"}
          onClose={() => setEdit(undefined)}
        >
          <form className="form-grid" onSubmit={save}>
            <label>
              Tên nguyên liệu
              <input
                name="name"
                required
                maxLength={100}
                defaultValue={edit?.name}
              />
            </label>
            <label>
              Đơn vị
              <select name="unit" defaultValue={edit?.unit ?? "kg"}>
                {data.units.map((u) => (
                  <option key={u}>{u}</option>
                ))}
              </select>
            </label>
            <label className="check">
              <input
                name="active"
                type="checkbox"
                defaultChecked={edit?.active ?? true}
              />{" "}
              Đang dùng
            </label>
            <button className="btn" disabled={busy}>
              Lưu nguyên liệu
            </button>
          </form>
        </Modal>
      )}
    </>
  );
}

interface Row {
  key: number;
  ingredient_id: string;
  quantity: string;
  unit_price: string;
}
const emptyRow = (): Row => ({
  key: Math.random(),
  ingredient_id: "",
  quantity: "",
  unit_price: "",
});

function Imports() {
  const client = useQueryClient();
  const { page, setPage, filter } = useListParams();
  const [search, setSearch] = filter("search");
  const [creating, setCreating] = useState(false);
  const [detail, setDetail] = useState<IngredientImport | null>(null);
  const [rows, setRows] = useState<Row[]>([emptyRow()]);
  const [busy, setBusy] = useState(false);
  const { data, isPending } = useQuery({
    queryKey: ["admin", "ingredient-imports", page, search],
    queryFn: async () =>
      (
        await api.get<Page<IngredientImport>>("/admin/ingredient-imports", {
          params: { page, search: search || undefined },
        })
      ).data,
  });
  const ingredients = useQuery({
    queryKey: ["admin", "ingredients", "summary"],
    queryFn: async () =>
      (await api.get<IngredientList>("/admin/ingredients")).data,
    enabled: creating,
  });
  const usable = ingredients.data?.data.filter((i) => i.active) || [];
  const lineTotal = (r: Row) =>
    Math.round(Number(r.quantity || 0) * Number(r.unit_price || 0));
  const total = rows.reduce((n, r) => n + lineTotal(r), 0);
  function change(key: number, patch: Partial<Row>) {
    setRows((all) => all.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  }
  function open() {
    setRows([emptyRow()]);
    setCreating(true);
  }
  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    try {
      const f = new FormData(e.currentTarget);
      await api.post("/admin/ingredient-imports", {
        supplier: f.get("supplier") || null,
        imported_at: f.get("imported_at") || null,
        note: f.get("note") || null,
        items: rows.map((r) => ({
          ingredient_id: Number(r.ingredient_id),
          quantity: Number(r.quantity),
          unit_price: Number(r.unit_price),
        })),
      });
      setCreating(false);
      void client.invalidateQueries({ queryKey: ["admin", "ingredients"] });
      void client.invalidateQueries({
        queryKey: ["admin", "ingredient-imports"],
      });
      setSearch("");
      toast.success("Đã lưu phiếu nhập nguyên liệu");
    } catch (e) {
      toast.error(message(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <div className="section-title">
        <input
          placeholder="Tìm mã phiếu, nhà cung cấp…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <button className="btn" onClick={open}>
          <Plus size={18} /> Tạo phiếu nhập
        </button>
      </div>
      {isPending ? (
        <Loading />
      ) : data?.data.length ? (
        <section className="panel table-wrap">
          <table>
            <thead>
              <tr>
                <th>Mã phiếu</th>
                <th>Ngày nhập</th>
                <th>Nhà cung cấp</th>
                <th>Nguyên liệu</th>
                <th>Tổng tiền</th>
                <th>Người nhập</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {data.data.map((p) => (
                <tr key={p.id}>
                  <td>{p.code}</td>
                  <td>
                    {new Date(p.imported_at).toLocaleDateString("vi-VN", {
                      timeZone: "Asia/Ho_Chi_Minh",
                    })}
                  </td>
                  <td>{p.supplier || "–"}</td>
                  <td>{p.items.map((i) => i.ingredient.name).join(", ")}</td>
                  <td>{money(p.total)}</td>
                  <td>{p.user?.name || "–"}</td>
                  <td>
                    <button onClick={() => setDetail(p)}>Xem</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <Pager page={page} last={data.last_page || 1} onChange={setPage} />
        </section>
      ) : (
        <Empty>Chưa có phiếu nhập.</Empty>
      )}
      {creating && (
        <Modal title="Tạo phiếu nhập" onClose={() => setCreating(false)}>
          {ingredients.isPending ? (
            <Loading />
          ) : ingredients.isError ? (
            <Empty>
              Không tải được danh mục.{" "}
              <button onClick={() => ingredients.refetch()}>Thử lại</button>
            </Empty>
          ) : !usable.length ? (
            <Empty>
              Hãy{" "}
              <Link className="text-link" to="?tab=catalog">
                thêm nguyên liệu
              </Link>{" "}
              trước khi lập phiếu.
            </Empty>
          ) : (
            <form className="form-grid import-form" onSubmit={save}>
              <label>
                Nhà cung cấp
                <input name="supplier" maxLength={150} />
              </label>
              <label>
                Ngày nhập
                <input
                  name="imported_at"
                  type="date"
                  max={today()}
                  defaultValue={today()}
                />
              </label>
              <div className="import-rows">
                <div className="import-row import-head">
                  <span>Nguyên liệu</span>
                  <span>Số lượng</span>
                  <span>Đơn giá (đ)</span>
                  <span>Thành tiền</span>
                  <span />
                </div>
                {rows.map((r) => {
                  const unit = usable.find(
                    (i) => String(i.id) === r.ingredient_id,
                  )?.unit;
                  return (
                    <div className="import-row" key={r.key}>
                      <select
                        required
                        aria-label="Nguyên liệu"
                        value={r.ingredient_id}
                        onChange={(e) =>
                          change(r.key, { ingredient_id: e.target.value })
                        }
                      >
                        <option value="">Chọn…</option>
                        {usable.map((i) => (
                          <option
                            key={i.id}
                            value={i.id}
                            disabled={rows.some(
                              (o) =>
                                o.key !== r.key &&
                                o.ingredient_id === String(i.id),
                            )}
                          >
                            {i.name} ({i.unit})
                          </option>
                        ))}
                      </select>
                      <input
                        required
                        aria-label="Số lượng"
                        type="number"
                        min={0.01}
                        step="0.01"
                        placeholder={unit || "Số lượng"}
                        value={r.quantity}
                        onChange={(e) =>
                          change(r.key, { quantity: e.target.value })
                        }
                      />
                      <input
                        required
                        aria-label="Đơn giá"
                        type="number"
                        min={0}
                        step={1}
                        placeholder={unit ? "đ/" + unit : "Đơn giá"}
                        value={r.unit_price}
                        onChange={(e) =>
                          change(r.key, { unit_price: e.target.value })
                        }
                      />
                      <strong>{money(lineTotal(r))}</strong>
                      <button
                        type="button"
                        aria-label="Bỏ dòng"
                        disabled={rows.length === 1}
                        onClick={() =>
                          setRows((all) => all.filter((o) => o.key !== r.key))
                        }
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                  );
                })}
                <button
                  type="button"
                  className="btn light"
                  disabled={rows.length >= Math.min(50, usable.length)}
                  onClick={() => setRows((all) => [...all, emptyRow()])}
                >
                  <Plus size={16} /> Thêm dòng
                </button>
              </div>
              <label>
                Ghi chú
                <textarea name="note" maxLength={1000} rows={2} />
              </label>
              <div className="row-between">
                <span>Tổng tiền</span>
                <strong>{money(total)}</strong>
              </div>
              <button className="btn" disabled={busy}>
                Lưu phiếu nhập
              </button>
            </form>
          )}
        </Modal>
      )}
      {detail && (
        <Modal
          title={"Phiếu nhập " + detail.code}
          onClose={() => setDetail(null)}
        >
          <p>
            {new Date(detail.imported_at).toLocaleDateString("vi-VN", {
              timeZone: "Asia/Ho_Chi_Minh",
            })}{" "}
            · {detail.supplier || "Không ghi nhà cung cấp"} · Người nhập:{" "}
            {detail.user?.name || "–"}
          </p>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Nguyên liệu</th>
                  <th>Số lượng</th>
                  <th>Đơn giá</th>
                  <th>Thành tiền</th>
                </tr>
              </thead>
              <tbody>
                {detail.items.map((i) => (
                  <tr key={i.id}>
                    <td>{i.ingredient.name}</td>
                    <td>
                      {amount(i.quantity)} {i.ingredient.unit}
                    </td>
                    <td>{money(i.unit_price)}</td>
                    <td>{money(i.amount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {detail.note && <p className="muted">{detail.note}</p>}
          <div className="row-between">
            <span>Tổng tiền</span>
            <strong>{money(detail.total)}</strong>
          </div>
        </Modal>
      )}
    </>
  );
}
