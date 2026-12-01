const { getISTParts, formatISTDate } = require("./dateResolution.service");

const VALID_INTENTS = [
  "add_sale",
  "add_expense",
  "add_udhar",
  "record_repayment",
  "check_customer_balance",
  "list_pending_udhar",
  "query_sales_summary",
  "query_expense_summary",
  "query_payment_breakdown",
  "query_top_udhar_customer",
  "query_repayments_summary",
  "unknown",
];

const VALID_DATE_TYPES = [
  "today",
  "yesterday",
  "day_before_yesterday",
  "tomorrow",
  "last_week",
  "previous_week",
  "this_week",
  "last_month",
  "this_month",
  "last_weekday",
  "specific_date",
  "date_range",
  "ambiguous",
];

const VALID_WEEKDAYS = [
  "sunday",
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
  "saturday",
];

const EXPENSE_CATEGORIES = [
  "Rent",
  "Electricity",
  "Transport",
  "Salary",
  "Inventory Purchase",
  "Maintenance",
  "Other",
];

const SYSTEM_PROMPT = `You are BolSetu, an AI extraction engine for Indian small business owners speaking in Gujarati, Hindi, or English (including transliterated text).
Your ONLY job is to extract structured JSON from the spoken transcript. Never invent numbers or payment breakdowns.

Return ONLY a single valid JSON object with these exact keys:
{
  "intent": one of ["add_sale", "add_expense", "add_udhar", "record_repayment", "check_customer_balance", "list_pending_udhar", "query_sales_summary", "query_expense_summary", "query_payment_breakdown", "query_top_udhar_customer", "query_repayments_summary", "unknown"],
  "amount": number or null,
  "cashAmount": number or null,
  "upiAmount": number or null,
  "otherAmount": number or null,
  "category": string or null,
  "customerName": string or null,
  "dateType": one of ["today", "yesterday", "day_before_yesterday", "tomorrow", "last_week", "previous_week", "this_week", "last_month", "this_month", "last_weekday", "specific_date", "date_range", "ambiguous"] or null,
  "weekday": one of ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"] or null,
  "startDate": "YYYY-MM-DD" or null,
  "endDate": "YYYY-MM-DD" or null,
  "transactionType": one of ["sale", "expense", "udhar", "repayment", "all"] or null,
  "requestedMetric": one of ["total", "count", "breakdown"] or null,
  "timezone": "Asia/Kolkata",
  "description": string,
  "transactionDate": ISO-8601 date string or null
}

Intent rules:
- "add_sale": user states/records a sale with an amount, even in past tense (e.g. "Aaj 5000 rupaye ki sale hui", "मैं कल के दिन में ₹20000 की सेल की थी", "Kal 10000 ki sale hui thi", "Aaje 8000 rupiya nu vechan thayu").
- "add_expense": user states/records spending/expense with an amount (e.g. "Aaj 500 rupaye petrol mein kharch hue", "Kal 2000 bijli bill bhara").
- "add_udhar": user gave credit / udhar to a customer (e.g. "Ramesh ko 1000 rupaye udhar diye", "Rameshbhai ne 2000 rupiya udhar aapya").
- "record_repayment": customer paid back money (e.g. "Ramesh ne 500 rupaye wapas kar diye"). Never classify repayment as add_sale.
- "check_customer_balance": user asks how much a specific customer owes (e.g. "Ramesh ka kitna udhar baki hai?").
- "list_pending_udhar": user asks total udhar or list of all customers with pending udhar (e.g. "Mere total customers ka kitna udhar baki hai?").
- "query_sales_summary": ONLY when user ASKS a question about total sales without stating an amount to record (e.g. "आज मेरी कुल बिक्री कितनी हुई?", "कल मेरी कितनी बिक्री हुई थी?", "29 नवंबर को कितनी बिक्री हुई थी?", "How much did I sell yesterday?").
- "query_expense_summary": ONLY when user ASKS a question about total expenses (e.g. "आज कितना खर्च हुआ?", "पिछले महीने कुल कितना खर्च हुआ?", "ગયા મહિને કેટલો ખર્ચ થયો હતો?").
- "query_payment_breakdown": user asks how much was received in cash vs UPI (e.g. "नकद और UPI से कितनी बिक्री हुई?", "કેટલા રૂપિયા રોકડ અને UPI માં મળ્યા?").
- "query_top_udhar_customer": user asks which customer owes the highest udhar (e.g. "सबसे ज्यादा उधार किस ग्राहक का बाकी है?").
- "query_repayments_summary": user asks how many customers repaid or how much repayment was received (e.g. "आज कितने ग्राहकों ने पैसे वापस किए?").
- "unknown": anything else unrelated or unclear.

Date extraction rules (CRITICAL - never invent or calculate totals):
- You will be given CurrentDateIST (YYYY-MM-DD) in the user message. Use its year ONLY when a user gives a month+day without a year (e.g. "29 November" -> YYYY-11-29).
- "आज" / "આજે" / "today" -> dateType: "today"
- "कल" (past context like "कल कितनी बिक्री हुई थी") / "કાલે" / "yesterday" -> dateType: "yesterday"
- "परसों" (past context) / "દિવસ પહેલા" / "day before yesterday" -> dateType: "day_before_yesterday"
- "कल" (future context) / "tomorrow" -> dateType: "tomorrow"
- "पिछले रविवार" / "ગયા રવિવારે" / "last Sunday" -> dateType: "last_weekday", weekday: "sunday" (similarly for monday..saturday)
- "पिछले हफ्ते" / "ગયા અઠવાડિયે" / "last week" / "previous week" -> dateType: "last_week"
- "इस हफ्ते" / "આ અઠવાડિયે" / "this week" -> dateType: "this_week"
- "पिछले महीने" / "ગયા મહિને" / "last month" -> dateType: "last_month"
- "इस महीने" / "આ મહિને" / "this month" -> dateType: "this_month"
- Specific date (e.g. "29 नवंबर", "29 નવેમ્બરે", "29/11/2026", "November 29") -> dateType: "specific_date", startDate: "YYYY-MM-DD"
- Date range (e.g. "25 नवंबर से 30 नवंबर तक", "1 December se 5 December tak", "between November 25 and November 30") -> dateType: "date_range", startDate: "YYYY-MM-DD", endDate: "YYYY-MM-DD"
- If a date is clearly invalid or ambiguous (e.g. "30 February", "some day last year", "us din"), set dateType: "ambiguous".
- If NO date is mentioned at all in a query, set dateType: null.

Payment breakdown rules (CRITICAL):
- ONLY populate cashAmount, upiAmount, or otherAmount if the user explicitly mentions cash, UPI (GPay/PhonePe/Paytm/online), or another method (card/bank/cheque).
- If the user does NOT specify a payment breakdown (e.g. "Aaj 5000 rupaye ki sale hui"), set cashAmount: null, upiAmount: null, otherAmount: null.

Expense category rules:
- For "add_expense", choose the closest category from: ["Rent", "Electricity", "Transport", "Salary", "Inventory Purchase", "Maintenance", "Other"].
- Petrol/diesel/delivery/auto/transport -> "Transport".
- Bijli/electricity/light bill -> "Electricity".
- Kiraya/bhada/rent -> "Rent".
- Pagar/salary/staff -> "Salary".
- Maal/stock/inventory kharida -> "Inventory Purchase".
- Repair/safai/maintenance -> "Maintenance".
- For "add_sale", set category to "Sales".
- For "add_udhar", set category to "Udhar".
- For "record_repayment", set category to "Repayment".

Return ONLY raw JSON. No markdown fences or commentary.`;

function toNullableNumber(value) {
  if (value === null || value === undefined || value === "") return null;
  const num = Number(value);
  return Number.isFinite(num) ? num : null;
}

function normalizeCategory(intent, rawCategory) {
  if (intent === "add_sale") return "Sales";
  if (intent === "add_udhar") return "Udhar";
  if (intent === "record_repayment") return "Repayment";
  if (intent === "add_expense") {
    if (!rawCategory) return "Other";
    const match = EXPENSE_CATEGORIES.find(
      (cat) => cat.toLowerCase() === String(rawCategory).trim().toLowerCase()
    );
    return match || "Other";
  }
  return rawCategory || "General";
}

async function extractIntentFromTranscript(transcript, language) {
  const ollamaUrl = process.env.OLLAMA_URL || "http://127.0.0.1:11434";
  const model = process.env.OLLAMA_MODEL || "qwen3:8b";
  const now = new Date();
  const istDateStr = formatISTDate(now);
  const istWeekday = VALID_WEEKDAYS[getISTParts(now).dayOfWeek];

  let response;
  try {
    response = await fetch(`${ollamaUrl}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model,
        stream: false,
        think: false,
        format: "json",
        messages: [
          { role: "system", content: SYSTEM_PROMPT },
          {
            role: "user",
            content: `Language: ${language || "unknown"}\nCurrentDateIST: ${istDateStr} (${istWeekday}, Asia/Kolkata)\nTranscript: "${transcript}"`,
          },
        ],
      }),
    });
  } catch (err) {
    throw new Error(`Cannot reach Ollama at ${ollamaUrl}: ${err.message}`);
  }

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`Ollama error (${response.status}): ${errorText}`);
  }

  const data = await response.json();
  const rawContent = data?.message?.content?.trim();

  if (!rawContent) {
    throw new Error("Empty response from Ollama");
  }

  let parsed;
  try {
    parsed = JSON.parse(rawContent);
  } catch {
    throw new Error("Ollama returned invalid JSON");
  }

  let intent = VALID_INTENTS.includes(parsed.intent)
    ? parsed.intent
    : "unknown";

  const amount = toNullableNumber(parsed.amount);

  // Safeguard: if user stated a concrete amount without asking a question, treat it as a write intent, not a query
  const isQuestion = /(कितनी|कितना|कितने|કેટલી|કેટલો|કેટલા|how much|how many|\?)/i.test(
    transcript
  );
  if (!isQuestion && amount !== null && amount > 0) {
    if (intent === "query_sales_summary") intent = "add_sale";
    else if (intent === "query_expense_summary") intent = "add_expense";
    else if (intent === "query_repayments_summary") intent = "record_repayment";
  }

  const dateType = VALID_DATE_TYPES.includes(parsed.dateType)
    ? parsed.dateType
    : "today";

  const weekday = VALID_WEEKDAYS.includes(
    String(parsed.weekday || "").toLowerCase()
  )
    ? String(parsed.weekday).toLowerCase()
    : null;

  let cashAmount = toNullableNumber(parsed.cashAmount);
  let upiAmount = toNullableNumber(parsed.upiAmount);
  let otherAmount = toNullableNumber(parsed.otherAmount);

  // Never allow AI to invent a payment breakdown when no payment method was mentioned
  if (intent === "add_sale") {
    const hasPaymentKeyword =
      /(\b(cash|nakad|rokad|upi|gpay|phonepe|paytm|online|card|bank|cheque)\b|नकद|रोकड|રોકડ)/i.test(
        transcript
      );
    if (!hasPaymentKeyword) {
      cashAmount = null;
      upiAmount = null;
      otherAmount = null;
    }
  }

  return {
    intent,
    amount,
    cashAmount,
    upiAmount,
    otherAmount,
    category: normalizeCategory(intent, parsed.category),
    customerName: parsed.customerName
      ? String(parsed.customerName).trim()
      : null,
    dateType,
    weekday,
    startDate: parsed.startDate ? String(parsed.startDate).trim() : null,
    endDate: parsed.endDate ? String(parsed.endDate).trim() : null,
    transactionType: parsed.transactionType || null,
    requestedMetric: parsed.requestedMetric || null,
    timezone: "Asia/Kolkata",
    description: parsed.description
      ? String(parsed.description).trim()
      : transcript,
    transactionDate: parsed.transactionDate || new Date().toISOString(),
  };
}

module.exports = {
  extractIntentFromTranscript,
  VALID_INTENTS,
  EXPENSE_CATEGORIES,
};
