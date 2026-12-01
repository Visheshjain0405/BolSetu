const express = require("express");
const router = express.Router();

const {
  processVoice,
  confirmTransaction,
  getSalesHistory,
  getExpenseHistory,
  getTransactions,
} = require("../controllers/voice.controller");

router.post("/process", processVoice);
router.post("/confirm", confirmTransaction);
router.get("/sales", getSalesHistory);
router.get("/expenses", getExpenseHistory);
router.get("/transactions", getTransactions);

module.exports = router;
