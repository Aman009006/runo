import React, { useCallback, useEffect, useMemo, useState } from "react";
import API_URL from "./config.js";
import "./StatisticForAdmin.css";
import StockModal, { STOCK_BRANCHES, sumStock, useBranchStock } from "./StockModal.jsx";

const BRANCHES = [
  { id: "all", name: "Все филиалы", color: "#64748b" },
  { id: "bishkek", name: "Бишкек", color: "#3B82F6" },
  { id: "dordoy", name: "Дордой", color: "#A855F7" },
  { id: "osh", name: "Ош", color: "#F59E0B" },
];

const COLORS = ["#3B82F6", "#A855F7", "#F59E0B", "#10B981", "#EC4899", "#06B6D4"];

function formatDateInput(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function getCurrentMonthRange() {
  const now = new Date();

  return {
    from: formatDateInput(new Date(now.getFullYear(), now.getMonth(), 1)),
    to: formatDateInput(now),
  };
}

function money(value) {
  return `${Math.round(Number(value) || 0).toLocaleString("ru-RU")} сом`;
}

function number(value) {
  return (Number(value) || 0).toLocaleString("ru-RU");
}

function percent(value, total) {
  if (!total) return 0;
  return Math.round((value / total) * 100);
}

function sumReports(reports, field) {
  return reports.reduce(
    (sum, report) => sum + (Number(report[field]) || 0),
    0
  );
}

function mergeProducts(reports) {
  const map = new Map();

  for (const report of reports) {
    for (const product of report.products || []) {
      const key = String(product.id || product.name);
      const existing = map.get(key) || {
        id: key,
        name: product.name || "Без названия",
        article: product.article || "",
        quantity: 0,
        amount: 0,
      };

      existing.quantity += Number(product.quantity) || 0;
      existing.amount += Number(product.amount) || 0;

      map.set(key, existing);
    }
  }

  return [...map.values()].sort((a, b) => b.quantity - a.quantity);
}


function mergeSellers(reports) {
  const map = new Map();

  for (const report of reports) {
    for (const seller of report.sellers || []) {
      const sellerName = seller.name || seller.id || "Не указан";
      const key = `${report.branch}:${sellerName}`;

      const existing = map.get(key) || {
        name: sellerName,
        branchName: report.branchName,
        salesCount: 0,
        amount: 0,
      };

      existing.salesCount += Number(seller.salesCount) || 0;
      existing.amount += Number(seller.amount) || 0;

      map.set(key, existing);
    }
  }

  return [...map.values()].sort((a, b) => b.amount - a.amount);
}

function mergeTrend(reports) {
  const map = new Map();

  for (const report of reports) {
    for (const item of report.trend || []) {
      map.set(
        item.date,
        (map.get(item.date) || 0) + (Number(item.amount) || 0)
      );
    }
  }

  return [...map.entries()]
    .map(([date, amount]) => ({ date, amount }))
    .sort((a, b) => a.date.localeCompare(b.date));
}

/* ---------- Иконки (только оформление) ---------- */

const ICON_PATHS = {
  sales: "M3 17l5-5 4 4 8-9M15 7h5v5",
  box: "M21 8l-9-5-9 5v8l9 5 9-5V8zM3 8l9 5 9-5M12 13v8",
  expenses: "M12 3v18M17 7.5c0-1.7-2.2-3-5-3s-5 1.3-5 3 2.2 3 5 3 5 1.3 5 3-2.2 3-5 3-5-1.3-5-3",
  profit: "M4 20V10M10 20V4M16 20v-7M22 20H2",
  incoming: "M12 4v12m0 0l-5-5m5 5l5-5M4 20h16",
  returns: "M9 14L4 9l5-5M4 9h10a6 6 0 010 12h-3",
  stock: "M3 9l9-6 9 6v11a1 1 0 01-1 1H4a1 1 0 01-1-1V9zM9 21V12h6v9",
  cash: "M3 7h18v10H3zM12 14a2 2 0 100-4 2 2 0 000 4zM6 10v.01M18 14v.01",
  refresh: "M20 11a8 8 0 00-14.9-3M4 4v4h4M4 13a8 8 0 0014.9 3M20 20v-4h-4",
  trophy: "M8 21h8M12 17v4M7 4h10v5a5 5 0 01-10 0V4zM7 6H4v1a3 3 0 003 3M17 6h3v1a3 3 0 01-3 3",
  fire: "M12 3c1 4 5 5 5 10a5 5 0 01-10 0c0-2 1-3 2-4 0 2 1 3 2 3 0-3-1-5 1-9z",
  chart: "M3 3v18h18M7 15l4-4 3 3 5-6",
};

function Icon({ name }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width="18"
      height="18"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={ICON_PATHS[name]} />
    </svg>
  );
}

function DonutChart({ items = [], total = 0, centerValue, centerLabel }) {
  const validItems = items.filter((item) => Number(item.value) > 0);
  const sum = validItems.reduce(
    (result, item) => result + Number(item.value),
    0
  );

  let offset = 0;

  const segments = validItems.map((item, index) => {
    const value = Number(item.value);
    const length = sum ? (value / sum) * 100 : 0;
    const segment = {
      ...item,
      color: item.color || COLORS[index % COLORS.length],
      length,
      offset,
    };

    offset += length;
    return segment;
  });

  return (
    <div className="stat-donut-layout">
      <div className="stat-donut">
        <svg viewBox="0 0 120 120" role="img" aria-label="Круговая диаграмма">
          <circle
            cx="60"
            cy="60"
            r="43"
            fill="none"
            stroke="#eef1f6"
            strokeWidth="14"
          />

          {segments.map((segment, index) => (
            <circle
              key={`${segment.label}-${index}`}
              cx="60"
              cy="60"
              r="43"
              fill="none"
              stroke={segment.color}
              strokeWidth="14"
              strokeDasharray={`${segment.length} ${100 - segment.length}`}
              strokeDashoffset={-segment.offset}
              pathLength="100"
              transform="rotate(-90 60 60)"
              strokeLinecap="butt"
            />
          ))}
        </svg>

        <div className="stat-donut-center">
          <strong>{centerValue ?? number(total)}</strong>
          <span>{centerLabel || "сом"}</span>
        </div>
      </div>

      <div className="stat-donut-legend">
        {validItems.length ? (
          validItems.map((item, index) => (
            <div className="stat-legend-row" key={`${item.label}-${index}`}>
              <span
                className="stat-legend-dot"
                style={{ backgroundColor: item.color || COLORS[index % COLORS.length] }}
              />
              <span className="stat-legend-name">{item.label}</span>
              <small>{percent(Number(item.value), sum)}%</small>
              <strong>{item.displayValue ?? number(item.value)}</strong>
            </div>
          ))
        ) : (
          <div className="stat-empty-small">Нет данных за период</div>
        )}
      </div>
    </div>
  );
}

function MetricCard({ title, value, subtitle, icon, tone = "blue", children, className = "", onClick }) {
  return (
    <section
      className={`stat-card stat-metric stat-tone-${tone} ${className}`}
      onClick={onClick}
      onKeyDown={onClick && ((event) => (event.key === "Enter" || event.key === " ") && (event.preventDefault(), onClick()))}
      role={onClick ? "button" : undefined}
      tabIndex={onClick ? 0 : undefined}
      style={onClick ? { cursor: "pointer" } : undefined}
    >
      <div className="stat-card-heading">
        <div className="stat-card-title">
          {icon && (
            <span className="stat-icon">
              <Icon name={icon} />
            </span>
          )}
          <h3>{title}</h3>
        </div>
      </div>
      <div className="stat-card-main-value">{value}</div>
      {subtitle && <div className="stat-card-subtitle">{subtitle}</div>}
      {children}
    </section>
  );
}

function TrendChart({ items }) {
  const maxValue = Math.max(1, ...items.map((item) => item.amount));

  if (!items.length) {
    return <div className="stat-empty">Нет продаж за выбранный период</div>;
  }

  const dense = items.length > 14;

  return (
    <div className={`stat-trend ${dense ? "stat-trend-dense" : ""}`}>
      {items.map((item) => (
        <div className="stat-trend-column" key={item.date} title={`${item.date}: ${money(item.amount)}`}>
          <div className="stat-trend-value">{number(item.amount)}</div>
          <div className="stat-trend-bar-wrap">
            <div
              className="stat-trend-bar"
              style={{
                height: `${Math.max(3, (item.amount / maxValue) * 100)}%`,
              }}
            />
          </div>
          <span>{item.date.slice(5)}</span>
        </div>
      ))}
    </div>
  );
}

export default function StatisticForAdmin() {
  const initialRange = useMemo(() => getCurrentMonthRange(), []);

  const [dateFrom, setDateFrom] = useState(initialRange.from);
  const [dateTo, setDateTo] = useState(initialRange.to);
  const [selectedBranch, setSelectedBranch] = useState("all");
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);

  const apiBase = String(API_URL || "").replace(/\/+$/, "");

  const requestToken = useCallback(async () => {
    const password = window.prompt("Введите пароль администратора статистики");

    if (!password) {
      throw new Error("Для просмотра статистики требуется пароль.");
    }

    const response = await fetch(`${apiBase}/api/admin-statistics/auth`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ password }),
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok || !data.token) {
      throw new Error(data.message || "Не удалось авторизоваться.");
    }

    sessionStorage.setItem("adminStatsToken", data.token);
    return data.token;
  }, [apiBase]);

  const fetchReport = useCallback(async () => {
    if (!dateFrom || !dateTo) {
      setError("Укажи обе даты.");
      return;
    }

    if (dateFrom > dateTo) {
      setError("Дата «От» не может быть позже даты «До».");
      return;
    }

    setLoading(true);
    setError("");

    try {
      let token = sessionStorage.getItem("adminStatsToken");

      if (!token) {
        token = await requestToken();
      }

      const query = new URLSearchParams({
        from: dateFrom,
        to: dateTo,
        branch: selectedBranch,
      });

      let response = await fetch(
        `${apiBase}/api/admin-statistics/?${query.toString()}`,
        {
          headers: {
            "x-admin-stats-token": token,
          },
        }
      );

      if (response.status === 401) {
        sessionStorage.removeItem("adminStatsToken");
        token = await requestToken();

        response = await fetch(
          `${apiBase}/api/admin-statistics/?${query.toString()}`,
          {
            headers: {
              "x-admin-stats-token": token,
            },
          }
        );
      }

      const data = await response.json().catch(() => ({}));

      if (!response.ok || !data.success) {
        throw new Error(data.message || "Не удалось загрузить статистику.");
      }
      console.log("report", data);

      setReport(data);
    } catch (err) {
      setError(err.message || "Ошибка загрузки статистики.");
    } finally {
      setLoading(false);
    }
  }, [
    apiBase,
    dateFrom,
    dateTo,
    selectedBranch,
    requestToken,
  ]);

  useEffect(() => {
    fetchReport();
  }, [fetchReport, reloadKey]);

  const branches = report?.selectedBranches || [];
  const summary = report?.summary || {};

  const products = useMemo(() => mergeProducts(branches), [branches]);
  const sellers = useMemo(() => mergeSellers(branches), [branches]);
  const trend = useMemo(() => mergeTrend(branches), [branches]);

  const branchSales = branches.map((branch) => ({
    label: branch.branchName,
    value: Number(branch.revenue) || 0,
    color: BRANCHES.find((item) => item.id === branch.branch)?.color,
    displayValue: money(branch.revenue),
  }));

  const branchProducts = branches.map((branch) => ({
    label: branch.branchName,
    value: Number(branch.soldQuantity) || 0,
    color: BRANCHES.find((item) => item.id === branch.branch)?.color,
  }));

  const branchExpenses = branches.map((branch) => ({
    label: branch.branchName,
    value: Number(branch.expenses) || 0,
    color: BRANCHES.find((item) => item.id === branch.branch)?.color,
    displayValue: money(branch.expenses),
  }));

  const branchIncoming = branches.map((branch) => ({
    label: branch.branchName,
    value: Number(branch.incomingTotal) || 0,
    color: BRANCHES.find((item) => item.id === branch.branch)?.color,
    displayValue: money(branch.incomingTotal),
  }));

  const branchReturns = branches.map((branch) => ({
    label: branch.branchName,
    value: Number(branch.returns) || 0,
    color: BRANCHES.find((item) => item.id === branch.branch)?.color,
    displayValue: money(branch.returns),
  }));

  const stock = useBranchStock(apiBase, reloadKey);
  const [isStockOpen, setIsStockOpen] = useState(false);
  const shownStockBranches = STOCK_BRANCHES.filter(
    (branch) => selectedBranch === "all" || branch.id === selectedBranch
  );
  const stockTotal = sumStock(
    stock.items.filter((item) => selectedBranch === "all" || item.branchId === selectedBranch)
  );
  const hasStock = !stock.loading && stock.errors.length === 0;

  const maxSellerAmount = Math.max(1, ...sellers.map((s) => s.amount));
  const visibleProducts = products;
  const maxProductQty = Math.max(1, ...visibleProducts.map((p) => p.quantity));

  return (
    <main className="admin-statistics">
      <header className="stat-page-header">
        <div className="stat-page-title">
          <span className="stat-page-title-icon">
            <Icon name="chart" />
          </span>
          <div>
            <h1>Статистика</h1>
            <p>Аналитика продаж и работы филиалов</p>
          </div>
        </div>

        <button
          type="button"
          className={`stat-refresh-button ${loading ? "is-loading" : ""}`}
          onClick={() => setReloadKey((value) => value + 1)}
          disabled={loading}
        >
          <Icon name="refresh" />
          <span>{loading ? "Загрузка..." : "Обновить"}</span>
        </button>
      </header>

      <section className="stat-filters">
        <label>
          <span>От</span>
          <input
            type="date"
            value={dateFrom}
            max={dateTo || undefined}
            onChange={(event) => setDateFrom(event.target.value)}
          />
        </label>

        <label>
          <span>До</span>
          <input
            type="date"
            value={dateTo}
            min={dateFrom || undefined}
            onChange={(event) => setDateTo(event.target.value)}
          />
        </label>

        <label className="stat-branch-filter">
          <span>Филиал</span>
          <select
            value={selectedBranch}
            onChange={(event) => setSelectedBranch(event.target.value)}
          >
            {BRANCHES.map((branch) => (
              <option key={branch.id} value={branch.id}>
                {branch.name}
              </option>
            ))}
          </select>
        </label>
      </section>

      {error && (
        <div className="stat-error" role="alert">
          <span>{error}</span>
          <button type="button" onClick={() => setReloadKey((value) => value + 1)}>
            Повторить
          </button>
        </div>
      )}

      {loading && !report ? (
        <div className="stat-loading">
          <span className="stat-spinner" />
          Загружаем реальные данные...
        </div>
      ) : (
        <div className={loading ? "stat-content is-refreshing" : "stat-content"}>
          <section className="stat-summary-grid">
            <MetricCard
              title="Продажи"
              icon="sales"
              tone="blue"
              value={money(summary.revenue)}
              subtitle={`${number(summary.salesCount)} продаж`}
            >
              <DonutChart items={branchSales} total={summary.revenue} />
            </MetricCard>

            <MetricCard
              title="Проданные товары"
              icon="box"
              tone="purple"
              value={number(summary.soldQuantity)}
              subtitle={money(summary.soldProductsAmount)}
            >
              <DonutChart
                items={branchProducts}
                total={summary.soldQuantity}
                centerValue={number(summary.soldQuantity)}
                centerLabel="шт."
              />
            </MetricCard>

            <MetricCard
              title="Расходы"
              icon="expenses"
              tone="amber"
              value={money(summary.expenses)}
            >
              <DonutChart items={branchExpenses} total={summary.expenses} />
            </MetricCard>

            <MetricCard
              title="Прибыль"
              icon="profit"
              tone="green"
              value={money(summary.afterReturnsAndExpenses)}
              subtitle="Продажи − расходы"
              className="stat-profit-card"
            >
              <div className="stat-profit-note">
                Возвраты и себестоимость не вычитаются.
              </div>
            </MetricCard>

            <MetricCard
              title="Поступления"
              icon="incoming"
              tone="cyan"
              value={money(summary.incomingTotal)}
              subtitle={`${number(summary.incomingCount)} записей`}
            >
              <DonutChart items={branchIncoming} total={summary.incomingTotal} />
            </MetricCard>

            <MetricCard
              title="Возвраты"
              icon="returns"
              tone="rose"
              value={money(summary.returns)}
              subtitle={`${number(summary.returnsCount)} записей`}
            >
              <DonutChart items={branchReturns} total={summary.returns} />
            </MetricCard>

            <MetricCard
              title="Остатки"
              icon="stock"
              tone="slate"
              value={hasStock ? money(stockTotal.amount) : "—"}
              subtitle={
                stock.loading
                  ? "Загрузка..."
                  : hasStock
                    ? `${number(stockTotal.quantity)} шт. · нажми, чтобы открыть`
                    : "Ошибка загрузки · нажми, чтобы открыть"
              }
              onClick={() => setIsStockOpen(true)}
            >
              {hasStock && (
                <div className="stat-donut-legend">
                  {shownStockBranches.map((branch) => {
                    const total = sumStock(stock.items.filter((item) => item.branchId === branch.id));
                    return (
                      <div
                        key={branch.id}
                        style={{ display: "flex", flexWrap: "wrap", gap: 8, padding: "6px 0" }}
                      >
                        <span style={{ flex: 1 }}>{branch.name}</span>
                        <small>{number(total.quantity)} шт.</small>
                        <strong>{money(total.amount)}</strong>
                      </div>
                    );
                  })}
                </div>
              )}
            </MetricCard>

            <MetricCard
              title="Касса"
              icon="cash"
              tone="teal"
              value={money(summary.currentCashBalance)}
              subtitle={`Движение за период: ${money(summary.cashFlow)}`}
            />
          </section>

          <section className="stat-details-grid">
            <div className="stat-card stat-trend-card">
              <div className="stat-card-heading">
                <div className="stat-card-title">
                  <span className="stat-icon stat-icon-blue">
                    <Icon name="chart" />
                  </span>
                  <h3>Динамика продаж</h3>
                </div>
                <span className="stat-card-hint">По дням, сом</span>
              </div>
              <TrendChart items={trend} />
            </div>

            <div className="stat-card">
              <div className="stat-card-heading">
                <div className="stat-card-title">
                  <span className="stat-icon stat-icon-amber">
                    <Icon name="trophy" />
                  </span>
                  <h3>Топ продавцов</h3>
                </div>
                <span className="stat-card-hint">По сумме продаж</span>
              </div>

              {sellers.length ? (
                <div className="stat-table-wrap">
                  <table className="stat-table">
                    <thead>
                      <tr>
                        <th>Продавец</th>
                        <th>Филиал</th>
                        <th>Продажи</th>
                        <th>Сумма</th>
                      </tr>
                    </thead>
                    <tbody>
                      {sellers.map((seller, index) => (
                        <tr key={`${seller.name}-${seller.branchName}-${index}`}>
                          <td>
                            <div className="stat-name-cell">
                              <span className={`stat-rank stat-rank-${index < 3 ? index + 1 : "n"}`}>
                                {index + 1}
                              </span>
                              <div className="stat-name-block">
                                <span className="stat-name-text">{seller.name}</span>
                                <div className="stat-share">
                                  <div
                                    className="stat-share-bar"
                                    style={{ width: `${Math.max(2, (seller.amount / maxSellerAmount) * 100)}%` }}
                                  />
                                </div>
                              </div>
                            </div>
                          </td>
                          <td>
                            <span className="stat-pill">{seller.branchName}</span>
                          </td>
                          <td>{number(seller.salesCount)}</td>
                          <td className="stat-amount">{money(seller.amount)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="stat-empty">Нет данных о продавцах за период</div>
              )}
            </div>

            <div className="stat-card">
              <div className="stat-card-heading">
                <div className="stat-card-title">
                  <span className="stat-icon stat-icon-purple">
                    <Icon name="fire" />
                  </span>
                  <h3>Популярные товары</h3>
                </div>
                <span className="stat-card-hint">По количеству проданных единиц</span>
              </div>

              {products.length ? (
                <div className="stat-table-wrap">
                  <table className="stat-table">
                    <thead>
                      <tr>
                        <th>Товар</th>
                        <th>Артикул</th>
                        <th>Кол-во</th>
                        <th>Сумма</th>
                      </tr>
                    </thead>
                    <tbody>
                      {visibleProducts.map((product, index) => (
                        <tr key={product.id}>
                          <td>
                            <div className="stat-name-cell">
                              <span className={`stat-rank stat-rank-${index < 3 ? index + 1 : "n"}`}>
                                {index + 1}
                              </span>
                              <div className="stat-name-block">
                                <span className="stat-name-text">{product.name}</span>
                                <div className="stat-share">
                                  <div
                                    className="stat-share-bar stat-share-bar-purple"
                                    style={{ width: `${Math.max(2, (product.quantity / maxProductQty) * 100)}%` }}
                                  />
                                </div>
                              </div>
                            </div>
                          </td>
                          <td className="stat-muted-cell">{product.article || "—"}</td>
                          <td>{number(product.quantity)}</td>
                          <td className="stat-amount">{money(product.amount)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="stat-empty">Нет данных о проданных товарах</div>
              )}
            </div>
          </section>
        </div>
      )}

      {isStockOpen && (
        <StockModal
          items={stock.items}
          bundles={stock.bundles}
          errors={stock.errors}
          loading={stock.loading}
          initialBranch={selectedBranch}
          onClose={() => setIsStockOpen(false)}
        />
      )}
    </main>
  );
}