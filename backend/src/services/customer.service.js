const Customer = require("../models/customer.model");
const Transaction = require("../models/transaction.model");

function normalizeName(name) {
  return String(name || "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");
}

function escapeRegex(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

async function findMatchingCustomers(name) {
  const normalized = normalizeName(name);
  if (!normalized) {
    return { exactMatch: null, matches: [] };
  }

  const exactMatch = await Customer.findOne({ normalizedName: normalized });
  const partialMatches = await Customer.find({
    normalizedName: { $regex: escapeRegex(normalized), $options: "i" },
  }).sort({ name: 1 });

  return {
    exactMatch,
    matches: partialMatches,
  };
}

async function createCustomer({ name, phone = "" }) {
  const trimmed = String(name || "").trim();
  if (!trimmed) {
    const err = new Error("Customer name is required");
    err.statusCode = 400;
    throw err;
  }

  const normalized = normalizeName(trimmed);
  const existing = await Customer.findOne({ normalizedName: normalized });
  if (existing) {
    const err = new Error(`Customer "${existing.name}" already exists`);
    err.statusCode = 409;
    err.existingCustomer = existing;
    throw err;
  }

  return Customer.create({
    name: trimmed,
    normalizedName: normalized,
    phone: String(phone || "").trim(),
    outstandingBalance: 0,
  });
}

async function addUdharAtomic({
  customerId,
  customerName,
  createNewCustomer = false,
  amount,
  description,
  transcript,
  language,
  transactionDate,
  idempotencyKey,
}) {
  let customer = null;

  if (customerId) {
    customer = await Customer.findById(customerId);
    if (!customer) {
      const err = new Error("Selected customer not found");
      err.statusCode = 404;
      throw err;
    }
  } else if (createNewCustomer) {
    customer = await createCustomer({ name: customerName });
  } else {
    const { exactMatch, matches } = await findMatchingCustomers(customerName);
    if (matches.length > 1 && !exactMatch) {
      const err = new Error("Multiple customers match this name. Please clarify.");
      err.statusCode = 409;
      err.code = "AMBIGUOUS_CUSTOMER";
      err.candidates = matches;
      throw err;
    }
    if (exactMatch) {
      customer = exactMatch;
    } else if (matches.length === 1) {
      customer = matches[0];
    } else {
      const err = new Error(
        `Customer "${customerName}" does not exist. Confirm creation before adding udhar.`
      );
      err.statusCode = 404;
      err.code = "CUSTOMER_NOT_FOUND";
      throw err;
    }
  }

  const updatedCustomer = await Customer.findOneAndUpdate(
    { _id: customer._id },
    { $inc: { outstandingBalance: amount } },
    { new: true }
  );

  try {
    const transaction = await Transaction.create({
      intent: "add_udhar",
      type: "udhar",
      amount,
      category: "Udhar",
      description: description || `Udhar given to ${updatedCustomer.name}`,
      customerId: updatedCustomer._id,
      customerName: updatedCustomer.name,
      transactionDate: transactionDate ? new Date(transactionDate) : new Date(),
      transcript,
      language: language || "gu-IN",
      idempotencyKey,
    });

    return { customer: updatedCustomer, transaction };
  } catch (err) {
    await Customer.findOneAndUpdate(
      { _id: customer._id },
      { $inc: { outstandingBalance: -amount } }
    );
    throw err;
  }
}

async function recordRepaymentAtomic({
  customerId,
  customerName,
  amount,
  allowOverpayment = false,
  description,
  transcript,
  language,
  transactionDate,
  idempotencyKey,
}) {
  let customer = null;

  if (customerId) {
    customer = await Customer.findById(customerId);
  } else {
    const { exactMatch, matches } = await findMatchingCustomers(customerName);
    if (matches.length > 1 && !exactMatch) {
      const err = new Error("Multiple customers match this name. Please clarify.");
      err.statusCode = 409;
      err.code = "AMBIGUOUS_CUSTOMER";
      err.candidates = matches;
      throw err;
    }
    customer = exactMatch || (matches.length === 1 ? matches[0] : null);
  }

  if (!customer) {
    const err = new Error(`Customer "${customerName}" not found`);
    err.statusCode = 404;
    err.code = "CUSTOMER_NOT_FOUND";
    throw err;
  }

  if (amount > customer.outstandingBalance && !allowOverpayment) {
    const err = new Error(
      `Repayment (₹${amount}) exceeds ${customer.name}'s outstanding balance (₹${customer.outstandingBalance}).`
    );
    err.statusCode = 400;
    err.code = "INSUFFICIENT_BALANCE";
    err.outstandingBalance = customer.outstandingBalance;
    err.customer = customer;
    throw err;
  }

  const filter = allowOverpayment
    ? { _id: customer._id }
    : { _id: customer._id, outstandingBalance: { $gte: amount } };

  const updatedCustomer = await Customer.findOneAndUpdate(
    filter,
    { $inc: { outstandingBalance: -amount } },
    { new: true }
  );

  if (!updatedCustomer) {
    const err = new Error(
      `Repayment (₹${amount}) exceeds outstanding balance for ${customer.name}.`
    );
    err.statusCode = 400;
    err.code = "INSUFFICIENT_BALANCE";
    throw err;
  }

  try {
    const transaction = await Transaction.create({
      intent: "record_repayment",
      type: "repayment",
      amount,
      category: "Repayment",
      description: description || `Repayment received from ${updatedCustomer.name}`,
      customerId: updatedCustomer._id,
      customerName: updatedCustomer.name,
      transactionDate: transactionDate ? new Date(transactionDate) : new Date(),
      transcript,
      language: language || "gu-IN",
      idempotencyKey,
    });

    return { customer: updatedCustomer, transaction };
  } catch (err) {
    await Customer.findOneAndUpdate(
      { _id: customer._id },
      { $inc: { outstandingBalance: amount } }
    );
    throw err;
  }
}

module.exports = {
  findMatchingCustomers,
  createCustomer,
  addUdharAtomic,
  recordRepaymentAtomic,
};
