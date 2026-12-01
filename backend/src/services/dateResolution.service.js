const TIMEZONE = "Asia/Kolkata";
const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

const WEEKDAY_MAP = {
  sunday: 0,
  monday: 1,
  tuesday: 2,
  wednesday: 3,
  thursday: 4,
  friday: 5,
  saturday: 6,
};

function getISTParts(date = new Date()) {
  const shifted = new Date(date.getTime() + IST_OFFSET_MS);
  return {
    year: shifted.getUTCFullYear(),
    month: shifted.getUTCMonth() + 1, // 1..12
    day: shifted.getUTCDate(), // 1..31
    dayOfWeek: shifted.getUTCDay(), // 0..6
  };
}

function istMidnightUtc(year, month1to12, day) {
  return new Date(Date.UTC(year, month1to12 - 1, day, 0, 0, 0, 0) - IST_OFFSET_MS);
}

function formatISTDate(utcDate) {
  const parts = getISTParts(utcDate);
  const mm = String(parts.month).padStart(2, "0");
  const dd = String(parts.day).padStart(2, "0");
  return `${parts.year}-${mm}-${dd}`;
}

function parseStrictISODate(dateStr) {
  if (!dateStr || typeof dateStr !== "string") return null;
  const match = dateStr.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return null;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);

  if (month < 1 || month > 12 || day < 1 || day > 31) return null;

  const utc = istMidnightUtc(year, month, day);
  const check = getISTParts(utc);
  if (check.year !== year || check.month !== month || check.day !== day) {
    return null; // Rejects invalid calendar dates like 2026-02-30
  }

  return { year, month, day, utc };
}

function resolveVoiceDateRange(extracted = {}, now = new Date()) {
  const todayParts = getISTParts(now);
  const { year, month, day, dayOfWeek } = todayParts;
  const dateType = extracted.dateType || "today";

  if (dateType === "tomorrow") {
    return {
      resolved: false,
      ambiguous: false,
      reason: "future_date",
      message: "Cannot query historical transactions for tomorrow.",
    };
  }

  if (dateType === "ambiguous") {
    return {
      resolved: false,
      ambiguous: true,
      reason: "ambiguous_date",
      message: "The date in your question is ambiguous. Please specify a clear date or range.",
    };
  }

  if (dateType === "today") {
    const startUtc = istMidnightUtc(year, month, day);
    const endExclusiveUtc = istMidnightUtc(year, month, day + 1);
    return {
      resolved: true,
      dateType: "today",
      label: `Today (${formatISTDate(startUtc)})`,
      startDate: formatISTDate(startUtc),
      endDate: formatISTDate(startUtc),
      startUtc,
      endExclusiveUtc,
      timezone: TIMEZONE,
    };
  }

  if (dateType === "yesterday") {
    const startUtc = istMidnightUtc(year, month, day - 1);
    const endExclusiveUtc = istMidnightUtc(year, month, day);
    return {
      resolved: true,
      dateType: "yesterday",
      label: `Yesterday (${formatISTDate(startUtc)})`,
      startDate: formatISTDate(startUtc),
      endDate: formatISTDate(startUtc),
      startUtc,
      endExclusiveUtc,
      timezone: TIMEZONE,
    };
  }

  if (dateType === "day_before_yesterday") {
    const startUtc = istMidnightUtc(year, month, day - 2);
    const endExclusiveUtc = istMidnightUtc(year, month, day - 1);
    return {
      resolved: true,
      dateType: "day_before_yesterday",
      label: formatISTDate(startUtc),
      startDate: formatISTDate(startUtc),
      endDate: formatISTDate(startUtc),
      startUtc,
      endExclusiveUtc,
      timezone: TIMEZONE,
    };
  }

  if (dateType === "this_week") {
    const diffToMonday = dayOfWeek === 0 ? 6 : dayOfWeek - 1;
    const startUtc = istMidnightUtc(year, month, day - diffToMonday);
    const endExclusiveUtc = istMidnightUtc(year, month, day + 1);
    const endInclusive = istMidnightUtc(year, month, day);
    return {
      resolved: true,
      dateType: "this_week",
      label: `This Week (${formatISTDate(startUtc)} to ${formatISTDate(endInclusive)})`,
      startDate: formatISTDate(startUtc),
      endDate: formatISTDate(endInclusive),
      startUtc,
      endExclusiveUtc,
      timezone: TIMEZONE,
    };
  }

  if (dateType === "last_week" || dateType === "previous_week") {
    const diffToMonday = dayOfWeek === 0 ? 6 : dayOfWeek - 1;
    const thisMonday = day - diffToMonday;
    const startUtc = istMidnightUtc(year, month, thisMonday - 7);
    const endExclusiveUtc = istMidnightUtc(year, month, thisMonday);
    const endInclusive = istMidnightUtc(year, month, thisMonday - 1);
    return {
      resolved: true,
      dateType: "last_week",
      label: `Last Week (${formatISTDate(startUtc)} to ${formatISTDate(endInclusive)})`,
      startDate: formatISTDate(startUtc),
      endDate: formatISTDate(endInclusive),
      startUtc,
      endExclusiveUtc,
      timezone: TIMEZONE,
    };
  }

  if (dateType === "this_month") {
    const startUtc = istMidnightUtc(year, month, 1);
    const endExclusiveUtc = istMidnightUtc(year, month, day + 1);
    const endInclusive = istMidnightUtc(year, month, day);
    return {
      resolved: true,
      dateType: "this_month",
      label: `This Month (${formatISTDate(startUtc)} to ${formatISTDate(endInclusive)})`,
      startDate: formatISTDate(startUtc),
      endDate: formatISTDate(endInclusive),
      startUtc,
      endExclusiveUtc,
      timezone: TIMEZONE,
    };
  }

  if (dateType === "last_month") {
    const startUtc = istMidnightUtc(year, month - 1, 1);
    const endExclusiveUtc = istMidnightUtc(year, month, 1);
    const endInclusive = istMidnightUtc(year, month, 0);
    return {
      resolved: true,
      dateType: "last_month",
      label: `Last Month (${formatISTDate(startUtc)} to ${formatISTDate(endInclusive)})`,
      startDate: formatISTDate(startUtc),
      endDate: formatISTDate(endInclusive),
      startUtc,
      endExclusiveUtc,
      timezone: TIMEZONE,
    };
  }

  if (dateType === "last_weekday") {
    const weekdayKey = String(extracted.weekday || "").toLowerCase().trim();
    if (!(weekdayKey in WEEKDAY_MAP)) {
      return {
        resolved: false,
        ambiguous: true,
        reason: "invalid_weekday",
        message: "Could not determine which weekday you meant. Please clarify.",
      };
    }
    const targetDow = WEEKDAY_MAP[weekdayKey];
    let diff = (dayOfWeek - targetDow + 7) % 7;
    if (diff === 0) diff = 7; // Always strictly in the past
    const startUtc = istMidnightUtc(year, month, day - diff);
    const endExclusiveUtc = istMidnightUtc(year, month, day - diff + 1);
    return {
      resolved: true,
      dateType: "last_weekday",
      label: `Last ${weekdayKey.charAt(0).toUpperCase() + weekdayKey.slice(1)} (${formatISTDate(startUtc)})`,
      startDate: formatISTDate(startUtc),
      endDate: formatISTDate(startUtc),
      startUtc,
      endExclusiveUtc,
      timezone: TIMEZONE,
    };
  }

  if (dateType === "specific_date") {
    const parsed = parseStrictISODate(extracted.startDate);
    if (!parsed) {
      return {
        resolved: false,
        ambiguous: true,
        reason: "invalid_specific_date",
        message: "The specified date is invalid or unclear. Please repeat the exact date.",
      };
    }
    const startUtc = parsed.utc;
    const endExclusiveUtc = istMidnightUtc(parsed.year, parsed.month, parsed.day + 1);
    return {
      resolved: true,
      dateType: "specific_date",
      label: formatISTDate(startUtc),
      startDate: formatISTDate(startUtc),
      endDate: formatISTDate(startUtc),
      startUtc,
      endExclusiveUtc,
      timezone: TIMEZONE,
    };
  }

  if (dateType === "date_range") {
    const parsedStart = parseStrictISODate(extracted.startDate);
    const parsedEnd = parseStrictISODate(extracted.endDate);
    if (!parsedStart || !parsedEnd) {
      return {
        resolved: false,
        ambiguous: true,
        reason: "invalid_date_range",
        message: "The date range is invalid or incomplete. Please specify both start and end dates.",
      };
    }
    if (parsedStart.utc > parsedEnd.utc) {
      return {
        resolved: false,
        ambiguous: true,
        reason: "inverted_date_range",
        message: "Start date cannot be after end date. Please clarify your date range.",
      };
    }
    const startUtc = parsedStart.utc;
    const endExclusiveUtc = istMidnightUtc(
      parsedEnd.year,
      parsedEnd.month,
      parsedEnd.day + 1
    );
    return {
      resolved: true,
      dateType: "date_range",
      label: `${formatISTDate(startUtc)} to ${formatISTDate(parsedEnd.utc)}`,
      startDate: formatISTDate(startUtc),
      endDate: formatISTDate(parsedEnd.utc),
      startUtc,
      endExclusiveUtc,
      timezone: TIMEZONE,
    };
  }

  return {
    resolved: false,
    ambiguous: true,
    reason: "unsupported_date_type",
    message: "Could not understand the date in your question. Please clarify.",
  };
}

module.exports = {
  TIMEZONE,
  getISTParts,
  istMidnightUtc,
  formatISTDate,
  parseStrictISODate,
  resolveVoiceDateRange,
};
