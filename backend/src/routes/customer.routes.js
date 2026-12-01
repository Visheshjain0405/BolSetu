const express = require("express");
const router = express.Router();

const {
  createCustomerHandler,
  listCustomers,
  getCustomerBalance,
  getCustomerHistory,
} = require("../controllers/customer.controller");

router.post("/", createCustomerHandler);
router.get("/", listCustomers);
router.get("/:id/balance", getCustomerBalance);
router.get("/:id/history", getCustomerHistory);

module.exports = router;
