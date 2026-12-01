const {
  getDashboardSummary,
  getSalesAnalytics,
  getExpenseAnalytics,
  getPaymentBreakdown,
  getTopCustomers,
  getRecentTransactions,
} = require("../services/analytics.service");

const handleError = (res, error, fallbackMessage) => {
  console.error(`${fallbackMessage}:`, error.message);
  return res.status(error.statusCode || 500).json({
    success: false,
    message: error.message || fallbackMessage,
  });
};

const summary = async (req, res) => {
  try {
    const data = await getDashboardSummary();
    return res.json({ success: true, data });
  } catch (error) {
    return handleError(res, error, "Failed to fetch dashboard summary");
  }
};

const sales = async (req, res) => {
  try {
    const { period = "daily", startDate, endDate } = req.query;
    const data = await getSalesAnalytics({ period, startDate, endDate });
    return res.json({ success: true, data });
  } catch (error) {
    return handleError(res, error, "Failed to fetch sales analytics");
  }
};

const expenses = async (req, res) => {
  try {
    const { startDate, endDate, range } = req.query;
    const data = await getExpenseAnalytics({ startDate, endDate, range });
    return res.json({ success: true, data });
  } catch (error) {
    return handleError(res, error, "Failed to fetch expense analytics");
  }
};

const paymentBreakdown = async (req, res) => {
  try {
    const { startDate, endDate, range } = req.query;
    const data = await getPaymentBreakdown({ startDate, endDate, range });
    return res.json({ success: true, data });
  } catch (error) {
    return handleError(res, error, "Failed to fetch payment breakdown");
  }
};

const topCustomers = async (req, res) => {
  try {
    const { limit = 5 } = req.query;
    const data = await getTopCustomers({ limit });
    return res.json({ success: true, data });
  } catch (error) {
    return handleError(res, error, "Failed to fetch top customers");
  }
};

const recentTransactions = async (req, res) => {
  try {
    const { type, search, startDate, endDate, page = 1, limit = 10 } = req.query;
    const data = await getRecentTransactions({
      type,
      search,
      startDate,
      endDate,
      page,
      limit,
    });
    return res.json({ success: true, data });
  } catch (error) {
    return handleError(res, error, "Failed to fetch recent transactions");
  }
};

module.exports = {
  summary,
  sales,
  expenses,
  paymentBreakdown,
  topCustomers,
  recentTransactions,
};
