const crypto = require("crypto");
const Customer = require("../models/customer.model");
const Transaction = require("../models/transaction.model");
const { extractIntentFromTranscript } = require("../services/ollama.service");
const {
  validateSalePayload,
  validateExpensePayload,
  validateUdharOrRepaymentPayload,
} = require("../services/validation.service");
const {
  findMatchingCustomers,
  addUdharAtomic,
  recordRepaymentAtomic,
} = require("../services/customer.service");
const {
  getDateAwareAnalytics,
  getTopCustomers,
} = require("../services/analytics.service");
const { resolveVoiceDateRange } = require("../services/dateResolution.service");

const processVoice = async (req, res) => {
  try {
    const { transcript, language } = req.body;

    if (!transcript || !transcript.trim()) {
      return res.status(400).json({
        success: false,
        message: "Transcript is required",
      });
    }

    const cleanTranscript = transcript.trim();
    const lang = language || "gu-IN";
    const extracted = await extractIntentFromTranscript(cleanTranscript, lang);
    const idempotencyKey = crypto.randomUUID();

    if (extracted.intent === "unknown") {
      return res.json({
        success: true,
        requiresConfirmation: false,
        data: {
          intent: "unknown",
          message: "Could not understand a business command. Please try again.",
          transcript: cleanTranscript,
          language: lang,
        },
      });
    }

    if (extracted.intent === "list_pending_udhar") {
      const pendingCustomers = await Customer.find({
        outstandingBalance: { $gt: 0 },
      }).sort({ outstandingBalance: -1, name: 1 });

      const totalOutstanding = pendingCustomers.reduce(
        (sum, c) => sum + c.outstandingBalance,
        0
      );

      return res.json({
        success: true,
        requiresConfirmation: false,
        data: {
          intent: "list_pending_udhar",
          customers: pendingCustomers,
          totalOutstanding,
          transcript: cleanTranscript,
          language: lang,
        },
      });
    }

    if (extracted.intent === "check_customer_balance") {
      const { exactMatch, matches } = await findMatchingCustomers(
        extracted.customerName
      );

      if (matches.length === 0) {
        return res.json({
          success: true,
          requiresConfirmation: false,
          data: {
            intent: "check_customer_balance",
            found: false,
            customerName: extracted.customerName,
            message: `No customer found matching "${extracted.customerName || ""}".`,
            transcript: cleanTranscript,
            language: lang,
          },
        });
      }

      if (matches.length > 1 && !exactMatch) {
        return res.json({
          success: true,
          requiresConfirmation: false,
          data: {
            intent: "check_customer_balance",
            found: true,
            ambiguous: true,
            customerName: extracted.customerName,
            candidates: matches,
            transcript: cleanTranscript,
            language: lang,
          },
        });
      }

      const customer = exactMatch || matches[0];
      return res.json({
        success: true,
        requiresConfirmation: false,
        data: {
          intent: "check_customer_balance",
          found: true,
          ambiguous: false,
          customer,
          transcript: cleanTranscript,
          language: lang,
        },
      });
    }

    if (
      extracted.intent === "query_sales_summary" ||
      extracted.intent === "query_expense_summary" ||
      extracted.intent === "query_payment_breakdown" ||
      extracted.intent === "query_repayments_summary"
    ) {
      const resolution = resolveVoiceDateRange(extracted);
      if (!resolution.resolved) {
        return res.json({
          success: true,
          requiresConfirmation: false,
          data: {
            intent: extracted.intent,
            needsClarification: true,
            message: resolution.message,
            dateType: extracted.dateType,
            transcript: cleanTranscript,
            language: lang,
          },
        });
      }

      const metrics = await getDateAwareAnalytics(resolution);
      return res.json({
        success: true,
        requiresConfirmation: false,
        data: {
          intent: extracted.intent,
          needsClarification: false,
          ...metrics,
          transcript: cleanTranscript,
          language: lang,
        },
      });
    }

    if (extracted.intent === "query_top_udhar_customer") {
      const topData = await getTopCustomers({ limit: 5 });
      return res.json({
        success: true,
        requiresConfirmation: false,
        data: {
          intent: "query_top_udhar_customer",
          topCustomer: topData.topCustomers[0] || null,
          topCustomers: topData.topCustomers,
          totalOutstanding: topData.totalOutstanding,
          transcript: cleanTranscript,
          language: lang,
        },
      });
    }

    if (extracted.intent === "add_sale") {
      const check = validateSalePayload(extracted);
      if (!check.valid) {
        return res.status(400).json({
          success: false,
          message: check.error,
          data: extracted,
        });
      }

      const dateRes = resolveVoiceDateRange(extracted);
      const resolvedTransactionDate =
        dateRes.resolved && dateRes.startUtc
          ? new Date(dateRes.startUtc.getTime() + 12 * 60 * 60 * 1000).toISOString()
          : extracted.transactionDate;

      return res.json({
        success: true,
        requiresConfirmation: true,
        data: {
          ...extracted,
          ...check.normalized,
          transactionDate: resolvedTransactionDate,
          transcript: cleanTranscript,
          language: lang,
          idempotencyKey,
        },
      });
    }

    if (extracted.intent === "add_expense") {
      const check = validateExpensePayload(extracted);
      if (!check.valid) {
        return res.status(400).json({
          success: false,
          message: check.error,
          data: extracted,
        });
      }

      return res.json({
        success: true,
        requiresConfirmation: true,
        data: {
          ...extracted,
          ...check.normalized,
          transcript: cleanTranscript,
          language: lang,
          idempotencyKey,
        },
      });
    }

    if (
      extracted.intent === "add_udhar" ||
      extracted.intent === "record_repayment"
    ) {
      const check = validateUdharOrRepaymentPayload(extracted);
      if (!check.valid) {
        return res.status(400).json({
          success: false,
          message: check.error,
          data: extracted,
        });
      }

      const { exactMatch, matches } = await findMatchingCustomers(
        check.normalized.customerName
      );

      let customerStatus = "matched";
      let selectedCustomer = exactMatch || (matches.length === 1 ? matches[0] : null);
      let candidates = [];

      if (matches.length > 1 && !exactMatch) {
        customerStatus = "ambiguous";
        candidates = matches;
        selectedCustomer = null;
      } else if (matches.length === 0) {
        customerStatus = "not_found";
      }

      const insufficientBalance =
        extracted.intent === "record_repayment" &&
        selectedCustomer &&
        check.normalized.amount > selectedCustomer.outstandingBalance;

      return res.json({
        success: true,
        requiresConfirmation: true,
        data: {
          ...extracted,
          ...check.normalized,
          customerStatus,
          customer: selectedCustomer,
          candidates,
          insufficientBalance,
          transcript: cleanTranscript,
          language: lang,
          idempotencyKey,
        },
      });
    }

    return res.status(400).json({
      success: false,
      message: "Unsupported intent",
    });
  } catch (error) {
    console.error("processVoice error:", error.message);

    return res.status(500).json({
      success: false,
      message: error.message || "Failed to process voice",
    });
  }
};

const confirmTransaction = async (req, res) => {
  try {
    const {
      intent,
      amount,
      cashAmount,
      upiAmount,
      otherAmount,
      category,
      description,
      customerId,
      customerName,
      createNewCustomer,
      transactionDate,
      transcript,
      language,
      idempotencyKey,
    } = req.body;

    if (!intent || !transcript) {
      return res.status(400).json({
        success: false,
        message: "intent and transcript are required",
      });
    }

    if (idempotencyKey) {
      const existing = await Transaction.findOne({ idempotencyKey });
      if (existing) {
        return res.status(409).json({
          success: false,
          message: "Duplicate confirmation blocked: transaction already saved.",
          data: existing,
        });
      }
    }

    if (intent === "add_sale") {
      const check = validateSalePayload({
        amount,
        cashAmount,
        upiAmount,
        otherAmount,
      });
      if (!check.valid) {
        return res.status(400).json({ success: false, message: check.error });
      }

      const saved = await Transaction.create({
        intent: "add_sale",
        type: "sale",
        amount: check.normalized.amount,
        cashAmount: check.normalized.cashAmount,
        upiAmount: check.normalized.upiAmount,
        otherAmount: check.normalized.otherAmount,
        category: "Sales",
        description: description || transcript,
        transactionDate: transactionDate ? new Date(transactionDate) : new Date(),
        transcript,
        language: language || "gu-IN",
        idempotencyKey,
      });

      return res.status(201).json({
        success: true,
        message: "Sale saved to MongoDB",
        data: saved,
      });
    }

    if (intent === "add_expense") {
      const check = validateExpensePayload({ amount, category });
      if (!check.valid) {
        return res.status(400).json({ success: false, message: check.error });
      }

      const saved = await Transaction.create({
        intent: "add_expense",
        type: "expense",
        amount: check.normalized.amount,
        category: check.normalized.category,
        description: description || transcript,
        transactionDate: transactionDate ? new Date(transactionDate) : new Date(),
        transcript,
        language: language || "gu-IN",
        idempotencyKey,
      });

      return res.status(201).json({
        success: true,
        message: "Expense saved to MongoDB",
        data: saved,
      });
    }

    if (intent === "add_udhar") {
      const check = validateUdharOrRepaymentPayload({
        amount,
        customerName,
        customerId,
      });
      if (!check.valid) {
        return res.status(400).json({ success: false, message: check.error });
      }

      const result = await addUdharAtomic({
        customerId,
        customerName: check.normalized.customerName,
        createNewCustomer: Boolean(createNewCustomer),
        amount: check.normalized.amount,
        description,
        transcript,
        language,
        transactionDate,
        idempotencyKey,
      });

      return res.status(201).json({
        success: true,
        message: `Udhar of ₹${result.transaction.amount} added for ${result.customer.name}`,
        data: result.transaction,
        customer: result.customer,
      });
    }

    if (intent === "record_repayment") {
      const check = validateUdharOrRepaymentPayload({
        amount,
        customerName,
        customerId,
      });
      if (!check.valid) {
        return res.status(400).json({ success: false, message: check.error });
      }

      const result = await recordRepaymentAtomic({
        customerId,
        customerName: check.normalized.customerName,
        amount: check.normalized.amount,
        description,
        transcript,
        language,
        transactionDate,
        idempotencyKey,
      });

      return res.status(201).json({
        success: true,
        message: `Repayment of ₹${result.transaction.amount} recorded for ${result.customer.name}`,
        data: result.transaction,
        customer: result.customer,
      });
    }

    return res.status(400).json({
      success: false,
      message: `Intent "${intent}" cannot be confirmed as a write operation`,
    });
  } catch (error) {
    console.error("confirmTransaction error:", error.message);

    return res.status(error.statusCode || 500).json({
      success: false,
      code: error.code || undefined,
      message: error.message || "Failed to confirm transaction",
      candidates: error.candidates || undefined,
      outstandingBalance: error.outstandingBalance,
    });
  }
};

const getSalesHistory = async (req, res) => {
  try {
    const sales = await Transaction.find({ type: "sale" })
      .sort({ transactionDate: -1, createdAt: -1 })
      .limit(100);

    return res.json({ success: true, data: sales });
  } catch (error) {
    console.error("getSalesHistory error:", error.message);
    return res
      .status(500)
      .json({ success: false, message: "Failed to fetch sales history" });
  }
};

const getExpenseHistory = async (req, res) => {
  try {
    const expenses = await Transaction.find({ type: "expense" })
      .sort({ transactionDate: -1, createdAt: -1 })
      .limit(100);

    return res.json({ success: true, data: expenses });
  } catch (error) {
    console.error("getExpenseHistory error:", error.message);
    return res
      .status(500)
      .json({ success: false, message: "Failed to fetch expense history" });
  }
};

const getTransactions = async (req, res) => {
  try {
    const transactions = await Transaction.find()
      .sort({ transactionDate: -1, createdAt: -1 })
      .limit(100);

    return res.json({ success: true, data: transactions });
  } catch (error) {
    console.error("getTransactions error:", error.message);
    return res
      .status(500)
      .json({ success: false, message: "Failed to fetch transactions" });
  }
};

module.exports = {
  processVoice,
  confirmTransaction,
  getSalesHistory,
  getExpenseHistory,
  getTransactions,
};
