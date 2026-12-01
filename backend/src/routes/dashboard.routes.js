const express = require("express");
const router = express.Router();

const {
  summary,
  sales,
  expenses,
  paymentBreakdown,
  topCustomers,
  recentTransactions,
} = require("../controllers/dashboard.controller");

router.get("/summary", summary);
router.get("/sales", sales);
router.get("/expenses", expenses);
router.get("/payment-breakdown", paymentBreakdown);
router.get("/top-customers", topCustomers);
router.get("/recent-transactions", recentTransactions);

module.exports = router;
