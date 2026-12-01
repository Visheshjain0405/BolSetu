import { useState, useEffect, useCallback } from "react";
import {
  TrendingUp,
  TrendingDown,
  IndianRupee,
  Wallet,
  Smartphone,
  Users,
  Receipt,
  RefreshCw,
  Search,
  ChevronLeft,
  ChevronRight,
  AlertCircle,
} from "lucide-react";

const DASHBOARD_API = "http://localhost:5001/api/dashboard";

function formatINR(value) {
  return `₹${Number(value || 0).toLocaleString("en-IN")}`;
}

function formatDateTime(iso) {
  if (!iso) return "-";
  return new Date(iso).toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function SummaryCard({ title, value, subtitle, changePct, icon: Icon, accent = "green", loading }) {
  if (loading) {
    return (
      <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm animate-pulse">
        <div className="h-4 w-24 rounded bg-gray-200 mb-3" />
        <div className="h-8 w-32 rounded bg-gray-200 mb-2" />
        <div className="h-3 w-20 rounded bg-gray-100" />
      </div>
    );
  }

  const accentClasses = {
    green: "bg-green-50 text-green-700",
    amber: "bg-amber-50 text-amber-700",
    blue: "bg-blue-50 text-blue-700",
    purple: "bg-purple-50 text-purple-700",
    rose: "bg-rose-50 text-rose-700",
    slate: "bg-slate-100 text-slate-700",
  };

  return (
    <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm transition hover:shadow-md">
      <div className="flex items-start justify-between">
        <p className="text-sm font-medium text-gray-500">{title}</p>
        <div className={`rounded-xl p-2 ${accentClasses[accent] || accentClasses.green}`}>
          <Icon size={18} />
        </div>
      </div>

      <p className="mt-2 text-2xl font-bold text-gray-900">{value}</p>

      <div className="mt-2 flex items-center gap-2 text-xs">
        {changePct !== null && changePct !== undefined ? (
          <span
            className={`inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 font-medium ${
              changePct >= 0
                ? "bg-green-50 text-green-700"
                : "bg-red-50 text-red-700"
            }`}
          >
            {changePct >= 0 ? <TrendingUp size={12} /> : <TrendingDown size={12} />}
            {changePct >= 0 ? `+${changePct}%` : `${changePct}%`} vs yesterday
          </span>
        ) : (
          <span className="text-gray-400">{subtitle}</span>
        )}
      </div>
    </div>
  );
}

function BarTrendChart({ items, valueKey = "totalSales", emptyText = "No data for this period" }) {
  const [hoveredIdx, setHoveredIdx] = useState(null);

  if (!items || items.length === 0) {
    return (
      <div className="flex h-52 items-center justify-center rounded-xl border border-dashed border-gray-200 bg-gray-50 text-sm text-gray-400">
        {emptyText}
      </div>
    );
  }

  const maxVal = Math.max(...items.map((item) => item[valueKey] || 0), 1);

  return (
    <div className="relative pt-6">
      <div className="flex h-48 items-end gap-2 overflow-x-auto pb-2">
        {items.map((item, idx) => {
          const val = item[valueKey] || 0;
          const heightPct = Math.max((val / maxVal) * 100, val > 0 ? 6 : 2);
          const isHovered = hoveredIdx === idx;

          return (
            <div
              key={item.label}
              onMouseEnter={() => setHoveredIdx(idx)}
              onMouseLeave={() => setHoveredIdx(null)}
              className="relative flex min-w-10 flex-1 flex-col items-center justify-end h-full group"
            >
              {isHovered && (
                <div className="absolute -top-2 z-10 whitespace-nowrap rounded-lg bg-gray-900 px-2.5 py-1 text-xs text-white shadow-lg">
                  <div className="font-semibold">{item.label}</div>
                  <div>{formatINR(val)} ({item.count} tx)</div>
                </div>
              )}
              <div
                style={{ height: `${heightPct}%` }}
                className={`w-full max-w-10 rounded-t-lg transition-all ${
                  isHovered ? "bg-green-700" : "bg-green-500"
                }`}
              />
              <span className="mt-1.5 truncate max-w-14 text-[11px] text-gray-500">
                {item.label.slice(-5)}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default function Dashboard() {
  const [summary, setSummary] = useState(null);
  const [salesData, setSalesData] = useState(null);
  const [expenseData, setExpenseData] = useState(null);
  const [paymentData, setPaymentData] = useState(null);
  const [customersData, setCustomersData] = useState(null);
  const [transactionsData, setTransactionsData] = useState(null);

  const [period, setPeriod] = useState("daily");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [txType, setTxType] = useState("");
  const [searchInput, setSearchInput] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [page, setPage] = useState(1);

  const [loading, setLoading] = useState(true);
  const [txLoading, setTxLoading] = useState(false);
  const [error, setError] = useState("");

  const buildDateParams = useCallback(() => {
    const params = new URLSearchParams();
    if (startDate) params.set("startDate", startDate);
    if (endDate) params.set("endDate", endDate);
    return params;
  }, [startDate, endDate]);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const dateParams = buildDateParams();
      const salesParams = new URLSearchParams(dateParams);
      salesParams.set("period", period);

      const [sumRes, salRes, expRes, payRes, cusRes] = await Promise.all([
        fetch(`${DASHBOARD_API}/summary`),
        fetch(`${DASHBOARD_API}/sales?${salesParams.toString()}`),
        fetch(`${DASHBOARD_API}/expenses?${dateParams.toString()}`),
        fetch(`${DASHBOARD_API}/payment-breakdown?${dateParams.toString()}`),
        fetch(`${DASHBOARD_API}/top-customers?limit=5`),
      ]);

      const [sumJson, salJson, expJson, payJson, cusJson] = await Promise.all([
        sumRes.json(),
        salRes.json(),
        expRes.json(),
        payRes.json(),
        cusRes.json(),
      ]);

      if (!sumJson.success) throw new Error(sumJson.message);
      if (!salJson.success) throw new Error(salJson.message);
      if (!expJson.success) throw new Error(expJson.message);
      if (!payJson.success) throw new Error(payJson.message);
      if (!cusJson.success) throw new Error(cusJson.message);

      setSummary(sumJson.data);
      setSalesData(salJson.data);
      setExpenseData(expJson.data);
      setPaymentData(payJson.data);
      setCustomersData(cusJson.data);
    } catch (err) {
      setError(err.message || "Failed to load dashboard data");
    } finally {
      setLoading(false);
    }
  }, [buildDateParams, period]);

  const loadTransactions = useCallback(async () => {
    setTxLoading(true);
    try {
      const params = buildDateParams();
      if (txType) params.set("type", txType);
      if (searchQuery) params.set("search", searchQuery);
      params.set("page", String(page));
      params.set("limit", "8");

      const res = await fetch(`${DASHBOARD_API}/recent-transactions?${params.toString()}`);
      const json = await res.json();
      if (!json.success) throw new Error(json.message);
      setTransactionsData(json.data);
    } catch (err) {
      setError(err.message || "Failed to load transactions");
    } finally {
      setTxLoading(false);
    }
  }, [buildDateParams, txType, searchQuery, page]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  useEffect(() => {
    loadTransactions();
  }, [loadTransactions]);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    setPage(1);
    setSearchQuery(searchInput);
  };

  const resetFilters = () => {
    setStartDate("");
    setEndDate("");
    setTxType("");
    setSearchInput("");
    setSearchQuery("");
    setPage(1);
  };

  const totalPayment = paymentData?.totalSales || 0;
  const cashPct = totalPayment ? Math.round(((paymentData?.cashSales || 0) / totalPayment) * 100) : 0;
  const upiPct = totalPayment ? Math.round(((paymentData?.upiSales || 0) / totalPayment) * 100) : 0;

  return (
    <div className="mx-auto max-w-6xl px-4 py-6 space-y-6">
      {/* Header & Date Range Controls */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-2xl font-bold text-gray-900">Business Dashboard</h2>
          <p className="text-sm text-gray-500">
            Track sales, expenses, payment modes, and customer udhar
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="date"
            value={startDate}
            onChange={(e) => {
              setStartDate(e.target.value);
              setPage(1);
            }}
            className="rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm text-gray-700 outline-none focus:border-green-500"
          />
          <span className="text-xs text-gray-400">to</span>
          <input
            type="date"
            value={endDate}
            onChange={(e) => {
              setEndDate(e.target.value);
              setPage(1);
            }}
            className="rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm text-gray-700 outline-none focus:border-green-500"
          />
          {(startDate || endDate || txType || searchQuery) && (
            <button
              onClick={resetFilters}
              className="rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm font-medium text-gray-600 hover:bg-gray-50"
            >
              Reset
            </button>
          )}
          <button
            onClick={() => {
              loadDashboard();
              loadTransactions();
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-green-600 px-3.5 py-2 text-sm font-medium text-white hover:bg-green-700"
          >
            <RefreshCw size={15} />
            Refresh
          </button>
        </div>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          <AlertCircle size={18} />
          <span>{error}</span>
        </div>
      )}

      {/* Summary Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <SummaryCard
          title="Today's Sales"
          value={formatINR(summary?.todaySales)}
          changePct={summary?.salesChangePct}
          subtitle="Today"
          icon={IndianRupee}
          accent="green"
          loading={loading}
        />
        <SummaryCard
          title="Today's Expenses"
          value={formatINR(summary?.todayExpenses)}
          changePct={summary?.expensesChangePct}
          subtitle="Recorded expenses today"
          icon={Receipt}
          accent="rose"
          loading={loading}
        />
        <SummaryCard
          title="Cash Sales (Today)"
          value={formatINR(summary?.cashSales)}
          subtitle="Explicitly marked Cash"
          icon={Wallet}
          accent="amber"
          loading={loading}
        />
        <SummaryCard
          title="UPI Sales (Today)"
          value={formatINR(summary?.upiSales)}
          subtitle="Explicitly marked UPI"
          icon={Smartphone}
          accent="blue"
          loading={loading}
        />
        <SummaryCard
          title="Total Outstanding Udhar"
          value={formatINR(summary?.totalOutstandingUdhar)}
          subtitle={`${summary?.pendingCustomersCount || 0} customers pending`}
          icon={Users}
          accent="purple"
          loading={loading}
        />
        <SummaryCard
          title="Total Transactions (Today)"
          value={summary?.totalTransactionsToday ?? 0}
          changePct={summary?.transactionsChangePct}
          subtitle="Sales, expenses, udhar & repayments"
          icon={TrendingUp}
          accent="slate"
          loading={loading}
        />
      </div>

      {/* Sales Analytics & Payment Breakdown */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm lg:col-span-2">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h3 className="text-lg font-semibold text-gray-900">Sales Trend</h3>
              <p className="text-xs text-gray-500">
                Total in range: {formatINR(salesData?.totals?.totalSales)} ({salesData?.totals?.count || 0} sales)
              </p>
            </div>
            <div className="inline-flex rounded-xl bg-gray-100 p-1">
              {["daily", "weekly", "monthly"].map((p) => (
                <button
                  key={p}
                  onClick={() => setPeriod(p)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium capitalize transition ${
                    period === p
                      ? "bg-white text-green-700 shadow-sm"
                      : "text-gray-600 hover:text-gray-900"
                  }`}
                >
                  {p}
                </button>
              ))}
            </div>
          </div>

          {loading ? (
            <div className="mt-6 h-48 rounded-xl bg-gray-100 animate-pulse" />
          ) : (
            <BarTrendChart
              items={salesData?.series}
              valueKey="totalSales"
              emptyText="No sales recorded in the selected range."
            />
          )}
        </div>

        <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
          <h3 className="text-lg font-semibold text-gray-900">Cash vs UPI Breakdown</h3>
          <p className="text-xs text-gray-500 mb-5">
            Based on recorded sale payment methods
          </p>

          {loading ? (
            <div className="space-y-4 animate-pulse">
              <div className="h-4 rounded bg-gray-200" />
              <div className="h-4 rounded bg-gray-200" />
              <div className="h-4 rounded bg-gray-200" />
            </div>
          ) : totalPayment === 0 ? (
            <p className="text-sm text-gray-400">No sales in selected range.</p>
          ) : (
            <div className="space-y-4">
              <div>
                <div className="flex justify-between text-sm mb-1">
                  <span className="font-medium text-gray-700">Cash</span>
                  <span className="font-semibold text-gray-900">
                    {formatINR(paymentData?.cashSales)} ({cashPct}%)
                  </span>
                </div>
                <div className="h-2.5 w-full rounded-full bg-gray-100">
                  <div
                    style={{ width: `${cashPct}%` }}
                    className="h-2.5 rounded-full bg-amber-500"
                  />
                </div>
              </div>

              <div>
                <div className="flex justify-between text-sm mb-1">
                  <span className="font-medium text-gray-700">UPI</span>
                  <span className="font-semibold text-gray-900">
                    {formatINR(paymentData?.upiSales)} ({upiPct}%)
                  </span>
                </div>
                <div className="h-2.5 w-full rounded-full bg-gray-100">
                  <div
                    style={{ width: `${upiPct}%` }}
                    className="h-2.5 rounded-full bg-blue-500"
                  />
                </div>
              </div>

              <div className="border-t border-gray-100 pt-3 text-xs text-gray-500 space-y-1">
                <div className="flex justify-between">
                  <span>Other methods:</span>
                  <span className="font-medium text-gray-700">{formatINR(paymentData?.otherSales)}</span>
                </div>
                <div className="flex justify-between">
                  <span>Unspecified method:</span>
                  <span className="font-medium text-gray-700">{formatINR(paymentData?.unspecifiedSales)}</span>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Expense Analytics & Customer Udhar */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-lg font-semibold text-gray-900">Expense Analytics</h3>
              <p className="text-xs text-gray-500">
                Total: {formatINR(expenseData?.totalExpenses)} ({expenseData?.count || 0} entries)
              </p>
            </div>
          </div>

          {loading ? (
            <div className="h-44 rounded-xl bg-gray-100 animate-pulse" />
          ) : !expenseData?.byCategory?.length ? (
            <p className="text-sm text-gray-400 py-8 text-center">
              No expenses recorded in this range.
            </p>
          ) : (
            <div className="space-y-3">
              {expenseData.byCategory.map((cat) => {
                const pct = expenseData.totalExpenses
                  ? Math.round((cat.total / expenseData.totalExpenses) * 100)
                  : 0;
                return (
                  <div key={cat.category}>
                    <div className="flex justify-between text-sm mb-1">
                      <span className="font-medium text-gray-700">{cat.category}</span>
                      <span className="font-semibold text-gray-900">
                        {formatINR(cat.total)} ({pct}%)
                      </span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-gray-100">
                      <div
                        style={{ width: `${pct}%` }}
                        className="h-2 rounded-full bg-rose-500"
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-lg font-semibold text-gray-900">Customer Udhar</h3>
              <p className="text-xs text-gray-500">
                {customersData?.pendingCustomerCount || 0} customers owe{" "}
                {formatINR(customersData?.totalOutstanding)}
              </p>
            </div>
          </div>

          {loading ? (
            <div className="h-44 rounded-xl bg-gray-100 animate-pulse" />
          ) : !customersData?.topCustomers?.length ? (
            <p className="text-sm text-gray-400 py-8 text-center">
              No pending customer udhar.
            </p>
          ) : (
            <div className="space-y-2.5">
              {customersData.topCustomers.map((c) => (
                <div
                  key={c._id}
                  className="flex items-center justify-between rounded-xl border border-gray-100 bg-gray-50 px-3.5 py-2.5 text-sm"
                >
                  <div>
                    <p className="font-medium text-gray-900">{c.name}</p>
                    {c.phone && <p className="text-xs text-gray-400">{c.phone}</p>}
                  </div>
                  <span className="font-bold text-purple-700">
                    {formatINR(c.outstandingBalance)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Recent Transactions */}
      <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between mb-4">
          <h3 className="text-lg font-semibold text-gray-900">Recent Transactions</h3>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-xl bg-gray-100 p-1">
              {[
                { label: "All", val: "" },
                { label: "Sale", val: "sale" },
                { label: "Expense", val: "expense" },
                { label: "Udhar", val: "udhar" },
                { label: "Repayment", val: "repayment" },
              ].map((tab) => (
                <button
                  key={tab.label}
                  onClick={() => {
                    setTxType(tab.val);
                    setPage(1);
                  }}
                  className={`rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                    txType === tab.val
                      ? "bg-white text-green-700 shadow-sm"
                      : "text-gray-600 hover:text-gray-900"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <form onSubmit={handleSearchSubmit} className="relative">
              <input
                type="text"
                placeholder="Search customer, category..."
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                className="rounded-xl border border-gray-200 bg-white pl-8 pr-3 py-1.5 text-sm outline-none focus:border-green-500"
              />
              <Search size={14} className="absolute left-2.5 top-2.5 text-gray-400" />
            </form>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-gray-100 text-xs uppercase text-gray-400">
                <th className="py-2.5 pr-3">Type</th>
                <th className="py-2.5 pr-3">Amount</th>
                <th className="py-2.5 pr-3">Customer</th>
                <th className="py-2.5 pr-3">Category</th>
                <th className="py-2.5 pr-3">Payment</th>
                <th className="py-2.5">Date & Time</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {txLoading ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-gray-400">
                    Loading transactions...
                  </td>
                </tr>
              ) : !transactionsData?.items?.length ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-gray-400">
                    No transactions found.
                  </td>
                </tr>
              ) : (
                transactionsData.items.map((tx) => {
                  const badgeMap = {
                    sale: "bg-green-100 text-green-800",
                    expense: "bg-rose-100 text-rose-800",
                    udhar: "bg-purple-100 text-purple-800",
                    repayment: "bg-blue-100 text-blue-800",
                  };
                  const parts = [];
                  if (tx.cashAmount !== null && tx.cashAmount !== undefined) {
                    parts.push(`Cash ₹${tx.cashAmount}`);
                  }
                  if (tx.upiAmount !== null && tx.upiAmount !== undefined) {
                    parts.push(`UPI ₹${tx.upiAmount}`);
                  }
                  if (tx.otherAmount !== null && tx.otherAmount !== undefined) {
                    parts.push(`Other ₹${tx.otherAmount}`);
                  }

                  return (
                    <tr key={tx._id} className="hover:bg-gray-50">
                      <td className="py-3 pr-3">
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-xs font-medium capitalize ${
                            badgeMap[tx.type] || "bg-gray-100 text-gray-700"
                          }`}
                        >
                          {tx.type}
                        </span>
                      </td>
                      <td className="py-3 pr-3 font-semibold text-gray-900">
                        {formatINR(tx.amount)}
                      </td>
                      <td className="py-3 pr-3 text-gray-700">
                        {tx.customerName || "-"}
                      </td>
                      <td className="py-3 pr-3 text-gray-600">{tx.category}</td>
                      <td className="py-3 pr-3 text-xs text-gray-500">
                        {parts.length ? parts.join(" • ") : "-"}
                      </td>
                      <td className="py-3 text-xs text-gray-500">
                        {formatDateTime(tx.transactionDate || tx.createdAt)}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="mt-4 flex items-center justify-between border-t border-gray-100 pt-3 text-xs text-gray-500">
          <span>
            Showing {transactionsData?.items?.length || 0} of {transactionsData?.total || 0} transactions
          </span>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setPage((p) => Math.max(p - 1, 1))}
              disabled={page <= 1}
              className="inline-flex items-center gap-1 rounded-lg border border-gray-200 px-2.5 py-1 hover:bg-gray-50 disabled:opacity-40"
            >
              <ChevronLeft size={14} /> Prev
            </button>
            <span>
              Page {transactionsData?.page || 1} of {transactionsData?.totalPages || 1}
            </span>
            <button
              onClick={() =>
                setPage((p) => Math.min(p + 1, transactionsData?.totalPages || 1))
              }
              disabled={page >= (transactionsData?.totalPages || 1)}
              className="inline-flex items-center gap-1 rounded-lg border border-gray-200 px-2.5 py-1 hover:bg-gray-50 disabled:opacity-40"
            >
              Next <ChevronRight size={14} />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
