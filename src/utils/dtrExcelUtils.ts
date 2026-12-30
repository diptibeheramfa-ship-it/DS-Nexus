import * as XLSX from "xlsx";
import {
  formatMfTransactionLabel,
  type DtrColumnDef,
  type DtrSheetConfig,
} from "../config/dtrSheets";
import type { DtrRecord } from "../components/cbi/DtrEntryModal";

const MONTHS_INDEX: Record<string, string> = {
  jan: "01",
  feb: "02",
  mar: "03",
  apr: "04",
  may: "05",
  jun: "06",
  jul: "07",
  aug: "08",
  sep: "09",
  oct: "10",
  nov: "11",
  dec: "12",
};

const normalizeHeaderKey = (raw: string): string =>
  raw.toLowerCase().replace(/[^a-z0-9]/g, "");

/** Converts spreadsheet date cells (Date object, Excel serial, DD-MMM-YY, DD/MM/YYYY, YYYY-MM-DD) to YYYY-MM-DD. */
export function parseDtrExcelDate(raw: unknown): string {
  if (raw === undefined || raw === null || raw === "") return "";

  if (raw instanceof Date && !Number.isNaN(raw.getTime())) {
    const yyyy = raw.getFullYear();
    const mm = String(raw.getMonth() + 1).padStart(2, "0");
    const dd = String(raw.getDate()).padStart(2, "0");
    return `${yyyy}-${mm}-${dd}`;
  }

  if (typeof raw === "number" && Number.isFinite(raw) && raw > 1000) {
    const parsed = XLSX.SSF.parse_date_code(raw);
    if (parsed && parsed.y && parsed.m && parsed.d) {
      const mm = String(parsed.m).padStart(2, "0");
      const dd = String(parsed.d).padStart(2, "0");
      return `${parsed.y}-${mm}-${dd}`;
    }
  }

  const str = String(raw).trim();
  if (!str) return "";

  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) return str;

  const dmyMatch = str.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{2,4})$/);
  if (dmyMatch) {
    const dd = dmyMatch[1].padStart(2, "0");
    const mm = dmyMatch[2].padStart(2, "0");
    const yrRaw = dmyMatch[3];
    const yyyy = yrRaw.length === 2 ? `20${yrRaw}` : yrRaw;
    return `${yyyy}-${mm}-${dd}`;
  }

  const dMonYMatch = str.match(/^(\d{1,2})[-\s]([A-Za-z]{3})[-\s](\d{2,4})$/);
  if (dMonYMatch) {
    const dd = dMonYMatch[1].padStart(2, "0");
    const mm = MONTHS_INDEX[dMonYMatch[2].toLowerCase()];
    if (mm) {
      const yrRaw = dMonYMatch[3];
      const yyyy = yrRaw.length === 2 ? `20${yrRaw}` : yrRaw;
      return `${yyyy}-${mm}-${dd}`;
    }
  }

  return str;
}

/** Downloads a clean header-only Excel upload template + Instructions sheet for any DTR sub-menu. */
export function downloadDtrTemplate(config: DtrSheetConfig): void {
  const editableCols = config.columns.filter((c) => c.type !== "auto-sn");
  const headers = editableCols.map((c) => c.label);

  const templateSheet = XLSX.utils.aoa_to_sheet([headers]);
  templateSheet["!cols"] = editableCols.map((c) => ({
    wch: Math.max(c.label.length + 6, 18),
  }));

  const instructionsRows = [
    {
      Column: config.columns.find((c) => c.type === "auto-sn")?.label || "SN",
      Requirement: "System Generated",
      "Accepted Format / Options": "Auto-incremented automatically",
      Notes: "Do not enter manually; omitted from template and generated automatically on import.",
    },
    ...editableCols.map((col) => ({
      Column: col.label,
      Requirement: col.required ? "MANDATORY" : "Optional",
      "Accepted Format / Options":
        col.type === "client-code"
          ? "Existing Client Master code (e.g. OR00404)"
          : col.type === "date"
          ? "YYYY-MM-DD or DD/MM/YYYY"
          : col.type === "number"
          ? "Numeric value (e.g. 5000)"
          : col.options && col.options.length > 0
          ? col.options.join(" | ")
          : col.placeholder || "Text",
      Notes:
        col.type === "client-code"
          ? "Must already exist in Client Master; auto-fills Name, RM & Age when matched."
          : col.autoFetchFromClient
          ? `Auto-fetched from Client Master (${col.autoFetchFromClient}) when Client Code matches, or enter manually.`
          : col.defaultValue !== undefined
          ? `Defaults to ${String(col.defaultValue)} if left blank.`
          : "Manual entry",
    })),
  ];

  const instructionsSheet = XLSX.utils.json_to_sheet(instructionsRows);
  instructionsSheet["!cols"] = [{ wch: 24 }, { wch: 18 }, { wch: 42 }, { wch: 52 }];

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, templateSheet, config.title.slice(0, 31));
  XLSX.utils.book_append_sheet(workbook, instructionsSheet, "Instructions");

  XLSX.writeFile(
    workbook,
    `DTR_${config.title.replace(/\s+/g, "_")}_Template.xlsx`
  );
}

const buildColumnLookupMap = (columns: DtrColumnDef[]): Map<string, DtrColumnDef> => {
  const map = new Map<string, DtrColumnDef>();
  for (const col of columns) {
    if (col.type === "auto-sn") continue;
    map.set(normalizeHeaderKey(col.label), col);
    map.set(normalizeHeaderKey(col.key), col);
  }
  // Support common column aliases across uploaded Excel sheets so no column data is missed
  const txDateCol = columns.find((c) => c.key === "transactionDate");
  if (txDateCol) {
    map.set("transactiondate", txDateCol);
    map.set("transationdate", txDateCol);
    map.set("date", txDateCol);
  }
  const clientCodeCol = columns.find((c) => c.key === "clientCode");
  if (clientCodeCol) {
    map.set("ccode", clientCodeCol);
    map.set("ucc", clientCodeCol);
    if (!map.has("code")) map.set("code", clientCodeCol);
  }
  const clientNameCol = columns.find((c) => c.key === "clientName" || c.key === "name");
  if (clientNameCol) {
    map.set("clientname", clientNameCol);
    map.set("investorname", clientNameCol);
    map.set("applicantname", clientNameCol);
    if (!map.has("name")) map.set("name", clientNameCol);
  }
  const amtCol = columns.find((c) => c.key === "amount");
  if (amtCol && !map.has("amt")) {
    map.set("amt", amtCol);
  }
  return map;
};

/** Parses an uploaded Excel/CSV file against the active DTR sheet column definitions. */
export async function parseDtrExcelFile(
  file: File,
  config: DtrSheetConfig
): Promise<{ rows: DtrRecord[]; warnings: string[] }> {
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: "array" });
  const targetTitle = normalizeHeaderKey(config.title);
  const targetKey = normalizeHeaderKey(config.key);
  const matchedSheetName =
    workbook.SheetNames.find((name) => {
      const n = normalizeHeaderKey(name);
      return n === targetTitle || n === targetKey;
    }) || workbook.SheetNames[0];
  if (!matchedSheetName) {
    return { rows: [], warnings: ["The uploaded workbook has no sheets."] };
  }

  const sheet = workbook.Sheets[matchedSheetName];
  const rawObjects = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: "" });
  const colMap = buildColumnLookupMap(config.columns);

  const parsedRows: DtrRecord[] = [];
  const warnings: string[] = [];

  rawObjects.forEach((rawRow) => {
    const mapped: DtrRecord = {};
    let hasAnyValue = false;

    for (const [header, rawVal] of Object.entries(rawRow)) {
      const col = colMap.get(normalizeHeaderKey(header));
      if (!col) continue;
      if (rawVal === undefined || rawVal === null || String(rawVal).trim() === "") continue;

      hasAnyValue = true;

      if (col.type === "date") {
        mapped[col.key] = parseDtrExcelDate(rawVal);
      } else if (col.type === "number") {
        const cleaned = String(rawVal).replace(/[₹,\s]/g, "");
        const num = Number(cleaned);
        if (Number.isFinite(num)) {
          mapped[col.key] = num;
        }
      } else {
        const strVal = String(rawVal).trim();
        mapped[col.key] =
          config.key === "mf" && col.key === "transaction"
            ? formatMfTransactionLabel(strVal)
            : col.uppercase
            ? strVal.toUpperCase()
            : strVal;
      }
    }

    if (!hasAnyValue) return;

    // Apply defaults where omitted
    for (const col of config.columns) {
      if (col.type === "auto-sn") continue;
      if (
        (mapped[col.key] === undefined || mapped[col.key] === "") &&
        col.defaultValue !== undefined
      ) {
        mapped[col.key] = col.defaultValue;
      }
    }

    parsedRows.push(mapped);
  });

  return { rows: parsedRows, warnings };
}
