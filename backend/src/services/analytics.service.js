const Transaction = require("../models/transaction.model");
const Customer = require("../models/customer.model");

const DEFAULT_TIMEZONE = "Asia/Kolkata";
const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

function getISTParts(date = new Date()) {
  const shifted = new Date(date.getTime() + IST_OFFSET_MS);
  return {
    year: shifted.getUTCFullYear(),
    month: shifted.getUTCMonth(),
    day: shifted.getUTCDate(),
    dayOfWeek: shifted.getUTCDay(),
  };
}

function startOfISTDay(year, month, day) {
  return new Date(Date.UTC(year, month, day, 0, 0, 0, 0) - IST_OFFSET_MS);
}

function endOfISTDay(year, month, day) {
  return new Date(Date.UTC(year, month, day, 23, 59, 59, 999) - IST_OFFSET_MS);
}

function parseDateFilter({ range, startDate, endDate }) {
  if (startDate || endDate) {
    const start = startDate ? new Date(`${startDate}T00:00:00.000+05:30`) : null;
    const end = endDate ? new Date(`${endDate}T23:59:59.999+05:30`) : null;

    if ((start && Number.isNaN(start.getTime())) || (end && Number.isNaN(end.getTime()))) {
      const err = new Error("Invalid startDate or endDate format. Use YYYY-MM-DD.");
      err.statusCode = 400;
      throw err;
    }
    if (start && end && start > end) {
      const err = new Error("startDate cannot be after endDate.");
      err.statusCode = 400;
      throw err;
    }

    const match = {};
    if (start) match.$gte = start;
    if (end) match.$lte = end;
    return { start, end, match };
  }

  const { year, month, day, dayOfWeek } = getISTParts(new Date());

  if (range === "today") {
    const start = startOfISTDay(year, month, day);
    const end = endOfISTDay(year, month, day);
    return { start, end, match: { $gte: start, $lte: end } };
  }

  if (range === "yesterday") {
    const start = startOfISTDay(year, month, day - 1);
    const end = endOfISTDay(year, month, day - 1);
    return { start, end, match: { $gte: start, $lte: end } };
  }

  if (range === "this_week") {
    const diffToMonday = dayOfWeek === 0 ? 6 : dayOfWeek - 1;
    const start = startOfISTDay(year, month, day - diffToMonday);
    const end = endOfISTDay(year, month, day);
    return { start, end, match: { $gte: start, $lte: end } };
  }

  if (range === "this_month") {
    const start = startOfISTDay(year, month, 1);
    const end = endOfISTDay(year, month, day);
    return { start, end, match: { $gte: start, $lte: end } };
  }

  return { start: null, end: null, match: null };
}

function calcPercentChange(current, previous) {
  if (!previous || previous <= 0) return null;
  return Number((((current - previous) / previous) * 100).toFixed(1));
}

async function aggregateMetricsForWindow(start, end) {
  const [result] = await Transaction.aggregate([
    {
      $match: {
        transactionDate: { $gte: start, $lte: end },
      },
    },
    {
      $group: {
        _id: null,
        totalSales: {
          $sum: { $cond: [{ $eq: ["$type", "sale"] }, "$amount", 0] },
        },
        salesCount: {
          $sum: { $cond: [{ $eq: ["$type", "sale"] }, 1, 0] },
        },
        totalExpenses: {
          $sum: { $cond: [{ $eq: ["$type", "expense"] }, "$amount", 0] },
        },
        expenseCount: {
          $sum: { $cond: [{ $eq: ["$type", "expense"] }, 1, 0] },
        },
        cashSales: {
          $sum: {
            $cond: [
              { $eq: ["$type", "sale"] },
              { $ifNull: ["$cashAmount", 0] },
              0,
            ],
          },
        },
        upiSales: {
          $sum: {
            $cond: [
              { $eq: ["$type", "sale"] },
              { $ifNull: ["$upiAmount", 0] },
              0,
            ],
          },
        },
        otherSales: {
          $sum: {
            $cond: [
              { $eq: ["$type", "sale"] },
              { $ifNull: ["$otherAmount", 0] },
              0,
            ],
          },
        },
        repaymentTotal: {
          $sum: { $cond: [{ $eq: ["$type", "repayment"] }, "$amount", 0] },
        },
        repaymentCount: {
          $sum: { $cond: [{ $eq: ["$type", "repayment"] }, 1, 0] },
        },
        totalTransactions: { $sum: 1 },
      },
    },
  ]);

  return (
    result || {
      totalSales: 0,
      salesCount: 0,
      totalExpenses: 0,
      expenseCount: 0,
      cashSales: 0,
      upiSales: 0,
      otherSales: 0,
      repaymentTotal: 0,
      repaymentCount: 0,
      totalTransactions: 0,
    }
  );
}

async function getDashboardSummary() {
  const { year, month, day } = getISTParts(new Date());
  const todayStart = startOfISTDay(year, month, day);
  const todayEnd = endOfISTDay(year, month, day);
  const yestStart = startOfISTDay(year, month, day - 1);
  const yestEnd = endOfISTDay(year, month, day - 1);

  const [today, yesterday, udharStats] = await Promise.all([
    aggregateMetricsForWindow(todayStart, todayEnd),
    aggregateMetricsForWindow(yestStart, yestEnd),
    Customer.aggregate([
      { $match: { outstandingBalance: { $gt: 0 } } },
      {
        $group: {
          _id: null,
          totalOutstandingUdhar: { $sum: "$outstandingBalance" },
          pendingCustomersCount: { $sum: 1 },
        },
      },
    ]),
  ]);

  const udhar = udharStats[0] || {
    totalOutstandingUdhar: 0,
    pendingCustomersCount: 0,
  };

  return {
    todaySales: today.totalSales,
    yesterdaySales: yesterday.totalSales,
    salesChangePct: calcPercentChange(today.totalSales, yesterday.totalSales),
    todayExpenses: today.totalExpenses,
    yesterdayExpenses: yesterday.totalExpenses,
    expensesChangePct: calcPercentChange(today.totalExpenses, yesterday.totalExpenses),
    cashSales: today.cashSales,
    upiSales: today.upiSales,
    otherSales: today.otherSales,
    totalOutstandingUdhar: udhar.totalOutstandingUdhar,
    pendingCustomersCount: udhar.pendingCustomersCount,
    totalTransactionsToday: today.totalTransactions,
    totalTransactionsYesterday: yesterday.totalTransactions,
    transactionsChangePct: calcPercentChange(
      today.totalTransactions,
      yesterday.totalTransactions
    ),
    todayRepaymentsCount: today.repaymentCount,
    todayRepaymentsTotal: today.repaymentTotal,
  };
}

async function getSalesAnalytics({ period = "daily", startDate, endDate }) {
  const validPeriods = ["daily", "weekly", "monthly"];
  if (!validPeriods.includes(period)) {
    const err = new Error("Invalid period. Use daily, weekly, or monthly.");
    err.statusCode = 400;
    throw err;
  }

  let { match } = parseDateFilter({ startDate, endDate });
  if (!match) {
    const { year, month, day } = getISTParts(new Date());
    const lookbackDays = period === "daily" ? 13 : period === "weekly" ? 55 : 180;
    const start = startOfISTDay(year, month, day - lookbackDays);
    const end = endOfISTDay(year, month, day);
    match = { $gte: start, $lte: end };
  }

  const dateFormat =
    period === "daily"
      ? "%Y-%m-%d"
      : period === "weekly"
      ? "%Y-W%V"
      : "%Y-%m";

  const series = await Transaction.aggregate([
    {
      $match: {
        type: "sale",
        transactionDate: match,
      },
    },
    {
      $group: {
        _id: {
          $dateToString: {
            format: dateFormat,
            date: "$transactionDate",
            timezone: DEFAULT_TIMEZONE,
          },
        },
        totalSales: { $sum: "$amount" },
        cashSales: { $sum: { $ifNull: ["$cashAmount", 0] } },
        upiSales: { $sum: { $ifNull: ["$upiAmount", 0] } },
        otherSales: { $sum: { $ifNull: ["$otherAmount", 0] } },
        count: { $sum: 1 },
      },
    },
    { $sort: { _id: 1 } },
    {
      $project: {
        _id: 0,
        label: "$_id",
        totalSales: 1,
        cashSales: 1,
        upiSales: 1,
        otherSales: 1,
        count: 1,
      },
    },
  ]);

  const totals = series.reduce(
    (acc, item) => ({
      totalSales: acc.totalSales + item.totalSales,
      cashSales: acc.cashSales + item.cashSales,
      upiSales: acc.upiSales + item.upiSales,
      otherSales: acc.otherSales + item.otherSales,
      count: acc.count + item.count,
    }),
    { totalSales: 0, cashSales: 0, upiSales: 0, otherSales: 0, count: 0 }
  );

  return { period, series, totals };
}

async function getExpenseAnalytics({ startDate, endDate, range }) {
  let { match } = parseDateFilter({ range, startDate, endDate });
  if (!match) {
    const { year, month, day } = getISTParts(new Date());
    const start = startOfISTDay(year, month, day - 29);
    const end = endOfISTDay(year, month, day);
    match = { $gte: start, $lte: end };
  }

  const [facet] = await Transaction.aggregate([
    {
      $match: {
        type: "expense",
        transactionDate: match,
      },
    },
    {
      $facet: {
        summary: [
          {
            $group: {
              _id: null,
              totalExpenses: { $sum: "$amount" },
              count: { $sum: 1 },
            },
          },
        ],
        byCategory: [
          {
            $group: {
              _id: "$category",
              total: { $sum: "$amount" },
              count: { $sum: 1 },
            },
          },
          { $sort: { total: -1 } },
          {
            $project: {
              _id: 0,
              category: "$_id",
              total: 1,
              count: 1,
            },
          },
        ],
        trend: [
          {
            $group: {
              _id: {
                $dateToString: {
                  format: "%Y-%m-%d",
                  date: "$transactionDate",
                  timezone: DEFAULT_TIMEZONE,
                },
              },
              total: { $sum: "$amount" },
              count: { $sum: 1 },
            },
          },
          { $sort: { _id: 1 } },
          {
            $project: {
              _id: 0,
              label: "$_id",
              total: 1,
              count: 1,
            },
          },
        ],
      },
    },
  ]);

  const summary = facet?.summary?.[0] || { totalExpenses: 0, count: 0 };
  const byCategory = facet?.byCategory || [];

  return {
    totalExpenses: summary.totalExpenses,
    count: summary.count,
    byCategory,
    topCategories: byCategory.slice(0, 3),
    trend: facet?.trend || [],
  };
}

async function getPaymentBreakdown({ startDate, endDate, range }) {
  let { match } = parseDateFilter({ range, startDate, endDate });
  if (!match) {
    const { year, month, day } = getISTParts(new Date());
    const start = startOfISTDay(year, month, day - 29);
    const end = endOfISTDay(year, month, day);
    match = { $gte: start, $lte: end };
  }

  const [res] = await Transaction.aggregate([
    {
      $match: {
        type: "sale",
        transactionDate: match,
      },
    },
    {
      $group: {
        _id: null,
        totalSales: { $sum: "$amount" },
        cashSales: { $sum: { $ifNull: ["$cashAmount", 0] } },
        upiSales: { $sum: { $ifNull: ["$upiAmount", 0] } },
        otherSales: { $sum: { $ifNull: ["$otherAmount", 0] } },
        unspecifiedSales: {
          $sum: {
            $cond: [
              {
                $and: [
                  { $eq: ["$cashAmount", null] },
                  { $eq: ["$upiAmount", null] },
                  { $eq: ["$otherAmount", null] },
                ],
              },
              "$amount",
              0,
            ],
          },
        },
        count: { $sum: 1 },
      },
    },
  ]);

  return (
    res || {
      totalSales: 0,
      cashSales: 0,
      upiSales: 0,
      otherSales: 0,
      unspecifiedSales: 0,
      count: 0,
    }
  );
}

async function getTopCustomers({ limit = 5 }) {
  const safeLimit = Math.min(Math.max(Number(limit) || 5, 1), 25);

  const [customers, udharSummary, recentActivity] = await Promise.all([
    Customer.find({ outstandingBalance: { $gt: 0 } })
      .sort({ outstandingBalance: -1, name: 1 })
      .limit(safeLimit),
    Customer.aggregate([
      { $match: { outstandingBalance: { $gt: 0 } } },
      {
        $group: {
          _id: null,
          totalOutstanding: { $sum: "$outstandingBalance" },
          pendingCount: { $sum: 1 },
        },
      },
    ]),
    Transaction.find({ type: { $in: ["udhar", "repayment"] } })
      .sort({ transactionDate: -1, createdAt: -1 })
      .limit(10),
  ]);

  const summary = udharSummary[0] || {
    totalOutstanding: 0,
    pendingCount: 0,
  };

  return {
    topCustomers: customers,
    totalOutstanding: summary.totalOutstanding,
    pendingCustomerCount: summary.pendingCount,
    recentActivity,
  };
}

async function getRecentTransactions({
  type,
  search,
  startDate,
  endDate,
  page = 1,
  limit = 10,
}) {
  const safePage = Math.max(Number(page) || 1, 1);
  const safeLimit = Math.min(Math.max(Number(limit) || 10, 1), 50);
  const skip = (safePage - 1) * safeLimit;

  const match = {};
  if (type && ["sale", "expense", "udhar", "repayment"].includes(type)) {
    match.type = type;
  }

  const { match: dateMatch } = parseDateFilter({ startDate, endDate });
  if (dateMatch) {
    match.transactionDate = dateMatch;
  }

  if (search && search.trim()) {
    const escaped = search.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const regex = { $regex: escaped, $options: "i" };
    match.$or = [
      { customerName: regex },
      { category: regex },
      { description: regex },
      { transcript: regex },
    ];
  }

  const [facet] = await Transaction.aggregate([
    { $match: match },
    { $sort: { transactionDate: -1, createdAt: -1 } },
    {
      $facet: {
        items: [{ $skip: skip }, { $limit: safeLimit }],
        totalCount: [{ $count: "count" }],
      },
    },
  ]);

  const total = facet?.totalCount?.[0]?.count || 0;
  return {
    items: facet?.items || [],
    total,
    page: safePage,
    limit: safeLimit,
    totalPages: Math.max(Math.ceil(total / safeLimit), 1),
  };
}

async function aggregateMetricsForExclusiveRange(startUtc, endExclusiveUtc) {
  const [result] = await Transaction.aggregate([
    {
      $match: {
        transactionDate: { $gte: startUtc, $lt: endExclusiveUtc },
      },
    },
    {
      $group: {
        _id: null,
        totalSales: {
          $sum: { $cond: [{ $eq: ["$type", "sale"] }, "$amount", 0] },
        },
        salesCount: {
          $sum: { $cond: [{ $eq: ["$type", "sale"] }, 1, 0] },
        },
        totalExpenses: {
          $sum: { $cond: [{ $eq: ["$type", "expense"] }, "$amount", 0] },
        },
        expenseCount: {
          $sum: { $cond: [{ $eq: ["$type", "expense"] }, 1, 0] },
        },
        cashSales: {
          $sum: {
            $cond: [
              { $eq: ["$type", "sale"] },
              { $ifNull: ["$cashAmount", 0] },
              0,
            ],
          },
        },
        upiSales: {
          $sum: {
            $cond: [
              { $eq: ["$type", "sale"] },
              { $ifNull: ["$upiAmount", 0] },
              0,
            ],
          },
        },
        otherSales: {
          $sum: {
            $cond: [
              { $eq: ["$type", "sale"] },
              { $ifNull: ["$otherAmount", 0] },
              0,
            ],
          },
        },
        unspecifiedSales: {
          $sum: {
            $cond: [
              {
                $and: [
                  { $eq: ["$type", "sale"] },
                  { $eq: ["$cashAmount", null] },
                  { $eq: ["$upiAmount", null] },
                  { $eq: ["$otherAmount", null] },
                ],
              },
              "$amount",
              0,
            ],
          },
        },
        udharAdded: {
          $sum: { $cond: [{ $eq: ["$type", "udhar"] }, "$amount", 0] },
        },
        udharCount: {
          $sum: { $cond: [{ $eq: ["$type", "udhar"] }, 1, 0] },
        },
        repaymentTotal: {
          $sum: { $cond: [{ $eq: ["$type", "repayment"] }, "$amount", 0] },
        },
        repaymentCount: {
          $sum: { $cond: [{ $eq: ["$type", "repayment"] }, 1, 0] },
        },
        totalTransactions: { $sum: 1 },
      },
    },
  ]);

  return (
    result || {
      totalSales: 0,
      salesCount: 0,
      totalExpenses: 0,
      expenseCount: 0,
      cashSales: 0,
      upiSales: 0,
      otherSales: 0,
      unspecifiedSales: 0,
      udharAdded: 0,
      udharCount: 0,
      repaymentTotal: 0,
      repaymentCount: 0,
      totalTransactions: 0,
    }
  );
}

async function getDateAwareAnalytics(resolution) {
  const metrics = await aggregateMetricsForExclusiveRange(
    resolution.startUtc,
    resolution.endExclusiveUtc
  );

  return {
    dateType: resolution.dateType,
    dateLabel: resolution.label,
    startDate: resolution.startDate,
    endDate: resolution.endDate,
    timezone: resolution.timezone,
    range: resolution.dateType,
    ...metrics,
  };
}

async function getVoiceRangeAnalytics(rangeKey = "today") {
  const validRanges = ["today", "yesterday", "this_week", "this_month"];
  const safeRange = validRanges.includes(rangeKey) ? rangeKey : "today";
  const { start, end } = parseDateFilter({ range: safeRange });
  const metrics = await aggregateMetricsForWindow(start, end);
  return { range: safeRange, ...metrics };
}

module.exports = {
  getDashboardSummary,
  getSalesAnalytics,
  getExpenseAnalytics,
  getPaymentBreakdown,
  getTopCustomers,
  getRecentTransactions,
  getVoiceRangeAnalytics,
  getDateAwareAnalytics,
  parseDateFilter,
};
