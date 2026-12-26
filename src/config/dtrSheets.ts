export type DtrSheetKey =
  | "mf"
  | "psa"
  | "ncd-fd"
  | "scss-rbi"
  | "postal"
  | "las"
  | "vehicle-insurance"
  | "life-insurance"
  | "medical-insurance";

export type DtrFieldType =
  | "auto-sn"
  | "client-code"
  | "text"
  | "number"
  | "date"
  | "select"
  | "status";

export interface DtrColumnDef {
  key: string;
  label: string;
  type: DtrFieldType;
  options?: readonly string[];
  autoFetchFromClient?: "name" | "rm" | "age";
  placeholder?: string;
  format?: "currency" | "decimal2";
  defaultValue?: string | number;
  uppercase?: boolean;
  required?: boolean;
  filterable?: boolean;
}

export interface DtrSheetConfig {
  key: DtrSheetKey;
  title: string;
  subtitle: string;
  snField: string;
  amountField: string;
  amountLabel: string;
  accentHex: string;
  hasClientAutoFetch: boolean;
  notes: string[];
  filterField?: string;
  filterLabel?: string;
  filterOptions?: readonly string[];
  summaryColumnKeys?: string[];
  columns: DtrColumnDef[];
}

export const MF_AMC_LIST = [
  "ABSL",
  "AXIS",
  "BAJAJ",
  "BANDHAN",
  "CANARA",
  "DSP",
  "EDELWEISS",
  "FRANKLIN",
  "GROWW",
  "HDFC",
  "HSBC",
  "ICICI",
  "IDBI",
  "INVESCO",
  "ITI",
  "JM",
  "KOTAK",
  "LIC",
  "MIRAE",
  "MOTILAL",
  "NIPPON",
  "PPFAS",
  "QUANT",
  "SBI",
  "SUNDARAM",
  "TATA",
  "THE WEALTH",
  "UNION",
  "UTI",
  "WHITEOAK",
  "BOI",
  "OTHERS",
] as const;

export const MF_TRANSACTION_CATEGORY_OPTIONS = [
  "Financial Transaction",
  "Non Financial Transaction",
] as const;

export const formatMfTransactionLabel = (raw: unknown): string => {
  const val = String(raw ?? "").trim();
  const upper = val.toUpperCase();
  if (upper === "FT" || upper === "FINANCIAL TRANSACTION") return "Financial Transaction";
  if (
    upper === "NFT" ||
    upper === "NON FINANCIAL TRANSACTION" ||
    upper === "NON-FINANCIAL TRANSACTION"
  ) {
    return "Non Financial Transaction";
  }
  return val;
};

export const MF_TRANSACTION_TYPES = [
  "ADD PURCHASE",
  "BANK UPDATE",
  "BROKER CHANGE",
  "FOLIO CONSOLIDATION",
  "PURCHASE",
  "REDEMPTION",
  "SIP",
  "SIP CEASED",
  "SIP ENHANCED",
  "SIP MODIFIED",
  "STP",
  "STP CANCELLED",
  "SWITCH",
  "SWP",
  "SWP CANCELLED",
  "ZERO FOLIO",
  "OTHER",
] as const;

export const MF_ARN_EUIN_OPTIONS = [
  "5768/E033373",
  "176548/E356175",
  "EXTERNAL",
] as const;

const PAID_STATUS_OPTIONS = ["PAID", "UNPAID", "PENDING"] as const;

/**
 * Shared 25-column insurance schema reused identically by Life Insurance & Medical Insurance.
 * Life Insurance uses TYPE = [ULIP, TERM, TRADITIONAL, ANNUITY].
 * Medical Insurance uses TYPE = [HEALTH, TRAVEL].
 */
const createLifeAndMedicalColumns = (
  typeOptions: readonly string[],
  defaultType: string
): DtrColumnDef[] => [
  { key: "sn", label: "SN", type: "auto-sn" },
  { key: "policyNumber", label: "POLICY NUMBER", type: "text", placeholder: "Enter policy number" },
  { key: "clientName", label: "CLIENT NAME", type: "text", required: true, placeholder: "Enter client name" },
  { key: "type", label: "TYPE", type: "select", options: typeOptions, defaultValue: defaultType, filterable: true },
  { key: "company", label: "COMPANY", type: "text", placeholder: "Insurer company" },
  { key: "agency", label: "AGENCY", type: "text", placeholder: "Agency name" },
  { key: "trancDate", label: "TRANC.DATE", type: "date" },
  { key: "premium", label: "PREMIUM", type: "number", format: "currency", placeholder: "0" },
  { key: "sumAssured", label: "SUM ASSURED", type: "number", format: "currency", placeholder: "0" },
  { key: "paidStatus", label: "PAID STATUS", type: "status", options: PAID_STATUS_OPTIONS, defaultValue: "PENDING" },
  { key: "expiryDate", label: "EXPIRY DATE", type: "date" },
  { key: "commAmt", label: "COMM AMT", type: "number", format: "currency", placeholder: "0" },
  { key: "mailId", label: "MAIL ID", type: "text", placeholder: "client@email.com" },
  { key: "phoneNo", label: "PHONE NO", type: "text", placeholder: "10-digit mobile" },
  { key: "address", label: "ADDRESS", type: "text", placeholder: "Full residential address" },
  { key: "nomineeName", label: "NOMINEE NAME", type: "text", placeholder: "Nominee full name" },
  { key: "nomineeDob", label: "NOMINEE DOB", type: "date" },
  { key: "nomineeRel", label: "NOMINEE REL.", type: "text", placeholder: "e.g. SPOUSE, SON" },
  { key: "fathersName", label: "FATHERS NAME", type: "text", placeholder: "Father's full name" },
  { key: "mothersName", label: "MOTHERS NAME", type: "text", placeholder: "Mother's full name" },
  { key: "occupation", label: "OCCUPATION", type: "text", placeholder: "e.g. PSU, Govt, Business" },
  { key: "annualIncome", label: "ANNUAL INCOME", type: "text", placeholder: "e.g. 15 LPA" },
  { key: "education", label: "EDUCATION", type: "text", placeholder: "Qualification" },
  { key: "height", label: "HEIGHT", type: "text", placeholder: "e.g. 5'8\"" },
  { key: "weight", label: "WEIGHT", type: "text", placeholder: "e.g. 70 kg" },
];

export const DTR_SHEET_CONFIGS: Record<DtrSheetKey, DtrSheetConfig> = {
  mf: {
    key: "mf",
    title: "MF",
    subtitle: "Mutual Fund Daily Transaction Register",
    snField: "snNo",
    amountField: "amount",
    amountLabel: "Total Volume",
    accentHex: "#2E75B6",
    hasClientAutoFetch: true,
    notes: [
      "Client Code auto-fetches RM & Client Name from Client DB",
      "Transaction uses Financial Transaction or Non Financial Transaction",
      "AMC Name & Transaction Type use official Dropdown Lists",
    ],
    filterField: "status",
    filterLabel: "All Status",
    filterOptions: ["DONE", "FAILED", "PENDING"],
    summaryColumnKeys: ["snNo", "clientCode", "clientName", "rm", "transaction", "amcName", "type", "amount", "status"],
    columns: [
      { key: "clientCode", label: "CLIENT CODE", type: "client-code", uppercase: true, placeholder: "Search Client Master..." },
      { key: "snNo", label: "SN NO", type: "auto-sn" },
      {
        key: "transaction",
        label: "TRANSACTION",
        type: "select",
        options: MF_TRANSACTION_CATEGORY_OPTIONS,
        defaultValue: "Financial Transaction",
      },
      { key: "rm", label: "RM", type: "text", autoFetchFromClient: "rm", uppercase: true, placeholder: "Auto-fetched / RM" },
      { key: "arnEuin", label: "ARN/EUIN", type: "select", options: MF_ARN_EUIN_OPTIONS, defaultValue: "5768/E033373" },
      { key: "clientName", label: "CLIENT NAME", type: "text", autoFetchFromClient: "name", required: true, placeholder: "Auto-fetched from Client Code" },
      { key: "segment", label: "SEGMENT", type: "select", options: ["EQUITY", "DEBT", "HYBRID", "OTHER"], defaultValue: "EQUITY" },
      { key: "nfo", label: "NFO", type: "text", placeholder: "Optional NFO note" },
      { key: "fundType", label: "FUND TYPE", type: "text", uppercase: true, placeholder: "e.g. MULTI CAP FUND" },
      { key: "amcName", label: "AMC NAME", type: "select", options: MF_AMC_LIST, defaultValue: "HDFC" },
      { key: "fundName", label: "FUND NAME", type: "text", uppercase: true, placeholder: "Full scheme name" },
      { key: "option", label: "OPTION", type: "select", options: ["GROWTH", "IDCW"], defaultValue: "GROWTH" },
      { key: "amount", label: "AMOUNT", type: "number", format: "currency", placeholder: "0" },
      { key: "type", label: "TYPE", type: "select", options: MF_TRANSACTION_TYPES, defaultValue: "PURCHASE" },
      { key: "fp", label: "FP", type: "text", uppercase: true, placeholder: "e.g. N" },
      { key: "debitDate", label: "DEBIT DATE", type: "text", placeholder: "e.g. Nov-20" },
      { key: "transactionDate", label: "TRANSATION DATE", type: "date" },
      { key: "status", label: "STATUS", type: "status", options: ["DONE", "FAILED", "PENDING"], defaultValue: "DONE" },
    ],
  },
  psa: {
    key: "psa",
    title: "P_S_A",
    subtitle: "PMS • SIF • AIF Transaction Register",
    snField: "sn",
    amountField: "amount",
    amountLabel: "Total Volume",
    accentHex: "#134F5C",
    hasClientAutoFetch: true,
    notes: [
      "P stands for PMS • S stands for SIF • A stands for AIF",
      "Client Code auto-fetches Name from Client DB",
    ],
    filterField: "product",
    filterLabel: "All Products",
    filterOptions: ["PMS", "SIF", "AIF"],
    summaryColumnKeys: ["sn", "date", "clientCode", "name", "product", "amc", "amount", "transaction"],
    columns: [
      { key: "sn", label: "SN", type: "auto-sn" },
      { key: "date", label: "Date", type: "date" },
      { key: "clientCode", label: "Client Code", type: "client-code", uppercase: true, placeholder: "Search Client Master..." },
      { key: "name", label: "Name", type: "text", autoFetchFromClient: "name", required: true, placeholder: "Auto-fetched from Client Code" },
      { key: "product", label: "Product", type: "select", options: ["PMS", "SIF", "AIF"], defaultValue: "PMS" },
      { key: "amc", label: "AMC", type: "text", uppercase: true, placeholder: "e.g. ICICI PRU" },
      { key: "strategy", label: "Strategy", type: "text", uppercase: true, placeholder: "e.g. CONTRA" },
      { key: "amount", label: "Amount", type: "number", format: "decimal2", placeholder: "0.00" },
      { key: "transaction", label: "Transaction", type: "status", options: ["Buy", "Sell"], defaultValue: "Buy" },
    ],
  },
  "ncd-fd": {
    key: "ncd-fd",
    title: "NCD_FD",
    subtitle: "Non-Convertible Debentures & Fixed Deposits",
    snField: "sn",
    amountField: "amount",
    amountLabel: "Total Deposit",
    accentHex: "#B45309",
    hasClientAutoFetch: true,
    notes: [
      "Client Code auto-fetches RM, Client Name & Age from Client DB",
      "Includes Maturity Date column (auto-suggested when Trans.Date + Tenure months entered)",
    ],
    filterField: "fundType",
    filterLabel: "All Types",
    filterOptions: ["FD", "NCD"],
    summaryColumnKeys: ["sn", "clientCode", "clientName", "rm", "fundType", "agency", "amount", "maturityDate"],
    columns: [
      { key: "clientCode", label: "CLIENT CODE", type: "client-code", uppercase: true, placeholder: "Search Client Master..." },
      { key: "sn", label: "SN", type: "auto-sn" },
      { key: "rm", label: "RM", type: "text", autoFetchFromClient: "rm", uppercase: true, placeholder: "Auto-fetched" },
      { key: "clientName", label: "CLIENT NAME", type: "text", autoFetchFromClient: "name", required: true, placeholder: "Auto-fetched" },
      { key: "age", label: "AGE", type: "number", autoFetchFromClient: "age", placeholder: "Auto-fetched" },
      { key: "fundType", label: "FUND TYPE", type: "select", options: ["FD", "NCD"], defaultValue: "FD" },
      { key: "agency", label: "AGENCY", type: "text", uppercase: true, placeholder: "e.g. SHRIRAM FINANCE" },
      { key: "amount", label: "AMOUNT", type: "number", format: "currency", placeholder: "0" },
      { key: "option", label: "OPTION", type: "select", options: ["NON CUMULATIVE", "CUMULATIVE"], defaultValue: "NON CUMULATIVE" },
      { key: "frequency", label: "FREQUENCY", type: "select", options: ["MONTHLY", "QUARTERLY", "HALF YEARLY", "ANNUAL"], defaultValue: "MONTHLY" },
      { key: "roi", label: "ROI", type: "text", placeholder: "e.g. 7.55" },
      { key: "tenure", label: "TENURE", type: "text", uppercase: true, placeholder: "e.g. 36 MONTHS" },
      { key: "transDate", label: "TRANS.DATE", type: "date" },
      { key: "maturityDate", label: "MATURITY DATE", type: "date" },
      { key: "certificateNo", label: "CERTIFICATE NO.", type: "text", placeholder: "Certificate / Folio No." },
      { key: "code", label: "CODE", type: "text", uppercase: true, placeholder: "e.g. SOUMYA" },
      { key: "commission", label: "COMMISSION", type: "text", placeholder: "Manual entry" },
      { key: "remarks", label: "REMARKS", type: "text", placeholder: "Notes" },
    ],
  },
  "scss-rbi": {
    key: "scss-rbi",
    title: "SCSS_RBI",
    subtitle: "Senior Citizens Savings Scheme & GOI / RBI Bonds",
    snField: "sn",
    amountField: "amount",
    amountLabel: "Total Bond Value",
    accentHex: "#4D7C0F",
    hasClientAutoFetch: true,
    notes: [
      "Client Code auto-fetches RM & Client Name from Client DB",
      "Product dropdown switches between SCSS, GOI BOND, and RBI BOND",
    ],
    filterField: "product",
    filterLabel: "All Products",
    filterOptions: ["SCSS", "GOI BOND", "RBI BOND"],
    summaryColumnKeys: ["sn", "clientCode", "clientName", "rm", "product", "amount", "transDate", "maturityDate"],
    columns: [
      { key: "clientCode", label: "Client Code", type: "client-code", uppercase: true, placeholder: "Search Client Master..." },
      { key: "sn", label: "SN", type: "auto-sn" },
      { key: "rm", label: "RM", type: "text", autoFetchFromClient: "rm", uppercase: true, placeholder: "Auto-fetched" },
      { key: "clientName", label: "Client Name", type: "text", autoFetchFromClient: "name", required: true, placeholder: "Auto-fetched" },
      { key: "product", label: "PRODUCT", type: "select", options: ["SCSS", "GOI BOND", "RBI BOND"], defaultValue: "SCSS" },
      { key: "amount", label: "Amount", type: "number", format: "currency", placeholder: "0" },
      { key: "blaAccNo", label: "BLA NO/ ACC NO", type: "text", placeholder: "BLA or Account number" },
      { key: "payoutFrequency", label: "Payout frequency", type: "select", options: ["Quarterly", "Half Yearly", "Monthly", "Annual"], defaultValue: "Half Yearly" },
      { key: "percentage", label: "Percentage", type: "text", placeholder: "e.g. 8.05%" },
      { key: "payoutAmount", label: "Payout amount", type: "number", format: "currency", placeholder: "0" },
      { key: "transDate", label: "Trans.Date", type: "date" },
      { key: "code", label: "Code", type: "text", uppercase: true, placeholder: "e.g. SOUMYA" },
      { key: "submissionPoint", label: "Submission Point", type: "text", placeholder: "e.g. Stock Holding Corporation Ltd" },
      { key: "maturityDate", label: "MATURITY DATE", type: "date" },
    ],
  },
  postal: {
    key: "postal",
    title: "Postal",
    subtitle: "Post Office MIS • TD • NSC • RD Register",
    snField: "sn",
    amountField: "investment",
    amountLabel: "Total Investment",
    accentHex: "#0F766E",
    hasClientAutoFetch: true,
    notes: [
      "Client Code auto-fetches Client Name (leave blank for manual entry)",
      "Product dropdown supports MIS, TD, NSC, and RD • Includes Maturity Date column",
    ],
    filterField: "product",
    filterLabel: "All Products",
    filterOptions: ["MIS", "TD", "NSC", "RD"],
    summaryColumnKeys: ["sn", "clientCode", "clientName", "product", "investment", "transactionDate", "maturityDate", "code"],
    columns: [
      { key: "sn", label: "SN", type: "auto-sn" },
      { key: "clientCode", label: "CLIENT CODE", type: "client-code", uppercase: true, placeholder: "Search Client Master (optional)" },
      { key: "clientName", label: "CLIENT NAME", type: "text", autoFetchFromClient: "name", required: true, placeholder: "Auto-fetched or manual" },
      { key: "option", label: "OPTION", type: "select", options: ["SINGLE", "JOINT"], defaultValue: "SINGLE" },
      { key: "transactionDate", label: "TRANSACTION", type: "date" },
      { key: "investment", label: "INVESTMENT", type: "number", format: "currency", placeholder: "0" },
      { key: "product", label: "PRODUCT", type: "select", options: ["MIS", "TD", "NSC", "RD"], defaultValue: "MIS" },
      { key: "branch", label: "BRANCH", type: "text", uppercase: true, placeholder: "e.g. SECTOR- 02" },
      { key: "duration", label: "DURATION", type: "text", uppercase: true, placeholder: "e.g. 5 YEARS" },
      { key: "ir", label: "IR", type: "text", placeholder: "e.g. 7.4" },
      { key: "accountNo", label: "ACCOUNT NO.", type: "text", placeholder: "Post office account no." },
      { key: "commission", label: "COMMISSION", type: "number", format: "currency", placeholder: "0" },
      { key: "paidDate", label: "Paid Date", type: "date" },
      { key: "code", label: "CODE", type: "text", uppercase: true, placeholder: "Agent / RM name" },
      { key: "remarks", label: "REMARKS", type: "text", placeholder: "e.g. Commission Received" },
      { key: "maturityDate", label: "MATURITY DATE", type: "date" },
    ],
  },
  las: {
    key: "las",
    title: "LAS",
    subtitle: "Loan Against Securities Register",
    snField: "sn",
    amountField: "brokerage",
    amountLabel: "Total Brokerage",
    accentHex: "#15803D",
    hasClientAutoFetch: false,
    notes: [
      "Manual entry ledger for Loan Against Securities (Serial Number auto-generated)",
    ],
    summaryColumnKeys: ["sn", "clientName", "date", "sanction", "brokerage", "company"],
    columns: [
      { key: "sn", label: "SN", type: "auto-sn" },
      { key: "clientName", label: "CLIENT NAME", type: "text", required: true, placeholder: "Enter client name" },
      { key: "date", label: "DATE", type: "date" },
      { key: "sanction", label: "SANCTION", type: "text", placeholder: "Sanction amount / details" },
      { key: "disbursement", label: "DISBURSEMENT", type: "text", placeholder: "Disbursement details" },
      { key: "interestRate", label: "INTEREST RATE", type: "text", placeholder: "e.g. 9.5%" },
      { key: "processingFees", label: "PROCESSING FEES", type: "text", placeholder: "Processing fee" },
      { key: "brokerage", label: "BROKERAGE", type: "number", format: "currency", defaultValue: 0, placeholder: "0" },
      { key: "company", label: "COMPANY", type: "text", placeholder: "Lender / NBFC / Bank" },
    ],
  },
  "vehicle-insurance": {
    key: "vehicle-insurance",
    title: "Vehicle Insurance",
    subtitle: "Two Wheeler & Four Wheeler Motor Policies",
    snField: "sn",
    amountField: "premium",
    amountLabel: "Total Premium",
    accentHex: "#1155CC",
    hasClientAutoFetch: false,
    notes: [
      "Manual entry policy register • Fresh/Renewal, Two/Four Wheeler & Paid Status dropdowns",
    ],
    filterField: "paidStatus",
    filterLabel: "All Payment Status",
    filterOptions: PAID_STATUS_OPTIONS,
    summaryColumnKeys: ["sn", "clientName", "policyNo", "wheelerType", "vehicleRegNo", "premium", "expiryDate", "paidStatus"],
    columns: [
      { key: "sn", label: "SN", type: "auto-sn" },
      { key: "clientName", label: "CLIENT NAME", type: "text", required: true, placeholder: "Enter client name" },
      { key: "policyNo", label: "POLICY NO.", type: "text", placeholder: "Policy number" },
      { key: "freshRenewal", label: "FRESH/RENEWAL", type: "select", options: ["FRESH", "RENEWAL"], defaultValue: "FRESH" },
      { key: "dob", label: "DOB", type: "date" },
      { key: "vehicleRegNo", label: "VEHICLE REG. NO", type: "text", uppercase: true, placeholder: "e.g. OD14AB1234" },
      { key: "engineNo", label: "ENGINE NO", type: "text", uppercase: true, placeholder: "Engine number" },
      { key: "chassisNo", label: "CHASSIS NO", type: "text", uppercase: true, placeholder: "Chassis number" },
      { key: "model", label: "MODEL", type: "text", placeholder: "Vehicle make & model" },
      { key: "wheelerType", label: "TWO / FOUR WHEELER", type: "select", options: ["TWO WHEELER", "FOUR WHEELER"], defaultValue: "FOUR WHEELER" },
      { key: "panNo", label: "PAN NO", type: "text", uppercase: true, placeholder: "ABCDE1234F" },
      { key: "phoneNo", label: "PHONE NO", type: "text", placeholder: "10-digit mobile" },
      { key: "mailId", label: "MAIL ID", type: "text", placeholder: "client@email.com" },
      { key: "nomineeName", label: "NOMINEE NAME", type: "text", placeholder: "Nominee name" },
      { key: "premium", label: "PREMIUM", type: "number", format: "currency", placeholder: "0" },
      { key: "date", label: "DATE", type: "date" },
      { key: "company", label: "COMPANY", type: "text", placeholder: "Insurer company" },
      { key: "agency", label: "AGENCY", type: "text", placeholder: "Agency name" },
      { key: "expiryDate", label: "EXPIRY DATE", type: "date" },
      { key: "rate", label: "RATE", type: "text", placeholder: "Commission / policy rate" },
      { key: "commAmt", label: "COMM AMT", type: "number", format: "currency", placeholder: "0" },
      { key: "paidStatus", label: "PAID STATUS", type: "status", options: PAID_STATUS_OPTIONS, defaultValue: "PENDING" },
    ],
  },
  "life-insurance": {
    key: "life-insurance",
    title: "Life Insurance",
    subtitle: "ULIP • Term • Traditional • Annuity Policies",
    snField: "sn",
    amountField: "premium",
    amountLabel: "Total Premium",
    accentHex: "#7C3AED",
    hasClientAutoFetch: false,
    notes: [
      "Manual entry life policy register • Policy Type options: ULIP, TERM, TRADITIONAL, ANNUITY",
    ],
    filterField: "type",
    filterLabel: "All Policy Types",
    filterOptions: ["ULIP", "TERM", "TRADITIONAL", "ANNUITY"],
    summaryColumnKeys: ["sn", "policyNumber", "clientName", "type", "company", "premium", "expiryDate", "paidStatus"],
    columns: createLifeAndMedicalColumns(["ULIP", "TERM", "TRADITIONAL", "ANNUITY"], "ULIP"),
  },
  "medical-insurance": {
    key: "medical-insurance",
    title: "Medical Insurance",
    subtitle: "Health & Travel Insurance Register",
    snField: "sn",
    amountField: "premium",
    amountLabel: "Total Premium",
    accentHex: "#DB2777",
    hasClientAutoFetch: false,
    notes: [
      "Identical 25-column policy table structure as Life Insurance • Type options: HEALTH, TRAVEL",
    ],
    filterField: "type",
    filterLabel: "All Types",
    filterOptions: ["HEALTH", "TRAVEL"],
    summaryColumnKeys: ["sn", "policyNumber", "clientName", "type", "company", "premium", "expiryDate", "paidStatus"],
    columns: createLifeAndMedicalColumns(["HEALTH", "TRAVEL"], "HEALTH"),
  },
};

export const DTR_SHEET_ORDER: DtrSheetKey[] = [
  "mf",
  "psa",
  "ncd-fd",
  "scss-rbi",
  "postal",
  "las",
  "vehicle-insurance",
  "life-insurance",
  "medical-insurance",
];
