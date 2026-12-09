/** Money is stored as integer paise (1 rupee = 100 paise). Never do float maths on rupees. */

/** Parses a rupee amount typed by a user ("1,250.50") into integer paise. Returns null when invalid, zero or negative. */
export function parseAmountToPaise(input: string): number | null {
  const cleaned = input.replaceAll(",", "").replaceAll("₹", "").trim();
  const match = /^(\d{1,10})(?:\.(\d{1,2}))?$/.exec(cleaned);
  if (!match) return null;
  const rupees = Number.parseInt(match[1] ?? "0", 10);
  const fraction = (match[2] ?? "").padEnd(2, "0");
  const paise = rupees * 100 + (fraction === "" ? 0 : Number.parseInt(fraction, 10));
  return paise > 0 ? paise : null;
}

/** Turns paise back into an editable rupee string, e.g. 12550 -> "125.50". */
export function paiseToInput(paise: number): string {
  const rupees = Math.trunc(paise / 100);
  const rest = Math.abs(paise % 100);
  return rest === 0 ? String(rupees) : `${rupees}.${String(rest).padStart(2, "0")}`;
}

export function formatINR(paise: number): string {
  const whole = paise % 100 === 0;
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: whole ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(paise / 100);
}

/**
 * Formats a stored INR amount for display. When the preferred currency is not INR and a rate
 * (units of that currency per 1 INR) is known, the value is converted for display only.
 */
export function formatMoney(paise: number, currency: string, ratePerInr: number | null): string {
  if (currency === "INR" || ratePerInr === null) return formatINR(paise);
  try {
    return new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency,
      maximumFractionDigits: 2,
    }).format((paise / 100) * ratePerInr);
  } catch {
    return formatINR(paise);
  }
}

/** Short axis labels: 12500 rupees -> "12.5k". */
export function compactRupees(paise: number): string {
  const rupees = paise / 100;
  const abs = Math.abs(rupees);
  if (abs >= 100000) return `${(rupees / 100000).toFixed(1).replace(/\.0$/, "")}L`;
  if (abs >= 1000) return `${(rupees / 1000).toFixed(1).replace(/\.0$/, "")}k`;
  return String(Math.round(rupees));
}
