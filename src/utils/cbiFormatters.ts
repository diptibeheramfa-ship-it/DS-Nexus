export const formatINR = (amount: number = 0): string => {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(amount);
};

export const formatCompactINR = (amount: number = 0): string => {
  if (amount >= 10000000) return `₹${(amount / 10000000).toFixed(2)} Cr`;
  if (amount >= 100000) return `₹${(amount / 100000).toFixed(2)} L`;
  if (amount >= 1000) return `₹${(amount / 1000).toFixed(1)}k`;
  return `₹${amount}`;
};

export const formatChartINR = (amount: number = 0): string => {
  if (amount >= 10000000) return `₹${Number((amount / 10000000).toFixed(2))}Cr`;
  if (amount >= 100000) return `₹${Number((amount / 100000).toFixed(2))}L`;
  if (amount >= 1000) return `₹${Number((amount / 1000).toFixed(1))}k`;
  return `₹${amount}`;
};

export const getCurrentFiscalYear = (): string => {
  const now = new Date();
  const startYear = now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1;
  const endShort = String((startYear + 1) % 100).padStart(2, "0");
  return `FY ${startYear}–${endShort}`;
};

export const formatDateDDMMYYYY = (value?: string | null, fallback = "—"): string => {
  if (!value) return fallback;
  const trimmed = String(value).trim();
  if (!trimmed) return fallback;
  const iso = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})(?:T.*)?$/);
  if (iso) return `${iso[3]}-${iso[2]}-${iso[1]}`;
  const dmy = trimmed.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (dmy) return `${dmy[1].padStart(2, "0")}-${dmy[2].padStart(2, "0")}-${dmy[3]}`;
  return trimmed;
};

export const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
] as const;
