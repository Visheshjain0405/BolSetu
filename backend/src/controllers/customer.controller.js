const Customer = require("../models/customer.model");
const Transaction = require("../models/transaction.model");
const { createCustomer } = require("../services/customer.service");

const createCustomerHandler = async (req, res) => {
  try {
    const { name, phone } = req.body;
    const customer = await createCustomer({ name, phone });

    return res.status(201).json({
      success: true,
      message: "Customer created successfully",
      data: customer,
    });
  } catch (error) {
    console.error("createCustomerHandler error:", error.message);

    return res.status(error.statusCode || 500).json({
      success: false,
      message: error.message || "Failed to create customer",
      existingCustomer: error.existingCustomer || undefined,
    });
  }
};

const listCustomers = async (req, res) => {
  try {
    const pendingOnly = req.query.pendingOnly === "true";
    const filter = pendingOnly ? { outstandingBalance: { $gt: 0 } } : {};

    const customers = await Customer.find(filter).sort({
      outstandingBalance: -1,
      name: 1,
    });

    const totalOutstanding = customers.reduce(
      (sum, c) => sum + (c.outstandingBalance || 0),
      0
    );

    return res.json({
      success: true,
      data: customers,
      totalOutstanding,
    });
  } catch (error) {
    console.error("listCustomers error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Failed to list customers",
    });
  }
};

const getCustomerBalance = async (req, res) => {
  try {
    const customer = await Customer.findById(req.params.id);
    if (!customer) {
      return res.status(404).json({
        success: false,
        message: "Customer not found",
      });
    }

    return res.json({
      success: true,
      data: {
        _id: customer._id,
        name: customer.name,
        phone: customer.phone,
        outstandingBalance: customer.outstandingBalance,
      },
    });
  } catch (error) {
    console.error("getCustomerBalance error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch customer balance",
    });
  }
};

const getCustomerHistory = async (req, res) => {
  try {
    const customer = await Customer.findById(req.params.id);
    if (!customer) {
      return res.status(404).json({
        success: false,
        message: "Customer not found",
      });
    }

    const history = await Transaction.find({ customerId: customer._id }).sort({
      transactionDate: -1,
      createdAt: -1,
    });

    return res.json({
      success: true,
      data: {
        customer,
        transactions: history,
      },
    });
  } catch (error) {
    console.error("getCustomerHistory error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch customer history",
    });
  }
};

module.exports = {
  createCustomerHandler,
  listCustomers,
  getCustomerBalance,
  getCustomerHistory,
};
