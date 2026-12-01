import { useState, useRef, useEffect } from "react";
import {
  Mic,
  MicOff,
  Volume2,
  Trash2,
  CheckCircle2,
  XCircle,
  Loader2,
  Users,
} from "lucide-react";

const API_BASE = "http://localhost:5001/api/voice";

function buildSpokenMessage(lang, key, params = {}) {
  const {
    amount = 0,
    name = "",
    category = "",
    count = 0,
    cash = 0,
    upi = 0,
  } = params;

  const messages = {
    "gu-IN": {
      sale: `₹${amount} nu vechan save thai gayu chhe.`,
      expense: `₹${amount} no ${category} kharch save thai gayo chhe.`,
      udhar: `${name} na ₹${amount} udhar save thai gaya chhe.`,
      repayment: `${name} na ₹${amount} jama thai gaya chhe.`,
      balance: `${name} no baki udhar ₹${amount} chhe.`,
      pending: `Kul ${count} grahako no kul baki udhar ₹${amount} chhe.`,
      query_sales: `Kul vechan ₹${amount} thayu chhe, kul ${count} vechan.`,
      query_expenses: `Kul kharch ₹${amount} thayo chhe.`,
      query_payment: `Rokad ₹${cash} ane UPI ₹${upi} malya chhe.`,
      query_top_udhar: name
        ? `Sauthi vadhu udhar ${name} no ₹${amount} baki chhe.`
        : "Koi grahak no udhar baki nathi.",
      query_repayments: `Kul ${count} grahako e ₹${amount} pacha aapya chhe.`,
      clarify_date: "Tarikh spasht nathi. Krupaya chokkas tarikh fari bolo.",
      unknown: "Tamari vaat samjai nahi. Krupaya fari bolo.",
    },
    "hi-IN": {
      sale: `₹${amount} ki sale save ho gayi hai.`,
      expense: `₹${amount} ka ${category} kharch save ho gaya hai.`,
      udhar: `${name} ka ₹${amount} udhar save ho gaya hai.`,
      repayment: `${name} ke ₹${amount} jama ho gaye hain.`,
      balance: `${name} ka baki udhar ₹${amount} hai.`,
      pending: `Kul ${count} grahakon ka kul udhar ₹${amount} hai.`,
      query_sales: `Kul bikri ₹${amount} hui hai, kul ${count} transactions.`,
      query_expenses: `Kul kharch ₹${amount} hua hai.`,
      query_payment: `Cash ₹${cash} aur UPI ₹${upi} se bikri hui hai.`,
      query_top_udhar: name
        ? `Sabse zyada udhar ${name} ka ₹${amount} baki hai.`
        : "Kisi grahak ka udhar baki nahi hai.",
      query_repayments: `Kul ${count} grahakon ne ₹${amount} wapas kiye hain.`,
      clarify_date: "Tarikh spasht nahi hai. Kripya sahi tarikh dobara bolein.",
      unknown: "Aapki baat samajh nahi aayi. Kripya dobara bolein.",
    },
    "en-IN": {
      sale: `Sale of ₹${amount} has been saved.`,
      expense: `${category} expense of ₹${amount} has been saved.`,
      udhar: `Credit of ₹${amount} for ${name} has been saved.`,
      repayment: `Repayment of ₹${amount} from ${name} has been recorded.`,
      balance: `${name} has an outstanding balance of ₹${amount}.`,
      pending: `Total pending udhar across ${count} customers is ₹${amount}.`,
      query_sales: `Total sales are ₹${amount} across ${count} transactions.`,
      query_expenses: `Total expenses are ₹${amount}.`,
      query_payment: `You received ₹${cash} in cash and ₹${upi} via UPI.`,
      query_top_udhar: name
        ? `${name} has the highest outstanding balance of ₹${amount}.`
        : "No customers have an outstanding balance.",
      query_repayments: `${count} repayments totaling ₹${amount} were received.`,
      clarify_date: "The date is unclear. Please specify the exact date or range.",
      unknown: "Could not understand the command. Please try again.",
    },
  };

  return (messages[lang] || messages["en-IN"])[key] || "";
}

export default function VoiceAssistant() {
  const [listening, setListening] = useState(false);
  const [language, setLanguage] = useState("gu-IN");
  const [transcript, setTranscript] = useState("");
  const [error, setError] = useState("");
  const [processing, setProcessing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [pendingAction, setPendingAction] = useState(null);
  const [selectedCustomerId, setSelectedCustomerId] = useState("");
  const [createNewCustomer, setCreateNewCustomer] = useState(false);
  const [queryResult, setQueryResult] = useState(null);
  const [savedNotice, setSavedNotice] = useState("");
  const [lastSpokenText, setLastSpokenText] = useState("");

  const recognitionRef = useRef(null);
  const shouldListenRef = useRef(false);
  const isStartingRef = useRef(false);
  const restartTimerRef = useRef(null);
  const finalTranscriptRef = useRef("");

  useEffect(() => {
    return () => {
      shouldListenRef.current = false;
      if (restartTimerRef.current) {
        clearTimeout(restartTimerRef.current);
      }
      recognitionRef.current?.stop();
    };
  }, []);

  const speakText = (text) => {
    if (!text) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = language;
    window.speechSynthesis.speak(utterance);
    setLastSpokenText(text);
  };

  const launchRecognitionSession = () => {
    if (!shouldListenRef.current || isStartingRef.current || recognitionRef.current) {
      return;
    }

    const SpeechRecognition =
      window.SpeechRecognition || window.webkitSpeechRecognition;

    if (!SpeechRecognition) {
      shouldListenRef.current = false;
      setListening(false);
      setError("Speech recognition is not supported. Please use Chrome.");
      return;
    }

    isStartingRef.current = true;
    const recognition = new SpeechRecognition();
    recognition.lang = language;
    recognition.continuous = true;
    recognition.interimResults = true;

    recognition.onstart = () => {
      isStartingRef.current = false;
      setListening(true);
      setError("");
      setSavedNotice("");
    };

    recognition.onresult = (event) => {
      let interimText = "";

      for (let i = event.resultIndex; i < event.results.length; i++) {
        const segment = event.results[i][0].transcript;
        if (event.results[i].isFinal) {
          const cleanSegment = segment.trim();
          if (cleanSegment) {
            finalTranscriptRef.current = finalTranscriptRef.current
              ? `${finalTranscriptRef.current} ${cleanSegment}`
              : cleanSegment;
          }
        } else {
          interimText += segment;
        }
      }

      const combined = [finalTranscriptRef.current, interimText.trim()]
        .filter(Boolean)
        .join(" ");
      setTranscript(combined);
    };

    recognition.onerror = (event) => {
      isStartingRef.current = false;
      const errCode = event.error;

      if (errCode === "not-allowed" || errCode === "service-not-allowed") {
        shouldListenRef.current = false;
        setListening(false);
        setError("Microphone permission denied. Please allow microphone access.");
        return;
      }

      if (errCode === "audio-capture") {
        shouldListenRef.current = false;
        setListening(false);
        setError("No microphone found. Please check your audio device.");
        return;
      }

      if (errCode === "network") {
        shouldListenRef.current = false;
        setListening(false);
        setError("Speech recognition network error. Please check your connection.");
        return;
      }

      if (errCode === "no-speech" || errCode === "aborted") {
        return;
      }

      setError(`Voice error: ${errCode}`);
    };

    recognition.onend = () => {
      isStartingRef.current = false;
      recognitionRef.current = null;

      if (shouldListenRef.current) {
        if (restartTimerRef.current) {
          clearTimeout(restartTimerRef.current);
        }
        restartTimerRef.current = setTimeout(() => {
          launchRecognitionSession();
        }, 150);
      } else {
        setListening(false);
      }
    };

    recognitionRef.current = recognition;
    try {
      recognition.start();
    } catch (err) {
      isStartingRef.current = false;
      recognitionRef.current = null;
      shouldListenRef.current = false;
      setListening(false);
      setError(`Could not start voice recognition: ${err.message}`);
    }
  };

  const startListening = () => {
    if (shouldListenRef.current || listening) return;

    if (restartTimerRef.current) {
      clearTimeout(restartTimerRef.current);
      restartTimerRef.current = null;
    }

    // Preserve any existing transcript if user resumes recording without clearing
    if (transcript.trim() && !finalTranscriptRef.current) {
      finalTranscriptRef.current = transcript.trim();
    }

    shouldListenRef.current = true;
    launchRecognitionSession();
  };

  const stopListening = () => {
    shouldListenRef.current = false;
    isStartingRef.current = false;

    if (restartTimerRef.current) {
      clearTimeout(restartTimerRef.current);
      restartTimerRef.current = null;
    }

    recognitionRef.current?.stop();
    setListening(false);
  };

  const speakResponse = () => {
    if (lastSpokenText) {
      speakText(lastSpokenText);
      return;
    }
    if (!transcript) return;
    speakText("Tamari vaat samjai gai. " + transcript);
  };

  const clearTranscript = () => {
    finalTranscriptRef.current = "";
    setTranscript("");
    setError("");
    setPendingAction(null);
    setQueryResult(null);
    setSavedNotice("");
    setSelectedCustomerId("");
    setCreateNewCustomer(false);
  };

  const sendTranscript = async () => {
    if (!transcript.trim()) return;

    setProcessing(true);
    setError("");
    setPendingAction(null);
    setQueryResult(null);
    setSavedNotice("");
    setSelectedCustomerId("");
    setCreateNewCustomer(false);

    try {
      const response = await fetch(`${API_BASE}/process`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ transcript, language }),
      });

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Failed to process voice");
      }

      const data = result.data;

      if (!result.requiresConfirmation) {
        setQueryResult(data);

        if (data.intent === "check_customer_balance" && data.found && !data.ambiguous) {
          speakText(
            buildSpokenMessage(language, "balance", {
              name: data.customer.name,
              amount: data.customer.outstandingBalance,
            })
          );
        } else if (data.intent === "list_pending_udhar") {
          speakText(
            buildSpokenMessage(language, "pending", {
              count: data.customers.length,
              amount: data.totalOutstanding,
            })
          );
        } else if (data.needsClarification) {
          speakText(buildSpokenMessage(language, "clarify_date"));
        } else if (data.intent === "query_sales_summary") {
          speakText(
            buildSpokenMessage(language, "query_sales", {
              amount: data.totalSales,
              count: data.salesCount,
            })
          );
        } else if (data.intent === "query_expense_summary") {
          speakText(
            buildSpokenMessage(language, "query_expenses", {
              amount: data.totalExpenses,
            })
          );
        } else if (data.intent === "query_payment_breakdown") {
          speakText(
            buildSpokenMessage(language, "query_payment", {
              cash: data.cashSales,
              upi: data.upiSales,
            })
          );
        } else if (data.intent === "query_top_udhar_customer") {
          speakText(
            buildSpokenMessage(language, "query_top_udhar", {
              name: data.topCustomer?.name || "",
              amount: data.topCustomer?.outstandingBalance || 0,
            })
          );
        } else if (data.intent === "query_repayments_summary") {
          speakText(
            buildSpokenMessage(language, "query_repayments", {
              count: data.repaymentCount,
              amount: data.repaymentTotal,
            })
          );
        } else if (data.intent === "unknown") {
          speakText(buildSpokenMessage(language, "unknown"));
        }
        return;
      }

      setPendingAction(data);
      if (data.customer?._id) {
        setSelectedCustomerId(data.customer._id);
      }
      if (data.intent === "add_udhar" && data.customerStatus === "not_found") {
        setCreateNewCustomer(true);
      }
    } catch (err) {
      console.error("Backend error:", err);
      setError(err.message || "Could not connect to backend");
    } finally {
      setProcessing(false);
    }
  };

  const cancelPending = () => {
    setPendingAction(null);
    setSelectedCustomerId("");
    setCreateNewCustomer(false);
  };

  const confirmAndSave = async () => {
    if (!pendingAction) return;

    setSaving(true);
    setError("");

    try {
      const payload = {
        ...pendingAction,
        customerId: selectedCustomerId || pendingAction.customer?._id || undefined,
        createNewCustomer,
      };

      const response = await fetch(`${API_BASE}/confirm`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Failed to save transaction");
      }

      const saved = result.data;
      const customer = result.customer;

      let spoken = "";
      if (saved.type === "sale") {
        spoken = buildSpokenMessage(language, "sale", { amount: saved.amount });
        setSavedNotice(`Sale of ₹${saved.amount} saved to MongoDB!`);
      } else if (saved.type === "expense") {
        spoken = buildSpokenMessage(language, "expense", {
          amount: saved.amount,
          category: saved.category,
        });
        setSavedNotice(`Expense of ₹${saved.amount} (${saved.category}) saved!`);
      } else if (saved.type === "udhar") {
        spoken = buildSpokenMessage(language, "udhar", {
          name: customer?.name || saved.customerName,
          amount: saved.amount,
        });
        setSavedNotice(
          `Udhar of ₹${saved.amount} added for ${customer?.name}. New balance: ₹${customer?.outstandingBalance}`
        );
      } else if (saved.type === "repayment") {
        spoken = buildSpokenMessage(language, "repayment", {
          name: customer?.name || saved.customerName,
          amount: saved.amount,
        });
        setSavedNotice(
          `Repayment of ₹${saved.amount} recorded for ${customer?.name}. Remaining balance: ₹${customer?.outstandingBalance}`
        );
      }

      if (spoken) speakText(spoken);
      setPendingAction(null);
      setSelectedCustomerId("");
      setCreateNewCustomer(false);
    } catch (err) {
      console.error("Save error:", err);
      setError(err.message || "Could not save transaction");
    } finally {
      setSaving(false);
    }
  };

  const renderConfirmationCard = () => {
    if (!pendingAction) return null;

    const { intent } = pendingAction;

    const titles = {
      add_sale: "Confirm Sale",
      add_expense: "Confirm Expense",
      add_udhar: "Confirm Customer Udhar",
      record_repayment: "Confirm Repayment",
    };

    const isRepaymentBlocked =
      intent === "record_repayment" &&
      (pendingAction.customerStatus === "not_found" ||
        pendingAction.insufficientBalance ||
        (pendingAction.customerStatus === "ambiguous" && !selectedCustomerId));

    const isUdharBlocked =
      intent === "add_udhar" &&
      pendingAction.customerStatus === "ambiguous" &&
      !selectedCustomerId;

    return (
      <div className="mt-4 rounded-2xl border border-green-200 bg-green-50 p-4">
        <div className="mb-2 flex items-center justify-between">
          <h4 className="font-semibold text-green-900">
            {titles[intent] || "Confirm Transaction"}
          </h4>
          <span className="rounded-full bg-green-200 px-2.5 py-0.5 text-xs font-medium text-green-900">
            {pendingAction.category}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2 text-sm text-gray-700">
          <div>
            <span className="font-medium">Amount:</span> ₹{pendingAction.amount}
          </div>

          {intent === "add_sale" && (
            <>
              {pendingAction.cashAmount !== null && (
                <div>
                  <span className="font-medium">Cash:</span> ₹{pendingAction.cashAmount}
                </div>
              )}
              {pendingAction.upiAmount !== null && (
                <div>
                  <span className="font-medium">UPI:</span> ₹{pendingAction.upiAmount}
                </div>
              )}
              {pendingAction.otherAmount !== null && (
                <div>
                  <span className="font-medium">Other:</span> ₹{pendingAction.otherAmount}
                </div>
              )}
            </>
          )}

          {(intent === "add_udhar" || intent === "record_repayment") && (
            <div>
              <span className="font-medium">Customer:</span>{" "}
              {pendingAction.customer?.name || pendingAction.customerName}
            </div>
          )}

          <div className="col-span-2">
            <span className="font-medium">Summary:</span>{" "}
            {pendingAction.description}
          </div>
        </div>

        {pendingAction.customerStatus === "ambiguous" &&
          pendingAction.candidates?.length > 0 && (
            <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm">
              <p className="font-medium text-amber-900 mb-2">
                Multiple customers match "{pendingAction.customerName}". Select one:
              </p>
              <select
                value={selectedCustomerId}
                onChange={(e) => setSelectedCustomerId(e.target.value)}
                className="w-full rounded-lg border border-amber-300 bg-white p-2 text-gray-800"
              >
                <option value="">-- Choose customer --</option>
                {pendingAction.candidates.map((c) => (
                  <option key={c._id} value={c._id}>
                    {c.name} (Balance: ₹{c.outstandingBalance})
                  </option>
                ))}
              </select>
            </div>
          )}

        {intent === "add_udhar" && pendingAction.customerStatus === "not_found" && (
          <div className="mt-3 rounded-xl border border-blue-200 bg-blue-50 p-3 text-sm text-blue-900">
            Customer <strong>{pendingAction.customerName}</strong> does not exist yet.
            Confirming will create this customer and add ₹{pendingAction.amount} udhar.
          </div>
        )}

        {intent === "record_repayment" &&
          pendingAction.customerStatus === "not_found" && (
            <div className="mt-3 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
              No customer found matching "{pendingAction.customerName}". Cannot record repayment.
            </div>
          )}

        {intent === "record_repayment" && pendingAction.insufficientBalance && (
          <div className="mt-3 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
            Repayment (₹{pendingAction.amount}) exceeds {pendingAction.customer?.name}'s
            outstanding balance (₹{pendingAction.customer?.outstandingBalance}).
          </div>
        )}

        <div className="mt-3 flex gap-2">
          <button
            onClick={confirmAndSave}
            disabled={saving || isRepaymentBlocked || isUdharBlocked}
            className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-green-700 py-2.5 text-sm font-medium text-white hover:bg-green-800 disabled:opacity-40"
          >
            <CheckCircle2 size={18} />
            {saving ? "Saving..." : "Confirm"}
          </button>
          <button
            onClick={cancelPending}
            disabled={saving}
            className="flex items-center justify-center gap-1 rounded-xl border border-gray-300 bg-white px-4 py-2.5 text-sm font-medium text-gray-700 hover:bg-gray-100 disabled:opacity-40"
          >
            <XCircle size={18} />
            Cancel
          </button>
        </div>
      </div>
    );
  };

  const renderQueryResult = () => {
    if (!queryResult) return null;

    if (queryResult.intent === "unknown") {
      return (
        <div className="mt-4 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          {queryResult.message}
        </div>
      );
    }

    if (queryResult.intent === "check_customer_balance") {
      return (
        <div className="mt-4 rounded-2xl border border-blue-200 bg-blue-50 p-4 text-sm text-blue-950">
          {!queryResult.found ? (
            <p>{queryResult.message}</p>
          ) : queryResult.ambiguous ? (
            <div>
              <p className="font-semibold mb-2">
                Multiple customers match "{queryResult.customerName}":
              </p>
              <ul className="space-y-1">
                {queryResult.candidates.map((c) => (
                  <li key={c._id} className="flex justify-between">
                    <span>{c.name}</span>
                    <span className="font-semibold">₹{c.outstandingBalance}</span>
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <div className="flex items-center justify-between">
              <span className="font-medium">
                {queryResult.customer.name}'s Outstanding Udhar:
              </span>
              <span className="text-lg font-bold">
                ₹{queryResult.customer.outstandingBalance}
              </span>
            </div>
          )}
        </div>
      );
    }

    if (queryResult.intent === "list_pending_udhar") {
      return (
        <div className="mt-4 rounded-2xl border border-blue-200 bg-blue-50 p-4 text-sm text-blue-950">
          <div className="mb-2 flex items-center justify-between">
            <span className="flex items-center gap-1.5 font-semibold">
              <Users size={16} />
              Pending Customer Udhar
            </span>
            <span className="font-bold">Total: ₹{queryResult.totalOutstanding}</span>
          </div>
          {queryResult.customers.length === 0 ? (
            <p className="text-blue-800">No pending customer udhar.</p>
          ) : (
            <ul className="space-y-1">
              {queryResult.customers.map((c) => (
                <li key={c._id} className="flex justify-between border-t border-blue-100 pt-1">
                  <span>{c.name}</span>
                  <span className="font-medium">₹{c.outstandingBalance}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      );
    }

    if (queryResult.needsClarification) {
      return (
        <div className="mt-4 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          {queryResult.message}
        </div>
      );
    }

    if (queryResult.intent === "query_sales_summary") {
      return (
        <div className="mt-4 rounded-2xl border border-green-200 bg-green-50 p-4 text-sm text-green-950">
          <div className="flex items-center justify-between">
            <span className="font-medium">
              Sales ({queryResult.dateLabel || queryResult.range}):
            </span>
            <span className="text-lg font-bold">₹{queryResult.totalSales}</span>
          </div>
          <p className="mt-1 text-xs text-green-800">
            {queryResult.salesCount} sale(s) • Cash: ₹{queryResult.cashSales} • UPI: ₹{queryResult.upiSales}
          </p>
        </div>
      );
    }

    if (queryResult.intent === "query_expense_summary") {
      return (
        <div className="mt-4 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-950">
          <div className="flex items-center justify-between">
            <span className="font-medium">
              Expenses ({queryResult.dateLabel || queryResult.range}):
            </span>
            <span className="text-lg font-bold">₹{queryResult.totalExpenses}</span>
          </div>
          <p className="mt-1 text-xs text-rose-800">
            {queryResult.expenseCount} expense entry(ies)
          </p>
        </div>
      );
    }

    if (queryResult.intent === "query_payment_breakdown") {
      return (
        <div className="mt-4 rounded-2xl border border-blue-200 bg-blue-50 p-4 text-sm text-blue-950">
          <p className="font-semibold mb-2">
            Payment Breakdown ({queryResult.dateLabel || queryResult.range})
          </p>
          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="rounded-xl bg-white p-2">
              <div className="text-xs text-gray-500">Cash</div>
              <div className="font-bold text-gray-900">₹{queryResult.cashSales}</div>
            </div>
            <div className="rounded-xl bg-white p-2">
              <div className="text-xs text-gray-500">UPI</div>
              <div className="font-bold text-gray-900">₹{queryResult.upiSales}</div>
            </div>
            <div className="rounded-xl bg-white p-2">
              <div className="text-xs text-gray-500">Total Sales</div>
              <div className="font-bold text-green-700">₹{queryResult.totalSales}</div>
            </div>
          </div>
        </div>
      );
    }

    if (queryResult.intent === "query_top_udhar_customer") {
      return (
        <div className="mt-4 rounded-2xl border border-purple-200 bg-purple-50 p-4 text-sm text-purple-950">
          {!queryResult.topCustomer ? (
            <p>No pending customer udhar.</p>
          ) : (
            <div className="flex items-center justify-between">
              <span className="font-medium">
                Highest Udhar: {queryResult.topCustomer.name}
              </span>
              <span className="text-lg font-bold">
                ₹{queryResult.topCustomer.outstandingBalance}
              </span>
            </div>
          )}
        </div>
      );
    }

    if (queryResult.intent === "query_repayments_summary") {
      return (
        <div className="mt-4 rounded-2xl border border-blue-200 bg-blue-50 p-4 text-sm text-blue-950">
          <div className="flex items-center justify-between">
            <span className="font-medium">
              Repayments ({queryResult.dateLabel || queryResult.range}):
            </span>
            <span className="text-lg font-bold">₹{queryResult.repaymentTotal}</span>
          </div>
          <p className="mt-1 text-xs text-blue-800">
            {queryResult.repaymentCount} customer repayment(s) recorded
          </p>
        </div>
      );
    }

    return null;
  };

  return (
    <div className="min-h-screen bg-stone-50 flex items-center justify-center p-5">
      <div className="w-full max-w-xl rounded-3xl bg-white p-8 shadow-xl">

        <div className="text-center mb-8">
          <div className="mx-auto mb-3 flex h-16 w-16 items-center justify-center rounded-2xl bg-green-100 text-green-700">
            <Mic size={32} />
          </div>

          <h1 className="text-3xl font-bold text-gray-900">
            BolSetu
          </h1>

          <p className="mt-2 text-gray-500">
            Your Business, Just Speak.
          </p>
        </div>

        <label className="mb-2 block text-sm font-medium text-gray-700">
          Select your language
        </label>

        <select
          value={language}
          onChange={(e) => setLanguage(e.target.value)}
          disabled={listening}
          className="w-full rounded-xl border border-gray-200 bg-white p-3 outline-none focus:border-green-500"
        >
          <option value="gu-IN">Gujarati</option>
          <option value="hi-IN">Hindi</option>
          <option value="en-IN">English</option>
        </select>

        <div className="my-8 flex flex-col items-center">
          <button
            onClick={listening ? stopListening : startListening}
            aria-label={listening ? "Stop recording" : "Start recording"}
            title={listening ? "Stop recording" : "Tap to speak"}
            className={`flex h-24 w-24 items-center justify-center rounded-full text-white shadow-lg transition ${
              listening
                ? "bg-red-500 animate-pulse"
                : "bg-green-600 hover:bg-green-700"
            }`}
          >
            {listening ? <MicOff size={36} /> : <Mic size={36} />}
          </button>

          <p className="mt-4 font-medium text-gray-700">
            {listening ? "Listening... Tap to stop recording" : "Tap to speak"}
          </p>

          <p className="mt-1 text-xs text-gray-400">
            Speak in your preferred language
          </p>
        </div>

        <div className="rounded-2xl border border-gray-200 bg-gray-50 p-5">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="font-semibold text-gray-800">
              Recognized Speech
            </h3>

            <button onClick={clearTranscript} title="Clear text">
              <Trash2 size={18} className="text-gray-400" />
            </button>
          </div>

          <p className="min-h-16 whitespace-pre-wrap text-gray-700">
            {transcript || "Your speech will appear here..."}
          </p>
        </div>

        <button
          onClick={sendTranscript}
          disabled={!transcript.trim() || processing || listening}
          className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl bg-green-600 p-3 font-medium text-white hover:bg-green-700 disabled:opacity-40"
        >
          {processing ? (
            <>
              <Loader2 size={18} className="animate-spin" />
              Analyzing with Ollama...
            </>
          ) : (
            "Process My Voice"
          )}
        </button>

        {renderConfirmationCard()}
        {renderQueryResult()}

        {savedNotice && (
          <p className="mt-3 rounded-xl bg-emerald-50 p-3 text-sm font-medium text-emerald-700">
            {savedNotice}
          </p>
        )}

        {error && (
          <p className="mt-3 text-sm text-red-600">{error}</p>
        )}

        <button
          onClick={speakResponse}
          disabled={!transcript && !lastSpokenText}
          className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-gray-900 py-3 text-white hover:bg-gray-800 disabled:opacity-40"
        >
          <Volume2 size={20} />
          Play Voice Response
        </button>

      </div>
    </div>
  );
}
