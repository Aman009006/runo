import React, { useEffect, useState } from "react";

export const STOCK_BRANCHES = [
  { id: "bishkek", name: "Бишкек" },
  { id: "dordoy", name: "Дордой" },
  { id: "osh", name: "Ош" },
];

const money = (v) => `${Math.round(v).toLocaleString("ru-RU")} сом`;
const num = (v) => v.toLocaleString("ru-RU");

function extractProducts(data) {
  const list = [data, data?.products, data?.rows, data?.data, data?.data?.rows].find(Array.isArray);
  if (!list) throw new Error("Сервер вернул список товаров в неизвестном формате");
  return list;
}

// Комплекты не считаем: их наволочки, простыни и пододеяльники уже учтены как отдельные товары
const isBundle = (p) => (p.type || p.meta?.type) === "bundle";

export function sumStock(items) {
  return items.reduce(
    (acc, item) => {
      acc.quantity += item.quantity;
      acc.amount += item.amount;
      return acc;
    },
    { quantity: 0, amount: 0 }
  );
}

// Остатки всех филиалов одним запросом: только товары в наличии, сумма = количество × цена продажи
export function useBranchStock(apiBase, reloadKey) {
  const [state, setState] = useState({ items: [], bundles: [], errors: [], loading: true });

  useEffect(() => {
    let cancelled = false;
    setState((prev) => ({ ...prev, loading: true }));

    (async () => {
      try {
        const response = await fetch(`${apiBase}/api/moysklad/products/all-branches`, {
          credentials: "include",
        });
        const data = await response.json().catch(() => null);
        if (!response.ok || !data?.success) {
          throw new Error(data?.message || `Ошибка ${response.status}`);
        }

        const errors = [];
        const bundles = []; // id филиала на каждый пропущенный комплект
        const items = data.branches.flatMap((branch) => {
          if (branch.error) {
            errors.push(`${branch.name}: ${branch.error}`);
            return [];
          }
          return extractProducts(branch.data)
            .filter((p) => Number(p.stock) > 0)
            .filter((p) => {
              if (!isBundle(p)) return true;
              bundles.push(branch.id);
              return false;
            })
            .map((p) => ({
              key: `${branch.id}:${p.id}`,
              branchId: branch.id,
              branchName: branch.name,
              name: p.name || "Без названия",
              article: p.article || p.code || "",
              quantity: Number(p.stock),
              price: Number(p.price) || 0,
              amount: Number(p.stock) * (Number(p.price) || 0),
            }));
        });

        if (!cancelled) setState({ items, bundles, errors, loading: false });
      } catch (error) {
        if (!cancelled) setState({ items: [], bundles: [], errors: [error.message], loading: false });
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [apiBase, reloadKey]);

  return state;
}

export default function StockModal({ items, bundles = [], errors, loading, initialBranch = "all", onClose }) {
  const [branchId, setBranchId] = useState(initialBranch);
  const [search, setSearch] = useState("");

  useEffect(() => {
    const onKey = (event) => event.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const q = search.trim().toLowerCase();
  const visible = items
    .filter((p) => branchId === "all" || p.branchId === branchId)
    .filter((p) => !q || `${p.name} ${p.article}`.toLowerCase().includes(q))
    .sort((a, b) => b.amount - a.amount);
  const total = sumStock(visible);
  const skipped = bundles.filter((id) => branchId === "all" || id === branchId).length;

  const control = { height: 36, borderRadius: 8, border: "1px solid #cbd5e1", padding: "0 10px" };
  const cell = { padding: "8px 10px", borderBottom: "1px solid #e2e8f0", textAlign: "left" };
  const right = { ...cell, textAlign: "right", whiteSpace: "nowrap" };

  return (
    <div
      onClick={onClose}
      style={{
        position: "fixed", inset: 0, zIndex: 100, background: "rgba(15,23,42,.6)",
        display: "flex", alignItems: "center", justifyContent: "center", padding: 12,
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Остатки по филиалам"
        onClick={(event) => event.stopPropagation()}
        style={{
          width: "100%", maxWidth: 900, maxHeight: "90vh", background: "#fff",
          color: "#0f172a", borderRadius: 16, display: "flex", flexDirection: "column",
        }}
      >
        <div style={{ padding: 16, borderBottom: "1px solid #e2e8f0" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <h2 style={{ margin: 0, fontSize: 20 }}>Остатки</h2>
            <button type="button" onClick={onClose} aria-label="Закрыть" style={{ ...control, cursor: "pointer" }}>
              ✕
            </button>
          </div>

          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", margin: "12px 0" }}>
            <select value={branchId} onChange={(e) => setBranchId(e.target.value)} style={control}>
              <option value="all">Все филиалы</option>
              {STOCK_BRANCHES.map((b) => (
                <option key={b.id} value={b.id}>{b.name}</option>
              ))}
            </select>
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Поиск по названию или артикулу"
              style={{ ...control, flex: 1, minWidth: 180 }}
            />
          </div>

          <div style={{ display: "flex", gap: 20, flexWrap: "wrap" }}>
            <span>Позиций: <strong>{num(visible.length)}</strong></span>
            <span>Количество: <strong>{num(total.quantity)} шт.</strong></span>
            <span>На сумму: <strong>{money(total.amount)}</strong></span>
          </div>

          <div style={{ marginTop: 8, fontSize: 12, color: "#64748b" }}>
            Комплекты не учитываются. Пропущено позиций: {num(skipped)}
          </div>

          {errors.map((message) => (
            <div key={message} role="alert" style={{ marginTop: 8, color: "#b91c1c" }}>{message}</div>
          ))}
        </div>

        <div style={{ overflow: "auto", padding: "0 16px 16px" }}>
          {loading ? (
            <p>Загрузка остатков...</p>
          ) : visible.length === 0 ? (
            <p>Товары не найдены</p>
          ) : (
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
              <thead>
                <tr>
                  <th style={cell}>Товар</th>
                  <th style={cell}>Артикул</th>
                  {branchId === "all" && <th style={cell}>Филиал</th>}
                  <th style={right}>Кол-во</th>
                  <th style={right}>Цена</th>
                  <th style={right}>Сумма</th>
                </tr>
              </thead>
              <tbody>
                {visible.map((p) => (
                  <tr key={p.key}>
                    <td style={cell}>{p.name}</td>
                    <td style={cell}>{p.article || "—"}</td>
                    {branchId === "all" && <td style={cell}>{p.branchName}</td>}
                    <td style={right}>{num(p.quantity)}</td>
                    <td style={right}>{money(p.price)}</td>
                    <td style={right}>{money(p.amount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}
