const { EXPENSE_CATEGORIES } = require("../models/transaction.model");

function validatePositiveAmount(amount, label = "Amount") {
  const num = Number(amount);
  if (!Number.isFinite(num) || num <= 0) {
    return `${label} must be a positive number`;
  }
  return null;
}

function validateSalePayload(payload) {
  const amountErr = validatePositiveAmount(payload.amount, "Sale amount");
  if (amountErr) return { valid: false, error: amountErr };

  const amount = Number(payload.amount);
  const hasCash = payload.cashAmount !== null && payload.cashAmount !== undefined && payload.cashAmount !== "";
  const hasUpi = payload.upiAmount !== null && payload.upiAmount !== undefined && payload.upiAmount !== "";
  const hasOther = payload.otherAmount !== null && payload.otherAmount !== undefined && payload.otherAmount !== "";

  if (!hasCash && !hasUpi && !hasOther) {
    return {
      valid: true,
      normalized: {
        amount,
        cashAmount: null,
        upiAmount: null,
        otherAmount: null,
      },
    };
  }

  const cashAmount = hasCash ? Number(payload.cashAmount) : 0;
  const upiAmount = hasUpi ? Number(payload.upiAmount) : 0;
  const otherAmount = hasOther ? Number(payload.otherAmount) : 0;

  if (
    !Number.isFinite(cashAmount) ||
    cashAmount < 0 ||
    !Number.isFinite(upiAmount) ||
    upiAmount < 0 ||
    !Number.isFinite(otherAmount) ||
    otherAmount < 0
  ) {
    return {
      valid: false,
      error: "Payment breakdown values must be non-negative numbers",
    };
  }

  const breakdownTotal = cashAmount + upiAmount + otherAmount;
  if (Math.abs(breakdownTotal - amount) > 0.01) {
    return {
      valid: false,
      error: `Payment breakdown (${breakdownTotal}) does not match total sale amount (${amount})`,
    };
  }

  return {
    valid: true,
    normalized: {
      amount,
      cashAmount: hasCash ? cashAmount : null,
      upiAmount: hasUpi ? upiAmount : null,
      otherAmount: hasOther ? otherAmount : null,
    },
  };
}

function validateExpensePayload(payload) {
  const amountErr = validatePositiveAmount(payload.amount, "Expense amount");
  if (amountErr) return { valid: false, error: amountErr };

  const category = EXPENSE_CATEGORIES.includes(payload.category)
    ? payload.category
    : "Other";

  return {
    valid: true,
    normalized: {
      amount: Number(payload.amount),
      category,
    },
  };
}

function validateUdharOrRepaymentPayload(payload) {
  const amountErr = validatePositiveAmount(payload.amount, "Amount");
  if (amountErr) return { valid: false, error: amountErr };

  const customerName = payload.customerName ? String(payload.customerName).trim() : "";
  if (!customerName && !payload.customerId) {
    return { valid: false, error: "Customer name is required" };
  }

  return {
    valid: true,
    normalized: {
      amount: Number(payload.amount),
      customerName,
    },
  };
}

module.exports = {
  validateSalePayload,
  validateExpensePayload,
  validateUdharOrRepaymentPayload,
};
