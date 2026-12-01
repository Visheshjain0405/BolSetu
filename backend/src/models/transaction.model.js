const mongoose = require("mongoose");

const EXPENSE_CATEGORIES = [
  "Rent",
  "Electricity",
  "Transport",
  "Salary",
  "Inventory Purchase",
  "Maintenance",
  "Other",
];

const transactionSchema = new mongoose.Schema(
  {
    intent: {
      type: String,
      enum: ["add_sale", "add_expense", "add_udhar", "record_repayment"],
      required: true,
    },
    type: {
      type: String,
      enum: ["sale", "expense", "udhar", "repayment"],
      required: true,
    },
    amount: {
      type: Number,
      required: true,
      min: 0,
    },
    cashAmount: {
      type: Number,
      default: null,
      min: 0,
    },
    upiAmount: {
      type: Number,
      default: null,
      min: 0,
    },
    otherAmount: {
      type: Number,
      default: null,
      min: 0,
    },
    currency: {
      type: String,
      default: "INR",
    },
    category: {
      type: String,
      default: "General",
      trim: true,
    },
    description: {
      type: String,
      default: "",
      trim: true,
    },
    customerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Customer",
      default: null,
    },
    customerName: {
      type: String,
      default: "",
      trim: true,
    },
    transactionDate: {
      type: Date,
      default: Date.now,
    },
    transcript: {
      type: String,
      required: true,
      trim: true,
    },
    language: {
      type: String,
      default: "gu-IN",
    },
    idempotencyKey: {
      type: String,
      unique: true,
      sparse: true,
    },
  },
  { timestamps: true }
);

transactionSchema.index({ transactionDate: -1 });
transactionSchema.index({ type: 1, transactionDate: -1 });
transactionSchema.index({ customerId: 1, transactionDate: -1 });
transactionSchema.index({ type: 1, category: 1, transactionDate: -1 });

module.exports = mongoose.model("Transaction", transactionSchema);
module.exports.EXPENSE_CATEGORIES = EXPENSE_CATEGORIES;
