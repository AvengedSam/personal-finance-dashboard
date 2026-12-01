const inr = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", minimumFractionDigits: 2, maximumFractionDigits: 2 });
const inrWhole = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 });
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** Paise to "₹1,23,456.00". */
export function formatInr(paise: number, whole = false) {
  return (whole ? inrWhole : inr).format(paise / 100);
}

/** "2026-11-30" to "30 Nov 2026". Text only: no Date object, so no timezone can move the day. */
export function formatDate(isoDate: string) {
  const [year, month, day] = isoDate.split("-");
  return `${day} ${MONTHS[Number(month) - 1]} ${year}`;
}

/** Short Indian amounts for chart axes and tight spaces: ₹850, ₹12K, ₹1.5L, ₹2.3Cr. */
export function formatInrCompact(paise: number) {
  const rupees = Math.abs(paise) / 100;
  const sign = paise < 0 ? "-" : "";
  const fit = (value: number, unit: string) => `${sign}₹${Number(value.toFixed(value >= 100 ? 0 : 1))}${unit}`;
  if (rupees >= 1e7) return fit(rupees / 1e7, "Cr");
  if (rupees >= 1e5) return fit(rupees / 1e5, "L");
  if (rupees >= 1e3) return fit(rupees / 1e3, "K");
  return `${sign}₹${Math.round(rupees)}`;
}

export function formatPercent(fraction: number, digits = 0) {
  return `${(fraction * 100).toFixed(digits)}%`;
}
