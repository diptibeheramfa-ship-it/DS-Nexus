import React, { useState, useEffect, useCallback, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import {
  Building2,
  Plus,
  Search,
  Download,
  Upload,
  FileSpreadsheet,
  Check,
  Edit,
  Trash2,
  X,
  CreditCard,
  User,
  UserPlus,
  UserCheck,
  RefreshCw,
  Loader2,
  CheckCircle2,
  AlertTriangle,
  AlertOctagon,
  Eye,
  Users,
} from "lucide-react";
import * as XLSX from "xlsx";
import api from "../../api/axios";
import toast from "react-hot-toast";
import { useCbiPermissions } from "../../hooks/useCbiPermissions";
import { trackCbiEvent } from "../../utils/cbiActivityTracker";
import { formatDateDDMMYYYY } from "../../utils/cbiFormatters";
import { getApiErrorMessage } from "../../utils/errorUtils";
import { CbiPaginationFooter } from "../../components/cbi/CbiPaginationFooter";
import {
  HoldToConfirmButton,
  MagneticButton,
} from "../../components/ui/MotionPrimitives";

export interface ClientData {
  _id: string;
  sn?: number;
  clientCode: string;
  clientName: string;
  companyName?: string;
  mandate?: string;
  rm: string;
  aof?: string;
  sipSize?: number;
  occupation?: string;
  department?: string;
  income?: string;
  fatherName?: string;
  motherName?: string;
  address?: string;
  dob?: string;
  age?: number;
  pan?: string;
  aadhar?: string;
  kycStatus?: string;
  taxStatusCategory?: string;
  taxStatus?: string;
  bankDetails?: string;
  accountType?: string;
  bankAccountNo?: string;
  banks?: Array<{ bankDetails: string; accountType: string; bankAccountNo: string }>;
  nomineeName?: string;
  nomineeRelation?: string;
  nomineeIdType?: "Aadhar" | "PAN";
  nomineeIdNumber?: string;
  nominees?: Array<{
    name: string;
    relation: string;
    idType: "Aadhar" | "PAN";
    idNumber: string;
  }>;
  mobile?: string;
  phone?: string;
  email?: string;
  remarks?: string;
  tier?: string;
  status?: string;
  onboardingDate?: string;
  createdAt?: string;
  updatedAt?: string;
}

const formatINR = (val?: number): string => {
  if (val === undefined || val === null || isNaN(val)) return "₹0";
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(val);
};

const calculateAgeFromDob = (dobString: string): number | null => {
  if (!dobString) return null;
  const birthDate = new Date(dobString);
  if (isNaN(birthDate.getTime())) return null;
  const today = new Date();
  let age = today.getFullYear() - birthDate.getFullYear();
  const m = today.getMonth() - birthDate.getMonth();
  if (m < 0 || (m === 0 && today.getDate() < birthDate.getDate())) {
    age--;
  }
  return age >= 0 ? age : 0;
};

const OCCUPATION_OPTIONS = [
  "PSU",
  "Govt.Service",
  "Private Service",
  "Business",
  "Professional",
  "Self Employed",
  "Retired",
  "Homemaker",
  "Student",
  "Other",
];

// KYC Status restricted to exactly 3 statuses: Validated (green), Not Available (orange), Frozen (red)
const KYC_STATUS_OPTIONS = ["Validated", "Not Available", "Frozen"] as const;

// Account Type options: Savings, Current, NRE, NRO
const ACCOUNT_TYPE_OPTIONS = ["Savings", "Current", "NRE", "NRO"] as const;

type TaxStatusCategory = "" | "Individual Investor" | "Non Individual Investor";

const INDIVIDUAL_TAX_STATUS_OPTIONS = [
  "Resident Individual",
  "Minor (through Parent/Legal Guardian)",
  "NRI – Repatriable (NRE)",
  "NRI – Non-Repatriable (NRO)",
  "PIO (Person of Indian Origin) / OCI (Overseas Citizen of India)",
  "Sole Proprietorship",
  "Foreign National",
] as const;

const NON_INDIVIDUAL_TAX_STATUS_OPTIONS = [
  "HUF (Hindu Undivided Family)",
  "Partnership Firm",
  "LLP (Limited Liability Partnership)",
  "Private Limited Company",
  "Public Limited Company",
  "AOP (Association of Persons) / BOI (Body of Individuals)",
  "Trust",
  "Society / Club",
  "Bank / Financial Institution",
  "Central / State Government Department or Agency",
  "Artificial Juridical Person (AJP)",
  "Liquidator",
  "FPI (Foreign Portfolio Investor) / QFI (Qualified Foreign Investor)",
] as const;

const TAX_STATUS_OPTIONS_BY_CATEGORY: Record<
  Exclude<TaxStatusCategory, "">,
  readonly string[]
> = {
  "Individual Investor": INDIVIDUAL_TAX_STATUS_OPTIONS,
  "Non Individual Investor": NON_INDIVIDUAL_TAX_STATUS_OPTIONS,
};

const inferTaxStatusCategory = (rawCategory?: string, rawStatus?: string): TaxStatusCategory => {
  const cat = (rawCategory || "").trim();
  if (cat === "Individual Investor" || cat === "Non Individual Investor") return cat;
  const st = (rawStatus || "").trim();
  if ((INDIVIDUAL_TAX_STATUS_OPTIONS as readonly string[]).includes(st)) return "Individual Investor";
  if ((NON_INDIVIDUAL_TAX_STATUS_OPTIONS as readonly string[]).includes(st)) return "Non Individual Investor";
  return "";
};

const getKycBadge = (status?: string) => {
  const s = (status || "").trim().toUpperCase();
  if (s.includes("FROZEN")) {
    return {
      label: "Frozen",
      pillClass: "bg-rose-50 text-rose-700 border-rose-200",
      dossierClass: "bg-rose-500/20 text-rose-300 border-rose-400/30",
      icon: "frozen" as const,
    };
  }
  if (
    s.includes("NOT") ||
    s.includes("PENDING") ||
    s.includes("PROCESS") ||
    s.includes("AVAILABLE")
  ) {
    return {
      label: "Not Available",
      pillClass: "bg-orange-50 text-orange-700 border-orange-200",
      dossierClass: "bg-orange-500/20 text-orange-300 border-orange-400/30",
      icon: "not_available" as const,
    };
  }
  return {
    label: "Validated",
    pillClass: "bg-emerald-50 text-emerald-700 border-emerald-200",
    dossierClass: "bg-emerald-500/20 text-emerald-300 border-emerald-400/30",
    icon: "validated" as const,
  };
};

const NOMINEE_RELATIONS = [
  "WIFE",
  "HUSBAND",
  "MOTHER",
  "FATHER",
  "SON",
  "DAUGHTER",
  "BROTHER",
  "SISTER",
  "OTHER",
];

const INCOME_OPTIONS = [
  "<1 lac",
  "1 to 5 lac",
  "5 to 10 lac",
  "10 - 25 lac",
  "> 25 lacs",
];

const CbiClients: React.FC = () => {
  const { isAdmin, clientDb } = useCbiPermissions();
  // Admin has full authority; employees have edit/delete access if granted by Admin in CBI Authorization matrix
  const canEdit = isAdmin || clientDb.canEdit;
  const canDelete = isAdmin || clientDb.canDelete;
  const navigate = useNavigate();

  const [clients, setClients] = useState<ClientData[]>([]);
  const [rms, setRms] = useState<{ name: string }[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedRm, setSelectedRm] = useState("ALL");
  const [selectedKyc, setSelectedKyc] = useState("ALL");
  const [selectedOccupation, setSelectedOccupation] = useState("ALL");
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  // Modals
  const [isFormModalOpen, setIsFormModalOpen] = useState(false);
  const [isDossierModalOpen, setIsDossierModalOpen] = useState(false);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [isDeleteAllModalOpen, setIsDeleteAllModalOpen] = useState(false);
  const [isAddRmModalOpen, setIsAddRmModalOpen] = useState(false);
  const [isBulkUploadModalOpen, setIsBulkUploadModalOpen] = useState(false);
  const [bulkUploadFile, setBulkUploadFile] = useState<File | null>(null);
  const [parsedBulkClients, setParsedBulkClients] = useState<Partial<ClientData>[]>([]);
  const [bulkParseWarnings, setBulkParseWarnings] = useState<string[]>([]);
  const [isUploadingBulk, setIsUploadingBulk] = useState(false);
  const [isDragOver, setIsDragOver] = useState(false);
  const [newRmInput, setNewRmInput] = useState("");

  const [activeTab, setActiveTab] = useState<"personal" | "investment" | "banking" | "nominee">("personal");
  const [selectedClient, setSelectedClient] = useState<ClientData | null>(null);
  const [clientToDelete, setClientToDelete] = useState<ClientData | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Form State
  const [formData, setFormData] = useState({
    sn: "",
    clientCode: "",
    onboardingDate: new Date().toISOString().slice(0, 10),
    clientName: "",
    mandate: "",
    rm: "",
    aof: "",
    sipSize: "",
    occupation: "",
    department: "",
    income: "",
    fatherName: "",
    motherName: "",
    address: "",
    dob: "",
    age: "",
    pan: "",
    aadhar: "",
    kycStatus: "Validated",
    taxStatusCategory: "" as TaxStatusCategory,
    taxStatus: "",
    bankDetails: "",
    accountType: "Savings",
    bankAccountNo: "",
    banks: [
      {
        bankDetails: "",
        accountType: "Savings",
        bankAccountNo: "",
      },
    ] as Array<{ bankDetails: string; accountType: string; bankAccountNo: string }>,
    nomineeName: "",
    nomineeRelation: "",
    nomineeIdType: "Aadhar" as "Aadhar" | "PAN",
    nomineeIdNumber: "",
    nominees: [
      {
        name: "",
        relation: "",
        idType: "Aadhar",
        idNumber: "",
      },
    ] as Array<{
      name: string;
      relation: string;
      idType: "Aadhar" | "PAN";
      idNumber: string;
    }>,
    mobile: "",
    email: "",
    remarks: "",
    status: "ACTIVE",
  });

  const fetchClients = useCallback(async () => {
    try {
      setLoading(true);
      const res = await api.get("/cbi/clients", {
        params: { all: "true", sortBy: "createdAt", order: "desc" },
      });
      if (res.data?.success && Array.isArray(res.data.data)) {
        setClients(res.data.data);
      }
    } catch (err: unknown) {
      console.error("fetchClients error:", err);
      toast.error("Failed to load client master records");
    } finally {
      setLoading(false);
    }
  }, []);

  const fetchRms = useCallback(async () => {
    try {
      const res = await api.get("/cbi/rms");
      if (res.data?.success && Array.isArray(res.data.data)) {
        setRms(res.data.data);
      }
    } catch (err) {
      console.warn("fetchRms warning:", err);
    }
  }, []);

  useEffect(() => {
    void Promise.resolve().then(() => {
      void fetchClients();
      void fetchRms();
    });
  }, [fetchClients, fetchRms]);

  // Compute next continuous SN
  const nextSn = useMemo(() => {
    if (!clients.length) return 1;
    const max = clients.reduce((acc, c) => (typeof c.sn === "number" && c.sn > acc ? c.sn : acc), 0);
    return max + 1;
  }, [clients]);

  // Compute next continuous collision-free C.Code (e.g. OR01490)
  const nextClientCode = useMemo(() => {
    if (!clients.length) return "OR00001";
    const seen = new Set<string>();
    let maxNum = 0;
    clients.forEach((c) => {
      const code = (c.clientCode || "").trim().toUpperCase();
      if (!code) return;
      seen.add(code);
      const match = code.match(/^OR(\d{5})$/i);
      if (match) {
        const n = parseInt(match[1], 10);
        if (n > maxNum) maxNum = n;
      }
    });
    let candidate: string;
    do {
      maxNum += 1;
      candidate = `OR${String(maxNum).padStart(5, "0")}`;
    } while (seen.has(candidate));
    return candidate;
  }, [clients]);

  // Handle opening add modal
  const handleOpenAddModal = () => {
    setSelectedClient(null);
    setFormData({
      sn: String(nextSn),
      clientCode: nextClientCode, // Automatically assigned by system
      onboardingDate: new Date().toISOString().slice(0, 10),
      clientName: "",
      mandate: "",
      rm: rms[0]?.name || "",
      aof: "",
      sipSize: "",
      occupation: "",
      department: "",
      income: "",
      fatherName: "",
      motherName: "",
      address: "",
      dob: "",
      age: "",
      pan: "",
      aadhar: "",
      kycStatus: "Validated",
      taxStatusCategory: "" as TaxStatusCategory,
      taxStatus: "",
      bankDetails: "",
      accountType: "Savings",
      bankAccountNo: "",
      banks: [
        {
          bankDetails: "",
          accountType: "Savings",
          bankAccountNo: "",
        },
      ],
      nomineeName: "",
      nomineeRelation: "",
      nomineeIdType: "Aadhar",
      nomineeIdNumber: "",
      nominees: [
        {
          name: "",
          relation: "",
          idType: "Aadhar",
          idNumber: "",
        },
      ],
      mobile: "",
      email: "",
      remarks: "",
      status: "ACTIVE",
    });
    setActiveTab("personal");
    setIsFormModalOpen(true);
  };

  const handleOpenDossier = (client: ClientData) => {
    setSelectedClient(client);
    setIsDossierModalOpen(true);
    trackCbiEvent({
      module: "CLIENT_MASTER",
      action: "VIEW_DOSSIER",
      description: `Opened dossier preview for ${client.clientName} (${client.clientCode || "Client"})`,
      metadata: {
        clientId: client._id,
        clientCode: client.clientCode,
        clientName: client.clientName,
      },
    });
  };

  // Handle opening edit modal
  const handleOpenEditModal = (client: ClientData) => {
    if (!canEdit) {
      toast.error("You do not have permission to edit client records. Please contact an administrator.");
      return;
    }
    setSelectedClient(client);

    const rawAcc = (client.accountType || "").trim().toUpperCase();
    const normalizedAcc =
      rawAcc === "CURRENT"
        ? "Current"
        : rawAcc === "NRE"
          ? "NRE"
          : rawAcc === "NRO"
            ? "NRO"
            : "Savings";

    const initialBanks =
      Array.isArray(client.banks) && client.banks.length > 0
        ? client.banks.map((b) => {
          const rawAccType = (b.accountType || "").trim().toUpperCase();
          let norm = "Savings";
          if (rawAccType === "CURRENT") norm = "Current";
          else if (rawAccType === "NRE") norm = "NRE";
          else if (rawAccType === "NRO") norm = "NRO";
          return {
            bankDetails: b.bankDetails || "",
            accountType: norm,
            bankAccountNo: b.bankAccountNo || "",
          };
        })
        : [
          {
            bankDetails: client.bankDetails || "",
            accountType: normalizedAcc,
            bankAccountNo: client.bankAccountNo || "",
          },
        ];

    const initialNominees =
      Array.isArray(client.nominees) && client.nominees.length > 0
        ? client.nominees.map((n) => {
          const rawIdType = (n.idType || "Aadhar").trim().toUpperCase();
          const idType: "Aadhar" | "PAN" = rawIdType === "PAN" ? "PAN" : "Aadhar";
          return {
            name: n.name || "",
            relation: n.relation || "WIFE",
            idType,
            idNumber: n.idNumber || "",
          };
        })
        : client.nomineeName
          ? [
            {
              name: client.nomineeName,
              relation: client.nomineeRelation || "WIFE",
              idType: (client.nomineeIdType === "PAN" ? "PAN" : "Aadhar") as "Aadhar" | "PAN",
              idNumber: client.nomineeIdNumber || "",
            },
          ]
          : [
            {
              name: "",
              relation: "WIFE",
              idType: "Aadhar" as "Aadhar" | "PAN",
              idNumber: "",
            },
          ];

    setFormData({
      sn: client.sn !== undefined ? String(client.sn) : "",
      clientCode: client.clientCode || "",
      onboardingDate:
        client.onboardingDate ||
        (client.createdAt ? client.createdAt.slice(0, 10) : new Date().toISOString().slice(0, 10)),
      clientName: client.clientName || client.companyName || "",
      mandate: client.mandate || "",
      rm: client.rm || "",
      aof: client.aof || "",
      sipSize: client.sipSize !== undefined ? String(client.sipSize) : "0",
      occupation: client.occupation || "",
      department: client.department || "",
      income: client.income || "",
      fatherName: client.fatherName || "",
      motherName: client.motherName || "",
      address: client.address || "",
      dob: client.dob || "",
      age: client.age !== undefined && client.age !== null ? String(client.age) : "",
      pan: client.pan || "",
      aadhar: client.aadhar || "",
      kycStatus: getKycBadge(client.kycStatus).label,
      taxStatusCategory: inferTaxStatusCategory(client.taxStatusCategory, client.taxStatus),
      taxStatus: client.taxStatus || "",
      bankDetails: initialBanks[0]?.bankDetails || client.bankDetails || "",
      accountType: initialBanks[0]?.accountType || normalizedAcc,
      bankAccountNo: initialBanks[0]?.bankAccountNo || client.bankAccountNo || "",
      banks: initialBanks,
      nomineeName: initialNominees[0]?.name || "",
      nomineeRelation: initialNominees[0]?.relation || "WIFE",
      nomineeIdType: initialNominees[0]?.idType || "Aadhar",
      nomineeIdNumber: initialNominees[0]?.idNumber || "",
      nominees: initialNominees,
      mobile: client.mobile || client.phone || "",
      email: client.email || "",
      remarks: client.remarks || "",
      status: client.status || "ACTIVE",
    });
    setActiveTab("personal");
    setIsFormModalOpen(true);
  };

  // Bank handlers (Multiple banks up to 5)
  const handleAddBank = () => {
    if (formData.banks.length >= 5) {
      toast.error("Maximum 5 bank accounts allowed");
      return;
    }
    setFormData((prev) => ({
      ...prev,
      banks: [
        ...prev.banks,
        {
          bankDetails: "",
          accountType: "Savings",
          bankAccountNo: "",
        },
      ],
    }));
  };

  const handleRemoveBank = (index: number) => {
    if (formData.banks.length <= 1) {
      setFormData((prev) => ({
        ...prev,
        banks: [
          {
            bankDetails: "",
            accountType: "Savings",
            bankAccountNo: "",
          },
        ],
        bankDetails: "",
        accountType: "Savings",
        bankAccountNo: "",
      }));
      return;
    }
    setFormData((prev) => {
      const updated = prev.banks.filter((_, i) => i !== index);
      return {
        ...prev,
        banks: updated,
        bankDetails: updated[0]?.bankDetails || "",
        accountType: updated[0]?.accountType || "Savings",
        bankAccountNo: updated[0]?.bankAccountNo || "",
      };
    });
  };

  const handleBankChange = (
    index: number,
    field: "bankDetails" | "accountType" | "bankAccountNo",
    value: string
  ) => {
    setFormData((prev) => {
      const updated = [...prev.banks];
      updated[index] = { ...updated[index], [field]: value };
      return {
        ...prev,
        banks: updated,
        bankDetails: index === 0 && field === "bankDetails" ? value : (updated[0]?.bankDetails || ""),
        accountType: index === 0 && field === "accountType" ? value : (updated[0]?.accountType || "Savings"),
        bankAccountNo: index === 0 && field === "bankAccountNo" ? value : (updated[0]?.bankAccountNo || ""),
      };
    });
  };

  // Nominee handlers (Multiple nominees up to 3)
  const handleAddNominee = () => {
    if (formData.nominees.length >= 3) {
      toast.error("Maximum 3 nominees can be added");
      return;
    }
    setFormData((prev) => ({
      ...prev,
      nominees: [
        ...prev.nominees,
        {
          name: "",
          relation: "WIFE",
          idType: "Aadhar",
          idNumber: "",
        },
      ],
    }));
  };

  const handleRemoveNominee = (index: number) => {
    if (formData.nominees.length <= 1) {
      setFormData((prev) => ({
        ...prev,
        nominees: [
          {
            name: "",
            relation: "WIFE",
            idType: "Aadhar",
            idNumber: "",
          },
        ],
        nomineeName: "",
        nomineeRelation: "WIFE",
        nomineeIdType: "Aadhar",
        nomineeIdNumber: "",
      }));
      return;
    }
    setFormData((prev) => {
      const updated = prev.nominees.filter((_, i) => i !== index);
      return {
        ...prev,
        nominees: updated,
        nomineeName: updated[0]?.name || "",
        nomineeRelation: updated[0]?.relation || "WIFE",
        nomineeIdType: updated[0]?.idType || "Aadhar",
        nomineeIdNumber: updated[0]?.idNumber || "",
      };
    });
  };

  const handleNomineeChange = (
    index: number,
    field: "name" | "relation" | "idType" | "idNumber",
    value: string
  ) => {
    setFormData((prev) => {
      const updated = [...prev.nominees];
      updated[index] = { ...updated[index], [field]: value };
      return {
        ...prev,
        nominees: updated,
        nomineeName: index === 0 && field === "name" ? value : (updated[0]?.name || ""),
        nomineeRelation: index === 0 && field === "relation" ? value : (updated[0]?.relation || "WIFE"),
        nomineeIdType: index === 0 && field === "idType" ? (value as "Aadhar" | "PAN") : (updated[0]?.idType || "Aadhar"),
        nomineeIdNumber: index === 0 && field === "idNumber" ? value : (updated[0]?.idNumber || ""),
      };
    });
  };

  // When DOB changes: Auto-calculate Age!
  const handleDobChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    const computedAge = calculateAgeFromDob(val);
    setFormData((prev) => ({
      ...prev,
      dob: val,
      age: computedAge !== null ? String(computedAge) : "",
    }));
  };

  // Quick Add RM
  const handleCreateRm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newRmInput.trim()) return;
    try {
      const res = await api.post("/cbi/rms", { name: newRmInput.trim() });
      if (res.data?.success) {
        toast.success(`Relationship Manager ${newRmInput.trim().toUpperCase()} added`);
        await fetchRms();
        setFormData((prev) => ({ ...prev, rm: newRmInput.trim().toUpperCase() }));
        setIsAddRmModalOpen(false);
        setNewRmInput("");
      }
    } catch (err: unknown) {
      toast.error(getApiErrorMessage(err, "Failed to add RM"));
    }
  };

  // Handle Form Submit (Create or Update)
  const handleSubmitClient = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.clientName.trim()) {
      toast.error("Client Name is required");
      setActiveTab("personal");
      return;
    }

    try {
      setIsSubmitting(true);
      const payload: Partial<ClientData> & Record<string, unknown> = {
        clientName: formData.clientName.trim(),
        onboardingDate: formData.onboardingDate || new Date().toISOString().slice(0, 10),
        mandate: formData.mandate.trim(),
        rm: (formData.rm || "").trim().toUpperCase(),
        aof: formData.aof.trim(),
        sipSize: Number(formData.sipSize) || 0,
        occupation: formData.occupation.trim(),
        department: formData.department.trim(),
        income: formData.income.trim(),
        fatherName: formData.fatherName.trim(),
        motherName: formData.motherName.trim(),
        address: formData.address.trim(),
        dob: formData.dob.trim(),
        pan: formData.pan.trim().toUpperCase(),
        aadhar: formData.aadhar.trim(),
        kycStatus: formData.kycStatus.trim(),
        taxStatusCategory: formData.taxStatusCategory,
        taxStatus: formData.taxStatus.trim(),
        bankDetails: formData.bankDetails.trim(),
        accountType: formData.accountType.trim(),
        bankAccountNo: formData.bankAccountNo.trim(),
        banks: (formData.banks || [])
          .map((b) => ({
            bankDetails: (b.bankDetails || "").trim(),
            accountType: (b.accountType || "Savings").trim(),
            bankAccountNo: (b.bankAccountNo || "").trim(),
          }))
          .filter((b) => b.bankDetails !== "" || b.bankAccountNo !== ""),
        nomineeName: formData.nomineeName.trim(),
        nomineeRelation: formData.nomineeRelation.trim().toUpperCase(),
        nomineeIdType: formData.nomineeIdType,
        nomineeIdNumber: formData.nomineeIdNumber.trim().toUpperCase(),
        nominees: (formData.nominees || [])
          .map((n) => ({
            name: (n.name || "").trim(),
            relation: (n.relation || "WIFE").trim().toUpperCase(),
            idType: n.idType || "Aadhar",
            idNumber: (n.idNumber || "").trim().toUpperCase(),
          }))
          .filter((n) => n.name !== ""),
        mobile: formData.mobile.trim(),
        email: formData.email.trim(),
        remarks: formData.remarks.trim(),
        status: formData.status,
      };

      // Optional SN
      if (formData.sn.trim()) {
        payload.sn = Number(formData.sn);
      }

      // Client Code (auto-assigned by default, editable by user; concurrent bump only if untouched auto-assigned value)
      const trimmedCode = formData.clientCode.trim().toUpperCase();
      if (selectedClient && !trimmedCode) {
        toast.error("C.Code cannot be empty when updating a client");
        setActiveTab("personal");
        return;
      }
      if (trimmedCode) {
        payload.clientCode = trimmedCode;
      }
      if (!selectedClient && trimmedCode === nextClientCode) {
        payload.autoAssignedCode = true;
      }

      // Age calculation
      if (formData.age.trim()) {
        payload.age = Number(formData.age);
      }

      if (selectedClient) {
        if (!canEdit) {
          toast.error("You do not have permission to edit client records. Please contact an administrator.");
          return;
        }
        // Update
        const res = await api.put(`/cbi/clients/${selectedClient._id}`, payload);
        if (res.data?.success) {
          toast.success("Client record updated in Client Master");
          setIsFormModalOpen(false);
          await fetchClients();
        }
      } else {
        // Create
        const res = await api.post("/cbi/clients", payload);
        if (res.data?.success) {
          toast.success("Client successfully registered in Client Master");
          setIsFormModalOpen(false);
          setCurrentPage(1);
          await fetchClients();
        }
      }
    } catch (err: unknown) {
      console.error("submitClient error:", err);
      toast.error(getApiErrorMessage(err, "Failed to save client record"));
    } finally {
      setIsSubmitting(false);
    }
  };

  // Handle Delete
  const handleDeleteConfirm = async () => {
    if (!clientToDelete) return;
    try {
      setIsSubmitting(true);
      const res = await api.delete(`/cbi/clients/${clientToDelete._id}`);
      if (res.data?.success) {
        toast.success("Client permanently deleted from Client Master, Onboarding & Portfolio Review");
        setIsDeleteModalOpen(false);
        setClientToDelete(null);
        await fetchClients();
      }
    } catch (err: unknown) {
      toast.error(getApiErrorMessage(err, "Failed to delete client"));
    } finally {
      setIsSubmitting(false);
    }
  };

  // Handle Delete All across Client Master, Onboarding & Portfolio Review
  const handleDeleteAllConfirm = async () => {
    try {
      setIsSubmitting(true);
      const res = await api.delete("/cbi/clients/all");
      if (res.data?.success) {
        toast.success(
          res.data.message ||
          "All entries permanently deleted from Client Master, Client Onboarding, and Portfolio Review"
        );
        setIsDeleteAllModalOpen(false);
        setClients([]);
        setCurrentPage(1);
        await fetchClients();
      }
    } catch (err: unknown) {
      toast.error(getApiErrorMessage(err, "Failed to delete all clients"));
    } finally {
      setIsSubmitting(false);
    }
  };

  // -------------------------------------------------------------
  // SHARED EXCEL EXPORT & TEMPLATE STANDARD SCHEMA
  // -------------------------------------------------------------

  // Shared column widths for both Export and Template
  const CLIENT_MASTER_COL_WIDTHS = [
    { wch: 6 },  // SN
    { wch: 14 }, // Client Code
    { wch: 30 }, // Client Name *
    { wch: 16 }, // Onboarding Date
    { wch: 14 }, // RM
    { wch: 14 }, // Monthly SIP
    { wch: 16 }, // Mandate
    { wch: 12 }, // AOF
    { wch: 18 }, // Occupation
    { wch: 16 }, // Department
    { wch: 16 }, // Annual Income
    { wch: 14 }, // DOB
    { wch: 8 },  // Age
    { wch: 14 }, // PAN
    { wch: 16 }, // Aadhaar
    { wch: 14 }, // KYC Status
    { wch: 24 }, // Tax Status Category
    { wch: 36 }, // Tax Status
    { wch: 24 }, // Father Name
    { wch: 24 }, // Mother Name
    { wch: 16 }, // Mobile
    { wch: 28 }, // Email
    { wch: 40 }, // Residential Address
    { wch: 14 }, // Tier
    { wch: 12 }, // Status
    { wch: 30 }, // Remarks
    // Banks 1 to 5
    { wch: 36 }, // Bank 1 Details
    { wch: 18 }, // Bank 1 Account No
    { wch: 14 }, // Bank 1 Account Type
    { wch: 36 }, // Bank 2 Details
    { wch: 18 }, // Bank 2 Account No
    { wch: 14 }, // Bank 2 Account Type
    { wch: 36 }, // Bank 3 Details
    { wch: 18 }, // Bank 3 Account No
    { wch: 14 }, // Bank 3 Account Type
    { wch: 36 }, // Bank 4 Details
    { wch: 18 }, // Bank 4 Account No
    { wch: 14 }, // Bank 4 Account Type
    { wch: 36 }, // Bank 5 Details
    { wch: 18 }, // Bank 5 Account No
    { wch: 14 }, // Bank 5 Account Type
    // Nominees 1 to 3
    { wch: 26 }, // Nominee 1 Name
    { wch: 18 }, // Nominee 1 Relation
    { wch: 16 }, // Nominee 1 ID Type
    { wch: 18 }, // Nominee 1 ID Number
    { wch: 26 }, // Nominee 2 Name
    { wch: 18 }, // Nominee 2 Relation
    { wch: 16 }, // Nominee 2 ID Type
    { wch: 18 }, // Nominee 2 ID Number
    { wch: 26 }, // Nominee 3 Name
    { wch: 18 }, // Nominee 3 Relation
    { wch: 16 }, // Nominee 3 ID Type
    { wch: 18 }, // Nominee 3 ID Number
  ];

  // Universal row formatter used identically for Export and Template
  const formatClientToExcelRow = (c: Partial<ClientData> & { tier?: string; createdAt?: string }, idx?: number) => {
    type BankSlot = Partial<{ bankDetails: string; accountType: string; bankAccountNo: string }>;
    type NomineeSlot = Partial<{ name: string; relation: string; idType: string; idNumber: string }>;
    const b1: BankSlot = c.banks?.[0] || { bankDetails: c.bankDetails, accountType: c.accountType, bankAccountNo: c.bankAccountNo };
    const b2: BankSlot = c.banks?.[1] || {};
    const b3: BankSlot = c.banks?.[2] || {};
    const b4: BankSlot = c.banks?.[3] || {};
    const b5: BankSlot = c.banks?.[4] || {};

    const n1: NomineeSlot = c.nominees?.[0] || { name: c.nomineeName, relation: c.nomineeRelation, idType: c.nomineeIdType, idNumber: c.nomineeIdNumber };
    const n2: NomineeSlot = c.nominees?.[1] || {};
    const n3: NomineeSlot = c.nominees?.[2] || {};

    return {
      SN: c.sn ?? (idx !== undefined ? idx + 1 : 1),
      "Client Code": c.clientCode || "",
      "Client Name *": c.clientName || c.companyName || "",
      "Onboarding Date": formatDateDDMMYYYY(c.onboardingDate || c.createdAt, ""),
      RM: c.rm || "",
      "Monthly SIP": c.sipSize ?? 0,
      Mandate: c.mandate || "",
      AOF: c.aof || "",
      Occupation: c.occupation || "",
      Department: c.department || "",
      "Annual Income": c.income || "",
      DOB: formatDateDDMMYYYY(c.dob, ""),
      Age: c.age !== undefined && c.age !== null ? c.age : "",
      PAN: c.pan || "",
      Aadhaar: c.aadhar || "",
      "KYC Status": getKycBadge(c.kycStatus).label,
      "Tax Status Category": c.taxStatusCategory || "",
      "Tax Status": c.taxStatus || "",
      "Father Name": c.fatherName || "",
      "Mother Name": c.motherName || "",
      Mobile: c.mobile || c.phone || "",
      Email: c.email || "",
      "Residential Address": c.address || "",
      Tier: c.tier || "RETAINER",
      Status: c.status || "ACTIVE",
      Remarks: c.remarks || "",
      // Banks 1 - 5
      "Bank 1 Details": b1?.bankDetails || "",
      "Bank 1 Account No": b1?.bankAccountNo || "",
      "Bank 1 Account Type": b1?.accountType || "Savings",
      "Bank 2 Details": b2?.bankDetails || "",
      "Bank 2 Account No": b2?.bankAccountNo || "",
      "Bank 2 Account Type": b2?.accountType || "",
      "Bank 3 Details": b3?.bankDetails || "",
      "Bank 3 Account No": b3?.bankAccountNo || "",
      "Bank 3 Account Type": b3?.accountType || "",
      "Bank 4 Details": b4?.bankDetails || "",
      "Bank 4 Account No": b4?.bankAccountNo || "",
      "Bank 4 Account Type": b4?.accountType || "",
      "Bank 5 Details": b5?.bankDetails || "",
      "Bank 5 Account No": b5?.bankAccountNo || "",
      "Bank 5 Account Type": b5?.accountType || "",
      // Nominees 1 - 3
      "Nominee 1 Name": n1?.name || "",
      "Nominee 1 Relation": n1?.relation || "",
      "Nominee 1 ID Type": n1?.idType || "",
      "Nominee 1 ID Number": n1?.idNumber || "",
      "Nominee 2 Name": n2?.name || "",
      "Nominee 2 Relation": n2?.relation || "",
      "Nominee 2 ID Type": n2?.idType || "",
      "Nominee 2 ID Number": n2?.idNumber || "",
      "Nominee 3 Name": n3?.name || "",
      "Nominee 3 Relation": n3?.relation || "",
      "Nominee 3 ID Type": n3?.idType || "",
      "Nominee 3 ID Number": n3?.idNumber || "",
    };
  };

  // 51-column instructions sheet embedded inside every export
  const CLIENT_MASTER_INSTRUCTIONS = [
    { "Field / Column": "SN", Requirement: "Optional", "Accepted Format / Values": "Integer e.g. 1, 2, 3", Notes: "Serial number. Leave blank for auto sequential numbering." },
    { "Field / Column": "Client Code", Requirement: "Optional", "Accepted Format / Values": "e.g. OR00001", Notes: "Leave blank for automatic system assignment (OR0000X)." },
    { "Field / Column": "Client Name *", Requirement: "MANDATORY", "Accepted Format / Values": "Full Client or Corporate Name", Notes: "Primary client identifier. This is the only mandatory field." },
    { "Field / Column": "Onboarding Date", Requirement: "Optional", "Accepted Format / Values": "DD-MM-YYYY (e.g. 12-11-2026)", Notes: "Date client registered. Defaults to current date if omitted." },
    { "Field / Column": "RM", Requirement: "Optional", "Accepted Format / Values": "Relationship Manager name", Notes: "Assigned RM from Relationship Managers master." },
    { "Field / Column": "Monthly SIP", Requirement: "Optional", "Accepted Format / Values": "Numeric (e.g. 12000)", Notes: "Monthly SIP volume in Rupees. Defaults to 0." },
    { "Field / Column": "Mandate", Requirement: "Optional", "Accepted Format / Values": "e.g. 5768-38701 or BOTH", Notes: "Registration mandate reference." },
    { "Field / Column": "AOF", Requirement: "Optional", "Accepted Format / Values": "e.g. 38701", Notes: "Account Opening Form (AOF) number." },
    { "Field / Column": "Occupation", Requirement: "Optional", "Accepted Format / Values": "Govt.Service / PSU / Private Service / Business", Notes: "Client employment type." },
    { "Field / Column": "Department", Requirement: "Optional", "Accepted Format / Values": "e.g. RSP, Railways, Education", Notes: "Workplace department or employer organization." },
    { "Field / Column": "Annual Income", Requirement: "Optional", "Accepted Format / Values": "<1 lac / 1 to 5 lac / 5 to 10 lac / 10 - 25 lac / > 25 lacs", Notes: "Income bracket." },
    { "Field / Column": "DOB", Requirement: "Optional", "Accepted Format / Values": "DD-MM-YYYY or DD/MM/YYYY", Notes: "Date of Birth. Automatically calculates Age." },
    { "Field / Column": "Age", Requirement: "Optional", "Accepted Format / Values": "Integer e.g. 39", Notes: "Calculated from DOB automatically if left empty." },
    { "Field / Column": "PAN", Requirement: "Optional", "Accepted Format / Values": "10-character PAN (e.g. BNLPM2029L)", Notes: "Income tax PAN number." },
    { "Field / Column": "Aadhaar", Requirement: "Optional", "Accepted Format / Values": "12-digit Aadhaar number", Notes: "Client Aadhaar identity number." },
    { "Field / Column": "KYC Status", Requirement: "Optional", "Accepted Format / Values": "Validated / Not Available / Frozen", Notes: "Compliance status. Defaults to Validated." },
    { "Field / Column": "Tax Status Category", Requirement: "Optional", "Accepted Format / Values": "Individual Investor / Non Individual Investor", Notes: "Investor tax classification category." },
    { "Field / Column": "Tax Status", Requirement: "Optional", "Accepted Format / Values": "Resident Individual, Minor, HUF, LLP, Trust, etc.", Notes: "Specific investor tax status under selected category." },
    { "Field / Column": "Father Name", Requirement: "Optional", "Accepted Format / Values": "Full Name", Notes: "Father's name." },
    { "Field / Column": "Mother Name", Requirement: "Optional", "Accepted Format / Values": "Full Name", Notes: "Mother's name." },
    { "Field / Column": "Mobile", Requirement: "Optional", "Accepted Format / Values": "10-digit number (e.g. 9776147497)", Notes: "Primary contact phone." },
    { "Field / Column": "Email", Requirement: "Optional", "Accepted Format / Values": "e.g. name@example.com", Notes: "Primary email address." },
    { "Field / Column": "Residential Address", Requirement: "Optional", "Accepted Format / Values": "Full Address", Notes: "Address populated into client 360° dossier." },
    { "Field / Column": "Tier", Requirement: "Optional", "Accepted Format / Values": "RETAINER / ENTERPRISE / MID_MARKET / GROWTH", Notes: "Client portfolio tier." },
    { "Field / Column": "Status", Requirement: "Optional", "Accepted Format / Values": "ACTIVE / INACTIVE", Notes: "Defaults to ACTIVE." },
    { "Field / Column": "Remarks", Requirement: "Optional", "Accepted Format / Values": "Text", Notes: "Internal notes or remarks." },
    { "Field / Column": "Bank 1 Details", Requirement: "Optional", "Accepted Format / Values": "Bank name, branch, IFSC", Notes: "Primary banking branch details." },
    { "Field / Column": "Bank 1 Account No", Requirement: "Optional", "Accepted Format / Values": "Account number", Notes: "Primary bank account number." },
    { "Field / Column": "Bank 1 Account Type", Requirement: "Optional", "Accepted Format / Values": "Savings / Current / NRE / NRO", Notes: "Defaults to Savings." },
    { "Field / Column": "Bank 2 Details", Requirement: "Optional", "Accepted Format / Values": "Bank name, branch, IFSC", Notes: "Secondary bank account." },
    { "Field / Column": "Bank 2 Account No", Requirement: "Optional", "Accepted Format / Values": "Account number", Notes: "Secondary account number." },
    { "Field / Column": "Bank 2 Account Type", Requirement: "Optional", "Accepted Format / Values": "Savings / Current / NRE / NRO", Notes: "Account type for bank 2." },
    { "Field / Column": "Bank 3 Details", Requirement: "Optional", "Accepted Format / Values": "Bank name, branch, IFSC", Notes: "Bank account 3." },
    { "Field / Column": "Bank 3 Account No", Requirement: "Optional", "Accepted Format / Values": "Account number", Notes: "Account number for bank 3." },
    { "Field / Column": "Bank 3 Account Type", Requirement: "Optional", "Accepted Format / Values": "Savings / Current / NRE / NRO", Notes: "Account type for bank 3." },
    { "Field / Column": "Bank 4 Details", Requirement: "Optional", "Accepted Format / Values": "Bank name, branch, IFSC", Notes: "Bank account 4." },
    { "Field / Column": "Bank 4 Account No", Requirement: "Optional", "Accepted Format / Values": "Account number", Notes: "Account number for bank 4." },
    { "Field / Column": "Bank 4 Account Type", Requirement: "Optional", "Accepted Format / Values": "Savings / Current / NRE / NRO", Notes: "Account type for bank 4." },
    { "Field / Column": "Bank 5 Details", Requirement: "Optional", "Accepted Format / Values": "Bank name, branch, IFSC", Notes: "Bank account 5." },
    { "Field / Column": "Bank 5 Account No", Requirement: "Optional", "Accepted Format / Values": "Account number", Notes: "Account number for bank 5." },
    { "Field / Column": "Bank 5 Account Type", Requirement: "Optional", "Accepted Format / Values": "Savings / Current / NRE / NRO", Notes: "Account type for bank 5." },
    { "Field / Column": "Nominee 1 Name", Requirement: "Optional", "Accepted Format / Values": "Full Name", Notes: "Primary nominee name." },
    { "Field / Column": "Nominee 1 Relation", Requirement: "Optional", "Accepted Format / Values": "WIFE / HUSBAND / MOTHER / FATHER / SON / DAUGHTER / OTHER", Notes: "Nominee 1 relationship." },
    { "Field / Column": "Nominee 1 ID Type", Requirement: "Optional", "Accepted Format / Values": "Aadhar / PAN", Notes: "Nominee 1 ID proof type." },
    { "Field / Column": "Nominee 1 ID Number", Requirement: "Optional", "Accepted Format / Values": "ID Number", Notes: "Nominee 1 Aadhaar or PAN number." },
    { "Field / Column": "Nominee 2 Name", Requirement: "Optional", "Accepted Format / Values": "Full Name", Notes: "Second nominee name." },
    { "Field / Column": "Nominee 2 Relation", Requirement: "Optional", "Accepted Format / Values": "Relationship", Notes: "Second nominee relationship." },
    { "Field / Column": "Nominee 2 ID Type", Requirement: "Optional", "Accepted Format / Values": "Aadhar / PAN", Notes: "Second nominee ID proof type." },
    { "Field / Column": "Nominee 2 ID Number", Requirement: "Optional", "Accepted Format / Values": "ID Number", Notes: "Second nominee ID number." },
    { "Field / Column": "Nominee 3 Name", Requirement: "Optional", "Accepted Format / Values": "Full Name", Notes: "Third nominee name." },
    { "Field / Column": "Nominee 3 Relation", Requirement: "Optional", "Accepted Format / Values": "Relationship", Notes: "Third nominee relationship." },
    { "Field / Column": "Nominee 3 ID Type", Requirement: "Optional", "Accepted Format / Values": "Aadhar / PAN", Notes: "Third nominee ID proof type." },
    { "Field / Column": "Nominee 3 ID Number", Requirement: "Optional", "Accepted Format / Values": "ID Number", Notes: "Third nominee ID number." },
    { "Field / Column": "Two-Way Interchangeable", Requirement: "Feature", "Accepted Format / Values": "Export Excel == Upload Template", Notes: "This exported file doubles as the upload template. Edit or append client records and upload directly via 'Upload Excel'!" },
  ];

  // Filtered Clients
  const filteredClients = useMemo(() => {
    return clients.filter((client) => {
      // Search
      if (searchTerm.trim()) {
        const term = searchTerm.toLowerCase();
        const matches =
          (client.clientName && client.clientName.toLowerCase().includes(term)) ||
          (client.companyName && client.companyName.toLowerCase().includes(term)) ||
          (client.clientCode && client.clientCode.toLowerCase().includes(term)) ||
          (client.pan && client.pan.toLowerCase().includes(term)) ||
          (client.aadhar && client.aadhar.includes(term)) ||
          (client.mobile && client.mobile.includes(term)) ||
          (client.bankAccountNo && client.bankAccountNo.includes(term)) ||
          (client.mandate && client.mandate.toLowerCase().includes(term));
        if (!matches) return false;
      }

      // RM
      if (selectedRm !== "ALL") {
        if ((client.rm || "").toUpperCase() !== selectedRm.toUpperCase()) return false;
      }

      // KYC (Strict 3 statuses)
      if (selectedKyc !== "ALL") {
        if (getKycBadge(client.kycStatus).label !== selectedKyc) return false;
      }

      // Occupation
      if (selectedOccupation !== "ALL") {
        if ((client.occupation || "").toUpperCase() !== selectedOccupation.toUpperCase()) return false;
      }

      return true;
    });
  }, [clients, searchTerm, selectedRm, selectedKyc, selectedOccupation]);

  const totalPages = Math.max(1, Math.ceil(filteredClients.length / pageSize));
  const safeCurrentPage = Math.min(currentPage, totalPages);
  const paginatedClients = useMemo(() => {
    const start = (safeCurrentPage - 1) * pageSize;
    return filteredClients.slice(start, start + pageSize);
  }, [filteredClients, safeCurrentPage, pageSize]);

  // Export to Excel (Single unified action: exports live records, or header-only template if empty)
  const handleExportExcel = () => {
    const sourceClients =
      filteredClients.length > 0
        ? filteredClients
        : clients.length > 0
          ? clients
          : [];
    const rows = sourceClients.map((c, idx) => formatClientToExcelRow(c, idx));

    const worksheet =
      rows.length > 0
        ? XLSX.utils.json_to_sheet(rows)
        : XLSX.utils.aoa_to_sheet([Object.keys(formatClientToExcelRow({}, 0))]);
    worksheet["!cols"] = CLIENT_MASTER_COL_WIDTHS;

    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Client Master");

    const instructionsSheet = XLSX.utils.json_to_sheet(CLIENT_MASTER_INSTRUCTIONS);
    instructionsSheet["!cols"] = [
      { wch: 28 },
      { wch: 14 },
      { wch: 45 },
      { wch: 65 },
    ];
    XLSX.utils.book_append_sheet(workbook, instructionsSheet, "Instructions & Guide");

    XLSX.writeFile(
      workbook,
      `DS_Nexus_Client_Master_${new Date().toISOString().slice(0, 10)}.xlsx`
    );
    trackCbiEvent({
      module: "CLIENT_MASTER",
      action: "EXPORT_EXCEL",
      description: `Exported Client Master to Excel spreadsheet (${rows.length} records, 51 columns)`,
      metadata: { recordCount: rows.length },
    });
    toast.success("Client Master exported to Excel (ready to edit & re-import)");
  };

  // -------------------------------------------------------------
  // BULK UPLOAD EXCEL TEMPLATE GENERATOR & PARSER
  // -------------------------------------------------------------

  // Helper: Format Date using local calendar fields (avoids UTC shift from .toISOString())
  const formatLocalYmd = (d: Date): string => {
    const safe = new Date(d.getTime() + 1000);
    const yyyy = safe.getFullYear();
    const mm = String(safe.getMonth() + 1).padStart(2, "0");
    const dd = String(safe.getDate()).padStart(2, "0");
    return `${yyyy}-${mm}-${dd}`;
  };

  // Helper: Parse date from Excel cell without UTC/DST off-by-one drift
  const parseExcelDate = (val: unknown): string => {
    if (!val && val !== 0) return "";
    if (val instanceof Date && !isNaN(val.getTime())) {
      return formatLocalYmd(val);
    }
    if (typeof val === "number" && Number.isFinite(val) && val > 1000) {
      // Guard against floating-point serials just shy of midnight (e.g. .9999)
      const serial = val - Math.floor(val) > 0.999 ? Math.round(val) : val;
      const parsed = XLSX.SSF.parse_date_code(serial);
      if (parsed && parsed.y && parsed.m && parsed.d) {
        const yyyy = String(parsed.y).padStart(4, "0");
        const mm = String(parsed.m).padStart(2, "0");
        const dd = String(parsed.d).padStart(2, "0");
        return `${yyyy}-${mm}-${dd}`;
      }
    }

    const s = String(val).trim();
    if (!s) return "";
    if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);

    const expandTwoDigitYear = (yrStr: string): string => {
      if (yrStr.length !== 2) return yrStr.padStart(4, "0");
      const yy = Number(yrStr);
      const currentYy = Number(String(new Date().getFullYear()).slice(-2));
      return String(yy > currentYy ? 1900 + yy : 2000 + yy);
    };

    const MONTH_MAP: Record<string, string> = {
      jan: "01", january: "01",
      feb: "02", february: "02",
      mar: "03", march: "03",
      apr: "04", april: "04",
      may: "05",
      jun: "06", june: "06",
      jul: "07", july: "07",
      aug: "08", august: "08",
      sep: "09", sept: "09", september: "09",
      oct: "10", october: "10",
      nov: "11", november: "11",
      dec: "12", december: "12",
    };

    const dmy = s.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})$/);
    if (dmy) {
      const dd = dmy[1].padStart(2, "0");
      const mm = dmy[2].padStart(2, "0");
      const yyyy = expandTwoDigitYear(dmy[3]);
      return `${yyyy}-${mm}-${dd}`;
    }

    const dMonY = s.match(/^(\d{1,2})[-\s/,]+([A-Za-z]{3,9})[-\s/,]+(\d{2,4})$/);
    if (dMonY) {
      const mm = MONTH_MAP[dMonY[2].toLowerCase()];
      if (mm) {
        const dd = dMonY[1].padStart(2, "0");
        const yyyy = expandTwoDigitYear(dMonY[3]);
        return `${yyyy}-${mm}-${dd}`;
      }
    }

    const monDY = s.match(/^([A-Za-z]{3,9})[-\s]+(\d{1,2}),?\s+(\d{2,4})$/);
    if (monDY) {
      const mm = MONTH_MAP[monDY[1].toLowerCase()];
      if (mm) {
        const dd = monDY[2].padStart(2, "0");
        const yyyy = expandTwoDigitYear(monDY[3]);
        return `${yyyy}-${mm}-${dd}`;
      }
    }

    const parsed = Date.parse(s);
    if (!isNaN(parsed)) {
      return formatLocalYmd(new Date(parsed));
    }
    return s;
  };

  const cleanStr = (val: unknown): string => (val === undefined || val === null ? "" : String(val).trim());
  const cleanNum = (val: unknown, defaultVal = 0): number => {
    if (val === undefined || val === null) return defaultVal;
    if (typeof val === "number") return isNaN(val) ? defaultVal : val;
    const s = String(val).replace(/[^\d.-]/g, "").trim();
    const n = parseFloat(s);
    return isNaN(n) ? defaultVal : n;
  };

  // Parse uploaded Excel file with fuzzy header matching & complete 51-column extraction
  const handleFileSelection = async (file: File) => {
    if (!file) return;
    setBulkUploadFile(file);
    setBulkParseWarnings([]);
    try {
      const buffer = await file.arrayBuffer();
      const workbook = XLSX.read(buffer, { type: "array" });
      const sheetName = workbook.SheetNames[0];
      const sheet = workbook.Sheets[sheetName];
      const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: "" });

      if (!rawRows || rawRows.length === 0) {
        toast.error("The uploaded file contains no data rows");
        setParsedBulkClients([]);
        return;
      }

      const normalizeKey = (key: string) => key.toLowerCase().replace(/[^a-z0-9]/g, "");

      const mappedClients: Partial<ClientData>[] = [];
      const warnings: string[] = [];

      rawRows.forEach((row, idx) => {
        const rowNum = idx + 2;
        const mapped: Partial<ClientData> & { tier?: string } = {};

        const rawBankDetails: Record<number, string> = {};
        const rawBankAccNo: Record<number, string> = {};
        const rawBankAccType: Record<number, string> = {};

        const rawNomName: Record<number, string> = {};
        const rawNomRel: Record<number, string> = {};
        const rawNomIdType: Record<number, string> = {};
        const rawNomIdNum: Record<number, string> = {};

        for (const [rawKey, rawVal] of Object.entries(row)) {
          const k = normalizeKey(rawKey);
          const v = cleanStr(rawVal);
          if (!v && rawVal !== 0) continue;

          if (
            k.includes("clientname") ||
            k === "name" ||
            k.includes("customername") ||
            k.includes("investorname") ||
            k.includes("applicantname") ||
            k.includes("firstapplicant") ||
            k.includes("partyname") ||
            k.includes("fullname") ||
            k.includes("holdername")
          ) mapped.clientName = v;
          else if (k.includes("clientcode") || k === "ccode" || k === "code" || k === "ucc") mapped.clientCode = v.toUpperCase();
          else if (k === "sn" || k.includes("serialno") || k.includes("serialnumber") || k === "sno") mapped.sn = cleanNum(rawVal);
          else if (k.includes("onboard") || k === "onboardingdate" || k === "regdate") mapped.onboardingDate = parseExcelDate(rawVal);
          else if (k === "rm" || k.includes("relationshipmanager") || k === "advisor") mapped.rm = v.toUpperCase();
          else if (k.includes("sip") || k.includes("sipsize") || k.includes("monthlysip") || k.includes("sipamount")) mapped.sipSize = cleanNum(rawVal);
          else if (k.includes("occupat") || k === "job" || k === "profession") mapped.occupation = v;
          else if (k.includes("dept") || k.includes("department") || k === "org" || k.includes("organization")) mapped.department = v;
          else if (k.includes("income") || k.includes("annualincome") || k.includes("salary")) mapped.income = v;
          else if (k === "dob" || k.includes("dateofbirth") || k.includes("birthdate")) mapped.dob = parseExcelDate(rawVal);
          else if (k === "age") mapped.age = cleanNum(rawVal) || undefined;
          else if (k.includes("pan") || k.includes("panno") || k.includes("pannumber")) mapped.pan = v.toUpperCase();
          else if (k.includes("aadhar") || k.includes("aadhaar") || k.includes("aadharno")) mapped.aadhar = v;
          else if (k.includes("taxstatuscategory")) mapped.taxStatusCategory = v;
          else if (k.includes("taxstatus")) mapped.taxStatus = v;
          else if (k.includes("kyc")) mapped.kycStatus = v;
          else if (k.includes("father")) mapped.fatherName = v;
          else if (k.includes("mother")) mapped.motherName = v;
          else if (k.includes("mobile") || k.includes("phone") || k.includes("contact")) mapped.mobile = v;
          else if (k.includes("email") || k.includes("mail")) mapped.email = v;
          else if (k.includes("address") || k.includes("location") || k.includes("residence")) mapped.address = v;
          else if (k.includes("mandate")) mapped.mandate = v;
          else if (k.includes("aof")) mapped.aof = v;
          else if (k.includes("tier")) mapped.tier = v;
          else if (k.includes("status")) mapped.status = v;
          else if (k.includes("remark") || k.includes("note") || k.includes("comment")) mapped.remarks = v;
          // Banks 1..5 (check Account Type before Account No so "bank1accounttype" never collides with "bank1account")
          else {
            let matchedBankField = false;
            for (let b = 1; b <= 5; b++) {
              if (k.includes(`bank${b}details`) || k.includes(`bank${b}name`)) {
                rawBankDetails[b] = v;
                matchedBankField = true;
                break;
              }
              if (
                k.includes(`bank${b}accounttype`) ||
                k.includes(`bank${b}actype`) ||
                k.includes(`bank${b}type`)
              ) {
                rawBankAccType[b] = v;
                matchedBankField = true;
                break;
              }
              if (
                k.includes(`bank${b}accountno`) ||
                k.includes(`bank${b}accountnumber`) ||
                k.includes(`bank${b}accno`) ||
                k.includes(`bank${b}acno`) ||
                (k.includes(`bank${b}account`) && !k.includes("type"))
              ) {
                rawBankAccNo[b] = v;
                matchedBankField = true;
                break;
              }
            }
            if (matchedBankField) continue;

            // Unnumbered bank (fallback to Bank 1; check Account Type before Account No)
            if (k.includes("bankdetails") || k === "bank" || k.includes("bankname") || k.includes("bankbranch")) {
              if (!rawBankDetails[1]) rawBankDetails[1] = v;
            } else if (k.includes("accounttype") || k.includes("actype")) {
              if (!rawBankAccType[1]) rawBankAccType[1] = v;
            } else if (
              k.includes("accountno") ||
              k.includes("bankaccountno") ||
              k.includes("acno") ||
              k.includes("acnumber")
            ) {
              if (!rawBankAccNo[1]) rawBankAccNo[1] = v;
            }
            // Nominees 1..3
            else if (k.includes("nominee1name")) rawNomName[1] = v;
            else if (k.includes("nominee1relation") || k.includes("nomrelation1")) rawNomRel[1] = v;
            else if (k.includes("nominee1idtype") || k.includes("nominee1type")) rawNomIdType[1] = v;
            else if (k.includes("nominee1idnumber") || k.includes("nominee1idno") || k.includes("nominee1id")) rawNomIdNum[1] = v;
            else if (k.includes("nominee2name")) rawNomName[2] = v;
            else if (k.includes("nominee2relation") || k.includes("nomrelation2")) rawNomRel[2] = v;
            else if (k.includes("nominee2idtype") || k.includes("nominee2type")) rawNomIdType[2] = v;
            else if (k.includes("nominee2idnumber") || k.includes("nominee2idno") || k.includes("nominee2id")) rawNomIdNum[2] = v;
            else if (k.includes("nominee3name")) rawNomName[3] = v;
            else if (k.includes("nominee3relation") || k.includes("nomrelation3")) rawNomRel[3] = v;
            else if (k.includes("nominee3idtype") || k.includes("nominee3type")) rawNomIdType[3] = v;
            else if (k.includes("nominee3idnumber") || k.includes("nominee3idno") || k.includes("nominee3id")) rawNomIdNum[3] = v;
            // Unnumbered nominee (fallback to Nominee 1)
            else if ((k.includes("nomineename") || k === "nominee") && !k.includes("2") && !k.includes("3")) {
              if (!rawNomName[1]) rawNomName[1] = v;
            } else if ((k.includes("nomineerelation") || k.includes("nomrelation") || k === "relationship") && !k.includes("2") && !k.includes("3")) {
              if (!rawNomRel[1]) rawNomRel[1] = v;
            } else if ((k.includes("nomineeidtype") || k === "idtype") && !k.includes("2") && !k.includes("3")) {
              if (!rawNomIdType[1]) rawNomIdType[1] = v;
            } else if ((k.includes("nomineeidnumber") || k.includes("nomineeidno") || k === "idnumber") && !k.includes("2") && !k.includes("3")) {
              if (!rawNomIdNum[1]) rawNomIdNum[1] = v;
            }
          }
        }

        // Assemble parsed banks (1 to 5)
        const parsedBanks: Array<{ bankDetails: string; bankAccountNo: string; accountType: string }> = [];
        for (let b = 1; b <= 5; b++) {
          const d = rawBankDetails[b];
          const no = rawBankAccNo[b];
          const rawType = (rawBankAccType[b] || "Savings").trim().toUpperCase();
          let t = "Savings";
          if (rawType === "CURRENT") t = "Current";
          else if (rawType === "NRE") t = "NRE";
          else if (rawType === "NRO") t = "NRO";

          if (d || no) {
            parsedBanks.push({
              bankDetails: d || "",
              bankAccountNo: no || "",
              accountType: t,
            });
          }
        }
        mapped.banks = parsedBanks;
        if (parsedBanks.length > 0) {
          mapped.bankDetails = parsedBanks[0].bankDetails;
          mapped.bankAccountNo = parsedBanks[0].bankAccountNo;
          mapped.accountType = parsedBanks[0].accountType;
        }

        // Assemble parsed nominees (1 to 3)
        const parsedNominees: Array<{
          name: string;
          relation: string;
          idType: "Aadhar" | "PAN";
          idNumber: string;
        }> = [];
        for (let n = 1; n <= 3; n++) {
          const nm = rawNomName[n];
          const rel = (rawNomRel[n] || "WIFE").trim().toUpperCase();
          const rawIdT = (rawNomIdType[n] || "Aadhar").trim().toUpperCase();
          const idType = rawIdT === "PAN" ? "PAN" : "Aadhar";
          const idNum = (rawNomIdNum[n] || "").trim().toUpperCase();

          if (nm) {
            parsedNominees.push({
              name: nm,
              relation: rel,
              idType,
              idNumber: idNum,
            });
          }
        }
        mapped.nominees = parsedNominees;
        if (parsedNominees.length > 0) {
          mapped.nomineeName = parsedNominees[0].name;
          mapped.nomineeRelation = parsedNominees[0].relation;
          mapped.nomineeIdType = parsedNominees[0].idType;
          mapped.nomineeIdNumber = parsedNominees[0].idNumber;
        }

        if (mapped.clientName && mapped.clientName.trim()) {
          mappedClients.push(mapped);
        } else {
          const hasAnyVal = Object.values(mapped).some((val) => val !== "" && val !== undefined);
          if (hasAnyVal) {
            warnings.push(`Row ${rowNum}: Skipped because 'Client Name' is missing.`);
          }
        }
      });

      if (mappedClients.length === 0) {
        toast.error("No valid client records found. Please ensure 'Client Name' is filled.");
        setParsedBulkClients([]);
      } else {
        setParsedBulkClients(mappedClients);
        setBulkParseWarnings(warnings);
        toast.success(`Parsed ${mappedClients.length} client record(s) from Excel`);
      }
    } catch (err: unknown) {
      console.error("Excel parse error:", err);
      toast.error("Failed to parse Excel file. Please ensure it is a valid .xlsx or .xls file.");
      setParsedBulkClients([]);
    }
  };

  // Submit parsed bulk clients to API in chunked batches (unlimited rows)
  const handleConfirmBulkUpload = async () => {
    if (parsedBulkClients.length === 0) {
      toast.error("No parsed clients to upload");
      return;
    }

    const BATCH_SIZE = 2000;
    let totalImported = 0;
    let totalSkipped = 0;

    try {
      setIsUploadingBulk(true);
      for (let i = 0; i < parsedBulkClients.length; i += BATCH_SIZE) {
        const batch = parsedBulkClients.slice(i, i + BATCH_SIZE);
        const res = await api.post(
          "/cbi/clients/bulk",
          { clients: batch },
          { timeout: 120000 }
        );
        if (res.data?.success) {
          totalImported += Number(res.data.count || 0);
          totalSkipped += Number(res.data.skippedCount || 0);
        }
      }

      toast.success(
        totalSkipped > 0
          ? `Imported ${totalImported} client(s); ${totalSkipped} duplicate/skipped row(s).`
          : `Successfully imported ${totalImported} client(s)!`
      );
      setIsBulkUploadModalOpen(false);
      setBulkUploadFile(null);
      setParsedBulkClients([]);
      setBulkParseWarnings([]);
      setCurrentPage(1);
      await fetchClients();
    } catch (err: unknown) {
      console.error("Bulk upload error:", err);
      if (totalImported > 0) {
        await fetchClients();
      }
      toast.error(getApiErrorMessage(err, "Failed to bulk upload clients"));
    } finally {
      setIsUploadingBulk(false);
    }
  };

  // Aggregate Stats
  const totalSipBook = useMemo(() => {
    return clients.reduce((acc, c) => acc + (c.sipSize || 0), 0);
  }, [clients]);

  const kycValidatedCount = useMemo(() => {
    return clients.filter((c) => getKycBadge(c.kycStatus).label === "Validated").length;
  }, [clients]);

  const uniqueRms = useMemo(() => {
    const set = new Set<string>();
    clients.forEach((c) => {
      if (c.rm) set.add(c.rm.trim().toUpperCase());
    });
    rms.forEach((r) => set.add(r.name.trim().toUpperCase()));
    return Array.from(set).sort();
  }, [clients, rms]);

  return (
    <div className="space-y-6 pb-12">
      {/* Header Banner */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 md:gap-4 bg-white p-4 sm:p-6 rounded-2xl border border-slate-200 shadow-xs text-left">
        <div className="flex items-center justify-between gap-2 min-w-0">
          {/* Mobile: left-aligned icon + title & subtitle */}
          <div className="flex md:hidden flex-row items-center gap-2 min-w-0 flex-1">
            <span className="p-1.5 rounded-xl bg-indigo-50 text-indigo-600 border border-indigo-100 shrink-0">
              <Building2 className="size-4" />
            </span>
            <div className="min-w-0">
              <h1 className="text-[15px] font-bold text-slate-900 tracking-tight truncate">
                Client Master
              </h1>
              <p className="text-[11px] text-slate-500 font-medium truncate">
                Client accounts &amp; wealth directory
              </p>
            </div>
          </div>

          {/* Mobile: Add RM + Add Client neatly on top-right */}
          <div className="flex md:hidden items-center gap-1.5 shrink-0">
            <button
              onClick={() => setIsAddRmModalOpen(true)}
              className="inline-flex items-center gap-1 px-2 py-1.5 min-h-[36px] rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-semibold transition-all cursor-pointer border border-slate-200 whitespace-nowrap"
              title="Add a Relationship Manager"
            >
              <Users className="size-3.5 text-indigo-600 shrink-0" />
              <span>Add RM</span>
            </button>
            <button
              onClick={handleOpenAddModal}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 min-h-[36px] rounded-xl bg-[#007aff] text-white text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap"
            >
              <Plus className="size-3.5 shrink-0" />
              <span>Add Client</span>
            </button>
          </div>

          {/* Desktop/Laptop: original layout */}
          <div className="hidden md:flex items-center gap-2">
            <span className="p-2 rounded-xl bg-indigo-50 text-indigo-600 border border-indigo-100">
              <Building2 className="size-5" />
            </span>
            <div>
              <h1 className="text-xl font-extrabold text-slate-900 tracking-tight">
                Client Master
              </h1>
              <p className="text-xs text-slate-500 font-medium">
                Client accounts &amp; wealth directory
              </p>
            </div>
          </div>
        </div>

        {/* Remaining icon utilities row below on mobile; full toolbar on desktop */}
        <div
          className={`grid ${canDelete && clients.length > 0 ? "grid-cols-4" : "grid-cols-3"
            } gap-2 w-full md:w-auto md:flex md:flex-wrap md:items-center md:justify-end md:gap-2.5`}
        >
          <button
            onClick={() => setIsAddRmModalOpen(true)}
            className="hidden md:inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold transition-all cursor-pointer border border-slate-200 whitespace-nowrap"
            title="Add a Relationship Manager"
          >
            <Users className="size-3.5 text-indigo-600 shrink-0" />
            <span>Add RM</span>
          </button>

          <button
            onClick={() => {
              setBulkUploadFile(null);
              setParsedBulkClients([]);
              setBulkParseWarnings([]);
              setIsBulkUploadModalOpen(true);
              trackCbiEvent({
                module: "CLIENT_MASTER",
                action: "OPEN_BULK_UPLOAD",
                description: "Opened Bulk Upload Excel modal in Client Master",
              });
            }}
            className="max-md:col-span-1 max-md:justify-center max-md:min-h-[40px] max-md:px-0 inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold border border-slate-300 transition-all cursor-pointer shadow-xs whitespace-nowrap"
            title="Upload completed Excel file to bulk import clients"
            aria-label="Upload Excel"
          >
            <Upload className="size-4 md:size-3.5 text-indigo-600 shrink-0" />
            <span className="hidden md:inline">Upload Excel</span>
          </button>

          <button
            onClick={handleExportExcel}
            className="max-md:col-span-1 max-md:justify-center max-md:min-h-[40px] max-md:px-0 inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold border border-slate-300 transition-all cursor-pointer shadow-xs whitespace-nowrap"
            title="Export Client Master to Excel"
            aria-label="Export Excel"
          >
            <Download className="size-4 md:size-3.5 text-emerald-600 shrink-0" />
            <span className="hidden md:inline">Export Excel</span>
          </button>

          <button
            onClick={fetchClients}
            disabled={loading}
            className="max-md:col-span-1 max-md:min-h-[40px] max-md:flex max-md:items-center max-md:justify-center p-2 rounded-xl bg-white hover:bg-slate-50 text-slate-600 border border-slate-300 transition-all cursor-pointer shadow-xs"
            title="Refresh Client Master"
            aria-label="Refresh Client Master"
          >
            <RefreshCw className={`size-4 ${loading ? "animate-spin text-indigo-600" : ""}`} />
          </button>

          {canDelete && clients.length > 0 && (
            <button
              type="button"
              onClick={() => setIsDeleteAllModalOpen(true)}
              disabled={isSubmitting}
              className="max-md:col-span-1 max-md:justify-center max-md:min-h-[40px] max-md:px-0 inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-600 text-xs font-semibold border border-rose-200 transition-all cursor-pointer shadow-xs whitespace-nowrap disabled:opacity-50"
              title="Delete all entries from Client Master, Client Onboarding & Portfolio Review"
              aria-label="Delete All"
            >
              <Trash2 className="size-4 md:size-3.5 shrink-0" />
              <span className="hidden md:inline">Delete All</span>
            </button>
          )}

          <MagneticButton
            type="button"
            onClick={handleOpenAddModal}
            className="hidden md:inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium transition-colors cursor-pointer whitespace-nowrap"
          >
            <Plus className="size-4 shrink-0" />
            <span>Add Client</span>
          </MagneticButton>
        </div>
      </div>

      {/* KPI Stats Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
        <div className="p-3.5 sm:p-4 bg-white rounded-xl border border-slate-200/90 shadow-xs min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            Total Clients
          </p>
          <div className="flex flex-wrap items-baseline gap-2 mt-1">
            <span className="text-lg sm:text-2xl font-black text-slate-900">{clients.length}</span>
            <span className="text-[11px] text-emerald-600 font-medium">Clients</span>
          </div>
        </div>

        <div className="p-3.5 sm:p-4 bg-white rounded-xl border border-slate-200/90 shadow-xs min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            Monthly SIP Book
          </p>
          <div className="flex flex-wrap items-baseline gap-2 mt-1">
            <span className="text-lg sm:text-2xl font-black text-indigo-600 break-words">
              {formatINR(totalSipBook)}
            </span>
            <span className="text-[11px] text-slate-400 font-medium">/ month</span>
          </div>
        </div>

        <div className="p-3.5 sm:p-4 bg-white rounded-xl border border-slate-200/90 shadow-xs min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            KYC Validated
          </p>
          <div className="flex flex-wrap items-baseline gap-2 mt-1">
            <span className="text-lg sm:text-2xl font-black text-emerald-600">
              {kycValidatedCount} / {clients.length}
            </span>
            <span className="text-[11px] text-emerald-600 font-medium">
              {clients.length ? Math.round((kycValidatedCount / clients.length) * 100) : 0}%
            </span>
          </div>
        </div>

        <div className="p-3.5 sm:p-4 bg-white rounded-xl border border-slate-200/90 shadow-xs min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            Assigned RMs
          </p>
          <div className="flex flex-wrap items-baseline gap-2 mt-1">
            <span className="text-lg sm:text-2xl font-black text-purple-600">{uniqueRms.length}</span>
            <span className="text-[11px] text-slate-400 font-medium">Advisors</span>
          </div>
        </div>
      </div>

      {/* Search & Filters - Stacked on mobile, 1 Line on Desktop */}
      <div className="p-3 bg-white rounded-xl border border-slate-200 shadow-xs flex flex-col md:flex-row md:items-center gap-2.5">
        {/* 1. Search Bar */}
        <div className="relative flex-1 min-w-0 md:max-w-xs md:focus-within:max-w-md group search-expand">
          <Search className="size-4 text-slate-400 group-focus-within:text-indigo-600 group-focus-within:scale-110 transition-all absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => {
              setSearchTerm(e.target.value);
              setCurrentPage(1);
            }}
            placeholder="Search by Name, C.Code, PAN, Aadhar, Mobile, Bank A/C..."
            className="search-expand w-full !pl-10 pr-4 py-2 bg-slate-50 hover:bg-slate-100/80 focus:bg-white border border-slate-200 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/15 rounded-xl text-xs font-medium text-slate-800 placeholder-slate-400 outline-hidden"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 md:flex items-center gap-2.5 shrink-0">
          {/* 2. RM Filter */}
          <select
            value={selectedRm}
            onChange={(e) => {
              setSelectedRm(e.target.value);
              setCurrentPage(1);
            }}
            className="shrink-0 w-full md:w-36 px-3 py-2 bg-slate-50 hover:bg-slate-100/80 focus:bg-white border border-slate-200 focus:border-indigo-500 rounded-xl text-xs font-medium text-slate-700 outline-hidden cursor-pointer transition-all"
          >
            <option value="ALL">All RMs</option>
            {uniqueRms.map((rm) => (
              <option key={rm} value={rm}>
                RM: {rm}
              </option>
            ))}
          </select>

          {/* 3. KYC Status Filter (3 options: Validated, Not Available, Frozen) */}
          <select
            value={selectedKyc}
            onChange={(e) => {
              setSelectedKyc(e.target.value);
              setCurrentPage(1);
            }}
            className="shrink-0 w-full md:w-36 px-3 py-2 bg-slate-50 hover:bg-slate-100/80 focus:bg-white border border-slate-200 focus:border-indigo-500 rounded-xl text-xs font-medium text-slate-700 outline-hidden cursor-pointer transition-all"
          >
            <option value="ALL">All KYC Status</option>
            {KYC_STATUS_OPTIONS.map((k) => (
              <option key={k} value={k}>
                {k}
              </option>
            ))}
          </select>

          {/* 4. Occupation Filter */}
          <select
            value={selectedOccupation}
            onChange={(e) => {
              setSelectedOccupation(e.target.value);
              setCurrentPage(1);
            }}
            className="shrink-0 w-full md:w-40 px-3 py-2 bg-slate-50 hover:bg-slate-100/80 focus:bg-white border border-slate-200 focus:border-indigo-500 rounded-xl text-xs font-medium text-slate-700 outline-hidden cursor-pointer transition-all"
          >
            <option value="ALL">All Occupations</option>
            {OCCUPATION_OPTIONS.map((occ) => (
              <option key={occ} value={occ}>
                {occ}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Main Client DB Table */}
      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs flex flex-col h-[65vh] md:h-[calc(100vh-310px)] min-h-[420px]">
        {/* DESKTOP VIEW: Full Horizontal Table with Sticky Header & Internal Scroll */}
        <div className="hidden md:block flex-1 min-h-0 overflow-auto">
          <table className="w-full text-left border-collapse">
            <thead className="sticky top-0 z-10 bg-slate-50 shadow-[0_1px_0_0_rgb(226,232,240)]">
              <tr className="bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                <th className="py-2.5 px-2 w-10 text-center whitespace-nowrap">SN</th>
                <th className="py-2.5 px-2 text-center whitespace-nowrap">C.Code / Date</th>
                <th className="py-2.5 px-2.5 w-[175px] max-w-[185px] text-left whitespace-nowrap">Client Name</th>
                <th className="py-2.5 px-2 text-center whitespace-nowrap">RM / SIP</th>
                <th className="py-2.5 px-2 text-center whitespace-nowrap">DOB / Age</th>
                <th className="py-2.5 px-2 text-left whitespace-nowrap">PAN / Aadhar</th>
                <th className="py-2.5 px-2 text-center whitespace-nowrap">KYC Status</th>
                <th className="py-2.5 px-2.5 text-left whitespace-nowrap">Bank Details</th>
                <th className="py-2.5 px-2 text-left whitespace-nowrap">Nominee</th>
                <th className="py-2.5 px-2 text-center whitespace-nowrap">Mobile</th>
                <th className="py-2.5 px-2 text-center whitespace-nowrap">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {loading ? (
                <tr>
                  <td colSpan={11} className="py-16 text-center text-slate-400">
                    <Loader2 className="size-6 animate-spin mx-auto text-indigo-600 mb-2" />
                    <span>Loading Client Master records...</span>
                  </td>
                </tr>
              ) : filteredClients.length === 0 ? (
                <tr>
                  <td colSpan={11} className="py-16 text-center text-slate-400">
                    <p className="text-sm font-semibold text-slate-600">No client records found</p>
                    <p className="text-xs text-slate-400 mt-1">
                      Try adjusting your search criteria or add a new client to Client Master.
                    </p>
                  </td>
                </tr>
              ) : (
                paginatedClients.map((client, index) => {
                  return (
                    <tr
                      key={client._id}
                      className="hover:bg-slate-50/70 transition-colors group cursor-pointer"
                      onClick={() => handleOpenDossier(client)}
                    >
                      {/* SN (continuous) */}
                      <td className="py-2.5 px-2 text-center align-middle font-mono font-bold text-slate-500 whitespace-nowrap">
                        {client.sn ?? (safeCurrentPage - 1) * pageSize + index + 1}
                      </td>

                      {/* C.Code & Onboarding Date (one below the other) */}
                      <td className="py-2.5 px-2 text-center align-middle whitespace-nowrap">
                        <div className="flex flex-col items-center justify-center">
                          <span className="inline-block px-2 py-0.5 rounded-md font-mono text-[11px] font-bold bg-slate-100 text-slate-800 border border-slate-200 whitespace-nowrap">
                            {client.clientCode || "—"}
                          </span>
                          <span
                            className="mt-0.5 font-mono text-[10px] text-slate-400 font-medium whitespace-nowrap"
                            title="Client Onboarding Date (Data Creation Date)"
                          >
                            {formatDateDDMMYYYY(client.onboardingDate || client.createdAt)}
                          </span>
                        </div>
                      </td>

                      {/* Client Name */}
                      <td className="py-2.5 px-2.5 text-left align-middle font-semibold text-slate-900 max-w-[185px]">
                        <div className="min-w-0">
                          <p className="font-bold text-slate-900 truncate" title={client.clientName || client.companyName}>
                            {client.clientName || client.companyName}
                          </p>
                          <p className="text-[10px] text-slate-400 mt-0.5 truncate">
                            {client.occupation || "Investor"}{" "}
                            {client.department ? `• ${client.department}` : ""}
                          </p>
                        </div>
                      </td>

                      {/* RM & SIP Size (centered one below the other) */}
                      <td className="py-2.5 px-2 text-center align-middle whitespace-nowrap">
                        <div className="flex flex-col items-center justify-center">
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-purple-50 text-purple-700 border border-purple-200 inline-block whitespace-nowrap">
                            {client.rm || "—"}
                          </span>
                          <span className="mt-0.5 font-mono font-bold text-xs text-indigo-600 whitespace-nowrap">
                            {formatINR(client.sipSize || 0)}
                          </span>
                        </div>
                      </td>

                      {/* DOB / Age (centered one below the other) */}
                      <td className="py-2.5 px-2 text-center align-middle whitespace-nowrap">
                        <div className="flex flex-col items-center justify-center">
                          <span className="font-mono text-[11px] font-semibold text-slate-800 whitespace-nowrap">
                            {formatDateDDMMYYYY(client.dob)}
                          </span>
                          {client.age !== undefined && client.age !== null ? (
                            <span className="mt-0.5 px-1.5 py-0.2 rounded text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 inline-block whitespace-nowrap">
                              {client.age} yrs
                            </span>
                          ) : (
                            <span className="text-[10px] text-slate-400 font-mono">—</span>
                          )}
                        </div>
                      </td>

                      {/* PAN & Aadhar (left-aligned, clean monospace pair) */}
                      <td className="py-2.5 px-2 text-left align-middle font-mono whitespace-nowrap">
                        <div>
                          <p className="font-bold text-xs text-slate-800 tracking-wider">
                            {client.pan || "—"}
                          </p>
                          <p className="mt-0.5 text-[11px] text-slate-500 font-medium tracking-wide">
                            {client.aadhar || "—"}
                          </p>
                        </div>
                      </td>

                      {/* KYC Status (3 statuses: Validated [green], Not Available [orange], Frozen [red]) */}
                      <td className="py-2.5 px-2 text-center align-middle whitespace-nowrap">
                        {(() => {
                          const badge = getKycBadge(client.kycStatus);
                          return (
                            <span
                              className={`inline-flex items-center justify-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold border whitespace-nowrap ${badge.pillClass}`}
                            >
                              {badge.icon === "validated" && <CheckCircle2 className="size-3 shrink-0" />}
                              {badge.icon === "not_available" && <AlertTriangle className="size-3 shrink-0" />}
                              {badge.icon === "frozen" && <AlertOctagon className="size-3 shrink-0" />}
                              <span>{badge.label}</span>
                            </span>
                          );
                        })()}
                      </td>

                      {/* Bank Details */}
                      <td className="py-2.5 px-2.5 text-left align-middle text-slate-600">
                        <div className="max-w-[170px]">
                          <div className="flex items-center gap-1.5">
                            <p className="text-xs font-semibold text-slate-800 truncate" title={client.bankDetails}>
                              {client.bankDetails || "—"}
                            </p>
                            {client.banks && client.banks.length > 1 && (
                              <span
                                className="inline-flex items-center px-1.5 py-0.5 rounded-full text-[9px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200/80 shrink-0"
                                title={client.banks
                                  .map((b) => `${b.bankDetails || "Bank"} (${b.bankAccountNo || "A/C"} - ${b.accountType || "Savings"})`)
                                  .join("; ")}
                              >
                                +{client.banks.length - 1}
                              </span>
                            )}
                          </div>
                          {client.bankAccountNo && (
                            <p className="mt-0.5 text-[10px] font-mono text-slate-400 font-medium truncate">
                              A/C: {client.bankAccountNo} ({client.accountType || "Savings"})
                            </p>
                          )}
                        </div>
                      </td>

                      {/* Nominee */}
                      <td className="py-2.5 px-2 text-left align-middle text-slate-700">
                        {client.nomineeName ? (
                          <div className="max-w-[140px]">
                            <div className="flex items-center gap-1.5">
                              <p className="font-semibold text-xs text-slate-900 truncate">
                                {client.nomineeName}
                              </p>
                              {client.nominees && client.nominees.length > 1 && (
                                <span
                                  className="inline-flex items-center px-1.5 py-0.5 rounded-full text-[9px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200/80 shrink-0"
                                  title={client.nominees
                                    .map(
                                      (n) =>
                                        `${n.name} (${n.relation}${n.idNumber ? ` - ${n.idType || "ID"}: ${n.idNumber}` : ""
                                        })`
                                    )
                                    .join("; ")}
                                >
                                  +{client.nominees.length - 1}
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-1.5 mt-0.5">
                              <span className="text-[10px] text-slate-400 font-bold uppercase">
                                {client.nomineeRelation || "Nominee"}
                              </span>
                              {(client.nominees?.[0]?.idNumber || client.nomineeIdNumber) && (
                                <span className="text-[9px] font-mono font-semibold text-indigo-600 bg-indigo-50/90 px-1 py-0.2 rounded border border-indigo-200/50">
                                  {client.nominees?.[0]?.idType || client.nomineeIdType || "ID"}:{" "}
                                  {client.nominees?.[0]?.idNumber || client.nomineeIdNumber}
                                </span>
                              )}
                            </div>
                          </div>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>

                      {/* Mobile */}
                      <td className="py-2.5 px-2 text-center align-middle font-mono text-xs font-semibold text-slate-700 whitespace-nowrap">
                        {client.mobile || client.phone || "—"}
                      </td>

                      {/* Actions */}
                      <td
                        className="py-2.5 px-2 text-center align-middle whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="flex items-center justify-center gap-1">
                          <button
                            onClick={() => handleOpenDossier(client)}
                            className="p-1.5 rounded-lg hover:bg-indigo-50 text-slate-400 hover:text-indigo-600 transition-colors cursor-pointer"
                            title="View Full Client Dossier"
                          >
                            <Eye className="size-3.5" />
                          </button>
                          {canEdit && (
                            <button
                              onClick={() => handleOpenEditModal(client)}
                              className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-400 hover:text-slate-700 transition-colors cursor-pointer"
                              title="Edit Client"
                            >
                              <Edit className="size-3.5" />
                            </button>
                          )}
                          {canDelete && (
                            <button
                              onClick={() => {
                                setClientToDelete(client);
                                setIsDeleteModalOpen(true);
                              }}
                              className="p-1.5 rounded-lg hover:bg-rose-50 text-slate-400 hover:text-rose-600 transition-colors cursor-pointer"
                              title="Permanently Delete Client"
                            >
                              <Trash2 className="size-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* MOBILE VIEW: Card-Based Responsive Stream (Visible on Mobile < md) */}
        <div className="block md:hidden flex-1 min-h-0 overflow-y-auto divide-y divide-slate-100">
          {loading ? (
            <div className="py-14 text-center text-slate-400">
              <Loader2 className="size-6 animate-spin mx-auto text-indigo-600 mb-2" />
              <span>Loading Client Master records...</span>
            </div>
          ) : filteredClients.length === 0 ? (
            <div className="py-14 text-center text-slate-400 p-4">
              <p className="text-sm font-semibold text-slate-600">No client records found</p>
              <p className="text-xs text-slate-400 mt-1">
                Try adjusting your search criteria or register a new client.
              </p>
            </div>
          ) : (
            paginatedClients.map((client, index) => {
              const kycBadge = getKycBadge(client.kycStatus);
              return (
                <div
                  key={client._id}
                  onClick={() => handleOpenDossier(client)}
                  className="p-4 hover:bg-slate-50 transition-colors cursor-pointer space-y-3"
                >
                  {/* Top Line: SN, Client Code, KYC Badge */}
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="font-mono text-xs font-bold text-slate-400">
                        #{client.sn ?? (safeCurrentPage - 1) * pageSize + index + 1}
                      </span>
                      <span className="px-2 py-0.5 rounded-md font-mono text-xs font-bold bg-slate-100 text-slate-800 border border-slate-200">
                        {client.clientCode || "—"}
                      </span>
                    </div>

                    <span
                      className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-[10px] font-bold border ${kycBadge.pillClass}`}
                    >
                      {kycBadge.icon === "validated" && <CheckCircle2 className="size-3" />}
                      {kycBadge.icon === "not_available" && <AlertTriangle className="size-3" />}
                      {kycBadge.icon === "frozen" && <AlertOctagon className="size-3" />}
                      <span>{kycBadge.label}</span>
                    </span>
                  </div>

                  {/* Client Name & RM */}
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 leading-tight">
                      {client.clientName}
                    </h3>
                    <div className="flex items-center gap-2 mt-1 text-xs text-slate-500">
                      <span>RM: <strong className="text-slate-700">{client.rm || "Unassigned"}</strong></span>
                      <span>•</span>
                      <span>SIP: <strong className="font-mono text-indigo-600">₹{(client.sipSize || 0).toLocaleString("en-IN")}/mo</strong></span>
                    </div>
                  </div>

                  {/* Identification Details */}
                  <div className="grid grid-cols-2 gap-2 text-[11px] p-2.5 rounded-xl bg-slate-50 border border-slate-100">
                    <div>
                      <span className="text-slate-400 block text-[10px] font-medium">PAN / Aadhar</span>
                      <span className="font-mono font-bold text-slate-800">{client.pan || "—"}</span>
                      {client.aadhar && (
                        <span className="text-slate-500 block font-mono text-[10px] truncate">{client.aadhar}</span>
                      )}
                    </div>
                    <div>
                      <span className="text-slate-400 block text-[10px] font-medium">Contact Phone</span>
                      <span className="font-mono font-semibold text-slate-700">
                        {client.mobile || client.phone || "—"}
                      </span>
                    </div>
                  </div>

                  {/* Bank & Nominee Snapshot */}
                  {(client.bankDetails || client.nomineeName) && (
                    <div className="text-[11px] text-slate-600 space-y-0.5">
                      {client.bankDetails && (
                        <div className="truncate">
                          <span className="text-slate-400 text-[10px]">Bank: </span>
                          <span className="font-medium text-slate-700">{client.bankDetails}</span>
                          {client.bankAccountNo && (
                            <span className="font-mono text-slate-500 text-[10px]"> ({client.bankAccountNo})</span>
                          )}
                        </div>
                      )}
                      {client.nomineeName && (
                        <div className="truncate">
                          <span className="text-slate-400 text-[10px]">Nominee: </span>
                          <span className="font-medium text-slate-700">{client.nomineeName}</span>
                          {client.nomineeRelation && (
                            <span className="text-slate-400 text-[10px]"> ({client.nomineeRelation})</span>
                          )}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Action Buttons Row */}
                  <div
                    className="pt-1 flex items-center justify-between border-t border-slate-100/80"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <button
                      type="button"
                      onClick={() => handleOpenDossier(client)}
                      className="px-3 py-1.5 rounded-lg text-xs font-bold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 transition-colors flex items-center gap-1.5 cursor-pointer"
                    >
                      <Eye className="size-3.5" />
                      <span>View Dossier</span>
                    </button>

                    <div className="flex items-center gap-1.5">
                      {canEdit && (
                        <button
                          type="button"
                          onClick={() => handleOpenEditModal(client)}
                          className="p-1.5 rounded-lg bg-slate-100 text-slate-600 hover:text-slate-900 transition-colors cursor-pointer"
                          title="Edit Client"
                        >
                          <Edit className="size-3.5" />
                        </button>
                      )}
                      {canDelete && (
                        <button
                          type="button"
                          onClick={() => {
                            setClientToDelete(client);
                            setIsDeleteModalOpen(true);
                          }}
                          className="p-1.5 rounded-lg bg-rose-50 text-rose-600 hover:bg-rose-100 transition-colors cursor-pointer"
                          title="Delete Client"
                        >
                          <Trash2 className="size-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Pagination Footer */}
        <CbiPaginationFooter
          page={safeCurrentPage}
          totalPages={totalPages}
          pageSize={pageSize}
          totalItems={filteredClients.length}
          pageSizeOptions={[10, 25, 50, 100]}
          onPageChange={setCurrentPage}
          onPageSizeChange={(nextSize: number) => {
            setPageSize(nextSize);
            setCurrentPage(1);
          }}
        />
      </div>

      {/* ======================================================== */}
      {/* ADD / EDIT CLIENT MODAL                                 */}
      {/* ======================================================== */}
      {isFormModalOpen && (
        <div className="fixed inset-0 z-50 flex items-start sm:items-center justify-center bg-black/60 backdrop-blur-xs p-3 sm:p-4 overflow-y-auto">
          <div className="bg-white w-full max-w-3xl rounded-2xl shadow-2xl border border-slate-200 overflow-hidden my-auto animate-in fade-in zoom-in-95 duration-150">
            {/* Modal Header */}
            <div className="flex items-center justify-between px-4 sm:px-6 py-4 border-b border-slate-100 bg-slate-50/50">
              <div className="flex items-center gap-3">
                <div className="p-2 rounded-xl bg-indigo-50 text-indigo-600">
                  <Building2 className="size-5" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-slate-900">
                    {selectedClient ? "Edit Client" : "Register New Client"}
                  </h2>
                  <p className="text-xs text-slate-500">
                    {selectedClient
                      ? `Updating records for C.Code: ${formData.clientCode || selectedClient.clientCode}`
                      : "Serial Number is auto-generated; C.Code is pre-filled and editable"}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setIsFormModalOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-100 cursor-pointer"
              >
                <X className="size-5" />
              </button>
            </div>

            {/* Modal Navigation Tabs */}
            <div className="flex overflow-x-auto border-b border-slate-200 px-4 sm:px-6 bg-white gap-1.5 sm:gap-2 scrollbar-none">
              <button
                type="button"
                onClick={() => setActiveTab("personal")}
                className={`py-3 px-2.5 sm:px-3 text-xs font-semibold border-b-2 transition-all cursor-pointer whitespace-nowrap shrink-0 ${activeTab === "personal"
                  ? "border-indigo-600 text-indigo-600"
                  : "border-transparent text-slate-500 hover:text-slate-800"
                  }`}
              >
                1. Personal & KYC
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("investment")}
                className={`py-3 px-2.5 sm:px-3 text-xs font-semibold border-b-2 transition-all cursor-pointer whitespace-nowrap shrink-0 ${activeTab === "investment"
                  ? "border-indigo-600 text-indigo-600"
                  : "border-transparent text-slate-500 hover:text-slate-800"
                  }`}
              >
                2. Investment & Mandate
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("banking")}
                className={`py-3 px-2.5 sm:px-3 text-xs font-semibold border-b-2 transition-all cursor-pointer whitespace-nowrap shrink-0 ${activeTab === "banking"
                  ? "border-indigo-600 text-indigo-600"
                  : "border-transparent text-slate-500 hover:text-slate-800"
                  }`}
              >
                3. Bank & Remittance
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("nominee")}
                className={`py-3 px-2.5 sm:px-3 text-xs font-semibold border-b-2 transition-all cursor-pointer whitespace-nowrap shrink-0 ${activeTab === "nominee"
                  ? "border-indigo-600 text-indigo-600"
                  : "border-transparent text-slate-500 hover:text-slate-800"
                  }`}
              >
                4. Nominee & Family
              </button>
            </div>

            {/* Modal Form Body */}
            <form onSubmit={handleSubmitClient}>
              <div className="p-4 sm:p-6 max-h-[68vh] overflow-y-auto space-y-4">
                {/* TAB 1: PERSONAL & KYC */}
                {activeTab === "personal" && (
                  <div className="space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                      {/* SN (Auto-generated / Non-editable) */}
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          SN (Serial Number)
                          <span className="text-slate-400 font-normal ml-1">(Auto-generated)</span>
                        </label>
                        <input
                          type="number"
                          readOnly
                          value={formData.sn}
                          placeholder="Auto"
                          className="w-full px-3 py-2 bg-slate-100/90 border border-slate-200 rounded-xl text-xs font-mono font-bold text-slate-600 outline-hidden cursor-not-allowed select-none shadow-inner"
                        />
                      </div>

                      {/* C.Code (Pre-filled Auto-assigned & Editable) */}
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          C.Code
                        </label>
                        <input
                          type="text"
                          value={formData.clientCode}
                          onChange={(e) =>
                            setFormData({ ...formData, clientCode: e.target.value.toUpperCase() })
                          }
                          placeholder="Auto if blank (e.g. OR01520)"
                          className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono font-bold uppercase text-slate-800 outline-hidden focus:bg-white focus:border-indigo-500 transition-colors"
                        />
                      </div>

                      {/* Client Onboarding Date (System Date / Non-editable) */}
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Onboarding Date
                          <span className="text-emerald-600 font-semibold ml-1">
                            (System Date)
                          </span>
                        </label>
                        <input
                          type="text"
                          readOnly
                          value={formData.onboardingDate}
                          className="w-full px-3 py-2 bg-slate-100/90 border border-slate-200 rounded-xl text-xs font-mono font-bold text-slate-600 outline-hidden cursor-not-allowed select-none shadow-inner"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      {/* Client Name */}
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Client Name <span className="text-rose-500">*</span>
                        </label>
                        <input
                          type="text"
                          required
                          value={formData.clientName}
                          onChange={(e) => setFormData({ ...formData, clientName: e.target.value })}
                          placeholder="e.g. SHAKTI PRASAD MOHAPATRA"
                          className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-800 outline-hidden focus:bg-white focus:border-indigo-500"
                        />
                      </div>

                      {/* Mobile */}
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Mobile Number
                        </label>
                        <input
                          type="text"
                          value={formData.mobile}
                          onChange={(e) => setFormData({ ...formData, mobile: e.target.value })}
                          placeholder="e.g. 9776147497"
                          className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono text-slate-800 outline-hidden focus:bg-white focus:border-indigo-500"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                      {/* DOB */}
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Date of Birth (DOB)
                        </label>
                        <input
                          type="date"
                          value={formData.dob}
                          onChange={handleDobChange}
                          className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-800 outline-hidden focus:bg-white focus:border-indigo-500 cursor-pointer"
                        />
                      </div>

                      {/* Age (Auto-calculated / Non-editable) */}
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Age <span className="text-emerald-600 font-normal">(Auto-calculated)</span>
                        </label>
                        <input
                          type="number"
                          readOnly
                          value={formData.age}
                          placeholder="Auto from DOB"
                          className="w-full px-3 py-2 bg-slate-100/90 border border-slate-200 rounded-xl text-xs font-bold text-slate-700 outline-hidden cursor-not-allowed select-none shadow-inner"
                        />
                      </div>

                      {/* Email */}
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Email Address
                        </label>
                        <input
                          type="email"
                          value={formData.email}
                          onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                          placeholder="client@gmail.com"
                          className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 outline-hidden focus:bg-white focus:border-indigo-500"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                      {/* PAN */}
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          PAN Number
                        </label>
                        <input
                          type="text"
                          value={formData.pan}
                          onChange={(e) =>
                            setFormData({ ...formData, pan: e.target.value.toUpperCase() })
                          }
                          placeholder="e.g. BNLPM2029L"
                          className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono font-bold uppercase text-slate-800 outline-hidden focus:bg-white focus:border-indigo-500"
                        />
                      </div>

                      {/* Aadhar */}
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Aadhar Number
                        </label>
                        <input
                          type="text"
                          value={formData.aadhar}
                          onChange={(e) => setFormData({ ...formData, aadhar: e.target.value })}
                          placeholder="12 digit Aadhar"
                          className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono text-slate-800 outline-hidden focus:bg-white focus:border-indigo-500"
                        />
                      </div>

                      {/* KYC Status (Strict 3 statuses: Validated, Not Available, Frozen) */}
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          KYC Status
                        </label>
                        <select
                          value={formData.kycStatus}
                          onChange={(e) => setFormData({ ...formData, kycStatus: e.target.value })}
                          className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-800 outline-hidden focus:bg-white focus:border-indigo-500 cursor-pointer"
                        >
                          {KYC_STATUS_OPTIONS.map((k) => (
                            <option key={k} value={k}>
                              {k}
                            </option>
                          ))}
                        </select>
                      </div>

                      {/* Annual Income */}
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Annual Income
                        </label>
                        <select
                          value={formData.income}
                          onChange={(e) => setFormData({ ...formData, income: e.target.value })}
                          className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-800 outline-hidden focus:bg-white focus:border-indigo-500 cursor-pointer"
                        >
                          <option value="">Select Income</option>
                          {INCOME_OPTIONS.map((opt) => (
                            <option key={opt} value={opt}>
                              {opt}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    {/* Tax Status (Two-Step Dependent Selector: Individual Investor / Non Individual Investor) */}
                    <div className="p-3.5 rounded-xl bg-slate-50/80 border border-slate-200/80 space-y-2.5">
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <span className="text-xs font-semibold text-slate-700">
                          Tax Status
                        </span>
                        {formData.taxStatusCategory && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">
                            {formData.taxStatusCategory}
                          </span>
                        )}
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                            Investor Category
                          </label>
                          <select
                            value={formData.taxStatusCategory}
                            onChange={(e) => {
                              const nextCat = e.target.value as TaxStatusCategory;
                              const nextOptions = nextCat
                                ? TAX_STATUS_OPTIONS_BY_CATEGORY[nextCat]
                                : [];
                              const keepExisting =
                                nextCat && nextOptions.includes(formData.taxStatus);
                              setFormData({
                                ...formData,
                                taxStatusCategory: nextCat,
                                taxStatus: keepExisting ? formData.taxStatus : "",
                              });
                            }}
                            className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-semibold text-slate-800 outline-hidden focus:border-indigo-500 cursor-pointer"
                          >
                            <option value="">Select Investor Type</option>
                            <option value="Individual Investor">Individual Investor</option>
                            <option value="Non Individual Investor">Non Individual Investor</option>
                          </select>
                        </div>

                        <div>
                          <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                            Corresponding Tax Status
                          </label>
                          <select
                            value={formData.taxStatus}
                            disabled={!formData.taxStatusCategory}
                            onChange={(e) =>
                              setFormData({ ...formData, taxStatus: e.target.value })
                            }
                            className={`w-full px-3 py-2 border rounded-xl text-xs font-medium outline-hidden transition-colors ${
                              formData.taxStatusCategory
                                ? "bg-white border-slate-200 text-slate-800 focus:border-indigo-500 cursor-pointer"
                                : "bg-slate-100 border-slate-200 text-slate-400 cursor-not-allowed"
                            }`}
                          >
                            <option value="">
                              {formData.taxStatusCategory
                                ? `Select ${formData.taxStatusCategory} Status`
                                : "Select Investor Category first"}
                            </option>
                            {formData.taxStatusCategory &&
                              TAX_STATUS_OPTIONS_BY_CATEGORY[formData.taxStatusCategory].map(
                                (opt) => (
                                  <option key={opt} value={opt}>
                                    {opt}
                                  </option>
                                )
                              )}
                          </select>
                        </div>
                      </div>
                    </div>

                    {/* Address */}
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Residential Address
                      </label>
                      <textarea
                        rows={2}
                        value={formData.address}
                        onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                        placeholder="e.g. E-78, PH-1, BASANTI NGR, ROURKELA, 769012"
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 outline-hidden focus:bg-white focus:border-indigo-500"
                      />
                    </div>
                  </div>
                )}

                {/* TAB 2: INVESTMENT & MANDATE */}
                {activeTab === "investment" && (
                  <div className="space-y-4">
                    <div className="flex flex-col sm:flex-row gap-4">
                      {/* RM with inline Add RM capability */}
                      <div className="w-full sm:w-52 shrink-0">
                        <div className="flex items-center justify-between mb-1 gap-2">
                          <label className="block text-xs font-semibold text-slate-700 truncate">
                            Relationship Manager (RM)
                          </label>
                          <button
                            type="button"
                            onClick={() => setIsAddRmModalOpen(true)}
                            className="text-[11px] font-bold text-indigo-600 hover:text-indigo-700 cursor-pointer flex items-center gap-0.5 shrink-0"
                          >
                            <Plus className="size-3" />
                            Add RM
                          </button>
                        </div>
                        <select
                          value={formData.rm}
                          onChange={(e) => setFormData({ ...formData, rm: e.target.value })}
                          className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-800 outline-hidden focus:bg-white focus:border-indigo-500"
                        >
                          {uniqueRms.map((rm) => (
                            <option key={rm} value={rm}>
                              {rm}
                            </option>
                          ))}
                        </select>
                      </div>

                      {/* Monthly SIP Size */}
                      <div className="flex-1 min-w-0">
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Monthly SIP Size (₹)
                        </label>
                        <input
                          type="number"
                          value={formData.sipSize}
                          onChange={(e) => setFormData({ ...formData, sipSize: e.target.value })}
                          placeholder="e.g. 12000"
                          className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono font-bold text-indigo-600 outline-hidden focus:bg-white focus:border-indigo-500"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      {/* Mandate */}
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Mandate / Registration ID
                        </label>
                        <input
                          type="text"
                          value={formData.mandate}
                          onChange={(e) => setFormData({ ...formData, mandate: e.target.value })}
                          placeholder="e.g. 5768-38701 or BOTH"
                          className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono text-slate-800 outline-hidden focus:bg-white focus:border-indigo-500"
                        />
                      </div>

                      {/* AOF */}
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          AOF (Account Opening Form No.)
                        </label>
                        <input
                          type="text"
                          value={formData.aof}
                          onChange={(e) => setFormData({ ...formData, aof: e.target.value })}
                          placeholder="e.g. 38701"
                          className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono text-slate-800 outline-hidden focus:bg-white focus:border-indigo-500"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                      {/* Occupation */}
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Occupation
                        </label>
                        <select
                          value={formData.occupation}
                          onChange={(e) => setFormData({ ...formData, occupation: e.target.value })}
                          className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-800 outline-hidden focus:bg-white focus:border-indigo-500"
                        >
                          {OCCUPATION_OPTIONS.map((occ) => (
                            <option key={occ} value={occ}>
                              {occ}
                            </option>
                          ))}
                        </select>
                      </div>

                      {/* Department */}
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Department / Employer
                        </label>
                        <input
                          type="text"
                          value={formData.department}
                          onChange={(e) => setFormData({ ...formData, department: e.target.value })}
                          placeholder="e.g. RSP, SAIL"
                          className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 outline-hidden focus:bg-white focus:border-indigo-500"
                        />
                      </div>

                      {/* Annual Income */}
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Annual Income
                        </label>
                        <select
                          value={formData.income}
                          onChange={(e) => setFormData({ ...formData, income: e.target.value })}
                          className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-800 outline-hidden focus:bg-white focus:border-indigo-500 cursor-pointer"
                        >
                          <option value="">Select Income Range</option>
                          {INCOME_OPTIONS.map((opt) => (
                            <option key={opt} value={opt}>
                              {opt}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    {/* Remarks */}
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Remarks / Security Note
                      </label>
                      <input
                        type="text"
                        value={formData.remarks}
                        onChange={(e) => setFormData({ ...formData, remarks: e.target.value })}
                        placeholder="e.g. Pattanaik@1967, rourkela"
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 outline-hidden focus:bg-white focus:border-indigo-500"
                      />
                    </div>
                  </div>
                )}

                {/* TAB 3: BANKING */}
                {activeTab === "banking" && (
                  <div className="space-y-4">
                    {/* Header */}
                    <div className="flex items-center justify-between pb-1 border-b border-slate-100">
                      <div className="flex items-center gap-2">
                        <CreditCard className="size-4 text-indigo-600" />
                        <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider">
                          Bank Accounts
                        </h4>
                        <span className="text-[11px] font-medium text-slate-400">
                          ({formData.banks.length}/5)
                        </span>
                      </div>

                      {formData.banks.length < 5 && (
                        <button
                          type="button"
                          onClick={handleAddBank}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-indigo-600 bg-indigo-50 hover:bg-indigo-100 hover:text-indigo-700 rounded-lg transition-colors border border-indigo-200/80 cursor-pointer shadow-2xs"
                        >
                          <Plus className="size-3.5" />
                          <span>+ Add Bank</span>
                        </button>
                      )}
                    </div>

                    {/* Bank List (Up to 5) */}
                    <div className="space-y-3">
                      {formData.banks.map((bank, idx) => (
                        <div
                          key={idx}
                          className="p-3 bg-slate-50/70 border border-slate-200/80 rounded-xl space-y-2.5 transition-all"
                        >
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-1.5">
                              <span className="size-5 rounded-full bg-indigo-100 text-indigo-700 text-[10px] font-bold flex items-center justify-center">
                                {idx + 1}
                              </span>
                              <span className="text-xs font-semibold text-slate-700">
                                Bank Account {idx + 1}
                              </span>
                              {idx === 0 && (
                                <span className="text-[10px] font-semibold text-indigo-600 bg-indigo-50 px-1.5 py-0.2 rounded border border-indigo-200/60">
                                  Primary
                                </span>
                              )}
                            </div>

                            {formData.banks.length > 1 && (
                              <button
                                type="button"
                                onClick={() => handleRemoveBank(idx)}
                                className="inline-flex items-center gap-1 text-[11px] font-medium text-rose-500 hover:text-rose-700 hover:bg-rose-50 px-2 py-0.5 rounded transition-colors cursor-pointer"
                                title="Remove Bank Account"
                              >
                                <Trash2 className="size-3" />
                                <span>Remove</span>
                              </button>
                            )}
                          </div>

                          <div>
                            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                              Bank Details (Bank Name, Branch, IFSC, MICR)
                            </label>
                            <input
                              type="text"
                              value={bank.bankDetails}
                              onChange={(e) =>
                                handleBankChange(idx, "bankDetails", e.target.value)
                              }
                              placeholder="e.g. SBI, BASANTI NGR, SBIN0014915, MICR-769002023"
                              className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-medium text-slate-800 outline-hidden focus:border-indigo-500 transition-all"
                            />
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            {/* Account Type */}
                            <div>
                              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                                Account Type
                              </label>
                              <select
                                value={bank.accountType}
                                onChange={(e) =>
                                  handleBankChange(idx, "accountType", e.target.value)
                                }
                                className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-semibold text-slate-800 outline-hidden focus:border-indigo-500 cursor-pointer transition-all"
                              >
                                {ACCOUNT_TYPE_OPTIONS.map((type) => (
                                  <option key={type} value={type}>
                                    {type}
                                  </option>
                                ))}
                              </select>
                            </div>

                            {/* Account Number */}
                            <div>
                              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                                Bank Account Number
                              </label>
                              <input
                                type="text"
                                value={bank.bankAccountNo}
                                onChange={(e) =>
                                  handleBankChange(idx, "bankAccountNo", e.target.value)
                                }
                                placeholder="e.g. 31841605410"
                                className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-mono font-bold text-slate-800 outline-hidden focus:border-indigo-500 transition-all"
                              />
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* TAB 4: NOMINEE & FAMILY */}
                {activeTab === "nominee" && (
                  <div className="space-y-4">
                    {/* Nominees Section Header */}
                    <div className="flex items-center justify-between pb-1 border-b border-slate-100">
                      <div className="flex items-center gap-2">
                        <Users className="size-4 text-indigo-600" />
                        <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider">
                          Nominee Details
                        </h4>
                        <span className="text-[11px] font-medium text-slate-400">
                          ({formData.nominees.length}/3)
                        </span>
                      </div>

                      {formData.nominees.length < 3 && (
                        <button
                          type="button"
                          onClick={handleAddNominee}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-indigo-600 bg-indigo-50 hover:bg-indigo-100 hover:text-indigo-700 rounded-lg transition-colors border border-indigo-200/80 cursor-pointer shadow-2xs"
                        >
                          <Plus className="size-3.5" />
                          <span>+ Add Nominee</span>
                        </button>
                      )}
                    </div>

                    {/* Nominee List (Up to 3) */}
                    <div className="space-y-3">
                      {formData.nominees.map((nominee, idx) => (
                        <div
                          key={idx}
                          className="p-3 bg-slate-50/70 border border-slate-200/80 rounded-xl space-y-2.5 transition-all"
                        >
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-1.5">
                              <span className="size-5 rounded-full bg-indigo-100 text-indigo-700 text-[10px] font-bold flex items-center justify-center">
                                {idx + 1}
                              </span>
                              <span className="text-xs font-semibold text-slate-700">
                                Nominee {idx + 1}
                              </span>
                              {idx === 0 && (
                                <span className="text-[10px] font-semibold text-indigo-600 bg-indigo-50 px-1.5 py-0.2 rounded border border-indigo-200/60">
                                  Primary
                                </span>
                              )}
                            </div>

                            {formData.nominees.length > 1 && (
                              <button
                                type="button"
                                onClick={() => handleRemoveNominee(idx)}
                                className="inline-flex items-center gap-1 text-[11px] font-medium text-rose-500 hover:text-rose-700 hover:bg-rose-50 px-2 py-0.5 rounded transition-colors cursor-pointer"
                                title="Remove Nominee"
                              >
                                <Trash2 className="size-3" />
                                <span>Remove</span>
                              </button>
                            )}
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            {/* Nominee Name */}
                            <div>
                              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                                Nominee Name
                              </label>
                              <input
                                type="text"
                                value={nominee.name}
                                onChange={(e) =>
                                  handleNomineeChange(idx, "name", e.target.value)
                                }
                                placeholder="e.g. ADARMANI MOHAPATRA"
                                className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-medium text-slate-800 outline-hidden focus:border-indigo-500 transition-all"
                              />
                            </div>

                            {/* Nominee Relation */}
                            <div>
                              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                                Nominee Relation
                              </label>
                              <select
                                value={nominee.relation}
                                onChange={(e) =>
                                  handleNomineeChange(idx, "relation", e.target.value)
                                }
                                className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-medium text-slate-800 outline-hidden focus:border-indigo-500 transition-all cursor-pointer"
                              >
                                {NOMINEE_RELATIONS.map((r) => (
                                  <option key={r} value={r}>
                                    {r}
                                  </option>
                                ))}
                              </select>
                            </div>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                            {/* Nominee ID Document Type Dropdown */}
                            <div>
                              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                                Document Type (Select One)
                              </label>
                              <select
                                value={nominee.idType || "Aadhar"}
                                onChange={(e) =>
                                  handleNomineeChange(idx, "idType", e.target.value)
                                }
                                className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-semibold text-slate-800 outline-hidden focus:border-indigo-500 cursor-pointer transition-all"
                              >
                                <option value="Aadhar">Aadhar</option>
                                <option value="PAN">PAN</option>
                              </select>
                            </div>

                            {/* Nominee ID Document Number Alphanumeric Text Box */}
                            <div>
                              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                                {nominee.idType === "PAN" ? "PAN Card Number" : "Aadhaar Number"}
                              </label>
                              <input
                                type="text"
                                value={nominee.idNumber || ""}
                                onChange={(e) =>
                                  handleNomineeChange(idx, "idNumber", e.target.value.toUpperCase())
                                }
                                placeholder={
                                  nominee.idType === "PAN"
                                    ? "e.g. ABCDE1234F"
                                    : "e.g. 1234 5678 9012"
                                }
                                maxLength={nominee.idType === "PAN" ? 10 : 14}
                                className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-mono font-semibold text-slate-800 outline-hidden focus:border-indigo-500 uppercase transition-all"
                              />
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>

                    {/* Family Details Header */}
                    <div className="pt-2 border-t border-slate-200">
                      <div className="flex items-center gap-1.5 mb-2.5">
                        <User className="size-3.5 text-slate-500" />
                        <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                          Family Details
                        </h4>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        {/* Father Name */}
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">
                            Father's Name
                          </label>
                          <input
                            type="text"
                            value={formData.fatherName}
                            onChange={(e) =>
                              setFormData({ ...formData, fatherName: e.target.value })
                            }
                            placeholder="e.g. BIMAL PRASAD PATTANAIK"
                            className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 outline-hidden focus:bg-white focus:border-indigo-500 transition-all"
                          />
                        </div>

                        {/* Mother Name */}
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">
                            Mother's Name
                          </label>
                          <input
                            type="text"
                            value={formData.motherName}
                            onChange={(e) =>
                              setFormData({ ...formData, motherName: e.target.value })
                            }
                            placeholder="e.g. SANGHAMITRA PATTANAIK"
                            className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 outline-hidden focus:bg-white focus:border-indigo-500 transition-all"
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Modal Footer */}
              <div className="flex flex-wrap items-center justify-between gap-2.5 px-4 sm:px-6 py-4 bg-slate-50 border-t border-slate-100">
                <div className="text-[11px] text-slate-500">
                  {activeTab === "personal" && "Step 1 of 4: Personal Details"}
                  {activeTab === "investment" && "Step 2 of 4: Investment Portfolio"}
                  {activeTab === "banking" && "Step 3 of 4: Banking Remittance"}
                  {activeTab === "nominee" && "Step 4 of 4: Family & Nominee"}
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setIsFormModalOpen(false)}
                    className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-200/70 transition-all cursor-pointer"
                  >
                    Cancel
                  </button>

                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-md shadow-indigo-600/25 transition-all cursor-pointer disabled:opacity-60"
                  >
                    {isSubmitting && <Loader2 className="size-3.5 animate-spin" />}
                    <span>{selectedClient ? "Save Changes" : "Create Client"}</span>
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* ADD RELATIONSHIP MANAGER (RM) MODAL                     */}
      {/* ======================================================== */}
      {isAddRmModalOpen && (
        <div className="fixed inset-0 z-60 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <div className="bg-white w-full max-w-md rounded-2xl shadow-2xl border border-slate-200 overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 bg-slate-50">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-purple-50 text-purple-600">
                  <Users className="size-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Add Relationship Manager</h3>
                  <p className="text-[11px] text-slate-500">Add new RM to Client Master registry</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsAddRmModalOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-200/60 cursor-pointer"
              >
                <X className="size-4" />
              </button>
            </div>

            <form onSubmit={handleCreateRm} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  RM Full Name / Identifier <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  autoFocus
                  value={newRmInput}
                  onChange={(e) => setNewRmInput(e.target.value.toUpperCase())}
                  placeholder="e.g. SOUMYA, RAHUL, PRIYA"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold uppercase text-slate-800 outline-hidden focus:bg-white focus:border-indigo-500"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsAddRmModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-sm shadow-indigo-600/30 cursor-pointer"
                >
                  Add RM
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* 360° CLIENT DOSSIER VIEW MODAL                           */}
      {/* ======================================================== */}
      {isDossierModalOpen && selectedClient && (
        <div className="fixed inset-0 z-50 flex items-start sm:items-center justify-center bg-black/60 backdrop-blur-xs p-3 sm:p-4 overflow-y-auto">
          <div className="bg-white w-full max-w-2xl sm:max-w-[740px] rounded-2xl shadow-2xl border border-slate-200 overflow-hidden my-auto animate-in fade-in zoom-in-95 duration-150">
            {/* Header */}
            <div className="px-5 py-4 bg-[#0f172a] text-white border-b border-slate-800">
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-white/10 text-indigo-300 border border-white/10">
                      SN #{selectedClient.sn ?? "-"}
                    </span>
                    <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-indigo-500/30 text-white border border-indigo-400/30">
                      C.Code: {selectedClient.clientCode}
                    </span>
                    {(() => {
                      const badge = getKycBadge(selectedClient.kycStatus);
                      return (
                        <span className={`px-2 py-0.5 rounded text-[10px] font-bold border ${badge.dossierClass}`}>
                          {badge.label}
                        </span>
                      );
                    })()}
                    <span className="px-2 py-0.5 rounded text-[10px] font-mono font-medium bg-white/10 text-emerald-300 border border-white/10">
                      Onboarded: {formatDateDDMMYYYY(selectedClient.onboardingDate || selectedClient.createdAt)}
                    </span>
                  </div>
                  <h2 className="text-base font-bold tracking-tight text-white truncate pt-0.5">
                    {selectedClient.clientName || selectedClient.companyName}
                  </h2>
                </div>

                <button
                  type="button"
                  onClick={() => setIsDossierModalOpen(false)}
                  className="p-1 text-slate-400 hover:text-white rounded-lg hover:bg-white/10 transition-colors cursor-pointer shrink-0"
                >
                  <X className="size-4" />
                </button>
              </div>

              {/* Compact Highlights Strip */}
              <div className="mt-2.5 pt-2.5 border-t border-white/10 grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                <div>
                  <span className="text-[10px] text-slate-400 uppercase font-semibold block">RM</span>
                  <span className="font-semibold text-indigo-300">{selectedClient.rm || "—"}</span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-400 uppercase font-semibold block">Monthly SIP</span>
                  <span className="font-mono font-bold text-emerald-400">{formatINR(selectedClient.sipSize)}</span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-400 uppercase font-semibold block">PAN</span>
                  <span className="font-mono font-bold text-indigo-300">{selectedClient.pan || "—"}</span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-400 uppercase font-semibold block">DOB / Age</span>
                  <span className="text-slate-200 font-medium">{formatDateDDMMYYYY(selectedClient.dob)} ({selectedClient.age ?? "-"} yrs)</span>
                </div>
              </div>
            </div>

            {/* Compact Body - High Density & No Wasted Space */}
            <div className="p-4 space-y-3 text-xs max-h-[65vh] overflow-y-auto">
              {/* Card 1: Personal & Contact Credentials */}
              <div className="bg-slate-50/90 rounded-xl border border-slate-200/90 overflow-hidden">
                <div className="px-3 py-1.5 bg-slate-100/70 border-b border-slate-200/80 flex items-center gap-1.5 text-[11px] font-bold text-slate-700 uppercase tracking-wider">
                  <User className="size-3.5 text-indigo-600" />
                  <span>Personal & Contact Profile</span>
                </div>
                <div className="p-2.5 grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1 text-xs">
                  <div className="flex items-center justify-between py-1 border-b border-slate-200/50">
                    <span className="text-slate-500 font-medium text-[11px]">Onboarding Date</span>
                    <span className="font-mono font-semibold text-emerald-600 text-right truncate ml-2">
                      {formatDateDDMMYYYY(selectedClient.onboardingDate || selectedClient.createdAt)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between py-1 border-b border-slate-200/50">
                    <span className="text-slate-500 font-medium text-[11px]">Father's Name</span>
                    <span className="font-semibold text-slate-900 text-right truncate ml-2">{selectedClient.fatherName || "—"}</span>
                  </div>
                  <div className="flex items-center justify-between py-1 border-b border-slate-200/50">
                    <span className="text-slate-500 font-medium text-[11px]">Mother's Name</span>
                    <span className="font-semibold text-slate-900 text-right truncate ml-2">{selectedClient.motherName || "—"}</span>
                  </div>
                  <div className="flex items-center justify-between py-1 border-b border-slate-200/50">
                    <span className="text-slate-500 font-medium text-[11px]">Aadhaar Number</span>
                    <span className="font-mono font-semibold text-slate-900 text-right truncate ml-2">{selectedClient.aadhar || "—"}</span>
                  </div>
                  <div className="flex items-center justify-between py-1 border-b border-slate-200/50">
                    <span className="text-slate-500 font-medium text-[11px]">Occupation / Dept</span>
                    <span className="font-semibold text-slate-900 text-right truncate ml-2">
                      {selectedClient.occupation || "—"} {selectedClient.department ? `(${selectedClient.department})` : ""}
                    </span>
                  </div>
                  <div className="flex items-center justify-between py-1 border-b border-slate-200/50">
                    <span className="text-slate-500 font-medium text-[11px]">Annual Income</span>
                    <span className="font-semibold text-indigo-600 text-right truncate ml-2">
                      {selectedClient.income || "—"}
                    </span>
                  </div>
                  <div className="flex items-center justify-between py-1 border-b border-slate-200/50">
                    <span className="text-slate-500 font-medium text-[11px]">Tax Status</span>
                    <span className="font-semibold text-slate-900 text-right truncate ml-2" title={selectedClient.taxStatus || ""}>
                      {selectedClient.taxStatus
                        ? selectedClient.taxStatusCategory
                          ? `${selectedClient.taxStatusCategory} — ${selectedClient.taxStatus}`
                          : selectedClient.taxStatus
                        : selectedClient.taxStatusCategory || "—"}
                    </span>
                  </div>
                  <div className="flex items-center justify-between py-1 border-b border-slate-200/50">
                    <span className="text-slate-500 font-medium text-[11px]">Mobile Phone</span>
                    <span className="font-mono font-semibold text-slate-900 text-right truncate ml-2">{selectedClient.mobile || selectedClient.phone || "—"}</span>
                  </div>
                  <div className="flex items-center justify-between py-1 border-b border-slate-200/50">
                    <span className="text-slate-500 font-medium text-[11px]">Email Address</span>
                    <span className="font-semibold text-slate-900 text-right truncate ml-2">{selectedClient.email || "—"}</span>
                  </div>
                  <div className="sm:col-span-2 flex items-baseline justify-between pt-1">
                    <span className="text-slate-500 font-medium text-[11px] shrink-0">Residential Address</span>
                    <span className="font-medium text-slate-800 text-right text-xs truncate ml-3">{selectedClient.address || "—"}</span>
                  </div>
                </div>
              </div>

              {/* Card 2: Banking, Nominee & Mandate */}
              <div className="bg-slate-50/90 rounded-xl border border-slate-200/90 overflow-hidden">
                <div className="px-3 py-1.5 bg-slate-100/70 border-b border-slate-200/80 flex items-center gap-1.5 text-[11px] font-bold text-slate-700 uppercase tracking-wider">
                  <CreditCard className="size-3.5 text-indigo-600" />
                  <span>Banking, Nominee & Mandate</span>
                </div>
                <div className="p-2.5 grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1 text-xs">
                  {selectedClient.banks && selectedClient.banks.length > 1 ? (
                    <div className="sm:col-span-2 py-1.5 border-b border-slate-200/50 space-y-1">
                      <span className="text-slate-500 font-medium text-[11px] block">
                        Bank Accounts ({selectedClient.banks.length}/5)
                      </span>
                      <div className="space-y-1.5">
                        {selectedClient.banks.map((b, bIdx) => (
                          <div
                            key={bIdx}
                            className="p-2 bg-white border border-slate-200/70 rounded-lg flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-xs"
                          >
                            <span className="font-semibold text-slate-900 truncate" title={b.bankDetails}>
                              {bIdx + 1}. {b.bankDetails || "—"}
                            </span>
                            <span className="font-mono font-bold text-indigo-600 text-[11px] shrink-0">
                              {b.bankAccountNo || "—"} ({b.accountType || "Savings"})
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className="flex items-center justify-between py-1 border-b border-slate-200/50">
                        <span className="text-slate-500 font-medium text-[11px]">Bank Branch</span>
                        <span className="font-semibold text-slate-900 text-right truncate ml-2" title={selectedClient.bankDetails}>{selectedClient.bankDetails || "—"}</span>
                      </div>
                      <div className="flex items-center justify-between py-1 border-b border-slate-200/50">
                        <span className="text-slate-500 font-medium text-[11px]">Account Number</span>
                        <span className="font-mono font-bold text-indigo-600 text-right truncate ml-2">
                          {selectedClient.bankAccountNo || "—"} ({selectedClient.accountType || "Savings"})
                        </span>
                      </div>
                    </>
                  )}
                  {selectedClient.nominees && selectedClient.nominees.length > 1 ? (
                    <div className="sm:col-span-2 py-1.5 border-b border-slate-200/50 space-y-1">
                      <span className="text-slate-500 font-medium text-[11px] block">
                        Nominees ({selectedClient.nominees.length}/3)
                      </span>
                      <div className="space-y-1.5">
                        {selectedClient.nominees.map((nom, nIdx) => (
                          <div
                            key={nIdx}
                            className="p-1.5 bg-white border border-slate-200/70 rounded-lg flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-xs"
                          >
                            <div className="truncate">
                              <span className="font-semibold text-slate-900">
                                {nIdx + 1}. {nom.name || "—"}
                              </span>
                              <span className="font-bold text-purple-700 uppercase text-[10px] ml-1.5">
                                ({nom.relation || "Nominee"})
                              </span>
                            </div>
                            {nom.idNumber ? (
                              <span className="font-mono font-semibold text-indigo-700 bg-indigo-50 border border-indigo-100 px-1.5 py-0.5 rounded text-[10px] shrink-0">
                                {nom.idType || "ID"}: {nom.idNumber}
                              </span>
                            ) : (
                              <span className="text-slate-400 text-[10px]">—</span>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className="flex items-center justify-between py-1 border-b border-slate-200/50">
                        <span className="text-slate-500 font-medium text-[11px]">Nominee Name</span>
                        <span className="font-semibold text-slate-900 text-right truncate ml-2">
                          {selectedClient.nomineeName || "—"}
                        </span>
                      </div>
                      <div className="flex items-center justify-between py-1 border-b border-slate-200/50">
                        <span className="text-slate-500 font-medium text-[11px]">Relationship & ID</span>
                        <div className="text-right ml-2 truncate">
                          <span className="font-bold text-purple-700 uppercase">
                            {selectedClient.nomineeRelation || "—"}
                          </span>
                          {(selectedClient.nominees?.[0]?.idNumber || selectedClient.nomineeIdNumber) && (
                            <span className="font-mono font-semibold text-indigo-700 bg-indigo-50 px-1.5 py-0.5 rounded text-[10px] ml-1.5">
                              {selectedClient.nominees?.[0]?.idType || selectedClient.nomineeIdType || "ID"}:{" "}
                              {selectedClient.nominees?.[0]?.idNumber || selectedClient.nomineeIdNumber}
                            </span>
                          )}
                        </div>
                      </div>
                    </>
                  )}
                  <div className="flex items-center justify-between py-1">
                    <span className="text-slate-500 font-medium text-[11px]">Mandate</span>
                    <span className="font-mono font-semibold text-slate-900 text-right truncate ml-2">{selectedClient.mandate || "—"}</span>
                  </div>
                  <div className="flex items-center justify-between py-1">
                    <span className="text-slate-500 font-medium text-[11px]">AOF Number</span>
                    <span className="font-mono font-semibold text-slate-900 text-right truncate ml-2">{selectedClient.aof || "—"}</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Footer */}
            <div className="flex items-center justify-between gap-3 px-5 py-3 bg-slate-50 border-t border-slate-200 flex-wrap sm:flex-nowrap">
              <div className="flex items-center gap-2 text-[11px] text-slate-400 font-mono whitespace-nowrap shrink-0">
                <span>Status: <strong className="text-emerald-600 font-semibold">{selectedClient.status || "ACTIVE"}</strong></span>
                <span>•</span>
                <span>Tier: <strong className="text-slate-700 font-semibold">{selectedClient.tier || "RETAINER"}</strong></span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setIsDossierModalOpen(false);
                    navigate(`/cbi/onboarding?clientId=${selectedClient._id}`);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-xs font-semibold border border-emerald-200 transition-all cursor-pointer shadow-xs whitespace-nowrap shrink-0"
                  title="Proceed to Stage 2: Client Onboarding (Auto-fetch all fields)"
                >
                  <UserPlus className="size-3.5 shrink-0" />
                  <span className="whitespace-nowrap">Onboard Client</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsDossierModalOpen(false);
                    navigate(`/cbi/portfolio-review?clientId=${selectedClient._id}`);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-700 text-xs font-semibold border border-blue-200 transition-all cursor-pointer shadow-xs whitespace-nowrap shrink-0"
                  title="Proceed to Stage 3: Portfolio Review"
                >
                  <UserCheck className="size-3.5 shrink-0" />
                  <span className="whitespace-nowrap">Portfolio Review</span>
                </button>
                {canEdit && (
                  <button
                    type="button"
                    onClick={() => {
                      setIsDossierModalOpen(false);
                      handleOpenEditModal(selectedClient);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white hover:bg-slate-100 text-slate-700 text-xs font-semibold border border-slate-300 transition-all cursor-pointer shadow-xs whitespace-nowrap shrink-0"
                  >
                    <Edit className="size-3.5 text-indigo-600 shrink-0" />
                    <span className="whitespace-nowrap">Edit Record</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setIsDossierModalOpen(false)}
                  className="px-4 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* PERMANENT DELETE CONFIRMATION MODAL                      */}
      {/* ======================================================== */}
      {canDelete && isDeleteModalOpen && clientToDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <div className="bg-white w-full max-w-md rounded-2xl shadow-2xl border border-slate-200 p-6 space-y-4 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center gap-3 text-rose-600">
              <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-100">
                <Trash2 className="size-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900">Permanently Delete Client</h3>
                <p className="text-xs text-rose-500 font-semibold">This action is permanent and cannot be undone</p>
              </div>
            </div>

            <p className="text-xs text-slate-600 leading-relaxed">
              Are you sure you want to permanently delete{" "}
              <strong className="text-slate-900">
                {clientToDelete.clientName || clientToDelete.companyName}
              </strong>{" "}
              ({clientToDelete.clientCode}) from the Client Master? All linked Client Onboarding and Portfolio Review records will also be permanently deleted.
            </p>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setIsDeleteModalOpen(false)}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                Cancel
              </button>
              <HoldToConfirmButton
                onConfirm={() => void handleDeleteConfirm()}
                disabled={isSubmitting}
                loading={isSubmitting}
                idleLabel="Hold to Delete"
                holdingLabel="Keep holding..."
                loadingLabel="Deleting..."
                icon={<Trash2 className="size-3.5 shrink-0" />}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold shadow-sm shadow-rose-600/30 cursor-pointer disabled:opacity-60"
              />
            </div>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* DELETE ALL CLIENTS CONFIRMATION MODAL                    */}
      {/* ======================================================== */}
      {canDelete && isDeleteAllModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <div className="bg-white w-full max-w-md rounded-2xl shadow-2xl border border-slate-200 p-6 space-y-4 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center gap-3 text-rose-600">
              <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-100">
                <Trash2 className="size-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900">Delete All Clients</h3>
                <p className="text-xs text-rose-500 font-semibold">This action is permanent and cannot be undone</p>
              </div>
            </div>

            <p className="text-xs text-slate-600 leading-relaxed">
              Are you sure you want to permanently delete all{" "}
              <strong className="text-slate-900">{clients.length}</strong> client record(s) from{" "}
              <strong className="text-slate-900">Client Master</strong>? All linked records in{" "}
              <strong className="text-slate-900">Client Onboarding</strong> and{" "}
              <strong className="text-slate-900">Portfolio Review</strong> will also be permanently deleted, and serial numbers will reset from 1.
            </p>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setIsDeleteAllModalOpen(false)}
                disabled={isSubmitting}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                Cancel
              </button>
              <HoldToConfirmButton
                onConfirm={() => void handleDeleteAllConfirm()}
                disabled={isSubmitting}
                loading={isSubmitting}
                idleLabel="Hold to Delete All"
                holdingLabel="Keep holding..."
                loadingLabel="Deleting all..."
                icon={<Trash2 className="size-3.5 shrink-0" />}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold shadow-sm shadow-rose-600/30 cursor-pointer disabled:opacity-60"
              />
            </div>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* BULK UPLOAD EXCEL MODAL                                  */}
      {/* ======================================================== */}
      {isBulkUploadModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="bg-white w-full max-w-4xl rounded-2xl shadow-2xl border border-slate-200 overflow-hidden my-6 animate-in fade-in zoom-in-95 duration-150 flex flex-col max-h-[90vh]">
            {/* Modal Header */}
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 bg-slate-50/70 shrink-0">
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-xl bg-indigo-50 text-indigo-600 border border-indigo-100">
                  <FileSpreadsheet className="size-5" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-slate-900">
                    Bulk Upload Client Master Records
                  </h2>
                  <p className="text-xs text-slate-500">
                    Import clients in bulk using an Excel file (.xlsx, .xls, .csv). All credentials, banking, nominee, and personal data are mapped.
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setIsBulkUploadModalOpen(false)}
                  className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-200/60 transition-colors cursor-pointer"
                >
                  <X className="size-5" />
                </button>
              </div>
            </div>

            {/* Modal Body */}
            <div className="p-6 overflow-y-auto space-y-4 flex-1">
              {/* Dropzone */}
              {!bulkUploadFile || parsedBulkClients.length === 0 ? (
                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setIsDragOver(true);
                  }}
                  onDragLeave={() => setIsDragOver(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setIsDragOver(false);
                    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
                      handleFileSelection(e.dataTransfer.files[0]);
                    }
                  }}
                  className={`border-2 border-dashed rounded-2xl p-8 text-center transition-all flex flex-col items-center justify-center cursor-pointer ${isDragOver
                      ? "border-indigo-500 bg-indigo-50/50"
                      : "border-slate-300 hover:border-indigo-400 bg-slate-50/50 hover:bg-white"
                    }`}
                  onClick={() => {
                    const input = document.getElementById("bulk-excel-input");
                    if (input) input.click();
                  }}
                >
                  <input
                    id="bulk-excel-input"
                    type="file"
                    accept=".xlsx,.xls,.csv"
                    className="hidden"
                    onChange={(e) => {
                      if (e.target.files && e.target.files[0]) {
                        handleFileSelection(e.target.files[0]);
                      }
                    }}
                  />
                  <div className="p-4 rounded-2xl bg-indigo-50 text-indigo-600 mb-3 border border-indigo-100">
                    <Upload className="size-8" />
                  </div>
                  <h3 className="text-sm font-bold text-slate-800">
                    Drag and drop your Excel file here, or click to browse
                  </h3>
                  <p className="text-xs text-slate-500 mt-1 max-w-md leading-relaxed">
                    Supports <strong>.xlsx</strong>, <strong>.xls</strong>, or <strong>.csv</strong>. Make sure your file follows the standard template format or uses recognizable column headers.
                  </p>

                  <div className="flex items-center gap-3 mt-4 text-[11px] text-slate-400">
                    <span>✓ Client Credentials</span>
                    <span>•</span>
                    <span>✓ Banking & Nominees</span>
                    <span>•</span>
                    <span>✓ Live 360° Dossier Sync</span>
                  </div>
                </div>
              ) : (
                <div className="space-y-4">
                  {/* File & Records Banner */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 bg-emerald-50/70 border border-emerald-200/80 rounded-xl">
                    <div className="flex items-center gap-3">
                      <div className="p-2 rounded-xl bg-emerald-100 text-emerald-700">
                        <CheckCircle2 className="size-5" />
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-bold text-emerald-950">
                            {parsedBulkClients.length} Records Parsed Successfully
                          </span>
                          <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-emerald-200/60 text-emerald-800">
                            Ready for Import
                          </span>
                        </div>
                        <p className="text-xs text-emerald-700 mt-0.5 font-mono">
                          File: {bulkUploadFile.name} ({(bulkUploadFile.size / 1024).toFixed(1)} KB)
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setBulkUploadFile(null);
                        setParsedBulkClients([]);
                        setBulkParseWarnings([]);
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-600 bg-white hover:bg-slate-100 border border-slate-200 shadow-2xs cursor-pointer self-start sm:self-center"
                    >
                      <RefreshCw className="size-3 text-slate-500" />
                      <span>Choose Different File</span>
                    </button>
                  </div>

                  {/* Parse Warnings if any rows skipped */}
                  {bulkParseWarnings.length > 0 && (
                    <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl space-y-1">
                      <div className="flex items-center gap-1.5 text-xs font-bold text-amber-900">
                        <AlertTriangle className="size-3.5 text-amber-600" />
                        <span>Warnings ({bulkParseWarnings.length} row(s) skipped):</span>
                      </div>
                      <div className="max-h-20 overflow-y-auto space-y-0.5 text-[11px] text-amber-700 font-mono">
                        {bulkParseWarnings.map((w, wIdx) => (
                          <p key={wIdx}>• {w}</p>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Preview Table Header */}
                  <div className="flex items-center justify-between text-xs text-slate-600">
                    <span className="font-bold text-slate-800">
                      Previewing Mapped Records (Top {Math.min(50, parsedBulkClients.length)} of {parsedBulkClients.length}):
                    </span>
                    <span className="text-[11px] text-slate-400">
                      All fields will be saved and visible in the 360° dossier view
                    </span>
                  </div>

                  {/* Scrollable Preview Table */}
                  <div className="border border-slate-200 rounded-xl overflow-hidden max-h-72 overflow-y-auto">
                    <table className="w-full text-left text-xs border-collapse">
                      <thead className="bg-slate-50/90 text-[10px] font-bold text-slate-600 uppercase tracking-wider sticky top-0 border-b border-slate-200">
                        <tr>
                          <th className="py-2.5 px-3">#</th>
                          <th className="py-2.5 px-3">Client Name</th>
                          <th className="py-2.5 px-3">C.Code</th>
                          <th className="py-2.5 px-3">PAN / Aadhar</th>
                          <th className="py-2.5 px-3">RM / SIP</th>
                          <th className="py-2.5 px-3">Bank & A/C</th>
                          <th className="py-2.5 px-3">Nominee</th>
                          <th className="py-2.5 px-3">DOB / Age</th>
                          <th className="py-2.5 px-3 text-center">KYC Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 font-normal">
                        {parsedBulkClients.slice(0, 50).map((c, cIdx) => (
                          <tr key={cIdx} className="hover:bg-slate-50/60">
                            <td className="py-2 px-3 font-mono text-[11px] text-slate-400">
                              {c.sn || cIdx + 1}
                            </td>
                            <td className="py-2 px-3 font-semibold text-slate-900">
                              {c.clientName}
                              {c.occupation && (
                                <span className="block text-[10px] font-normal text-slate-400">
                                  {c.occupation} {c.department ? `(${c.department})` : ""}
                                </span>
                              )}
                            </td>
                            <td className="py-2 px-3 font-mono text-[11px] text-indigo-600 font-bold">
                              {c.clientCode || <span className="text-slate-400 font-normal italic">Auto</span>}
                            </td>
                            <td className="py-2 px-3 font-mono text-[11px] text-slate-700">
                              <div>{c.pan || "—"}</div>
                              <div className="text-[10px] text-slate-400">{c.aadhar || "—"}</div>
                            </td>
                            <td className="py-2 px-3">
                              <span className="font-semibold text-purple-700 text-[11px] block">{c.rm || "—"}</span>
                              <span className="font-mono text-emerald-600 text-[11px] font-bold">
                                {formatINR(c.sipSize || 0)}
                              </span>
                            </td>
                            <td className="py-2 px-3 max-w-[180px]">
                              <p className="truncate font-medium text-slate-800" title={c.bankDetails}>
                                {c.bankDetails || "—"}
                              </p>
                              {c.bankAccountNo && (
                                <p className="font-mono text-[10px] text-slate-400 truncate">
                                  A/C: {c.bankAccountNo} ({c.accountType || "Savings"})
                                </p>
                              )}
                            </td>
                            <td className="py-2 px-3 max-w-[150px]">
                              <p className="truncate font-medium text-slate-800">{c.nomineeName || "—"}</p>
                              {c.nomineeRelation && (
                                <p className="text-[10px] uppercase text-purple-600 font-bold">
                                  {c.nomineeRelation}
                                </p>
                              )}
                            </td>
                            <td className="py-2 px-3 font-mono text-[11px] text-slate-600">
                              {formatDateDDMMYYYY(c.dob)} {c.age ? `(${c.age} yrs)` : ""}
                            </td>
                            <td className="py-2 px-3 text-center">
                              {(() => {
                                const badge = getKycBadge(c.kycStatus || "Validated");
                                return (
                                  <span className={`inline-block px-2 py-0.5 rounded text-[10px] font-bold border ${badge.pillClass}`}>
                                    {badge.label}
                                  </span>
                                );
                              })()}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div className="flex items-center justify-between px-6 py-4 bg-slate-50 border-t border-slate-200 shrink-0">
              <div className="text-xs text-slate-500">
                {parsedBulkClients.length > 0 ? (
                  <span>
                    Ready to import <strong className="text-slate-900">{parsedBulkClients.length}</strong> clients. Existing client codes will be deduplicated.
                  </span>
                ) : (
                  <span>Tip: Use "Export Excel" to obtain or update the formatted spreadsheet.</span>
                )}
              </div>

              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setIsBulkUploadModalOpen(false);
                    setBulkUploadFile(null);
                    setParsedBulkClients([]);
                    setBulkParseWarnings([]);
                  }}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-200/70 transition-colors cursor-pointer"
                >
                  Cancel
                </button>

                <button
                  type="button"
                  disabled={parsedBulkClients.length === 0 || isUploadingBulk}
                  onClick={handleConfirmBulkUpload}
                  className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-linear-to-r from-indigo-600 to-indigo-700 hover:from-indigo-700 hover:to-indigo-800 text-white text-xs font-bold shadow-md shadow-indigo-600/30 transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {isUploadingBulk ? (
                    <>
                      <Loader2 className="size-4 animate-spin" />
                      <span>Importing Clients...</span>
                    </>
                  ) : (
                    <>
                      <Check className="size-4" />
                      <span>Confirm & Import ({parsedBulkClients.length}) Clients</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default CbiClients;
