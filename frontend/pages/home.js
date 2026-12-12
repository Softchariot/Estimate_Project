import { Fragment, useEffect, useRef, useState } from "react";
import Head from "next/head";
import { useRouter } from "next/router";
import axios from "axios";
import {
  TabList,
  Tabs,
  Tab,
  TabPanel,
  Button,
  Dropdown,
  Menu,
  MenuButton,
  MenuItem,
  Box,
  Modal,
  ModalDialog,
  Typography,
} from "@mui/joy";
import MeasurementPanel from "../components/MeasurementPanel";
import WorkMeasurementGroupsPanel from "../components/WorkMeasurementGroupsPanel";
import GenerateReportModal from "../components/GenerateReportModal";
import ImportCivilEstimateModal from "../components/ImportCivilEstimateModal";
import UserProfileModal from "../components/UserProfileModal";
import LogicFunctionalityModal from "../components/LogicFunctionalityModal";

const SESSION_KEY = "werms_user";

const API_BASE = "https://estimate-project-omega.vercel.app";
// const API_BASE = "http://localhost:4000";

const SESSION_IDLE_SECONDS = 300;
const SESSION_WARNING_SECONDS = 285;
const SESSION_HEARTBEAT_MS = 10000;

// ─────────────────────────────────────────────────────────────────────────────
// Design tokens — drafting-paper / blueprint palette, tuned to an
// estimate & quantity-measurement workspace.
// ─────────────────────────────────────────────────────────────────────────────

const theme = {
  colors: {
    ink: "#132339",
    inkSoft: "#5B6B7C",
    paper: "#F6F4EC",
    surface: "#FFFFFF",
    line: "#E1DCCC",
    navy: "#0F2A44",
    navySoft: "#1C3E60",
    navyLine: "rgba(255,255,255,0.12)",
    accent: "#2F7DE1",
    accentSoft: "#EAF2FF",
    amber: "#C97A1E",
    amberSoft: "#FDF3E3",
    green: "#2A7D4F",
    greenSoft: "#E7F5EC",
    red: "#C6362C",
    redSoft: "#FBEAE9",
  },
  font: {
    display: "'IBM Plex Sans', 'Segoe UI', Arial, sans-serif",
    mono: "'IBM Plex Mono', 'SFMono-Regular', Menlo, monospace",
  },
};

const extraItemTones = {
  item: {
    panel: "#EAF4FF",
    panelBorder: "#C9DFF5",
    line: "#FFFFFF",
    lineBorder: "#D5E6F6",
  },
  material: {
    panel: "#E7F7F2",
    panelBorder: "#C5E6DA",
    line: "#FFFFFF",
    lineBorder: "#D2EDE4",
  },
  labour: {
    panel: "#F3F0FF",
    panelBorder: "#DDD4F6",
    line: "#FFFFFF",
    lineBorder: "#E6DFF8",
  },
  machinery: {
    panel: "#FFF4EA",
    panelBorder: "#F3DCC4",
    line: "#FFFFFF",
    lineBorder: "#F6E6D4",
  },
};

const extraItemFormShellStyle = {
  background: "transparent",
  border: "none",
  padding: 0,
  marginBottom: 0,
};

const superAdminMenu = [
  {
    id: "organizations",
    label: "Organizations",
    status: "active",
    icon: "🏢",
  },
  { id: "users", label: "Users", status: "active", icon: "👤" },
  {
    id: "designations",
    label: "Designations",
    status: "active",
    icon: "🏷",
  },
  { id: "regions", label: "SSR Regions", status: "active", icon: "🗺" },
  { id: "categories", label: "SSR Categories", status: "active", icon: "🗂" },
  {
    id: "subcategories",
    label: "SSR Subcategories",
    status: "active",
    icon: "📂",
  },
  { id: "units", label: "Units", status: "active", icon: "📏" },
  {
    id: "materials",
    label: "R.A. Component",
    status: "active",
    icon: "🧱",
  },
  {
    id: "extra-item-ra",
    label: "Extra Item R A",
    status: "active",
    icon: "🔧",
  },
  {
    id: "ssr-item-master",
    label: "SSR Item Master",
    status: "active",
    icon: "📘",
  },
  {
    id: "print-ssr",
    label: "Print SSR",
    status: "active",
    icon: "🖨",
  },
  {
    id: "user-track",
    label: "User Track Record",
    status: "active",
    icon: "📍",
  },
];

const allUsersMenu = [
  { id: "items", label: "Estimation", status: "active", icon: "📋" },
  {
    id: "master-projects",
    label: "Project Master",
    status: "active",
    icon: "📁",
  },
  { id: "works", label: "Work Master", status: "active", icon: "🏗" },
  { id: "sub-work", label: "Sub Work Master", status: "active", icon: "🧩" },
  {
    id: "measurement-groups",
    label: "Add Measurement Groups",
    status: "active",
    icon: "📐",
  },
  {
    id: "item-master",
    label: "NON SSR Items",
    status: "active",
    icon: "📑",
  },
  {
    id: "non-dsr-material",
    label: "NON DSR Material",
    status: "active",
    icon: "🧱",
  },
  { id: "office-master", label: "Office Master", status: "active", icon: "🏢" },
];

const initialProjectForm = {
  OrganizationId: "",
  ProjectCode: "",
  ProjectName: "",
  ClientName: "",
  ClientAddress: "",
  ClientContactInfo: "",
  DOrder: "",
  Remarks: "",
  ArchAssigned: "",
  EngrAssigned: "",
  MarkForDeletion: false,
};

const initialOrganizationForm = {
  OrgCode: "",
  OrgName: "",
  OrgAddress: "",
  OrgCountryId: "",
  OrgStateId: "",
  OrgDistrictId: "",
  OrgPinZip: "",
  OrgEmail: "",
  OrgContact: "",
  OrgContactPerson: "",
  OrgConPerDesig: "",
  DOrder: "",
  IsActive: true,
};

const initialUserMasterForm = {
  OrganizationId: "",
  UserCategoryId: "",
  DesignationId: "",
  UserLoginName: "",
  UserName: "",
  UserPWD: "",
  UserAddress: "",
  UserDateOfJoining: "",
  UserDateOfBirth: "",
  UserContact: "",
  UserEmail: "",
  DateOfRelieving: "",
  DOrder: "",
  Remarks: "",
  IsActive: true,
  MarkForDeletion: false,
};

const initialDesignationForm = {
  OrganizationId: "",
  DesignationName: "",
  DesignationShortName: "",
  BranchId: "",
  Remarks: "",
  DOrder: "",
  DOrder1: "",
  MarkForDeletion: false,
};

function toDateInputValue(value) {
  if (!value) return "";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  const yyyy = d.getUTCFullYear();
  const mm = String(d.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(d.getUTCDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

function formatIndiaDateTime(value) {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "—";
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: true,
  }).format(d);
}

function formatSessionDuration(loginValue, logoutValue) {
  if (!loginValue || !logoutValue) return "—";
  const start = new Date(loginValue).getTime();
  const end = new Date(logoutValue).getTime();
  if (!Number.isFinite(start) || !Number.isFinite(end) || end < start) {
    return "—";
  }
  const totalSeconds = Math.floor((end - start) / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const pad = (n) => String(n).padStart(2, "0");
  return `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`;
}

function sortMasterUsers(rows) {
  return [...rows].sort((a, b) => {
    const orgCmp = Number(a.OrganizationId) - Number(b.OrganizationId);
    if (orgCmp !== 0) return orgCmp;
    return Number(a.UserId) - Number(b.UserId);
  });
}

function sortOrganizationsByDOrder(rows) {
  return [...rows].sort((a, b) => {
    const da =
      a.DOrder === null || a.DOrder === undefined || a.DOrder === ""
        ? Number.POSITIVE_INFINITY
        : Number(a.DOrder);
    const db =
      b.DOrder === null || b.DOrder === undefined || b.DOrder === ""
        ? Number.POSITIVE_INFINITY
        : Number(b.DOrder);
    if (da !== db) return da - db;
    return Number(a.OrganizationId) - Number(b.OrganizationId);
  });
}

function blankRecapCharge() {
  return {
    key: `${Date.now()}-${Math.random().toString(16).slice(2)}`,
    recapId: "",
    percentage: "",
    applyOnWorkPortion: false,
  };
}

function recapChargeLine(charge, rows, options) {
  const percentage = Number(charge?.percentage);
  const description = options.find(
    (option) => String(option.RecapId) === String(charge?.recapId),
  )?.Description;
  if (!description || charge?.percentage === "" || !Number.isFinite(percentage)) {
    return null;
  }
  const base = charge.applyOnWorkPortion
    ? rows
        .filter((row) => row.isWorkPortion)
        .reduce((sum, row) => sum + (Number(row.amount) || 0), 0)
    : rows.reduce((sum, row) => sum + (Number(row.amount) || 0), 0);
  return {
    recapId: Number(charge.recapId),
    percentage,
    applyOnWorkPortion: charge.applyOnWorkPortion === true,
    label: `${description} @ ${percentage}% ${
      charge.applyOnWorkPortion ? "on Work Portion" : "on all Sub Works"
    }`,
    amount: (base * percentage) / 100,
  };
}

function formatRupees(value) {
  if (value === null || value === undefined || value === "") return "";
  const amount = Number(value);
  if (Number.isNaN(amount)) return String(value);
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
}

const mastersMenu = [...superAdminMenu, ...allUsersMenu];

function isSuperAdminUser(user) {
  const category = String(user?.UserCategoryName || "")
    .trim()
    .toLowerCase();
  return category === "superadmin" || category === "super admin";
}

function canImportEstimate(user) {
  return (
    isSuperAdminUser(user) ||
    isOrgAdminUser(user) ||
    Number(user?.UserCategoryId) === 3
  );
}

function isOrgAdminUser(user) {
  const category = String(user?.UserCategoryName || "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "");
  return category === "orgadmin";
}

function isIndvUserUser(user) {
  const category = String(user?.UserCategoryName || "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "");
  return category === "indvuser";
}

/** NON SSR region locks for Item Master (OrgAdmin=3, IndvUser=4). */
const ITEM_MASTER_ORG_ADMIN_REGION_ID = 3;
const ITEM_MASTER_INDV_USER_REGION_ID = 4;

function getItemMasterAllowedRegionId(user) {
  if (isOrgAdminUser(user)) return ITEM_MASTER_ORG_ADMIN_REGION_ID;
  if (isIndvUserUser(user)) return ITEM_MASTER_INDV_USER_REGION_ID;
  return null;
}

function canAccessItemMaster(user) {
  return (
    isSuperAdminUser(user) || isOrgAdminUser(user) || isIndvUserUser(user)
  );
}

/** R.A. Component menu: SuperAdmin only. */
function canAccessRaComponent(user) {
  return isSuperAdminUser(user);
}

/**
 * Extra Item R A: OrgAdmin (region 3, own organization) or user category 3 (region 4).
 * SuperAdmin keeps R.A. Component instead.
 */
function canAccessExtraItemRa(user) {
  if (isSuperAdminUser(user)) return false;
  if (Number(user?.UserCategoryId) === 3) return true;
  return isOrgAdminUser(user);
}

/** Category and sub category are optional for NON DSR and user category 3. */
function isMaterialCategoryOptional(user, regionId) {
  return (
    Number(regionId) === ITEM_MASTER_ORG_ADMIN_REGION_ID ||
    Number(user?.UserCategoryId) === 3
  );
}

/** Estimation item search: category and sub category are optional for regions 3 and 4. */
function compareItemListText(a, b, key, direction) {
  const textA = String(
    (key === "number" ? a?.ItemNumber : a?.ItemCode) || "",
  ).trim();
  const textB = String(
    (key === "number" ? b?.ItemNumber : b?.ItemCode) || "",
  ).trim();
  if (!textA && !textB) return Number(a?.ItemId) - Number(b?.ItemId);
  if (!textA) return 1;
  if (!textB) return -1;
  const byText = textA.localeCompare(textB, undefined, {
    numeric: true,
    sensitivity: "base",
  });
  const directed = direction === "desc" ? -byText : byText;
  if (directed !== 0) return directed;
  return Number(a?.ItemId) - Number(b?.ItemId);
}

function isEstimationCategoryOptional(regionId) {
  const region = Number(regionId);
  return (
    region === ITEM_MASTER_ORG_ADMIN_REGION_ID ||
    region === ITEM_MASTER_INDV_USER_REGION_ID
  );
}

/** Holding org for individual users (MasterOrganization.OrganizationId = 3). */
const INDIVIDUAL_ORGANIZATION_ID = 3;
const MEASUREMENT_GROUP_NAME_MAX = 50;
const MEASUREMENT_GROUP_REMARKS_MAX = 200;
const GROUP_NAME_CHANGE_WARNING =
  "Changing the Name of this Group will affect the Names of Groups already referred here before…Better to add a New GroupName";

function canAccessMeasurementGroups(user) {
  if (isSuperAdminUser(user)) return true;
  const orgId = Number(user?.OrganizationId);
  if (!user || !Number.isFinite(orgId) || orgId <= 0) return false;
  if (orgId === INDIVIDUAL_ORGANIZATION_ID) return true;
  return isOrgAdminUser(user);
}

const initialMeasurementGroupForm = {
  GroupName: "",
  Percentage: "0",
  IsActive: true,
  Remarks: "",
  Sequence: "",
};

const initialRegionForm = {
  SSRRegionName: "",
  SSRRegionShortName: "",
  DOrder: "",
  DOrder1: "",
  Remarks: "",
  MarkForDeletion: false,
};

const initialCategoryForm = {
  SSRRegionId: "",
  SSRCategoryName: "",
  SSRCategoryShortName: "",
  DOrder: "",
  DOrder1: "",
  Remarks: "",
};

const initialSubCategoryForm = {
  SSRRegionId: "",
  SSRCategoryId: "",
  SSRSubCategoryName: "",
  SSRSubCategoryShortName: "",
  DOrder: "",
  DOrder1: "",
  Remarks: "",
  MarkForDeletion: false,
};

const initialUnitForm = {
  UnitName: "",
  UnitShortName: "",
  DOrder: "",
  DOrder1: "",
  Remarks: "",
  MarkForDeletion: false,
};

function todayIsoDate() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

const initialItemMasterForm = {
  ItemId: "",
  ItemCode: "",
  UserId: "",
  UserName: "",
  RegionId: "",
  CategoryId: "",
  SubCategoryId: "",
  SSRYearId: "",
  UnitId: "",
  ItemNumber: "",
  ItemDescription: "",
  ItemShortDescription: "",
  CompletedRate: "",
  LabourRate: "",
  PageNumber: "",
  EffectiveDate: "",
};

const initialNonDsrMaterialForm = {
  MaterialId: "",
  ItemCode: "",
  UserId: "",
  UserName: "",
  SSRRegionId: "",
  YearId: "",
  ItemNumber: "",
  CategoryId: "",
  SubCategoryId: "",
  MaterialDescription: "",
  MaterialShortDescription: "",
  MaterialUnitId: "",
  MaterialLocalUnitId: "",
  ConversionFactor: "1",
  MaterialLoadFactor: "0",
  IsManual: true,
  MaterialRate: "",
  Remarks: "",
};

const MATERIAL_COMPONENT_DESC_MAX = 100;

const initialMaterialComponentForm = {
  MaterialId: "",
  Description: "",
  MaterialComponent: "",
  MaterialUnitId: "",
};

function formatMaterialLabel(material) {
  if (!material) return "";
  const code = String(material.ItemCode || "").trim();
  const description = String(material.MaterialDescription || "").trim();
  if (code && description) return `${code} ${description}`;
  return (
    code ||
    description ||
    material.MaterialShortName ||
    String(material.MaterialId || "")
  );
}

function hasItemUnitId(item) {
  return (
    item?.UnitId != null &&
    item.UnitId !== "" &&
    Number(item.UnitId) > 0
  );
}

function isNonSsrMaterialRegion(regionId) {
  const id = Number(regionId);
  return id === 3 || id === 4;
}

function getComponentCatalogRegionIds(selectedRegionId, raLogic) {
  const selected = Number(selectedRegionId);
  if (!selected) return [];
  if (selected === 3 || selected === 4) {
    if (raLogic === "PWD") return [1, selected];
    if (raLogic === "CPWD") return [2, selected];
    return [selected];
  }
  return [selected];
}

function formatMaterialRate(value) {
  return formatRupees(value);
}

function fullDescriptionText(value) {
  return String(value || "").trim();
}

function catalogTipPosition(event) {
  const x = Math.min(event.clientX + 14, window.innerWidth - 460);
  const y = Math.min(event.clientY + 18, window.innerHeight - 220);
  return { x: Math.max(8, x), y: Math.max(8, y) };
}

function DescriptionPreview({ text, emphasize = false }) {
  return (
    <div
      onWheel={(event) => {
        const el = event.currentTarget;
        if (el.scrollHeight > el.clientHeight) event.stopPropagation();
      }}
      style={{
        maxHeight: "5.6em",
        overflowY: "auto",
        whiteSpace: "pre-wrap",
        wordBreak: "break-word",
        lineHeight: 1.4,
        fontWeight: emphasize ? 600 : undefined,
      }}
    >
      {text}
    </div>
  );
}

function EstimateWaitOverlay({ message }) {
  if (!message) return null;
  return (
    <div
      role="status"
      aria-live="polite"
      aria-busy="true"
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 4500,
        background: "rgba(15, 42, 68, 0.45)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: 24,
        cursor: "wait",
      }}
    >
      <style>{`
        @keyframes werms-hourglass {
          0%, 40% { transform: rotate(0deg); }
          50%, 90% { transform: rotate(180deg); }
          100% { transform: rotate(360deg); }
        }
      `}</style>
      <div
        style={{
          width: "100%",
          maxWidth: 380,
          background: "#fff",
          borderRadius: 12,
          border: "1px solid #E1DCCC",
          boxShadow: "0 16px 48px rgba(19, 35, 57, 0.28)",
          padding: "28px 28px 24px",
          textAlign: "center",
        }}
      >
        <div
          aria-hidden="true"
          style={{
            fontSize: 48,
            lineHeight: 1,
            marginBottom: 12,
            animation: "werms-hourglass 1.6s ease-in-out infinite",
          }}
        >
          ⌛
        </div>
        <div
          style={{
            fontWeight: 700,
            fontSize: 18,
            color: "#132339",
            marginBottom: 6,
          }}
        >
          Please wait
        </div>
        <div style={{ fontSize: 14, color: "#5B6B7C", lineHeight: 1.45 }}>
          {message}
        </div>
      </div>
    </div>
  );
}

function FullDescriptionTip({ tip }) {
  if (!tip?.text) return null;
  return (
    <div
      style={{
        position: "fixed",
        left: tip.x,
        top: tip.y,
        zIndex: 80,
        maxWidth: 440,
        maxHeight: 200,
        overflow: "auto",
        background: "#fff",
        color: theme.colors.ink,
        border: "1px solid #CFE1FA",
        boxShadow: "0 8px 24px rgba(15, 42, 68, 0.16)",
        borderRadius: 8,
        padding: "8px 10px",
        fontSize: 13,
        lineHeight: 1.4,
        whiteSpace: "pre-wrap",
        pointerEvents: "none",
      }}
    >
      {tip.text}
    </div>
  );
}

function CatalogOptionList({
  value,
  placeholder,
  options,
  onSelect,
  inputStyle,
  onHover,
  onLeave,
  onOpenChange,
  search,
}) {
  const [open, setOpen] = useState(false);
  const [settledSearch, setSettledSearch] = useState("");
  const rootRef = useRef(null);
  const onOpenChangeRef = useRef(onOpenChange);
  onOpenChangeRef.current = onOpenChange;
  const searchText = String(search || "").trim();
  const listOpen =
    open || (searchText.length > 0 && searchText !== settledSearch);
  const selected = options.find((option) => String(option.id) === String(value));

  useEffect(() => {
    onOpenChangeRef.current?.(listOpen);
    return () => {
      if (listOpen) onOpenChangeRef.current?.(false);
    };
  }, [listOpen]);

  const closeList = () => {
    setOpen(false);
    setSettledSearch(searchText);
    onLeave?.();
  };

  useEffect(() => {
    if (!listOpen) return undefined;
    const onPointerDown = (event) => {
      if (!rootRef.current?.contains(event.target)) {
        setOpen(false);
        setSettledSearch(searchText);
        onLeave?.();
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    return () => document.removeEventListener("mousedown", onPointerDown);
  }, [listOpen, searchText, onLeave]);

  return (
    <div
      ref={rootRef}
      style={{ position: "relative", minWidth: 0, maxWidth: "100%", width: "100%" }}
    >
      <button
        type="button"
        onClick={() => {
          if (listOpen) closeList();
          else setOpen(true);
        }}
        title={selected?.label || ""}
        style={{
          ...inputStyle,
          display: "block",
          width: "100%",
          maxWidth: "100%",
          minWidth: 0,
          boxSizing: "border-box",
          textAlign: "left",
          cursor: "pointer",
          whiteSpace: "nowrap",
          overflow: "hidden",
          textOverflow: "ellipsis",
        }}
      >
        {selected?.label || placeholder}
      </button>
      {listOpen && (
        <div
          onMouseLeave={onLeave}
          style={{
            ...inputStyle,
            position: "absolute",
            zIndex: 20,
            left: 0,
            right: 0,
            width: "100%",
            maxWidth: "100%",
            boxSizing: "border-box",
            marginTop: 4,
            padding: 0,
            maxHeight: 168,
            overflowY: "auto",
            background: "#fff",
          }}
        >
          <button
            type="button"
            onClick={() => {
              onSelect("");
              closeList();
            }}
            style={{
              display: "block",
              width: "100%",
              textAlign: "left",
              border: "none",
              borderBottom: "1px solid #E6EAF0",
              background: "transparent",
              padding: "6px 8px",
              cursor: "pointer",
              color: theme.colors.inkSoft,
              font: "inherit",
            }}
          >
            {placeholder}
          </button>
            {options.map((option) => {
            const isSelected = String(value) === String(option.id);
            const blocked = option.disabled === true;
            return (
              <button
                key={option.id}
                type="button"
                disabled={blocked}
                title={blocked ? "No unit — cannot select" : option.label}
                onClick={() => {
                  if (blocked) return;
                  onSelect(String(option.id));
                  closeList();
                }}
                onMouseEnter={(event) => onHover?.(event, option)}
                onMouseMove={(event) => onHover?.(event, option)}
                style={{
                  display: "block",
                  width: "100%",
                  textAlign: "left",
                  border: "none",
                  background: blocked
                    ? "#f6f4ef"
                    : isSelected
                      ? "rgba(15, 42, 68, 0.08)"
                      : "#fff",
                  padding: "6px 8px",
                  cursor: blocked ? "not-allowed" : "pointer",
                  color: blocked ? "#8a8478" : theme.colors.ink,
                  font: "inherit",
                  fontWeight: isSelected ? 600 : 400,
                  whiteSpace: "nowrap",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                }}
              >
                {option.label}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

function materialMatchesPickerSearch(material, search) {
  const query = String(search || "").trim().toLowerCase();
  if (!query) return true;
  const code = String(material?.ItemCode || "").toLowerCase();
  if (code.includes(query)) return true;
  const description = String(material?.MaterialDescription || "").toLowerCase();
  if (description.includes(query)) return true;
  const shortName = String(material?.MaterialShortName || "").toLowerCase();
  return shortName.includes(query);
}

function createMaterialDraftRow() {
  return {
    key: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    MaterialId: "",
    Description: "",
    MaterialComponent: "",
    MaterialUnitId: "",
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// Small presentational helpers (pure UI, no logic)
// ─────────────────────────────────────────────────────────────────────────────

function RequiredLabel({ children }) {
  return (
    <span>
      {children}{" "}
      <span style={{ color: theme.colors.red, fontWeight: 700 }}>*</span>
    </span>
  );
}

function Card({ eyebrow, title, subtitle, titleAction, children, style, id }) {
  return (
    <section
      id={id}
      style={{
        background: theme.colors.surface,
        border: `1px solid ${theme.colors.line}`,
        borderRadius: 12,
        padding: "22px 24px",
        marginBottom: 24,
        boxShadow: "0 1px 2px rgba(15,42,68,0.04)",
        ...style,
      }}
    >
      {eyebrow && (
        <div
          style={{
            fontSize: 11,
            fontWeight: 700,
            letterSpacing: "0.09em",
            textTransform: "uppercase",
            color: theme.colors.accent,
            marginBottom: 6,
          }}
        >
          {eyebrow}
        </div>
      )}
      {title && (
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 12,
          }}
        >
          <h2 style={{ margin: 0, fontSize: 20, color: theme.colors.ink }}>
            {title}
          </h2>
          {titleAction || null}
        </div>
      )}
      {subtitle && (
        <p
          style={{
            marginTop: 6,
            marginBottom: 18,
            color: theme.colors.inkSoft,
            fontSize: 13.5,
          }}
        >
          {subtitle}
        </p>
      )}
      {children}
    </section>
  );
}

function FormShell({ children, onSubmit, style }) {
  return (
    <form
      onSubmit={onSubmit}
      style={{
        background: theme.colors.paper,
        border: `1px solid ${theme.colors.line}`,
        borderRadius: 10,
        padding: 18,
        marginBottom: 22,
        ...style,
      }}
    >
      {children}
    </form>
  );
}

function Field({ label, required, children, span, note }) {
  return (
    <label
      style={{
        display: "grid",
        gap: 6,
        minWidth: 0,
        maxWidth: "100%",
        gridColumn: span ? "1 / -1" : undefined,
      }}
    >
      <span
        style={{
          display: "flex",
          justifyContent: "flex-start",
          alignItems: "baseline",
          gap: 8,
          fontSize: 12.5,
          fontWeight: 600,
          color: theme.colors.inkSoft,
        }}
      >
        <span>
          {required ? <RequiredLabel>{label}</RequiredLabel> : label}
        </span>
        {note ? (
          <span style={{ fontWeight: 500, whiteSpace: "nowrap" }}>{note}</span>
        ) : null}
      </span>
      {children}
    </label>
  );
}

const inputStyle = {
  fontSize: 13.5,
  padding: "9px 11px",
  borderRadius: 7,
  border: `1px solid ${theme.colors.line}`,
  background: theme.colors.surface,
  color: theme.colors.ink,
  fontFamily: theme.font.display,
  width: "70%",
};

function PrimaryButton({ children, style, ...props }) {
  return (
    <button
      type="submit"
      {...props}
      style={{
        fontSize: 13.5,
        fontWeight: 600,
        padding: "10px 18px",
        borderRadius: 8,
        border: `1px solid ${theme.colors.accent}`,
        background: props.disabled ? "#9FC0EE" : theme.colors.accent,
        color: "#fff",
        cursor: props.disabled ? "default" : "pointer",
        ...style,
      }}
    >
      {children}
    </button>
  );
}

function SecondaryButton({ children, style, ...props }) {
  return (
    <button
      type="button"
      {...props}
      style={{
        fontSize: 13.5,
        fontWeight: 600,
        padding: "10px 18px",
        borderRadius: 8,
        border: `1px solid ${theme.colors.line}`,
        background: "#fff",
        color: theme.colors.ink,
        cursor: "pointer",
        ...style,
      }}
    >
      {children}
    </button>
  );
}

function GhostIconButton({ children, tone = theme.colors.inkSoft, ...props }) {
  return (
    <button
      type="button"
      {...props}
      style={{
        background: "none",
        border: "none",
        cursor: "pointer",
        color: tone,
        fontSize: 14,
        padding: "5px 7px",
        borderRadius: 6,
      }}
    >
      {children}
    </button>
  );
}

function Badge({ children, tone = "neutral" }) {
  const map = {
    neutral: { bg: "#EEF1F4", fg: theme.colors.inkSoft },
    green: { bg: theme.colors.greenSoft, fg: theme.colors.green },
    red: { bg: theme.colors.redSoft, fg: theme.colors.red },
    amber: { bg: theme.colors.amberSoft, fg: theme.colors.amber },
    accent: { bg: theme.colors.accentSoft, fg: theme.colors.accent },
  }[tone];
  return (
    <span
      style={{
        display: "inline-block",
        fontSize: 11,
        fontWeight: 700,
        letterSpacing: "0.03em",
        padding: "3px 9px",
        borderRadius: 999,
        background: map.bg,
        color: map.fg,
      }}
    >
      {children}
    </span>
  );
}

function EmptyRow({ colSpan, children }) {
  return (
    <tr>
      <td
        colSpan={colSpan}
        style={{
          textAlign: "center",
          color: theme.colors.inkSoft,
          fontStyle: "italic",
          padding: "22px 10px",
        }}
      >
        {children}
      </td>
    </tr>
  );
}

const LABOUR_COMPONENT_DESC_MAX = 100;

function formatLabourLabel(labour) {
  if (!labour) return "";
  const code = String(labour.ItemCode || "").trim();
  const description = String(labour.LabourDescription || "").trim();
  if (code && description) return `${code} ${description}`;
  return code || description || String(labour.LabourId || "");
}

function labourMatchesPickerSearch(labour, search) {
  const query = String(search || "").trim().toLowerCase();
  if (!query) return true;
  const code = String(labour?.ItemCode || "").toLowerCase();
  if (code.includes(query)) return true;
  const description = String(labour?.LabourDescription || "").toLowerCase();
  return description.includes(query);
}

function createLabourDraftRow() {
  return {
    key: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    LabourId: "",
    Description: "",
    LabourComponent: "",
    UnitId: "",
  };
}

const ITEM_COMPONENT_DESC_MAX = 100;

function formatItemComponentLabel(item) {
  if (!item) return "";
  const code = String(item.ItemCode || item.ItemNumber || "").trim();
  const description = String(item.ItemDescription || "").trim();
  if (code && description) return `${code} -- ${description}`;
  return code || description || String(item.ItemId || "");
}

function itemComponentMatchesSearch(item, search) {
  const query = String(search || "").trim().toLowerCase();
  if (!query) return true;
  const code = String(item?.ItemCode || "").toLowerCase();
  if (code.includes(query)) return true;
  const number = String(item?.ItemNumber || "").toLowerCase();
  if (number.includes(query)) return true;
  return String(item?.ItemDescription || "").toLowerCase().includes(query);
}

function createItemComponentDraftRow() {
  return {
    key: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    ComponentItemId: "",
    Description: "",
    ItemComponent: "",
    UnitId: "",
  };
}

function createDetailLine() {
  return {
    key: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    Description: "",
    MathString: "",
    Quantity: "",
  };
}

function roundQty3(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return 0;
  return Number(n.toFixed(3));
}

function detailQuantityTotal(lines) {
  const sum = (lines || []).reduce((total, line) => {
    const value = Number(line.Quantity);
    return total + (Number.isFinite(value) ? value : 0);
  }, 0);
  return roundQty3(sum);
}

/** Numbers and + - * / x ( ) only. Quantity is the calculated result. */
function evaluateMathExpression(raw) {
  const source = String(raw ?? "")
    .trim()
    .replace(/×/g, "*")
    .replace(/[xX]/g, "*")
    .replace(/\s+/g, "");
  if (!source) return { error: "Math String is required." };
  if (!/^[\d+\-*/().]+$/.test(source)) {
    return { error: "Math String must contain only a mathematical expression." };
  }
  let index = 0;
  const peek = () => source[index];
  const parseFactor = () => {
    if (peek() === "+") {
      index += 1;
      return parseFactor();
    }
    if (peek() === "-") {
      index += 1;
      return -parseFactor();
    }
    if (peek() === "(") {
      index += 1;
      const value = parseExpression();
      if (peek() !== ")") throw new Error("paren");
      index += 1;
      return value;
    }
    const start = index;
    while (index < source.length && /[\d.]/.test(source[index])) index += 1;
    const token = source.slice(start, index);
    if (!/^(?:\d+\.?\d*|\.\d+)$/.test(token)) throw new Error("number");
    const value = Number(token);
    if (!Number.isFinite(value)) throw new Error("number");
    return value;
  };
  const parseTerm = () => {
    let value = parseFactor();
    while (peek() === "*" || peek() === "/") {
      const op = source[index];
      index += 1;
      const right = parseFactor();
      if (op === "/" && right === 0) throw new Error("divide");
      value = op === "*" ? value * right : value / right;
    }
    return value;
  };
  const parseExpression = () => {
    let value = parseTerm();
    while (peek() === "+" || peek() === "-") {
      const op = source[index];
      index += 1;
      const right = parseTerm();
      value = op === "+" ? value + right : value - right;
    }
    return value;
  };
  try {
    const value = parseExpression();
    if (index !== source.length || !Number.isFinite(value)) {
      return { error: "Math String must contain only a mathematical expression." };
    }
    return { quantity: roundQty3(value) };
  } catch {
    return { error: "Math String must contain only a mathematical expression." };
  }
}

function mapLoadedDetailLines(lines) {
  if (!Array.isArray(lines) || !lines.length) return [createDetailLine()];
  return lines.map((line) => ({
    key: `detail-${line.RADetailId || line.Sequence}`,
    Description: line.Description == null ? "" : String(line.Description),
    MathString: line.MathString == null ? "" : String(line.MathString),
    Quantity:
      line.Quantity === null || line.Quantity === undefined
        ? ""
        : roundQty3(line.Quantity).toFixed(3),
  }));
}

function validateExtraItemLines(lines) {
  const filled = (lines || []).filter(
    (line) =>
      String(line.MathString || "").trim() ||
      String(line.Quantity || "").trim() ||
      String(line.Description || "").trim(),
  );
  if (!filled.length) {
    return { error: "Add at least one line with a mathematical expression." };
  }
  const calculated = filled.map((line) => evaluateMathExpression(line.MathString));
  if (calculated.some((result) => result.error)) {
    return {
      error:
        "Math String must be a mathematical expression only, such as 2*3*0.5. Quantity is calculated from it.",
    };
  }
  return {
    lines: filled.map((line, index) => ({
      Description: String(line.Description || "").trim(),
      MathString: String(line.MathString || "").trim(),
      Quantity: calculated[index].quantity,
    })),
  };
}

function ExtraItemDetailEntry({
  inputStyle,
  readonlyInputStyle,
  search,
  onSearchChange,
  searchPlaceholder,
  selectLabel,
  selectValue,
  selectPlaceholder,
  options,
  onSelect,
  onOpenChange,
  lines,
  setLines,
  unitName,
  unitPlaceholder,
  pickerLocked = false,
  saving = false,
  editing = false,
  onCancel,
  tone = "material",
}) {
  const [listOpen, setListOpen] = useState(false);
  const [hoverTip, setHoverTip] = useState(null);
  const locked = pickerLocked || listOpen;
  const colors = extraItemTones[tone] || extraItemTones.material;
  const detailGrid =
    "minmax(0, 1.5fr) minmax(0, 1.5fr) minmax(120px, 0.7fr) minmax(90px, 0.5fr) auto";

  return (
    <div
      style={{
        background: colors.panel,
        border: `1px solid ${colors.panelBorder}`,
        borderRadius: 12,
        padding: 16,
      }}
    >
      <div style={{ marginBottom: 14 }}>
        <Field label="Search Text or Item Code">
          <input
            type="text"
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder={searchPlaceholder}
            onKeyDown={(e) => {
              if (e.key === "Enter") e.preventDefault();
            }}
            style={inputStyle}
          />
        </Field>
      </div>
      <Field label={selectLabel} required>
        <CatalogOptionList
          value={selectValue}
          placeholder={selectPlaceholder}
          search={search}
          inputStyle={inputStyle}
          onOpenChange={(isOpen) => {
            setListOpen(isOpen);
            onOpenChange?.(isOpen);
          }}
          onLeave={() => setHoverTip(null)}
          onHover={(event, option) => {
            const text = fullDescriptionText(option?.description);
            setHoverTip(text ? { text, ...catalogTipPosition(event) } : null);
          }}
          onSelect={(id) => onSelect(id == null ? "" : String(id))}
          options={options}
        />
      </Field>
      <div style={{ display: "grid", gap: 12, marginTop: 16 }}>
        {lines.map((line, index) => (
          <div
            key={line.key}
            style={{
              display: "grid",
              gridTemplateColumns: detailGrid,
              gap: 12,
              alignItems: "end",
              padding: 12,
              border: `1px solid ${colors.lineBorder}`,
              borderRadius: 8,
              background: colors.line,
            }}
          >
            <Field label={index === 0 ? "Description" : `Description ${index + 1}`}>
              <input
                value={line.Description}
                onChange={(e) =>
                  setLines((prev) =>
                    prev.map((item) =>
                      item.key === line.key
                        ? { ...item, Description: e.target.value }
                        : item,
                    ),
                  )
                }
                style={{ ...inputStyle, width: "100%" }}
              />
            </Field>
            <Field label="Math String" required>
              <input
                value={line.MathString}
                placeholder="e.g. 2*3*0.5"
                onChange={(e) => {
                  const next = e.target.value;
                  const result = evaluateMathExpression(next);
                  setLines((prev) =>
                    prev.map((item) =>
                      item.key === line.key
                        ? {
                            ...item,
                            MathString: next,
                            Quantity:
                              result.quantity == null
                                ? ""
                                : result.quantity.toFixed(3),
                          }
                        : item,
                    ),
                  );
                }}
                style={{ ...inputStyle, width: "100%" }}
              />
              {String(line.MathString || "").trim() &&
              evaluateMathExpression(line.MathString).error ? (
                <span style={{ color: theme.colors.red, fontSize: 12 }}>
                  Mathematical expression only.
                </span>
              ) : null}
            </Field>
            <Field label="Quantity" required>
              <input
                value={line.Quantity}
                readOnly
                placeholder="Calculated"
                style={{ ...readonlyInputStyle, width: "100%" }}
              />
            </Field>
            <Field label="Unit">
              <input
                value={unitName}
                readOnly
                disabled
                placeholder={unitPlaceholder}
                style={{ ...readonlyInputStyle, width: "100%" }}
              />
            </Field>
            <SecondaryButton
              type="button"
              disabled={locked}
              onClick={() =>
                setLines((prev) => {
                  if (prev.length <= 1) return [createDetailLine()];
                  return prev.filter((item) => item.key !== line.key);
                })
              }
              style={{ marginBottom: 2 }}
            >
              Remove
            </SecondaryButton>
          </div>
        ))}
      </div>
      <div
        style={{
          display: "grid",
          gridTemplateColumns: detailGrid,
          gap: 12,
          alignItems: "center",
          marginTop: 8,
          padding: "0 13px",
          fontWeight: 700,
          fontSize: 14,
        }}
      >
        <span />
        <span style={{ textAlign: "right" }}>Total Quantity</span>
        <span style={{ paddingLeft: 11 }}>
          {detailQuantityTotal(lines).toLocaleString("en-IN", {
            minimumFractionDigits: 3,
            maximumFractionDigits: 3,
          })}
        </span>
        <span style={{ paddingLeft: 11 }}>{unitName}</span>
        <span />
      </div>
      <div
        style={{
          display: "flex",
          gap: 10,
          marginTop: 18,
          flexWrap: "wrap",
        }}
      >
        <SecondaryButton
          type="button"
          disabled={locked}
          onClick={() => setLines((prev) => [...prev, createDetailLine()])}
        >
          + Add another line
        </SecondaryButton>
        <PrimaryButton disabled={saving || locked}>
          {saving ? "Saving…" : editing ? "Update component" : "Save component"}
        </PrimaryButton>
        {editing ? (
          <SecondaryButton type="button" onClick={onCancel} disabled={locked}>
            Cancel edit
          </SecondaryButton>
        ) : null}
      </div>
      <FullDescriptionTip tip={hoverTip} />
    </div>
  );
}

function ItemComponentsPanel({
  apiBase,
  userId,
  itemId,
  itemDescription = "",
  regionId,
  regionIds,
  canEdit,
  inputStyle,
  onPickerOpenChange,
  detailEntry = false,
}) {
  const [itemMasterList, setItemMasterList] = useState([]);
  const [pickerSearch, setPickerSearch] = useState("");
  const [itemHoverTip, setItemHoverTip] = useState(null);
  const [componentList, setComponentList] = useState([]);
  const [loadingComponents, setLoadingComponents] = useState(false);
  const [draftRows, setDraftRows] = useState([createItemComponentDraftRow()]);
  const [detailItemId, setDetailItemId] = useState("");
  const [detailLines, setDetailLines] = useState([createDetailLine()]);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState({
    ComponentItemId: "",
    Description: "",
    ItemComponent: "",
    UnitId: "",
  });
  const [saving, setSaving] = useState(false);
  const [panelMessage, setPanelMessage] = useState("");
  const [openPickerIds, setOpenPickerIds] = useState(() => new Set());
  const [hoverPreview, setHoverPreview] = useState(null);
  const pickerLocked = openPickerIds.size > 0;
  const onPickerOpenChangeRef = useRef(onPickerOpenChange);
  onPickerOpenChangeRef.current = onPickerOpenChange;

  const setPickerOpen = (id, isOpen) => {
    setOpenPickerIds((prev) => {
      if (isOpen === prev.has(id)) return prev;
      const next = new Set(prev);
      if (isOpen) next.add(id);
      else next.delete(id);
      return next;
    });
  };

  useEffect(() => {
    onPickerOpenChangeRef.current?.(pickerLocked);
  }, [pickerLocked]);

  const lockedInputStyle = {
    ...inputStyle,
    background: "#f4f1ea",
    color: "#8a8478",
    cursor: "not-allowed",
  };
  const activeUnitStyle = {
    ...inputStyle,
    background: "#fff",
    color: theme.colors.ink,
  };

  const readonlyInputStyle = {
    ...inputStyle,
    background: "#EEF1F4",
    color: theme.colors.inkSoft,
    cursor: "not-allowed",
  };

  const selectableItems = itemMasterList.filter(
    (row) => Number(row.ItemId) !== Number(itemId),
  );

  useEffect(() => {
    const catalogRegionId =
      regionIds !== undefined && regionIds !== null ? regionIds : regionId;
    if (!catalogRegionId) {
      setItemMasterList([]);
      return undefined;
    }
    let cancelled = false;
    axios
      .get(`${apiBase}/api/ra-component-items`, {
        params: {
          regionId: catalogRegionId,
          ...(userId ? { userId } : {}),
        },
      })
      .then((res) => {
        if (!cancelled) {
          const rows = Array.isArray(res.data) ? res.data : [];
          rows.sort((a, b) => {
            const codeA = String(a.ItemCode || a.ItemNumber || "");
            const codeB = String(b.ItemCode || b.ItemNumber || "");
            if (!codeA && codeB) return 1;
            if (codeA && !codeB) return -1;
            const byCode = codeA.localeCompare(codeB, undefined, {
              numeric: true,
              sensitivity: "base",
            });
            if (byCode !== 0) return byCode;
            return Number(a.ItemId) - Number(b.ItemId);
          });
          setItemMasterList(rows);
        }
      })
      .catch(() => {
        if (!cancelled) setItemMasterList([]);
      });
    return () => {
      cancelled = true;
    };
  }, [apiBase, regionId, regionIds, userId]);

  const loadComponents = async (nextItemId) => {
    if (!nextItemId) {
      setComponentList([]);
      return;
    }
    setLoadingComponents(true);
    try {
      const res = await axios.get(`${apiBase}/api/item-components`, {
        params: { itemId: nextItemId },
      });
      setComponentList(Array.isArray(res.data?.data) ? res.data.data : []);
    } catch (err) {
      setComponentList([]);
      setPanelMessage(
        `Failed to load item components: ${err.response?.data?.message || err.message}`,
      );
    } finally {
      setLoadingComponents(false);
    }
  };

  useEffect(() => {
    setPickerSearch("");
    setEditingId(null);
    setForm({
      ComponentItemId: "",
      Description: "",
      ItemComponent: "",
      UnitId: "",
    });
    setDraftRows([createItemComponentDraftRow()]);
    setDetailItemId("");
    setDetailLines([createDetailLine()]);
    setPanelMessage("");
    loadComponents(itemId);
  }, [itemId]);

  const onFormChange = (e) => {
    const { name, value } = e.target;
    setForm((prev) => {
      if (name === "ComponentItemId") {
        const selected = selectableItems.find(
          (row) => Number(row.ItemId) === Number(value),
        );
        return {
          ...prev,
          ComponentItemId: value,
          UnitId: selected?.UnitId ? String(selected.UnitId) : "",
        };
      }
      return { ...prev, [name]: value };
    });
  };

  const onDraftChange = (rowKey, name, value) => {
    setDraftRows((prev) =>
      prev.map((row) => {
        if (row.key !== rowKey) return row;
        if (name === "ComponentItemId") {
          const selected = selectableItems.find(
            (item) => Number(item.ItemId) === Number(value),
          );
          return {
            ...row,
            ComponentItemId: value,
            UnitId: selected?.UnitId ? String(selected.UnitId) : "",
          };
        }
        return { ...row, [name]: value };
      }),
    );
  };

  const resetEdit = () => {
    setEditingId(null);
    setForm({
      ComponentItemId: "",
      Description: "",
      ItemComponent: "",
      UnitId: "",
    });
    setDraftRows([createItemComponentDraftRow()]);
    setDetailItemId("");
    setDetailLines([createDetailLine()]);
    setPickerSearch("");
  };

  const startEdit = async (row) => {
    if (detailEntry) {
      setEditingId(row.ItemComponentId);
      setDetailItemId(String(row.ComponentItemId || ""));
      setPanelMessage("");
      try {
        const res = await axios.get(
          `${apiBase}/api/item-components/${row.ItemComponentId}/details`,
          { params: { userId } },
        );
        const lines = Array.isArray(res.data?.lines) ? res.data.lines : [];
        setDetailItemId(String(res.data?.ComponentItemId || row.ComponentItemId || ""));
        setDetailLines(
          lines.length
            ? lines.map((line) => ({
                key: `detail-${line.RADetailId || line.Sequence}`,
                Description: line.Description == null ? "" : String(line.Description),
                MathString: line.MathString == null ? "" : String(line.MathString),
                Quantity:
                  line.Quantity === null || line.Quantity === undefined
                    ? ""
                    : String(line.Quantity),
              }))
            : [createDetailLine()],
        );
      } catch (err) {
        setPanelMessage(
          `Failed to load detail lines: ${err.response?.data?.message || err.message}`,
        );
      }
      return;
    }
    const selected = selectableItems.find(
      (item) => Number(item.ItemId) === Number(row.ComponentItemId),
    );
    setEditingId(row.ItemComponentId);
    setForm({
      ComponentItemId: String(row.ComponentItemId || ""),
      Description: row.Description == null ? "" : String(row.Description),
      ItemComponent:
        row.ItemComponent === null || row.ItemComponent === undefined
          ? ""
          : String(row.ItemComponent),
      UnitId: selected?.UnitId
        ? String(selected.UnitId)
        : String(row.UnitId || ""),
    });
  };

  const removeItemComponent = async (row) => {
    if (!canEdit) {
      setPanelMessage("Only SuperAdmin or OrgAdmin can manage item components.");
      return;
    }
    const label = formatItemComponentLabel(row) || row.ComponentItemId;
    if (!window.confirm(`Remove item component ${label}?`)) return;
    try {
      await axios.delete(`${apiBase}/api/item-components/${row.ItemComponentId}`, {
        params: { userId },
      });
      if (Number(editingId) === Number(row.ItemComponentId)) resetEdit();
      setPanelMessage("Item component removed.");
      await loadComponents(itemId);
    } catch (err) {
      setPanelMessage(
        `Item component remove failed: ${err.response?.data?.message || err.message}`,
      );
    }
  };

  const onSubmit = async (e) => {
    e.preventDefault();
    if (!canEdit) {
      setPanelMessage("Only SuperAdmin or OrgAdmin can manage item components.");
      return;
    }
    if (!itemId) {
      alert("Please select an item from the list first.");
      return;
    }

    if (detailEntry) {
      if (!detailItemId) {
        alert("Select an item.");
        return;
      }
      const selected = selectableItems.find(
        (row) => Number(row.ItemId) === Number(detailItemId),
      );
      if (!selected?.UnitId && !String(selected?.UnitShortName || "").trim()) {
        alert("Selected item has no Unit. Choose another item.");
        return;
      }
      const lines = detailLines.filter(
        (line) =>
          String(line.MathString || "").trim() ||
          String(line.Quantity || "").trim() ||
          String(line.Description || "").trim(),
      );
      if (!lines.length) {
        alert("Add at least one line with a mathematical expression.");
        return;
      }
      const calculated = lines.map((line) =>
        evaluateMathExpression(line.MathString),
      );
      if (calculated.some((result) => result.error)) {
        alert(
          "Math String must be a mathematical expression only, such as 2*3*0.5. Quantity is calculated from it.",
        );
        return;
      }
      if (
        !window.confirm(
          editingId ? "Update this item component?" : "Save this item component?",
        )
      ) {
        return;
      }
      setSaving(true);
      setPanelMessage("");
      try {
        const payload = {
          userId,
          ItemId: itemId,
          ComponentItemId: detailItemId,
          lines: lines.map((line, index) => ({
            Description: String(line.Description || "").trim(),
            MathString: String(line.MathString || "").trim(),
            Quantity: calculated[index].quantity,
          })),
        };
        if (editingId) {
          await axios.put(
            `${apiBase}/api/extra-item-ra/item-components/${editingId}`,
            payload,
          );
          setPanelMessage("Item component updated.");
        } else {
          await axios.post(`${apiBase}/api/extra-item-ra/item-components`, payload);
          setPanelMessage("Item component saved.");
        }
        resetEdit();
        await loadComponents(itemId);
      } catch (err) {
        setPanelMessage(
          `Item component save failed: ${err.response?.data?.message || err.message}`,
        );
      } finally {
        setSaving(false);
      }
      return;
    }

    if (editingId) {
      if (!form.ComponentItemId || form.ItemComponent === "") {
        alert("Item and Item Component are required.");
        return;
      }
      if (!form.UnitId) {
        alert("Selected item has no Unit. Choose another item.");
        return;
      }
      if (String(form.Description || "").length > ITEM_COMPONENT_DESC_MAX) {
        alert(
          `Description must be at most ${ITEM_COMPONENT_DESC_MAX} characters.`,
        );
        return;
      }
      if (!window.confirm("Update this item component?")) return;

      setSaving(true);
      setPanelMessage("");
      try {
        await axios.put(`${apiBase}/api/item-components/${editingId}`, {
          userId,
          ItemId: itemId,
          ComponentItemId: form.ComponentItemId,
          Description: String(form.Description || "").trim(),
          ItemComponent: form.ItemComponent,
        });
        setPanelMessage("Item component updated.");
        resetEdit();
        await loadComponents(itemId);
      } catch (err) {
        setPanelMessage(
          `Item component save failed: ${err.response?.data?.message || err.message}`,
        );
      } finally {
        setSaving(false);
      }
      return;
    }

    const validRows = draftRows.filter(
      (row) => row.ComponentItemId && row.ItemComponent !== "",
    );
    if (!validRows.length) {
      alert("Add at least one item with a component value.");
      return;
    }
    if (validRows.find((row) => !row.UnitId)) {
      alert("One or more selected items have no Unit. Choose another item.");
      return;
    }
    if (
      validRows.find(
        (row) => String(row.Description || "").length > ITEM_COMPONENT_DESC_MAX,
      )
    ) {
      alert(
        `Description must be at most ${ITEM_COMPONENT_DESC_MAX} characters.`,
      );
      return;
    }
    if (
      !window.confirm(
        validRows.length === 1
          ? "Save this item component?"
          : `Save ${validRows.length} item components?`,
      )
    ) {
      return;
    }

    setSaving(true);
    setPanelMessage("");
    try {
      const res = await axios.post(`${apiBase}/api/item-components/batch`, {
        userId,
        ItemId: itemId,
        rows: validRows.map((row) => ({
          ComponentItemId: row.ComponentItemId,
          Description: String(row.Description || "").trim(),
          ItemComponent: row.ItemComponent,
        })),
      });
      const count = res.data?.count || validRows.length;
      setPanelMessage(
        count === 1
          ? "Item component saved."
          : `${count} item components saved.`,
      );
      setDraftRows([createItemComponentDraftRow()]);
      await loadComponents(itemId);
    } catch (err) {
      setPanelMessage(
        `Item component save failed: ${err.response?.data?.message || err.message}`,
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card
      eyebrow="MasterRAComponent"
      title={
        editingId ? (
          `Edit item component #${editingId}`
        ) : itemId ? (
          <>
            {`Item Component for item #${itemId}`}
            {String(itemDescription || "").trim() ? (
              <span style={{ fontStyle: "italic", fontWeight: 500 }}>
                {` ${String(itemDescription).trim()}`}
              </span>
            ) : null}
          </>
        ) : (
          "Item Component"
        )
      }
      subtitle="Enter Below The Item / Material / Labour / Machinery Components for this Item"
    >
      {!itemId ? (
        <div style={{ color: theme.colors.inkSoft, fontSize: 14 }}>
          Select an item from the list to manage its item components.
        </div>
      ) : (
        <>
          {panelMessage && (
            <div
              style={{
                fontSize: 13,
                marginBottom: 12,
                color: panelMessage.toLowerCase().includes("fail")
                  ? "#C6362C"
                  : "#2A7D4F",
              }}
            >
              {panelMessage}
            </div>
          )}
          <div
            style={{
              overflowX: "auto",
              border: `1px solid ${theme.colors.line}`,
              borderRadius: 10,
              ...(pickerLocked ? { pointerEvents: "none", opacity: 0.55 } : {}),
            }}
          >
            <table className="wrms-table">
              <thead>
                <tr>
                  <th>Sr.No.</th>
                  <th>Item</th>
                  <th>Description</th>
                  <th>Item Component</th>
                  <th>Unit</th>
                  <th>Completed Rate</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {loadingComponents ? (
                  <EmptyRow colSpan={7}>Loading…</EmptyRow>
                ) : componentList.length ? (
                  componentList.map((row, index) => (
                    <tr key={row.ItemComponentId}>
                      <td style={{ fontFamily: theme.font.mono }}>{index + 1}</td>
                      <td>{formatItemComponentLabel(row) || row.ComponentItemId}</td>
                      <td>{row.Description || ""}</td>
                      <td style={{ fontFamily: theme.font.mono }}>
                        {row.ItemComponent}
                      </td>
                      <td>{row.UnitShortName || row.UnitId}</td>
                      <td style={{ fontFamily: theme.font.mono }}>
                        {formatRupees(row.CompletedRate)}
                      </td>
                      <td>
                        <div style={{ display: "flex", gap: 4 }}>
                          <GhostIconButton
                            tone={theme.colors.accent}
                            onClick={() => startEdit(row)}
                          >
                            ✎ Edit
                          </GhostIconButton>
                          <GhostIconButton
                            tone={theme.colors.red}
                            onClick={() => removeItemComponent(row)}
                          >
                            Remove
                          </GhostIconButton>
                        </div>
                      </td>
                    </tr>
                  ))
                ) : (
                  <EmptyRow colSpan={7}>
                    No item components for this item — add one below.
                  </EmptyRow>
                )}
              </tbody>
            </table>
          </div>

          <div style={{ marginTop: 18 }}>
            <FormShell
              onSubmit={onSubmit}
              style={detailEntry ? extraItemFormShellStyle : undefined}
            >
              {detailEntry ? (
                <div
                  style={{
                    background: extraItemTones.item.panel,
                    border: `1px solid ${extraItemTones.item.panelBorder}`,
                    borderRadius: 12,
                    padding: 16,
                  }}
                >
                  <div style={{ marginBottom: 14 }}>
                    <Field label="Search Text or Item Code">
                      <input
                        type="text"
                        value={pickerSearch}
                        onChange={(e) => setPickerSearch(e.target.value)}
                        placeholder="Type Item Code or text to filter Item"
                        onKeyDown={(e) => {
                          if (e.key === "Enter") e.preventDefault();
                        }}
                        style={inputStyle}
                      />
                    </Field>
                  </div>
                  <Field label="Item" required>
                    <CatalogOptionList
                      value={detailItemId}
                      placeholder="Select Item"
                      search={pickerSearch}
                      inputStyle={inputStyle}
                      onOpenChange={(isOpen) => setPickerOpen("detail-item", isOpen)}
                      onLeave={() => {
                        setItemHoverTip(null);
                        setHoverPreview(null);
                      }}
                      onHover={(event, option) => {
                        const text = fullDescriptionText(option?.description);
                        setItemHoverTip(
                          text ? { text, ...catalogTipPosition(event) } : null,
                        );
                      }}
                      onSelect={(componentItemId) =>
                        setDetailItemId(String(componentItemId))
                      }
                      options={selectableItems
                        .filter(
                          (row) =>
                            Number(row.ItemId) === Number(detailItemId) ||
                            itemComponentMatchesSearch(row, pickerSearch),
                        )
                        .map((row) => ({
                          id: row.ItemId,
                          label: formatItemComponentLabel(row),
                          description: row.ItemDescription,
                          unit: row.UnitShortName || "",
                          disabled: !String(row.UnitShortName || "").trim(),
                        }))}
                    />
                  </Field>
                  <div style={{ display: "grid", gap: 12, marginTop: 16 }}>
                    {detailLines.map((line, index) => (
                      <div
                        key={line.key}
                        style={{
                          display: "grid",
                          gridTemplateColumns:
                            "minmax(0, 1.5fr) minmax(0, 1.5fr) minmax(120px, 0.7fr) minmax(90px, 0.5fr) auto",
                          gap: 12,
                          alignItems: "end",
                          padding: 12,
                          border: `1px solid ${extraItemTones.item.lineBorder}`,
                          borderRadius: 8,
                          background: extraItemTones.item.line,
                        }}
                      >
                        <Field label={index === 0 ? "Description" : `Description ${index + 1}`}>
                          <input
                            value={line.Description}
                            onChange={(e) =>
                              setDetailLines((prev) =>
                                prev.map((item) =>
                                  item.key === line.key
                                    ? { ...item, Description: e.target.value }
                                    : item,
                                ),
                              )
                            }
                            style={{ ...inputStyle, width: "100%" }}
                          />
                        </Field>
                        <Field label="Math String" required>
                          <input
                            value={line.MathString}
                            placeholder="e.g. 2*3*0.5"
                            onChange={(e) => {
                              const next = e.target.value;
                              const result = evaluateMathExpression(next);
                              setDetailLines((prev) =>
                                prev.map((item) =>
                                  item.key === line.key
                                    ? {
                                        ...item,
                                        MathString: next,
                                        Quantity:
                                          result.quantity == null
                                            ? ""
                                            : result.quantity.toFixed(3),
                                      }
                                    : item,
                                ),
                              );
                            }}
                            style={{ ...inputStyle, width: "100%" }}
                          />
                          {String(line.MathString || "").trim() &&
                          evaluateMathExpression(line.MathString).error ? (
                            <span style={{ color: theme.colors.red, fontSize: 12 }}>
                              Mathematical expression only.
                            </span>
                          ) : null}
                        </Field>
                        <Field label="Quantity" required>
                          <input
                            value={line.Quantity}
                            readOnly
                            placeholder="Calculated"
                            style={{ ...readonlyInputStyle, width: "100%" }}
                          />
                        </Field>
                        <Field label="Unit">
                          <input
                            value={
                              selectableItems.find(
                                (row) =>
                                  Number(row.ItemId) === Number(detailItemId),
                              )?.UnitShortName || ""
                            }
                            readOnly
                            disabled
                            placeholder="Item unit"
                            style={{ ...readonlyInputStyle, width: "100%" }}
                          />
                        </Field>
                        <SecondaryButton
                          type="button"
                          disabled={pickerLocked}
                          onClick={() =>
                            setDetailLines((prev) => {
                              if (prev.length <= 1) return [createDetailLine()];
                              return prev.filter((item) => item.key !== line.key);
                            })
                          }
                          style={{ marginBottom: 2 }}
                        >
                          Remove
                        </SecondaryButton>
                      </div>
                    ))}
                  </div>
                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns:
                        "minmax(0, 1.5fr) minmax(0, 1.5fr) minmax(120px, 0.7fr) minmax(90px, 0.5fr) auto",
                      gap: 12,
                      alignItems: "center",
                      marginTop: 8,
                      padding: "0 13px",
                      fontWeight: 700,
                      fontSize: 14,
                    }}
                  >
                    <span />
                    <span style={{ textAlign: "right" }}>Total Quantity</span>
                    <span style={{ paddingLeft: 11 }}>
                      {detailQuantityTotal(detailLines).toLocaleString("en-IN", {
                        minimumFractionDigits: 3,
                        maximumFractionDigits: 3,
                      })}
                    </span>
                    <span style={{ paddingLeft: 11 }}>
                      {selectableItems.find(
                        (row) => Number(row.ItemId) === Number(detailItemId),
                      )?.UnitShortName || ""}
                    </span>
                    <span />
                  </div>
                  <div
                    style={{
                      display: "flex",
                      gap: 10,
                      marginTop: 18,
                      flexWrap: "wrap",
                    }}
                  >
                    <SecondaryButton
                      type="button"
                      disabled={pickerLocked}
                      onClick={() =>
                        setDetailLines((prev) => [...prev, createDetailLine()])
                      }
                    >
                      + Add another line
                    </SecondaryButton>
                    <PrimaryButton disabled={saving || pickerLocked}>
                      {saving
                        ? "Saving…"
                        : editingId
                          ? "Update component"
                          : "Save component"}
                    </PrimaryButton>
                    {editingId ? (
                      <SecondaryButton
                        type="button"
                        onClick={resetEdit}
                        disabled={pickerLocked}
                      >
                        Cancel edit
                      </SecondaryButton>
                    ) : null}
                  </div>
                </div>
              ) : editingId ? (
                <>
                  <div style={{ marginBottom: 14 }}>
                    <Field label="Search Text or Item Code">
                      <input
                        type="text"
                        value={pickerSearch}
                        onChange={(e) => setPickerSearch(e.target.value)}
                        placeholder="Type Item Code or text to filter Item"
                        onKeyDown={(e) => {
                          if (e.key === "Enter") e.preventDefault();
                        }}
                        style={inputStyle}
                      />
                    </Field>
                  </div>
                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns: "minmax(0, 2fr) minmax(0, 2fr) minmax(0, 0.9fr) minmax(0, 0.9fr) minmax(0, 0.9fr)",
                      gap: 14,
                    }}
                  >
                    <Field label="Item" required>
                      <CatalogOptionList
                        value={form.ComponentItemId}
                        placeholder="Select Item"
                        search={pickerSearch}
                        inputStyle={inputStyle}
                        onOpenChange={(isOpen) => setPickerOpen("edit", isOpen)}
                        onLeave={() => {
                          setItemHoverTip(null);
                          setHoverPreview(null);
                        }}
                        onHover={(event, option) => {
                          const text = fullDescriptionText(option?.description);
                          setItemHoverTip(
                            text
                              ? { text, ...catalogTipPosition(event) }
                              : null,
                          );
                          setHoverPreview({
                            id: "edit",
                            unit: String(option?.unit || ""),
                          });
                        }}
                        onSelect={(componentItemId) =>
                          onFormChange({
                            target: {
                              name: "ComponentItemId",
                              value: componentItemId,
                            },
                          })
                        }
                        options={selectableItems
                          .filter(
                            (row) =>
                              Number(row.ItemId) ===
                                Number(form.ComponentItemId) ||
                              itemComponentMatchesSearch(row, pickerSearch),
                          )
                          .map((row) => ({
                            id: row.ItemId,
                            label: formatItemComponentLabel(row),
                            description: row.ItemDescription,
                            unit: row.UnitShortName || "",
                            disabled: !String(row.UnitShortName || "").trim(),
                          }))}
                      />
                    </Field>
                    <Field label="Description">
                      <input
                        name="Description"
                        value={form.Description}
                        maxLength={ITEM_COMPONENT_DESC_MAX}
                        onChange={onFormChange}
                        disabled={pickerLocked}
                        style={pickerLocked ? lockedInputStyle : inputStyle}
                      />
                    </Field>
                    <Field label="Item Component" required>
                      <input
                        name="ItemComponent"
                        type="number"
                        step="any"
                        value={form.ItemComponent}
                        onChange={onFormChange}
                        required
                        disabled={pickerLocked}
                        style={pickerLocked ? lockedInputStyle : inputStyle}
                      />
                    </Field>
                    <Field label="Unit">
                      <input
                        value={
                          openPickerIds.has("edit") && hoverPreview?.id === "edit"
                            ? hoverPreview.unit
                            : selectableItems.find(
                                (row) =>
                                  Number(row.ItemId) ===
                                  Number(form.ComponentItemId),
                              )?.UnitShortName || ""
                        }
                        readOnly
                        disabled={!openPickerIds.has("edit")}
                        style={
                          openPickerIds.has("edit")
                            ? activeUnitStyle
                            : readonlyInputStyle
                        }
                      />
                    </Field>
                    <Field label="Completed Rate">
                      <input
                        value={formatRupees(
                          selectableItems.find(
                            (row) =>
                              Number(row.ItemId) === Number(form.ComponentItemId),
                          )?.CompletedRate,
                        )}
                        disabled
                        readOnly
                        style={
                          pickerLocked ? lockedInputStyle : readonlyInputStyle
                        }
                      />
                    </Field>
                  </div>
                  <div style={{ display: "flex", gap: 10, marginTop: 18 }}>
                    <PrimaryButton disabled={saving || pickerLocked}>
                      {saving ? "Saving…" : "Update component"}
                    </PrimaryButton>
                    <SecondaryButton
                      type="button"
                      onClick={resetEdit}
                      disabled={pickerLocked}
                    >
                      Cancel edit
                    </SecondaryButton>
                  </div>
                </>
              ) : (
                <>
                  <div
                    style={{
                      fontSize: 13,
                      fontWeight: 600,
                      marginBottom: 10,
                      color: theme.colors.ink,
                    }}
                  >
                    Add components (one or more)
                  </div>
                  <div style={{ marginBottom: 12 }}>
                    <Field label="Search Text or Item Code">
                      <input
                        type="text"
                        value={pickerSearch}
                        onChange={(e) => setPickerSearch(e.target.value)}
                        placeholder="Type Item Code or text to filter Item"
                        onKeyDown={(e) => {
                          if (e.key === "Enter") e.preventDefault();
                        }}
                        style={inputStyle}
                      />
                    </Field>
                  </div>
                  <div style={{ display: "grid", gap: 12 }}>
                    {draftRows.map((row, index) => {
                      const selected = selectableItems.find(
                        (item) =>
                          Number(item.ItemId) === Number(row.ComponentItemId),
                      );
                      return (
                        <div
                          key={row.key}
                          style={{
                            display: "grid",
                            gridTemplateColumns:
                              "minmax(0, 2fr) minmax(0, 2fr) minmax(0, 0.9fr) minmax(0, 0.9fr) minmax(0, 0.9fr) auto",
                            gap: 12,
                            alignItems: "end",
                            padding: 12,
                            border: `1px solid ${theme.colors.line}`,
                            borderRadius: 8,
                            background: "#fff",
                          }}
                        >
                          <Field label={`Item ${index + 1}`} required>
                            <CatalogOptionList
                              value={row.ComponentItemId}
                              placeholder="Select Item"
                              search={pickerSearch}
                              inputStyle={inputStyle}
                              onOpenChange={(isOpen) =>
                                setPickerOpen(row.key, isOpen)
                              }
                              onLeave={() => {
                                setItemHoverTip(null);
                                setHoverPreview(null);
                              }}
                              onHover={(event, option) => {
                                const text = fullDescriptionText(
                                  option?.description,
                                );
                                setItemHoverTip(
                                  text
                                    ? { text, ...catalogTipPosition(event) }
                                    : null,
                                );
                                setHoverPreview({
                                  id: row.key,
                                  unit: String(option?.unit || ""),
                                });
                              }}
                              onSelect={(componentItemId) =>
                                onDraftChange(
                                  row.key,
                                  "ComponentItemId",
                                  componentItemId,
                                )
                              }
                              options={selectableItems
                                .filter(
                                  (item) =>
                                    Number(item.ItemId) ===
                                      Number(row.ComponentItemId) ||
                                    itemComponentMatchesSearch(
                                      item,
                                      pickerSearch,
                                    ),
                                )
                                .map((item) => ({
                                  id: item.ItemId,
                                  label: formatItemComponentLabel(item),
                                  description: item.ItemDescription,
                                  unit: item.UnitShortName || "",
                                  disabled: !String(
                                    item.UnitShortName || "",
                                  ).trim(),
                                }))}
                            />
                          </Field>
                          <Field label="Description">
                            <input
                              value={row.Description}
                              maxLength={ITEM_COMPONENT_DESC_MAX}
                              onChange={(e) =>
                                onDraftChange(
                                  row.key,
                                  "Description",
                                  e.target.value,
                                )
                              }
                              disabled={pickerLocked}
                              style={pickerLocked ? lockedInputStyle : inputStyle}
                            />
                          </Field>
                          <Field label="Item Component" required>
                            <input
                              type="number"
                              step="any"
                              value={row.ItemComponent}
                              onChange={(e) =>
                                onDraftChange(
                                  row.key,
                                  "ItemComponent",
                                  e.target.value,
                                )
                              }
                              disabled={pickerLocked}
                              style={pickerLocked ? lockedInputStyle : inputStyle}
                            />
                          </Field>
                          <Field label="Unit">
                            <input
                              value={
                                openPickerIds.has(row.key) &&
                                hoverPreview?.id === row.key
                                  ? hoverPreview.unit
                                  : selected?.UnitShortName || ""
                              }
                              readOnly
                              disabled={!openPickerIds.has(row.key)}
                              placeholder="From selected item"
                              style={
                                openPickerIds.has(row.key)
                                  ? activeUnitStyle
                                  : readonlyInputStyle
                              }
                            />
                          </Field>
                          <Field label="Completed Rate">
                            <input
                              value={formatRupees(selected?.CompletedRate)}
                              disabled
                              readOnly
                              placeholder="From selected item"
                              style={
                                pickerLocked ? lockedInputStyle : readonlyInputStyle
                              }
                            />
                          </Field>
                          <SecondaryButton
                            type="button"
                            disabled={pickerLocked}
                            onClick={() =>
                              setDraftRows((prev) => {
                                if (prev.length <= 1) {
                                  return [createItemComponentDraftRow()];
                                }
                                return prev.filter((item) => item.key !== row.key);
                              })
                            }
                            style={{ marginBottom: 2 }}
                          >
                            Remove
                          </SecondaryButton>
                        </div>
                      );
                    })}
                  </div>
                  <div
                    style={{
                      display: "flex",
                      gap: 10,
                      marginTop: 18,
                      flexWrap: "wrap",
                    }}
                  >
                    <SecondaryButton
                      type="button"
                      disabled={pickerLocked}
                      onClick={() =>
                        setDraftRows((prev) => [
                          ...prev,
                          createItemComponentDraftRow(),
                        ])
                      }
                    >
                      + Add another item
                    </SecondaryButton>
                    <PrimaryButton disabled={saving || pickerLocked}>
                      {saving
                        ? "Saving…"
                        : draftRows.filter(
                              (row) =>
                                row.ComponentItemId && row.ItemComponent !== "",
                            ).length > 1
                          ? "Save all components"
                          : "Save component"}
                    </PrimaryButton>
                  </div>
                </>
              )}
            </FormShell>
          </div>
        </>
      )}
      <FullDescriptionTip tip={itemHoverTip} />
    </Card>
  );
}

function LabourComponentsPanel({
  apiBase,
  userId,
  itemId,
  regionId,
  regionIds,
  canEdit,
  inputStyle,
  detailEntry = false,
}) {
  const [labourMasterList, setLabourMasterList] = useState([]);
  const [labourPickerSearch, setLabourPickerSearch] = useState("");
  const [labourComponentList, setLabourComponentList] = useState([]);
  const [loadingLabourComponents, setLoadingLabourComponents] = useState(false);
  const [labourDraftRows, setLabourDraftRows] = useState([
    createLabourDraftRow(),
  ]);
  const [editingLabourComponentId, setEditingLabourComponentId] =
    useState(null);
  const [labourComponentForm, setLabourComponentForm] = useState({
    LabourId: "",
    Description: "",
    LabourComponent: "",
    UnitId: "",
  });
  const [savingLabourComponent, setSavingLabourComponent] = useState(false);
  const [labourMessage, setLabourMessage] = useState("");
  const [detailLabourId, setDetailLabourId] = useState("");
  const [detailLines, setDetailLines] = useState([createDetailLine()]);

  useEffect(() => {
    const catalogRegionId =
      regionIds !== undefined && regionIds !== null ? regionIds : regionId;
    if (!catalogRegionId) {
      setLabourMasterList([]);
      return undefined;
    }
    let cancelled = false;
    axios
      .get(`${apiBase}/api/master-labours`, {
        params: {
          regionId: catalogRegionId,
          ...(userId ? { userId } : {}),
        },
      })
      .then((res) => {
        if (!cancelled) {
          setLabourMasterList(Array.isArray(res.data) ? res.data : []);
        }
      })
      .catch(() => {
        if (!cancelled) setLabourMasterList([]);
      });
    return () => {
      cancelled = true;
    };
  }, [apiBase, regionId, regionIds, userId]);

  const loadLabourComponents = async (nextItemId) => {
    if (!nextItemId) {
      setLabourComponentList([]);
      return;
    }
    setLoadingLabourComponents(true);
    try {
      const res = await axios.get(`${apiBase}/api/labour-components`, {
        params: { itemId: nextItemId },
      });
      setLabourComponentList(
        Array.isArray(res.data?.data) ? res.data.data : [],
      );
    } catch (err) {
      setLabourComponentList([]);
      setLabourMessage(
        `Failed to load labour components: ${err.response?.data?.message || err.message}`,
      );
    } finally {
      setLoadingLabourComponents(false);
    }
  };

  useEffect(() => {
    setLabourPickerSearch("");
    setEditingLabourComponentId(null);
    setLabourComponentForm({
      LabourId: "",
      Description: "",
      LabourComponent: "",
      UnitId: "",
    });
    setLabourDraftRows([createLabourDraftRow()]);
    setDetailLabourId("");
    setDetailLines([createDetailLine()]);
    setLabourMessage("");
    loadLabourComponents(itemId);
  }, [itemId]);

  const onLabourFormChange = (e) => {
    const { name, value } = e.target;
    setLabourComponentForm((prev) => {
      if (name === "LabourId") {
        const labour = labourMasterList.find(
          (row) => Number(row.LabourId) === Number(value),
        );
        return {
          ...prev,
          LabourId: value,
          UnitId: labour?.UnitId ? String(labour.UnitId) : "",
        };
      }
      return { ...prev, [name]: value };
    });
  };

  const onLabourDraftChange = (rowKey, name, value) => {
    setLabourDraftRows((prev) =>
      prev.map((row) => {
        if (row.key !== rowKey) return row;
        if (name === "LabourId") {
          const labour = labourMasterList.find(
            (item) => Number(item.LabourId) === Number(value),
          );
          return {
            ...row,
            LabourId: value,
            UnitId: labour?.UnitId ? String(labour.UnitId) : "",
          };
        }
        return { ...row, [name]: value };
      }),
    );
  };

  const resetLabourEdit = () => {
    setEditingLabourComponentId(null);
    setLabourComponentForm({
      LabourId: "",
      Description: "",
      LabourComponent: "",
      UnitId: "",
    });
    setLabourDraftRows([createLabourDraftRow()]);
    setDetailLabourId("");
    setDetailLines([createDetailLine()]);
    setLabourPickerSearch("");
  };

  const startLabourEdit = async (row) => {
    if (detailEntry) {
      setEditingLabourComponentId(row.LabourComponentId);
      setDetailLabourId(String(row.LabourId || ""));
      setLabourMessage("");
      try {
        const res = await axios.get(
          `${apiBase}/api/labour-components/${row.LabourComponentId}/details`,
          { params: { userId } },
        );
        setDetailLabourId(String(res.data?.LabourId || row.LabourId || ""));
        setDetailLines(mapLoadedDetailLines(res.data?.lines));
      } catch (err) {
        setLabourMessage(
          `Failed to load detail lines: ${err.response?.data?.message || err.message}`,
        );
      }
      return;
    }
    const labour = labourMasterList.find(
      (item) => Number(item.LabourId) === Number(row.LabourId),
    );
    setEditingLabourComponentId(row.LabourComponentId);
    setLabourComponentForm({
      LabourId: String(row.LabourId || ""),
      Description: row.Description == null ? "" : String(row.Description),
      LabourComponent:
        row.LabourComponent === null || row.LabourComponent === undefined
          ? ""
          : String(row.LabourComponent),
      UnitId: labour?.UnitId
        ? String(labour.UnitId)
        : String(row.UnitId || ""),
    });
  };

  const removeLabourComponent = async (row) => {
    if (!canEdit) {
      setLabourMessage("Only SuperAdmin or OrgAdmin can manage labour components.");
      return;
    }
    const label = formatLabourLabel(row) || row.LabourId;
    if (!window.confirm(`Remove labour component ${label}?`)) return;
    try {
      await axios.delete(
        `${apiBase}/api/labour-components/${row.LabourComponentId}`,
        { params: { userId } },
      );
      if (Number(editingLabourComponentId) === Number(row.LabourComponentId)) {
        resetLabourEdit();
      }
      setLabourMessage("Labour component removed.");
      await loadLabourComponents(itemId);
    } catch (err) {
      setLabourMessage(
        `Labour component remove failed: ${err.response?.data?.message || err.message}`,
      );
    }
  };

  const onLabourSubmit = async (e) => {
    e.preventDefault();
    if (!canEdit) {
      setLabourMessage("Only SuperAdmin or OrgAdmin can manage labour components.");
      return;
    }
    if (!itemId) {
      alert("Please select an item from the list first.");
      return;
    }

    if (detailEntry) {
      if (!detailLabourId) {
        alert("Select a labour.");
        return;
      }
      const selected = labourMasterList.find(
        (row) => Number(row.LabourId) === Number(detailLabourId),
      );
      if (!selected?.UnitId && !String(selected?.UnitShortName || "").trim()) {
        alert("Selected labour has no Unit. Choose another labour.");
        return;
      }
      const validated = validateExtraItemLines(detailLines);
      if (validated.error) {
        alert(validated.error);
        return;
      }
      if (
        !window.confirm(
          editingLabourComponentId
            ? "Update this labour component?"
            : "Save this labour component?",
        )
      ) {
        return;
      }
      setSavingLabourComponent(true);
      setLabourMessage("");
      try {
        const payload = {
          userId,
          ItemId: itemId,
          LabourId: detailLabourId,
          lines: validated.lines,
        };
        if (editingLabourComponentId) {
          await axios.put(
            `${apiBase}/api/extra-item-ra/labour-components/${editingLabourComponentId}`,
            payload,
          );
          setLabourMessage("Labour component updated.");
        } else {
          await axios.post(
            `${apiBase}/api/extra-item-ra/labour-components`,
            payload,
          );
          setLabourMessage("Labour component saved.");
        }
        resetLabourEdit();
        await loadLabourComponents(itemId);
      } catch (err) {
        setLabourMessage(
          `Labour component save failed: ${err.response?.data?.message || err.message}`,
        );
      } finally {
        setSavingLabourComponent(false);
      }
      return;
    }

    if (editingLabourComponentId) {
      if (!labourComponentForm.LabourId || labourComponentForm.LabourComponent === "") {
        alert("Labour and Labour Component are required.");
        return;
      }
      if (!labourComponentForm.UnitId) {
        alert("Selected labour has no Unit. Choose another labour.");
        return;
      }
      if (
        String(labourComponentForm.Description || "").length >
        LABOUR_COMPONENT_DESC_MAX
      ) {
        alert(
          `Description must be at most ${LABOUR_COMPONENT_DESC_MAX} characters.`,
        );
        return;
      }
      if (!window.confirm("Update this labour component?")) return;
      setSavingLabourComponent(true);
      setLabourMessage("");
      try {
        await axios.put(
          `${apiBase}/api/labour-components/${editingLabourComponentId}`,
          {
            userId,
            ItemId: itemId,
            LabourId: labourComponentForm.LabourId,
            Description: String(labourComponentForm.Description || "").trim(),
            LabourComponent: labourComponentForm.LabourComponent,
          },
        );
        setLabourMessage("Labour component updated.");
        resetLabourEdit();
        await loadLabourComponents(itemId);
      } catch (err) {
        setLabourMessage(
          `Labour component save failed: ${err.response?.data?.message || err.message}`,
        );
      } finally {
        setSavingLabourComponent(false);
      }
      return;
    }

    const validRows = labourDraftRows.filter(
      (row) => row.LabourId && row.LabourComponent !== "",
    );
    if (!validRows.length) {
      alert("Add at least one labour with a component value.");
      return;
    }
    if (validRows.find((row) => !row.UnitId)) {
      alert(
        "One or more selected labour rows have no Unit. Choose another labour.",
      );
      return;
    }
    if (
      validRows.find(
        (row) =>
          String(row.Description || "").length > LABOUR_COMPONENT_DESC_MAX,
      )
    ) {
      alert(
        `Description must be at most ${LABOUR_COMPONENT_DESC_MAX} characters.`,
      );
      return;
    }
    if (
      !window.confirm(
        validRows.length === 1
          ? "Save this labour component?"
          : `Save ${validRows.length} labour components?`,
      )
    ) {
      return;
    }

    setSavingLabourComponent(true);
    setLabourMessage("");
    try {
      const res = await axios.post(`${apiBase}/api/labour-components/batch`, {
        userId,
        ItemId: itemId,
        rows: validRows.map((row) => ({
          LabourId: row.LabourId,
          Description: String(row.Description || "").trim(),
          LabourComponent: row.LabourComponent,
        })),
      });
      const count = res.data?.count || validRows.length;
      setLabourMessage(
        count === 1
          ? "Labour component saved."
          : `${count} labour components saved.`,
      );
      setLabourDraftRows([createLabourDraftRow()]);
      await loadLabourComponents(itemId);
    } catch (err) {
      setLabourMessage(
        `Labour component save failed: ${err.response?.data?.message || err.message}`,
      );
    } finally {
      setSavingLabourComponent(false);
    }
  };

  const readonlyInputStyle = {
    ...inputStyle,
    background: "#EEF1F4",
    color: theme.colors.inkSoft,
    cursor: "not-allowed",
  };

  return (
    <Card
      eyebrow="MasterRAComponent"
      title={
        editingLabourComponentId
          ? `Edit labour component #${editingLabourComponentId}`
          : "Enter Labour Components"
      }
      subtitle="Select the Labour from Labour List by searching on Item Code or Text"
    >
      {!itemId ? (
        <div style={{ color: theme.colors.inkSoft, fontSize: 14 }}>
          Select an item from the list to manage its labour components.
        </div>
      ) : (
        <>
          {labourMessage && (
            <div
              style={{
                fontSize: 13,
                marginBottom: 12,
                color: labourMessage.toLowerCase().includes("fail")
                  ? "#C6362C"
                  : "#2A7D4F",
              }}
            >
              {labourMessage}
            </div>
          )}
          <div
            style={{
              overflowX: "auto",
              border: `1px solid ${theme.colors.line}`,
              borderRadius: 10,
            }}
          >
            <table className="wrms-table">
              <thead>
                <tr>
                  <th>Sr.No.</th>
                  <th>Labour</th>
                  <th>Description</th>
                  <th>Labour Component</th>
                  <th>Unit</th>
                  <th>Labour Rate</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {loadingLabourComponents ? (
                  <EmptyRow colSpan={7}>Loading…</EmptyRow>
                ) : labourComponentList.length ? (
                  labourComponentList.map((row, index) => (
                    <tr key={row.LabourComponentId}>
                      <td style={{ fontFamily: theme.font.mono }}>
                        {index + 1}
                      </td>
                      <td>{formatLabourLabel(row) || row.LabourId}</td>
                      <td>{row.Description || ""}</td>
                      <td style={{ fontFamily: theme.font.mono }}>
                        {row.LabourComponent}
                      </td>
                      <td>{row.UnitShortName || row.UnitId}</td>
                      <td style={{ fontFamily: theme.font.mono }}>
                        {formatRupees(row.LabourRate)}
                      </td>
                      <td>
                        <div style={{ display: "flex", gap: 4 }}>
                          <GhostIconButton
                            tone={theme.colors.accent}
                            onClick={() => startLabourEdit(row)}
                          >
                            ✎ Edit
                          </GhostIconButton>
                          <GhostIconButton
                            tone={theme.colors.red}
                            onClick={() => removeLabourComponent(row)}
                          >
                            Remove
                          </GhostIconButton>
                        </div>
                      </td>
                    </tr>
                  ))
                ) : (
                  <EmptyRow colSpan={7}>
                    No labour components for this item — add one below.
                  </EmptyRow>
                )}
              </tbody>
            </table>
          </div>

          <div style={{ marginTop: 18 }}>
            <FormShell
              onSubmit={onLabourSubmit}
              style={detailEntry ? extraItemFormShellStyle : undefined}
            >
              {detailEntry ? (
                <ExtraItemDetailEntry
                  tone="labour"
                  inputStyle={inputStyle}
                  readonlyInputStyle={readonlyInputStyle}
                  search={labourPickerSearch}
                  onSearchChange={setLabourPickerSearch}
                  searchPlaceholder="Type Item Code or text to filter Labour"
                  selectLabel="Labour"
                  selectValue={detailLabourId}
                  selectPlaceholder="Select Labour"
                  options={labourMasterList
                    .filter(
                      (row) =>
                        Number(row.LabourId) === Number(detailLabourId) ||
                        labourMatchesPickerSearch(row, labourPickerSearch),
                    )
                    .map((row) => ({
                      id: row.LabourId,
                      label: formatLabourLabel(row),
                      description: row.LabourDescription,
                      unit: row.UnitShortName || "",
                      disabled: !String(row.UnitShortName || "").trim(),
                    }))}
                  onSelect={setDetailLabourId}
                  lines={detailLines}
                  setLines={setDetailLines}
                  unitName={
                    labourMasterList.find(
                      (row) => Number(row.LabourId) === Number(detailLabourId),
                    )?.UnitShortName || ""
                  }
                  unitPlaceholder="Labour unit"
                  saving={savingLabourComponent}
                  editing={Boolean(editingLabourComponentId)}
                  onCancel={resetLabourEdit}
                />
              ) : editingLabourComponentId ? (
                <>
                  <div style={{ marginBottom: 14 }}>
                    <Field label="Search Text or Item Code">
                      <input
                        type="text"
                        value={labourPickerSearch}
                        onChange={(e) => setLabourPickerSearch(e.target.value)}
                        placeholder="Type Item Code or text to filter Labour"
                        onKeyDown={(e) => {
                          if (e.key === "Enter") e.preventDefault();
                        }}
                        style={inputStyle}
                      />
                    </Field>
                  </div>
                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns: "minmax(0, 2fr) minmax(0, 2fr) minmax(0, 0.9fr) minmax(0, 0.9fr) minmax(0, 0.9fr)",
                      gap: 14,
                    }}
                  >
                    <Field label="Labour" required>
                      <select
                        name="LabourId"
                        value={labourComponentForm.LabourId}
                        onChange={onLabourFormChange}
                        required
                        style={inputStyle}
                      >
                        <option value="">Select Labour</option>
                        {labourMasterList
                          .filter(
                            (row) =>
                              Number(row.LabourId) ===
                                Number(labourComponentForm.LabourId) ||
                              labourMatchesPickerSearch(
                                row,
                                labourPickerSearch,
                              ),
                          )
                          .map((row) => (
                            <option key={row.LabourId} value={row.LabourId}>
                              {formatLabourLabel(row)}
                            </option>
                          ))}
                      </select>
                    </Field>
                    <Field label="Description">
                      <input
                        name="Description"
                        value={labourComponentForm.Description}
                        maxLength={LABOUR_COMPONENT_DESC_MAX}
                        onChange={onLabourFormChange}
                        style={inputStyle}
                      />
                    </Field>
                    <Field label="Labour Component" required>
                      <input
                        name="LabourComponent"
                        type="number"
                        step="any"
                        value={labourComponentForm.LabourComponent}
                        onChange={onLabourFormChange}
                        required
                        style={inputStyle}
                      />
                    </Field>
                    <Field label="Unit">
                      <input
                        value={
                          labourMasterList.find(
                            (row) =>
                              Number(row.LabourId) ===
                              Number(labourComponentForm.LabourId),
                          )?.UnitShortName || ""
                        }
                        disabled
                        readOnly
                        style={readonlyInputStyle}
                      />
                    </Field>
                    <Field label="Labour Rate">
                      <input
                        value={formatRupees(
                          labourMasterList.find(
                            (row) =>
                              Number(row.LabourId) ===
                              Number(labourComponentForm.LabourId),
                          )?.LabourRate,
                        )}
                        disabled
                        readOnly
                        style={readonlyInputStyle}
                      />
                    </Field>
                  </div>
                  <div style={{ display: "flex", gap: 10, marginTop: 18 }}>
                    <PrimaryButton disabled={savingLabourComponent}>
                      {savingLabourComponent
                        ? "Saving…"
                        : "Update component"}
                    </PrimaryButton>
                    <SecondaryButton type="button" onClick={resetLabourEdit}>
                      Cancel edit
                    </SecondaryButton>
                  </div>
                </>
              ) : (
                <>
                  <div
                    style={{
                      fontSize: 13,
                      fontWeight: 600,
                      marginBottom: 10,
                      color: theme.colors.ink,
                    }}
                  >
                    Add components (one or more)
                  </div>
                  <div style={{ marginBottom: 12 }}>
                    <Field label="Search Text or Item Code">
                      <input
                        type="text"
                        value={labourPickerSearch}
                        onChange={(e) => setLabourPickerSearch(e.target.value)}
                        placeholder="Type Item Code or text to filter Labour"
                        onKeyDown={(e) => {
                          if (e.key === "Enter") e.preventDefault();
                        }}
                        style={inputStyle}
                      />
                    </Field>
                  </div>
                  <div style={{ display: "grid", gap: 12 }}>
                    {labourDraftRows.map((row, index) => {
                      const selectedLabour = labourMasterList.find(
                        (item) =>
                          Number(item.LabourId) === Number(row.LabourId),
                      );
                      return (
                        <div
                          key={row.key}
                          style={{
                            display: "grid",
                            gridTemplateColumns:
                              "minmax(0, 2fr) minmax(0, 2fr) minmax(0, 0.9fr) minmax(0, 0.9fr) minmax(0, 0.9fr) auto",
                            gap: 12,
                            alignItems: "end",
                            padding: 12,
                            border: `1px solid ${theme.colors.line}`,
                            borderRadius: 8,
                            background: "#fff",
                          }}
                        >
                          <Field label={`Labour ${index + 1}`} required>
                            <select
                              value={row.LabourId}
                              onChange={(e) =>
                                onLabourDraftChange(
                                  row.key,
                                  "LabourId",
                                  e.target.value,
                                )
                              }
                              style={inputStyle}
                            >
                              <option value="">Select Labour</option>
                              {labourMasterList
                                .filter(
                                  (item) =>
                                    Number(item.LabourId) ===
                                      Number(row.LabourId) ||
                                    labourMatchesPickerSearch(
                                      item,
                                      labourPickerSearch,
                                    ),
                                )
                                .map((item) => (
                                  <option
                                    key={item.LabourId}
                                    value={item.LabourId}
                                  >
                                    {formatLabourLabel(item)}
                                  </option>
                                ))}
                            </select>
                          </Field>
                          <Field label="Description">
                            <input
                              value={row.Description}
                              maxLength={LABOUR_COMPONENT_DESC_MAX}
                              onChange={(e) =>
                                onLabourDraftChange(
                                  row.key,
                                  "Description",
                                  e.target.value,
                                )
                              }
                              style={inputStyle}
                            />
                          </Field>
                          <Field label="Labour Component" required>
                            <input
                              type="number"
                              step="any"
                              value={row.LabourComponent}
                              onChange={(e) =>
                                onLabourDraftChange(
                                  row.key,
                                  "LabourComponent",
                                  e.target.value,
                                )
                              }
                              style={inputStyle}
                            />
                          </Field>
                          <Field label="Unit">
                            <input
                              value={selectedLabour?.UnitShortName || ""}
                              disabled
                              readOnly
                              placeholder="From selected labour"
                              style={readonlyInputStyle}
                            />
                          </Field>
                          <Field label="Labour Rate">
                            <input
                              value={formatRupees(selectedLabour?.LabourRate)}
                              disabled
                              readOnly
                              placeholder="From selected labour"
                              style={readonlyInputStyle}
                            />
                          </Field>
                          <SecondaryButton
                            type="button"
                            onClick={() =>
                              setLabourDraftRows((prev) => {
                                if (prev.length <= 1) {
                                  return [createLabourDraftRow()];
                                }
                                return prev.filter((item) => item.key !== row.key);
                              })
                            }
                            style={{ marginBottom: 2 }}
                          >
                            Remove
                          </SecondaryButton>
                        </div>
                      );
                    })}
                  </div>
                  <div
                    style={{
                      display: "flex",
                      gap: 10,
                      marginTop: 18,
                      flexWrap: "wrap",
                    }}
                  >
                    <SecondaryButton
                      type="button"
                      onClick={() =>
                        setLabourDraftRows((prev) => [
                          ...prev,
                          createLabourDraftRow(),
                        ])
                      }
                    >
                      + Add another labour
                    </SecondaryButton>
                    <PrimaryButton disabled={savingLabourComponent}>
                      {savingLabourComponent
                        ? "Saving…"
                        : labourDraftRows.filter(
                              (row) =>
                                row.LabourId && row.LabourComponent !== "",
                            ).length > 1
                          ? "Save all components"
                          : "Save component"}
                    </PrimaryButton>
                  </div>
                </>
              )}
            </FormShell>
          </div>
        </>
      )}
    </Card>
  );
}

const MACHINERY_COMPONENT_DESC_MAX = 100;

function formatMachineryLabel(machinery) {
  if (!machinery) return "";
  const code = String(machinery.ItemCode || "").trim();
  const description = String(machinery.MachineryDescription || "").trim();
  if (code && description) return `${code} ${description}`;
  return code || description || String(machinery.MachineryId || "");
}

function machineryMatchesPickerSearch(machinery, search) {
  const query = String(search || "").trim().toLowerCase();
  if (!query) return true;
  const code = String(machinery?.ItemCode || "").toLowerCase();
  if (code.includes(query)) return true;
  const description = String(
    machinery?.MachineryDescription || "",
  ).toLowerCase();
  return description.includes(query);
}

function createMachineryDraftRow() {
  return {
    key: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    MachineryId: "",
    Description: "",
    MachineryComponent: "",
    UnitId: "",
  };
}

function MachineryComponentsPanel({
  apiBase,
  userId,
  itemId,
  regionId,
  regionIds,
  canEdit,
  inputStyle,
  detailEntry = false,
}) {
  const [machineryMasterList, setMachineryMasterList] = useState([]);
  const [machineryPickerSearch, setMachineryPickerSearch] = useState("");
  const [machineryComponentList, setMachineryComponentList] = useState([]);
  const [loadingMachineryComponents, setLoadingMachineryComponents] =
    useState(false);
  const [machineryDraftRows, setMachineryDraftRows] = useState([
    createMachineryDraftRow(),
  ]);
  const [editingMachineryComponentId, setEditingMachineryComponentId] =
    useState(null);
  const [machineryComponentForm, setMachineryComponentForm] = useState({
    MachineryId: "",
    Description: "",
    MachineryComponent: "",
    UnitId: "",
  });
  const [savingMachineryComponent, setSavingMachineryComponent] =
    useState(false);
  const [machineryMessage, setMachineryMessage] = useState("");
  const [detailMachineryId, setDetailMachineryId] = useState("");
  const [detailLines, setDetailLines] = useState([createDetailLine()]);

  useEffect(() => {
    const catalogRegionId =
      regionIds !== undefined && regionIds !== null ? regionIds : regionId;
    if (!catalogRegionId) {
      setMachineryMasterList([]);
      return undefined;
    }
    let cancelled = false;
    axios
      .get(`${apiBase}/api/master-machineries`, {
        params: {
          regionId: catalogRegionId,
          ...(userId ? { userId } : {}),
        },
      })
      .then((res) => {
        if (!cancelled) {
          setMachineryMasterList(Array.isArray(res.data) ? res.data : []);
        }
      })
      .catch(() => {
        if (!cancelled) setMachineryMasterList([]);
      });
    return () => {
      cancelled = true;
    };
  }, [apiBase, regionId, regionIds, userId]);

  const loadMachineryComponents = async (nextItemId) => {
    if (!nextItemId) {
      setMachineryComponentList([]);
      return;
    }
    setLoadingMachineryComponents(true);
    try {
      const res = await axios.get(`${apiBase}/api/machinery-components`, {
        params: { itemId: nextItemId },
      });
      setMachineryComponentList(
        Array.isArray(res.data?.data) ? res.data.data : [],
      );
    } catch (err) {
      setMachineryComponentList([]);
      setMachineryMessage(
        `Failed to load machinery components: ${err.response?.data?.message || err.message}`,
      );
    } finally {
      setLoadingMachineryComponents(false);
    }
  };

  useEffect(() => {
    setMachineryPickerSearch("");
    setEditingMachineryComponentId(null);
    setMachineryComponentForm({
      MachineryId: "",
      Description: "",
      MachineryComponent: "",
      UnitId: "",
    });
    setMachineryDraftRows([createMachineryDraftRow()]);
    setDetailMachineryId("");
    setDetailLines([createDetailLine()]);
    setMachineryMessage("");
    loadMachineryComponents(itemId);
  }, [itemId]);

  const onMachineryFormChange = (e) => {
    const { name, value } = e.target;
    setMachineryComponentForm((prev) => {
      if (name === "MachineryId") {
        const machinery = machineryMasterList.find(
          (row) => Number(row.MachineryId) === Number(value),
        );
        return {
          ...prev,
          MachineryId: value,
          UnitId: machinery?.UnitId ? String(machinery.UnitId) : "",
        };
      }
      return { ...prev, [name]: value };
    });
  };

  const onMachineryDraftChange = (rowKey, name, value) => {
    setMachineryDraftRows((prev) =>
      prev.map((row) => {
        if (row.key !== rowKey) return row;
        if (name === "MachineryId") {
          const machinery = machineryMasterList.find(
            (item) => Number(item.MachineryId) === Number(value),
          );
          return {
            ...row,
            MachineryId: value,
            UnitId: machinery?.UnitId ? String(machinery.UnitId) : "",
          };
        }
        return { ...row, [name]: value };
      }),
    );
  };

  const resetMachineryEdit = () => {
    setEditingMachineryComponentId(null);
    setMachineryComponentForm({
      MachineryId: "",
      Description: "",
      MachineryComponent: "",
      UnitId: "",
    });
    setMachineryDraftRows([createMachineryDraftRow()]);
    setDetailMachineryId("");
    setDetailLines([createDetailLine()]);
    setMachineryPickerSearch("");
  };

  const startMachineryEdit = async (row) => {
    if (detailEntry) {
      setEditingMachineryComponentId(row.MachineryComponentId);
      setDetailMachineryId(String(row.MachineryId || ""));
      setMachineryMessage("");
      try {
        const res = await axios.get(
          `${apiBase}/api/machinery-components/${row.MachineryComponentId}/details`,
          { params: { userId } },
        );
        setDetailMachineryId(
          String(res.data?.MachineryId || row.MachineryId || ""),
        );
        setDetailLines(mapLoadedDetailLines(res.data?.lines));
      } catch (err) {
        setMachineryMessage(
          `Failed to load detail lines: ${err.response?.data?.message || err.message}`,
        );
      }
      return;
    }
    const machinery = machineryMasterList.find(
      (item) => Number(item.MachineryId) === Number(row.MachineryId),
    );
    setEditingMachineryComponentId(row.MachineryComponentId);
    setMachineryComponentForm({
      MachineryId: String(row.MachineryId || ""),
      Description: row.Description == null ? "" : String(row.Description),
      MachineryComponent:
        row.MachineryComponent === null ||
        row.MachineryComponent === undefined
          ? ""
          : String(row.MachineryComponent),
      UnitId: machinery?.UnitId
        ? String(machinery.UnitId)
        : String(row.UnitId || ""),
    });
  };

  const removeMachineryComponent = async (row) => {
    if (!canEdit) {
      setMachineryMessage(
        "Only SuperAdmin or OrgAdmin can manage machinery components.",
      );
      return;
    }
    const label = formatMachineryLabel(row) || row.MachineryId;
    if (!window.confirm(`Remove machinery component ${label}?`)) return;
    try {
      await axios.delete(
        `${apiBase}/api/machinery-components/${row.MachineryComponentId}`,
        { params: { userId } },
      );
      if (
        Number(editingMachineryComponentId) === Number(row.MachineryComponentId)
      ) {
        resetMachineryEdit();
      }
      setMachineryMessage("Machinery component removed.");
      await loadMachineryComponents(itemId);
    } catch (err) {
      setMachineryMessage(
        `Machinery component remove failed: ${err.response?.data?.message || err.message}`,
      );
    }
  };

  const onMachinerySubmit = async (e) => {
    e.preventDefault();
    if (!canEdit) {
      setMachineryMessage("Only SuperAdmin or OrgAdmin can manage machinery components.");
      return;
    }
    if (!itemId) {
      alert("Please select an item from the list first.");
      return;
    }

    if (detailEntry) {
      if (!detailMachineryId) {
        alert("Select a machinery.");
        return;
      }
      const selected = machineryMasterList.find(
        (row) => Number(row.MachineryId) === Number(detailMachineryId),
      );
      if (!selected?.UnitId && !String(selected?.UnitShortName || "").trim()) {
        alert("Selected machinery has no Unit. Choose another machinery.");
        return;
      }
      const validated = validateExtraItemLines(detailLines);
      if (validated.error) {
        alert(validated.error);
        return;
      }
      if (
        !window.confirm(
          editingMachineryComponentId
            ? "Update this machinery component?"
            : "Save this machinery component?",
        )
      ) {
        return;
      }
      setSavingMachineryComponent(true);
      setMachineryMessage("");
      try {
        const payload = {
          userId,
          ItemId: itemId,
          MachineryId: detailMachineryId,
          lines: validated.lines,
        };
        if (editingMachineryComponentId) {
          await axios.put(
            `${apiBase}/api/extra-item-ra/machinery-components/${editingMachineryComponentId}`,
            payload,
          );
          setMachineryMessage("Machinery component updated.");
        } else {
          await axios.post(
            `${apiBase}/api/extra-item-ra/machinery-components`,
            payload,
          );
          setMachineryMessage("Machinery component saved.");
        }
        resetMachineryEdit();
        await loadMachineryComponents(itemId);
      } catch (err) {
        setMachineryMessage(
          `Machinery component save failed: ${err.response?.data?.message || err.message}`,
        );
      } finally {
        setSavingMachineryComponent(false);
      }
      return;
    }

    if (editingMachineryComponentId) {
      if (
        !machineryComponentForm.MachineryId ||
        machineryComponentForm.MachineryComponent === ""
      ) {
        alert("Machinery and Machinery Component are required.");
        return;
      }
      if (!machineryComponentForm.UnitId) {
        alert("Selected machinery has no Unit. Choose another machinery.");
        return;
      }
      if (
        String(machineryComponentForm.Description || "").length >
        MACHINERY_COMPONENT_DESC_MAX
      ) {
        alert(
          `Description must be at most ${MACHINERY_COMPONENT_DESC_MAX} characters.`,
        );
        return;
      }
      if (!window.confirm("Update this machinery component?")) return;
      setSavingMachineryComponent(true);
      setMachineryMessage("");
      try {
        await axios.put(
          `${apiBase}/api/machinery-components/${editingMachineryComponentId}`,
          {
            userId,
            ItemId: itemId,
            MachineryId: machineryComponentForm.MachineryId,
            Description: String(
              machineryComponentForm.Description || "",
            ).trim(),
            MachineryComponent: machineryComponentForm.MachineryComponent,
          },
        );
        setMachineryMessage("Machinery component updated.");
        resetMachineryEdit();
        await loadMachineryComponents(itemId);
      } catch (err) {
        setMachineryMessage(
          `Machinery component save failed: ${err.response?.data?.message || err.message}`,
        );
      } finally {
        setSavingMachineryComponent(false);
      }
      return;
    }

    const validRows = machineryDraftRows.filter(
      (row) => row.MachineryId && row.MachineryComponent !== "",
    );
    if (!validRows.length) {
      alert("Add at least one machinery with a component value.");
      return;
    }
    if (validRows.find((row) => !row.UnitId)) {
      alert(
        "One or more selected machinery rows have no Unit. Choose another machinery.",
      );
      return;
    }
    if (
      validRows.find(
        (row) =>
          String(row.Description || "").length > MACHINERY_COMPONENT_DESC_MAX,
      )
    ) {
      alert(
        `Description must be at most ${MACHINERY_COMPONENT_DESC_MAX} characters.`,
      );
      return;
    }
    if (
      !window.confirm(
        validRows.length === 1
          ? "Save this machinery component?"
          : `Save ${validRows.length} machinery components?`,
      )
    ) {
      return;
    }

    setSavingMachineryComponent(true);
    setMachineryMessage("");
    try {
      const res = await axios.post(
        `${apiBase}/api/machinery-components/batch`,
        {
          userId,
          ItemId: itemId,
          rows: validRows.map((row) => ({
            MachineryId: row.MachineryId,
            Description: String(row.Description || "").trim(),
            MachineryComponent: row.MachineryComponent,
          })),
        },
      );
      const count = res.data?.count || validRows.length;
      setMachineryMessage(
        count === 1
          ? "Machinery component saved."
          : `${count} machinery components saved.`,
      );
      setMachineryDraftRows([createMachineryDraftRow()]);
      await loadMachineryComponents(itemId);
    } catch (err) {
      setMachineryMessage(
        `Machinery component save failed: ${err.response?.data?.message || err.message}`,
      );
    } finally {
      setSavingMachineryComponent(false);
    }
  };

  const readonlyInputStyle = {
    ...inputStyle,
    background: "#EEF1F4",
    color: theme.colors.inkSoft,
    cursor: "not-allowed",
  };

  return (
    <Card
      eyebrow="MasterRAComponent"
      title={
        editingMachineryComponentId
          ? `Edit machinery component #${editingMachineryComponentId}`
          : "Enter Machinery Components"
      }
      subtitle="Select the Machinery from Machinery List by searching on Item Code or Text"
    >
      {!itemId ? (
        <div style={{ color: theme.colors.inkSoft, fontSize: 14 }}>
          Select an item from the list to manage its machinery components.
        </div>
      ) : (
        <>
          {machineryMessage && (
            <div
              style={{
                fontSize: 13,
                marginBottom: 12,
                color: machineryMessage.toLowerCase().includes("fail")
                  ? "#C6362C"
                  : "#2A7D4F",
              }}
            >
              {machineryMessage}
            </div>
          )}
          <div
            style={{
              overflowX: "auto",
              border: `1px solid ${theme.colors.line}`,
              borderRadius: 10,
            }}
          >
            <table className="wrms-table">
              <thead>
                <tr>
                  <th>Sr.No.</th>
                  <th>Machinery</th>
                  <th>Description</th>
                  <th>Machinery Component</th>
                  <th>Unit</th>
                  <th>Machinery Rate</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {loadingMachineryComponents ? (
                  <EmptyRow colSpan={7}>Loading…</EmptyRow>
                ) : machineryComponentList.length ? (
                  machineryComponentList.map((row, index) => (
                    <tr key={row.MachineryComponentId}>
                      <td style={{ fontFamily: theme.font.mono }}>
                        {index + 1}
                      </td>
                      <td>
                        {formatMachineryLabel(row) || row.MachineryId}
                      </td>
                      <td>{row.Description || ""}</td>
                      <td style={{ fontFamily: theme.font.mono }}>
                        {row.MachineryComponent}
                      </td>
                      <td>{row.UnitShortName || row.UnitId}</td>
                      <td style={{ fontFamily: theme.font.mono }}>
                        {formatRupees(row.MachineryRate)}
                      </td>
                      <td>
                        <div style={{ display: "flex", gap: 4 }}>
                          <GhostIconButton
                            tone={theme.colors.accent}
                            onClick={() => startMachineryEdit(row)}
                          >
                            ✎ Edit
                          </GhostIconButton>
                          <GhostIconButton
                            tone={theme.colors.red}
                            onClick={() => removeMachineryComponent(row)}
                          >
                            Remove
                          </GhostIconButton>
                        </div>
                      </td>
                    </tr>
                  ))
                ) : (
                  <EmptyRow colSpan={7}>
                    No machinery components for this item — add one below.
                  </EmptyRow>
                )}
              </tbody>
            </table>
          </div>

          <div style={{ marginTop: 18 }}>
            <FormShell
              onSubmit={onMachinerySubmit}
              style={detailEntry ? extraItemFormShellStyle : undefined}
            >
              {detailEntry ? (
                <ExtraItemDetailEntry
                  tone="machinery"
                  inputStyle={inputStyle}
                  readonlyInputStyle={readonlyInputStyle}
                  search={machineryPickerSearch}
                  onSearchChange={setMachineryPickerSearch}
                  searchPlaceholder="Type Item Code or text to filter Machinery"
                  selectLabel="Machinery"
                  selectValue={detailMachineryId}
                  selectPlaceholder="Select Machinery"
                  options={machineryMasterList
                    .filter(
                      (row) =>
                        Number(row.MachineryId) === Number(detailMachineryId) ||
                        machineryMatchesPickerSearch(row, machineryPickerSearch),
                    )
                    .map((row) => ({
                      id: row.MachineryId,
                      label: formatMachineryLabel(row),
                      description: row.MachineryDescription,
                      unit: row.UnitShortName || "",
                      disabled: !String(row.UnitShortName || "").trim(),
                    }))}
                  onSelect={setDetailMachineryId}
                  lines={detailLines}
                  setLines={setDetailLines}
                  unitName={
                    machineryMasterList.find(
                      (row) =>
                        Number(row.MachineryId) === Number(detailMachineryId),
                    )?.UnitShortName || ""
                  }
                  unitPlaceholder="Machinery unit"
                  saving={savingMachineryComponent}
                  editing={Boolean(editingMachineryComponentId)}
                  onCancel={resetMachineryEdit}
                />
              ) : editingMachineryComponentId ? (
                <>
                  <div style={{ marginBottom: 14 }}>
                    <Field label="Search Text or Item Code">
                      <input
                        type="text"
                        value={machineryPickerSearch}
                        onChange={(e) =>
                          setMachineryPickerSearch(e.target.value)
                        }
                        placeholder="Type Item Code or text to filter Machinery"
                        onKeyDown={(e) => {
                          if (e.key === "Enter") e.preventDefault();
                        }}
                        style={inputStyle}
                      />
                    </Field>
                  </div>
                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns: "minmax(0, 2fr) minmax(0, 2fr) minmax(0, 0.9fr) minmax(0, 0.9fr) minmax(0, 0.9fr)",
                      gap: 14,
                    }}
                  >
                    <Field label="Machinery" required>
                      <select
                        name="MachineryId"
                        value={machineryComponentForm.MachineryId}
                        onChange={onMachineryFormChange}
                        required
                        style={inputStyle}
                      >
                        <option value="">Select Machinery</option>
                        {machineryMasterList
                          .filter(
                            (row) =>
                              Number(row.MachineryId) ===
                                Number(
                                  machineryComponentForm.MachineryId,
                                ) ||
                              machineryMatchesPickerSearch(
                                row,
                                machineryPickerSearch,
                              ),
                          )
                          .map((row) => (
                            <option
                              key={row.MachineryId}
                              value={row.MachineryId}
                            >
                              {formatMachineryLabel(row)}
                            </option>
                          ))}
                      </select>
                    </Field>
                    <Field label="Description">
                      <input
                        name="Description"
                        value={machineryComponentForm.Description}
                        maxLength={MACHINERY_COMPONENT_DESC_MAX}
                        onChange={onMachineryFormChange}
                        style={inputStyle}
                      />
                    </Field>
                    <Field label="Machinery Component" required>
                      <input
                        name="MachineryComponent"
                        type="number"
                        step="any"
                        value={machineryComponentForm.MachineryComponent}
                        onChange={onMachineryFormChange}
                        required
                        style={inputStyle}
                      />
                    </Field>
                    <Field label="Unit">
                      <input
                        value={
                          machineryMasterList.find(
                            (row) =>
                              Number(row.MachineryId) ===
                              Number(machineryComponentForm.MachineryId),
                          )?.UnitShortName || ""
                        }
                        disabled
                        readOnly
                        style={readonlyInputStyle}
                      />
                    </Field>
                    <Field label="Machinery Rate">
                      <input
                        value={formatRupees(
                          machineryMasterList.find(
                            (row) =>
                              Number(row.MachineryId) ===
                              Number(machineryComponentForm.MachineryId),
                          )?.MachineryRate,
                        )}
                        disabled
                        readOnly
                        style={readonlyInputStyle}
                      />
                    </Field>
                  </div>
                  <div style={{ display: "flex", gap: 10, marginTop: 18 }}>
                    <PrimaryButton disabled={savingMachineryComponent}>
                      {savingMachineryComponent
                        ? "Saving…"
                        : "Update component"}
                    </PrimaryButton>
                    <SecondaryButton
                      type="button"
                      onClick={resetMachineryEdit}
                    >
                      Cancel edit
                    </SecondaryButton>
                  </div>
                </>
              ) : (
                <>
                  <div
                    style={{
                      fontSize: 13,
                      fontWeight: 600,
                      marginBottom: 10,
                      color: theme.colors.ink,
                    }}
                  >
                    Add components (one or more)
                  </div>
                  <div style={{ marginBottom: 12 }}>
                    <Field label="Search Text or Item Code">
                      <input
                        type="text"
                        value={machineryPickerSearch}
                        onChange={(e) =>
                          setMachineryPickerSearch(e.target.value)
                        }
                        placeholder="Type Item Code or text to filter Machinery"
                        onKeyDown={(e) => {
                          if (e.key === "Enter") e.preventDefault();
                        }}
                        style={inputStyle}
                      />
                    </Field>
                  </div>
                  <div style={{ display: "grid", gap: 12 }}>
                    {machineryDraftRows.map((row, index) => {
                      const selectedMachinery = machineryMasterList.find(
                        (item) =>
                          Number(item.MachineryId) ===
                          Number(row.MachineryId),
                      );
                      return (
                        <div
                          key={row.key}
                          style={{
                            display: "grid",
                            gridTemplateColumns:
                              "minmax(0, 2fr) minmax(0, 2fr) minmax(0, 0.9fr) minmax(0, 0.9fr) minmax(0, 0.9fr) auto",
                            gap: 12,
                            alignItems: "end",
                            padding: 12,
                            border: `1px solid ${theme.colors.line}`,
                            borderRadius: 8,
                            background: "#fff",
                          }}
                        >
                          <Field label={`Machinery ${index + 1}`} required>
                            <select
                              value={row.MachineryId}
                              onChange={(e) =>
                                onMachineryDraftChange(
                                  row.key,
                                  "MachineryId",
                                  e.target.value,
                                )
                              }
                              style={inputStyle}
                            >
                              <option value="">Select Machinery</option>
                              {machineryMasterList
                                .filter(
                                  (item) =>
                                    Number(item.MachineryId) ===
                                      Number(row.MachineryId) ||
                                    machineryMatchesPickerSearch(
                                      item,
                                      machineryPickerSearch,
                                    ),
                                )
                                .map((item) => (
                                  <option
                                    key={item.MachineryId}
                                    value={item.MachineryId}
                                  >
                                    {formatMachineryLabel(item)}
                                  </option>
                                ))}
                            </select>
                          </Field>
                          <Field label="Description">
                            <input
                              value={row.Description}
                              maxLength={MACHINERY_COMPONENT_DESC_MAX}
                              onChange={(e) =>
                                onMachineryDraftChange(
                                  row.key,
                                  "Description",
                                  e.target.value,
                                )
                              }
                              style={inputStyle}
                            />
                          </Field>
                          <Field label="Machinery Component" required>
                            <input
                              type="number"
                              step="any"
                              value={row.MachineryComponent}
                              onChange={(e) =>
                                onMachineryDraftChange(
                                  row.key,
                                  "MachineryComponent",
                                  e.target.value,
                                )
                              }
                              style={inputStyle}
                            />
                          </Field>
                          <Field label="Unit">
                            <input
                              value={selectedMachinery?.UnitShortName || ""}
                              disabled
                              readOnly
                              placeholder="From selected machinery"
                              style={readonlyInputStyle}
                            />
                          </Field>
                          <Field label="Machinery Rate">
                            <input
                              value={formatRupees(
                                selectedMachinery?.MachineryRate,
                              )}
                              disabled
                              readOnly
                              placeholder="From selected machinery"
                              style={readonlyInputStyle}
                            />
                          </Field>
                          <SecondaryButton
                            type="button"
                            onClick={() =>
                              setMachineryDraftRows((prev) => {
                                if (prev.length <= 1) {
                                  return [createMachineryDraftRow()];
                                }
                                return prev.filter(
                                  (item) => item.key !== row.key,
                                );
                              })
                            }
                            style={{ marginBottom: 2 }}
                          >
                            Remove
                          </SecondaryButton>
                        </div>
                      );
                    })}
                  </div>
                  <div
                    style={{
                      display: "flex",
                      gap: 10,
                      marginTop: 18,
                      flexWrap: "wrap",
                    }}
                  >
                    <SecondaryButton
                      type="button"
                      onClick={() =>
                        setMachineryDraftRows((prev) => [
                          ...prev,
                          createMachineryDraftRow(),
                        ])
                      }
                    >
                      + Add another machinery
                    </SecondaryButton>
                    <PrimaryButton disabled={savingMachineryComponent}>
                      {savingMachineryComponent
                        ? "Saving…"
                        : machineryDraftRows.filter(
                              (row) =>
                                row.MachineryId &&
                                row.MachineryComponent !== "",
                            ).length > 1
                          ? "Save all components"
                          : "Save component"}
                    </PrimaryButton>
                  </div>
                </>
              )}
            </FormShell>
          </div>
        </>
      )}
    </Card>
  );
}

const RA_PARAMETER_FIELDS = [
  { key: "RAQuantity", label: "R A Quantity", defaultValue: "0" },
  { key: "Scaffolding", label: "Scaffolding", defaultValue: "0" },
  { key: "Sundries", label: "Sundries", defaultValue: "0" },
  { key: "WaterCharges", label: "Water Charges", defaultValue: "0" },
  { key: "QCCharges", label: "Q C Charges", defaultValue: "0" },
  { key: "Formwork", label: "Formwork", defaultValue: "0" },
  { key: "LabourAmenities", label: "Labour Amenities", defaultValue: "0" },
  { key: "LabourCess", label: "Labour Cess", defaultValue: "1" },
  { key: "CPOHCharges", label: "CP & OH Charges", defaultValue: "15" },
  { key: "WCharges", label: "W Charges", defaultValue: "1" },
  { key: "GSTCharges", label: "GST Charges", defaultValue: "18" },
];

const RA_PARAMETERS_DISABLED_FOR_CPWD = new Set([
  "Scaffolding",
  "Sundries",
  "WaterCharges",
  "QCCharges",
  "Formwork",
  "LabourAmenities",
]);

function isCpwdRateAnalysisLogic(regionId, raLogic) {
  if (Number(regionId) === 2) return true;
  return String(raLogic || "").trim().toUpperCase() === "CPWD";
}

function createRAParameterForm() {
  const form = {};
  RA_PARAMETER_FIELDS.forEach((field) => {
    form[field.key] = field.defaultValue;
  });
  form.Reference = "";
  return form;
}

function RateAnalysisParametersPanel({
  apiBase,
  userId,
  itemId,
  regionId,
  raLogic,
  canEdit,
  inputStyle,
  onCompletedRate,
}) {
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(createRAParameterForm);
  const [unitName, setUnitName] = useState("");
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [message, setMessage] = useState("");
  const [exists, setExists] = useState(false);
  const otherParameterFields = RA_PARAMETER_FIELDS.filter(
    (field) => field.key !== "RAQuantity",
  );
  const cpwdLogic = isCpwdRateAnalysisLogic(regionId, raLogic);

  const loadParameters = async (nextItemId) => {
    if (!nextItemId) {
      setForm(createRAParameterForm());
      setUnitName("");
      setExists(false);
      return;
    }
    setLoading(true);
    try {
      const res = await axios.get(`${apiBase}/api/ra-parameters`, {
        params: { itemId: nextItemId },
      });
      const data = res.data?.data || {};
      const nextForm = createRAParameterForm();
      RA_PARAMETER_FIELDS.forEach((field) => {
        const value = data[field.key];
        nextForm[field.key] =
          value === null || value === undefined || value === ""
            ? field.defaultValue
            : String(value);
      });
      nextForm.Reference = data.Reference == null ? "" : String(data.Reference);
      setForm(nextForm);
      setUnitName(data.UnitName ? String(data.UnitName) : "");
      setExists(Boolean(res.data?.exists));
    } catch (err) {
      setForm(createRAParameterForm());
      setUnitName("");
      setExists(false);
      setMessage(
        `Failed to load rate analysis parameters: ${err.response?.data?.message || err.message}`,
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    setMessage("");
    if (!itemId) {
      setOpen(false);
      setForm(createRAParameterForm());
      setUnitName("");
      setExists(false);
      return;
    }
    if (open) {
      loadParameters(itemId);
    }
  }, [itemId]);

  const openScreen = () => {
    if (!itemId) {
      alert("Please select an item from the list first.");
      return;
    }
    setMessage("");
    setOpen(true);
    loadParameters(itemId);
  };

  const onFormChange = (e) => {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
  };

  const onSubmit = async (e) => {
    e.preventDefault();
    if (!canEdit) {
      setMessage("Only SuperAdmin or OrgAdmin can save rate analysis parameters.");
      return;
    }
    if (!itemId) {
      alert("Please select an item from the list first.");
      return;
    }
    for (const field of RA_PARAMETER_FIELDS) {
      const raw = form[field.key];
      if (raw === "" || raw === null || raw === undefined) continue;
      if (Number.isNaN(Number(raw))) {
        alert(`${field.label} must be a number.`);
        return;
      }
    }
    if (
      !window.confirm(
        exists
          ? "Update rate analysis parameters for this item?"
          : "Save rate analysis parameters for this item?",
      )
    ) {
      return;
    }
    setSaving(true);
    setMessage("");
    try {
      const payload = {
        userId,
        ItemId: itemId,
        Reference: String(form.Reference || "").trim(),
        RALogic: raLogic || undefined,
      };
      RA_PARAMETER_FIELDS.forEach((field) => {
        if (cpwdLogic && RA_PARAMETERS_DISABLED_FOR_CPWD.has(field.key)) {
          payload[field.key] = "0";
          return;
        }
        payload[field.key] =
          form[field.key] === "" ? field.defaultValue : form[field.key];
      });
      const saved = await axios.put(`${apiBase}/api/ra-parameters`, payload);
      const completedRate = saved.data?.completedRate;
      if (typeof onCompletedRate === "function") {
        onCompletedRate(itemId, completedRate);
      }
      const completedRateText = formatRupees(completedRate);
      setMessage(
        exists
          ? `Rate analysis parameters updated. Completed Rate ${completedRateText}.`
          : `Rate analysis parameters saved. Completed Rate ${completedRateText}.`,
      );
      await loadParameters(itemId);
    } catch (err) {
      setMessage(
        `Save failed: ${err.response?.data?.message || err.message}`,
      );
    } finally {
      setSaving(false);
    }
  };

  const generateRateAnalysisPdf = async () => {
    if (!itemId) {
      alert("Please select an item from the list first.");
      return;
    }
    if (!exists) {
      alert("Please save Rate Analysis Parameters first.");
      return;
    }
    setGenerating(true);
    setMessage("");
    try {
      const res = await axios.get(
        `${apiBase}/api/generate-item-rate-analysis-report`,
        {
          params: { itemId, userId },
          responseType: "blob",
        },
      );
      const disposition = res.headers["content-disposition"];
      let filename = `Item-${itemId}-RateAnalysis.pdf`;
      if (disposition) {
        const match = disposition.match(/filename="?([^"]+)"?/);
        if (match?.[1]) filename = match[1];
      }
      const blob = new Blob([res.data], { type: "application/pdf" });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
      setMessage("Rate analysis PDF generated.");
    } catch (err) {
      let nextMessage = "Failed to generate the Rate Analysis PDF.";
      if (err.response?.data instanceof Blob) {
        try {
          const text = await err.response.data.text();
          const data = JSON.parse(text);
          if (data?.message) nextMessage = data.message;
        } catch (_) {
          /* ignore */
        }
      } else if (err.response?.data?.message) {
        nextMessage = err.response.data.message;
      }
      setMessage(nextMessage);
      alert(nextMessage);
    } finally {
      setGenerating(false);
    }
  };

  return (
    <>
      <div style={{ marginBottom: open ? 12 : 24 }}>
        <PrimaryButton type="button" onClick={openScreen}>
          Rate Analysis Parameters
        </PrimaryButton>
      </div>
      {open && (
        <Card
          eyebrow="RAParameter"
          title="Enter Rate Analysis Parameters"
          subtitle={
            itemId
              ? `Parameters for selected item #${itemId}. Saved against MasterItem.ItemId.`
              : "Select an item to enter rate analysis parameters."
          }
        >
          {message && (
            <div
              style={{
                fontSize: 13,
                marginBottom: 12,
                color: message.toLowerCase().includes("fail")
                  ? "#C6362C"
                  : "#2A7D4F",
              }}
            >
              {message}
            </div>
          )}
          {loading ? (
            <div style={{ color: theme.colors.inkSoft, fontSize: 14 }}>
              Loading…
            </div>
          ) : (
            <FormShell onSubmit={onSubmit}>
              <div style={{ display: "grid", gap: 12, maxWidth: 640 }}>
                <label
                  style={{
                    display: "grid",
                    gridTemplateColumns: "200px 1fr",
                    alignItems: "center",
                    gap: 12,
                  }}
                >
                  <span
                    style={{
                      fontSize: 12.5,
                      fontWeight: 600,
                      color: theme.colors.inkSoft,
                    }}
                  >
                    R A Quantity
                  </span>
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 10,
                    }}
                  >
                    <input
                      name="RAQuantity"
                      type="number"
                      step="any"
                      value={form.RAQuantity}
                      onChange={onFormChange}
                      style={{ ...inputStyle, width: "180px" }}
                    />
                    <span
                      style={{
                        fontSize: 13.5,
                        fontWeight: 600,
                        color: theme.colors.ink,
                        whiteSpace: "nowrap",
                      }}
                    >
                      {unitName || ""}
                    </span>
                  </div>
                </label>
                <label
                  style={{
                    display: "grid",
                    gridTemplateColumns: "200px 1fr",
                    alignItems: "center",
                    gap: 12,
                  }}
                >
                  <span
                    style={{
                      fontSize: 12.5,
                      fontWeight: 600,
                      color: theme.colors.inkSoft,
                    }}
                  >
                    Reference
                  </span>
                  <input
                    name="Reference"
                    type="text"
                    value={form.Reference}
                    onChange={onFormChange}
                    style={{ ...inputStyle, width: "70%" }}
                  />
                </label>
                {otherParameterFields.map((field) => {
                  const locked =
                    cpwdLogic &&
                    RA_PARAMETERS_DISABLED_FOR_CPWD.has(field.key);
                  return (
                  <label
                    key={field.key}
                    style={{
                      display: "grid",
                      gridTemplateColumns: "200px 1fr",
                      alignItems: "center",
                      gap: 12,
                      opacity: locked ? 0.55 : 1,
                    }}
                  >
                    <span
                      style={{
                        fontSize: 12.5,
                        fontWeight: 600,
                        color: theme.colors.inkSoft,
                      }}
                    >
                      {field.label}
                    </span>
                    <input
                      name={field.key}
                      type="number"
                      step="any"
                      value={locked ? "0" : form[field.key]}
                      onChange={onFormChange}
                      disabled={locked}
                      style={{
                        ...inputStyle,
                        width: "180px",
                        ...(locked
                          ? {
                              background: "#f4f1ea",
                              color: "#8a8478",
                              cursor: "not-allowed",
                            }
                          : {}),
                      }}
                    />
                  </label>
                  );
                })}
              </div>
              <div
                style={{
                  display: "flex",
                  gap: 10,
                  marginTop: 18,
                  flexWrap: "wrap",
                }}
              >
                <PrimaryButton disabled={saving || !canEdit}>
                  {saving
                    ? exists
                      ? "Updating…"
                      : "Saving…"
                    : exists
                      ? "Update Parameter"
                      : "Save Parameter"}
                </PrimaryButton>
                <SecondaryButton type="button" onClick={() => setOpen(false)}>
                  Close
                </SecondaryButton>
                <PrimaryButton
                  type="button"
                  disabled={generating || !exists}
                  onClick={generateRateAnalysisPdf}
                  title={
                    exists
                      ? "Generate Rate Analysis PDF"
                      : "Please save Rate Analysis Parameters first"
                  }
                >
                  {generating ? "Generating…" : "Generate Rate Analysis"}
                </PrimaryButton>
              </div>
            </FormShell>
          )}
        </Card>
      )}
    </>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// HomePage
// ─────────────────────────────────────────────────────────────────────────────

export default function HomePage() {
  const router = useRouter();
  const [currentUser, setCurrentUser] = useState(null);
  const [idleSecondsLeft, setIdleSecondsLeft] = useState(null);
  const markSessionActivityRef = useRef(() => {});
  const sessionExpiringRef = useRef(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [activeMaster, setActiveMaster] = useState("items");
  const [regionForm, setRegionForm] = useState(initialRegionForm);
  const [categoryForm, setCategoryForm] = useState(initialCategoryForm);
  const [regions, setRegions] = useState([]);
  const [estimationRegions, setEstimationRegions] = useState([]);
  const [raComponentRegions, setRaComponentRegions] = useState([]);
  const [ssrItemMasterRegionId, setSsrItemMasterRegionId] = useState("");
  const [ssrItemMasterCategoryId, setSsrItemMasterCategoryId] = useState("");
  const [ssrItemMasterSubCategoryId, setSsrItemMasterSubCategoryId] =
    useState("");
  const [ssrItemMasterCategories, setSsrItemMasterCategories] = useState([]);
  const [ssrItemMasterSubCategories, setSsrItemMasterSubCategories] =
    useState([]);
  const [ssrItemMasterRows, setSsrItemMasterRows] = useState([]);
  const [ssrItemMasterOriginal, setSsrItemMasterOriginal] = useState([]);
  const [ssrItemForm, setSsrItemForm] = useState(initialItemMasterForm);
  const [editingSsrItemId, setEditingSsrItemId] = useState(null);
  const [savingSsrItem, setSavingSsrItem] = useState(false);
  const [ssrItemList, setSsrItemList] = useState([]);
  const [loadingSsrItemList, setLoadingSsrItemList] = useState(false);
  const [ssrItemFormCategories, setSsrItemFormCategories] = useState([]);
  const [ssrItemFormSubCategories, setSsrItemFormSubCategories] = useState([]);
  const [ssrItemFilterRegionId, setSsrItemFilterRegionId] = useState("");
  const [ssrItemFilterYearId, setSsrItemFilterYearId] = useState("");
  const [ssrItemFilterCategoryId, setSsrItemFilterCategoryId] = useState("");
  const [ssrItemFilterSubCategoryId, setSsrItemFilterSubCategoryId] =
    useState("");
  const [ssrItemListYears, setSsrItemListYears] = useState([]);
  const [ssrItemListCategories, setSsrItemListCategories] = useState([]);
  const [ssrItemListSubCategories, setSsrItemListSubCategories] = useState([]);
  const [ssrItemDescriptionSearch, setSsrItemDescriptionSearch] = useState("");
  const ssrItemDescriptionQuery = ssrItemDescriptionSearch.trim().toLowerCase();
  const visibleSsrItemList = ssrItemDescriptionQuery
    ? ssrItemList.filter((row) =>
        String(row.ItemDescription || "")
          .toLowerCase()
          .includes(ssrItemDescriptionQuery),
      )
    : ssrItemList;
  const [loadingSsrItemMaster, setLoadingSsrItemMaster] = useState(false);
  const [savingSsrItemMaster, setSavingSsrItemMaster] = useState(false);
  const [categories, setCategories] = useState([]);
  const [loadingRegions, setLoadingRegions] = useState(false);
  const [loadingCategories, setLoadingCategories] = useState(false);
  const [savingRegion, setSavingRegion] = useState(false);
  const [savingCategory, setSavingCategory] = useState(false);
  const [editingRegionId, setEditingRegionId] = useState(null);
  const [editingCategoryId, setEditingCategoryId] = useState(null);
  const [categoryListRegionId, setCategoryListRegionId] = useState("");
  const [subCategoryForm, setSubCategoryForm] = useState(initialSubCategoryForm);
  const [subCategoryList, setSubCategoryList] = useState([]);
  const [loadingSubCategories, setLoadingSubCategories] = useState(false);
  const [savingSubCategory, setSavingSubCategory] = useState(false);
  const [editingSubCategoryId, setEditingSubCategoryId] = useState(null);
  const [subCategoryListRegionId, setSubCategoryListRegionId] = useState("");
  const [subCategoryListCategoryId, setSubCategoryListCategoryId] = useState("");
  const [unitForm, setUnitForm] = useState(initialUnitForm);
  const [unitList, setUnitList] = useState([]);
  const [loadingUnits, setLoadingUnits] = useState(false);
  const [savingUnit, setSavingUnit] = useState(false);
  const [editingUnitId, setEditingUnitId] = useState(null);
  const [officeDescription, setOfficeDescription] = useState("");
  const [officeList, setOfficeList] = useState([]);
  const [loadingOffices, setLoadingOffices] = useState(false);
  const [savingOffice, setSavingOffice] = useState(false);
  const [editingOfficeId, setEditingOfficeId] = useState(null);
  const [itemMasterForm, setItemMasterForm] = useState(initialItemMasterForm);
  const [itemMasterList, setItemMasterList] = useState([]);
  const [loadingItemMaster, setLoadingItemMaster] = useState(false);
  const [savingItemMaster, setSavingItemMaster] = useState(false);
  const [editingItemMasterId, setEditingItemMasterId] = useState(null);
  const [itemCodePreviewNonce, setItemCodePreviewNonce] = useState(0);
  const [itemMasterYears, setItemMasterYears] = useState([]);
  const [itemMasterCategories, setItemMasterCategories] = useState([]);
  const [itemMasterSubCategories, setItemMasterSubCategories] = useState([]);
  const [itemMasterFilterRegionId, setItemMasterFilterRegionId] = useState("");
  const [itemMasterFilterOrganizationId, setItemMasterFilterOrganizationId] =
    useState("");
  const [itemMasterFilterUserId, setItemMasterFilterUserId] = useState("");
  const [itemMasterFilterUsers, setItemMasterFilterUsers] = useState([]);
  const [itemMasterFilterYearId, setItemMasterFilterYearId] = useState("");
  const [itemMasterFilterCategoryId, setItemMasterFilterCategoryId] =
    useState("");
  const [itemMasterFilterSubCategoryId, setItemMasterFilterSubCategoryId] =
    useState("");
  const [itemMasterDescriptionSearch, setItemMasterDescriptionSearch] =
    useState("");
  const [itemMasterListSort, setItemMasterListSort] = useState("code");
  const [itemMasterListSortDir, setItemMasterListSortDir] = useState("asc");
  const itemMasterDescriptionQuery = itemMasterDescriptionSearch
    .trim()
    .toLowerCase();
  const visibleItemMasterList = (
    itemMasterDescriptionQuery
      ? itemMasterList.filter((row) =>
          String(row.ItemDescription || "")
            .toLowerCase()
            .includes(itemMasterDescriptionQuery),
        )
      : itemMasterList
  )
    .slice()
    .sort((a, b) =>
      compareItemListText(a, b, itemMasterListSort, itemMasterListSortDir),
    );
  const sortItemMasterListBy = (key) => {
    if (itemMasterListSort === key) {
      setItemMasterListSortDir((dir) => (dir === "asc" ? "desc" : "asc"));
      return;
    }
    setItemMasterListSort(key);
    setItemMasterListSortDir("asc");
  };
  const [itemMasterListYears, setItemMasterListYears] = useState([]);
  const [itemMasterListCategories, setItemMasterListCategories] = useState([]);
  const [itemMasterListSubCategories, setItemMasterListSubCategories] =
    useState([]);
  const [nonDsrMaterialForm, setNonDsrMaterialForm] = useState(
    initialNonDsrMaterialForm,
  );
  const [nonDsrMaterialList, setNonDsrMaterialList] = useState([]);
  const [loadingNonDsrMaterial, setLoadingNonDsrMaterial] = useState(false);
  const [savingNonDsrMaterial, setSavingNonDsrMaterial] = useState(false);
  const [editingNonDsrMaterialId, setEditingNonDsrMaterialId] = useState(null);
  const [nonDsrMaterialCodeNonce, setNonDsrMaterialCodeNonce] = useState(0);
  const [nonDsrMaterialYears, setNonDsrMaterialYears] = useState([]);
  const [nonDsrMaterialCategories, setNonDsrMaterialCategories] = useState([]);
  const [nonDsrMaterialSubCategories, setNonDsrMaterialSubCategories] =
    useState([]);
  const [nonDsrMaterialFilterRegionId, setNonDsrMaterialFilterRegionId] =
    useState("");
  const [nonDsrMaterialFilterYearId, setNonDsrMaterialFilterYearId] =
    useState("");
  const [nonDsrMaterialFilterCategoryId, setNonDsrMaterialFilterCategoryId] =
    useState("");
  const [
    nonDsrMaterialFilterSubCategoryId,
    setNonDsrMaterialFilterSubCategoryId,
  ] = useState("");
  const [
    nonDsrMaterialFilterOrganizationId,
    setNonDsrMaterialFilterOrganizationId,
  ] = useState("");
  const [nonDsrMaterialFilterUserId, setNonDsrMaterialFilterUserId] =
    useState("");
  const [nonDsrMaterialFilterUsers, setNonDsrMaterialFilterUsers] = useState(
    [],
  );
  const [nonDsrMaterialDescriptionSearch, setNonDsrMaterialDescriptionSearch] =
    useState("");
  const nonDsrMaterialDescriptionQuery = nonDsrMaterialDescriptionSearch
    .trim()
    .toLowerCase();
  const visibleNonDsrMaterials = nonDsrMaterialDescriptionQuery
    ? nonDsrMaterialList.filter((row) =>
        String(row.MaterialDescription || "")
          .toLowerCase()
          .includes(nonDsrMaterialDescriptionQuery),
      )
    : nonDsrMaterialList;
  const [nonDsrMaterialListYears, setNonDsrMaterialListYears] = useState([]);
  const [nonDsrMaterialListCategories, setNonDsrMaterialListCategories] =
    useState([]);
  const [
    nonDsrMaterialListSubCategories,
    setNonDsrMaterialListSubCategories,
  ] = useState([]);
  const [materialRegionId, setMaterialRegionId] = useState("");
  const [materialSsrYearId, setMaterialSsrYearId] = useState("");
  const [materialSsrYears, setMaterialSsrYears] = useState([]);
  const [materialCategoryId, setMaterialCategoryId] = useState("");
  const [materialSubCategoryId, setMaterialSubCategoryId] = useState("");
  const [materialCategories, setMaterialCategories] = useState([]);
  const [materialSubCategories, setMaterialSubCategories] = useState([]);
  const [materialItemList, setMaterialItemList] = useState([]);
  const [materialItemSearch, setMaterialItemSearch] = useState("");
  const [loadingMaterialItems, setLoadingMaterialItems] = useState(false);
  const [catalogHoverTip, setCatalogHoverTip] = useState(null);
  const [materialItemsViewed, setMaterialItemsViewed] = useState(false);
  const [materialRALogic, setMaterialRALogic] = useState("CPWD");
  const [selectedMaterialItemId, setSelectedMaterialItemId] = useState(null);
  const [selectedMaterialItemDescription, setSelectedMaterialItemDescription] =
    useState("");
  const [materialMasterList, setMaterialMasterList] = useState([]);
  const [materialPickerSearch, setMaterialPickerSearch] = useState("");
  const [materialPickerOpenIds, setMaterialPickerOpenIds] = useState(
    () => new Set(),
  );
  const [materialHoverUnit, setMaterialHoverUnit] = useState(null);
  const [itemCatalogPickerOpen, setItemCatalogPickerOpen] = useState(false);
  const [materialComponentList, setMaterialComponentList] = useState([]);
  const [loadingMaterialComponents, setLoadingMaterialComponents] =
    useState(false);
  const [materialComponentForm, setMaterialComponentForm] = useState(
    initialMaterialComponentForm,
  );
  const [materialDraftRows, setMaterialDraftRows] = useState([
    createMaterialDraftRow(),
  ]);
  const [editingMaterialComponentId, setEditingMaterialComponentId] =
    useState(null);
  const [materialDetailId, setMaterialDetailId] = useState("");
  const [materialDetailLines, setMaterialDetailLines] = useState([
    createDetailLine(),
  ]);
  const [savingMaterialComponent, setSavingMaterialComponent] = useState(false);
  const materialComponentSectionRef = useRef(null);
  const [message, setMessage] = useState("");

  const [itemRegion, setItemRegion] = useState("");
  const [itemSsrYearId, setItemSsrYearId] = useState("");
  const [ssrYears, setSsrYears] = useState([]);
  const [itemCategories, setItemCategories] = useState([]);
  const [itemCategoryId, setItemCategoryId] = useState("");
  const [subCategories, setSubCategories] = useState([]);
  const [subCategoryItemId, setSubCategoryItemId] = useState("");
  const [itemList, setItemList] = useState([]);
  const [estimationItemSearch, setEstimationItemSearch] = useState("");
  const [projects, setProjects] = useState([]);
  const [projectMasterList, setProjectMasterList] = useState([]);
  const [projectForm, setProjectForm] = useState(initialProjectForm);
  const [editingProjectId, setEditingProjectId] = useState(null);
  const [savingProject, setSavingProject] = useState(false);
  const [loadingProjects, setLoadingProjects] = useState(false);
  const [projectListOrgFilter, setProjectListOrgFilter] = useState("");
  const [projectFormOrgUsers, setProjectFormOrgUsers] = useState([]);
  const [orgUsers, setOrgUsers] = useState([]);
  const [organizations, setOrganizations] = useState([]);
  const [organizationForm, setOrganizationForm] = useState(
    initialOrganizationForm,
  );
  const [editingOrganizationId, setEditingOrganizationId] = useState(null);
  const [savingOrganization, setSavingOrganization] = useState(false);
  const [loadingOrganizations, setLoadingOrganizations] = useState(false);
  const [countries, setCountries] = useState([]);
  const [states, setStates] = useState([]);
  const [districts, setDistricts] = useState([]);
  const [masterUsers, setMasterUsers] = useState([]);
  const [userMasterForm, setUserMasterForm] = useState(initialUserMasterForm);
  const [editingUserMasterId, setEditingUserMasterId] = useState(null);
  const [savingUserMaster, setSavingUserMaster] = useState(false);
  const [loadingMasterUsers, setLoadingMasterUsers] = useState(false);
  const [userMasterListOrgFilter, setUserMasterListOrgFilter] = useState("");
  const [userCategories, setUserCategories] = useState([]);
  const [userDesignations, setUserDesignations] = useState([]);
  const [designationList, setDesignationList] = useState([]);
  const [designationForm, setDesignationForm] = useState(initialDesignationForm);
  const [editingDesignationId, setEditingDesignationId] = useState(null);
  const [savingDesignation, setSavingDesignation] = useState(false);
  const [loadingDesignations, setLoadingDesignations] = useState(false);
  const [branches, setBranches] = useState([]);
  const [subWorks, setSubWorks] = useState([]);
  const [selectedProjectId, setSelectedProjectId] = useState(0);
  const [selectedSubWorkId, setSelectedSubWorkId] = useState(0);
  const [estimationTab, setEstimationTab] = useState(0);
  const [loadingCheckedItems, setLoadingCheckedItems] = useState(false);
  const [selectedWorkId, setSelectedWorkId] = useState(0);
  const [selectedItems, setSelectedItems] = useState([]);
  const [checkedItemIds, setCheckedItemIds] = useState([]);
  const [checkedItemsList, setCheckedItemsList] = useState([]);
  const [checkedListDragId, setCheckedListDragId] = useState(null);
  const [reorderingCheckedList, setReorderingCheckedList] = useState(false);
  const [updateSelectedItems, setUpdateSelectedItems] = useState([]);
  const [subWorkListDragId, setSubWorkListDragId] = useState(null);
  const [reorderingSubWorks, setReorderingSubWorks] = useState(false);
  const [measurementGroupForm, setMeasurementGroupForm] = useState(
    initialMeasurementGroupForm,
  );
  const [measurementGroupList, setMeasurementGroupList] = useState([]);
  const [loadingMeasurementGroups, setLoadingMeasurementGroups] =
    useState(false);
  const [savingMeasurementGroup, setSavingMeasurementGroup] = useState(false);
  const [editingMeasurementGroupId, setEditingMeasurementGroupId] =
    useState(null);
  const [groupNameLocked, setGroupNameLocked] = useState(false);
  const [originalGroupName, setOriginalGroupName] = useState("");
  const [measurementGroupDragId, setMeasurementGroupDragId] = useState(null);
  const [reorderingMeasurementGroups, setReorderingMeasurementGroups] =
    useState(false);
  const [generateReportModalOpen, setGenerateReportModalOpen] = useState(false);
  const [exportExcelChoiceOpen, setExportExcelChoiceOpen] = useState(false);
  const [recapPrepOpen, setRecapPrepOpen] = useState(false);
  const [recapPrepLoading, setRecapPrepLoading] = useState(false);
  const [recapPrepSaving, setRecapPrepSaving] = useState(false);
  const [recapPrepRows, setRecapPrepRows] = useState([]);
  const [recapOptions, setRecapOptions] = useState([]);
  const [recapCharges, setRecapCharges] = useState([]);
  const [procedureOpen, setProcedureOpen] = useState(false);
  const [logicDocProcess, setLogicDocProcess] = useState("");
  const [logicDocMenu, setLogicDocMenu] = useState(null);
  const [generateReportType, setGenerateReportType] = useState("abstract");
  const [importCivilEstimateOpen, setImportCivilEstimateOpen] = useState(false);
  const [civilEstimateWorks, setCivilEstimateWorks] = useState([]);
  const [civilEstimateDb, setCivilEstimateDb] = useState(null);
  const [importEstimateNotice, setImportEstimateNotice] = useState(null);
  const [importEstimateProceeding, setImportEstimateProceeding] = useState(false);
  const [stampOpen, setStampOpen] = useState(false);
  const [stampDesignations, setStampDesignations] = useState([]);
  const [stampOffices, setStampOffices] = useState([]);
  const [stampDesignationId, setStampDesignationId] = useState("");
  const [stampOfficeId, setStampOfficeId] = useState("");
  const [stampSide, setStampSide] = useState("right");
  const [stampSaving, setStampSaving] = useState(false);
  const [deleteWorkOpen, setDeleteWorkOpen] = useState(false);
  const [deleteWorkOrgId, setDeleteWorkOrgId] = useState("");
  const [deleteWorkUserId, setDeleteWorkUserId] = useState("");
  const [deleteWorkUsers, setDeleteWorkUsers] = useState([]);
  const [deleteWorkList, setDeleteWorkList] = useState([]);
  const [loadingDeleteWorks, setLoadingDeleteWorks] = useState(false);
  const [purgingWorkId, setPurgingWorkId] = useState(0);
  const [importingCivilEstimate, setImportingCivilEstimate] = useState(false);
  const [estimatePanelOpen, setEstimatePanelOpen] = useState(false);
  const [measurementGroupsOpen, setMeasurementGroupsOpen] = useState(false);
  const [measurementGroupsReload, setMeasurementGroupsReload] = useState(0);
  const [loadingEstimate, setLoadingEstimate] = useState(false);
  const [estimateWorkName, setEstimateWorkName] = useState("");
  const [estimateRegions, setEstimateRegions] = useState([]);
  const [estimateLeadGroups, setEstimateLeadGroups] = useState([]);
  const [savingEstimateAdditions, setSavingEstimateAdditions] = useState(false);
  const [savingEstimateLeads, setSavingEstimateLeads] = useState(false);
  const [savingWorkMaterials, setSavingWorkMaterials] = useState(false);
  const [estimateAdditionsSaved, setEstimateAdditionsSaved] = useState(false);
  const [estimateLeadsSaved, setEstimateLeadsSaved] = useState(false);
  const [calculatingLeadKey, setCalculatingLeadKey] = useState("");
  const [printSsrRegionId, setPrintSsrRegionId] = useState("");
  const [printSsrYearId, setPrintSsrYearId] = useState("");
  const [printSsrYears, setPrintSsrYears] = useState([]);
  const [printSsrCategoryId, setPrintSsrCategoryId] = useState("");
  const [printSsrCategories, setPrintSsrCategories] = useState([]);
  const [printSsrSubCategoryId, setPrintSsrSubCategoryId] = useState("");
  const [printSsrSubCategories, setPrintSsrSubCategories] = useState([]);
  const [printSsrOrganizationId, setPrintSsrOrganizationId] = useState("");
  const [printingSsr, setPrintingSsr] = useState(false);
  const [userTrackOrgId, setUserTrackOrgId] = useState("");
  const [userTrackUserId, setUserTrackUserId] = useState("");
  const [userTrackUsers, setUserTrackUsers] = useState([]);
  const [userTrackRows, setUserTrackRows] = useState([]);
  const [userTrackOrgName, setUserTrackOrgName] = useState("");
  const [userTrackUserName, setUserTrackUserName] = useState("");
  const [loadingUserTrack, setLoadingUserTrack] = useState(false);

  // Which items in the Checked Items tab have their panel open (tied to checkbox)
  const [checkedForMeasurement, setCheckedForMeasurement] = useState(new Set());
  const todayLocalDate = () => {
    const d = new Date();
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, "0");
    const dd = String(d.getDate()).padStart(2, "0");
    return `${yyyy}-${mm}-${dd}`;
  };

  const initialWorkForm = {
    WorkName: "",
    ProjectId: "",
    Remarks: "",
    MarkForDeletion: false,
    CreationDate: todayLocalDate(),
  };

  const [workForm, setWorkForm] = useState(initialWorkForm);
  const [worksList, setWorksList] = useState([]);
  const [estimationWorksList, setEstimationWorksList] = useState([]);
  const [estimationFilterOrgId, setEstimationFilterOrgId] = useState("");
  const [estimationFilterUserId, setEstimationFilterUserId] = useState("");
  const [estimationFilterUsers, setEstimationFilterUsers] = useState([]);
  const [workMasterList, setWorkMasterList] = useState([]);
  const [loadingWorks, setLoadingWorks] = useState(false);
  const [savingWork, setSavingWork] = useState(false);
  const [editingWorkId, setEditingWorkId] = useState(null);
  const [workMasterFilterOrgId, setWorkMasterFilterOrgId] = useState("");
  const [workMasterFilterUserId, setWorkMasterFilterUserId] = useState("");
  const [workMasterUsers, setWorkMasterUsers] = useState([]);
  const [workMasterProjects, setWorkMasterProjects] = useState([]);
  const [deletingWork, setDeletingWork] = useState(false);

  const initialSubWorkForm = {
    WorkId: "",
    SubWorkName: "",
    Sequence: "",
    MarkForDeletion: false,
  };

  const [subWorkForm, setSubWorkForm] = useState(initialSubWorkForm);
  const [subWorksMasterList, setSubWorksMasterList] = useState([]);
  const [loadingSubWorksMaster, setLoadingSubWorksMaster] = useState(false);
  const [savingSubWork, setSavingSubWork] = useState(false);
  const [editingSubWorkId, setEditingSubWorkId] = useState(null);
  const [deletingSubWork, setDeletingSubWork] = useState(false);
  const [subWorkMasterFilterOrgId, setSubWorkMasterFilterOrgId] = useState("");
  const [subWorkMasterFilterUserId, setSubWorkMasterFilterUserId] =
    useState("");
  const [subWorkMasterUsers, setSubWorkMasterUsers] = useState([]);
  const [subWorkMasterWorks, setSubWorkMasterWorks] = useState([]);

  const sortByDOrderAsc = (items) =>
    [...items].sort((a, b) => {
      const aOrder =
        a.DOrder === null || a.DOrder === undefined || a.DOrder === ""
          ? Number.POSITIVE_INFINITY
          : Number(a.DOrder);
      const bOrder =
        b.DOrder === null || b.DOrder === undefined || b.DOrder === ""
          ? Number.POSITIVE_INFINITY
          : Number(b.DOrder);
      if (aOrder !== bOrder) return aOrder - bOrder;
      return String(a.SSRRegionName || a.SSRCategoryName || "").localeCompare(
        String(b.SSRRegionName || b.SSRCategoryName || ""),
      );
    });

  const loadRegions = async () => {
    setLoadingRegions(true);
    try {
      const res = await fetch(`${API_BASE}/api/ssr-regions`);
      const data = await res.json();
      setRegions(Array.isArray(data) ? sortByDOrderAsc(data) : []);
    } catch (error) {
      setMessage(`Region load failed: ${error.message}`);
    } finally {
      setLoadingRegions(false);
    }
  };

  /** Estimation Select Region — normal regions + conditional 3/4 by session org/user. */
  const loadEstimationRegions = async (user = currentUser) => {
    const sessionUser =
      user ||
      (() => {
        try {
          return JSON.parse(sessionStorage.getItem(SESSION_KEY) || "null");
        } catch (_) {
          return null;
        }
      })();
    if (!sessionUser?.UserId) {
      setEstimationRegions([]);
      return;
    }
    try {
      const res = await fetch(
        `${API_BASE}/api/estimation-regions?userId=${encodeURIComponent(sessionUser.UserId)}`,
      );
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.message || "Failed to load estimation regions.");
      }
      const list = Array.isArray(data?.data)
        ? data.data
        : Array.isArray(data)
          ? data
          : [];
      setEstimationRegions(sortByDOrderAsc(list));
      // Clear selection if current region is no longer available
      setItemRegion((prev) => {
        if (!prev) return prev;
        const stillThere = list.some(
          (r) => Number(r.SSRRegionId) === Number(prev),
        );
        return stillThere ? prev : "";
      });
    } catch (error) {
      console.error(error);
      setEstimationRegions([]);
      setMessage(`Estimation region load failed: ${error.message}`);
    }
  };

  const loadSsrItemMasterCategories = async (regionId) => {
    if (!regionId) {
      setSsrItemMasterCategories([]);
      return;
    }
    try {
      const res = await fetch(`${API_BASE}/api/ssr-categories/${regionId}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Failed to load categories.");
      setSsrItemMasterCategories(Array.isArray(data) ? data : []);
    } catch (error) {
      console.error(error);
      setSsrItemMasterCategories([]);
    }
  };

  const loadSsrItemMasterSubCategories = async (categoryId) => {
    if (!categoryId) {
      setSsrItemMasterSubCategories([]);
      return;
    }
    try {
      const res = await axios.get(
        `${API_BASE}/api/ssr-sub-categories/${categoryId}`,
      );
      const rows = Array.isArray(res.data?.data)
        ? res.data.data
        : Array.isArray(res.data)
          ? res.data
          : [];
      setSsrItemMasterSubCategories(rows);
    } catch (error) {
      console.error(error);
      setSsrItemMasterSubCategories([]);
    }
  };

  const loadSsrItemMaster = async () => {
    if (
      !ssrItemMasterRegionId ||
      !ssrItemMasterCategoryId ||
      !ssrItemMasterSubCategoryId
    ) {
      alert("Please select SSR Region, SSR Category, and SSR Sub Category.");
      return;
    }
    if (!currentUser?.UserId) return;
    setLoadingSsrItemMaster(true);
    try {
      const res = await axios.get(`${API_BASE}/api/ssr-item-master`, {
        params: {
          userId: currentUser.UserId,
          regionId: ssrItemMasterRegionId,
          categoryId: ssrItemMasterCategoryId,
          subCategoryId: ssrItemMasterSubCategoryId,
        },
      });
      const rows = (Array.isArray(res.data?.data) ? res.data.data : []).map(
        (row) => ({
          ...row,
          CompletedRate:
            row.CompletedRate === null || row.CompletedRate === undefined
              ? ""
              : String(row.CompletedRate),
          LabourRate:
            row.LabourRate === null || row.LabourRate === undefined
              ? ""
              : String(row.LabourRate),
        }),
      );
      setSsrItemMasterRows(rows);
      setSsrItemMasterOriginal(rows.map((row) => ({ ...row })));
    } catch (error) {
      console.error(error);
      setSsrItemMasterRows([]);
      setSsrItemMasterOriginal([]);
      alert(
        error.response?.data?.message ||
          error.message ||
          "Failed to load SSR items.",
      );
    } finally {
      setLoadingSsrItemMaster(false);
    }
  };

  const onSsrItemMasterRateChange = (itemId, field, value) => {
    setSsrItemMasterRows((prev) =>
      prev.map((row) =>
        Number(row.ItemId) === Number(itemId) ? { ...row, [field]: value } : row,
      ),
    );
  };

  const saveSsrItemMaster = async () => {
    const originalById = new Map(
      ssrItemMasterOriginal.map((row) => [Number(row.ItemId), row]),
    );
    const changed = ssrItemMasterRows.filter((row) => {
      const original = originalById.get(Number(row.ItemId));
      if (!original) return true;
      return (
        String(original.CompletedRate) !== String(row.CompletedRate) ||
        String(original.LabourRate) !== String(row.LabourRate)
      );
    });
    if (!changed.length) {
      alert("No rate changes to save.");
      return;
    }
    if (
      !window.confirm(`Save Completed Rate and Labour Rate for ${changed.length} item(s)?`)
    ) {
      return;
    }
    setSavingSsrItemMaster(true);
    try {
      const res = await axios.put(`${API_BASE}/api/ssr-item-master`, {
        userId: currentUser?.UserId,
        rows: changed.map((row) => ({
          ItemId: row.ItemId,
          CompletedRate: row.CompletedRate,
          LabourRate: row.LabourRate,
        })),
      });
      setSsrItemMasterOriginal(ssrItemMasterRows.map((row) => ({ ...row })));
      alert(res.data?.message || "SSR items updated.");
    } catch (error) {
      console.error(error);
      alert(
        error.response?.data?.message ||
          error.message ||
          "Failed to update SSR items.",
      );
    } finally {
      setSavingSsrItemMaster(false);
    }
  };

  const isSsrItemRegion = (regionId) => {
    const id = Number(regionId);
    return (
      id &&
      id !== ITEM_MASTER_ORG_ADMIN_REGION_ID &&
      id !== ITEM_MASTER_INDV_USER_REGION_ID
    );
  };

  const loadSsrItemFormCategories = async (regionId) => {
    if (!regionId) {
      setSsrItemFormCategories([]);
      return;
    }
    try {
      const res = await fetch(`${API_BASE}/api/ssr-categories/${regionId}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Failed to load categories.");
      setSsrItemFormCategories(Array.isArray(data) ? data : []);
    } catch (error) {
      console.error(error);
      setSsrItemFormCategories([]);
    }
  };

  const loadSsrItemFormSubCategories = async (categoryId) => {
    if (!categoryId) {
      setSsrItemFormSubCategories([]);
      return;
    }
    try {
      const res = await axios.get(
        `${API_BASE}/api/ssr-sub-categories/${categoryId}`,
      );
      setSsrItemFormSubCategories(
        Array.isArray(res.data?.data) ? res.data.data : [],
      );
    } catch (error) {
      console.error(error);
      setSsrItemFormSubCategories([]);
    }
  };

  const loadSsrItemListYears = async (regionId) => {
    if (!regionId) {
      setSsrItemListYears([]);
      return;
    }
    try {
      const res = await axios.get(`${API_BASE}/api/master-years`, {
        params: { regionId },
      });
      setSsrItemListYears(Array.isArray(res.data) ? res.data : []);
    } catch (error) {
      console.error(error);
      setSsrItemListYears([]);
    }
  };

  const loadSsrItemListCategories = async (regionId) => {
    if (!regionId) {
      setSsrItemListCategories([]);
      return;
    }
    try {
      const res = await fetch(`${API_BASE}/api/ssr-categories/${regionId}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Failed to load categories.");
      setSsrItemListCategories(Array.isArray(data) ? data : []);
    } catch (error) {
      console.error(error);
      setSsrItemListCategories([]);
    }
  };

  const loadSsrItemListSubCategories = async (categoryId) => {
    if (!categoryId) {
      setSsrItemListSubCategories([]);
      return;
    }
    try {
      const res = await axios.get(
        `${API_BASE}/api/ssr-sub-categories/${categoryId}`,
      );
      setSsrItemListSubCategories(
        Array.isArray(res.data?.data) ? res.data.data : [],
      );
    } catch (error) {
      console.error(error);
      setSsrItemListSubCategories([]);
    }
  };

  const loadSsrItemList = async (
    user = currentUser,
    filters = {
      regionId: ssrItemFilterRegionId,
      ssrYearId: ssrItemFilterYearId,
      categoryId: ssrItemFilterCategoryId,
      subCategoryId: ssrItemFilterSubCategoryId,
    },
  ) => {
    if (!user?.UserId || !isSuperAdminUser(user)) {
      setSsrItemList([]);
      return;
    }
    if (!filters.regionId || !filters.ssrYearId) {
      setSsrItemList([]);
      return;
    }
    setLoadingSsrItemList(true);
    try {
      const params = {
        userId: user.UserId,
        regionId: filters.regionId,
        ssrYearId: filters.ssrYearId,
      };
      if (filters.categoryId) params.categoryId = filters.categoryId;
      if (filters.subCategoryId) params.subCategoryId = filters.subCategoryId;
      const res = await axios.get(`${API_BASE}/api/master-items`, {
        params,
      });
      const rows = Array.isArray(res.data?.data) ? res.data.data : [];
      rows.sort((a, b) => {
        const numA = String(a.ItemNumber || "");
        const numB = String(b.ItemNumber || "");
        if (!numA && numB) return 1;
        if (numA && !numB) return -1;
        const byNumber = numA.localeCompare(numB, undefined, {
          numeric: true,
          sensitivity: "base",
        });
        if (byNumber !== 0) return byNumber;
        return Number(a.ItemId) - Number(b.ItemId);
      });
      setSsrItemList(rows);
    } catch (error) {
      console.error(error);
      setSsrItemList([]);
      setMessage(
        `SSR Item Master load failed: ${error.response?.data?.message || error.message}`,
      );
    } finally {
      setLoadingSsrItemList(false);
    }
  };

  const resetSsrItemEdit = () => {
    setEditingSsrItemId(null);
    setSsrItemForm({
      ...initialItemMasterForm,
      UserId: currentUser?.UserId ? String(currentUser.UserId) : "",
      UserName: currentUser?.UserName || currentUser?.UserLoginName || "",
      EffectiveDate: todayIsoDate(),
    });
    setSsrItemFormCategories([]);
    setSsrItemFormSubCategories([]);
  };

  const onSsrItemChange = (e) => {
    const { name, value } = e.target;
    setSsrItemForm((prev) => {
      const next = { ...prev, [name]: value };
      if (name === "ItemShortDescription") {
        next.ItemShortDescription = String(value || "").slice(0, 150);
      }
      if (name === "RegionId") {
        next.CategoryId = "";
        next.SubCategoryId = "";
        loadSsrItemFormCategories(value);
        setSsrItemFormSubCategories([]);
      }
      if (name === "CategoryId") {
        next.SubCategoryId = "";
        loadSsrItemFormSubCategories(value);
      }
      return next;
    });
  };

  const startSsrItemEdit = async (row) => {
    setEditingSsrItemId(row.ItemId);
    setSsrItemForm({
      ItemId: String(row.ItemId),
      ItemCode: row.ItemCode || "",
      UserId: row.UserId != null ? String(row.UserId) : "",
      UserName: row.UserName || row.UserLoginName || "",
      RegionId: row.RegionId != null ? String(row.RegionId) : "",
      CategoryId: row.CategoryId != null ? String(row.CategoryId) : "",
      SubCategoryId:
        row.SubCategoryId != null ? String(row.SubCategoryId) : "",
      SSRYearId: row.SSRYearId != null ? String(row.SSRYearId) : "",
      UnitId: row.UnitId != null ? String(row.UnitId) : "",
      ItemNumber: row.ItemNumber || "",
      ItemDescription: row.ItemDescription || "",
      ItemShortDescription: String(row.ItemShortDescription || "").slice(0, 150),
      CompletedRate:
        row.CompletedRate === null || row.CompletedRate === undefined
          ? ""
          : String(row.CompletedRate),
      LabourRate:
        row.LabourRate === null || row.LabourRate === undefined
          ? ""
          : String(row.LabourRate),
      PageNumber: row.PageNumber != null ? String(row.PageNumber) : "",
      EffectiveDate:
        String(row.EffectiveDate || "").slice(0, 10) || todayIsoDate(),
    });
    if (row.RegionId) await loadSsrItemFormCategories(row.RegionId);
    if (row.CategoryId) await loadSsrItemFormSubCategories(row.CategoryId);
  };

  const onSsrItemSubmit = async (e) => {
    e.preventDefault();
    if (!currentUser?.UserId || !isSuperAdminUser(currentUser)) {
      setMessage("SSR Item Master save failed: not authorised.");
      return;
    }
    if (!isSsrItemRegion(ssrItemForm.RegionId)) {
      alert("Select an SSR region. NON DSR regions are not used here.");
      return;
    }
    const enteredItemNumber = String(ssrItemForm.ItemNumber || "").trim();
    if (!enteredItemNumber) {
      alert("Please enter Item Number.");
      return;
    }
    if (!String(ssrItemForm.ItemDescription || "").trim()) {
      alert("Please enter Item Description.");
      return;
    }
    const isEdit = Boolean(editingSsrItemId);
    const enteredItemCode = String(ssrItemForm.ItemCode || "").trim();
    if (
      !window.confirm(
        `Please review the details.\nItem Code: ${enteredItemCode || "(blank)"}\nItem Number: ${enteredItemNumber}\nDo you want to ${isEdit ? "update this item" : "save this new item"}?`,
      )
    ) {
      return;
    }
    setSavingSsrItem(true);
    setMessage("");
    const payload = {
      ...ssrItemForm,
      ItemShortDescription: String(ssrItemForm.ItemShortDescription || "").slice(
        0,
        150,
      ),
      actingUserId: currentUser.UserId,
      userId: currentUser.UserId,
    };
    try {
      const res = await fetch(
        isEdit
          ? `${API_BASE}/api/master-items/${editingSsrItemId}`
          : `${API_BASE}/api/master-items`,
        {
          method: isEdit ? "PUT" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        },
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Failed to save item.");
      const savedId = data.data?.ItemId || "";
      const savedCode = data.data?.ItemCode || "";
      const savedNumber = data.data?.ItemNumber || "";
      setMessage(
        isEdit
          ? `SSR item updated. Item Id ${savedId}, Item Code ${savedCode}, Item Number ${savedNumber}.`
          : `SSR item saved. Item Id ${savedId}, Item Code ${savedCode}, Item Number ${savedNumber}.`,
      );
      resetSsrItemEdit();
      if (ssrItemFilterRegionId && ssrItemFilterYearId) {
        await loadSsrItemList(currentUser, {
          regionId: ssrItemFilterRegionId,
          ssrYearId: ssrItemFilterYearId,
          categoryId: ssrItemFilterCategoryId,
          subCategoryId: ssrItemFilterSubCategoryId,
        });
      }
    } catch (error) {
      setMessage(`SSR Item Master save failed: ${error.message}`);
    } finally {
      setSavingSsrItem(false);
    }
  };

  const loadRaComponentRegions = async (user = currentUser) => {
    const sessionUser =
      user ||
      (() => {
        try {
          return JSON.parse(sessionStorage.getItem(SESSION_KEY) || "null");
        } catch (_) {
          return null;
        }
      })();
    if (!sessionUser?.UserId || (!canAccessRaComponent(sessionUser) && !canAccessExtraItemRa(sessionUser))) {
      setRaComponentRegions([]);
      return;
    }
    try {
      const res = await fetch(
        `${API_BASE}/api/ra-component-regions?userId=${encodeURIComponent(sessionUser.UserId)}`,
      );
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.message || "Failed to load R.A. Component regions.");
      }
      const list = Array.isArray(data?.data) ? data.data : [];
      setRaComponentRegions(sortByDOrderAsc(list));
      setMaterialRegionId((prev) => {
        if (!prev) return prev;
        const stillThere = list.some(
          (r) => Number(r.SSRRegionId) === Number(prev),
        );
        return stillThere ? prev : "";
      });
    } catch (error) {
      console.error(error);
      setRaComponentRegions([]);
      setMessage(`R.A. Component region load failed: ${error.message}`);
    }
  };

  const loadSsrYears = async (regionId) => {
    if (!regionId) {
      setSsrYears([]);
      return;
    }
    try {
      const res = await fetch(
        `${API_BASE}/api/master-years?regionId=${encodeURIComponent(regionId)}`,
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Failed to load SSR years.");
      setSsrYears(Array.isArray(data) ? data : []);
    } catch (error) {
      console.error(error);
      setSsrYears([]);
    }
  };

  const loadWorksMaster = async () => {
    const user =
      currentUser || JSON.parse(sessionStorage.getItem(SESSION_KEY) || "null");
    if (!user?.UserId) {
      setWorksList([]);
      setEstimationWorksList([]);
      return;
    }
    setLoadingWorks(true);
    try {
      const res = await axios.get(`${API_BASE}/api/load-works`, {
        params: {
          userId: user.UserId,
          organizationId: user.OrganizationId || undefined,
          userCategory: user.UserCategoryName || "",
          ownerOnly: true,
        },
      });
      const ownWorks = res.status === 200 ? res.data.data || [] : [];
      setWorksList(ownWorks);
      if (isSuperAdminUser(user)) {
        if (estimationFilterUserId) {
          await loadEstimationWorksForUser(estimationFilterUserId);
        }
      } else if (isOrgAdminUser(user)) {
        const orgRes = await axios.get(`${API_BASE}/api/load-works`, {
          params: {
            userId: user.UserId,
            organizationScope: true,
          },
        });
        setEstimationWorksList(
          orgRes.status === 200 ? orgRes.data.data || [] : ownWorks,
        );
      } else {
        setEstimationWorksList(ownWorks);
      }
    } catch (error) {
      console.error(error);
      setWorksList([]);
      setEstimationWorksList([]);
      setMessage(`Work load failed: ${error.message}`);
    } finally {
      setLoadingWorks(false);
    }
  };

  const loadEstimationWorksForUser = async (filterUserId) => {
    const user =
      currentUser || JSON.parse(sessionStorage.getItem(SESSION_KEY) || "null");
    if (!user?.UserId || !filterUserId) {
      setEstimationWorksList([]);
      return;
    }
    try {
      const res = await axios.get(`${API_BASE}/api/load-works`, {
        params: {
          userId: user.UserId,
          userCategory: user.UserCategoryName || "",
          filterUserId,
        },
      });
      setEstimationWorksList(res.status === 200 ? res.data.data || [] : []);
    } catch (error) {
      console.error(error);
      setEstimationWorksList([]);
      setMessage(`Work load failed: ${error.message}`);
    }
  };

  const loadEstimationFilterUsers = async (organizationId) => {
    if (!organizationId) {
      setEstimationFilterUsers([]);
      return;
    }
    try {
      const res = await axios.get(`${API_BASE}/api/org-users`, {
        params: { organizationId },
      });
      setEstimationFilterUsers(
        res.status === 200 && Array.isArray(res.data) ? res.data : [],
      );
    } catch (error) {
      console.error(error);
      setEstimationFilterUsers([]);
    }
  };

  const loadWorkMasterList = async (
    filterOrgId = workMasterFilterOrgId,
    filterUserId = workMasterFilterUserId,
  ) => {
    const user =
      currentUser || JSON.parse(sessionStorage.getItem(SESSION_KEY) || "null");
    if (!user?.UserId) {
      setWorkMasterList([]);
      return;
    }
    const superAdmin = isSuperAdminUser(user);
    if (superAdmin && (!filterOrgId || !filterUserId)) {
      setWorkMasterList([]);
      return;
    }
    setLoadingWorks(true);
    try {
      const params = {
        userId: user.UserId,
        organizationId: user.OrganizationId || undefined,
        userCategory: user.UserCategoryName || "",
      };
      if (superAdmin) {
        params.filterUserId = filterUserId;
        params.includeDeleted = true;
      }
      const res = await axios.get(`${API_BASE}/api/load-works`, { params });
      if (res.status === 200) setWorkMasterList(res.data.data || []);
    } catch (error) {
      console.error(error);
      setWorkMasterList([]);
      setMessage(`Work load failed: ${error.message}`);
    } finally {
      setLoadingWorks(false);
    }
  };

  const loadWorkMasterUsers = async (organizationId) => {
    if (!organizationId) {
      setWorkMasterUsers([]);
      return;
    }
    try {
      const res = await axios.get(`${API_BASE}/api/org-users`, {
        params: { organizationId },
      });
      if (res.status === 200) {
        setWorkMasterUsers(Array.isArray(res.data) ? res.data : []);
      }
    } catch (error) {
      console.error(error);
      setWorkMasterUsers([]);
    }
  };

  const loadWorkMasterProjects = async (organizationId) => {
    if (!organizationId) {
      setWorkMasterProjects([]);
      return;
    }
    try {
      const res = await axios.get(`${API_BASE}/api/load-projects`, {
        params: { org_id: organizationId },
      });
      if (res.status === 200) setWorkMasterProjects(res.data.data || []);
    } catch (error) {
      console.error(error);
      setWorkMasterProjects([]);
    }
  };

  const resetWorkEdit = () => {
    setEditingWorkId(null);
    setWorkForm((prev) => ({
      ...initialWorkForm,
      ProjectId: prev.ProjectId,
      CreationDate: todayLocalDate(),
    }));
  };

  const onWorkChange = (e) => {
    const { name, value, type, checked } = e.target;
    if (name === "ProjectId") {
      setWorkForm((prev) => ({
        ...prev,
        ProjectId: value,
      }));
      return;
    }
    setWorkForm((prev) => ({
      ...prev,
      [name]: type === "checkbox" ? checked : value,
    }));
  };

  const formatWorkCreationDate = (value) => {
    if (!value) return todayLocalDate();
    if (value instanceof Date && !Number.isNaN(value.getTime())) {
      const yyyy = value.getUTCFullYear();
      const mm = String(value.getUTCMonth() + 1).padStart(2, "0");
      const dd = String(value.getUTCDate()).padStart(2, "0");
      return `${yyyy}-${mm}-${dd}`;
    }
    const raw = String(value).trim();
    const match = raw.match(/^(\d{4}-\d{2}-\d{2})/);
    if (match) return match[1];
    return todayLocalDate();
  };

  const startWorkEdit = (work) => {
    setEditingWorkId(work.MasterWorkId);
    setWorkForm({
      ProjectId: work.ProjectId ? String(work.ProjectId) : "",
      WorkName: work.WorkName || "",
      Remarks: work.Remarks || "",
      MarkForDeletion: Boolean(work.MarkForDeletion),
      CreationDate: formatWorkCreationDate(work.CreationDate),
    });
    setMessage("");
  };

  const refreshWorkLists = async () => {
    await loadWorksMaster();
    await loadWorkMasterList();
  };

  const softDeleteWork = async () => {
    if (!editingWorkId) return;
    if (
      !window.confirm(
        "This Work along with its Sub Works will be Deleted, do you really want to delete.",
      )
    ) {
      return;
    }
    setDeletingWork(true);
    setMessage("");
    try {
      const res = await fetch(
        `${API_BASE}/api/master-works/${editingWorkId}/soft-delete`,
        { method: "POST" },
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Failed to delete work.");
      setMessage("Work and its sub-works marked for deletion.");
      resetWorkEdit();
      await refreshWorkLists();
    } catch (error) {
      setMessage(`Work delete failed: ${error.message}`);
    } finally {
      setDeletingWork(false);
    }
  };

  const undeleteWork = async () => {
    if (!editingWorkId) return;
    if (
      !window.confirm(
        "Restore this Work and its Sub Works (UnDelete)?",
      )
    ) {
      return;
    }
    setDeletingWork(true);
    setMessage("");
    try {
      const res = await fetch(
        `${API_BASE}/api/master-works/${editingWorkId}/undelete`,
        { method: "POST" },
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Failed to undelete work.");
      setMessage("Work and its sub-works restored.");
      setWorkForm((prev) => ({ ...prev, MarkForDeletion: false }));
      await refreshWorkLists();
    } catch (error) {
      setMessage(`Work undelete failed: ${error.message}`);
    } finally {
      setDeletingWork(false);
    }
  };

  const onWorkSubmit = async (e) => {
    e.preventDefault();
    const user =
      currentUser || JSON.parse(sessionStorage.getItem(SESSION_KEY) || "null");
    if (!user?.UserId) {
      setMessage("Work save failed: user session is missing.");
      return;
    }
    if (!workForm.WorkName?.trim()) {
      setMessage("Work save failed: Work name is required.");
      return;
    }
    if (!workForm.CreationDate) {
      setMessage("Work save failed: Created Date is required.");
      return;
    }

    const isEdit = Boolean(editingWorkId);
    const superAdmin = isSuperAdminUser(user);
    if (superAdmin && !isEdit && !workMasterFilterUserId) {
      setMessage(
        "Work save failed: select Organization and User before creating a work.",
      );
      return;
    }

    if (
      !window.confirm(
        `Please review the details.\nDo you want to ${isEdit ? "update this work" : "save this new work"}?`,
      )
    ) {
      setMessage("Save canceled. You can continue editing the form.");
      return;
    }

    setSavingWork(true);
    setMessage("");
    const ownerUserId =
      superAdmin && workMasterFilterUserId
        ? Number(workMasterFilterUserId)
        : user.UserId;
    const payload = {
      workName: workForm.WorkName,
      projectId: workForm.ProjectId || null,
      userId: ownerUserId,
      remarks: workForm.Remarks,
      creationDate: workForm.CreationDate,
    };

    try {
      const res = await fetch(
        isEdit
          ? `${API_BASE}/api/master-works/${editingWorkId}`
          : `${API_BASE}/api/insert-work`,
        {
          method: isEdit ? "PUT" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        },
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Failed to save work.");
      setMessage(
        isEdit ? "Work updated successfully." : "Work saved successfully.",
      );
      const selectedProjectId = workForm.ProjectId;
      setEditingWorkId(null);
      setWorkForm({
        ...initialWorkForm,
        ProjectId: selectedProjectId,
        CreationDate: todayLocalDate(),
      });
      await refreshWorkLists();
    } catch (error) {
      setMessage(`Work save failed: ${error.message}`);
    } finally {
      setSavingWork(false);
    }
  };

  const loadCategories = async () => {
    setLoadingCategories(true);
    try {
      const res = await fetch(`${API_BASE}/api/ssr-categories`);
      const data = await res.json();
      setCategories(Array.isArray(data) ? sortByDOrderAsc(data) : []);
    } catch (error) {
      setMessage(`Category load failed: ${error.message}`);
    } finally {
      setLoadingCategories(false);
    }
  };

  const loadSubCategoryMaster = async () => {
    setLoadingSubCategories(true);
    try {
      const res = await fetch(`${API_BASE}/api/ssr-sub-categories`);
      const data = await res.json();
      setSubCategoryList(Array.isArray(data) ? sortByDOrderAsc(data) : []);
    } catch (error) {
      setMessage(`Subcategory load failed: ${error.message}`);
    } finally {
      setLoadingSubCategories(false);
    }
  };

  const loadUnitMaster = async () => {
    setLoadingUnits(true);
    try {
      const res = await fetch(`${API_BASE}/api/master-units`);
      const data = await res.json();
      setUnitList(Array.isArray(data) ? sortByDOrderAsc(data) : []);
    } catch (error) {
      setMessage(`Unit load failed: ${error.message}`);
    } finally {
      setLoadingUnits(false);
    }
  };

  const loadRegionBasedCategories = async (regionId) => {
    const selectedRegionId = regionId || itemRegion;
    if (!selectedRegionId) {
      setItemCategories([]);
      return;
    }
    try {
      const res = await fetch(
        `${API_BASE}/api/ssr-categories/${selectedRegionId}`,
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Failed to load categories.");
      setItemCategories(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error(err);
      setItemCategories([]);
    }
  };

  const loadCategoryBasedSubCategories = (categoryId) => {
    if (!categoryId) {
      setSubCategories([]);
      return;
    }
    axios
      .get(`${API_BASE}/api/ssr-sub-categories/${categoryId}`)
      .then((res) => {
        if (res.status === 200) setSubCategories(res.data.data || []);
      })
      .catch((err) => {
        console.error(err);
        setSubCategories([]);
      });
  };

  const loadItems = (e) => {
    e.preventDefault();
    const categoryOptional = isEstimationCategoryOptional(itemRegion);
    if (!itemRegion || !itemSsrYearId || (!categoryOptional && !itemCategoryId)) {
      alert(
        categoryOptional
          ? "Please select SSR Region and SSR Year."
          : "Please select SSR Region, SSR Year, and SSR Category.",
      );
      return;
    }
    clearEstimationOutputs();
    setEstimationTab(0);
    getCheckedItemsList();
    getCheckedItems();
    const params = {
      regionId: itemRegion,
      ssrYearId: itemSsrYearId,
    };
    if (itemCategoryId) params.categoryId = itemCategoryId;
    if (subCategoryItemId) {
      params.subCategoryId = subCategoryItemId;
    }
    const search = String(estimationItemSearch || "").trim();
    if (search) params.search = search;
    axios
      .get(`${API_BASE}/api/ssr-items-load`, { params })
      .then((res) => {
        if (res.status === 200) {
          const rows = Array.isArray(res.data?.data) ? res.data.data : [];
          setItemList(rows);
          alert(`Item List Loaded (${rows.length}).`);
        }
      })
      .catch((err) => {
        console.error(err);
        setItemList([]);
        alert(
          `Failed to load items: ${err.response?.data?.message || err.message}`,
        );
      });
  };

  const resetMaterialSelection = () => {
    setSelectedMaterialItemId(null);
    setSelectedMaterialItemDescription("");
    setMaterialComponentList([]);
    setMaterialComponentForm(initialMaterialComponentForm);
    setMaterialDraftRows([createMaterialDraftRow()]);
    setEditingMaterialComponentId(null);
    setMaterialDetailId("");
    setMaterialDetailLines([createDetailLine()]);
    setMaterialPickerSearch("");
  };

  const resetMaterialRALogic = () => {
    setMaterialRALogic("CPWD");
    setMaterialItemsViewed(false);
  };

  const componentCatalogRegionIds = (() => {
    if (!materialItemsViewed) return "";
    if (isNonSsrMaterialRegion(materialRegionId) && !materialRALogic) return "";
    return getComponentCatalogRegionIds(
      materialRegionId,
      materialRALogic,
    ).join(",");
  })();

  const persistMaterialRALogic = async (itemId, logic) => {
    if (!itemId || !logic) return;
    await axios.put(`${API_BASE}/api/ra-parameters/logic`, {
      userId: currentUser?.UserId,
      ItemId: itemId,
      RALogic: logic,
    });
  };

  const applyMaterialRALogic = async (logic) => {
    setMaterialRALogic(logic);
    await loadMaterialMasterList(
      getComponentCatalogRegionIds(materialRegionId, logic),
    );
    if (selectedMaterialItemId) {
      try {
        await persistMaterialRALogic(selectedMaterialItemId, logic);
      } catch (err) {
        alert(
          `Failed to save RA Logic: ${err.response?.data?.message || err.message}`,
        );
      }
    }
  };

  const loadMaterialCategories = async (regionId) => {
    if (!regionId) {
      setMaterialCategories([]);
      return;
    }
    try {
      const res = await fetch(`${API_BASE}/api/ssr-categories/${regionId}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Failed to load categories.");
      setMaterialCategories(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error(err);
      setMaterialCategories([]);
    }
  };

  const loadMaterialSsrYears = async (regionId) => {
    if (!regionId) {
      setMaterialSsrYears([]);
      return;
    }
    try {
      const res = await fetch(
        `${API_BASE}/api/master-years?regionId=${encodeURIComponent(regionId)}`,
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Failed to load SSR years.");
      setMaterialSsrYears(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error(err);
      setMaterialSsrYears([]);
    }
  };

  const loadMaterialSubCategories = async (categoryId, regionId) => {
    if (categoryId) {
      try {
        const res = await axios.get(
          `${API_BASE}/api/ssr-sub-categories/${categoryId}`,
        );
        setMaterialSubCategories(res.data?.data || []);
      } catch (err) {
        console.error(err);
        setMaterialSubCategories([]);
      }
      return;
    }
    const region = regionId || materialRegionId;
    if (!region) {
      setMaterialSubCategories([]);
      return;
    }
    try {
      const res = await axios.get(`${API_BASE}/api/ssr-sub-categories`);
      const rows = Array.isArray(res.data) ? res.data : [];
      setMaterialSubCategories(
        rows.filter((row) => Number(row.SSRRegionId) === Number(region)),
      );
    } catch (err) {
      console.error(err);
      setMaterialSubCategories([]);
    }
  };

  const loadMaterialMasterList = async (regionIds) => {
    const ids = Array.isArray(regionIds)
      ? regionIds.filter(Boolean).join(",")
      : regionIds;
    if (!ids) {
      setMaterialMasterList([]);
      return;
    }
    try {
      const params = { regionId: ids };
      if (currentUser?.UserId) params.userId = currentUser.UserId;
      const res = await axios.get(`${API_BASE}/api/master-materials`, {
        params,
      });
      setMaterialMasterList(Array.isArray(res.data) ? res.data : []);
    } catch (err) {
      console.error(err);
      setMaterialMasterList([]);
    }
  };

  const loadMaterialItems = async () => {
    const categoryOptional = isMaterialCategoryOptional(
      currentUser,
      materialRegionId,
    );
    if (!materialRegionId || !materialSsrYearId) {
      alert("Please select SSR Region and SSR Year.");
      return;
    }
    if (
      !categoryOptional &&
      (!materialCategoryId || !materialSubCategoryId)
    ) {
      alert(
        "Please select SSR Region, SSR Year, SSR Category, and SSR Sub Category.",
      );
      return;
    }
    setLoadingMaterialItems(true);
    resetMaterialSelection();
    try {
      if (!isNonSsrMaterialRegion(materialRegionId)) {
        await loadMaterialMasterList(materialRegionId);
      } else {
        await loadMaterialMasterList(
          getComponentCatalogRegionIds(
            materialRegionId,
            materialRALogic || "CPWD",
          ),
        );
      }
      const search = String(materialItemSearch || "").trim();
      const params = {
        regionId: materialRegionId,
        ssrYearId: materialSsrYearId,
      };
      if (activeMaster === "extra-item-ra") params.listOrder = "itemcode";
      else if (categoryOptional) params.listOrder = "component";
      if (materialCategoryId) params.categoryId = materialCategoryId;
      if (materialSubCategoryId) params.subCategoryId = materialSubCategoryId;
      if (search) params.search = search;
      if (currentUser?.UserId) params.userId = currentUser.UserId;
      params.raComponent = 1;
      const res = await axios.get(`${API_BASE}/api/ssr-items-load`, {
        params,
      });
      const rows = Array.isArray(res.data?.data) ? res.data.data : [];
      if (params.listOrder === "itemcode") {
        rows.sort((a, b) => {
          const codeA = String(a.ItemCode || "");
          const codeB = String(b.ItemCode || "");
          if (!codeA && codeB) return 1;
          if (codeA && !codeB) return -1;
          const byCode = codeA.localeCompare(codeB, undefined, {
            numeric: true,
            sensitivity: "base",
          });
          if (byCode !== 0) return byCode;
          return Number(a.ItemId) - Number(b.ItemId);
        });
      }
      setMaterialItemList(rows);
      setMaterialItemsViewed(true);
    } catch (err) {
      console.error(err);
      setMaterialItemList([]);
      setMaterialItemsViewed(false);
      alert(
        `Failed to load items: ${err.response?.data?.message || err.message}`,
      );
    } finally {
      setLoadingMaterialItems(false);
    }
  };

  const loadMaterialComponents = async (itemId) => {
    if (!itemId) {
      setMaterialComponentList([]);
      return;
    }
    setLoadingMaterialComponents(true);
    try {
      const res = await axios.get(`${API_BASE}/api/material-components`, {
        params: { itemId },
      });
      setMaterialComponentList(
        Array.isArray(res.data?.data) ? res.data.data : [],
      );
    } catch (err) {
      console.error(err);
      setMaterialComponentList([]);
      setMessage(
        `Failed to load material components: ${err.response?.data?.message || err.message}`,
      );
    } finally {
      setLoadingMaterialComponents(false);
    }
  };

  const selectMaterialItem = (item) => {
    if (!hasItemUnitId(item)) {
      alert("Select an item that has a Unit.");
      return;
    }
    if (isNonSsrMaterialRegion(materialRegionId) && !materialRALogic) {
      alert("Please select the Logic for R A first.");
      return;
    }
    setSelectedMaterialItemId(item.ItemId);
    setSelectedMaterialItemDescription(
      String(item.ItemDescription || "").trim(),
    );
    setMaterialComponentForm(initialMaterialComponentForm);
    setMaterialDraftRows([createMaterialDraftRow()]);
    setEditingMaterialComponentId(null);
    setMaterialDetailId("");
    setMaterialDetailLines([createDetailLine()]);
    setMaterialPickerSearch("");
    if (materialRALogic) {
      persistMaterialRALogic(item.ItemId, materialRALogic).catch((err) => {
        alert(
          `Failed to save RA Logic: ${err.response?.data?.message || err.message}`,
        );
      });
    }
    loadMaterialComponents(item.ItemId);
    window.requestAnimationFrame(() => {
      materialComponentSectionRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
    });
  };

  const materialPickerLocked = materialPickerOpenIds.size > 0;
  const setMaterialPickerOpen = (id, isOpen) => {
    setMaterialPickerOpenIds((prev) => {
      if (isOpen === prev.has(id)) return prev;
      const next = new Set(prev);
      if (isOpen) next.add(id);
      else next.delete(id);
      return next;
    });
  };
  const materialLockedInputStyle = {
    ...inputStyle,
    background: "#f4f1ea",
    color: "#8a8478",
    cursor: "not-allowed",
  };
  const materialActiveUnitStyle = {
    ...inputStyle,
    background: "#fff",
    color: theme.colors.ink,
  };

  const onMaterialComponentChange = (e) => {
    const { name, value } = e.target;
    setMaterialComponentForm((prev) => {
      if (name === "MaterialId") {
        const material = materialMasterList.find(
          (m) => Number(m.MaterialId) === Number(value),
        );
        return {
          ...prev,
          MaterialId: value,
          MaterialUnitId: material?.MaterialLocalUnitId
            ? String(material.MaterialLocalUnitId)
            : "",
        };
      }
      return { ...prev, [name]: value };
    });
  };

  const onMaterialDraftChange = (rowKey, name, value) => {
    setMaterialDraftRows((prev) =>
      prev.map((row) => {
        if (row.key !== rowKey) return row;
        if (name === "MaterialId") {
          const material = materialMasterList.find(
            (m) => Number(m.MaterialId) === Number(value),
          );
          return {
            ...row,
            MaterialId: value,
            MaterialUnitId: material?.MaterialLocalUnitId
              ? String(material.MaterialLocalUnitId)
              : "",
          };
        }
        return { ...row, [name]: value };
      }),
    );
  };

  const addMaterialDraftRow = () => {
    setMaterialDraftRows((prev) => [...prev, createMaterialDraftRow()]);
  };

  const removeMaterialDraftRow = (rowKey) => {
    setMaterialDraftRows((prev) => {
      if (prev.length <= 1) return [createMaterialDraftRow()];
      return prev.filter((row) => row.key !== rowKey);
    });
  };

  const resetMaterialComponentEdit = () => {
    setEditingMaterialComponentId(null);
    setMaterialComponentForm(initialMaterialComponentForm);
    setMaterialDraftRows([createMaterialDraftRow()]);
    setMaterialDetailId("");
    setMaterialDetailLines([createDetailLine()]);
    setMaterialPickerSearch("");
  };

  const startMaterialComponentEdit = async (row) => {
    if (activeMaster === "extra-item-ra") {
      setEditingMaterialComponentId(row.MaterialComponentId);
      setMaterialDetailId(String(row.MaterialId || ""));
      setMessage("");
      try {
        const res = await axios.get(
          `${API_BASE}/api/material-components/${row.MaterialComponentId}/details`,
          { params: { userId: currentUser?.UserId } },
        );
        setMaterialDetailId(String(res.data?.MaterialId || row.MaterialId || ""));
        setMaterialDetailLines(mapLoadedDetailLines(res.data?.lines));
      } catch (err) {
        setMessage(
          `Failed to load detail lines: ${err.response?.data?.message || err.message}`,
        );
      }
      return;
    }
    const material = materialMasterList.find(
      (m) => Number(m.MaterialId) === Number(row.MaterialId),
    );
    setEditingMaterialComponentId(row.MaterialComponentId);
    setMaterialComponentForm({
      MaterialId: String(row.MaterialId || ""),
      Description: row.Description == null ? "" : String(row.Description),
      MaterialComponent:
        row.MaterialComponent === null || row.MaterialComponent === undefined
          ? ""
          : String(row.MaterialComponent),
      MaterialUnitId: material?.MaterialLocalUnitId
        ? String(material.MaterialLocalUnitId)
        : String(row.MaterialUnitId || ""),
    });
  };

  const removeMaterialComponent = async (row) => {
    if (!canManageMaterials && !canManageExtraItemRa) {
      setMessage("Only SuperAdmin or OrgAdmin can manage material components.");
      return;
    }
    const label = formatMaterialLabel(row) || row.MaterialId;
    if (!window.confirm(`Remove material component ${label}?`)) return;
    try {
      await axios.delete(
        `${API_BASE}/api/material-components/${row.MaterialComponentId}`,
        { params: { userId: currentUser?.UserId } },
      );
      if (Number(editingMaterialComponentId) === Number(row.MaterialComponentId)) {
        resetMaterialComponentEdit();
      }
      setMessage("Material component removed.");
      await loadMaterialComponents(selectedMaterialItemId);
    } catch (err) {
      setMessage(
        `Material component remove failed: ${err.response?.data?.message || err.message}`,
      );
    }
  };

  const onMaterialComponentSubmit = async (e) => {
    e.preventDefault();
    if (!isSuperAdminUser(currentUser) && !isOrgAdminUser(currentUser)) {
      setMessage("Only SuperAdmin or OrgAdmin can manage material components.");
      return;
    }
    if (!selectedMaterialItemId) {
      alert("Please select an item from the list first.");
      return;
    }

    if (activeMaster === "extra-item-ra") {
      if (!materialDetailId) {
        alert("Select a material.");
        return;
      }
      const selected = materialMasterList.find(
        (row) => Number(row.MaterialId) === Number(materialDetailId),
      );
      if (
        !selected?.MaterialLocalUnitId &&
        !String(selected?.MaterialLocalUnitShortName || "").trim()
      ) {
        alert(
          "Selected material has no Material Local Unit. Choose another material.",
        );
        return;
      }
      const validated = validateExtraItemLines(materialDetailLines);
      if (validated.error) {
        alert(validated.error);
        return;
      }
      if (
        !window.confirm(
          editingMaterialComponentId
            ? "Update this material component?"
            : "Save this material component?",
        )
      ) {
        return;
      }
      setSavingMaterialComponent(true);
      setMessage("");
      try {
        const payload = {
          userId: currentUser?.UserId,
          ItemId: selectedMaterialItemId,
          MaterialId: materialDetailId,
          lines: validated.lines,
        };
        if (editingMaterialComponentId) {
          await axios.put(
            `${API_BASE}/api/extra-item-ra/material-components/${editingMaterialComponentId}`,
            payload,
          );
          setMessage("Material component updated.");
        } else {
          await axios.post(
            `${API_BASE}/api/extra-item-ra/material-components`,
            payload,
          );
          setMessage("Material component saved.");
        }
        resetMaterialComponentEdit();
        await loadMaterialComponents(selectedMaterialItemId);
      } catch (err) {
        console.error(err);
        setMessage(
          `Material component save failed: ${err.response?.data?.message || err.message}`,
        );
      } finally {
        setSavingMaterialComponent(false);
      }
      return;
    }

    // Edit existing single row
    if (editingMaterialComponentId) {
      if (
        !materialComponentForm.MaterialId ||
        materialComponentForm.MaterialComponent === ""
      ) {
        alert("Material and Material Component are required.");
        return;
      }
      if (!materialComponentForm.MaterialUnitId) {
        alert(
          "Selected material has no Material Local Unit. Choose another material.",
        );
        return;
      }
      if (
        String(materialComponentForm.Description || "").length >
        MATERIAL_COMPONENT_DESC_MAX
      ) {
        alert(
          `Description must be at most ${MATERIAL_COMPONENT_DESC_MAX} characters.`,
        );
        return;
      }
      if (!window.confirm("Update this material component?")) return;

      setSavingMaterialComponent(true);
      setMessage("");
      try {
        await axios.put(
          `${API_BASE}/api/material-components/${editingMaterialComponentId}`,
          {
            userId: currentUser?.UserId,
            ItemId: selectedMaterialItemId,
            MaterialId: materialComponentForm.MaterialId,
            Description: String(materialComponentForm.Description || "").trim(),
            MaterialComponent: materialComponentForm.MaterialComponent,
          },
        );
        setMessage("Material component updated.");
        resetMaterialComponentEdit();
        await loadMaterialComponents(selectedMaterialItemId);
      } catch (err) {
        console.error(err);
        setMessage(
          `Material component save failed: ${err.response?.data?.message || err.message}`,
        );
      } finally {
        setSavingMaterialComponent(false);
      }
      return;
    }

    // Add one or more draft rows
    const validRows = materialDraftRows.filter(
      (row) => row.MaterialId && row.MaterialComponent !== "",
    );
    if (!validRows.length) {
      alert("Add at least one material with a component value.");
      return;
    }
    const missingUnit = validRows.find((row) => !row.MaterialUnitId);
    if (missingUnit) {
      alert(
        "One or more selected materials have no Material Local Unit. Choose another material.",
      );
      return;
    }
    const longDescription = validRows.find(
      (row) =>
        String(row.Description || "").length > MATERIAL_COMPONENT_DESC_MAX,
    );
    if (longDescription) {
      alert(
        `Description must be at most ${MATERIAL_COMPONENT_DESC_MAX} characters.`,
      );
      return;
    }
    if (
      !window.confirm(
        validRows.length === 1
          ? "Save this material component?"
          : `Save ${validRows.length} material components?`,
      )
    ) {
      return;
    }

    setSavingMaterialComponent(true);
    setMessage("");
    try {
      const res = await axios.post(
        `${API_BASE}/api/material-components/batch`,
        {
          userId: currentUser?.UserId,
          ItemId: selectedMaterialItemId,
          rows: validRows.map((row) => ({
            MaterialId: row.MaterialId,
            Description: String(row.Description || "").trim(),
            MaterialComponent: row.MaterialComponent,
          })),
        },
      );
      const count = res.data?.count || validRows.length;
      setMessage(
        count === 1
          ? "Material component saved."
          : `${count} material components saved.`,
      );
      setMaterialDraftRows([createMaterialDraftRow()]);
      await loadMaterialComponents(selectedMaterialItemId);
    } catch (err) {
      console.error(err);
      setMessage(
        `Material component save failed: ${err.response?.data?.message || err.message}`,
      );
    } finally {
      setSavingMaterialComponent(false);
    }
  };

  const loadSubWorksMaster = async (workId) => {
    if (!workId) {
      setSubWorksMasterList([]);
      return;
    }
    setLoadingSubWorksMaster(true);
    try {
      const user =
        currentUser ||
        JSON.parse(sessionStorage.getItem(SESSION_KEY) || "null");
      const params = { workId };
      if (isSuperAdminUser(user)) {
        params.includeDeleted = true;
      }
      const res = await axios.get(`${API_BASE}/api/load-sub-works`, {
        params,
      });
      if (res.status === 200) setSubWorksMasterList(res.data.data || []);
    } catch (error) {
      console.error(error);
      setSubWorksMasterList([]);
      setMessage(`Sub work load failed: ${error.message}`);
    } finally {
      setLoadingSubWorksMaster(false);
    }
  };

  const loadSubWorkMasterUsers = async (organizationId) => {
    if (!organizationId) {
      setSubWorkMasterUsers([]);
      return;
    }
    try {
      const res = await axios.get(`${API_BASE}/api/org-users`, {
        params: { organizationId },
      });
      if (res.status === 200) {
        setSubWorkMasterUsers(Array.isArray(res.data) ? res.data : []);
      }
    } catch (error) {
      console.error(error);
      setSubWorkMasterUsers([]);
    }
  };

  const loadSubWorkMasterWorks = async (filterUserId) => {
    const user =
      currentUser || JSON.parse(sessionStorage.getItem(SESSION_KEY) || "null");
    if (!user?.UserId || !filterUserId) {
      setSubWorkMasterWorks([]);
      return;
    }
    try {
      const res = await axios.get(`${API_BASE}/api/load-works`, {
        params: {
          userId: user.UserId,
          userCategory: user.UserCategoryName || "",
          filterUserId,
        },
      });
      if (res.status === 200) setSubWorkMasterWorks(res.data.data || []);
    } catch (error) {
      console.error(error);
      setSubWorkMasterWorks([]);
    }
  };

  const resetSubWorkEdit = () => {
    setEditingSubWorkId(null);
    setSubWorkForm((prev) => ({
      ...initialSubWorkForm,
      WorkId: prev.WorkId,
    }));
  };

  const softDeleteSubWork = async () => {
    if (!editingSubWorkId) return;
    if (
      !window.confirm(
        "This Sub Works will be Deleted, do you really want to delete.",
      )
    ) {
      return;
    }
    setDeletingSubWork(true);
    setMessage("");
    try {
      const res = await fetch(
        `${API_BASE}/api/master-sub-works/${editingSubWorkId}/soft-delete`,
        { method: "POST" },
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Failed to delete sub work.");
      setMessage("Sub work marked for deletion.");
      const selectedWorkId = subWorkForm.WorkId;
      resetSubWorkEdit();
      setSubWorkForm((prev) => ({ ...prev, WorkId: selectedWorkId }));
      await loadSubWorksMaster(selectedWorkId);
    } catch (error) {
      setMessage(`Sub work delete failed: ${error.message}`);
    } finally {
      setDeletingSubWork(false);
    }
  };

  const undeleteSubWork = async () => {
    if (!editingSubWorkId) return;
    if (!window.confirm("Restore this Sub Work (UnDelete)?")) {
      return;
    }
    setDeletingSubWork(true);
    setMessage("");
    try {
      const res = await fetch(
        `${API_BASE}/api/master-sub-works/${editingSubWorkId}/undelete`,
        { method: "POST" },
      );
      const data = await res.json();
      if (!res.ok)
        throw new Error(data.message || "Failed to undelete sub work.");
      setMessage("Sub work restored.");
      setSubWorkForm((prev) => ({ ...prev, MarkForDeletion: false }));
      await loadSubWorksMaster(subWorkForm.WorkId);
    } catch (error) {
      setMessage(`Sub work undelete failed: ${error.message}`);
    } finally {
      setDeletingSubWork(false);
    }
  };

  const persistSubWorkOrder = async (orderedList) => {
    const workId = subWorkForm.WorkId;
    if (!workId || !orderedList.length) return;
    // Only reorder active (non-deleted) rows
    const activeList = orderedList.filter((row) => !row.MarkForDeletion);
    if (!activeList.length) return;
    setReorderingSubWorks(true);
    try {
      await axios.put(`${API_BASE}/api/master-sub-works/reorder`, {
        workId,
        orderedIds: activeList.map((row) => row.SubWorkId),
      });
      setSubWorksMasterList((prev) => {
        const deleted = prev.filter((row) => row.MarkForDeletion);
        const resequenced = activeList.map((row, idx) => ({
          ...row,
          Sequence: idx + 1,
        }));
        return [...resequenced, ...deleted];
      });
      // Keep Estimation Sub Work dropdown in sync when same work is selected
      if (Number(selectedProjectId) === Number(workId)) {
        loadSubWorks(workId);
      }
    } catch (err) {
      console.error(err);
      alert(
        `Sub Work reorder failed: ${err.response?.data?.message || err.message}`,
      );
      loadSubWorksMaster(workId);
    } finally {
      setReorderingSubWorks(false);
    }
  };

  const moveSubWorkItem = (fromSubWorkId, toSubWorkId) => {
    if (!fromSubWorkId || !toSubWorkId || fromSubWorkId === toSubWorkId) {
      return;
    }
    setSubWorksMasterList((prev) => {
      const active = prev.filter((r) => !r.MarkForDeletion);
      const deleted = prev.filter((r) => r.MarkForDeletion);
      const fromIdx = active.findIndex(
        (r) => Number(r.SubWorkId) === Number(fromSubWorkId),
      );
      const toIdx = active.findIndex(
        (r) => Number(r.SubWorkId) === Number(toSubWorkId),
      );
      if (fromIdx < 0 || toIdx < 0) return prev;
      const next = [...active];
      const [moved] = next.splice(fromIdx, 1);
      next.splice(toIdx, 0, moved);
      queueMicrotask(() => persistSubWorkOrder([...next, ...deleted]));
      return [...next, ...deleted];
    });
  };

  const onSubWorkChange = (e) => {
    const { name, value, type, checked } = e.target;
    if (name === "WorkId") {
      setSubWorkForm((prev) => ({
        ...prev,
        WorkId: value,
        SubWorkName: editingSubWorkId ? prev.SubWorkName : "",
        Sequence: editingSubWorkId ? prev.Sequence : "",
        MarkForDeletion: editingSubWorkId ? prev.MarkForDeletion : false,
      }));
      if (!editingSubWorkId) setEditingSubWorkId(null);
      loadSubWorksMaster(value);
      return;
    }
    setSubWorkForm((prev) => ({
      ...prev,
      [name]: type === "checkbox" ? checked : value,
    }));
  };

  const startSubWorkEdit = (row) => {
    setEditingSubWorkId(row.SubWorkId);
    setSubWorkForm({
      WorkId: row.WorkId ? String(row.WorkId) : subWorkForm.WorkId,
      SubWorkName: row.SubWorkName || "",
      Sequence: row.Sequence ?? "",
      MarkForDeletion: Boolean(row.MarkForDeletion),
    });
    setMessage("");
  };

  const onSubWorkSubmit = async (e) => {
    e.preventDefault();
    if (!subWorkForm.WorkId) {
      setMessage("Sub work save failed: Work is required.");
      return;
    }
    if (!subWorkForm.SubWorkName?.trim()) {
      setMessage("Sub work save failed: Sub Work name is required.");
      return;
    }

    const isEdit = Boolean(editingSubWorkId);
    if (
      !window.confirm(
        `Please review the details.\nDo you want to ${isEdit ? "update this sub work" : "save this new sub work"}?`,
      )
    ) {
      setMessage("Save canceled. You can continue editing the form.");
      return;
    }

    setSavingSubWork(true);
    setMessage("");
    const payload = {
      workId: subWorkForm.WorkId,
      subWorkName: subWorkForm.SubWorkName,
      sequence: subWorkForm.Sequence,
    };

    try {
      const res = await fetch(
        isEdit
          ? `${API_BASE}/api/master-sub-works/${editingSubWorkId}`
          : `${API_BASE}/api/insert-subwork`,
        {
          method: isEdit ? "PUT" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        },
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Failed to save sub work.");
      setMessage(
        isEdit
          ? "Sub work updated successfully."
          : "Sub work saved successfully.",
      );
      const selectedWorkId = subWorkForm.WorkId;
      setEditingSubWorkId(null);
      setSubWorkForm({
        ...initialSubWorkForm,
        WorkId: selectedWorkId,
      });
      await loadSubWorksMaster(selectedWorkId);
    } catch (error) {
      setMessage(`Sub work save failed: ${error.message}`);
    } finally {
      setSavingSubWork(false);
    }
  };

  const sessionUser = () =>
    currentUser ||
    JSON.parse(sessionStorage.getItem(SESSION_KEY) || "null");

  const resetMeasurementGroupEdit = () => {
    setEditingMeasurementGroupId(null);
    setGroupNameLocked(false);
    setOriginalGroupName("");
    setMeasurementGroupForm(initialMeasurementGroupForm);
  };

  const loadMeasurementGroups = async (userOverride) => {
    const user = userOverride || sessionUser();
    if (!user?.UserId || !canAccessMeasurementGroups(user)) {
      setMeasurementGroupList([]);
      return;
    }
    setLoadingMeasurementGroups(true);
    try {
      const res = await axios.get(`${API_BASE}/api/measurement-groups`, {
        params: { userId: user.UserId },
      });
      const rows = Array.isArray(res.data?.data) ? res.data.data : [];
      setMeasurementGroupList(rows);
    } catch (err) {
      setMeasurementGroupList([]);
      setMessage(
        `Measurement groups load failed: ${
          err.response?.data?.message || err.message
        }`,
      );
    } finally {
      setLoadingMeasurementGroups(false);
    }
  };

  const onMeasurementGroupChange = (e) => {
    const { name, value, type, checked } = e.target;
    if (name === "IsActive") {
      setMeasurementGroupForm((prev) => ({
        ...prev,
        IsActive: value === "true" || value === true || checked === true,
      }));
      return;
    }
    setMeasurementGroupForm((prev) => ({
      ...prev,
      [name]: type === "checkbox" ? checked : value,
    }));
  };

  const requestGroupNameEdit = () => {
    if (!editingMeasurementGroupId || !groupNameLocked) return;
    if (window.confirm(GROUP_NAME_CHANGE_WARNING)) {
      setGroupNameLocked(false);
    }
  };

  const startMeasurementGroupEdit = (row) => {
    setEditingMeasurementGroupId(row.GroupId);
    setOriginalGroupName(row.GroupName || "");
    setGroupNameLocked(true);
    setMeasurementGroupForm({
      GroupName: row.GroupName || "",
      Percentage:
        row.Percentage === null || row.Percentage === undefined
          ? ""
          : String(row.Percentage),
      IsActive: row.IsActive !== false && row.IsActive !== "f",
      Remarks: row.Remarks || "",
      Sequence: row.Sequence ?? "",
    });
    setMessage("");
  };

  const onMeasurementGroupSubmit = async (e) => {
    e.preventDefault();
    const user = sessionUser();
    if (!canAccessMeasurementGroups(user)) {
      setMessage(
        "Measurement group save failed: you are not permitted to manage these groups.",
      );
      return;
    }
    const groupName = String(measurementGroupForm.GroupName || "").trim();
    if (!groupName) {
      setMessage("Measurement group save failed: Group Name is required.");
      return;
    }
    if (groupName.length > MEASUREMENT_GROUP_NAME_MAX) {
      setMessage(
        `Measurement group save failed: Group Name must be at most ${MEASUREMENT_GROUP_NAME_MAX} characters.`,
      );
      return;
    }
    const percentage = Number(measurementGroupForm.Percentage);
    if (
      measurementGroupForm.Percentage === "" ||
      !Number.isFinite(percentage)
    ) {
      setMessage("Measurement group save failed: Percentage must be a number.");
      return;
    }
    const remarks = String(measurementGroupForm.Remarks || "");
    if (remarks.length > MEASUREMENT_GROUP_REMARKS_MAX) {
      setMessage(
        `Measurement group save failed: Remarks must be at most ${MEASUREMENT_GROUP_REMARKS_MAX} characters.`,
      );
      return;
    }

    const isEdit = Boolean(editingMeasurementGroupId);
    const nameTaken = measurementGroupList.some(
      (row) =>
        String(row.GroupName || "").trim().toLowerCase() ===
          groupName.toLowerCase() &&
        Number(row.GroupId) !== Number(editingMeasurementGroupId || 0),
    );
    if (nameTaken) {
      const orgId = Number(user?.OrganizationId);
      setMessage(
        orgId === INDIVIDUAL_ORGANIZATION_ID
          ? `Measurement group save failed: Group Name “${groupName}” already exists for this user.`
          : `Measurement group save failed: Group Name “${groupName}” already exists for this organization.`,
      );
      return;
    }
    if (
      isEdit &&
      groupNameLocked &&
      groupName !== String(originalGroupName || "").trim()
    ) {
      setMessage(
        "Unlock Group Name with the change warning before renaming this group.",
      );
      return;
    }

    if (
      !window.confirm(
        `Please review the details.\nDo you want to ${
          isEdit ? "update this measurement group" : "save this new measurement group"
        }?`,
      )
    ) {
      setMessage("Save canceled. You can continue editing the form.");
      return;
    }

    setSavingMeasurementGroup(true);
    setMessage("");
    const payload = {
      userId: user.UserId,
      groupName,
      percentage,
      isActive: Boolean(measurementGroupForm.IsActive),
      remarks,
    };
    try {
      const res = await fetch(
        isEdit
          ? `${API_BASE}/api/measurement-groups/${editingMeasurementGroupId}`
          : `${API_BASE}/api/measurement-groups`,
        {
          method: isEdit ? "PUT" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        },
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Failed to save group.");
      setMessage(
        isEdit
          ? "Measurement group updated successfully."
          : "Measurement group saved successfully.",
      );
      resetMeasurementGroupEdit();
      await loadMeasurementGroups(user);
    } catch (error) {
      setMessage(`Measurement group save failed: ${error.message}`);
    } finally {
      setSavingMeasurementGroup(false);
    }
  };

  const persistMeasurementGroupOrder = async (orderedList) => {
    const user = sessionUser();
    if (!user?.UserId || !orderedList.length) return;
    setReorderingMeasurementGroups(true);
    try {
      await axios.put(`${API_BASE}/api/measurement-groups/reorder`, {
        userId: user.UserId,
        orderedIds: orderedList.map((row) => row.GroupId),
      });
      setMeasurementGroupList(
        orderedList.map((row, idx) => ({
          ...row,
          Sequence: idx + 1,
        })),
      );
    } catch (err) {
      console.error(err);
      alert(
        `Measurement group reorder failed: ${
          err.response?.data?.message || err.message
        }`,
      );
      loadMeasurementGroups(user);
    } finally {
      setReorderingMeasurementGroups(false);
    }
  };

  const moveMeasurementGroup = (fromGroupId, toGroupId) => {
    if (!fromGroupId || !toGroupId || fromGroupId === toGroupId) return;
    setMeasurementGroupList((prev) => {
      const fromIdx = prev.findIndex(
        (r) => Number(r.GroupId) === Number(fromGroupId),
      );
      const toIdx = prev.findIndex(
        (r) => Number(r.GroupId) === Number(toGroupId),
      );
      if (fromIdx < 0 || toIdx < 0) return prev;
      const next = [...prev];
      const [moved] = next.splice(fromIdx, 1);
      next.splice(toIdx, 0, moved);
      queueMicrotask(() => persistMeasurementGroupOrder(next));
      return next;
    });
  };

  const shiftMeasurementGroup = (groupId, direction) => {
    const fromIdx = measurementGroupList.findIndex(
      (r) => Number(r.GroupId) === Number(groupId),
    );
    const toIdx = fromIdx + direction;
    if (fromIdx < 0 || toIdx < 0 || toIdx >= measurementGroupList.length) {
      return;
    }
    moveMeasurementGroup(groupId, measurementGroupList[toIdx].GroupId);
  };

  const loadProjects = async () => {
    const user =
      currentUser || JSON.parse(sessionStorage.getItem(SESSION_KEY) || "null");
    if (!user?.OrganizationId) return;
    setLoadingProjects(true);
    try {
      const res = await axios.get(`${API_BASE}/api/load-projects`, {
        params: { org_id: user.OrganizationId },
      });
      if (res.status === 200) setProjects(res.data.data || []);
    } catch (error) {
      setMessage(`Project load failed: ${error.message}`);
    } finally {
      setLoadingProjects(false);
    }
  };

  const loadProjectMaster = async () => {
    setLoadingProjects(true);
    try {
      const res = await axios.get(`${API_BASE}/api/load-projects`);
      if (res.status === 200) setProjectMasterList(res.data.data || []);
    } catch (error) {
      setMessage(`Project load failed: ${error.message}`);
    } finally {
      setLoadingProjects(false);
    }
  };

  const loadOrgUsers = async (organizationId) => {
    const user =
      currentUser || JSON.parse(sessionStorage.getItem(SESSION_KEY) || "null");
    const orgId = organizationId || user?.OrganizationId;
    if (!orgId) {
      setOrgUsers([]);
      return;
    }
    try {
      const res = await axios.get(`${API_BASE}/api/org-users`, {
        params: { organizationId: orgId },
      });
      if (res.status === 200) setOrgUsers(Array.isArray(res.data) ? res.data : []);
    } catch (error) {
      console.error(error);
      setOrgUsers([]);
    }
  };

  const loadProjectFormOrgUsers = async (organizationId) => {
    if (!organizationId) {
      setProjectFormOrgUsers([]);
      return;
    }
    try {
      const res = await axios.get(`${API_BASE}/api/org-users`, {
        params: { organizationId },
      });
      if (res.status === 200) {
        setProjectFormOrgUsers(Array.isArray(res.data) ? res.data : []);
      }
    } catch (error) {
      console.error(error);
      setProjectFormOrgUsers([]);
    }
  };

  const loadUserTrackUsers = async (organizationId) => {
    if (!organizationId) {
      setUserTrackUsers([]);
      return;
    }
    try {
      const res = await axios.get(`${API_BASE}/api/org-users`, {
        params: { organizationId },
      });
      if (res.status === 200) {
        setUserTrackUsers(Array.isArray(res.data) ? res.data : []);
      }
    } catch (error) {
      console.error(error);
      setUserTrackUsers([]);
    }
  };

  const loadUserTrackRecord = async (organizationId, userId) => {
    if (!organizationId) {
      setUserTrackRows([]);
      setUserTrackOrgName("");
      setUserTrackUserName("");
      return;
    }
    setLoadingUserTrack(true);
    try {
      const params = { organizationId };
      if (userId) params.userId = userId;
      const res = await axios.get(`${API_BASE}/api/user-log-track`, {
        params,
      });
      setUserTrackRows(Array.isArray(res.data?.rows) ? res.data.rows : []);
      setUserTrackOrgName(res.data?.organizationName || "");
      setUserTrackUserName(res.data?.userName || "");
    } catch (error) {
      setUserTrackRows([]);
      setUserTrackOrgName("");
      setUserTrackUserName("");
      setMessage(
        `User Track Record load failed: ${error.response?.data?.message || error.message}`,
      );
    } finally {
      setLoadingUserTrack(false);
    }
  };

  const openUserWorksFromTrack = async (row) => {
    const orgId = String(userTrackOrgId || "");
    const sessionUserId = row?.UserId ? String(row.UserId) : "";
    if (!orgId || !sessionUserId) return;
    setActiveMaster("works");
    setWorkMasterFilterOrgId(orgId);
    setWorkMasterFilterUserId("");
    setWorkMasterList([]);
    resetWorkEdit();
    await loadWorkMasterUsers(orgId);
    await loadWorkMasterProjects(orgId);
    setWorkMasterFilterUserId(sessionUserId);
    await loadWorkMasterList(orgId, sessionUserId);
  };

  const loadCountries = async () => {
    try {
      const res = await axios.get(`${API_BASE}/api/countries`);
      if (res.status === 200) {
        setCountries(Array.isArray(res.data) ? res.data : []);
      }
    } catch (error) {
      console.error(error);
    }
  };

  const loadStates = async (countryId) => {
    if (!countryId) {
      setStates([]);
      return;
    }
    try {
      const res = await axios.get(`${API_BASE}/api/states`, {
        params: { countryId },
      });
      if (res.status === 200) {
        setStates(Array.isArray(res.data) ? res.data : []);
      }
    } catch (error) {
      console.error(error);
      setStates([]);
    }
  };

  const loadDistricts = async (stateId) => {
    if (!stateId) {
      setDistricts([]);
      return;
    }
    try {
      const res = await axios.get(`${API_BASE}/api/districts`, {
        params: { stateId },
      });
      if (res.status === 200) {
        setDistricts(Array.isArray(res.data) ? res.data : []);
      }
    } catch (error) {
      console.error(error);
      setDistricts([]);
    }
  };

  const loadOrganizations = async () => {
    setLoadingOrganizations(true);
    try {
      const res = await axios.get(`${API_BASE}/api/master-organizations`);
      if (res.status === 200) {
        setOrganizations(Array.isArray(res.data) ? res.data : []);
      }
    } catch (error) {
      setMessage(`Organization load failed: ${error.message}`);
    } finally {
      setLoadingOrganizations(false);
    }
  };

  const onOrganizationChange = async (e) => {
    const { name, value, type, checked } = e.target;
    const nextValue = type === "checkbox" ? checked : value;

    if (name === "OrgCountryId") {
      setOrganizationForm((prev) => ({
        ...prev,
        OrgCountryId: nextValue,
        OrgStateId: "",
        OrgDistrictId: "",
      }));
      await loadStates(nextValue);
      setDistricts([]);
      return;
    }

    if (name === "OrgStateId") {
      setOrganizationForm((prev) => ({
        ...prev,
        OrgStateId: nextValue,
        OrgDistrictId: "",
      }));
      await loadDistricts(nextValue);
      return;
    }

    setOrganizationForm((prev) => ({
      ...prev,
      [name]: nextValue,
    }));
  };

  const resetOrganizationEdit = () => {
    setEditingOrganizationId(null);
    setOrganizationForm(initialOrganizationForm);
    setStates([]);
    setDistricts([]);
  };

  const startOrganizationEdit = async (org) => {
    setEditingOrganizationId(org.OrganizationId);
    setOrganizationForm({
      OrgCode: org.OrgCode || "",
      OrgName: org.OrgName || "",
      OrgAddress: org.OrgAddress || "",
      OrgCountryId: org.OrgCountryId ? String(org.OrgCountryId) : "",
      OrgStateId: org.OrgStateId ? String(org.OrgStateId) : "",
      OrgDistrictId: org.OrgDistrictId ? String(org.OrgDistrictId) : "",
      OrgPinZip: org.OrgPinZip || "",
      OrgEmail: org.OrgEmail || "",
      OrgContact: org.OrgContact || "",
      OrgContactPerson: org.OrgContactPerson || "",
      OrgConPerDesig: org.OrgConPerDesig || "",
      DOrder: org.DOrder ?? "",
      IsActive: org.IsActive !== false,
    });
    setMessage("");
    if (org.OrgCountryId) await loadStates(org.OrgCountryId);
    else setStates([]);
    if (org.OrgStateId) await loadDistricts(org.OrgStateId);
    else setDistricts([]);
  };

  const onOrganizationSubmit = async (e) => {
    e.preventDefault();
    const isEdit = Boolean(editingOrganizationId);
    if (
      !window.confirm(
        `Please review the details.\nDo you want to ${isEdit ? "update this organization" : "save this new organization"}?`,
      )
    ) {
      setMessage("Save canceled. You can continue editing the form.");
      return;
    }

    setSavingOrganization(true);
    setMessage("");
    const payload = {
      orgCode: organizationForm.OrgCode,
      orgName: organizationForm.OrgName,
      orgAddress: organizationForm.OrgAddress,
      orgCountryId: organizationForm.OrgCountryId,
      orgStateId: organizationForm.OrgStateId,
      orgDistrictId: organizationForm.OrgDistrictId,
      orgPinZip: organizationForm.OrgPinZip,
      orgEmail: organizationForm.OrgEmail,
      orgContact: organizationForm.OrgContact,
      orgContactPerson: organizationForm.OrgContactPerson,
      orgConPerDesig: organizationForm.OrgConPerDesig,
      dOrder: organizationForm.DOrder,
      isActive: organizationForm.IsActive,
    };

    try {
      const res = await fetch(
        isEdit
          ? `${API_BASE}/api/master-organizations/${editingOrganizationId}`
          : `${API_BASE}/api/master-organizations`,
        {
          method: isEdit ? "PUT" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        },
      );
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.message || "Failed to save organization.");
      }
      setMessage(
        isEdit
          ? "Organization updated successfully."
          : "Organization saved successfully.",
      );
      resetOrganizationEdit();
      await loadOrganizations();
    } catch (error) {
      setMessage(`Organization save failed: ${error.message}`);
    } finally {
      setSavingOrganization(false);
    }
  };

  const loadUserCategories = async (organizationId) => {
    if (!organizationId) {
      setUserCategories([]);
      return;
    }
    try {
      const res = await axios.get(`${API_BASE}/api/user-categories`, {
        params: { organizationId },
      });
      if (res.status === 200) {
        setUserCategories(Array.isArray(res.data) ? res.data : []);
      }
    } catch (error) {
      console.error(error);
      setUserCategories([]);
    }
  };

  const loadUserDesignations = async (organizationId) => {
    if (!organizationId) {
      setUserDesignations([]);
      return;
    }
    try {
      const res = await axios.get(`${API_BASE}/api/designations`, {
        params: { organizationId },
      });
      if (res.status === 200) {
        setUserDesignations(Array.isArray(res.data) ? res.data : []);
      }
    } catch (error) {
      console.error(error);
      setUserDesignations([]);
    }
  };

  const loadMasterUsers = async (organizationId) => {
    const orgFilter =
      organizationId === undefined
        ? userMasterListOrgFilter
        : organizationId;
    setLoadingMasterUsers(true);
    try {
      const res = await axios.get(`${API_BASE}/api/master-users`, {
        params: orgFilter ? { organizationId: orgFilter } : {},
      });
      if (res.status === 200) {
        setMasterUsers(
          sortMasterUsers(Array.isArray(res.data) ? res.data : []),
        );
      }
    } catch (error) {
      setMessage(`User load failed: ${error.message}`);
    } finally {
      setLoadingMasterUsers(false);
    }
  };

  const onUserMasterChange = async (e) => {
    const { name, value, type, checked } = e.target;
    const nextValue = type === "checkbox" ? checked : value;

    if (name === "OrganizationId") {
      setUserMasterForm((prev) => ({
        ...prev,
        OrganizationId: nextValue,
        UserCategoryId: "",
        DesignationId: "",
      }));
      await loadUserCategories(nextValue);
      await loadUserDesignations(nextValue);
      return;
    }

    setUserMasterForm((prev) => ({
      ...prev,
      [name]: nextValue,
    }));
  };

  const resetUserMasterEdit = () => {
    setEditingUserMasterId(null);
    setUserMasterForm(initialUserMasterForm);
    setUserCategories([]);
    setUserDesignations([]);
  };

  const startUserMasterEdit = async (user) => {
    document.getElementById("user-master-card")?.scrollIntoView({
      behavior: "auto",
      block: "start",
    });
    setEditingUserMasterId(user.UserId);
    setUserMasterForm({
      OrganizationId: user.OrganizationId ? String(user.OrganizationId) : "",
      UserCategoryId: user.UserCategoryId ? String(user.UserCategoryId) : "",
      DesignationId: user.DesignationId ? String(user.DesignationId) : "",
      UserLoginName: user.UserLoginName || "",
      UserName: user.UserName || "",
      UserPWD: "",
      UserAddress: user.UserAddress || "",
      UserDateOfJoining: toDateInputValue(user.UserDateOfJoining),
      UserDateOfBirth: toDateInputValue(user.UserDateOfBirth),
      UserContact: user.UserContact || "",
      UserEmail: user.UserEmail || "",
      DateOfRelieving: toDateInputValue(user.DateOfRelieving),
      DOrder: user.DOrder ?? "",
      Remarks: user.Remarks || "",
      IsActive: user.IsActive !== false,
      MarkForDeletion: Boolean(user.MarkForDeletion),
    });
    setMessage("");
    if (user.OrganizationId) {
      await loadUserCategories(user.OrganizationId);
      await loadUserDesignations(user.OrganizationId);
    } else {
      setUserCategories([]);
      setUserDesignations([]);
    }
  };

  const onUserMasterSubmit = async (e) => {
    e.preventDefault();
    const isEdit = Boolean(editingUserMasterId);
    if (
      !window.confirm(
        `Please review the details.\nDo you want to ${isEdit ? "update this user" : "save this new user"}?`,
      )
    ) {
      setMessage("Save canceled. You can continue editing the form.");
      return;
    }

    setSavingUserMaster(true);
    setMessage("");
    const payload = {
      organizationId: userMasterForm.OrganizationId,
      userCategoryId: userMasterForm.UserCategoryId,
      designationId: userMasterForm.DesignationId,
      userLoginName: userMasterForm.UserLoginName,
      userName: userMasterForm.UserName,
      userPWD: userMasterForm.UserPWD,
      userAddress: userMasterForm.UserAddress,
      userDateOfJoining: userMasterForm.UserDateOfJoining || null,
      userDateOfBirth: userMasterForm.UserDateOfBirth || null,
      userContact: userMasterForm.UserContact,
      userEmail: userMasterForm.UserEmail,
      dateOfRelieving: userMasterForm.DateOfRelieving || null,
      dOrder: userMasterForm.DOrder,
      remarks: userMasterForm.Remarks,
      isActive: userMasterForm.IsActive,
      markForDeletion: userMasterForm.MarkForDeletion,
    };

    try {
      const res = await fetch(
        isEdit
          ? `${API_BASE}/api/master-users/${editingUserMasterId}`
          : `${API_BASE}/api/master-users`,
        {
          method: isEdit ? "PUT" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        },
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Failed to save user.");
      setMessage(
        isEdit ? "User updated successfully." : "User saved successfully.",
      );
      resetUserMasterEdit();
      await loadMasterUsers();
      await loadOrgUsers();
    } catch (error) {
      setMessage(`User save failed: ${error.message}`);
    } finally {
      setSavingUserMaster(false);
    }
  };

  const loadBranches = async (organizationId) => {
    if (!organizationId) {
      setBranches([]);
      return;
    }
    try {
      const res = await axios.get(`${API_BASE}/api/branches`, {
        params: { organizationId },
      });
      if (res.status === 200) {
        setBranches(Array.isArray(res.data) ? res.data : []);
      }
    } catch (error) {
      console.error(error);
      setBranches([]);
    }
  };

  const loadDesignationMaster = async () => {
    setLoadingDesignations(true);
    try {
      const res = await axios.get(`${API_BASE}/api/master-designations`);
      if (res.status === 200) {
        setDesignationList(Array.isArray(res.data) ? res.data : []);
      }
    } catch (error) {
      setMessage(`Designation load failed: ${error.message}`);
    } finally {
      setLoadingDesignations(false);
    }
  };

  const onDesignationMasterChange = async (e) => {
    const { name, value, type, checked } = e.target;
    const nextValue = type === "checkbox" ? checked : value;

    if (name === "OrganizationId") {
      setDesignationForm((prev) => ({
        ...prev,
        OrganizationId: nextValue,
        BranchId: "",
      }));
      await loadBranches(nextValue);
      return;
    }

    setDesignationForm((prev) => ({
      ...prev,
      [name]: nextValue,
    }));
  };

  const resetDesignationEdit = () => {
    setEditingDesignationId(null);
    setDesignationForm(initialDesignationForm);
    setBranches([]);
  };

  const startDesignationEdit = async (row) => {
    setEditingDesignationId(row.DesignationId);
    setDesignationForm({
      OrganizationId: row.OrganizationId ? String(row.OrganizationId) : "",
      DesignationName: row.DesignationName || "",
      DesignationShortName: row.DesignationShortName || "",
      BranchId: row.BranchId ? String(row.BranchId) : "",
      Remarks: row.Remarks || "",
      DOrder: row.DOrder ?? "",
      DOrder1: row.DOrder1 ?? "",
      MarkForDeletion: Boolean(row.MarkForDeletion),
    });
    setMessage("");
    if (row.OrganizationId) await loadBranches(row.OrganizationId);
    else setBranches([]);
  };

  const onDesignationMasterSubmit = async (e) => {
    e.preventDefault();
    const isEdit = Boolean(editingDesignationId);
    if (
      !window.confirm(
        `Please review the details.\nDo you want to ${isEdit ? "update this designation" : "save this new designation"}?`,
      )
    ) {
      setMessage("Save canceled. You can continue editing the form.");
      return;
    }

    setSavingDesignation(true);
    setMessage("");
    const payload = {
      organizationId: designationForm.OrganizationId,
      designationName: designationForm.DesignationName,
      designationShortName: designationForm.DesignationShortName,
      branchId: designationForm.BranchId,
      remarks: designationForm.Remarks,
      dOrder: designationForm.DOrder,
      dOrder1: designationForm.DOrder1,
      markForDeletion: designationForm.MarkForDeletion,
    };

    try {
      const res = await fetch(
        isEdit
          ? `${API_BASE}/api/master-designations/${editingDesignationId}`
          : `${API_BASE}/api/master-designations`,
        {
          method: isEdit ? "PUT" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        },
      );
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.message || "Failed to save designation.");
      }
      setMessage(
        isEdit
          ? "Designation updated successfully."
          : "Designation saved successfully.",
      );
      resetDesignationEdit();
      await loadDesignationMaster();
    } catch (error) {
      setMessage(`Designation save failed: ${error.message}`);
    } finally {
      setSavingDesignation(false);
    }
  };

  const onProjectChange = (e) => {
    const { name, value, type, checked } = e.target;
    if (name === "OrganizationId") {
      setProjectForm((prev) => ({
        ...prev,
        OrganizationId: value,
        ArchAssigned: "",
        EngrAssigned: "",
      }));
      loadProjectFormOrgUsers(value);
      return;
    }
    setProjectForm((prev) => ({
      ...prev,
      [name]: type === "checkbox" ? checked : value,
    }));
  };

  const resetProjectEdit = () => {
    setEditingProjectId(null);
    const sessionOrgId = currentUser?.OrganizationId
      ? String(currentUser.OrganizationId)
      : "";
    setProjectForm({
      ...initialProjectForm,
      OrganizationId: sessionOrgId,
    });
    if (sessionOrgId) loadProjectFormOrgUsers(sessionOrgId);
    else setProjectFormOrgUsers([]);
  };

  const startProjectEdit = (project) => {
    if (!isOrgAdminUser(currentUser) && !isSuperAdminUser(currentUser)) {
      setMessage("Only OrgAdmin or SuperAdmin can edit projects.");
      return;
    }
    const organizationId = project.OrganizationID
      ? String(project.OrganizationID)
      : currentUser?.OrganizationId
        ? String(currentUser.OrganizationId)
        : "";
    if (
      isOrgAdminUser(currentUser) &&
      !isSuperAdminUser(currentUser) &&
      currentUser?.OrganizationId &&
      Number(organizationId) !== Number(currentUser.OrganizationId)
    ) {
      setMessage("You can only edit projects for your organization.");
      return;
    }
    setEditingProjectId(project.ProjectId);
    setProjectForm({
      OrganizationId: organizationId,
      ProjectCode: project.ProjectCode || "",
      ProjectName: project.ProjectName || "",
      ClientName: project.ClientName || "",
      ClientAddress: project.ClientAddress || "",
      ClientContactInfo: project.ClientContactInfo || "",
      DOrder: project.DOrder ?? "",
      Remarks: project.Remarks || "",
      ArchAssigned: project.ArchAssigned ? String(project.ArchAssigned) : "",
      EngrAssigned: project.EngrAssigned ? String(project.EngrAssigned) : "",
      MarkForDeletion: Boolean(project.MarkForDeletion),
    });
    loadProjectFormOrgUsers(organizationId);
    setMessage("");
  };

  const onProjectSubmit = async (e) => {
    e.preventDefault();
    const user =
      currentUser || JSON.parse(sessionStorage.getItem(SESSION_KEY) || "null");
    const isSuperAdmin = isSuperAdminUser(user);
    const isOrgAdmin = isOrgAdminUser(user);
    if (!isOrgAdmin && !isSuperAdmin) {
      setMessage(
        "Project save failed: only OrgAdmin or SuperAdmin can add or update projects.",
      );
      return;
    }

    const organizationId = isSuperAdmin
      ? projectForm.OrganizationId
      : user?.OrganizationId;
    if (!organizationId) {
      setMessage("Project save failed: Organization is required.");
      return;
    }

    const isEdit = Boolean(editingProjectId);
    if (
      !window.confirm(
        `Please review the details.\nDo you want to ${isEdit ? "update this project" : "save this new project"}?`,
      )
    ) {
      setMessage("Save canceled. You can continue editing the form.");
      return;
    }

    setSavingProject(true);
    setMessage("");
    const payload = {
      projectCode: projectForm.ProjectCode,
      projectName: projectForm.ProjectName,
      organizationId,
      userId: user.UserId,
      clientName: projectForm.ClientName,
      clientAddress: projectForm.ClientAddress,
      clientContactInfo: projectForm.ClientContactInfo,
      dOrder: projectForm.DOrder,
      remarks: projectForm.Remarks,
      archAssigned: projectForm.ArchAssigned,
      engrAssigned: projectForm.EngrAssigned,
      markForDeletion: projectForm.MarkForDeletion,
    };

    try {
      const res = await fetch(
        isEdit
          ? `${API_BASE}/api/master-projects/${editingProjectId}`
          : `${API_BASE}/api/insert-project`,
        {
          method: isEdit ? "PUT" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        },
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Failed to save project.");
      setMessage(
        isEdit
          ? "Project updated successfully."
          : "Project saved successfully.",
      );
      resetProjectEdit();
      await loadProjectMaster();
      await loadProjects();
    } catch (error) {
      setMessage(`Project save failed: ${error.message}`);
    } finally {
      setSavingProject(false);
    }
  };

  const loadSubWorks = (workId) => {
    if (!workId) {
      setSubWorks([]);
      return;
    }
    axios
      .get(`${API_BASE}/api/load-sub-works/`, {
        params: {
          workId,
        },
      })
      .then((res) => {
        if (res.status === 200) setSubWorks(res.data.data || []);
      })
      .catch((err) => {
        console.error(err);
        setSubWorks([]);
      });
  };

  const listInsert = async (e) => {
    e.preventDefault();
    clearEstimationOutputs();
    if (!selectedProjectId || !selectedSubWorkId) {
      alert("Please select Work and Sub Work first.");
      return;
    }
    const newItems = selectedItems.filter(
      (id) => !checkedItemIds.includes(Number(id)),
    );
    if (newItems.length === 0) {
      alert("Please check at least one new item in the SSR Item List.");
      return;
    }
    try {
      const res = await axios.post(`${API_BASE}/api/insert-work-abstract`, {
        projectId: selectedProjectId,
        workId: selectedProjectId,
        subWorkId: selectedSubWorkId,
        items: newItems,
      });
      if (res.status === 200) {
        alert(res.data.message);
        setSelectedItems([]);
        getCheckedItems();
        getCheckedItemsList();
      }
    } catch (err) {
      console.error(err);
      alert(
        `Insert failed: ${err.response?.data?.message || err.message}`,
      );
    }
  };

  const listUpdate = async () => {
    clearEstimationOutputs();
    if (!selectedProjectId || !selectedSubWorkId) {
      alert("Please select Work and Sub Work first.");
      return;
    }
    if (!updateSelectedItems.length) {
      alert("Please check at least one item to delete.");
      return;
    }

    const subWorkName =
      subWorks.find(
        (sw) => Number(sw.SubWorkId) === Number(selectedSubWorkId),
      )?.SubWorkName || "selected Sub Work";

    const confirmMsg =
      updateSelectedItems.length === 1
        ? `This Item will be permanently deleted from ${subWorkName}`
        : `These Items will be permanently deleted from ${subWorkName}`;
    if (!window.confirm(confirmMsg)) return;

    try {
      const res = await axios.delete(`${API_BASE}/api/delete-selected-items`, {
        params: {
          workId: selectedProjectId,
          subWorkId: selectedSubWorkId,
          workAbstractIds: updateSelectedItems,
        },
      });
      alert(res.data?.message || "Checked item(s) deleted.");
      setUpdateSelectedItems([]);
      setCheckedForMeasurement(new Set());
      getCheckedItems();
      getCheckedItemsList();
    } catch (err) {
      console.error(err);
      alert(
        `Delete failed: ${err.response?.data?.message || err.message}`,
      );
    }
  };

  const getCheckedItems = () => {
    axios
      .get(`${API_BASE}/api/work-abstract-get`, {
        params: {
          workId: selectedProjectId,
          subWorkId: selectedSubWorkId,
        },
      })
      .then((res) => {
        if (res.status === 200) {
          console.log(res.data);
          const ids = res.data.data.map((row) => Number(row.ItemId));
          console.log("Checked Item Ids (from frontend): ", ids);
          setCheckedItemIds(ids);
        }
      })
      .catch(console.error);
  };

  const getCheckedItemsList = () => {
    console.log("Get checked Items List Called..//");
    if (!selectedProjectId || !selectedSubWorkId) {
      setCheckedItemsList([]);
      return;
    }
    setLoadingCheckedItems(true);
    axios
      .get(`${API_BASE}/api/get-items-checked-list`, {
        params: {
          projectId: selectedProjectId,
          workId: selectedProjectId,
          subWorkId: selectedSubWorkId,
        },
      })
      .then((res) => {
        if (res.status === 200) {
          setCheckedItemsList(res.data.data || []);
          setCheckedForMeasurement(new Set()); // reset panels on fresh load
          setUpdateSelectedItems([]);
        }
      })
      .catch((err) => {
        console.error(err);
        setCheckedItemsList([]);
      })
      .finally(() => setLoadingCheckedItems(false));
  };

  const handleViewCheckedItems = () => {
    if (!selectedProjectId || !selectedSubWorkId) {
      alert("Please select Work and Sub Work first.");
      return;
    }
    clearEstimationOutputs();
    setEstimationTab(1);
    getCheckedItemsList();
    getCheckedItems();
  };

  // Auto-load checked items whenever Work + Sub Work are selected
  useEffect(() => {
    if (!selectedProjectId || !selectedSubWorkId) {
      setCheckedItemsList([]);
      setCheckedItemIds([]);
      setMeasurementGroupsOpen(false);
      return;
    }
    getCheckedItemsList();
    getCheckedItems();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedProjectId, selectedSubWorkId]);

  const handleCopyAbstract = async () => {
    clearEstimationOutputs();
    if (!selectedProjectId) {
      alert("Please select a Work first.");
      return;
    }
    const workName =
      estimationWorksList.find(
        (work) => Number(work.MasterWorkId) === Number(selectedProjectId),
      )?.WorkName || "Selected Work";
    const copyName = `Copy Of ${workName}`;
    const proceed = window.confirm(
      `A Copy of this Work ${workName} will be created by name ${copyName}`,
    );
    if (!proceed) return;

    try {
      const res = await axios.post(`${API_BASE}/api/copy-work-abstract`, {
        workId: selectedProjectId,
        userId: currentUser?.UserId,
      });
      alert(
        res.data?.message ||
          "Copy of Selected Work successfully created",
      );
      await loadWorksMaster();
    } catch (err) {
      console.error(err);
      alert(
        `Copy Work failed: ${err.response?.data?.message || err.message}`,
      );
    }
  };

  const handleExportEstimateExcel = async (withMeasurements = false) => {
    clearEstimationOutputs();
    setExportExcelChoiceOpen(false);
    if (!selectedProjectId) {
      alert("Please select a Work first.");
      return;
    }

    try {
      const res = await axios.get(`${API_BASE}/api/export-estimate-excel`, {
        params: {
          projectId: selectedProjectId,
          withMeasurements: withMeasurements ? 1 : 0,
        },
        responseType: "blob",
      });

      const stampParts = new Intl.DateTimeFormat("en-GB", {
        timeZone: "Asia/Kolkata",
        day: "2-digit",
        month: "short",
        year: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        hourCycle: "h23",
      }).formatToParts(new Date());
      const stampPart = (type) =>
        stampParts.find((part) => part.type === type)?.value || "";
      const exportStamp = [
        stampPart("day"),
        stampPart("month").replace(".", ""),
        stampPart("year"),
        stampPart("hour"),
        stampPart("minute"),
        stampPart("second"),
      ].join("-");
      const disposition = res.headers["content-disposition"];
      let filename = `EstimateFor${selectedProjectId}On-${exportStamp}.xlsx`;
      const headerName = disposition?.match(/filename="([^"]+)"/)?.[1];
      if (headerName) filename = headerName;

      const blob = new Blob([res.data], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      console.error("Failed to export estimate excel:", err);
      let message = "Failed to export the estimate to Excel.";
      if (err.response?.data instanceof Blob) {
        try {
          const text = await err.response.data.text();
          const data = JSON.parse(text);
          if (data?.message) message = data.message;
        } catch (_) {
          /* ignore */
        }
      } else if (err.response?.data?.message) {
        message = err.response.data.message;
      }
      alert(message);
    }
  };

  const closeRecapPreparation = () => {
    if (recapPrepSaving) return;
    setRecapPrepOpen(false);
  };

  const handleGenerateRecapReport = async () => {
    clearEstimationOutputs();
    if (!selectedProjectId) {
      alert("Please select a Work first.");
      return;
    }
    setRecapPrepLoading(true);
    setRecapCharges([blankRecapCharge()]);
    setRecapPrepRows([]);
    setRecapOptions([]);
    try {
      const res = await axios.get(`${API_BASE}/api/recap-preparation`, {
        params: { projectId: selectedProjectId },
      });
      const rows = Array.isArray(res.data?.subWorks) ? res.data.subWorks : [];
      if (!rows.length) {
        alert("No Sub Works found for the selected Work.");
        return;
      }
      setRecapPrepRows(
        rows.map((row) => ({
          subWorkId: row.subWorkId,
          label: row.label,
          amount: Number(row.amount) || 0,
          isWorkPortion: row.isWorkPortion === true,
        })),
      );
      setRecapOptions(
        Array.isArray(res.data?.recapOptions) ? res.data.recapOptions : [],
      );
      setRecapPrepOpen(true);
    } catch (err) {
      alert(
        err.response?.data?.message ||
          "The Sub Work list for the recapitulation could not be loaded.",
      );
    } finally {
      setRecapPrepLoading(false);
    }
  };

  const handleShowRecapReport = async () => {
    if (!selectedProjectId) {
      alert("Please select a Work first.");
      return;
    }
    const chargeLines = recapCharges
      .map((charge) => recapChargeLine(charge, recapPrepRows, recapOptions))
      .filter(Boolean);
    setRecapPrepSaving(true);
    try {
      const res = await axios.post(
        `${API_BASE}/api/generate-recap-report`,
        {
          projectId: selectedProjectId,
          subWorks: recapPrepRows.map((row) => ({
            subWorkId: row.subWorkId,
            amount: Number(row.amount) || 0,
            isWorkPortion: row.isWorkPortion === true,
          })),
          charges: chargeLines.map((line) => ({
            recapId: line.recapId,
            percentage: line.percentage,
            applyOnWorkPortion: line.applyOnWorkPortion,
          })),
          userId: currentUser?.UserId,
        },
        { responseType: "blob" },
      );

      // Pull the filename the server sent, if present, otherwise fall back
      const disposition = res.headers["content-disposition"];
      let filename = `Work-${selectedProjectId}-Recap.pdf`;
      if (disposition) {
        const match = disposition.match(/filename="?([^"]+)"?/);
        if (match?.[1]) filename = match[1];
      }

      const blob = new Blob([res.data], { type: "application/pdf" });
      const url = window.URL.createObjectURL(blob);

      const link = document.createElement("a");
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();

      window.URL.revokeObjectURL(url);
      setRecapPrepOpen(false);
    } catch (err) {
      console.error("Failed to generate recap report:", err);
      let message = "Failed to generate the recapitulation report. Please try again.";
      if (err.response?.data instanceof Blob) {
        try {
          const text = await err.response.data.text();
          const data = JSON.parse(text);
          if (data?.message) message = data.message;
        } catch (_) {
          /* ignore */
        }
      } else if (err.response?.data?.message) {
        message = err.response.data.message;
      }
      alert(message);
    } finally {
      setRecapPrepSaving(false);
    }
  };

  const handleGenerateRateAnalysisReport = async () => {
    clearEstimationOutputs();
    if (!selectedProjectId) {
      alert("Please Select Work.");
      return;
    }

    try {
      const res = await axios.get(
        `${API_BASE}/api/generate-rate-analysis-report`,
        {
          params: { workId: selectedProjectId, userId: currentUser?.UserId },
          responseType: "blob",
        },
      );

      const disposition = res.headers["content-disposition"];
      let filename = `Work-${selectedProjectId}-RateAnalysis.pdf`;
      if (disposition) {
        const match = disposition.match(/filename="?([^"]+)"?/);
        if (match?.[1]) filename = match[1];
      }

      const blob = new Blob([res.data], { type: "application/pdf" });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      console.error("Failed to generate rate analysis report:", err);
      let message = "Failed to generate the Rate Analysis report.";
      if (err.response?.data instanceof Blob) {
        try {
          const text = await err.response.data.text();
          const data = JSON.parse(text);
          if (data?.message) message = data.message;
        } catch (_) {
          /* ignore */
        }
      } else if (err.response?.data?.message) {
        message = err.response.data.message;
      }
      alert(message);
    }
  };

  const handleGenerateLeadStatementReport = async () => {
    clearEstimationOutputs();
    if (!selectedProjectId) {
      alert("Please Select Work.");
      return;
    }

    try {
      const res = await axios.get(
        `${API_BASE}/api/generate-lead-statement-report`,
        {
          params: { workId: selectedProjectId, userId: currentUser?.UserId },
          responseType: "blob",
        },
      );

      const disposition = res.headers["content-disposition"];
      let filename = `Work-${selectedProjectId}-LeadStatement.pdf`;
      if (disposition) {
        const match = disposition.match(/filename="?([^"]+)"?/);
        if (match?.[1]) filename = match[1];
      }

      const blob = new Blob([res.data], { type: "application/pdf" });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      console.error("Failed to generate lead statement report:", err);
      let message = "Failed to generate the Lead Statement report.";
      if (err.response?.data instanceof Blob) {
        try {
          const text = await err.response.data.text();
          const data = JSON.parse(text);
          if (data?.message) message = data.message;
        } catch (_) {
          /* ignore */
        }
      } else if (err.response?.data?.message) {
        message = err.response.data.message;
      }
      alert(message);
    }
  };

  const handleGenerateMaterialConsumptionReport = async () => {
    clearEstimationOutputs();
    if (!selectedProjectId) {
      alert("Please Select Work.");
      return;
    }

    try {
      const res = await axios.get(
        `${API_BASE}/api/generate-material-consumption-report`,
        {
          params: { workId: selectedProjectId, userId: currentUser?.UserId },
          responseType: "blob",
        },
      );

      const disposition = res.headers["content-disposition"];
      let filename = `Work-${selectedProjectId}-MaterialConsumption.pdf`;
      if (disposition) {
        const match = disposition.match(/filename="?([^"]+)"?/);
        if (match?.[1]) filename = match[1];
      }

      const blob = new Blob([res.data], { type: "application/pdf" });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      console.error("Failed to generate material consumption report:", err);
      let message = "Failed to generate the Material Consumption report.";
      if (err.response?.data instanceof Blob) {
        try {
          const text = await err.response.data.text();
          const data = JSON.parse(text);
          if (data?.message) message = data.message;
        } catch (_) {
          /* ignore */
        }
      } else if (err.response?.data?.message) {
        message = err.response.data.message;
      }
      alert(message);
    }
  };

  const openCreateStamp = async () => {
    if (Number(currentUser?.OrganizationId) !== INDIVIDUAL_ORGANIZATION_ID) return;
    setStampOpen(true);
    try {
      const [optionsRes, savedRes] = await Promise.all([
        axios.get(`${API_BASE}/api/report-stamp-options`, {
          params: { userId: currentUser?.UserId },
        }),
        axios.get(`${API_BASE}/api/report-stamp`, {
          params: { userId: currentUser?.UserId },
        }),
      ]);
      const offices = optionsRes.data?.offices || [];
      setStampDesignations(optionsRes.data?.designations || []);
      setStampOffices(offices);
      const saved = savedRes.data?.stamp;
      setStampDesignationId(
        saved?.DesignationId ? String(saved.DesignationId) : "",
      );
      const savedOffice = offices.find(
        (row) =>
          String(row.Description || "") === String(saved?.OfficeDescription || ""),
      );
      setStampOfficeId(savedOffice ? String(savedOffice.OfficeId) : "");
      setStampSide(saved?.Side === "left" ? "left" : "right");
    } catch (err) {
      alert(err.response?.data?.message || "The stamp choices could not be loaded.");
    }
  };

  const saveCreateStamp = async () => {
    if (!stampDesignationId) {
      alert("Select Designation.");
      return;
    }
    if (!stampOfficeId) {
      alert("Select Office.");
      return;
    }
    if (stampSide !== "left" && stampSide !== "right") {
      alert("Select Side Right or Left.");
      return;
    }
    setStampSaving(true);
    try {
      await axios.post(`${API_BASE}/api/report-stamp`, {
        userId: currentUser?.UserId,
        designationId: Number(stampDesignationId),
        officeId: Number(stampOfficeId),
        side: stampSide,
      });
      alert("Stamp saved. It will be printed at the end of each report.");
      setStampOpen(false);
    } catch (err) {
      alert(err.response?.data?.message || "The stamp could not be saved.");
    } finally {
      setStampSaving(false);
    }
  };

  const markEstimationWorkForDeletion = async () => {
    const workId = Number(selectedProjectId);
    if (!workId) {
      window.alert("Select Work first.");
      return;
    }
    const work = estimationWorksList.find(
      (row) => Number(row.MasterWorkId) === workId,
    );
    const label = work?.WorkName || "this work";
    if (
      !window.confirm(
        "Do you really want to Delete the Work and its associated data",
      )
    ) {
      return;
    }
    setPurgingWorkId(workId);
    try {
      const res = await fetch(
        `${API_BASE}/api/master-works/${workId}/mark-for-deletion`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ userId: currentUser?.UserId }),
        },
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        window.alert(data.message || "Could not mark the work for deletion.");
        return;
      }
      setSelectedProjectId(0);
      setSelectedSubWorkId(0);
      setSubWorks([]);
      await loadWorksMaster();
      window.alert(`${label} has been Deleted`);
    } catch (err) {
      window.alert(err?.message || "Could not mark the work for deletion.");
    } finally {
      setPurgingWorkId(0);
    }
  };

  const openDeleteWork = () => {
    if (!isSuperAdminUser(currentUser)) {
      markEstimationWorkForDeletion();
      return;
    }
    setDeleteWorkOpen(true);
    setDeleteWorkOrgId("");
    setDeleteWorkUserId("");
    setDeleteWorkUsers([]);
    setDeleteWorkList([]);
    loadOrganizations();
  };

  const loadDeleteWorkUsers = async (organizationId) => {
    setDeleteWorkOrgId(organizationId);
    setDeleteWorkUserId("");
    setDeleteWorkUsers([]);
    setDeleteWorkList([]);
    if (!organizationId) return;
    try {
      const res = await axios.get(`${API_BASE}/api/org-users`, {
        params: { organizationId },
      });
      setDeleteWorkUsers(Array.isArray(res.data) ? res.data : []);
    } catch (err) {
      window.alert(err.response?.data?.message || "Could not load users.");
    }
  };

  const loadWorksForDelete = async (organizationId, ownerUserId) => {
    setDeleteWorkUserId(ownerUserId);
    setDeleteWorkList([]);
    if (!organizationId || !ownerUserId) return;
    setLoadingDeleteWorks(true);
    try {
      const res = await fetch(
        `${API_BASE}/api/works-for-delete?userId=${currentUser?.UserId}&organizationId=${organizationId}&ownerUserId=${ownerUserId}`,
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        window.alert(data.message || "Could not load works.");
        return;
      }
      setDeleteWorkList(Array.isArray(data.data) ? data.data : []);
    } catch (err) {
      window.alert(err?.message || "Could not load works.");
    } finally {
      setLoadingDeleteWorks(false);
    }
  };

  const purgeSelectedWork = async (work) => {
    if (!work?.MasterWorkId || purgingWorkId) return;
    const label = `(${work.UserName || "Unknown"}) ${work.WorkName || ""}`.trim();
    const confirmed = window.confirm(
      `Warning: Delete ${label}?\n\nAll sub-works, items, measurements, materials, leads, and standard additions for this work will be permanently deleted.`,
    );
    if (!confirmed) return;
    setPurgingWorkId(Number(work.MasterWorkId));
    try {
      const res = await fetch(
        `${API_BASE}/api/master-works/${work.MasterWorkId}/purge`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ userId: currentUser?.UserId }),
        },
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        window.alert(data.message || "Could not delete the work.");
        return;
      }
      if (Number(selectedProjectId) === Number(work.MasterWorkId)) {
        setSelectedProjectId(0);
        setSelectedSubWorkId(0);
        setSubWorks([]);
      }
      setDeleteWorkList((current) =>
        current.filter((row) => Number(row.MasterWorkId) !== Number(work.MasterWorkId)),
      );
      await loadWorksMaster();
      window.alert(`${label} has been deleted.`);
    } catch (err) {
      window.alert(err?.message || "Could not delete the work.");
    } finally {
      setPurgingWorkId(0);
    }
  };

  const handleImportCivilEstimate = async () => {
    if (importingCivilEstimate) return;
    let file;
    try {
      const { pickCivilEstimateFile } = await import("../lib/civilEstimateFile");
      file = await pickCivilEstimateFile();
    } catch (err) {
      if (err?.name === "AbortError") return;
      window.alert(
        "Select Estimate2223A.mdb from C:\\Program Files (x86)\\Civil Estimate 1",
      );
      return;
    }
    if (!file) return;
    if (file.name.toLowerCase() !== "estimate2223a.mdb") {
      window.alert(
        "Select Estimate2223A.mdb from C:\\Program Files (x86)\\Civil Estimate 1",
      );
      return;
    }
    if (!currentUser?.UserId) {
      window.alert("Please sign in again before importing.");
      return;
    }
    setImportingCivilEstimate(true);
    try {
      const keyRes = await fetch(
        `${API_BASE}/api/civil-estimate/database-key?userId=${encodeURIComponent(currentUser.UserId)}`,
      );
      const keyData = await keyRes.json().catch(() => ({}));
      if (!keyRes.ok || !keyData.key) {
        window.alert(keyData.message || "Could not open the Civil Estimate database.");
        return;
      }
      const { readCivilEstimateDatabase } = await import(
        "../lib/readCivilEstimateMdb"
      );
      const database = readCivilEstimateDatabase(
        await file.arrayBuffer(),
        keyData.key,
      );
      setCivilEstimateDb(database);
      setCivilEstimateWorks(database.works);
      setImportCivilEstimateOpen(true);
    } catch (err) {
      setImportCivilEstimateOpen(false);
      window.alert(
        err?.message ||
          "Could not read Estimate2223A.mdb. Select that file from C:\\Program Files (x86)\\Civil Estimate 1.",
      );
    } finally {
      setImportingCivilEstimate(false);
    }
  };

  const handleImportEstimateFolder = async () => {
    if (!canImportEstimate(currentUser)) return;
    window.alert("Select the Folder to be Imported …..");
    try {
      const { readImportedWorkFolder } = await import(
        "../lib/importEstimateFolder"
      );
      const imported = await readImportedWorkFolder();
      if (imported == null) return;
      if (!currentUser?.UserId) {
        window.alert("Please sign in again before importing.");
        return;
      }
      setImportEstimateNotice({
        phase: "confirm",
        headerLine: [imported.userName, "Of", imported.organisationName, "From", imported.cityName]
          .filter(Boolean)
          .join(" "),
        workName: imported.workName,
        subWorkNames: imported.subWorks,
        measurements: imported.measurements,
        details: imported.details,
        works: imported.works,
        subWorkRows: imported.subWorkRows,
      });
    } catch (err) {
      if (err?.name === "AbortError") return;
      window.alert(
        err?.message || "Unable to proceed, the Folder has incomplete Files",
      );
    }
  };

  const clearEstimatePanel = () => {
    setEstimatePanelOpen(false);
    setEstimateWorkName("");
    setEstimateRegions([]);
    setEstimateLeadGroups([]);
    setEstimateAdditionsSaved(false);
    setEstimateLeadsSaved(false);
  };

  /** Clear previous Estimation action outputs (esp. Generate Estimate panel). */
  const clearEstimationOutputs = () => {
    clearEstimatePanel();
    setMessage("");
    setGenerateReportModalOpen(false);
  };

  const resetEstimationScreen = () => {
    setSelectedProjectId(0);
    setSelectedSubWorkId(0);
    setSubWorks([]);
    setCheckedItemsList([]);
    setCheckedItemIds([]);
    setCheckedForMeasurement(new Set());
    setSelectedItems([]);
    setUpdateSelectedItems([]);
    setSelectedWorkId(0);
    setItemRegion("");
    setItemSsrYearId("");
    setItemCategoryId("");
    setSubCategoryItemId("");
    setSsrYears([]);
    setItemCategories([]);
    setSubCategories([]);
    setItemList([]);
    setEstimationItemSearch("");
    setEstimationFilterOrgId("");
    setEstimationFilterUserId("");
    setEstimationFilterUsers([]);
    if (isSuperAdminUser(currentUser)) setEstimationWorksList([]);
    setEstimationTab(0);
    setMeasurementGroupsOpen(false);
    setCheckedListDragId(null);
    clearEstimationOutputs();
  };

  useEffect(() => {
    if (activeMaster === "items") return;
    resetEstimationScreen();
  }, [activeMaster]);

  const resetRAComponentScreen = () => {
    setMaterialRegionId("");
    setMaterialSsrYearId("");
    setMaterialSsrYears([]);
    setMaterialCategoryId("");
    setMaterialSubCategoryId("");
    setMaterialCategories([]);
    setMaterialSubCategories([]);
    setMaterialItemList([]);
    setMaterialItemSearch("");
    setLoadingMaterialItems(false);
    setMaterialItemsViewed(false);
    setMaterialRALogic("CPWD");
    setSelectedMaterialItemId(null);
    setSelectedMaterialItemDescription("");
    setMaterialMasterList([]);
    setMaterialPickerSearch("");
    setMaterialComponentList([]);
    setLoadingMaterialComponents(false);
    setMaterialComponentForm(initialMaterialComponentForm);
    setMaterialDraftRows([createMaterialDraftRow()]);
    setEditingMaterialComponentId(null);
    setMaterialDetailId("");
    setMaterialDetailLines([createDetailLine()]);
    setSavingMaterialComponent(false);
  };

  useEffect(() => {
    if (activeMaster === "materials" || activeMaster === "extra-item-ra") return;
    resetRAComponentScreen();
  }, [activeMaster]);

  const handleGenerateEstimate = async (options = {}) => {
    const { resetFlow = true } = options;
    if (!selectedProjectId) {
      alert("Please select Work first.");
      return;
    }
    setLoadingEstimate(true);
    setMessage("");
    if (resetFlow) {
      // Hide previous estimate details immediately so they are not confusing
      // while fresh data loads (also used after lead save with resetFlow: false).
      clearEstimatePanel();
      setGenerateReportModalOpen(false);
      setItemList([]);
      setMessage("");
    }
    try {
      // Work-scoped: regions/years come from WorkAbstract checked items (not UI Sub Work filters).
      const res = await axios.get(`${API_BASE}/api/generate-estimate`, {
        params: { workId: selectedProjectId },
      });
      const data = res.data || {};
      setEstimateWorkName(data.work?.WorkName || "");
      setEstimateRegions(
        Array.isArray(data.regions)
          ? data.regions.map((r) => {
              const hasAddition = Boolean(r.selectedAdditionId);
              return {
                ...r,
                selectedAdditionId: hasAddition
                  ? String(r.selectedAdditionId)
                  : "",
                ApplyForLead: r.ApplyForLead !== false,
                ApplyLabourCess: hasAddition && r.ApplyLabourCess === true,
                LabourCess:
                  hasAddition &&
                  r.LabourCess !== null &&
                  r.LabourCess !== undefined
                    ? String(r.LabourCess)
                    : "",
              };
            })
          : [],
      );
      setEstimateLeadGroups(
        Array.isArray(data.leadGroups)
          ? data.leadGroups.map((g) => ({
              ...g,
              rows: (g.rows || []).map((row) => ({
                ...row,
                QuaryName: row.QuaryName || "",
                Remarks: row.Remarks || "",
                LeadDistanceKm:
                  row.LeadDistanceKm === null ||
                  row.LeadDistanceKm === undefined ||
                  row.LeadDistanceKm === ""
                    ? "0"
                    : String(row.LeadDistanceKm),
                Lead:
                  row.Lead === null || row.Lead === undefined ? null : row.Lead,
              })),
            }))
          : [],
      );
      setEstimatePanelOpen(true);
      if (
        (!data.regions || !data.regions.length) &&
        (!data.leadGroups || !data.leadGroups.length)
      ) {
        setMessage(
          "No standard additions or lead materials found for this work's abstract items.",
        );
      }
    } catch (err) {
      console.error(err);
      clearEstimatePanel();
      setLoadingEstimate(false);
      alert(
        `Generate Estimate failed: ${err.response?.data?.message || err.message}`,
      );
    } finally {
      setLoadingEstimate(false);
    }
  };

  const onEstimateAdditionChange = (regionId, additionId) => {
    setEstimateRegions((prev) =>
      prev.map((r) => {
        if (Number(r.SSRRegionId) !== Number(regionId)) return r;
        const hasAddition = Boolean(additionId);
        return {
          ...r,
          selectedAdditionId: additionId,
          // Labour Cess only applies when Description + Percentage is selected
          ApplyLabourCess: hasAddition ? r.ApplyLabourCess === true : false,
          LabourCess: hasAddition ? r.LabourCess || "" : "",
        };
      }),
    );
  };

  const onEstimateApplyForLeadChange = (regionId, applyForLead) => {
    setEstimateRegions((prev) =>
      prev.map((r) =>
        Number(r.SSRRegionId) === Number(regionId)
          ? { ...r, ApplyForLead: applyForLead }
          : r,
      ),
    );
  };

  const onEstimateApplyLabourCessChange = (regionId, applyLabourCess) => {
    setEstimateRegions((prev) =>
      prev.map((r) => {
        if (Number(r.SSRRegionId) !== Number(regionId)) return r;
        if (!r.selectedAdditionId) {
          return { ...r, ApplyLabourCess: false, LabourCess: "" };
        }
        return {
          ...r,
          ApplyLabourCess: applyLabourCess,
          LabourCess: applyLabourCess ? r.LabourCess || "" : "",
        };
      }),
    );
  };

  const onEstimateLabourCessChange = (regionId, labourCess) => {
    setEstimateRegions((prev) =>
      prev.map((r) =>
        Number(r.SSRRegionId) === Number(regionId)
          ? { ...r, LabourCess: labourCess }
          : r,
      ),
    );
  };

  const onEstimateLeadFieldChange = (regionId, materialId, field, value) => {
    setEstimateLeadGroups((prev) =>
      prev.map((group) => {
        if (Number(group.SSRRegionId) !== Number(regionId)) return group;
        return {
          ...group,
          rows: group.rows.map((row) =>
            Number(row.MaterialId) === Number(materialId)
              ? { ...row, [field]: value }
              : row,
          ),
        };
      }),
    );
  };

  const recalculateLeadForRow = async (regionId, materialId, leadDistanceKm) => {
    if (
      leadDistanceKm === "" ||
      leadDistanceKm === null ||
      leadDistanceKm === undefined ||
      Number.isNaN(Number(leadDistanceKm))
    ) {
      onEstimateLeadFieldChange(regionId, materialId, "Lead", null);
      return;
    }
    const key = `${regionId}-${materialId}`;
    setCalculatingLeadKey(key);
    try {
      const res = await axios.post(`${API_BASE}/api/calculate-lead`, {
        workId: selectedProjectId,
        materialId,
        regionId,
        leadDistanceKm: Number(leadDistanceKm),
      });
      onEstimateLeadFieldChange(regionId, materialId, "Lead", res.data.lead);
    } catch (err) {
      console.error(err);
      onEstimateLeadFieldChange(regionId, materialId, "Lead", null);
      setMessage(
        `Lead calculation failed: ${err.response?.data?.message || err.message}`,
      );
    } finally {
      setCalculatingLeadKey("");
    }
  };

  const saveEstimateStandardAdditions = async () => {
    if (!selectedProjectId) {
      alert("Please select Work first.");
      return;
    }
    const rows = [];
    for (const region of estimateRegions) {
      // Description + Percentage is optional — skip blank regions
      if (!region.selectedAdditionId) continue;
      const option = (region.options || []).find(
        (o) =>
          Number(o.MasterStandardAdditionId) ===
          Number(region.selectedAdditionId),
      );
      if (!option) {
        alert(
          `Invalid standard addition for ${region.SSRRegionName || "region"}.`,
        );
        return;
      }
      const applyLabourCess = region.ApplyLabourCess === true;
      if (applyLabourCess) {
        if (
          region.LabourCess === "" ||
          region.LabourCess === null ||
          region.LabourCess === undefined ||
          Number.isNaN(Number(region.LabourCess))
        ) {
          alert(
            `Labour Cess (%) is required for ${region.SSRRegionName || "region"} when Apply Labour Cess is Yes.`,
          );
          return;
        }
      }
      rows.push({
        SSRRegionId: region.SSRRegionId,
        Description: option.Description,
        Percentage: option.Percentage,
        ApplyForLead: region.ApplyForLead !== false,
        ApplyLabourCess: applyLabourCess,
        LabourCess: applyLabourCess ? Number(region.LabourCess) : null,
      });
    }
    if (
      !window.confirm(
        rows.length
          ? `Save ${rows.length} standard addition(s) for this work? Regions left blank will not be saved.`
          : "No Description + Percentage selected. This will clear existing Work Standard Additions for this work. Continue?",
      )
    ) {
      return;
    }

    setSavingEstimateAdditions(true);
    setMessage("");
    try {
      const res = await axios.post(`${API_BASE}/api/work-standard-additions`, {
        workId: selectedProjectId,
        rows,
      });
      const successMsg = `Standard Additions saved successfully (${res.data?.count || rows.length} row(s)). You can now save Lead Details.`;
      setEstimateAdditionsSaved(true);
      // If there are no lead materials, unlock Work Material next.
      if (!estimateLeadGroups.length) {
        setEstimateLeadsSaved(true);
      } else {
        setEstimateLeadsSaved(false);
      }
      setMessage(successMsg);
      setSavingEstimateAdditions(false);
      alert(successMsg);
    } catch (err) {
      console.error(err);
      const failMsg = `Standard addition save failed: ${err.response?.data?.message || err.message}`;
      setMessage(failMsg);
      setSavingEstimateAdditions(false);
      alert(failMsg);
    } finally {
      setSavingEstimateAdditions(false);
    }
  };

  const saveEstimateLeads = async () => {
    if (!selectedProjectId) {
      alert("Please select Work first.");
      return;
    }
    const rows = [];
    for (const group of estimateLeadGroups) {
      for (const row of group.rows || []) {
        if (
          row.LeadDistanceKm === "" ||
          row.LeadDistanceKm === null ||
          row.LeadDistanceKm === undefined ||
          Number.isNaN(Number(row.LeadDistanceKm))
        ) {
          alert(
            `Lead in Km is required for ${row.MaterialShortDescription || row.MaterialId} (${group.SSRRegionShortName || "region"}).`,
          );
          return;
        }
        rows.push({
          SSRRegionId: group.SSRRegionId,
          MaterialId: row.MaterialId,
          MaterialUnitId: row.MaterialUnitId,
          QuaryName: row.QuaryName,
          Remarks: row.Remarks,
          LeadDistanceKm: Number(row.LeadDistanceKm),
          Lead: row.Lead,
        });
      }
    }
    if (!rows.length) {
      alert("No lead materials to save for this work.");
      return;
    }
    if (!window.confirm("Save / update lead details for this work?")) return;

    setSavingEstimateLeads(true);
    setMessage("");
    try {
      const res = await axios.post(`${API_BASE}/api/work-leads`, {
        workId: selectedProjectId,
        rows,
      });
      // Refresh estimate panel after DB save completes, then notify.
      await handleGenerateEstimate({ resetFlow: false });
      const successMsg = `Lead Details saved successfully (${res.data?.count || rows.length} row(s)). You can now Populate / Update Work Material.`;
      setEstimateLeadsSaved(true);
      setMessage(successMsg);
      setSavingEstimateLeads(false);
      alert(successMsg);
    } catch (err) {
      console.error(err);
      const failMsg = `Lead save failed: ${err.response?.data?.message || err.message}`;
      setMessage(failMsg);
      setSavingEstimateLeads(false);
      alert(failMsg);
    } finally {
      setSavingEstimateLeads(false);
    }
  };

  const populateWorkMaterials = async () => {
    if (!selectedProjectId) {
      alert("Please select Work first.");
      return;
    }
    if (
      !window.confirm(
        "Populate / update Work Material and Work Abstract rates for this work?",
      )
    ) {
      return;
    }

    setSavingWorkMaterials(true);
    setMessage("");
    try {
      const res = await axios.post(`${API_BASE}/api/populate-work-materials`, {
        workId: selectedProjectId,
      });
      const successMsg =
        res.data?.message ||
        "Work Material and Work Abstract rates updated successfully.";
      setMessage(successMsg);
      setSavingWorkMaterials(false);
      alert(successMsg);
      if (estimationTab === 1) {
        getCheckedItemsList();
        getCheckedItems();
      }
    } catch (err) {
      console.error(err);
      const failMsg = `Work Material populate failed: ${err.response?.data?.message || err.message}`;
      setMessage(failMsg);
      setSavingWorkMaterials(false);
      alert(failMsg);
    } finally {
      setSavingWorkMaterials(false);
    }
  };

  const handleGenerateMeasurementReport = async () => {
    clearEstimationOutputs();
    try {
      const res = await axios.get(
        `${API_BASE}/api/generate-measurement-report`,
        {
          params: {
            projectId: selectedProjectId,
            subWorkId: selectedSubWorkId,
            userId: currentUser?.UserId,
          },
          responseType: "blob",
        },
      );

      const disposition = res.headers["content-disposition"];
      let filename = "Measurement.pdf";
      if (disposition) {
        const match = disposition.match(/filename="?([^"]+)"?/);
        if (match?.[1]) filename = match[1];
      }

      const blob = new Blob([res.data], { type: "application/pdf" });
      const url = window.URL.createObjectURL(blob);

      const link = document.createElement("a");
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();

      window.URL.revokeObjectURL(url);
    } catch (err) {
      console.error("Failed to generate measurement report:", err);
      alert("Failed to generate the measurement report. Please try again.");
    }
  };

  const handlePrintSsr = async () => {
    const printNeedsOrganisation =
      Number(printSsrRegionId) === ITEM_MASTER_ORG_ADMIN_REGION_ID;
    if (!printSsrRegionId || !printSsrYearId) {
      alert("Please select SSR Region and SSR Year.");
      return;
    }
    if (printNeedsOrganisation && !printSsrOrganizationId) {
      alert("Please select Organisation.");
      return;
    }
    setPrintingSsr(true);
    try {
      const params = {
        ssrYearId: printSsrYearId,
        regionId: printSsrRegionId,
        userId: currentUser?.UserId,
      };
      if (printNeedsOrganisation) {
        params.organizationId = printSsrOrganizationId;
      }
      if (printSsrCategoryId) params.categoryId = printSsrCategoryId;
      if (printSsrSubCategoryId) params.subCategoryId = printSsrSubCategoryId;

      const res = await axios.get(
        `${API_BASE}/api/generate-item-catalog-report`,
        {
          params,
          responseType: "blob",
        },
      );

      const disposition = res.headers["content-disposition"];
      let filename = "SSR_Catalogue.pdf";
      if (disposition) {
        const match = disposition.match(/filename="?([^"]+)"?/);
        if (match?.[1]) filename = match[1];
      }

      const blob = new Blob([res.data], { type: "application/pdf" });
      const url = window.URL.createObjectURL(blob);

      const link = document.createElement("a");
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();

      window.URL.revokeObjectURL(url);
    } catch (err) {
      console.error("Failed to print SSR:", err);
      let message = "Failed to generate the SSR report. Please try again.";
      try {
        if (err.response?.data) {
          const text = await err.response.data.text();
          const parsed = JSON.parse(text);
          if (parsed?.message) message = parsed.message;
        }
      } catch (_) {
        /* keep the generic message */
      }
      alert(message);
    } finally {
      setPrintingSsr(false);
    }
  };

  const loadPrintSsrYears = async (regionId) => {
    if (!regionId) {
      setPrintSsrYears([]);
      return;
    }
    try {
      const res = await fetch(
        `${API_BASE}/api/master-years?regionId=${encodeURIComponent(regionId)}`,
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Failed to load SSR years.");
      setPrintSsrYears(Array.isArray(data) ? data : []);
    } catch (error) {
      console.error(error);
      setPrintSsrYears([]);
    }
  };

  const loadPrintSsrCategories = async (regionId) => {
    if (!regionId) {
      setPrintSsrCategories([]);
      return;
    }
    try {
      const res = await fetch(`${API_BASE}/api/ssr-categories/${regionId}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Failed to load categories.");
      setPrintSsrCategories(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error(err);
      setPrintSsrCategories([]);
    }
  };

  const loadPrintSsrSubCategories = async (categoryId) => {
    if (!categoryId) {
      setPrintSsrSubCategories([]);
      return;
    }
    try {
      const res = await axios.get(
        `${API_BASE}/api/ssr-sub-categories/${categoryId}`,
      );
      setPrintSsrSubCategories(res.data?.data || []);
    } catch (err) {
      console.error(err);
      setPrintSsrSubCategories([]);
    }
  };

  useEffect(() => {
    loadRegions();
    loadCategories();
    loadSubCategoryMaster();
    loadUnitMaster();
    loadProjects();
    loadProjectMaster();
    loadWorksMaster();
    loadOrgUsers();
    loadCountries();
    loadOrganizations();
    loadMasterUsers();
    loadDesignationMaster();
  }, []);

  useEffect(() => {
    const saved = sessionStorage.getItem(SESSION_KEY);
    if (!saved) {
      router.replace("/");
      return;
    }
    try {
      const user = JSON.parse(saved);
      setCurrentUser(user);
      setActiveMaster(isSuperAdminUser(user) ? "regions" : "items");
      if (user?.OrganizationId) {
        setProjectForm((prev) => ({
          ...prev,
          OrganizationId: String(user.OrganizationId),
        }));
        loadProjectFormOrgUsers(user.OrganizationId);
      }
      loadWorksMaster();
      loadEstimationRegions(user);
      loadRaComponentRegions(user);
      if (!isSuperAdminUser(user)) {
        // Non-SuperAdmin Work Master list matches general works (non-deleted).
        loadWorkMasterList("", "");
      }
      if (canAccessItemMaster(user)) {
        const allowed = getItemMasterAllowedRegionId(user);
        setItemMasterForm({
          ...initialItemMasterForm,
          UserId: user.UserId ? String(user.UserId) : "",
          UserName: user.UserName || user.UserLoginName || "",
          RegionId: allowed ? String(allowed) : "",
          EffectiveDate: todayIsoDate(),
        });
        loadItemMasterYears();
        if (isSuperAdminUser(user)) {
          setSsrItemForm({
            ...initialItemMasterForm,
            UserId: user.UserId ? String(user.UserId) : "",
            UserName: user.UserName || user.UserLoginName || "",
            EffectiveDate: todayIsoDate(),
          });
        }
        if (allowed) {
          setItemMasterFilterRegionId(String(allowed));
          loadItemMasterCategories(allowed);
          loadItemMasterListCategories(allowed);
          loadItemMasterListYears(allowed);
        }
        setItemMasterList([]);
        setNonDsrMaterialForm({
          ...initialNonDsrMaterialForm,
          UserId: user.UserId ? String(user.UserId) : "",
          UserName: user.UserName || user.UserLoginName || "",
          SSRRegionId: allowed ? String(allowed) : "",
        });
        if (allowed) {
          setNonDsrMaterialFilterRegionId(String(allowed));
        }
      }
    } catch {
      sessionStorage.removeItem(SESSION_KEY);
      router.replace("/");
    }
  }, [router]);

  useEffect(() => {
    if (!currentUser?.UserId || editingItemMasterId) return;
    if (!canAccessItemMaster(currentUser)) return;
    const regionId = Number(itemMasterForm.RegionId);
    const auto =
      isOrgAdminUser(currentUser) ||
      isIndvUserUser(currentUser) ||
      regionId === ITEM_MASTER_ORG_ADMIN_REGION_ID ||
      regionId === ITEM_MASTER_INDV_USER_REGION_ID;
    if (!auto) return;
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(
          `${API_BASE}/api/master-items/next-number?userId=${encodeURIComponent(currentUser.UserId)}`,
        );
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.message || "Failed to generate Item Code.");
        }
        if (cancelled) return;
        setItemMasterForm((prev) => {
          if (prev.ItemId) return prev;
          return { ...prev, ItemCode: data.itemCode || data.itemNumber || "" };
        });
      } catch (error) {
        if (!cancelled) {
          setMessage(`Item Code could not be generated: ${error.message}`);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [
    currentUser?.UserId,
    itemMasterForm.RegionId,
    editingItemMasterId,
    itemCodePreviewNonce,
  ]);

  useEffect(() => {
    if (!currentUser?.UserId || editingNonDsrMaterialId) return;
    if (!canAccessItemMaster(currentUser)) return;
    const regionId = Number(nonDsrMaterialForm.SSRRegionId);
    const auto =
      isOrgAdminUser(currentUser) ||
      isIndvUserUser(currentUser) ||
      regionId === ITEM_MASTER_ORG_ADMIN_REGION_ID ||
      regionId === ITEM_MASTER_INDV_USER_REGION_ID;
    if (!auto) return;
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(
          `${API_BASE}/api/non-dsr-materials/next-number?userId=${encodeURIComponent(currentUser.UserId)}`,
        );
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.message || "Failed to generate Item Code.");
        }
        if (cancelled) return;
        setNonDsrMaterialForm((prev) => {
          if (prev.MaterialId) return prev;
          return { ...prev, ItemCode: data.itemCode || "" };
        });
      } catch (error) {
        if (!cancelled) {
          setMessage(`Item Code could not be generated: ${error.message}`);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [
    currentUser?.UserId,
    nonDsrMaterialForm.SSRRegionId,
    editingNonDsrMaterialId,
    nonDsrMaterialCodeNonce,
  ]);

  useEffect(() => {
    if (activeMaster !== "item-master" || !currentUser?.UserId) return;
    const listNeedsOrganisation =
      isSuperAdminUser(currentUser) &&
      Number(itemMasterFilterRegionId) === ITEM_MASTER_ORG_ADMIN_REGION_ID;
    const listNeedsUser =
      isSuperAdminUser(currentUser) &&
      Number(itemMasterFilterRegionId) === ITEM_MASTER_INDV_USER_REGION_ID;
    if (
      !itemMasterFilterRegionId ||
      !itemMasterFilterYearId ||
      (listNeedsOrganisation && !itemMasterFilterOrganizationId) ||
      (listNeedsUser && !itemMasterFilterUserId)
    ) {
      setItemMasterList([]);
      return;
    }
    let cancelled = false;
    (async () => {
      setLoadingItemMaster(true);
      try {
        const params = {
          userId: currentUser.UserId,
          regionId: itemMasterFilterRegionId,
          ssrYearId: itemMasterFilterYearId,
        };
        if (itemMasterFilterCategoryId) {
          params.categoryId = itemMasterFilterCategoryId;
        }
        if (itemMasterFilterSubCategoryId) {
          params.subCategoryId = itemMasterFilterSubCategoryId;
        }
        if (listNeedsOrganisation) {
          params.organizationId = itemMasterFilterOrganizationId;
        }
        if (listNeedsUser) {
          params.ownerUserId = itemMasterFilterUserId;
        }
        const res = await axios.get(`${API_BASE}/api/master-items`, {
          params,
        });
        if (!cancelled) {
          setItemMasterList(
            Array.isArray(res.data?.data) ? res.data.data : [],
          );
        }
      } catch (err) {
        console.error(err);
        if (!cancelled) {
          setItemMasterList([]);
          setMessage(
            `Item Master load failed: ${err.response?.data?.message || err.message}`,
          );
        }
      } finally {
        if (!cancelled) setLoadingItemMaster(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [
    activeMaster,
    currentUser?.UserId,
    itemMasterFilterRegionId,
    itemMasterFilterYearId,
    itemMasterFilterCategoryId,
    itemMasterFilterSubCategoryId,
    itemMasterFilterOrganizationId,
    itemMasterFilterUserId,
  ]);

  useEffect(() => {
    if (
      (activeMaster === "items" ||
        activeMaster === "materials" ||
        activeMaster === "extra-item-ra") &&
      currentUser?.UserId
    ) {
      loadEstimationRegions(currentUser);
      if (activeMaster === "materials" || activeMaster === "extra-item-ra") {
        loadRaComponentRegions(currentUser);
      }
    }
  }, [activeMaster, currentUser?.UserId]);

  useEffect(() => {
    if (activeMaster !== "user-track") return;
    if (!userTrackOrgId) {
      setUserTrackRows([]);
      setUserTrackOrgName("");
      setUserTrackUserName("");
      return;
    }
    loadUserTrackRecord(userTrackOrgId, userTrackUserId);
  }, [activeMaster, userTrackOrgId, userTrackUserId]);

  const loadOffices = async () => {
    if (!currentUser?.UserId) return;
    setLoadingOffices(true);
    try {
      const res = await axios.get(`${API_BASE}/api/master-offices`, {
        params: { userId: currentUser.UserId },
      });
      setOfficeList(Array.isArray(res.data) ? res.data : []);
    } catch (error) {
      setMessage(
        `Office load failed: ${error.response?.data?.message || error.message}`,
      );
    } finally {
      setLoadingOffices(false);
    }
  };

  useEffect(() => {
    if (activeMaster !== "office-master") return;
    loadOffices();
  }, [activeMaster, currentUser?.UserId]);

  const onOfficeSubmit = async (e) => {
    e.preventDefault();
    const description = officeDescription.trim();
    if (!description) {
      alert("Description is required.");
      return;
    }
    const isEdit = Boolean(editingOfficeId);
    if (
      !window.confirm(
        `Do you want to ${isEdit ? "update this office" : "save this office"}?`,
      )
    ) {
      return;
    }
    setSavingOffice(true);
    try {
      const url = isEdit
        ? `${API_BASE}/api/master-offices/${editingOfficeId}`
        : `${API_BASE}/api/master-offices`;
      const res = await axios({
        method: isEdit ? "put" : "post",
        url,
        data: { userId: currentUser?.UserId, description },
      });
      if (res.status >= 400) {
        throw new Error(res.data?.message || "Failed to save.");
      }
      setOfficeDescription("");
      setEditingOfficeId(null);
      setMessage(isEdit ? "Office updated." : "Office saved.");
      await loadOffices();
    } catch (error) {
      setMessage(
        `Office save failed: ${error.response?.data?.message || error.message}`,
      );
    } finally {
      setSavingOffice(false);
    }
  };

  useEffect(() => {
    if (activeMaster !== "measurement-groups") return;
    if (!currentUser?.UserId || !canAccessMeasurementGroups(currentUser)) {
      setMeasurementGroupList([]);
      return;
    }
    loadMeasurementGroups(currentUser);
  }, [activeMaster, currentUser?.UserId, currentUser?.OrganizationId]);

  const onLogout = () => {
    closeTrackedSession("UserLogout").finally(clearLocalSession);
  };

  const clearLocalSession = () => {
    sessionStorage.removeItem(SESSION_KEY);
    setCurrentUser(null);
    setProfileOpen(false);
    setIdleSecondsLeft(null);
    router.replace("/");
  };

  const closeTrackedSession = async (reason) => {
    try {
      const saved = sessionStorage.getItem(SESSION_KEY);
      const sessionId =
        currentUser?.SessionId ||
        (saved ? JSON.parse(saved)?.SessionId : null);
      if (!sessionId) return;
      await fetch(`${API_BASE}/api/auth/logout`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId, reason }),
        keepalive: true,
      });
    } catch (err) {
      console.error(err);
    }
  };

  const expireIdleSession = async () => {
    if (sessionExpiringRef.current) return;
    sessionExpiringRef.current = true;
    await closeTrackedSession("SessionExpired");
    clearLocalSession();
  };

  useEffect(() => {
    if (!currentUser) return;
    sessionExpiringRef.current = false;
    const idleMs = SESSION_IDLE_SECONDS * 1000;
    const warnMs = SESSION_WARNING_SECONDS * 1000;
    let lastActivity = Date.now();
    let lastHeartbeat = 0;
    let warningVisible = false;
    const sessionId = currentUser.SessionId;

    const sendHeartbeat = () => {
      if (!sessionId) return;
      const now = Date.now();
      if (now - lastHeartbeat < SESSION_HEARTBEAT_MS) return;
      lastHeartbeat = now;
      fetch(`${API_BASE}/api/auth/session-heartbeat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId }),
      })
        .then((res) => {
          if (res.status === 401) {
            expireIdleSession();
          }
        })
        .catch(() => {});
    };

    const bump = (event) => {
      if (warningVisible && event?.type === "mousemove") return;
      lastActivity = Date.now();
      warningVisible = false;
      setIdleSecondsLeft((prev) => (prev == null ? prev : null));
      sendHeartbeat();
    };
    markSessionActivityRef.current = bump;

    const events = [
      "mousedown",
      "mousemove",
      "keydown",
      "scroll",
      "touchstart",
      "click",
    ];
    events.forEach((name) =>
      window.addEventListener(name, bump, { passive: true, capture: true })
    );

    const tick = window.setInterval(() => {
      const idle = Date.now() - lastActivity;
      if (idle >= idleMs) {
        expireIdleSession();
        return;
      }
      if (idle >= warnMs) {
        warningVisible = true;
        const left = Math.max(1, Math.ceil((idleMs - idle) / 1000));
        setIdleSecondsLeft((prev) => (prev === left ? prev : left));
      }
    }, 250);

    sendHeartbeat();

    return () => {
      events.forEach((name) =>
        window.removeEventListener(name, bump, { capture: true })
      );
      window.clearInterval(tick);
      markSessionActivityRef.current = () => {};
    };
  }, [currentUser?.SessionId, currentUser?.UserId]);

  const onProfileSaved = (data) => {
    const nextUser = {
      ...currentUser,
      ...data,
      SessionId: currentUser?.SessionId,
    };
    setCurrentUser(nextUser);
    sessionStorage.setItem(SESSION_KEY, JSON.stringify(nextUser));
  };

  const onRegionChange = (e) => {
    const { name, value, type, checked } = e.target;
    setRegionForm((prev) => ({
      ...prev,
      [name]: type === "checkbox" ? checked : value,
    }));
  };

  const onCategoryChange = (e) => {
    const { name, value } = e.target;
    setCategoryForm((prev) => ({ ...prev, [name]: value }));
  };

  const onSubCategoryChange = (e) => {
    const { name, value, type, checked } = e.target;
    setSubCategoryForm((prev) => {
      if (name === "SSRRegionId") {
        return {
          ...prev,
          SSRRegionId: value,
          SSRCategoryId: "",
        };
      }
      return {
        ...prev,
        [name]: type === "checkbox" ? checked : value,
      };
    });
  };

  const onUnitChange = (e) => {
    const { name, value, type, checked } = e.target;
    setUnitForm((prev) => ({
      ...prev,
      [name]: type === "checkbox" ? checked : value,
    }));
  };

  const onRegionSubmit = async (e) => {
    e.preventDefault();
    const isEdit = Boolean(editingRegionId);
    if (
      !window.confirm(
        `Please review the details.\nDo you want to ${isEdit ? "update this region" : "save this new region"}?`,
      )
    ) {
      setMessage("Save canceled. You can continue editing the form.");
      return;
    }
    setSavingRegion(true);
    setMessage("");
    try {
      const res = await fetch(
        isEdit
          ? `${API_BASE}/api/ssr-regions/${editingRegionId}`
          : `${API_BASE}/api/ssr-regions`,
        {
          method: isEdit ? "PUT" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(regionForm),
        },
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Failed to save.");
      setMessage(
        isEdit ? "Region updated successfully." : "Region saved successfully.",
      );
      setRegionForm(initialRegionForm);
      setEditingRegionId(null);
      await loadRegions();
      await loadCategories();
    } catch (error) {
      setMessage(`Region save failed: ${error.message}`);
    } finally {
      setSavingRegion(false);
    }
  };

  const onCategorySubmit = async (e) => {
    e.preventDefault();
    const isEdit = Boolean(editingCategoryId);
    if (
      !window.confirm(
        `Please review the details.\nDo you want to ${isEdit ? "update this category" : "save this new category"}?`,
      )
    ) {
      setMessage("Save canceled. You can continue editing the form.");
      return;
    }
    setSavingCategory(true);
    setMessage("");
    try {
      const res = await fetch(
        isEdit
          ? `${API_BASE}/api/ssr-categories/${editingCategoryId}`
          : `${API_BASE}/api/ssr-categories`,
        {
          method: isEdit ? "PUT" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(categoryForm),
        },
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Failed to save.");
      setMessage(
        isEdit
          ? "Category updated successfully."
          : "Category saved successfully.",
      );
      setCategoryForm(initialCategoryForm);
      setEditingCategoryId(null);
      await loadCategories();
    } catch (error) {
      setMessage(`Category save failed: ${error.message}`);
    } finally {
      setSavingCategory(false);
    }
  };

  const onSubCategorySubmit = async (e) => {
    e.preventDefault();
    const isEdit = Boolean(editingSubCategoryId);
    if (
      !window.confirm(
        `Please review the details.\nDo you want to ${isEdit ? "update this subcategory" : "save this new subcategory"}?`,
      )
    ) {
      setMessage("Save canceled. You can continue editing the form.");
      return;
    }
    setSavingSubCategory(true);
    setMessage("");
    try {
      const payload = {
        SSRCategoryId: subCategoryForm.SSRCategoryId,
        SSRSubCategoryName: subCategoryForm.SSRSubCategoryName,
        SSRSubCategoryShortName: subCategoryForm.SSRSubCategoryShortName,
        DOrder: subCategoryForm.DOrder,
        DOrder1: subCategoryForm.DOrder1,
        Remarks: subCategoryForm.Remarks,
        MarkForDeletion: subCategoryForm.MarkForDeletion,
      };
      const res = await fetch(
        isEdit
          ? `${API_BASE}/api/ssr-sub-categories/${editingSubCategoryId}`
          : `${API_BASE}/api/ssr-sub-categories`,
        {
          method: isEdit ? "PUT" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        },
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Failed to save.");
      setMessage(
        isEdit
          ? "Subcategory updated successfully."
          : "Subcategory saved successfully.",
      );
      setSubCategoryForm(initialSubCategoryForm);
      setEditingSubCategoryId(null);
      await loadSubCategoryMaster();
    } catch (error) {
      setMessage(`Subcategory save failed: ${error.message}`);
    } finally {
      setSavingSubCategory(false);
    }
  };

  const onUnitSubmit = async (e) => {
    e.preventDefault();
    const isEdit = Boolean(editingUnitId);
    if (
      !window.confirm(
        `Please review the details.\nDo you want to ${isEdit ? "update this unit" : "save this new unit"}?`,
      )
    ) {
      setMessage("Save canceled. You can continue editing the form.");
      return;
    }
    setSavingUnit(true);
    setMessage("");
    try {
      const res = await fetch(
        isEdit
          ? `${API_BASE}/api/master-units/${editingUnitId}`
          : `${API_BASE}/api/master-units`,
        {
          method: isEdit ? "PUT" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(unitForm),
        },
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Failed to save.");
      setMessage(
        isEdit ? "Unit updated successfully." : "Unit saved successfully.",
      );
      setUnitForm(initialUnitForm);
      setEditingUnitId(null);
      await loadUnitMaster();
    } catch (error) {
      setMessage(`Unit save failed: ${error.message}`);
    } finally {
      setSavingUnit(false);
    }
  };

  const loadItemMasterYears = async () => {
    try {
      const res = await axios.get(`${API_BASE}/api/master-years`);
      setItemMasterYears(Array.isArray(res.data) ? res.data : []);
    } catch (err) {
      console.error(err);
      setItemMasterYears([]);
    }
  };

  const loadItemMasterCategories = async (regionId) => {
    if (!regionId) {
      setItemMasterCategories([]);
      return;
    }
    try {
      const res = await fetch(`${API_BASE}/api/ssr-categories/${regionId}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Failed to load categories.");
      setItemMasterCategories(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error(err);
      setItemMasterCategories([]);
    }
  };

  const loadItemMasterSubCategories = async (categoryId) => {
    if (!categoryId) {
      setItemMasterSubCategories([]);
      return;
    }
    try {
      const res = await axios.get(
        `${API_BASE}/api/ssr-sub-categories/${categoryId}`,
      );
      setItemMasterSubCategories(
        Array.isArray(res.data?.data) ? res.data.data : [],
      );
    } catch (err) {
      console.error(err);
      setItemMasterSubCategories([]);
    }
  };

  const loadItemMasterIndvUsers = async () => {
    try {
      const res = await axios.get(`${API_BASE}/api/org-users`, {
        params: { organizationId: INDIVIDUAL_ORGANIZATION_ID },
      });
      setItemMasterFilterUsers(Array.isArray(res.data) ? res.data : []);
    } catch (err) {
      console.error(err);
      setItemMasterFilterUsers([]);
    }
  };

  useEffect(() => {
    if (activeMaster !== "item-master" || !isSuperAdminUser(currentUser)) return;
    if (Number(itemMasterFilterRegionId) !== ITEM_MASTER_INDV_USER_REGION_ID) {
      return;
    }
    loadItemMasterIndvUsers();
  }, [activeMaster, currentUser?.UserId, itemMasterFilterRegionId]);

  const loadItemMasterList = async (
    user = currentUser,
    filters = {
      regionId: itemMasterFilterRegionId,
      ssrYearId: itemMasterFilterYearId,
      categoryId: itemMasterFilterCategoryId,
      subCategoryId: itemMasterFilterSubCategoryId,
      organizationId: itemMasterFilterOrganizationId,
      ownerUserId: itemMasterFilterUserId,
    },
  ) => {
    if (!user?.UserId || !canAccessItemMaster(user)) {
      setItemMasterList([]);
      return;
    }
    const regionId = filters.regionId;
    const ssrYearId = filters.ssrYearId;
    const categoryId = filters.categoryId;
    const subCategoryId = filters.subCategoryId;
    const organizationId = filters.organizationId;
    const ownerUserId = filters.ownerUserId;
    const listNeedsOrganisation =
      isSuperAdminUser(user) &&
      Number(regionId) === ITEM_MASTER_ORG_ADMIN_REGION_ID;
    const listNeedsUser =
      isSuperAdminUser(user) &&
      Number(regionId) === ITEM_MASTER_INDV_USER_REGION_ID;
    if (
      !regionId ||
      !ssrYearId ||
      (listNeedsOrganisation && !organizationId) ||
      (listNeedsUser && !ownerUserId)
    ) {
      setItemMasterList([]);
      return;
    }
    setLoadingItemMaster(true);
    try {
      const params = {
        userId: user.UserId,
        regionId,
        ssrYearId,
      };
      if (categoryId) params.categoryId = categoryId;
      if (subCategoryId) params.subCategoryId = subCategoryId;
      if (listNeedsOrganisation) params.organizationId = organizationId;
      if (listNeedsUser) params.ownerUserId = ownerUserId;
      const res = await axios.get(`${API_BASE}/api/master-items`, {
        params,
      });
      const rows = Array.isArray(res.data?.data) ? res.data.data : [];
      rows.sort((a, b) => {
        const codeA = String(a.ItemCode || "");
        const codeB = String(b.ItemCode || "");
        if (!codeA && codeB) return 1;
        if (codeA && !codeB) return -1;
        const byCode = codeA.localeCompare(codeB, undefined, {
          numeric: true,
          sensitivity: "base",
        });
        if (byCode !== 0) return byCode;
        return Number(a.ItemId) - Number(b.ItemId);
      });
      setItemMasterList(rows);
    } catch (err) {
      console.error(err);
      setItemMasterList([]);
      setMessage(
        `Item Master load failed: ${err.response?.data?.message || err.message}`,
      );
    } finally {
      setLoadingItemMaster(false);
    }
  };

  const loadItemMasterListYears = async (regionId) => {
    if (!regionId) {
      setItemMasterListYears([]);
      return;
    }
    try {
      const res = await axios.get(`${API_BASE}/api/master-years`, {
        params: { regionId },
      });
      setItemMasterListYears(Array.isArray(res.data) ? res.data : []);
    } catch (err) {
      console.error(err);
      setItemMasterListYears([]);
    }
  };

  const loadItemMasterListCategories = async (regionId) => {
    if (!regionId) {
      setItemMasterListCategories([]);
      return;
    }
    try {
      const res = await fetch(`${API_BASE}/api/ssr-categories/${regionId}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Failed to load categories.");
      setItemMasterListCategories(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error(err);
      setItemMasterListCategories([]);
    }
  };

  const loadItemMasterListSubCategories = async (categoryId) => {
    if (!categoryId) {
      setItemMasterListSubCategories([]);
      return;
    }
    try {
      const res = await axios.get(
        `${API_BASE}/api/ssr-sub-categories/${categoryId}`,
      );
      setItemMasterListSubCategories(
        Array.isArray(res.data?.data) ? res.data.data : [],
      );
    } catch (err) {
      console.error(err);
      setItemMasterListSubCategories([]);
    }
  };

  const resetItemMasterEdit = () => {
    const allowedRegionId = getItemMasterAllowedRegionId(currentUser);
    setEditingItemMasterId(null);
    setItemMasterForm({
      ...initialItemMasterForm,
      UserId: currentUser?.UserId ? String(currentUser.UserId) : "",
      UserName: currentUser?.UserName || currentUser?.UserLoginName || "",
      RegionId: allowedRegionId ? String(allowedRegionId) : "",
      EffectiveDate: todayIsoDate(),
    });
    setItemMasterCategories([]);
    setItemMasterSubCategories([]);
    if (allowedRegionId) {
      loadItemMasterCategories(allowedRegionId);
    }
    setItemCodePreviewNonce((n) => n + 1);
  };

  const itemMasterWasOpen = useRef(false);
  useEffect(() => {
    if (activeMaster === "item-master") {
      itemMasterWasOpen.current = true;
      return;
    }
    if (!itemMasterWasOpen.current) return;
    itemMasterWasOpen.current = false;
    resetItemMasterEdit();
    setItemMasterList([]);
    setItemMasterDescriptionSearch("");
    setItemMasterFilterYearId("");
    setItemMasterFilterCategoryId("");
    setItemMasterFilterSubCategoryId("");
    setItemMasterFilterOrganizationId("");
    setItemMasterFilterUserId("");
    setItemMasterFilterUsers([]);
    setItemMasterListSubCategories([]);
    const allowedRegionId = getItemMasterAllowedRegionId(currentUser);
    setItemMasterFilterRegionId(allowedRegionId ? String(allowedRegionId) : "");
  }, [activeMaster]);

  const onItemMasterChange = (e) => {
    const { name, value, type, checked } = e.target;
    const nextValue = type === "checkbox" ? checked : value;
    setItemMasterForm((prev) => {
      const next = { ...prev, [name]: nextValue };
      if (name === "ItemShortDescription") {
        next.ItemShortDescription = String(nextValue || "").slice(0, 150);
      }
      if (name === "RegionId") {
        next.CategoryId = "";
        next.SubCategoryId = "";
        const regionNum = Number(value);
        const autoRegion =
          regionNum === ITEM_MASTER_ORG_ADMIN_REGION_ID ||
          regionNum === ITEM_MASTER_INDV_USER_REGION_ID;
        if (!editingItemMasterId && !autoRegion) {
          next.ItemCode = "";
        }
        loadItemMasterCategories(value);
        setItemMasterSubCategories([]);
      }
      if (name === "CategoryId") {
        next.SubCategoryId = "";
        loadItemMasterSubCategories(value);
      }
      return next;
    });
  };

  const startItemMasterEdit = async (row) => {
    if (!isSuperAdminUser(currentUser)) {
      const allowed = getItemMasterAllowedRegionId(currentUser);
      if (!allowed || Number(row.RegionId) !== Number(allowed)) {
        alert("You can only edit NON SSR items for your allowed region.");
        return;
      }
    }
    if (
      isOrgAdminUser(currentUser) &&
      Number(row.CreatorOrganizationId) !== Number(currentUser.OrganizationId)
    ) {
      alert(
        "You can only edit NON SSR items entered by your organization.",
      );
      return;
    }
    setEditingItemMasterId(row.ItemId);
    const storedNumber = row.ItemNumber || "";
    const storedCode = row.ItemCode || "";
    const generatedInNumber =
      !storedCode && /^.+-AR-\d+$/i.test(storedNumber);
    setItemMasterForm({
      ItemId: String(row.ItemId),
      ItemCode: generatedInNumber ? storedNumber : storedCode,
      UserId: row.UserId != null ? String(row.UserId) : "",
      UserName: row.UserName || row.UserLoginName || "",
      RegionId: row.RegionId != null ? String(row.RegionId) : "",
      CategoryId: row.CategoryId != null ? String(row.CategoryId) : "",
      SubCategoryId:
        row.SubCategoryId != null ? String(row.SubCategoryId) : "",
      SSRYearId: row.SSRYearId != null ? String(row.SSRYearId) : "",
      UnitId: row.UnitId != null ? String(row.UnitId) : "",
      ItemNumber: generatedInNumber ? "" : storedNumber,
      ItemDescription: row.ItemDescription || "",
      ItemShortDescription: String(row.ItemShortDescription || "").slice(0, 150),
      CompletedRate:
        row.CompletedRate === null || row.CompletedRate === undefined
          ? ""
          : String(row.CompletedRate),
      LabourRate:
        row.LabourRate === null || row.LabourRate === undefined
          ? ""
          : String(row.LabourRate),
      PageNumber: row.PageNumber != null ? String(row.PageNumber) : "",
      EffectiveDate: String(row.EffectiveDate || "").slice(0, 10) || todayIsoDate(),
    });
    if (row.RegionId) await loadItemMasterCategories(row.RegionId);
    if (row.CategoryId) await loadItemMasterSubCategories(row.CategoryId);
  };

  const onItemMasterSubmit = async (e) => {
    e.preventDefault();
    if (!currentUser?.UserId || !canAccessItemMaster(currentUser)) {
      setMessage("Item Master save failed: not authorised.");
      return;
    }
    const isEdit = Boolean(editingItemMasterId);
    const enteredItemNumber = String(itemMasterForm.ItemNumber || "").trim();
    if (!enteredItemNumber) {
      alert("Please enter Item Number.");
      setMessage("Please enter Item Number.");
      return;
    }
    const enteredItemCode = String(itemMasterForm.ItemCode || "").trim();
    if (
      !window.confirm(
        `Please review the details.\nItem Code: ${enteredItemCode || "(auto)"}\nItem Number: ${enteredItemNumber}\nDo you want to ${isEdit ? "update this item" : "save this new item"}?`,
      )
    ) {
      setMessage("Save canceled. You can continue editing the form.");
      return;
    }
    setSavingItemMaster(true);
    setMessage("");
    const payload = {
      ...itemMasterForm,
      actingUserId: currentUser.UserId,
      userId: currentUser.UserId,
    };
    try {
      const res = await fetch(
        isEdit
          ? `${API_BASE}/api/master-items/${editingItemMasterId}`
          : `${API_BASE}/api/master-items`,
        {
          method: isEdit ? "PUT" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        },
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Failed to save item.");
      const savedId = data.data?.ItemId || "";
      const savedCode = data.data?.ItemCode || "";
      const savedNumber = data.data?.ItemNumber || "";
      setMessage(
        isEdit
          ? `Item updated successfully. Item Id ${savedId}, Item Code ${savedCode}, Item Number ${savedNumber}.`
          : `Item saved successfully. Item Id ${savedId}, Item Code ${savedCode}, Item Number ${savedNumber}.`,
      );
      resetItemMasterEdit();
      if (itemMasterFilterRegionId && itemMasterFilterYearId) {
        await loadItemMasterList(currentUser, {
          regionId: itemMasterFilterRegionId,
          ssrYearId: itemMasterFilterYearId,
          categoryId: itemMasterFilterCategoryId,
          subCategoryId: itemMasterFilterSubCategoryId,
          organizationId: itemMasterFilterOrganizationId,
          ownerUserId: itemMasterFilterUserId,
        });
      } else {
        setItemMasterList([]);
      }
    } catch (error) {
      setMessage(`Item Master save failed: ${error.message}`);
    } finally {
      setSavingItemMaster(false);
    }
  };

  const loadNonDsrMaterialYears = async () => {
    try {
      const res = await axios.get(`${API_BASE}/api/master-years`);
      setNonDsrMaterialYears(Array.isArray(res.data) ? res.data : []);
    } catch (err) {
      console.error(err);
      setNonDsrMaterialYears([]);
    }
  };

  const loadNonDsrMaterialCategories = async (regionId) => {
    if (!regionId) {
      setNonDsrMaterialCategories([]);
      return;
    }
    try {
      const res = await fetch(`${API_BASE}/api/ssr-categories/${regionId}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Failed to load categories.");
      setNonDsrMaterialCategories(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error(err);
      setNonDsrMaterialCategories([]);
    }
  };

  const loadNonDsrMaterialSubCategories = async (categoryId) => {
    if (!categoryId) {
      setNonDsrMaterialSubCategories([]);
      return;
    }
    try {
      const res = await axios.get(
        `${API_BASE}/api/ssr-sub-categories/${categoryId}`,
      );
      setNonDsrMaterialSubCategories(
        Array.isArray(res.data?.data) ? res.data.data : [],
      );
    } catch (err) {
      console.error(err);
      setNonDsrMaterialSubCategories([]);
    }
  };

  const loadNonDsrMaterialListYears = async (regionId) => {
    if (!regionId) {
      setNonDsrMaterialListYears([]);
      return;
    }
    try {
      const res = await axios.get(`${API_BASE}/api/master-years`, {
        params: { regionId },
      });
      setNonDsrMaterialListYears(Array.isArray(res.data) ? res.data : []);
    } catch (err) {
      console.error(err);
      setNonDsrMaterialListYears([]);
    }
  };

  const loadNonDsrMaterialListCategories = async (regionId) => {
    if (!regionId) {
      setNonDsrMaterialListCategories([]);
      return;
    }
    try {
      const res = await fetch(`${API_BASE}/api/ssr-categories/${regionId}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Failed to load categories.");
      setNonDsrMaterialListCategories(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error(err);
      setNonDsrMaterialListCategories([]);
    }
  };

  const loadNonDsrMaterialListSubCategories = async (categoryId) => {
    if (!categoryId) {
      setNonDsrMaterialListSubCategories([]);
      return;
    }
    try {
      const res = await axios.get(
        `${API_BASE}/api/ssr-sub-categories/${categoryId}`,
      );
      setNonDsrMaterialListSubCategories(
        Array.isArray(res.data?.data) ? res.data.data : [],
      );
    } catch (err) {
      console.error(err);
      setNonDsrMaterialListSubCategories([]);
    }
  };

  const loadNonDsrMaterialIndvUsers = async () => {
    try {
      const res = await axios.get(`${API_BASE}/api/org-users`, {
        params: { organizationId: INDIVIDUAL_ORGANIZATION_ID },
      });
      setNonDsrMaterialFilterUsers(Array.isArray(res.data) ? res.data : []);
    } catch (err) {
      console.error(err);
      setNonDsrMaterialFilterUsers([]);
    }
  };

  const loadNonDsrMaterialList = async (
    user = currentUser,
    filters = {
      regionId: nonDsrMaterialFilterRegionId,
      ssrYearId: nonDsrMaterialFilterYearId,
      categoryId: nonDsrMaterialFilterCategoryId,
      subCategoryId: nonDsrMaterialFilterSubCategoryId,
      organizationId: nonDsrMaterialFilterOrganizationId,
      ownerUserId: nonDsrMaterialFilterUserId,
    },
  ) => {
    if (!user?.UserId || !canAccessItemMaster(user)) {
      setNonDsrMaterialList([]);
      return;
    }
    const regionId = filters.regionId;
    const organizationId = filters.organizationId;
    const ownerUserId = filters.ownerUserId;
    const listNeedsOrganisation =
      isSuperAdminUser(user) &&
      Number(regionId) === ITEM_MASTER_ORG_ADMIN_REGION_ID;
    const listNeedsUser =
      isSuperAdminUser(user) &&
      Number(regionId) === ITEM_MASTER_INDV_USER_REGION_ID;
    if (
      !regionId ||
      (listNeedsOrganisation && !organizationId) ||
      (listNeedsUser && !ownerUserId)
    ) {
      setNonDsrMaterialList([]);
      return;
    }
    setLoadingNonDsrMaterial(true);
    try {
      const params = {
        userId: user.UserId,
        regionId,
        ssrYearId: filters.ssrYearId,
      };
      if (filters.categoryId) params.categoryId = filters.categoryId;
      if (filters.subCategoryId) params.subCategoryId = filters.subCategoryId;
      if (listNeedsOrganisation) params.organizationId = organizationId;
      if (listNeedsUser) params.ownerUserId = ownerUserId;
      const res = await axios.get(`${API_BASE}/api/non-dsr-materials`, {
        params,
      });
      const rows = Array.isArray(res.data?.data) ? res.data.data : [];
      rows.sort((a, b) => {
        const codeA = String(a.ItemCode || "");
        const codeB = String(b.ItemCode || "");
        if (!codeA && codeB) return 1;
        if (codeA && !codeB) return -1;
        const byCode = codeA.localeCompare(codeB, undefined, {
          numeric: true,
          sensitivity: "base",
        });
        if (byCode !== 0) return byCode;
        return Number(a.MaterialId) - Number(b.MaterialId);
      });
      setNonDsrMaterialList(rows);
    } catch (err) {
      console.error(err);
      setNonDsrMaterialList([]);
      setMessage(
        `NON DSR Material load failed: ${err.response?.data?.message || err.message}`,
      );
    } finally {
      setLoadingNonDsrMaterial(false);
    }
  };

  const resetNonDsrMaterialEdit = () => {
    const allowedRegionId = getItemMasterAllowedRegionId(currentUser);
    setEditingNonDsrMaterialId(null);
    setNonDsrMaterialForm({
      ...initialNonDsrMaterialForm,
      UserId: currentUser?.UserId ? String(currentUser.UserId) : "",
      UserName: currentUser?.UserName || currentUser?.UserLoginName || "",
      SSRRegionId: allowedRegionId ? String(allowedRegionId) : "",
    });
    setNonDsrMaterialCategories([]);
    setNonDsrMaterialSubCategories([]);
    if (allowedRegionId) loadNonDsrMaterialCategories(allowedRegionId);
    setNonDsrMaterialCodeNonce((n) => n + 1);
  };

  const onNonDsrMaterialChange = (e) => {
    const { name, value, type, checked } = e.target;
    const nextValue = type === "checkbox" ? checked : value;
    setNonDsrMaterialForm((prev) => {
      const next = { ...prev, [name]: nextValue };
      if (name === "SSRRegionId") {
        next.CategoryId = "";
        next.SubCategoryId = "";
        const regionNum = Number(value);
        const autoRegion =
          regionNum === ITEM_MASTER_ORG_ADMIN_REGION_ID ||
          regionNum === ITEM_MASTER_INDV_USER_REGION_ID;
        if (!editingNonDsrMaterialId && !autoRegion) next.ItemCode = "";
        loadNonDsrMaterialCategories(value);
        setNonDsrMaterialSubCategories([]);
      }
      if (name === "CategoryId") {
        next.SubCategoryId = "";
        loadNonDsrMaterialSubCategories(value);
      }
      if (name === "MaterialUnitId") {
        next.MaterialLocalUnitId = value;
      }
      return next;
    });
  };

  const startNonDsrMaterialEdit = async (row) => {
    if (!isSuperAdminUser(currentUser)) {
      const allowed = getItemMasterAllowedRegionId(currentUser);
      if (!allowed || Number(row.SSRRegionId) !== Number(allowed)) {
        alert("You can only edit NON SSR materials for your allowed region.");
        return;
      }
    }
    if (
      isOrgAdminUser(currentUser) &&
      Number(row.CreatorOrganizationId) !== Number(currentUser.OrganizationId)
    ) {
      alert(
        "You can only edit NON SSR materials entered by your organization.",
      );
      return;
    }
    setEditingNonDsrMaterialId(row.MaterialId);
    const storedNumber = row.ItemNumber || "";
    const storedCode = row.ItemCode || "";
    const generatedInNumber = !storedCode && /^.+-MR-\d+$/i.test(storedNumber);
    setNonDsrMaterialForm({
      MaterialId: String(row.MaterialId),
      ItemCode: generatedInNumber ? storedNumber : storedCode,
      UserId: row.UserId != null ? String(row.UserId) : "",
      UserName: row.UserName || row.UserLoginName || "",
      SSRRegionId: row.SSRRegionId != null ? String(row.SSRRegionId) : "",
      YearId: row.YearId != null ? String(row.YearId) : "",
      ItemNumber: generatedInNumber ? "" : storedNumber,
      CategoryId: row.CategoryId != null ? String(row.CategoryId) : "",
      SubCategoryId: row.SubCategoryId != null ? String(row.SubCategoryId) : "",
      MaterialDescription: row.MaterialDescription || "",
      MaterialShortDescription: row.MaterialShortDescription || "",
      MaterialUnitId:
        row.MaterialUnitId != null ? String(row.MaterialUnitId) : "",
      MaterialLocalUnitId:
        row.MaterialLocalUnitId != null ? String(row.MaterialLocalUnitId) : "",
      ConversionFactor:
        row.ConversionFactor === null || row.ConversionFactor === undefined
          ? "1"
          : String(row.ConversionFactor),
      MaterialLoadFactor:
        row.MaterialLoadFactor === null || row.MaterialLoadFactor === undefined
          ? "0"
          : String(row.MaterialLoadFactor),
      IsManual: Boolean(row.IsManual),
      MaterialRate:
        row.MaterialRate === null || row.MaterialRate === undefined
          ? ""
          : String(row.MaterialRate),
      Remarks: row.Remarks || "",
    });
    if (row.SSRRegionId) await loadNonDsrMaterialCategories(row.SSRRegionId);
    if (row.CategoryId) await loadNonDsrMaterialSubCategories(row.CategoryId);
  };

  const onNonDsrMaterialSubmit = async (e) => {
    e.preventDefault();
    if (!currentUser?.UserId || !canAccessItemMaster(currentUser)) {
      setMessage("NON DSR Material save failed: not authorised.");
      return;
    }
    const isEdit = Boolean(editingNonDsrMaterialId);
    const enteredItemNumber = String(nonDsrMaterialForm.ItemNumber || "").trim();
    if (!enteredItemNumber) {
      alert("Please enter Item Number.");
      setMessage("Please enter Item Number.");
      return;
    }
    if (!nonDsrMaterialForm.YearId) {
      alert("Please select SSR Year.");
      setMessage("Please select SSR Year.");
      return;
    }
    if (!String(nonDsrMaterialForm.MaterialDescription || "").trim()) {
      alert("Please enter Material Description.");
      setMessage("Please enter Material Description.");
      return;
    }
    if (!nonDsrMaterialForm.MaterialUnitId) {
      alert("Please select Unit.");
      setMessage("Please select Unit.");
      return;
    }
    if (!nonDsrMaterialForm.MaterialLocalUnitId) {
      alert("Please select Local Unit.");
      setMessage("Please select Local Unit.");
      return;
    }
    const enteredItemCode = String(nonDsrMaterialForm.ItemCode || "").trim();
    if (
      !window.confirm(
        `Please review the details.\nItem Code: ${enteredItemCode || "(auto)"}\nItem Number: ${enteredItemNumber}\nDo you want to ${isEdit ? "update this material" : "save this new material"}?`,
      )
    ) {
      setMessage("Save canceled. You can continue editing the form.");
      return;
    }
    setSavingNonDsrMaterial(true);
    setMessage("");
    const payload = {
      ...nonDsrMaterialForm,
      actingUserId: currentUser.UserId,
      userId: currentUser.UserId,
    };
    try {
      const res = await fetch(
        isEdit
          ? `${API_BASE}/api/non-dsr-materials/${editingNonDsrMaterialId}`
          : `${API_BASE}/api/non-dsr-materials`,
        {
          method: isEdit ? "PUT" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        },
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Failed to save material.");
      const savedId = data.data?.MaterialId || "";
      const savedCode = data.data?.ItemCode || "";
      const savedNumber = data.data?.ItemNumber || "";
      setMessage(
        isEdit
          ? `Material updated successfully. Material Id ${savedId}, Item Code ${savedCode}, Item Number ${savedNumber}.`
          : `Material saved successfully. Material Id ${savedId}, Item Code ${savedCode}, Item Number ${savedNumber}.`,
      );
      resetNonDsrMaterialEdit();
      if (nonDsrMaterialFilterRegionId) {
        await loadNonDsrMaterialList(currentUser, {
          regionId: nonDsrMaterialFilterRegionId,
          ssrYearId: nonDsrMaterialFilterYearId,
          categoryId: nonDsrMaterialFilterCategoryId,
          subCategoryId: nonDsrMaterialFilterSubCategoryId,
          organizationId: nonDsrMaterialFilterOrganizationId,
          ownerUserId: nonDsrMaterialFilterUserId,
        });
      } else {
        setNonDsrMaterialList([]);
      }
    } catch (error) {
      setMessage(`NON DSR Material save failed: ${error.message}`);
    } finally {
      setSavingNonDsrMaterial(false);
    }
  };

  useEffect(() => {
    if (activeMaster !== "non-dsr-material" || !currentUser?.UserId) return;
    if (!canAccessItemMaster(currentUser)) return;
    loadNonDsrMaterialYears();
    const formRegion = nonDsrMaterialForm.SSRRegionId;
    if (formRegion) loadNonDsrMaterialCategories(formRegion);
    if (nonDsrMaterialForm.CategoryId) {
      loadNonDsrMaterialSubCategories(nonDsrMaterialForm.CategoryId);
    }
    if (nonDsrMaterialFilterRegionId) {
      loadNonDsrMaterialListYears(nonDsrMaterialFilterRegionId);
      loadNonDsrMaterialListCategories(nonDsrMaterialFilterRegionId);
    }
    if (nonDsrMaterialFilterCategoryId) {
      loadNonDsrMaterialListSubCategories(nonDsrMaterialFilterCategoryId);
    }
  }, [activeMaster, currentUser?.UserId]);

  useEffect(() => {
    if (activeMaster !== "non-dsr-material" || !currentUser?.UserId) return;
    const listNeedsOrganisation =
      isSuperAdminUser(currentUser) &&
      Number(nonDsrMaterialFilterRegionId) === ITEM_MASTER_ORG_ADMIN_REGION_ID;
    const listNeedsUser =
      isSuperAdminUser(currentUser) &&
      Number(nonDsrMaterialFilterRegionId) === ITEM_MASTER_INDV_USER_REGION_ID;
    if (
      !nonDsrMaterialFilterRegionId ||
      (listNeedsOrganisation && !nonDsrMaterialFilterOrganizationId) ||
      (listNeedsUser && !nonDsrMaterialFilterUserId)
    ) {
      setNonDsrMaterialList([]);
      return;
    }
    loadNonDsrMaterialList(currentUser, {
      regionId: nonDsrMaterialFilterRegionId,
      ssrYearId: nonDsrMaterialFilterYearId,
      categoryId: nonDsrMaterialFilterCategoryId,
      subCategoryId: nonDsrMaterialFilterSubCategoryId,
      organizationId: nonDsrMaterialFilterOrganizationId,
      ownerUserId: nonDsrMaterialFilterUserId,
    });
  }, [
    activeMaster,
    currentUser?.UserId,
    nonDsrMaterialFilterRegionId,
    nonDsrMaterialFilterYearId,
    nonDsrMaterialFilterCategoryId,
    nonDsrMaterialFilterSubCategoryId,
    nonDsrMaterialFilterOrganizationId,
    nonDsrMaterialFilterUserId,
  ]);

  useEffect(() => {
    if (
      activeMaster !== "non-dsr-material" ||
      !isSuperAdminUser(currentUser)
    ) {
      return;
    }
    if (
      Number(nonDsrMaterialFilterRegionId) !== ITEM_MASTER_INDV_USER_REGION_ID
    ) {
      return;
    }
    loadNonDsrMaterialIndvUsers();
  }, [activeMaster, currentUser?.UserId, nonDsrMaterialFilterRegionId]);

  const startRegionEdit = (row) => {
    setActiveMaster("regions");
    setEditingRegionId(row.SSRRegionId);
    setRegionForm({
      SSRRegionName: row.SSRRegionName || "",
      SSRRegionShortName: row.SSRRegionShortName || "",
      DOrder: row.DOrder ?? "",
      DOrder1: row.DOrder1 ?? "",
      Remarks: row.Remarks || "",
      MarkForDeletion: Boolean(row.MarkForDeletion),
    });
  };

  const startCategoryEdit = (row) => {
    setActiveMaster("categories");
    setEditingCategoryId(row.SSRCategoryId);
    setCategoryForm({
      SSRRegionId: row.SSRRegionId ? String(row.SSRRegionId) : "",
      SSRCategoryName: row.SSRCategoryName || "",
      SSRCategoryShortName: row.SSRCategoryShortName || "",
      DOrder: row.DOrder ?? "",
      DOrder1: row.DOrder1 ?? "",
      Remarks: row.Remarks || "",
    });
  };

  const startSubCategoryEdit = (row) => {
    setActiveMaster("subcategories");
    setEditingSubCategoryId(row.SSRSubCategoryId);
    setSubCategoryForm({
      SSRRegionId: row.SSRRegionId ? String(row.SSRRegionId) : "",
      SSRCategoryId: row.SSRCategoryId ? String(row.SSRCategoryId) : "",
      SSRSubCategoryName: row.SSRSubCategoryName || "",
      SSRSubCategoryShortName: row.SSRSubCategoryShortName || "",
      DOrder: row.DOrder ?? "",
      DOrder1: row.DOrder1 ?? "",
      Remarks: row.Remarks || "",
      MarkForDeletion: Boolean(row.MarkForDeletion),
    });
  };

  const resetRegionEdit = () => {
    setEditingRegionId(null);
    setRegionForm(initialRegionForm);
  };

  const resetCategoryEdit = () => {
    setEditingCategoryId(null);
    setCategoryForm(initialCategoryForm);
  };

  const resetSubCategoryEdit = () => {
    setEditingSubCategoryId(null);
    setSubCategoryForm(initialSubCategoryForm);
  };

  const startUnitEdit = (row) => {
    setActiveMaster("units");
    setEditingUnitId(row.UnitId);
    setUnitForm({
      UnitName: row.UnitName || "",
      UnitShortName: row.UnitShortName || "",
      DOrder: row.DOrder ?? "",
      DOrder1: row.DOrder1 ?? "",
      Remarks: row.Remarks || "",
      MarkForDeletion: Boolean(row.MarkForDeletion),
    });
  };

  const resetUnitEdit = () => {
    setEditingUnitId(null);
    setUnitForm(initialUnitForm);
  };

  const getRegionShortNameById = (regionId) => {
    const region = regions.find(
      (item) => Number(item.SSRRegionId) === Number(regionId),
    );
    return region?.SSRRegionShortName || "";
  };

  const getCategoryNameById = (categoryId) => {
    const category = categories.find(
      (item) => Number(item.SSRCategoryId) === Number(categoryId),
    );
    return (
      category?.SSRCategoryShortName ||
      category?.SSRCategoryName ||
      ""
    );
  };

  const subCategoryFormCategories = categories.filter(
    (c) =>
      !subCategoryForm.SSRRegionId ||
      Number(c.SSRRegionId) === Number(subCategoryForm.SSRRegionId),
  );

  // Toggle measurement panel when the checkbox in Checked Items tab changes.
  // Only one item stays expanded so previous measurements collapse.
  const onCheckedItemToggle = (itemId, checked) => {
    if (checked) {
      setUpdateSelectedItems([itemId]);
      setCheckedForMeasurement(new Set([itemId]));
    } else {
      setUpdateSelectedItems((prev) => prev.filter((id) => id !== itemId));
      setCheckedForMeasurement((prev) => {
        const next = new Set(prev);
        next.delete(itemId);
        return next;
      });
    }
  };

  const collapseCheckedItemMeasurements = (itemId) => {
    setCheckedForMeasurement((prev) => {
      const next = new Set(prev);
      next.delete(itemId);
      return next;
    });
    setUpdateSelectedItems((prev) => prev.filter((id) => id !== itemId));
  };

  const persistCheckedItemOrder = async (orderedList) => {
    if (!selectedProjectId || !selectedSubWorkId || !orderedList.length) return;
    setReorderingCheckedList(true);
    try {
      await axios.put(`${API_BASE}/api/work-abstract/reorder`, {
        workId: selectedProjectId,
        projectId: selectedProjectId,
        subWorkId: selectedSubWorkId,
        orderedIds: orderedList.map((row) => row.WorkAbstractId),
      });
      setCheckedItemsList(
        orderedList.map((row, idx) => ({
          ...row,
          Sequence: idx + 1,
        })),
      );
    } catch (err) {
      console.error(err);
      alert(
        `Reorder failed: ${err.response?.data?.message || err.message}`,
      );
      getCheckedItemsList();
    } finally {
      setReorderingCheckedList(false);
    }
  };

  const moveCheckedItem = (fromAbstractId, toAbstractId) => {
    if (!fromAbstractId || !toAbstractId || fromAbstractId === toAbstractId) {
      return;
    }
    setCheckedItemsList((prev) => {
      const fromIdx = prev.findIndex(
        (r) => Number(r.WorkAbstractId) === Number(fromAbstractId),
      );
      const toIdx = prev.findIndex(
        (r) => Number(r.WorkAbstractId) === Number(toAbstractId),
      );
      if (fromIdx < 0 || toIdx < 0) return prev;
      const next = [...prev];
      const [moved] = next.splice(fromIdx, 1);
      next.splice(toIdx, 0, moved);
      queueMicrotask(() => persistCheckedItemOrder(next));
      return next;
    });
  };

  const isSuperAdmin = isSuperAdminUser(currentUser);
  const isOrgAdmin = isOrgAdminUser(currentUser);
  const isIndvUser = isIndvUserUser(currentUser);
  const canManageProjects = isOrgAdmin || isSuperAdmin;
  const canManageMaterials = canAccessRaComponent(currentUser);
  const canManageExtraItemRa = canAccessExtraItemRa(currentUser);
  const canManageItemMaster = canAccessItemMaster(currentUser);
  const itemNumberIsAuto =
    !isSuperAdmin ||
    Number(itemMasterForm.RegionId) === ITEM_MASTER_ORG_ADMIN_REGION_ID ||
    Number(itemMasterForm.RegionId) === ITEM_MASTER_INDV_USER_REGION_ID;
  const nonDsrMaterialCodeIsAuto =
    !isSuperAdmin ||
    Number(nonDsrMaterialForm.SSRRegionId) === ITEM_MASTER_ORG_ADMIN_REGION_ID ||
    Number(nonDsrMaterialForm.SSRRegionId) === ITEM_MASTER_INDV_USER_REGION_ID;
  const unitOptions = [...unitList].sort((a, b) =>
    String(a.UnitShortName || a.UnitName || "").localeCompare(
      String(b.UnitShortName || b.UnitName || ""),
    ),
  );
  const canManageMeasurementGroups = canAccessMeasurementGroups(currentUser);
  const visibleSuperAdminMenu = isSuperAdmin
    ? superAdminMenu.filter((item) => item.id !== "extra-item-ra")
    : [];
  const extraItemMenuItem = superAdminMenu.find(
    (item) => item.id === "extra-item-ra",
  );
  const visibleSharedMenu = [
    ...allUsersMenu.filter((item) => {
      if (item.id === "item-master" || item.id === "non-dsr-material") {
        return canManageItemMaster;
      }
      if (item.id === "measurement-groups") {
        return canManageMeasurementGroups;
      }
      return true;
    }),
    ...(canManageExtraItemRa && extraItemMenuItem ? [extraItemMenuItem] : []),
  ];
  const itemMasterAllowedRegionId = getItemMasterAllowedRegionId(currentUser);
  const activeRegions = regions.filter((r) => !r.MarkForDeletion);
  const itemMasterRegionOptions = isSuperAdmin
    ? activeRegions
    : activeRegions.filter(
        (r) => Number(r.SSRRegionId) === Number(itemMasterAllowedRegionId),
      );
  const ssrItemRegionOptions = activeRegions.filter(
    (r) =>
      Number(r.SSRRegionId) !== ITEM_MASTER_ORG_ADMIN_REGION_ID &&
      Number(r.SSRRegionId) !== ITEM_MASTER_INDV_USER_REGION_ID,
  );
  const itemMasterRoleBanner = isOrgAdmin
    ? "Organization Admins can only add, list, and edit NON SSR items entered by their organization"
    : isIndvUser
      ? "Individual Users can only add data for NON SSR items"
      : "";
  const nonDsrMaterialRoleBanner = isOrgAdmin
    ? "Organization Admins can only add, list, and edit NON SSR materials entered by their organization"
    : isIndvUser
      ? "Individual Users can only add data for NON SSR materials"
      : "";
  const listedCategories = categoryListRegionId
    ? categories.filter(
        (c) => String(c.SSRRegionId) === String(categoryListRegionId),
      )
    : [];
  const subCategoryListCategoryOptions = subCategoryListRegionId
    ? categories.filter(
        (c) => String(c.SSRRegionId) === String(subCategoryListRegionId),
      )
    : [];
  const listedSubCategories =
    subCategoryListRegionId && subCategoryListCategoryId
      ? subCategoryList.filter(
          (row) =>
            String(row.SSRRegionId) === String(subCategoryListRegionId) &&
            String(row.SSRCategoryId) === String(subCategoryListCategoryId),
        )
      : [];
  const activeMasterMeta = mastersMenu.find((m) => m.id === activeMaster);
  const isErrorMessage = /failed/i.test(message);
  const sessionOrgId = currentUser?.OrganizationId
    ? String(currentUser.OrganizationId)
    : "";
  const sessionOrgName =
    organizations.find(
      (org) => Number(org.OrganizationId) === Number(sessionOrgId),
    )?.OrgName ||
    currentUser?.OrgName ||
    sessionOrgId;
  const filteredProjectMasterList = (
    isSuperAdmin ? projectMasterList : projects
  ).filter(
    (p) =>
      !isSuperAdmin ||
      !projectListOrgFilter ||
      Number(p.OrganizationID) === Number(projectListOrgFilter),
  );

  const renderMenuItem = (
    item,
    { forceDisabled = false, disabledTitle = "Available only for SuperAdmin" } = {},
  ) => {
    const isActive = activeMaster === item.id;
    const isUpcoming = item.status === "upcoming";
    const isDisabled = forceDisabled || isUpcoming;
    return (
      <button
        key={item.id}
        type="button"
        disabled={isDisabled}
        onClick={() => setActiveMaster(item.id)}
        style={{
          display: "flex",
          alignItems: "center",
          gap: 10,
          width: "100%",
          textAlign: "left",
          padding: "9px 10px",
          borderRadius: 8,
          border: "none",
          background: isActive && !isDisabled ? theme.colors.accent : "transparent",
          color: isDisabled ? "#5D7590" : "#fff",
          fontWeight: isActive && !isDisabled ? 700 : 500,
          fontSize: 13.5,
          cursor: isDisabled ? "not-allowed" : "pointer",
          whiteSpace: "nowrap",
          opacity: forceDisabled ? 0.55 : 1,
        }}
        title={
          forceDisabled
            ? disabledTitle
            : isUpcoming
              ? "Coming soon"
              : item.label
        }
      >
        <span style={{ fontSize: 15 }}>{item.icon}</span>
        <span style={{ flex: 1 }}>{item.label}</span>
        {forceDisabled ? (
          <span
            style={{
              fontSize: 9.5,
              fontWeight: 700,
              letterSpacing: "0.04em",
              textTransform: "uppercase",
              color: "#8FA9C7",
              border: "1px solid #2C4A69",
              borderRadius: 999,
              padding: "2px 6px",
            }}
          >
            Admin
          </span>
        ) : (
          isUpcoming && (
            <span
              style={{
                fontSize: 9.5,
                fontWeight: 700,
                letterSpacing: "0.04em",
                textTransform: "uppercase",
                color: "#8FA9C7",
                border: "1px solid #2C4A69",
                borderRadius: 999,
                padding: "2px 6px",
              }}
            >
              Soon
            </span>
          )
        )}
      </button>
    );
  };

  // ── Render ────────────────────────────────────────────────────────────────

  return (
    <>
      <Head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link
          href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans:wght@400;500;600;700&family=IBM+Plex+Mono:wght@400;500;600&display=swap"
          rel="stylesheet"
        />
      </Head>

      <EstimateWaitOverlay
        message={
          savingWorkMaterials
            ? "Updating rate analysis. Please wait…"
            : savingEstimateLeads
              ? "Saving lead details. Please wait…"
              : savingEstimateAdditions
                ? "Saving standard additions. Please wait…"
                : loadingEstimate
                  ? "Generating estimate. Please wait…"
                  : ""
        }
      />

      {idleSecondsLeft != null && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="idle-timeout-title"
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 5000,
            background: "rgba(15, 42, 68, 0.55)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: 24,
          }}
        >
          <div
            style={{
              width: "100%",
              maxWidth: 420,
              background: "#fff",
              borderRadius: 12,
              border: "1px solid #E1DCCC",
              boxShadow: "0 16px 48px rgba(19, 35, 57, 0.28)",
              padding: "28px 28px 22px",
              textAlign: "center",
            }}
          >
            <div
              id="idle-timeout-title"
              style={{
                fontWeight: 700,
                fontSize: 18,
                color: "#132339",
                marginBottom: 8,
              }}
            >
              Session expiring
            </div>
            <p
              style={{
                margin: "0 0 18px",
                color: "#5B6B7C",
                fontSize: 14,
                lineHeight: 1.5,
              }}
            >
              You have been idle. You will be logged out in
            </p>
            <div
              style={{
                fontFamily: theme.font.mono,
                fontSize: 48,
                fontWeight: 600,
                color: "#C2410C",
                lineHeight: 1,
                marginBottom: 20,
              }}
            >
              {idleSecondsLeft}
              <span
                style={{
                  display: "block",
                  marginTop: 6,
                  fontSize: 13,
                  fontWeight: 500,
                  color: "#5B6B7C",
                  fontFamily: theme.font.display,
                }}
              >
                second{idleSecondsLeft === 1 ? "" : "s"}
              </span>
            </div>
            <button
              type="button"
              onClick={() => markSessionActivityRef.current()}
              style={{
                width: "100%",
                padding: "11px 16px",
                borderRadius: 8,
                border: "none",
                background: theme.colors.accent,
                color: "#fff",
                fontWeight: 600,
                fontSize: 14,
                cursor: "pointer",
              }}
            >
              Continue working
            </button>
          </div>
        </div>
      )}

      <style jsx global>{`
        * {
          box-sizing: border-box;
        }
        html,
        body {
          margin: 0;
          background: ${theme.colors.paper};
        }
        input,
        select,
        button {
          font-family: ${theme.font.display};
        }
        input:focus,
        select:focus,
        button:focus-visible {
          outline: 2px solid ${theme.colors.accent};
          outline-offset: 1px;
        }
        .wrms-table {
          width: 100%;
          border-collapse: collapse;
          font-size: 13.5px;
        }
        .wrms-table thead th {
          text-align: left;
          font-size: 11px;
          font-weight: 700;
          text-transform: uppercase;
          letter-spacing: 0.06em;
          color: #fff;
          background: ${theme.colors.navy};
          padding: 11px 12px;
        }
        .wrms-table tbody td {
          padding: 10px 12px;
          border-bottom: 1px solid ${theme.colors.line};
        }
        .wrms-table tbody tr:nth-child(even) {
          background: #fbfaf5;
        }
        .wrms-table tbody tr:hover {
          background: ${theme.colors.accentSoft};
        }
        .extra-item-ra section {
          background: #F7FBFF;
          border-color: #D3E4F6;
          box-shadow: 0 8px 24px rgba(47, 125, 225, 0.06);
        }
        .extra-item-ra .wrms-table thead th {
          background: #6FA0D4;
        }
        .extra-item-ra .wrms-table tbody tr:nth-child(even) {
          background: #F3F8FD;
        }
        .extra-item-ra .wrms-table tbody tr:hover {
          background: #E5F1FB;
        }
        .wrms-shell {
          display: flex;
          min-height: 100vh;
        }
        .wrms-aside {
          width: 232px;
          flex-shrink: 0;
        }
        @media (max-width: 860px) {
          .wrms-shell {
            flex-direction: column;
          }
          .wrms-aside {
            width: 100%;
            position: static !important;
            height: auto !important;
          }
          .wrms-nav-list {
            display: flex !important;
            overflow-x: auto;
            gap: 6px;
          }
        }
      `}</style>

      <div
        className="wrms-shell"
        style={{ fontFamily: theme.font.display, color: theme.colors.ink }}
      >
        {/* ── Sidebar ── */}
        <aside
          className="wrms-aside"
          style={{
            background: theme.colors.navy,
            color: "#fff",
            padding: "26px 16px 16px",
            position: "sticky",
            top: 0,
            height: "100vh",
            display: "flex",
            flexDirection: "column",
            overflow: "hidden",
          }}
        >
          <div style={{ padding: "0 10px", marginBottom: 28, flexShrink: 0 }}>
            <div
              style={{
                fontSize: 10.5,
                letterSpacing: "0.16em",
                textTransform: "uppercase",
                color: "#8FA9C7",
              }}
            >
              SoftChariot
            </div>
            <div style={{ fontSize: 17, fontWeight: 700, marginTop: 2 }}>
              Estimate Workspace
            </div>
          </div>

          <div
            className="wrms-nav-list"
            style={{
              display: "grid",
              gap: 3,
              flex: 1,
              overflowY: "auto",
              alignContent: "start",
              minHeight: 0,
            }}
          >
            {visibleSuperAdminMenu.length > 0 && (
              <div
                style={{
                  fontSize: 10.5,
                  fontWeight: 700,
                  letterSpacing: "0.1em",
                  textTransform: "uppercase",
                  color: "#8FA9C7",
                  padding: "2px 4px 6px",
                }}
              >
                SuperAdmin
              </div>
            )}
            {visibleSuperAdminMenu.map((item) => renderMenuItem(item))}

            <div
              style={{
                fontSize: 10.5,
                fontWeight: 700,
                letterSpacing: "0.1em",
                textTransform: "uppercase",
                color: "#8FA9C7",
                padding: visibleSuperAdminMenu.length > 0 ? "14px 4px 6px" : "2px 4px 6px",
                marginTop: visibleSuperAdminMenu.length > 0 ? 6 : 0,
                borderTop:
                  visibleSuperAdminMenu.length > 0
                    ? `1px solid ${theme.colors.navyLine}`
                    : "none",
              }}
            >
              All Users
            </div>
            {visibleSharedMenu.map((item) => renderMenuItem(item))}
          </div>

          {currentUser && (
            <div
              style={{
                flexShrink: 0,
                marginTop: 16,
                paddingTop: 14,
                borderTop: `1px solid ${theme.colors.navyLine}`,
              }}
            >
              <div
                style={{
                  fontSize: 10.5,
                  fontWeight: 700,
                  letterSpacing: "0.1em",
                  textTransform: "uppercase",
                  color: "#8FA9C7",
                  marginBottom: 10,
                  padding: "0 4px",
                }}
              >
                User Profile
              </div>
              <button
                type="button"
                onClick={() => setProfileOpen(true)}
                style={{
                  display: "flex",
                  gap: 10,
                  alignItems: "center",
                  width: "100%",
                  padding: "10px",
                  borderRadius: 10,
                  border: "none",
                  background: theme.colors.navySoft,
                  color: "#fff",
                  cursor: "pointer",
                  textAlign: "left",
                  marginBottom: 10,
                }}
                title="Open user profile"
              >
                <div
                  style={{
                    width: 36,
                    height: 36,
                    borderRadius: "50%",
                    background: theme.colors.accent,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    fontWeight: 700,
                    fontSize: 14,
                    flexShrink: 0,
                  }}
                >
                  {(currentUser.UserName || "?").charAt(0).toUpperCase()}
                </div>
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div
                    style={{
                      fontWeight: 700,
                      fontSize: 13.5,
                      lineHeight: 1.3,
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                      whiteSpace: "nowrap",
                    }}
                  >
                    {currentUser.UserName}
                  </div>
                  <div
                    style={{
                      fontSize: 11,
                      color: "#8FA9C7",
                      marginTop: 2,
                    }}
                  >
                    View profile
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={onLogout}
                style={{
                  width: "100%",
                  padding: "9px 12px",
                  borderRadius: 8,
                  border: "1px solid #2C4A69",
                  background: "transparent",
                  color: "#fff",
                  fontWeight: 600,
                  fontSize: 13.5,
                  cursor: "pointer",
                }}
              >
                Logout
              </button>
            </div>
          )}
        </aside>

        {/* ── Main content ── */}
        <main style={{ flex: 1, padding: "36px 44px", maxWidth: 1160 }}>
          <div style={{ marginBottom: 22 }}>
            <div
              style={{
                fontSize: 11,
                fontWeight: 700,
                letterSpacing: "0.09em",
                textTransform: "uppercase",
                color: theme.colors.accent,
              }}
            >
              {activeMaster === "items"
                ? "Process Estimate"
                : `Masters${activeMasterMeta ? ` · ${activeMasterMeta.label}` : ""}`}
            </div>
            <h1
              style={{
                margin: "4px 0 6px",
                fontSize: 28,
                color: theme.colors.ink,
              }}
            >
              {activeMaster === "items"
                ? "Estimate Management"
                : activeMaster === "item-master"
                  ? "NON SSR Item Management"
                  : "Masters Management"}
            </h1>
            <p style={{ margin: 0, color: theme.colors.inkSoft, fontSize: 14 }}>
              {activeMaster === "items"
                ? "Select Work, Sub Work, SSR Region and SSR Year. SSR Category and SSR Sub Category are also required, except when SSR Region 3 or 4 is selected."
                : activeMaster === "item-master"
                  ? "Manage the NON SSR Items here"
                  : "Manage the reference data behind your estimates — regions, categories, items, works and sub-works."}
            </p>
          </div>

          {message && (
            <div
              style={{
                padding: "11px 16px",
                marginBottom: 20,
                borderRadius: 8,
                fontSize: 13.5,
                background: isErrorMessage
                  ? theme.colors.redSoft
                  : theme.colors.greenSoft,
                color: isErrorMessage ? theme.colors.red : theme.colors.green,
                border: `1px solid ${isErrorMessage ? "#F0C6C2" : "#C9E6D3"}`,
              }}
            >
              {message}
            </div>
          )}

          {/* ── Organizations ── */}
          {activeMaster === "organizations" && isSuperAdmin && (
            <Card
              eyebrow="Master · Organization"
              title={
                editingOrganizationId
                  ? `Edit organization #${editingOrganizationId}`
                  : "Organization Master"
              }
              subtitle="Create and maintain organizations (MasterOrganization)."
            >
              <FormShell onSubmit={onOrganizationSubmit}>
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "1fr 1fr",
                    gap: 14,
                  }}
                >
                  <Field label="Organization Code" required>
                    <input
                      name="OrgCode"
                      value={organizationForm.OrgCode}
                      onChange={onOrganizationChange}
                      required
                      style={inputStyle}
                    />
                  </Field>
                  <Field label="Organization Name">
                    <input
                      name="OrgName"
                      value={organizationForm.OrgName}
                      onChange={onOrganizationChange}
                      style={inputStyle}
                    />
                  </Field>
                  <Field label="Address" span>
                    <input
                      name="OrgAddress"
                      value={organizationForm.OrgAddress}
                      onChange={onOrganizationChange}
                      style={inputStyle}
                    />
                  </Field>
                  <Field label="Country">
                    <select
                      name="OrgCountryId"
                      value={organizationForm.OrgCountryId}
                      onChange={onOrganizationChange}
                      style={inputStyle}
                    >
                      <option value="">Select country</option>
                      {countries.map((c) => (
                        <option key={c.CountryId} value={c.CountryId}>
                          {c.CountryName}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <Field label="State">
                    <select
                      name="OrgStateId"
                      value={organizationForm.OrgStateId}
                      onChange={onOrganizationChange}
                      style={inputStyle}
                      disabled={!organizationForm.OrgCountryId}
                    >
                      <option value="">Select state</option>
                      {states.map((s) => (
                        <option key={s.StateId} value={s.StateId}>
                          {s.StateName}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <Field label="District">
                    <select
                      name="OrgDistrictId"
                      value={organizationForm.OrgDistrictId}
                      onChange={onOrganizationChange}
                      style={inputStyle}
                      disabled={!organizationForm.OrgStateId}
                    >
                      <option value="">Select district</option>
                      {districts.map((d) => (
                        <option key={d.DistrictId} value={d.DistrictId}>
                          {d.DistrictName}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <Field label="PIN / ZIP">
                    <input
                      name="OrgPinZip"
                      value={organizationForm.OrgPinZip}
                      onChange={onOrganizationChange}
                      style={inputStyle}
                    />
                  </Field>
                  <Field label="Email">
                    <input
                      name="OrgEmail"
                      type="email"
                      value={organizationForm.OrgEmail}
                      onChange={onOrganizationChange}
                      style={inputStyle}
                    />
                  </Field>
                  <Field label="Contact">
                    <input
                      name="OrgContact"
                      value={organizationForm.OrgContact}
                      onChange={onOrganizationChange}
                      style={inputStyle}
                    />
                  </Field>
                  <Field label="Contact Person">
                    <input
                      name="OrgContactPerson"
                      value={organizationForm.OrgContactPerson}
                      onChange={onOrganizationChange}
                      style={inputStyle}
                    />
                  </Field>
                  <Field label="Contact Person Designation">
                    <input
                      name="OrgConPerDesig"
                      value={organizationForm.OrgConPerDesig}
                      onChange={onOrganizationChange}
                      style={inputStyle}
                    />
                  </Field>
                  <Field label="DOrder">
                    <input
                      name="DOrder"
                      value={organizationForm.DOrder}
                      onChange={onOrganizationChange}
                      style={inputStyle}
                    />
                  </Field>
                  <Field label="Active">
                    <label
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 8,
                        fontWeight: 500,
                        minHeight: 42,
                      }}
                    >
                      <input
                        type="checkbox"
                        name="IsActive"
                        checked={organizationForm.IsActive}
                        onChange={onOrganizationChange}
                      />
                      Yes
                    </label>
                  </Field>
                </div>
                <div style={{ display: "flex", gap: 10, marginTop: 18 }}>
                  <PrimaryButton disabled={savingOrganization}>
                    {savingOrganization
                      ? "Saving…"
                      : editingOrganizationId
                        ? "Update organization"
                        : "Save organization"}
                  </PrimaryButton>
                  {editingOrganizationId && (
                    <SecondaryButton onClick={resetOrganizationEdit}>
                      Cancel edit
                    </SecondaryButton>
                  )}
                </div>
              </FormShell>

              <div
                style={{
                  overflowX: "auto",
                  border: `1px solid ${theme.colors.line}`,
                  borderRadius: 10,
                }}
              >
                <table className="wrms-table">
                  <thead>
                    <tr>
                      <th>ID</th>
                      <th>Code</th>
                      <th>Name</th>
                      <th>Country</th>
                      <th>State</th>
                      <th>District</th>
                      <th>PIN</th>
                      <th>Active</th>
                      <th>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {loadingOrganizations ? (
                      <EmptyRow colSpan={9}>Loading…</EmptyRow>
                    ) : organizations.length ? (
                      organizations.map((org) => (
                        <tr key={org.OrganizationId}>
                          <td
                            style={{
                              fontFamily: theme.font.mono,
                              color: theme.colors.inkSoft,
                            }}
                          >
                            {org.OrganizationId}
                          </td>
                          <td style={{ fontFamily: theme.font.mono }}>
                            {org.OrgCode}
                          </td>
                          <td>{org.OrgName || "—"}</td>
                          <td>{org.CountryName || "—"}</td>
                          <td>{org.StateName || "—"}</td>
                          <td>{org.DistrictName || "—"}</td>
                          <td>{org.OrgPinZip || "—"}</td>
                          <td>
                            <Badge
                              tone={org.IsActive !== false ? "green" : "red"}
                            >
                              {org.IsActive !== false ? "Yes" : "No"}
                            </Badge>
                          </td>
                          <td>
                            <SecondaryButton
                              onClick={() => startOrganizationEdit(org)}
                            >
                              Edit
                            </SecondaryButton>
                          </td>
                        </tr>
                      ))
                    ) : (
                      <EmptyRow colSpan={9}>
                        No organizations found — add one above.
                      </EmptyRow>
                    )}
                  </tbody>
                </table>
              </div>
            </Card>
          )}

          {/* ── Users ── */}
          {activeMaster === "users" && isSuperAdmin && (
            <Card
              id="user-master-card"
              eyebrow="Master · User"
              title={
                editingUserMasterId
                  ? `Edit user #${editingUserMasterId}`
                  : "User Master"
              }
              subtitle="Create and maintain users (MasterUser). Category and Designation depend on Organization."
            >
              <FormShell onSubmit={onUserMasterSubmit}>
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "1fr 1fr",
                    gap: 14,
                  }}
                >
                  <Field label="Organization" required>
                    <select
                      name="OrganizationId"
                      value={userMasterForm.OrganizationId}
                      onChange={onUserMasterChange}
                      required
                      style={inputStyle}
                    >
                      <option value="">Select organization</option>
                      {organizations.map((org) => (
                        <option
                          key={org.OrganizationId}
                          value={org.OrganizationId}
                        >
                          {org.OrgCode} — {org.OrgName}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <Field label="User Category" required>
                    <select
                      name="UserCategoryId"
                      value={userMasterForm.UserCategoryId}
                      onChange={onUserMasterChange}
                      required
                      disabled={!userMasterForm.OrganizationId}
                      style={inputStyle}
                    >
                      <option value="">Select category</option>
                      {userCategories.map((c) => (
                        <option
                          key={c.UserCategoryId}
                          value={c.UserCategoryId}
                        >
                          {c.UserCategoryName}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <Field label="Designation" required>
                    <select
                      name="DesignationId"
                      value={userMasterForm.DesignationId}
                      onChange={onUserMasterChange}
                      required
                      disabled={!userMasterForm.OrganizationId}
                      style={inputStyle}
                    >
                      <option value="">Select designation</option>
                      {userDesignations.map((d) => (
                        <option key={d.DesignationId} value={d.DesignationId}>
                          {d.DesignationName}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <Field label="User Login Name" required>
                    <input
                      name="UserLoginName"
                      value={userMasterForm.UserLoginName}
                      onChange={onUserMasterChange}
                      required
                      style={inputStyle}
                    />
                  </Field>
                  <Field label="User Name" required>
                    <input
                      name="UserName"
                      value={userMasterForm.UserName}
                      onChange={onUserMasterChange}
                      required
                      style={inputStyle}
                    />
                  </Field>
                  <Field
                    label={
                      editingUserMasterId
                        ? "Password (leave blank to keep)"
                        : "Password"
                    }
                    required={!editingUserMasterId}
                  >
                    <input
                      name="UserPWD"
                      type="password"
                      value={userMasterForm.UserPWD}
                      onChange={onUserMasterChange}
                      required={!editingUserMasterId}
                      style={inputStyle}
                      autoComplete="new-password"
                    />
                  </Field>
                  <Field label="User Address" span>
                    <input
                      name="UserAddress"
                      value={userMasterForm.UserAddress}
                      onChange={onUserMasterChange}
                      style={inputStyle}
                    />
                  </Field>
                  <Field label="Date of Joining">
                    <input
                      name="UserDateOfJoining"
                      type="date"
                      value={userMasterForm.UserDateOfJoining}
                      onChange={onUserMasterChange}
                      style={inputStyle}
                    />
                  </Field>
                  <Field label="Date of Birth">
                    <input
                      name="UserDateOfBirth"
                      type="date"
                      value={userMasterForm.UserDateOfBirth}
                      onChange={onUserMasterChange}
                      style={inputStyle}
                    />
                  </Field>
                  <Field label="Contact">
                    <input
                      name="UserContact"
                      value={userMasterForm.UserContact}
                      onChange={onUserMasterChange}
                      style={inputStyle}
                    />
                  </Field>
                  <Field label="Email">
                    <input
                      name="UserEmail"
                      type="email"
                      value={userMasterForm.UserEmail}
                      onChange={onUserMasterChange}
                      style={inputStyle}
                    />
                  </Field>
                  <Field label="Date of Relieving">
                    <input
                      name="DateOfRelieving"
                      type="date"
                      value={userMasterForm.DateOfRelieving}
                      onChange={onUserMasterChange}
                      style={inputStyle}
                    />
                  </Field>
                  <Field label="DOrder">
                    <input
                      name="DOrder"
                      value={userMasterForm.DOrder}
                      onChange={onUserMasterChange}
                      style={inputStyle}
                    />
                  </Field>
                  <Field label="Remarks" span>
                    <input
                      name="Remarks"
                      value={userMasterForm.Remarks}
                      onChange={onUserMasterChange}
                      style={inputStyle}
                    />
                  </Field>
                  <Field label="Is Active">
                    <label
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 8,
                        fontWeight: 500,
                        minHeight: 42,
                      }}
                    >
                      <input
                        type="checkbox"
                        name="IsActive"
                        checked={userMasterForm.IsActive}
                        onChange={onUserMasterChange}
                      />
                      Yes
                    </label>
                  </Field>
                  <Field label="Mark for deletion">
                    <label
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 8,
                        fontWeight: 500,
                        minHeight: 42,
                      }}
                    >
                      <input
                        type="checkbox"
                        name="MarkForDeletion"
                        checked={userMasterForm.MarkForDeletion}
                        onChange={onUserMasterChange}
                      />
                      Yes
                    </label>
                  </Field>
                </div>
                <div style={{ display: "flex", gap: 10, marginTop: 18 }}>
                  <PrimaryButton disabled={savingUserMaster}>
                    {savingUserMaster
                      ? "Saving…"
                      : editingUserMasterId
                        ? "Update user"
                        : "Save user"}
                  </PrimaryButton>
                  {editingUserMasterId && (
                    <SecondaryButton onClick={resetUserMasterEdit}>
                      Cancel edit
                    </SecondaryButton>
                  )}
                </div>
              </FormShell>

              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "minmax(220px, 320px) 1fr",
                  gap: 14,
                  alignItems: "end",
                  marginBottom: 14,
                }}
              >
                <Field label="Filter list by Organization">
                  <select
                    value={userMasterListOrgFilter}
                    onChange={(e) => {
                      const next = e.target.value;
                      setUserMasterListOrgFilter(next);
                      loadMasterUsers(next);
                    }}
                    style={inputStyle}
                  >
                    <option value="">All organizations</option>
                    {organizations.map((org) => (
                      <option
                        key={org.OrganizationId}
                        value={org.OrganizationId}
                      >
                        {org.OrgCode}
                        {org.OrgName ? ` — ${org.OrgName}` : ""}
                      </option>
                    ))}
                  </select>
                </Field>
              </div>

              <div
                style={{
                  overflowX: "auto",
                  border: `1px solid ${theme.colors.line}`,
                  borderRadius: 10,
                }}
              >
                <table className="wrms-table">
                  <thead>
                    <tr>
                      <th>ID</th>
                      <th>Login</th>
                      <th>Name</th>
                      <th>Organization</th>
                      <th>Category</th>
                      <th>Designation</th>
                      <th>Active</th>
                      <th>Deleted</th>
                      <th>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {loadingMasterUsers ? (
                      <EmptyRow colSpan={9}>Loading…</EmptyRow>
                    ) : masterUsers.length ? (
                      masterUsers.map((u) => (
                        <tr key={u.UserId}>
                          <td
                            style={{
                              fontFamily: theme.font.mono,
                              color: theme.colors.inkSoft,
                            }}
                          >
                            {u.UserId}
                          </td>
                          <td style={{ fontFamily: theme.font.mono }}>
                            {u.UserLoginName}
                          </td>
                          <td>{u.UserName}</td>
                          <td>
                            {u.OrgCode || u.OrgName || u.OrganizationId}
                          </td>
                          <td>{u.UserCategoryName || "—"}</td>
                          <td>{u.DesignationName || "—"}</td>
                          <td>
                            <Badge tone={u.IsActive ? "green" : "red"}>
                              {u.IsActive ? "Yes" : "No"}
                            </Badge>
                          </td>
                          <td>
                            <Badge
                              tone={u.MarkForDeletion ? "red" : "green"}
                            >
                              {u.MarkForDeletion ? "Yes" : "No"}
                            </Badge>
                          </td>
                          <td>
                            <SecondaryButton
                              onClick={() => startUserMasterEdit(u)}
                            >
                              Edit
                            </SecondaryButton>
                          </td>
                        </tr>
                      ))
                    ) : (
                      <EmptyRow colSpan={9}>
                        {userMasterListOrgFilter
                          ? "No users found for this organization."
                          : "No users found — add one above."}
                      </EmptyRow>
                    )}
                  </tbody>
                </table>
              </div>
            </Card>
          )}

          {/* ── Designations ── */}
          {activeMaster === "designations" && isSuperAdmin && (
            <Card
              eyebrow="Master · Designation"
              title={
                editingDesignationId
                  ? `Edit designation #${editingDesignationId}`
                  : "Designation Master"
              }
              subtitle="Create and maintain designations (MasterDesignation). Branch depends on Organization."
            >
              <FormShell onSubmit={onDesignationMasterSubmit}>
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "1fr 1fr",
                    gap: 14,
                  }}
                >
                  <Field label="Organization" required>
                    <select
                      name="OrganizationId"
                      value={designationForm.OrganizationId}
                      onChange={onDesignationMasterChange}
                      required
                      style={inputStyle}
                    >
                      <option value="">Select organization</option>
                      {organizations.map((org) => (
                        <option
                          key={org.OrganizationId}
                          value={org.OrganizationId}
                        >
                          {org.OrgCode} — {org.OrgName}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <Field label="Branch">
                    <select
                      name="BranchId"
                      value={designationForm.BranchId}
                      onChange={onDesignationMasterChange}
                      disabled={!designationForm.OrganizationId}
                      style={inputStyle}
                    >
                      <option value="">Select branch (optional)</option>
                      {branches.map((b) => (
                        <option key={b.BranchID} value={b.BranchID}>
                          {b.BranchCode
                            ? `${b.BranchCode} — ${b.BranchName}`
                            : b.BranchName}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <Field label="Designation Name" required>
                    <input
                      name="DesignationName"
                      value={designationForm.DesignationName}
                      onChange={onDesignationMasterChange}
                      required
                      style={inputStyle}
                    />
                  </Field>
                  <Field label="Designation Short Name" required>
                    <input
                      name="DesignationShortName"
                      value={designationForm.DesignationShortName}
                      onChange={onDesignationMasterChange}
                      required
                      style={inputStyle}
                    />
                  </Field>
                  <Field label="DOrder">
                    <input
                      name="DOrder"
                      value={designationForm.DOrder}
                      onChange={onDesignationMasterChange}
                      style={inputStyle}
                    />
                  </Field>
                  <Field label="DOrder1">
                    <input
                      name="DOrder1"
                      value={designationForm.DOrder1}
                      onChange={onDesignationMasterChange}
                      style={inputStyle}
                    />
                  </Field>
                  <Field label="Remarks" span>
                    <input
                      name="Remarks"
                      value={designationForm.Remarks}
                      onChange={onDesignationMasterChange}
                      style={inputStyle}
                    />
                  </Field>
                  <Field label="Mark for deletion">
                    <label
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 8,
                        fontWeight: 500,
                        minHeight: 42,
                      }}
                    >
                      <input
                        type="checkbox"
                        name="MarkForDeletion"
                        checked={designationForm.MarkForDeletion}
                        onChange={onDesignationMasterChange}
                      />
                      Yes
                    </label>
                  </Field>
                </div>
                <div style={{ display: "flex", gap: 10, marginTop: 18 }}>
                  <PrimaryButton disabled={savingDesignation}>
                    {savingDesignation
                      ? "Saving…"
                      : editingDesignationId
                        ? "Update designation"
                        : "Save designation"}
                  </PrimaryButton>
                  {editingDesignationId && (
                    <SecondaryButton onClick={resetDesignationEdit}>
                      Cancel edit
                    </SecondaryButton>
                  )}
                </div>
              </FormShell>

              <div
                style={{
                  overflowX: "auto",
                  border: `1px solid ${theme.colors.line}`,
                  borderRadius: 10,
                }}
              >
                <table className="wrms-table">
                  <thead>
                    <tr>
                      <th>ID</th>
                      <th>Name</th>
                      <th>Short name</th>
                      <th>Organization</th>
                      <th>Branch</th>
                      <th>DOrder</th>
                      <th>Deleted</th>
                      <th>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {loadingDesignations ? (
                      <EmptyRow colSpan={8}>Loading…</EmptyRow>
                    ) : designationList.length ? (
                      designationList.map((row) => (
                        <tr key={row.DesignationId}>
                          <td
                            style={{
                              fontFamily: theme.font.mono,
                              color: theme.colors.inkSoft,
                            }}
                          >
                            {row.DesignationId}
                          </td>
                          <td>{row.DesignationName}</td>
                          <td>{row.DesignationShortName}</td>
                          <td>
                            {row.OrgCode || row.OrgName || row.OrganizationId}
                          </td>
                          <td>
                            {row.BranchName ||
                              row.BranchCode ||
                              (row.BranchId ? row.BranchId : "—")}
                          </td>
                          <td style={{ fontFamily: theme.font.mono }}>
                            {row.DOrder ?? "—"}
                          </td>
                          <td>
                            <Badge
                              tone={row.MarkForDeletion ? "red" : "green"}
                            >
                              {row.MarkForDeletion ? "Yes" : "No"}
                            </Badge>
                          </td>
                          <td>
                            <SecondaryButton
                              onClick={() => startDesignationEdit(row)}
                            >
                              Edit
                            </SecondaryButton>
                          </td>
                        </tr>
                      ))
                    ) : (
                      <EmptyRow colSpan={8}>
                        No designations found — add one above.
                      </EmptyRow>
                    )}
                  </tbody>
                </table>
              </div>
            </Card>
          )}

          {/* ── Regions ── */}
          {activeMaster === "regions" && (
            <Card
              eyebrow="Master · SSR Region"
              title={
                editingRegionId
                  ? `Edit region #${editingRegionId}`
                  : "SSR Regions"
              }
              subtitle="Regions used to scope SSR categories, items and rates."
            >
              <FormShell onSubmit={onRegionSubmit}>
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "1fr 1fr",
                    gap: 14,
                  }}
                >
                  <Field label="SSR Region Name" required>
                    <input
                      name="SSRRegionName"
                      value={regionForm.SSRRegionName}
                      onChange={onRegionChange}
                      required
                      style={inputStyle}
                    />
                  </Field>
                  <Field label="SSR Region Short Name" required>
                    <input
                      name="SSRRegionShortName"
                      value={regionForm.SSRRegionShortName}
                      onChange={onRegionChange}
                      required
                      style={inputStyle}
                    />
                  </Field>
                  <Field label="DOrder">
                    <input
                      name="DOrder"
                      value={regionForm.DOrder}
                      onChange={onRegionChange}
                      style={inputStyle}
                    />
                  </Field>
                  <Field label="DOrder1">
                    <input
                      name="DOrder1"
                      value={regionForm.DOrder1}
                      onChange={onRegionChange}
                      style={inputStyle}
                    />
                  </Field>
                  <Field label="Remarks" span>
                    <input
                      name="Remarks"
                      value={regionForm.Remarks}
                      onChange={onRegionChange}
                      style={inputStyle}
                    />
                  </Field>
                  <Field label="Mark for deletion">
                    <label
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 8,
                        fontWeight: 500,
                        minHeight: 42,
                      }}
                    >
                      <input
                        type="checkbox"
                        name="MarkForDeletion"
                        checked={regionForm.MarkForDeletion}
                        onChange={onRegionChange}
                      />
                      Yes
                    </label>
                  </Field>
                </div>
                <div style={{ display: "flex", gap: 10, marginTop: 18 }}>
                  <PrimaryButton disabled={savingRegion}>
                    {savingRegion
                      ? "Saving…"
                      : editingRegionId
                        ? "Update region"
                        : "Save region"}
                  </PrimaryButton>
                  {editingRegionId && (
                    <SecondaryButton onClick={resetRegionEdit}>
                      Cancel edit
                    </SecondaryButton>
                  )}
                </div>
              </FormShell>

              <div
                style={{
                  overflowX: "auto",
                  border: `1px solid ${theme.colors.line}`,
                  borderRadius: 10,
                }}
              >
                <table className="wrms-table">
                  <thead>
                    <tr>
                      <th>ID</th>
                      <th>Name</th>
                      <th>Short name</th>
                      <th>DOrder</th>
                      <th>DOrder1</th>
                      <th>Remarks</th>
                      <th>MarkForDeletion</th>
                      <th>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {loadingRegions ? (
                      <EmptyRow colSpan={8}>Loading…</EmptyRow>
                    ) : regions.length ? (
                      regions.map((r) => (
                        <tr key={r.SSRRegionId}>
                          <td
                            style={{
                              fontFamily: theme.font.mono,
                              color: theme.colors.inkSoft,
                            }}
                          >
                            {r.SSRRegionId}
                          </td>
                          <td>{r.SSRRegionName}</td>
                          <td>{r.SSRRegionShortName}</td>
                          <td style={{ fontFamily: theme.font.mono }}>
                            {r.DOrder ?? ""}
                          </td>
                          <td style={{ fontFamily: theme.font.mono }}>
                            {r.DOrder1 ?? ""}
                          </td>
                          <td>{r.Remarks ?? ""}</td>
                          <td>
                            <Badge tone={r.MarkForDeletion ? "red" : "green"}>
                              {r.MarkForDeletion ? "Yes" : "No"}
                            </Badge>
                          </td>
                          <td>
                            <GhostIconButton
                              tone={theme.colors.accent}
                              onClick={() => startRegionEdit(r)}
                            >
                              ✎ Edit
                            </GhostIconButton>
                          </td>
                        </tr>
                      ))
                    ) : (
                      <EmptyRow colSpan={8}>
                        No region rows yet — add one above.
                      </EmptyRow>
                    )}
                  </tbody>
                </table>
              </div>
            </Card>
          )}

          {/* ── Categories ── */}
          {activeMaster === "categories" && (
            <Card
              eyebrow="Master · SSR Category"
              title={
                editingCategoryId
                  ? `Edit category #${editingCategoryId}`
                  : "SSR Categories"
              }
              subtitle="Categories nest under a region and group SSR items."
            >
              <FormShell onSubmit={onCategorySubmit}>
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "1fr 1fr",
                    gap: 14,
                  }}
                >
                  <Field label="SSR Region" required>
                    <select
                      name="SSRRegionId"
                      value={categoryForm.SSRRegionId}
                      onChange={onCategoryChange}
                      required
                      style={inputStyle}
                    >
                      <option value="">Select SSR Region</option>
                      {activeRegions.map((r) => (
                        <option key={r.SSRRegionId} value={r.SSRRegionId}>
                          {r.SSRRegionShortName || r.SSRRegionName}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <Field label="SSR Category Name" required>
                    <input
                      name="SSRCategoryName"
                      value={categoryForm.SSRCategoryName}
                      onChange={onCategoryChange}
                      required
                      style={inputStyle}
                    />
                  </Field>
                  <Field label="SSR Category Short Name" required>
                    <input
                      name="SSRCategoryShortName"
                      value={categoryForm.SSRCategoryShortName}
                      onChange={onCategoryChange}
                      required
                      style={inputStyle}
                    />
                  </Field>
                  <Field label="DOrder">
                    <input
                      name="DOrder"
                      value={categoryForm.DOrder}
                      onChange={onCategoryChange}
                      style={inputStyle}
                    />
                  </Field>
                  <Field label="DOrder1">
                    <input
                      name="DOrder1"
                      value={categoryForm.DOrder1}
                      onChange={onCategoryChange}
                      style={inputStyle}
                    />
                  </Field>
                  <Field label="Remarks" span>
                    <input
                      name="Remarks"
                      value={categoryForm.Remarks}
                      onChange={onCategoryChange}
                      style={inputStyle}
                    />
                  </Field>
                </div>
                <div style={{ display: "flex", gap: 10, marginTop: 18 }}>
                  <PrimaryButton disabled={savingCategory}>
                    {savingCategory
                      ? "Saving…"
                      : editingCategoryId
                        ? "Update category"
                        : "Save category"}
                  </PrimaryButton>
                  {editingCategoryId && (
                    <SecondaryButton onClick={resetCategoryEdit}>
                      Cancel edit
                    </SecondaryButton>
                  )}
                </div>
              </FormShell>

              <div style={{ maxWidth: 360, marginBottom: 14 }}>
                <Field label="Select SSR Region">
                  <select
                    value={categoryListRegionId}
                    onChange={(e) => setCategoryListRegionId(e.target.value)}
                    style={inputStyle}
                  >
                    <option value="">Select SSR Region</option>
                    {activeRegions.map((r) => (
                      <option key={r.SSRRegionId} value={r.SSRRegionId}>
                        {r.SSRRegionShortName || r.SSRRegionName}
                      </option>
                    ))}
                  </select>
                </Field>
              </div>

              <div
                style={{
                  overflowX: "auto",
                  border: `1px solid ${theme.colors.line}`,
                  borderRadius: 10,
                }}
              >
                <table className="wrms-table">
                  <thead>
                    <tr>
                      <th>ID</th>
                      <th>Region</th>
                      <th>Name</th>
                      <th>Short name</th>
                      <th>DOrder</th>
                      <th>DOrder1</th>
                      <th>Remarks</th>
                      <th>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {loadingCategories ? (
                      <EmptyRow colSpan={8}>Loading…</EmptyRow>
                    ) : !categoryListRegionId ? (
                      <EmptyRow colSpan={8}>
                        Select SSR Region to list categories.
                      </EmptyRow>
                    ) : listedCategories.length ? (
                      listedCategories.map((c) => (
                        <tr key={c.SSRCategoryId}>
                          <td
                            style={{
                              fontFamily: theme.font.mono,
                              color: theme.colors.inkSoft,
                            }}
                          >
                            {c.SSRCategoryId}
                          </td>
                          <td>
                            <Badge tone="accent">
                              {getRegionShortNameById(c.SSRRegionId) ||
                                c.SSRRegionShortName ||
                                c.SSRRegionName}
                            </Badge>
                          </td>
                          <td>{c.SSRCategoryName}</td>
                          <td>{c.SSRCategoryShortName}</td>
                          <td style={{ fontFamily: theme.font.mono }}>
                            {c.DOrder ?? ""}
                          </td>
                          <td style={{ fontFamily: theme.font.mono }}>
                            {c.DOrder1 ?? ""}
                          </td>
                          <td>{c.Remarks ?? ""}</td>
                          <td>
                            <GhostIconButton
                              tone={theme.colors.accent}
                              onClick={() => startCategoryEdit(c)}
                            >
                              ✎ Edit
                            </GhostIconButton>
                          </td>
                        </tr>
                      ))
                    ) : (
                      <EmptyRow colSpan={8}>
                        No categories for this SSR Region.
                      </EmptyRow>
                    )}
                  </tbody>
                </table>
              </div>
            </Card>
          )}

          {/* ── Subcategories ── */}
          {activeMaster === "subcategories" && (
            <Card
              eyebrow="Master · SSR SubCategory"
              title={
                editingSubCategoryId
                  ? `Edit subcategory #${editingSubCategoryId}`
                  : "SSR Subcategories"
              }
              subtitle="Subcategories nest under a category and group SSR items."
            >
              <FormShell onSubmit={onSubCategorySubmit}>
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "1fr 1fr",
                    gap: 14,
                  }}
                >
                  <Field label="SSR Region" required>
                    <select
                      name="SSRRegionId"
                      value={subCategoryForm.SSRRegionId}
                      onChange={onSubCategoryChange}
                      required
                      style={inputStyle}
                    >
                      <option value="">Select SSR Region</option>
                      {activeRegions.map((r) => (
                        <option key={r.SSRRegionId} value={r.SSRRegionId}>
                          {r.SSRRegionShortName || r.SSRRegionName}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <Field label="SSR Category" required>
                    <select
                      name="SSRCategoryId"
                      value={subCategoryForm.SSRCategoryId}
                      onChange={onSubCategoryChange}
                      required
                      disabled={!subCategoryForm.SSRRegionId}
                      style={inputStyle}
                    >
                      <option value="">Select SSR Category</option>
                      {subCategoryFormCategories.map((c) => (
                        <option key={c.SSRCategoryId} value={c.SSRCategoryId}>
                          {c.SSRCategoryShortName || c.SSRCategoryName}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <Field label="SSR SubCategory Name" required>
                    <input
                      name="SSRSubCategoryName"
                      value={subCategoryForm.SSRSubCategoryName}
                      onChange={onSubCategoryChange}
                      required
                      style={inputStyle}
                    />
                  </Field>
                  <Field label="SSR SubCategory Short Name" required>
                    <input
                      name="SSRSubCategoryShortName"
                      value={subCategoryForm.SSRSubCategoryShortName}
                      onChange={onSubCategoryChange}
                      required
                      style={inputStyle}
                    />
                  </Field>
                  <Field label="DOrder">
                    <input
                      name="DOrder"
                      value={subCategoryForm.DOrder}
                      onChange={onSubCategoryChange}
                      style={inputStyle}
                    />
                  </Field>
                  <Field label="DOrder1">
                    <input
                      name="DOrder1"
                      value={subCategoryForm.DOrder1}
                      onChange={onSubCategoryChange}
                      style={inputStyle}
                    />
                  </Field>
                  <Field label="Remarks" span>
                    <input
                      name="Remarks"
                      value={subCategoryForm.Remarks}
                      onChange={onSubCategoryChange}
                      style={inputStyle}
                    />
                  </Field>
                  <Field label="Mark for deletion">
                    <label
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 8,
                        fontWeight: 500,
                        minHeight: 42,
                      }}
                    >
                      <input
                        type="checkbox"
                        name="MarkForDeletion"
                        checked={subCategoryForm.MarkForDeletion}
                        onChange={onSubCategoryChange}
                      />
                      Yes
                    </label>
                  </Field>
                </div>
                <div style={{ display: "flex", gap: 10, marginTop: 18 }}>
                  <PrimaryButton disabled={savingSubCategory}>
                    {savingSubCategory
                      ? "Saving…"
                      : editingSubCategoryId
                        ? "Update subcategory"
                        : "Save subcategory"}
                  </PrimaryButton>
                  {editingSubCategoryId && (
                    <SecondaryButton onClick={resetSubCategoryEdit}>
                      Cancel edit
                    </SecondaryButton>
                  )}
                </div>
              </FormShell>

              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "1fr 1fr",
                  gap: 14,
                  maxWidth: 740,
                  marginBottom: 14,
                }}
              >
                <Field label="SSR Region">
                  <select
                    value={subCategoryListRegionId}
                    onChange={(e) => {
                      setSubCategoryListRegionId(e.target.value);
                      setSubCategoryListCategoryId("");
                    }}
                    style={inputStyle}
                  >
                    <option value="">Select SSR Region</option>
                    {activeRegions.map((r) => (
                      <option key={r.SSRRegionId} value={r.SSRRegionId}>
                        {r.SSRRegionShortName || r.SSRRegionName}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="SSR Category">
                  <select
                    value={subCategoryListCategoryId}
                    onChange={(e) => setSubCategoryListCategoryId(e.target.value)}
                    disabled={!subCategoryListRegionId}
                    style={inputStyle}
                  >
                    <option value="">
                      {subCategoryListRegionId
                        ? "Select SSR Category"
                        : "Select SSR Region first"}
                    </option>
                    {subCategoryListCategoryOptions.map((c) => (
                      <option key={c.SSRCategoryId} value={c.SSRCategoryId}>
                        {c.SSRCategoryShortName || c.SSRCategoryName}
                      </option>
                    ))}
                  </select>
                </Field>
              </div>

              <div
                style={{
                  overflowX: "auto",
                  border: `1px solid ${theme.colors.line}`,
                  borderRadius: 10,
                }}
              >
                <table className="wrms-table">
                  <thead>
                    <tr>
                      <th>ID</th>
                      <th>Region</th>
                      <th>Category</th>
                      <th>Name</th>
                      <th>Short name</th>
                      <th>DOrder</th>
                      <th>DOrder1</th>
                      <th>Deleted</th>
                      <th>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {loadingSubCategories ? (
                      <EmptyRow colSpan={9}>Loading…</EmptyRow>
                    ) : !subCategoryListRegionId ? (
                      <EmptyRow colSpan={9}>
                        Select SSR Region to list subcategories.
                      </EmptyRow>
                    ) : !subCategoryListCategoryId ? (
                      <EmptyRow colSpan={9}>
                        Select SSR Category to list subcategories.
                      </EmptyRow>
                    ) : listedSubCategories.length ? (
                      listedSubCategories.map((row) => (
                        <tr key={row.SSRSubCategoryId}>
                          <td
                            style={{
                              fontFamily: theme.font.mono,
                              color: theme.colors.inkSoft,
                            }}
                          >
                            {row.SSRSubCategoryId}
                          </td>
                          <td>
                            <Badge tone="accent">
                              {getRegionShortNameById(row.SSRRegionId) ||
                                row.SSRRegionShortName ||
                                row.SSRRegionName}
                            </Badge>
                          </td>
                          <td>
                            {getCategoryNameById(row.SSRCategoryId) ||
                              row.SSRCategoryShortName ||
                              row.SSRCategoryName}
                          </td>
                          <td>{row.SSRSubCategoryName}</td>
                          <td>{row.SSRSubCategoryShortName}</td>
                          <td style={{ fontFamily: theme.font.mono }}>
                            {row.DOrder ?? ""}
                          </td>
                          <td style={{ fontFamily: theme.font.mono }}>
                            {row.DOrder1 ?? ""}
                          </td>
                          <td>
                            <Badge
                              tone={row.MarkForDeletion ? "red" : "green"}
                            >
                              {row.MarkForDeletion ? "Yes" : "No"}
                            </Badge>
                          </td>
                          <td>
                            <GhostIconButton
                              tone={theme.colors.accent}
                              onClick={() => startSubCategoryEdit(row)}
                            >
                              ✎ Edit
                            </GhostIconButton>
                          </td>
                        </tr>
                      ))
                    ) : (
                      <EmptyRow colSpan={9}>
                        No subcategories for this SSR Category.
                      </EmptyRow>
                    )}
                  </tbody>
                </table>
              </div>
            </Card>
          )}

          {/* ── Office Master ── */}
          {activeMaster === "office-master" && (
            <Card
              eyebrow="Master · Office"
              title={
                editingOfficeId
                  ? `Edit office #${editingOfficeId}`
                  : "Office Master"
              }
              subtitle="Offices for your organisation. Description is entered here. The signed-in user and organisation are saved with it."
            >
              <FormShell onSubmit={onOfficeSubmit}>
                <div style={{ maxWidth: 520 }}>
                  <Field label="Description" required>
                    <input
                      value={officeDescription}
                      onChange={(e) => setOfficeDescription(e.target.value)}
                      required
                      style={inputStyle}
                    />
                  </Field>
                </div>
                <div style={{ display: "flex", gap: 10, marginTop: 18 }}>
                  <PrimaryButton disabled={savingOffice}>
                    {savingOffice
                      ? "Saving…"
                      : editingOfficeId
                        ? "Update office"
                        : "Save office"}
                  </PrimaryButton>
                  {editingOfficeId && (
                    <SecondaryButton
                      onClick={() => {
                        setEditingOfficeId(null);
                        setOfficeDescription("");
                      }}
                    >
                      Cancel edit
                    </SecondaryButton>
                  )}
                </div>
              </FormShell>
              <div
                style={{
                  overflowX: "auto",
                  border: `1px solid ${theme.colors.line}`,
                  borderRadius: 10,
                }}
              >
                <table className="wrms-table">
                  <thead>
                    <tr>
                      <th>Description</th>
                      <th>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {loadingOffices ? (
                      <EmptyRow colSpan={2}>Loading…</EmptyRow>
                    ) : officeList.length ? (
                      officeList.map((row) => (
                        <tr key={row.OfficeId}>
                          <td>{row.Description}</td>
                          <td>
                            <GhostIconButton
                              tone={theme.colors.accent}
                              onClick={() => {
                                setEditingOfficeId(row.OfficeId);
                                setOfficeDescription(row.Description || "");
                              }}
                            >
                              ✎ Edit
                            </GhostIconButton>
                          </td>
                        </tr>
                      ))
                    ) : (
                      <EmptyRow colSpan={2}>
                        No offices yet — add one above.
                      </EmptyRow>
                    )}
                  </tbody>
                </table>
              </div>
            </Card>
          )}

          {/* ── Units ── */}
          {activeMaster === "units" && (
            <Card
              eyebrow="Master · Unit"
              title={
                editingUnitId ? `Edit unit #${editingUnitId}` : "Unit Master"
              }
              subtitle="Measurement units used by SSR items (MasterUnit)."
            >
              <FormShell onSubmit={onUnitSubmit}>
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "1fr 1fr",
                    gap: 14,
                  }}
                >
                  <Field label="Unit Name" required>
                    <input
                      name="UnitName"
                      value={unitForm.UnitName}
                      onChange={onUnitChange}
                      required
                      style={inputStyle}
                    />
                  </Field>
                  <Field label="Unit Short Name" required>
                    <input
                      name="UnitShortName"
                      value={unitForm.UnitShortName}
                      onChange={onUnitChange}
                      required
                      style={inputStyle}
                    />
                  </Field>
                  <Field label="DOrder">
                    <input
                      name="DOrder"
                      value={unitForm.DOrder}
                      onChange={onUnitChange}
                      style={inputStyle}
                    />
                  </Field>
                  <Field label="DOrder1">
                    <input
                      name="DOrder1"
                      value={unitForm.DOrder1}
                      onChange={onUnitChange}
                      style={inputStyle}
                    />
                  </Field>
                  <Field label="Remarks" span>
                    <input
                      name="Remarks"
                      value={unitForm.Remarks}
                      onChange={onUnitChange}
                      style={inputStyle}
                    />
                  </Field>
                  <Field label="Mark for deletion">
                    <label
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 8,
                        fontWeight: 500,
                        minHeight: 42,
                      }}
                    >
                      <input
                        type="checkbox"
                        name="MarkForDeletion"
                        checked={unitForm.MarkForDeletion}
                        onChange={onUnitChange}
                      />
                      Yes
                    </label>
                  </Field>
                </div>
                <div style={{ display: "flex", gap: 10, marginTop: 18 }}>
                  <PrimaryButton disabled={savingUnit}>
                    {savingUnit
                      ? "Saving…"
                      : editingUnitId
                        ? "Update unit"
                        : "Save unit"}
                  </PrimaryButton>
                  {editingUnitId && (
                    <SecondaryButton onClick={resetUnitEdit}>
                      Cancel edit
                    </SecondaryButton>
                  )}
                </div>
              </FormShell>

              <div
                style={{
                  overflowX: "auto",
                  border: `1px solid ${theme.colors.line}`,
                  borderRadius: 10,
                }}
              >
                <table className="wrms-table">
                  <thead>
                    <tr>
                      <th>ID</th>
                      <th>Name</th>
                      <th>Short name</th>
                      <th>DOrder</th>
                      <th>DOrder1</th>
                      <th>Remarks</th>
                      <th>Deleted</th>
                      <th>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {loadingUnits ? (
                      <EmptyRow colSpan={8}>Loading…</EmptyRow>
                    ) : unitList.length ? (
                      unitList.map((row) => (
                        <tr key={row.UnitId}>
                          <td
                            style={{
                              fontFamily: theme.font.mono,
                              color: theme.colors.inkSoft,
                            }}
                          >
                            {row.UnitId}
                          </td>
                          <td>{row.UnitName}</td>
                          <td>{row.UnitShortName}</td>
                          <td style={{ fontFamily: theme.font.mono }}>
                            {row.DOrder ?? ""}
                          </td>
                          <td style={{ fontFamily: theme.font.mono }}>
                            {row.DOrder1 ?? ""}
                          </td>
                          <td>{row.Remarks ?? ""}</td>
                          <td>
                            <Badge
                              tone={row.MarkForDeletion ? "red" : "green"}
                            >
                              {row.MarkForDeletion ? "Yes" : "No"}
                            </Badge>
                          </td>
                          <td>
                            <GhostIconButton
                              tone={theme.colors.accent}
                              onClick={() => startUnitEdit(row)}
                            >
                              ✎ Edit
                            </GhostIconButton>
                          </td>
                        </tr>
                      ))
                    ) : (
                      <EmptyRow colSpan={8}>
                        No unit rows yet — add one above.
                      </EmptyRow>
                    )}
                  </tbody>
                </table>
              </div>
            </Card>
          )}

          {/* ── Item Master ── */}
          {activeMaster === "ssr-item-master" && isSuperAdmin && (
            <Card
              eyebrow="Master · SSR Item"
              title={
                editingSsrItemId
                  ? `Edit item #${editingSsrItemId}`
                  : "SSR Item Master"
              }
              subtitle="Add or edit SSR items. Item Code is entered here. Completed Rate and Labour Rate stay editable."
            >
              <FormShell onSubmit={onSsrItemSubmit}>
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns:
                      "minmax(0, 1fr) minmax(0, 1.25fr) minmax(0, 1.25fr) repeat(3, minmax(0, 1fr))",
                    gap: 8,
                  }}
                >
                  <Field label="Item Id">
                    <input
                      value={ssrItemForm.ItemId || "(New)"}
                      disabled
                      readOnly
                      style={{
                        ...inputStyle,
                        background: "#EEF1F4",
                        color: theme.colors.inkSoft,
                        cursor: "not-allowed",
                      }}
                    />
                  </Field>
                  <Field label="Item Code">
                    <input
                      name="ItemCode"
                      value={ssrItemForm.ItemCode}
                      onChange={onSsrItemChange}
                      maxLength={20}
                      style={inputStyle}
                    />
                  </Field>
                  <Field label="User">
                    <input
                      value={ssrItemForm.UserName || ""}
                      disabled
                      readOnly
                      style={{
                        ...inputStyle,
                        background: "#EEF1F4",
                        color: theme.colors.inkSoft,
                        cursor: "not-allowed",
                      }}
                    />
                  </Field>
                  <Field label="Region" required>
                    <select
                      name="RegionId"
                      value={ssrItemForm.RegionId}
                      onChange={onSsrItemChange}
                      required
                      style={inputStyle}
                    >
                      <option value="">Select Region</option>
                      {ssrItemRegionOptions.map((r) => (
                        <option key={r.SSRRegionId} value={r.SSRRegionId}>
                          {r.SSRRegionShortName || r.SSRRegionName}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <Field label="SSR Year">
                    <select
                      name="SSRYearId"
                      value={ssrItemForm.SSRYearId}
                      onChange={onSsrItemChange}
                      style={inputStyle}
                    >
                      <option value="">Select Year</option>
                      {itemMasterYears.map((y) => (
                        <option key={y.YearId} value={y.YearId}>
                          {y.Year}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <Field label="Item Number" required>
                    <input
                      name="ItemNumber"
                      value={ssrItemForm.ItemNumber}
                      onChange={onSsrItemChange}
                      maxLength={50}
                      required
                      style={inputStyle}
                    />
                  </Field>
                </div>
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "repeat(3, minmax(0, 1fr))",
                    gap: 14,
                    marginTop: 14,
                  }}
                >
                  <Field label="Effective Date">
                    <input
                      type="date"
                      name="EffectiveDate"
                      value={ssrItemForm.EffectiveDate}
                      onChange={onSsrItemChange}
                      style={inputStyle}
                    />
                  </Field>
                  <Field label="Category">
                    <select
                      name="CategoryId"
                      value={ssrItemForm.CategoryId}
                      onChange={onSsrItemChange}
                      disabled={!ssrItemForm.RegionId}
                      style={inputStyle}
                    >
                      <option value="">Select Category</option>
                      {ssrItemFormCategories.map((c) => (
                        <option key={c.SSRCategoryId} value={c.SSRCategoryId}>
                          {c.SSRCategoryShortName || c.SSRCategoryName}
                          {c.SSRCategoryShortName && c.SSRCategoryName
                            ? ` — ${c.SSRCategoryName}`
                            : ""}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <Field label="Sub Category">
                    <select
                      name="SubCategoryId"
                      value={ssrItemForm.SubCategoryId}
                      onChange={onSsrItemChange}
                      disabled={!ssrItemForm.CategoryId}
                      style={inputStyle}
                    >
                      <option value="">Select Sub Category</option>
                      {ssrItemFormSubCategories.map((sc) => (
                        <option
                          key={sc.SSRSubCategoryId}
                          value={sc.SSRSubCategoryId}
                        >
                          {sc.SSRSubCategoryShortName || sc.SSRSubCategoryName}
                          {sc.SSRSubCategoryShortName && sc.SSRSubCategoryName
                            ? ` — ${sc.SSRSubCategoryName}`
                            : ""}
                        </option>
                      ))}
                    </select>
                  </Field>
                </div>
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "repeat(4, minmax(0, 1fr))",
                    gap: 14,
                    marginTop: 14,
                  }}
                >
                  <Field label="Item Description" required span>
                    <textarea
                      name="ItemDescription"
                      value={ssrItemForm.ItemDescription}
                      onChange={onSsrItemChange}
                      required
                      rows={4}
                      style={{
                        ...inputStyle,
                        width: "100%",
                        minHeight: 96,
                        resize: "vertical",
                        fontFamily: "inherit",
                      }}
                    />
                  </Field>
                  <Field
                    label="Item Short Description"
                    span
                    note={`Max ${Math.max(
                      0,
                      150 -
                        String(ssrItemForm.ItemShortDescription || "").length,
                    )} characters`}
                  >
                    <input
                      name="ItemShortDescription"
                      value={ssrItemForm.ItemShortDescription}
                      onChange={onSsrItemChange}
                      maxLength={150}
                      style={inputStyle}
                    />
                  </Field>
                  <Field label="Unit">
                    <select
                      name="UnitId"
                      value={ssrItemForm.UnitId}
                      onChange={onSsrItemChange}
                      style={inputStyle}
                    >
                      <option value="">Select Unit</option>
                      {[...unitList]
                        .sort((a, b) =>
                          String(a.UnitShortName || a.UnitName || "").localeCompare(
                            String(b.UnitShortName || b.UnitName || ""),
                          ),
                        )
                        .map((u) => (
                          <option key={u.UnitId} value={u.UnitId}>
                            {u.UnitShortName || u.UnitName}
                          </option>
                        ))}
                    </select>
                  </Field>
                  <Field label="Completed Rate">
                    <input
                      name="CompletedRate"
                      type="number"
                      step="any"
                      value={ssrItemForm.CompletedRate}
                      onChange={onSsrItemChange}
                      style={inputStyle}
                    />
                  </Field>
                  <Field label="Labour Rate">
                    <input
                      name="LabourRate"
                      type="number"
                      step="any"
                      value={ssrItemForm.LabourRate}
                      onChange={onSsrItemChange}
                      style={inputStyle}
                    />
                  </Field>
                </div>
                <div style={{ display: "flex", gap: 10, marginTop: 18 }}>
                  <PrimaryButton disabled={savingSsrItem}>
                    {savingSsrItem
                      ? "Saving…"
                      : editingSsrItemId
                        ? "Update item"
                        : "Save item"}
                  </PrimaryButton>
                  {editingSsrItemId && (
                    <SecondaryButton type="button" onClick={resetSsrItemEdit}>
                      Cancel edit
                    </SecondaryButton>
                  )}
                </div>
              </FormShell>

              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(5, minmax(0, 1fr))",
                  gap: 12,
                  alignItems: "end",
                  marginTop: 22,
                  marginBottom: 12,
                }}
              >
                <Field label="SSR Region">
                  <select
                    value={ssrItemFilterRegionId}
                    onChange={(e) => {
                      const value = e.target.value;
                      setSsrItemFilterRegionId(value);
                      setSsrItemFilterYearId("");
                      setSsrItemFilterCategoryId("");
                      setSsrItemFilterSubCategoryId("");
                      setSsrItemListYears([]);
                      setSsrItemListCategories([]);
                      setSsrItemListSubCategories([]);
                      setSsrItemList([]);
                      loadSsrItemListYears(value);
                      loadSsrItemListCategories(value);
                    }}
                    style={inputStyle}
                  >
                    <option value="">Select SSR Region</option>
                    {ssrItemRegionOptions.map((r) => (
                      <option key={r.SSRRegionId} value={r.SSRRegionId}>
                        {r.SSRRegionShortName || r.SSRRegionName}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="SSR Year">
                  <select
                    value={ssrItemFilterYearId}
                    onChange={(e) => setSsrItemFilterYearId(e.target.value)}
                    disabled={!ssrItemFilterRegionId}
                    style={inputStyle}
                  >
                    <option value="">
                      {ssrItemFilterRegionId
                        ? "Select SSR Year"
                        : "Select SSR Region first"}
                    </option>
                    {ssrItemListYears.map((y) => (
                      <option key={y.YearId} value={y.YearId}>
                        {y.Year}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="SSR Category">
                  <select
                    value={ssrItemFilterCategoryId}
                    onChange={(e) => {
                      const value = e.target.value;
                      setSsrItemFilterCategoryId(value);
                      setSsrItemFilterSubCategoryId("");
                      setSsrItemListSubCategories([]);
                      loadSsrItemListSubCategories(value);
                    }}
                    disabled={!ssrItemFilterRegionId}
                    style={inputStyle}
                  >
                    <option value="">All SSR Categories</option>
                    {ssrItemListCategories.map((c) => (
                      <option key={c.SSRCategoryId} value={c.SSRCategoryId}>
                        {c.SSRCategoryShortName || c.SSRCategoryName}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="SSR Sub Category">
                  <select
                    value={ssrItemFilterSubCategoryId}
                    onChange={(e) =>
                      setSsrItemFilterSubCategoryId(e.target.value)
                    }
                    disabled={!ssrItemFilterCategoryId}
                    style={inputStyle}
                  >
                    <option value="">All SSR Sub Categories</option>
                    {ssrItemListSubCategories.map((sc) => (
                      <option
                        key={sc.SSRSubCategoryId}
                        value={sc.SSRSubCategoryId}
                      >
                        {sc.SSRSubCategoryShortName || sc.SSRSubCategoryName}
                      </option>
                    ))}
                  </select>
                </Field>
                <SecondaryButton
                  type="button"
                  disabled={!ssrItemFilterRegionId || !ssrItemFilterYearId}
                  onClick={() =>
                    loadSsrItemList(currentUser, {
                      regionId: ssrItemFilterRegionId,
                      ssrYearId: ssrItemFilterYearId,
                      categoryId: ssrItemFilterCategoryId,
                      subCategoryId: ssrItemFilterSubCategoryId,
                    })
                  }
                >
                  Refresh list
                </SecondaryButton>
              </div>
              <div
                style={{
                  fontSize: 12.5,
                  color: theme.colors.inkSoft,
                  marginBottom: 8,
                }}
              >
                Select SSR Region and SSR Year to list items. SSR Category and
                SSR Sub Category are optional.
              </div>
              <div style={{ maxWidth: 480, marginBottom: 12 }}>
                <Field label="Search description">
                  <input
                    type="search"
                    value={ssrItemDescriptionSearch}
                    onChange={(e) => setSsrItemDescriptionSearch(e.target.value)}
                    placeholder="Type text from the item description"
                    style={inputStyle}
                  />
                </Field>
              </div>
              <div
                style={{
                  overflowX: "auto",
                  border: `1px solid ${theme.colors.line}`,
                  borderRadius: 10,
                  maxHeight: 320,
                  overflowY: "auto",
                }}
              >
                <table className="wrms-table">
                  <thead>
                    <tr>
                      <th>Item Code</th>
                      <th>Item Number</th>
                      <th>Description</th>
                      <th>Unit</th>
                      <th>Completed Rate</th>
                      <th>Labour Rate</th>
                      <th
                        style={{
                          position: "sticky",
                          right: 0,
                          background: theme.colors.navy,
                          zIndex: 1,
                        }}
                      >
                        Action
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {loadingSsrItemList ? (
                      <EmptyRow colSpan={7}>Loading…</EmptyRow>
                    ) : !ssrItemFilterRegionId || !ssrItemFilterYearId ? (
                      <EmptyRow colSpan={7}>
                        Select SSR Region and SSR Year above, then click Refresh
                        list.
                      </EmptyRow>
                    ) : visibleSsrItemList.length ? (
                      visibleSsrItemList.map((row) => (
                        <tr key={row.ItemId}>
                          <td
                            style={{
                              fontFamily: theme.font.mono,
                              whiteSpace: "nowrap",
                              verticalAlign: "top",
                            }}
                          >
                            {row.ItemCode || ""}
                          </td>
                          <td
                            style={{
                              fontFamily: theme.font.mono,
                              whiteSpace: "nowrap",
                              verticalAlign: "top",
                            }}
                          >
                            {row.ItemNumber || ""}
                          </td>
                          <td style={{ minWidth: 280, verticalAlign: "top" }}>
                            <DescriptionPreview
                              text={String(row.ItemDescription || "").trim()}
                            />
                          </td>
                          <td style={{ whiteSpace: "nowrap", verticalAlign: "top" }}>
                            {row.UnitShortName || ""}
                          </td>
                          <td
                            style={{
                              fontFamily: theme.font.mono,
                              whiteSpace: "nowrap",
                              verticalAlign: "top",
                            }}
                          >
                            {formatRupees(row.CompletedRate)}
                          </td>
                          <td
                            style={{
                              fontFamily: theme.font.mono,
                              whiteSpace: "nowrap",
                              verticalAlign: "top",
                            }}
                          >
                            {formatRupees(row.LabourRate)}
                          </td>
                          <td
                            style={{
                              position: "sticky",
                              right: 0,
                              background: "#fff",
                              whiteSpace: "nowrap",
                              verticalAlign: "top",
                              boxShadow: "-6px 0 8px rgba(15, 42, 68, 0.06)",
                            }}
                          >
                            <GhostIconButton
                              tone={theme.colors.accent}
                              onClick={() => startSsrItemEdit(row)}
                            >
                              ✎ Edit
                            </GhostIconButton>
                          </td>
                        </tr>
                      ))
                    ) : (
                      <EmptyRow colSpan={7}>
                        {ssrItemList.length
                          ? "No items match that description."
                          : "No items found — add one above."}
                      </EmptyRow>
                    )}
                  </tbody>
                </table>
              </div>
            </Card>
          )}

          {activeMaster === "item-master" && canManageItemMaster && (
            <Card
              eyebrow="Master · Item"
              title={
                editingItemMasterId
                  ? `Edit item #${editingItemMasterId}`
                  : "Enter / Update / Edit NON SSR Items"
              }
              subtitle="Add / edit MasterItem rows. FK fields use short names from lookup tables."
            >
              {itemMasterRoleBanner && (
                <div
                  style={{
                    marginBottom: 14,
                    padding: "10px 12px",
                    borderRadius: 8,
                    border: `1px solid ${theme.colors.line}`,
                    background: "#fff8e8",
                    color: "#8a5a00",
                    fontSize: 13.5,
                    fontWeight: 600,
                  }}
                >
                  {itemMasterRoleBanner}
                </div>
              )}

              <FormShell onSubmit={onItemMasterSubmit}>
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns:
                      "minmax(0, 1fr) minmax(0, 1.25fr) minmax(0, 1.25fr) repeat(3, minmax(0, 1fr))",
                    gap: 8,
                  }}
                >
                  <Field label="Item Id">
                    <input
                      value={itemMasterForm.ItemId || "(New)"}
                      disabled
                      readOnly
                      style={{
                        ...inputStyle,
                        background: "#EEF1F4",
                        color: theme.colors.inkSoft,
                        cursor: "not-allowed",
                      }}
                    />
                  </Field>
                  <Field label="Item Code">
                    <input
                      name="ItemCode"
                      value={itemMasterForm.ItemCode}
                      onChange={onItemMasterChange}
                      maxLength={20}
                      readOnly={itemNumberIsAuto}
                      disabled={itemNumberIsAuto}
                      placeholder={itemNumberIsAuto ? "Auto generated" : ""}
                      style={
                        itemNumberIsAuto
                          ? {
                              ...inputStyle,
                              background: "#EEF1F4",
                              color: theme.colors.inkSoft,
                              cursor: "not-allowed",
                            }
                          : inputStyle
                      }
                    />
                  </Field>
                  <Field label="User">
                    <input
                      value={itemMasterForm.UserName || ""}
                      disabled
                      readOnly
                      style={{
                        ...inputStyle,
                        background: "#EEF1F4",
                        color: theme.colors.inkSoft,
                        cursor: "not-allowed",
                      }}
                    />
                  </Field>
                  <Field label="Region" required>
                    <select
                      name="RegionId"
                      value={itemMasterForm.RegionId}
                      onChange={onItemMasterChange}
                      required
                      disabled={!isSuperAdmin}
                      style={{
                        ...inputStyle,
                        ...(!isSuperAdmin
                          ? {
                              background: "#EEF1F4",
                              color: theme.colors.inkSoft,
                              cursor: "not-allowed",
                            }
                          : null),
                      }}
                    >
                      <option value="">Select Region</option>
                      {itemMasterRegionOptions.map((r) => (
                        <option key={r.SSRRegionId} value={r.SSRRegionId}>
                          {r.SSRRegionShortName || r.SSRRegionName}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <Field label="SSR Year">
                    <select
                      name="SSRYearId"
                      value={itemMasterForm.SSRYearId}
                      onChange={onItemMasterChange}
                      style={inputStyle}
                    >
                      <option value="">Select Year</option>
                      {itemMasterYears.map((y) => (
                        <option key={y.YearId} value={y.YearId}>
                          {y.Year}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <Field label="Item Number" required>
                    <input
                      name="ItemNumber"
                      value={itemMasterForm.ItemNumber}
                      onChange={onItemMasterChange}
                      maxLength={50}
                      style={inputStyle}
                    />
                  </Field>
                </div>

                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "repeat(3, minmax(0, 1fr))",
                    gap: 14,
                    marginTop: 14,
                  }}
                >
                  <Field label="Effective Date">
                    <input
                      type="date"
                      name="EffectiveDate"
                      value={itemMasterForm.EffectiveDate}
                      onChange={onItemMasterChange}
                      style={inputStyle}
                    />
                  </Field>
                  <Field label="Category">
                    <select
                      name="CategoryId"
                      value={itemMasterForm.CategoryId}
                      onChange={onItemMasterChange}
                      disabled={!itemMasterForm.RegionId}
                      style={inputStyle}
                    >
                      <option value="">Select Category</option>
                      {itemMasterCategories.map((c) => (
                        <option
                          key={c.SSRCategoryId}
                          value={c.SSRCategoryId}
                        >
                          {c.SSRCategoryShortName || c.SSRCategoryName}
                          {c.SSRCategoryShortName && c.SSRCategoryName
                            ? ` — ${c.SSRCategoryName}`
                            : ""}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <Field label="Sub Category">
                    <select
                      name="SubCategoryId"
                      value={itemMasterForm.SubCategoryId}
                      onChange={onItemMasterChange}
                      disabled={!itemMasterForm.CategoryId}
                      style={inputStyle}
                    >
                      <option value="">Select Sub Category</option>
                      {itemMasterSubCategories.map((sc) => (
                        <option
                          key={sc.SSRSubCategoryId}
                          value={sc.SSRSubCategoryId}
                        >
                          {sc.SSRSubCategoryShortName ||
                            sc.SSRSubCategoryName}
                          {sc.SSRSubCategoryShortName &&
                          sc.SSRSubCategoryName
                            ? ` — ${sc.SSRSubCategoryName}`
                            : ""}
                        </option>
                      ))}
                    </select>
                  </Field>
                </div>

                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "repeat(4, minmax(0, 1fr))",
                    gap: 14,
                    marginTop: 14,
                  }}
                >
                  <Field label="Item Description" required span>
                    <textarea
                      name="ItemDescription"
                      value={itemMasterForm.ItemDescription}
                      onChange={onItemMasterChange}
                      required
                      rows={4}
                      style={{
                        ...inputStyle,
                        width: "100%",
                        minHeight: 96,
                        resize: "vertical",
                        fontFamily: "inherit",
                      }}
                    />
                  </Field>
                  <Field
                    label="Item Short Description"
                    span
                    note={`Max ${Math.max(
                      0,
                      150 -
                        String(itemMasterForm.ItemShortDescription || "")
                          .length,
                    )} characters`}
                  >
                    <input
                      name="ItemShortDescription"
                      value={itemMasterForm.ItemShortDescription}
                      onChange={onItemMasterChange}
                      maxLength={150}
                      style={inputStyle}
                    />
                  </Field>
                  <Field label="Unit">
                    <select
                      name="UnitId"
                      value={itemMasterForm.UnitId}
                      onChange={onItemMasterChange}
                      style={inputStyle}
                    >
                      <option value="">Select Unit</option>
                      {[...unitList]
                        .sort((a, b) =>
                          String(
                            a.UnitShortName || a.UnitName || "",
                          ).localeCompare(
                            String(b.UnitShortName || b.UnitName || ""),
                          ),
                        )
                        .map((u) => (
                          <option key={u.UnitId} value={u.UnitId}>
                            {u.UnitShortName || u.UnitName}
                          </option>
                        ))}
                    </select>
                  </Field>
                  <Field label="Completed Rate">
                    <input
                      name="CompletedRate"
                      type="number"
                      step="any"
                      value={itemMasterForm.CompletedRate}
                      onChange={onItemMasterChange}
                      style={inputStyle}
                    />
                  </Field>
                  <Field label="Labour Rate">
                    <input
                      name="LabourRate"
                      type="number"
                      step="any"
                      value={itemMasterForm.LabourRate}
                      onChange={onItemMasterChange}
                      style={inputStyle}
                    />
                  </Field>
                </div>
                <div style={{ display: "flex", gap: 10, marginTop: 18 }}>
                  <PrimaryButton disabled={savingItemMaster}>
                    {savingItemMaster
                      ? "Saving…"
                      : editingItemMasterId
                        ? "Update item"
                        : "Save item"}
                  </PrimaryButton>
                  {editingItemMasterId && (
                    <SecondaryButton onClick={resetItemMasterEdit}>
                      Cancel edit
                    </SecondaryButton>
                  )}
                </div>
              </FormShell>

              <div
                style={{
                  display: "grid",
                  gridTemplateColumns:
                    isSuperAdmin &&
                    Number(itemMasterFilterRegionId) ===
                      ITEM_MASTER_INDV_USER_REGION_ID
                      ? "minmax(0, 1fr) minmax(0, 1.6fr) repeat(4, minmax(0, 1fr))"
                      : isSuperAdmin &&
                          Number(itemMasterFilterRegionId) ===
                            ITEM_MASTER_ORG_ADMIN_REGION_ID
                        ? "repeat(6, minmax(0, 1fr))"
                        : "repeat(5, minmax(0, 1fr))",
                  gap: 12,
                  alignItems: "end",
                  marginBottom: 12,
                }}
              >
                <Field label="SSR Region">
                  <select
                    value={itemMasterFilterRegionId}
                    onChange={(e) => {
                      const value = e.target.value;
                      setItemMasterFilterRegionId(value);
                      setItemMasterFilterOrganizationId("");
                      setItemMasterFilterUserId("");
                      setItemMasterFilterUsers([]);
                      setItemMasterFilterYearId("");
                      setItemMasterFilterCategoryId("");
                      setItemMasterFilterSubCategoryId("");
                      setItemMasterListYears([]);
                      setItemMasterListSubCategories([]);
                      setItemMasterList([]);
                      loadItemMasterListYears(value);
                      loadItemMasterListCategories(value);
                      if (Number(value) === ITEM_MASTER_INDV_USER_REGION_ID) {
                        loadItemMasterIndvUsers();
                      }
                    }}
                    disabled={!isSuperAdmin}
                    style={{
                      ...inputStyle,
                      ...(!isSuperAdmin
                        ? {
                            background: "#EEF1F4",
                            color: theme.colors.inkSoft,
                            cursor: "not-allowed",
                          }
                        : null),
                    }}
                  >
                    {isSuperAdmin && (
                      <option value="">Select SSR Region</option>
                    )}
                    {(isSuperAdmin ? activeRegions : itemMasterRegionOptions).map(
                      (r) => (
                        <option key={r.SSRRegionId} value={r.SSRRegionId}>
                          {r.SSRRegionShortName || r.SSRRegionName}
                        </option>
                      ),
                    )}
                  </select>
                </Field>
                {isSuperAdmin &&
                  Number(itemMasterFilterRegionId) ===
                    ITEM_MASTER_ORG_ADMIN_REGION_ID && (
                    <Field label="Organisation" required>
                      <select
                        value={itemMasterFilterOrganizationId}
                        onChange={(e) =>
                          setItemMasterFilterOrganizationId(e.target.value)
                        }
                        style={inputStyle}
                      >
                        <option value="">Select Organisation</option>
                        {sortOrganizationsByDOrder(organizations).map((org) => (
                          <option
                            key={org.OrganizationId}
                            value={org.OrganizationId}
                          >
                            {org.OrgName || org.OrgCode || org.OrganizationId}
                          </option>
                        ))}
                      </select>
                    </Field>
                  )}
                {isSuperAdmin &&
                  Number(itemMasterFilterRegionId) ===
                    ITEM_MASTER_INDV_USER_REGION_ID && (
                    <Field label="User" required>
                      <select
                        value={itemMasterFilterUserId}
                        onChange={(e) =>
                          setItemMasterFilterUserId(e.target.value)
                        }
                        style={inputStyle}
                      >
                        <option value="">Select User</option>
                        {itemMasterFilterUsers.map((user) => (
                          <option key={user.UserId} value={user.UserId}>
                            {user.UserName || user.UserLoginName || user.UserId}
                          </option>
                        ))}
                      </select>
                    </Field>
                  )}
                <Field label="SSR Year">
                  <select
                    value={itemMasterFilterYearId}
                    onChange={(e) => {
                      setItemMasterFilterYearId(e.target.value);
                    }}
                    disabled={!itemMasterFilterRegionId}
                    style={inputStyle}
                  >
                    <option value="">
                      {itemMasterFilterRegionId
                        ? "Select SSR Year"
                        : "Select SSR Region first"}
                    </option>
                    {itemMasterListYears.map((y) => (
                      <option key={y.YearId} value={y.YearId}>
                        {y.Year}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="SSR Category">
                  <select
                    value={itemMasterFilterCategoryId}
                    onChange={(e) => {
                      const value = e.target.value;
                      setItemMasterFilterCategoryId(value);
                      setItemMasterFilterSubCategoryId("");
                      setItemMasterListSubCategories([]);
                      loadItemMasterListSubCategories(value);
                    }}
                    disabled={!itemMasterFilterRegionId}
                    style={inputStyle}
                  >
                    <option value="">All SSR Categories</option>
                    {itemMasterListCategories.map((c) => (
                      <option key={c.SSRCategoryId} value={c.SSRCategoryId}>
                        {c.SSRCategoryShortName || c.SSRCategoryName}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="SSR Sub Category">
                  <select
                    value={itemMasterFilterSubCategoryId}
                    onChange={(e) => {
                      setItemMasterFilterSubCategoryId(e.target.value);
                    }}
                    disabled={!itemMasterFilterRegionId}
                    style={inputStyle}
                  >
                    <option value="">All SSR Sub Categories</option>
                    {itemMasterListSubCategories.map((sc) => (
                      <option
                        key={sc.SSRSubCategoryId}
                        value={sc.SSRSubCategoryId}
                      >
                        {sc.SSRSubCategoryShortName || sc.SSRSubCategoryName}
                      </option>
                    ))}
                  </select>
                </Field>
                <SecondaryButton
                  type="button"
                  disabled={
                    !itemMasterFilterRegionId ||
                    !itemMasterFilterYearId ||
                    (isSuperAdmin &&
                      ((Number(itemMasterFilterRegionId) ===
                        ITEM_MASTER_ORG_ADMIN_REGION_ID &&
                        !itemMasterFilterOrganizationId) ||
                        (Number(itemMasterFilterRegionId) ===
                          ITEM_MASTER_INDV_USER_REGION_ID &&
                          !itemMasterFilterUserId)))
                  }
                  onClick={() =>
                    loadItemMasterList(currentUser, {
                      regionId: itemMasterFilterRegionId,
                      ssrYearId: itemMasterFilterYearId,
                      categoryId: itemMasterFilterCategoryId,
                      subCategoryId: itemMasterFilterSubCategoryId,
                      organizationId: itemMasterFilterOrganizationId,
                      ownerUserId: itemMasterFilterUserId,
                    })
                  }
                >
                  Refresh list
                </SecondaryButton>
              </div>

              <div
                style={{
                  fontSize: 12.5,
                  color: theme.colors.inkSoft,
                  marginBottom: 8,
                }}
              >
                {isSuperAdmin &&
                Number(itemMasterFilterRegionId) ===
                  ITEM_MASTER_ORG_ADMIN_REGION_ID
                  ? "Select SSR Region, Organisation, and SSR Year to list items. SSR Category and SSR Sub Category are optional."
                  : isSuperAdmin &&
                      Number(itemMasterFilterRegionId) ===
                        ITEM_MASTER_INDV_USER_REGION_ID
                    ? "Select SSR Region, User, and SSR Year to list items. SSR Category and SSR Sub Category are optional."
                    : "Select SSR Region and SSR Year to list items. SSR Category and SSR Sub Category are optional."}
              </div>

              <div style={{ maxWidth: 480, marginBottom: 12 }}>
                <Field label="Search description">
                  <input
                    type="search"
                    value={itemMasterDescriptionSearch}
                    onChange={(e) =>
                      setItemMasterDescriptionSearch(e.target.value)
                    }
                    placeholder="Type text from the item description"
                    style={inputStyle}
                  />
                </Field>
              </div>

              <div
                style={{
                  overflowX: "auto",
                  border: `1px solid ${theme.colors.line}`,
                  borderRadius: 10,
                  maxHeight: 320,
                  overflowY: "auto",
                }}
              >
                <table className="wrms-table">
                  <thead>
                    <tr>
                      <th>
                        <button
                          type="button"
                          onClick={() => sortItemMasterListBy("code")}
                          title="Sort by Item Code"
                          style={{
                            background: "transparent",
                            border: 0,
                            padding: 0,
                            color: "inherit",
                            font: "inherit",
                            letterSpacing: "inherit",
                            textTransform: "inherit",
                            cursor: "pointer",
                          }}
                        >
                          Item Code
                          {itemMasterListSort === "code"
                            ? itemMasterListSortDir === "asc"
                              ? " ↑"
                              : " ↓"
                            : ""}
                        </button>
                      </th>
                      <th>
                        <button
                          type="button"
                          onClick={() => sortItemMasterListBy("number")}
                          title="Sort by Item Number"
                          style={{
                            background: "transparent",
                            border: 0,
                            padding: 0,
                            color: "inherit",
                            font: "inherit",
                            letterSpacing: "inherit",
                            textTransform: "inherit",
                            cursor: "pointer",
                          }}
                        >
                          Item Number
                          {itemMasterListSort === "number"
                            ? itemMasterListSortDir === "asc"
                              ? " ↑"
                              : " ↓"
                            : ""}
                        </button>
                      </th>
                      <th>Description</th>
                      <th>Unit</th>
                      <th>Completed Rate</th>
                      <th
                        style={{
                          position: "sticky",
                          right: 0,
                          background: theme.colors.navy,
                          zIndex: 1,
                        }}
                      >
                        Action
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {loadingItemMaster ? (
                      <EmptyRow colSpan={6}>Loading…</EmptyRow>
                    ) : !itemMasterFilterRegionId ||
                      !itemMasterFilterYearId ? (
                      <EmptyRow colSpan={6}>
                        Select SSR Region and SSR Year above, then click Refresh
                        list.
                      </EmptyRow>
                    ) : visibleItemMasterList.length ? (
                      visibleItemMasterList.map((row) => {
                        const canEditRow =
                          isSuperAdmin ||
                          (itemMasterAllowedRegionId &&
                            Number(row.RegionId) ===
                              Number(itemMasterAllowedRegionId));
                        const desc = String(row.ItemDescription || "").trim();
                        return (
                          <tr key={row.ItemId}>
                            <td
                              style={{
                                fontFamily: theme.font.mono,
                                whiteSpace: "nowrap",
                                verticalAlign: "top",
                              }}
                            >
                              {row.ItemCode || ""}
                            </td>
                            <td
                              style={{
                                fontFamily: theme.font.mono,
                                whiteSpace: "nowrap",
                                verticalAlign: "top",
                              }}
                            >
                              {row.ItemNumber}
                            </td>
                            <td style={{ maxWidth: 520, verticalAlign: "top" }}>
                              <DescriptionPreview text={desc} />
                            </td>
                            <td style={{ verticalAlign: "top" }}>
                              {row.UnitShortName || ""}
                            </td>
                            <td
                              style={{
                                fontFamily: theme.font.mono,
                                verticalAlign: "top",
                                whiteSpace: "nowrap",
                              }}
                            >
                              {formatRupees(row.CompletedRate)}
                            </td>
                            <td
                              style={{
                                position: "sticky",
                                right: 0,
                                background: "#fff",
                                whiteSpace: "nowrap",
                                verticalAlign: "top",
                                boxShadow: "-6px 0 8px rgba(15, 42, 68, 0.06)",
                              }}
                            >
                              {canEditRow ? (
                                <GhostIconButton
                                  tone={theme.colors.accent}
                                  onClick={() => startItemMasterEdit(row)}
                                >
                                  ✎ Edit
                                </GhostIconButton>
                              ) : (
                                "—"
                              )}
                            </td>
                          </tr>
                        );
                      })
                    ) : (
                      <EmptyRow colSpan={6}>
                        {itemMasterList.length
                          ? "No items match that description."
                          : "No items found — add one above."}
                      </EmptyRow>
                    )}
                  </tbody>
                </table>
              </div>
            </Card>
          )}

          {activeMaster === "non-dsr-material" && canManageItemMaster && (
            <Card
              eyebrow="Master · Material"
              title={
                editingNonDsrMaterialId
                  ? `Edit material #${editingNonDsrMaterialId}`
                  : "NON DSR Material"
              }
              subtitle="Add / edit MasterMaterial rows. Item Code follows the NON DSR Item rule."
            >
              {nonDsrMaterialRoleBanner && (
                <div
                  style={{
                    marginBottom: 14,
                    padding: "10px 12px",
                    borderRadius: 8,
                    border: `1px solid ${theme.colors.line}`,
                    background: "#fff8e8",
                    color: "#8a5a00",
                    fontSize: 13.5,
                    fontWeight: 600,
                  }}
                >
                  {nonDsrMaterialRoleBanner}
                </div>
              )}

              <FormShell onSubmit={onNonDsrMaterialSubmit}>
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns:
                      "minmax(0, 1fr) minmax(0, 1.25fr) minmax(0, 1.25fr) repeat(3, minmax(0, 1fr))",
                    gap: 8,
                  }}
                >
                  <Field label="Material Id">
                    <input
                      value={nonDsrMaterialForm.MaterialId || "(New)"}
                      disabled
                      readOnly
                      style={{
                        ...inputStyle,
                        background: "#EEF1F4",
                        color: theme.colors.inkSoft,
                        cursor: "not-allowed",
                      }}
                    />
                  </Field>
                  <Field label="Item Code">
                    <input
                      name="ItemCode"
                      value={nonDsrMaterialForm.ItemCode}
                      onChange={onNonDsrMaterialChange}
                      maxLength={20}
                      readOnly={nonDsrMaterialCodeIsAuto}
                      disabled={nonDsrMaterialCodeIsAuto}
                      placeholder={
                        nonDsrMaterialCodeIsAuto ? "Auto generated" : ""
                      }
                      style={
                        nonDsrMaterialCodeIsAuto
                          ? {
                              ...inputStyle,
                              background: "#EEF1F4",
                              color: theme.colors.inkSoft,
                              cursor: "not-allowed",
                            }
                          : inputStyle
                      }
                    />
                  </Field>
                  <Field label="User">
                    <input
                      value={nonDsrMaterialForm.UserName || ""}
                      disabled
                      readOnly
                      style={{
                        ...inputStyle,
                        background: "#EEF1F4",
                        color: theme.colors.inkSoft,
                        cursor: "not-allowed",
                      }}
                    />
                  </Field>
                  <Field label="Region" required>
                    <select
                      name="SSRRegionId"
                      value={nonDsrMaterialForm.SSRRegionId}
                      onChange={onNonDsrMaterialChange}
                      required
                      disabled={!isSuperAdmin}
                      style={{
                        ...inputStyle,
                        ...(!isSuperAdmin
                          ? {
                              background: "#EEF1F4",
                              color: theme.colors.inkSoft,
                              cursor: "not-allowed",
                            }
                          : null),
                      }}
                    >
                      <option value="">Select Region</option>
                      {itemMasterRegionOptions.map((r) => (
                        <option key={r.SSRRegionId} value={r.SSRRegionId}>
                          {r.SSRRegionShortName || r.SSRRegionName}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <Field label="SSR Year" required>
                    <select
                      name="YearId"
                      value={nonDsrMaterialForm.YearId}
                      onChange={onNonDsrMaterialChange}
                      required
                      style={inputStyle}
                    >
                      <option value="">Select Year</option>
                      {nonDsrMaterialYears.map((y) => (
                        <option key={y.YearId} value={y.YearId}>
                          {y.Year}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <Field label="Item Number" required>
                    <input
                      name="ItemNumber"
                      value={nonDsrMaterialForm.ItemNumber}
                      onChange={onNonDsrMaterialChange}
                      maxLength={50}
                      style={inputStyle}
                    />
                  </Field>
                </div>

                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "repeat(4, minmax(0, 1fr))",
                    gap: 14,
                    marginTop: 14,
                  }}
                >
                  <Field label="Category">
                    <select
                      name="CategoryId"
                      value={nonDsrMaterialForm.CategoryId}
                      onChange={onNonDsrMaterialChange}
                      disabled={!nonDsrMaterialForm.SSRRegionId}
                      style={inputStyle}
                    >
                      <option value="">Select Category</option>
                      {nonDsrMaterialCategories.map((c) => (
                        <option key={c.SSRCategoryId} value={c.SSRCategoryId}>
                          {c.SSRCategoryShortName || c.SSRCategoryName}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <Field label="Sub Category">
                    <select
                      name="SubCategoryId"
                      value={nonDsrMaterialForm.SubCategoryId}
                      onChange={onNonDsrMaterialChange}
                      disabled={!nonDsrMaterialForm.CategoryId}
                      style={inputStyle}
                    >
                      <option value="">Select Sub Category</option>
                      {nonDsrMaterialSubCategories.map((sc) => (
                        <option
                          key={sc.SSRSubCategoryId}
                          value={sc.SSRSubCategoryId}
                        >
                          {sc.SSRSubCategoryShortName || sc.SSRSubCategoryName}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <Field label="Unit" required>
                    <select
                      name="MaterialUnitId"
                      value={nonDsrMaterialForm.MaterialUnitId}
                      onChange={onNonDsrMaterialChange}
                      required
                      style={inputStyle}
                    >
                      <option value="">Select Unit</option>
                      {unitOptions.map((u) => (
                        <option key={u.UnitId} value={u.UnitId}>
                          {u.UnitShortName || u.UnitName}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <Field label="Local Unit" required>
                    <select
                      name="MaterialLocalUnitId"
                      value={nonDsrMaterialForm.MaterialLocalUnitId}
                      onChange={onNonDsrMaterialChange}
                      required
                      style={inputStyle}
                    >
                      <option value="">Select Local Unit</option>
                      {unitOptions.map((u) => (
                        <option key={`local-${u.UnitId}`} value={u.UnitId}>
                          {u.UnitShortName || u.UnitName}
                        </option>
                      ))}
                    </select>
                  </Field>
                </div>

                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "repeat(4, minmax(0, 1fr))",
                    gap: 14,
                    marginTop: 14,
                  }}
                >
                  <Field label="Material Description" required span>
                    <textarea
                      name="MaterialDescription"
                      value={nonDsrMaterialForm.MaterialDescription}
                      onChange={onNonDsrMaterialChange}
                      required
                      maxLength={500}
                      rows={4}
                      style={{
                        ...inputStyle,
                        width: "100%",
                        minHeight: 96,
                        resize: "vertical",
                        fontFamily: "inherit",
                      }}
                    />
                  </Field>
                  <Field label="Material Short Description" span>
                    <input
                      name="MaterialShortDescription"
                      value={nonDsrMaterialForm.MaterialShortDescription}
                      onChange={onNonDsrMaterialChange}
                      maxLength={110}
                      style={inputStyle}
                    />
                  </Field>
                  <Field label="Material Rate">
                    <input
                      name="MaterialRate"
                      type="number"
                      step="any"
                      value={nonDsrMaterialForm.MaterialRate}
                      onChange={onNonDsrMaterialChange}
                      style={inputStyle}
                    />
                  </Field>
                  <Field label="Conversion Factor">
                    <input
                      name="ConversionFactor"
                      type="number"
                      step="any"
                      value={nonDsrMaterialForm.ConversionFactor}
                      onChange={onNonDsrMaterialChange}
                      style={inputStyle}
                    />
                  </Field>
                  <Field label="Load Factor">
                    <input
                      name="MaterialLoadFactor"
                      type="number"
                      step="any"
                      value={nonDsrMaterialForm.MaterialLoadFactor}
                      onChange={onNonDsrMaterialChange}
                      style={inputStyle}
                    />
                  </Field>
                  <Field label="Remarks">
                    <input
                      name="Remarks"
                      value={nonDsrMaterialForm.Remarks}
                      onChange={onNonDsrMaterialChange}
                      maxLength={100}
                      style={inputStyle}
                    />
                  </Field>
                  <Field label="Is Manual">
                    <label
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 8,
                        minHeight: 38,
                      }}
                    >
                      <input
                        type="checkbox"
                        name="IsManual"
                        checked={Boolean(nonDsrMaterialForm.IsManual)}
                        onChange={onNonDsrMaterialChange}
                      />
                      Manual lead
                    </label>
                  </Field>
                </div>
                <div style={{ display: "flex", gap: 10, marginTop: 18 }}>
                  <PrimaryButton disabled={savingNonDsrMaterial}>
                    {savingNonDsrMaterial
                      ? "Saving…"
                      : editingNonDsrMaterialId
                        ? "Update material"
                        : "Save material"}
                  </PrimaryButton>
                  {editingNonDsrMaterialId && (
                    <SecondaryButton onClick={resetNonDsrMaterialEdit}>
                      Cancel edit
                    </SecondaryButton>
                  )}
                </div>
              </FormShell>

              <div
                style={{
                  display: "grid",
                  gridTemplateColumns:
                    isSuperAdmin &&
                    Number(nonDsrMaterialFilterRegionId) ===
                      ITEM_MASTER_INDV_USER_REGION_ID
                      ? "minmax(0, 1fr) minmax(0, 1.6fr) repeat(4, minmax(0, 1fr))"
                      : isSuperAdmin &&
                          Number(nonDsrMaterialFilterRegionId) ===
                            ITEM_MASTER_ORG_ADMIN_REGION_ID
                        ? "repeat(6, minmax(0, 1fr))"
                        : "repeat(5, minmax(0, 1fr))",
                  gap: 12,
                  alignItems: "end",
                  marginBottom: 12,
                }}
              >
                <Field label="SSR Region">
                  <select
                    value={nonDsrMaterialFilterRegionId}
                    onChange={(e) => {
                      const value = e.target.value;
                      setNonDsrMaterialFilterRegionId(value);
                      setNonDsrMaterialFilterOrganizationId("");
                      setNonDsrMaterialFilterUserId("");
                      setNonDsrMaterialFilterUsers([]);
                      setNonDsrMaterialFilterYearId("");
                      setNonDsrMaterialFilterCategoryId("");
                      setNonDsrMaterialFilterSubCategoryId("");
                      setNonDsrMaterialListYears([]);
                      setNonDsrMaterialListSubCategories([]);
                      setNonDsrMaterialList([]);
                      loadNonDsrMaterialListYears(value);
                      loadNonDsrMaterialListCategories(value);
                      if (Number(value) === ITEM_MASTER_INDV_USER_REGION_ID) {
                        loadNonDsrMaterialIndvUsers();
                      }
                    }}
                    disabled={!isSuperAdmin}
                    style={{
                      ...inputStyle,
                      ...(!isSuperAdmin
                        ? {
                            background: "#EEF1F4",
                            color: theme.colors.inkSoft,
                            cursor: "not-allowed",
                          }
                        : null),
                    }}
                  >
                    {isSuperAdmin && (
                      <option value="">Select SSR Region</option>
                    )}
                    {(isSuperAdmin ? activeRegions : itemMasterRegionOptions).map(
                      (r) => (
                        <option key={r.SSRRegionId} value={r.SSRRegionId}>
                          {r.SSRRegionShortName || r.SSRRegionName}
                        </option>
                      ),
                    )}
                  </select>
                </Field>
                {isSuperAdmin &&
                  Number(nonDsrMaterialFilterRegionId) ===
                    ITEM_MASTER_ORG_ADMIN_REGION_ID && (
                    <Field label="Organisation" required>
                      <select
                        value={nonDsrMaterialFilterOrganizationId}
                        onChange={(e) =>
                          setNonDsrMaterialFilterOrganizationId(e.target.value)
                        }
                        style={inputStyle}
                      >
                        <option value="">Select Organisation</option>
                        {sortOrganizationsByDOrder(organizations).map((org) => (
                          <option
                            key={org.OrganizationId}
                            value={org.OrganizationId}
                          >
                            {org.OrgName || org.OrgCode || org.OrganizationId}
                          </option>
                        ))}
                      </select>
                    </Field>
                  )}
                {isSuperAdmin &&
                  Number(nonDsrMaterialFilterRegionId) ===
                    ITEM_MASTER_INDV_USER_REGION_ID && (
                    <Field label="User" required>
                      <select
                        value={nonDsrMaterialFilterUserId}
                        onChange={(e) =>
                          setNonDsrMaterialFilterUserId(e.target.value)
                        }
                        style={inputStyle}
                      >
                        <option value="">Select User</option>
                        {nonDsrMaterialFilterUsers.map((user) => (
                          <option key={user.UserId} value={user.UserId}>
                            {user.UserName || user.UserLoginName || user.UserId}
                          </option>
                        ))}
                      </select>
                    </Field>
                  )}
                <Field label="SSR Year">
                  <select
                    value={nonDsrMaterialFilterYearId}
                    onChange={(e) =>
                      setNonDsrMaterialFilterYearId(e.target.value)
                    }
                    disabled={!nonDsrMaterialFilterRegionId}
                    style={inputStyle}
                  >
                    <option value="">
                      {nonDsrMaterialFilterRegionId
                        ? "Select SSR Year"
                        : "Select SSR Region first"}
                    </option>
                    {nonDsrMaterialListYears.map((y) => (
                      <option key={y.YearId} value={y.YearId}>
                        {y.Year}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="SSR Category">
                  <select
                    value={nonDsrMaterialFilterCategoryId}
                    onChange={(e) => {
                      const value = e.target.value;
                      setNonDsrMaterialFilterCategoryId(value);
                      setNonDsrMaterialFilterSubCategoryId("");
                      setNonDsrMaterialListSubCategories([]);
                      loadNonDsrMaterialListSubCategories(value);
                    }}
                    disabled={!nonDsrMaterialFilterRegionId}
                    style={inputStyle}
                  >
                    <option value="">All SSR Categories</option>
                    {nonDsrMaterialListCategories.map((c) => (
                      <option key={c.SSRCategoryId} value={c.SSRCategoryId}>
                        {c.SSRCategoryShortName || c.SSRCategoryName}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="SSR Sub Category">
                  <select
                    value={nonDsrMaterialFilterSubCategoryId}
                    onChange={(e) =>
                      setNonDsrMaterialFilterSubCategoryId(e.target.value)
                    }
                    disabled={!nonDsrMaterialFilterRegionId}
                    style={inputStyle}
                  >
                    <option value="">All SSR Sub Categories</option>
                    {nonDsrMaterialListSubCategories.map((sc) => (
                      <option
                        key={sc.SSRSubCategoryId}
                        value={sc.SSRSubCategoryId}
                      >
                        {sc.SSRSubCategoryShortName || sc.SSRSubCategoryName}
                      </option>
                    ))}
                  </select>
                </Field>
                <SecondaryButton
                  type="button"
                  disabled={
                    !nonDsrMaterialFilterRegionId ||
                    (isSuperAdmin &&
                      ((Number(nonDsrMaterialFilterRegionId) ===
                        ITEM_MASTER_ORG_ADMIN_REGION_ID &&
                        !nonDsrMaterialFilterOrganizationId) ||
                        (Number(nonDsrMaterialFilterRegionId) ===
                          ITEM_MASTER_INDV_USER_REGION_ID &&
                          !nonDsrMaterialFilterUserId)))
                  }
                  onClick={() =>
                    loadNonDsrMaterialList(currentUser, {
                      regionId: nonDsrMaterialFilterRegionId,
                      ssrYearId: nonDsrMaterialFilterYearId,
                      categoryId: nonDsrMaterialFilterCategoryId,
                      subCategoryId: nonDsrMaterialFilterSubCategoryId,
                      organizationId: nonDsrMaterialFilterOrganizationId,
                      ownerUserId: nonDsrMaterialFilterUserId,
                    })
                  }
                >
                  Refresh list
                </SecondaryButton>
              </div>

              <div
                style={{
                  fontSize: 12.5,
                  color: theme.colors.inkSoft,
                  marginBottom: 8,
                }}
              >
                {isSuperAdmin &&
                Number(nonDsrMaterialFilterRegionId) ===
                  ITEM_MASTER_ORG_ADMIN_REGION_ID
                  ? "Select SSR Region and Organisation to list materials. SSR Year, SSR Category, and SSR Sub Category are optional."
                  : isSuperAdmin &&
                      Number(nonDsrMaterialFilterRegionId) ===
                        ITEM_MASTER_INDV_USER_REGION_ID
                    ? "Select SSR Region and User to list materials. SSR Year, SSR Category, and SSR Sub Category are optional."
                    : "Select SSR Region to list materials. SSR Year, SSR Category, and SSR Sub Category are optional."}
              </div>

              <div style={{ maxWidth: 480, marginBottom: 12 }}>
                <Field label="Search description">
                  <input
                    type="search"
                    value={nonDsrMaterialDescriptionSearch}
                    onChange={(e) =>
                      setNonDsrMaterialDescriptionSearch(e.target.value)
                    }
                    placeholder="Type text from the material description"
                    style={inputStyle}
                  />
                </Field>
              </div>

              <div
                style={{
                  overflowX: "auto",
                  border: `1px solid ${theme.colors.line}`,
                  borderRadius: 10,
                }}
              >
                <table className="wrms-table">
                  <thead>
                    <tr>
                      <th>ID</th>
                      <th style={{ minWidth: 130, whiteSpace: "nowrap" }}>
                        Item Code
                      </th>
                      <th>Number</th>
                      <th style={{ minWidth: 360 }}>Description</th>
                      <th>Unit</th>
                      <th>Local Unit</th>
                      <th style={{ whiteSpace: "nowrap" }}>Rate</th>
                      <th
                        style={{
                          position: "sticky",
                          right: 0,
                          background: theme.colors.navy,
                          zIndex: 1,
                        }}
                      >
                        Action
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {loadingNonDsrMaterial ? (
                      <EmptyRow colSpan={8}>Loading…</EmptyRow>
                    ) : !nonDsrMaterialFilterRegionId ? (
                      <EmptyRow colSpan={8}>
                        Select SSR Region above, then click Refresh list.
                      </EmptyRow>
                    ) : isSuperAdmin &&
                      Number(nonDsrMaterialFilterRegionId) ===
                        ITEM_MASTER_ORG_ADMIN_REGION_ID &&
                      !nonDsrMaterialFilterOrganizationId ? (
                      <EmptyRow colSpan={8}>
                        Select Organisation above, then click Refresh list.
                      </EmptyRow>
                    ) : isSuperAdmin &&
                      Number(nonDsrMaterialFilterRegionId) ===
                        ITEM_MASTER_INDV_USER_REGION_ID &&
                      !nonDsrMaterialFilterUserId ? (
                      <EmptyRow colSpan={8}>
                        Select User above, then click Refresh list.
                      </EmptyRow>
                    ) : visibleNonDsrMaterials.length ? (
                      visibleNonDsrMaterials.map((row) => {
                        const canEditRow =
                          isSuperAdmin ||
                          (itemMasterAllowedRegionId &&
                            Number(row.SSRRegionId) ===
                              Number(itemMasterAllowedRegionId));
                        return (
                          <tr key={row.MaterialId}>
                            <td
                              style={{
                                fontFamily: theme.font.mono,
                                color: theme.colors.inkSoft,
                              }}
                            >
                              {row.MaterialId}
                            </td>
                            <td
                              style={{
                                fontFamily: theme.font.mono,
                                minWidth: 130,
                                whiteSpace: "nowrap",
                              }}
                            >
                              {row.ItemCode || ""}
                            </td>
                            <td style={{ fontFamily: theme.font.mono }}>
                              {row.ItemNumber || ""}
                            </td>
                            <td style={{ minWidth: 360 }}>
                              {row.MaterialDescription}
                            </td>
                            <td style={{ fontFamily: theme.font.mono }}>
                              {row.MaterialUnitShortName || ""}
                            </td>
                            <td style={{ fontFamily: theme.font.mono }}>
                              {row.MaterialLocalUnitShortName || ""}
                            </td>
                            <td
                              style={{
                                fontFamily: theme.font.mono,
                                textAlign: "right",
                                whiteSpace: "nowrap",
                              }}
                            >
                              {formatRupees(row.MaterialRate)}
                            </td>
                            <td
                              style={{
                                position: "sticky",
                                right: 0,
                                background: "#fff",
                                whiteSpace: "nowrap",
                                boxShadow:
                                  "-6px 0 8px rgba(15, 42, 68, 0.06)",
                              }}
                            >
                              {canEditRow ? (
                                <GhostIconButton
                                  tone={theme.colors.accent}
                                  onClick={() => startNonDsrMaterialEdit(row)}
                                >
                                  ✎ Edit
                                </GhostIconButton>
                              ) : (
                                "—"
                              )}
                            </td>
                          </tr>
                        );
                      })
                    ) : (
                      <EmptyRow colSpan={8}>
                        {nonDsrMaterialList.length
                          ? "No materials match that description."
                          : "No materials found — add one above."}
                      </EmptyRow>
                    )}
                  </tbody>
                </table>
              </div>
            </Card>
          )}

          {/* ── Print SSR ── */}
          {activeMaster === "print-ssr" && isSuperAdmin && (
            <Card
              eyebrow="Reports · SSR"
              title="Print SSR"
              subtitle="Select SSR filters and print the SSR item catalogue. Category and Sub Category are optional."
            >
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "1fr 1fr",
                  gap: 14,
                }}
              >
                <Field label="SSR Region" required>
                  <select
                    value={printSsrRegionId}
                    onChange={(e) => {
                      const regionId = e.target.value;
                      setPrintSsrRegionId(regionId);
                      setPrintSsrOrganizationId("");
                      setPrintSsrYearId("");
                      setPrintSsrCategoryId("");
                      setPrintSsrSubCategoryId("");
                      setPrintSsrSubCategories([]);
                      loadPrintSsrYears(regionId);
                      loadPrintSsrCategories(regionId);
                    }}
                    style={inputStyle}
                  >
                    <option value="">Select SSR Region</option>
                    {activeRegions.map((r) => (
                      <option key={r.SSRRegionId} value={r.SSRRegionId}>
                        {r.SSRRegionShortName || r.SSRRegionName}
                      </option>
                    ))}
                  </select>
                </Field>

                <Field label="SSR Year" required>
                  <select
                    value={printSsrYearId}
                    onChange={(e) => setPrintSsrYearId(e.target.value)}
                    disabled={!printSsrRegionId}
                    style={inputStyle}
                  >
                    <option value="">
                      {printSsrRegionId
                        ? "Select SSR Year"
                        : "Select SSR Region first"}
                    </option>
                    {printSsrYears.map((y) => (
                      <option key={y.YearId} value={y.YearId}>
                        {y.Year}
                      </option>
                    ))}
                  </select>
                </Field>

                {Number(printSsrRegionId) === ITEM_MASTER_ORG_ADMIN_REGION_ID && (
                  <Field label="Organisation" required span>
                    <select
                      value={printSsrOrganizationId}
                      onChange={(e) => setPrintSsrOrganizationId(e.target.value)}
                      style={inputStyle}
                    >
                      <option value="">Select Organisation</option>
                      {sortOrganizationsByDOrder(organizations).map((org) => (
                        <option key={org.OrganizationId} value={org.OrganizationId}>
                          {org.OrgName || org.OrgCode || org.OrganizationId}
                        </option>
                      ))}
                    </select>
                  </Field>
                )}

                <Field label="SSR Category">
                  <select
                    value={printSsrCategoryId}
                    onChange={(e) => {
                      const categoryId = e.target.value;
                      setPrintSsrCategoryId(categoryId);
                      setPrintSsrSubCategoryId("");
                      loadPrintSsrSubCategories(categoryId);
                    }}
                    disabled={!printSsrRegionId}
                    style={inputStyle}
                  >
                    <option value="">All Categories</option>
                    {printSsrCategories.map((c) => (
                      <option key={c.SSRCategoryId} value={c.SSRCategoryId}>
                        {c.SSRCategoryShortName || c.SSRCategoryName}
                      </option>
                    ))}
                  </select>
                </Field>

                <Field label="SSR Sub Category">
                  <select
                    value={printSsrSubCategoryId}
                    onChange={(e) => setPrintSsrSubCategoryId(e.target.value)}
                    disabled={!printSsrCategoryId}
                    style={inputStyle}
                  >
                    <option value="">All Sub Categories</option>
                    {printSsrSubCategories.map((s) => (
                      <option
                        key={s.SSRSubCategoryId}
                        value={s.SSRSubCategoryId}
                      >
                        {s.SSRSubCategoryShortName || s.SSRSubCategoryName}
                      </option>
                    ))}
                  </select>
                </Field>
              </div>

              <div style={{ marginTop: 18 }}>
                <PrimaryButton
                  type="button"
                  onClick={handlePrintSsr}
                  disabled={
                    printingSsr ||
                    !printSsrRegionId ||
                    !printSsrYearId ||
                    (Number(printSsrRegionId) ===
                      ITEM_MASTER_ORG_ADMIN_REGION_ID &&
                      !printSsrOrganizationId)
                  }
                >
                  {printingSsr ? "Printing…" : "Print SSR"}
                </PrimaryButton>
              </div>
            </Card>
          )}

          {/* ── User Track Record ── */}
          {activeMaster === "user-track" && isSuperAdmin && (
            <Card
              eyebrow="Reports · User Track"
              title="User Track Record"
              titleAction={
                isSuperAdmin ? (
                  <button
                    type="button"
                    onClick={() => {
                      setLogicDocMenu([
                        { process: "ARCHITECTURE", label: "Architecture" },
                        { process: "USER_TRACK", label: "Logic Document" },
                        { process: "COMMIT_PUSH", label: "Commit & Push" },
                        { process: "EMAIL_LOGIC", label: "E-Mail Logic" },
                      ]);
                      setLogicDocProcess("");
                    }}
                    style={{
                      flexShrink: 0,
                      fontSize: 13,
                      fontWeight: 600,
                      padding: "8px 12px",
                      borderRadius: 8,
                      border: `1px solid ${theme.colors.navy}`,
                      background: "#fff",
                      color: theme.colors.navy,
                      cursor: "pointer",
                    }}
                  >
                    Logic–Functionality
                  </button>
                ) : null
              }
              subtitle="Select an organization, optionally a user, and view session log history in India Standard Time."
            >
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "1fr 1fr",
                  gap: 14,
                }}
              >
                <Field label="Select Organization" required>
                  <select
                    value={userTrackOrgId}
                    onChange={(e) => {
                      const orgId = e.target.value;
                      setUserTrackOrgId(orgId);
                      setUserTrackUserId("");
                      loadUserTrackUsers(orgId);
                    }}
                    style={inputStyle}
                  >
                    <option value="">Select Organization</option>
                    {sortOrganizationsByDOrder(organizations).map((org) => (
                      <option
                        key={org.OrganizationId}
                        value={org.OrganizationId}
                      >
                        {org.OrgName}
                      </option>
                    ))}
                  </select>
                </Field>

                <Field label="Select User">
                  <select
                    value={userTrackUserId}
                    onChange={(e) => setUserTrackUserId(e.target.value)}
                    disabled={!userTrackOrgId}
                    style={inputStyle}
                  >
                    <option value="">
                      {userTrackOrgId
                        ? "All Users"
                        : "Select Organization first"}
                    </option>
                    {userTrackUsers.map((u) => (
                      <option key={u.UserId} value={u.UserId}>
                        {u.UserName}
                      </option>
                    ))}
                  </select>
                </Field>
              </div>

              {userTrackOrgId && (
                <>
                  <h3
                    style={{
                      margin: "22px 0 12px",
                      fontSize: 18,
                      color: theme.colors.ink,
                    }}
                  >
                    User Log for{" "}
                    {userTrackUserId
                      ? userTrackUserName || "Selected User"
                      : "All Users"}{" "}
                    of {userTrackOrgName || "Organization"}
                  </h3>
                  <div style={{ overflowX: "auto" }}>
                    <table className="wrms-table">
                      <thead>
                        <tr>
                          <th>Sr.No.</th>
                          {!userTrackUserId && <th>User Name</th>}
                          <th>Login Time</th>
                          <th>Logout Time</th>
                          <th>Session Time</th>
                          <th>Works</th>
                          <th>Latitude</th>
                          <th>Longitude</th>
                          <th>SessionStatus</th>
                          <th>Device Type</th>
                          <th>Browser</th>
                        </tr>
                      </thead>
                      <tbody>
                        {loadingUserTrack ? (
                          <EmptyRow colSpan={userTrackUserId ? 10 : 11}>
                            Loading session log…
                          </EmptyRow>
                        ) : userTrackRows.length ? (
                          userTrackRows.map((row, index) => (
                            <tr key={row.UserLogTrackId}>
                              <td>{index + 1}</td>
                              {!userTrackUserId && (
                                <td>{row.UserName || "—"}</td>
                              )}
                              <td>{formatIndiaDateTime(row.LoginDateTime)}</td>
                              <td>{formatIndiaDateTime(row.LogoutDateTime)}</td>
                              <td style={{ fontFamily: theme.font.mono, whiteSpace: "nowrap" }}>
                                {formatSessionDuration(
                                  row.LoginDateTime,
                                  row.LogoutDateTime,
                                )}
                              </td>
                              <td>
                                <button
                                  type="button"
                                  onClick={() => openUserWorksFromTrack(row)}
                                  style={{
                                    background: "none",
                                    border: "none",
                                    padding: 0,
                                    color: theme.colors.accent,
                                    fontWeight: 700,
                                    textDecoration: "underline",
                                    cursor: "pointer",
                                    font: "inherit",
                                  }}
                                >
                                  {Number(row.WorkCount) || 0}
                                </button>
                              </td>
                              <td>
                                {row.Latitude === null ||
                                row.Latitude === undefined
                                  ? "—"
                                  : row.Latitude}
                              </td>
                              <td>
                                {row.Longitude === null ||
                                row.Longitude === undefined
                                  ? "—"
                                  : row.Longitude}
                              </td>
                              <td>{row.SessionStatus || "—"}</td>
                              <td>{row.DeviceType || "—"}</td>
                              <td>{row.Browser || "—"}</td>
                            </tr>
                          ))
                        ) : (
                          <EmptyRow colSpan={userTrackUserId ? 10 : 11}>
                            No session log found for this selection.
                          </EmptyRow>
                        )}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </Card>
          )}

          {/* ── Material ── */}
          {(activeMaster === "materials" || activeMaster === "extra-item-ra") &&
            (activeMaster === "extra-item-ra"
              ? canManageExtraItemRa
              : canManageMaterials) && (
            <>
              <div
                className={
                  activeMaster === "extra-item-ra" ? "extra-item-ra" : undefined
                }
              >
              <Card
                eyebrow={
                  activeMaster === "extra-item-ra"
                    ? "Master · Extra Item R A"
                    : "Master · R.A. Component"
                }
                title={
                  activeMaster === "extra-item-ra"
                    ? "Extra Item R A"
                    : "R.A. Component"
                }
                subtitle={
                  isMaterialCategoryOptional(currentUser, materialRegionId)
                    ? "Select SSR region and year. Category and sub category are optional."
                    : "Select SSR region, year, category, sub category, and an item."
                }
              >
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "1fr 1fr 1fr 1fr auto",
                    gap: 14,
                    alignItems: "end",
                  }}
                >
                  <Field label="SSR Region" required>
                    <select
                      value={materialRegionId}
                      onChange={(e) => {
                        const regionId = e.target.value;
                        setMaterialRegionId(regionId);
                        setMaterialSsrYearId("");
                        setMaterialCategoryId("");
                        setMaterialSubCategoryId("");
                        setMaterialSubCategories([]);
                        setMaterialItemList([]);
                        resetMaterialSelection();
                        resetMaterialRALogic();
                        loadMaterialSsrYears(regionId);
                        loadMaterialCategories(regionId);
                        if (isMaterialCategoryOptional(currentUser, regionId)) {
                          loadMaterialSubCategories("", regionId);
                        }
                        if (!isNonSsrMaterialRegion(regionId)) {
                          loadMaterialMasterList(regionId);
                        } else {
                          setMaterialRALogic("CPWD");
                          loadMaterialMasterList(
                            getComponentCatalogRegionIds(regionId, "CPWD"),
                          );
                        }
                      }}
                      style={inputStyle}
                    >
                      <option value="">Select SSR Region</option>
                      {raComponentRegions.map((r) => (
                        <option key={r.SSRRegionId} value={r.SSRRegionId}>
                          {r.SSRRegionShortName || r.SSRRegionName}
                        </option>
                      ))}
                    </select>
                  </Field>

                  <Field label="SSR Year" required>
                    <select
                      value={materialSsrYearId}
                      onChange={(e) => {
                        setMaterialSsrYearId(e.target.value);
                        setMaterialItemList([]);
                        resetMaterialSelection();
                        setMaterialItemsViewed(false);
                      }}
                      disabled={!materialRegionId}
                      style={inputStyle}
                    >
                      <option value="">
                        {materialRegionId
                          ? "Select SSR Year"
                          : "Select SSR Region first"}
                      </option>
                      {materialSsrYears.map((y) => (
                        <option key={y.YearId} value={y.YearId}>
                          {y.Year}
                        </option>
                      ))}
                    </select>
                  </Field>

                  <Field
                    label="SSR Category"
                    required={
                      !isMaterialCategoryOptional(currentUser, materialRegionId)
                    }
                  >
                    <select
                      value={materialCategoryId}
                      onChange={(e) => {
                        const categoryId = e.target.value;
                        setMaterialCategoryId(categoryId);
                        setMaterialSubCategoryId("");
                        setMaterialItemList([]);
                        resetMaterialSelection();
                        setMaterialItemsViewed(false);
                        if (
                          categoryId ||
                          isMaterialCategoryOptional(
                            currentUser,
                            materialRegionId,
                          )
                        ) {
                          loadMaterialSubCategories(
                            categoryId,
                            materialRegionId,
                          );
                        } else {
                          setMaterialSubCategories([]);
                        }
                      }}
                      disabled={!materialRegionId}
                      style={inputStyle}
                    >
                      <option value="">
                        {isMaterialCategoryOptional(
                          currentUser,
                          materialRegionId,
                        )
                          ? "All SSR Categories"
                          : "Select SSR Category"}
                      </option>
                      {materialCategories.map((c) => (
                        <option
                          key={c.SSRCategoryId}
                          value={c.SSRCategoryId}
                        >
                          {c.SSRCategoryShortName || c.SSRCategoryName}
                        </option>
                      ))}
                    </select>
                  </Field>

                  <Field
                    label="SSR Sub Category"
                    required={
                      !isMaterialCategoryOptional(currentUser, materialRegionId)
                    }
                  >
                    <select
                      value={materialSubCategoryId}
                      onChange={(e) => {
                        setMaterialSubCategoryId(e.target.value);
                        setMaterialItemList([]);
                        resetMaterialSelection();
                        setMaterialItemsViewed(false);
                      }}
                      disabled={
                        !materialRegionId ||
                        (!isMaterialCategoryOptional(
                          currentUser,
                          materialRegionId,
                        ) &&
                          !materialCategoryId)
                      }
                      style={inputStyle}
                    >
                      <option value="">
                        {isMaterialCategoryOptional(
                          currentUser,
                          materialRegionId,
                        )
                          ? "All SSR Sub Categories"
                          : "Select SSR Sub Category"}
                      </option>
                      {materialSubCategories.map((s) => (
                        <option
                          key={s.SSRSubCategoryId}
                          value={s.SSRSubCategoryId}
                        >
                          {s.SSRSubCategoryShortName || s.SSRSubCategoryName}
                        </option>
                      ))}
                    </select>
                  </Field>

                  <PrimaryButton
                    type="button"
                    onClick={loadMaterialItems}
                    disabled={loadingMaterialItems}
                  >
                    {loadingMaterialItems ? "Loading…" : "View Items"}
                  </PrimaryButton>
                </div>
                <div style={{ marginTop: 14 }}>
                  <Field label="Search">
                    <input
                      type="text"
                      value={materialItemSearch}
                      onChange={(e) => setMaterialItemSearch(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          loadMaterialItems();
                        }
                      }}
                      placeholder="Item number or description — added to the filters above"
                      style={inputStyle}
                    />
                  </Field>
                </div>
              </Card>

              <Card eyebrow="Items">
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 16,
                    flexWrap: "wrap",
                  }}
                >
                  <h2
                    style={{ margin: 0, fontSize: 20, color: theme.colors.ink }}
                  >
                    SSR Items
                  </h2>
                  {isNonSsrMaterialRegion(materialRegionId) && (
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 14,
                        flexWrap: "wrap",
                      }}
                    >
                      <span
                        style={{
                          fontSize: 13,
                          fontWeight: 600,
                          color: theme.colors.ink,
                        }}
                      >
                        Select the Logic for R A
                      </span>
                      {["PWD", "CPWD"].map((logic) => (
                        <label
                          key={logic}
                          style={{
                            display: "inline-flex",
                            alignItems: "center",
                            gap: 6,
                            fontSize: 14,
                            fontWeight: 600,
                            cursor: "pointer",
                          }}
                        >
                          <input
                            type="radio"
                            name="material-ra-logic"
                            value={logic}
                            checked={materialRALogic === logic}
                            onChange={() => applyMaterialRALogic(logic)}
                          />
                          {logic}
                        </label>
                      ))}
                    </div>
                  )}
                </div>
                <p
                  style={{
                    marginTop: 6,
                    marginBottom: 18,
                    color: theme.colors.inkSoft,
                    fontSize: 13.5,
                  }}
                >
                  Click a row that has a Unit to load material components for
                  that item.
                </p>
                <div
                  style={{
                    overflowX: "auto",
                    border: `1px solid ${theme.colors.line}`,
                    borderRadius: 10,
                    maxHeight: 320,
                    overflowY: "auto",
                  }}
                >
                  <table className="wrms-table">
                    <thead>
                      <tr>
                        <th>Item Code</th>
                        <th>Item Number</th>
                        <th>Description</th>
                        <th>Unit</th>
                        <th>Completed Rate</th>
                      </tr>
                    </thead>
                    <tbody>
                      {loadingMaterialItems ? (
                        <EmptyRow colSpan={5}>Loading…</EmptyRow>
                      ) : materialItemList.length ? (
                        materialItemList.map((row) => {
                          const canSelect = hasItemUnitId(row);
                          const selected =
                            canSelect &&
                            Number(selectedMaterialItemId) ===
                              Number(row.ItemId);
                          const desc = String(row.ItemDescription || "").trim();
                          return (
                            <tr
                              key={row.ItemId}
                              onClick={() => selectMaterialItem(row)}
                              style={{
                                cursor: canSelect ? "pointer" : "not-allowed",
                                opacity: canSelect ? 1 : 0.55,
                                background: selected
                                  ? "rgba(15, 42, 68, 0.08)"
                                  : canSelect
                                    ? undefined
                                    : "rgba(0,0,0,0.03)",
                              }}
                            >
                              <td
                                style={{
                                  fontFamily: theme.font.mono,
                                  whiteSpace: "nowrap",
                                  verticalAlign: "top",
                                }}
                              >
                                {row.ItemCode || ""}
                              </td>
                              <td
                                style={{
                                  fontFamily: theme.font.mono,
                                  whiteSpace: "nowrap",
                                  verticalAlign: "top",
                                }}
                              >
                                {row.ItemNumber}
                              </td>
                              <td style={{ maxWidth: 520, verticalAlign: "top" }}>
                                <DescriptionPreview
                                  text={desc}
                                  emphasize={selected}
                                />
                              </td>
                              <td style={{ verticalAlign: "top" }}>
                                {row.UnitShortName || ""}
                              </td>
                              <td
                                style={{
                                  fontFamily: theme.font.mono,
                                  verticalAlign: "top",
                                  whiteSpace: "nowrap",
                                }}
                              >
                                {formatRupees(row.CompletedRate)}
                              </td>
                            </tr>
                          );
                        })
                      ) : (
                        <EmptyRow colSpan={5}>
                          Select filters above, optionally enter Search, then
                          click View Items.
                        </EmptyRow>
                      )}
                    </tbody>
                  </table>
                </div>
              </Card>

              <div
                ref={materialComponentSectionRef}
                style={{ scrollMarginTop: 16 }}
              >
              <ItemComponentsPanel
                apiBase={API_BASE}
                userId={currentUser?.UserId}
                itemId={selectedMaterialItemId}
                itemDescription={selectedMaterialItemDescription}
                regionId={materialRegionId}
                regionIds={componentCatalogRegionIds}
                canEdit={canManageMaterials || canManageExtraItemRa}
                detailEntry={activeMaster === "extra-item-ra"}
                inputStyle={inputStyle}
                onPickerOpenChange={setItemCatalogPickerOpen}
              />
              <div
                style={
                  itemCatalogPickerOpen
                    ? { pointerEvents: "none", opacity: 0.55 }
                    : undefined
                }
              >
              <Card
                eyebrow="MasterRAComponent"
                title={
                  editingMaterialComponentId
                    ? `Edit component #${editingMaterialComponentId}`
                    : "Enter Material Components"
                }
                subtitle="Select the Material from Material List by searching on Item Code or Text"
              >
                {!selectedMaterialItemId ? (
                  <div style={{ color: theme.colors.inkSoft, fontSize: 14 }}>
                    Select an item from the list to manage its material
                    components.
                  </div>
                ) : (
                  <>
                    <div
                      style={{
                        overflowX: "auto",
                        border: `1px solid ${theme.colors.line}`,
                        borderRadius: 10,
                        ...(materialPickerLocked
                          ? { pointerEvents: "none", opacity: 0.55 }
                          : {}),
                      }}
                    >
                      <table className="wrms-table">
                        <thead>
                          <tr>
                            <th>Sr.No.</th>
                            <th>Material</th>
                            <th>Description</th>
                            <th>Material Component</th>
                            <th>Local Unit</th>
                            <th>Material Rate</th>
                            <th>Action</th>
                          </tr>
                        </thead>
                        <tbody>
                          {loadingMaterialComponents ? (
                            <EmptyRow colSpan={7}>Loading…</EmptyRow>
                          ) : materialComponentList.length ? (
                            materialComponentList.map((row, index) => (
                              <tr key={row.MaterialComponentId}>
                                <td
                                  style={{ fontFamily: theme.font.mono }}
                                >
                                  {index + 1}
                                </td>
                                <td>
                                  {formatMaterialLabel(row) || row.MaterialId}
                                </td>
                                <td>{row.Description || ""}</td>
                                <td style={{ fontFamily: theme.font.mono }}>
                                  {row.MaterialComponent}
                                </td>
                                <td>
                                  {row.MaterialUnitShortName ||
                                    row.MaterialUnitId}
                                </td>
                                <td style={{ fontFamily: theme.font.mono }}>
                                  {formatMaterialRate(row.MaterialRate)}
                                </td>
                                <td>
                                  <div style={{ display: "flex", gap: 4 }}>
                                    <GhostIconButton
                                      tone={theme.colors.accent}
                                      onClick={() =>
                                        startMaterialComponentEdit(row)
                                      }
                                    >
                                      ✎ Edit
                                    </GhostIconButton>
                                    <GhostIconButton
                                      tone={theme.colors.red}
                                      onClick={() => removeMaterialComponent(row)}
                                    >
                                      Remove
                                    </GhostIconButton>
                                  </div>
                                </td>
                              </tr>
                            ))
                          ) : (
                            <EmptyRow colSpan={7}>
                              No material components for this item — add one
                              below.
                            </EmptyRow>
                          )}
                        </tbody>
                      </table>
                    </div>

                    <div style={{ marginTop: 18 }}>
                      <FormShell
                        onSubmit={onMaterialComponentSubmit}
                        style={
                          activeMaster === "extra-item-ra"
                            ? extraItemFormShellStyle
                            : undefined
                        }
                      >
                        {activeMaster === "extra-item-ra" ? (
                          <ExtraItemDetailEntry
                            tone="material"
                            inputStyle={inputStyle}
                            readonlyInputStyle={{
                              ...inputStyle,
                              background: "#EEF1F4",
                              color: theme.colors.inkSoft,
                              cursor: "not-allowed",
                            }}
                            search={materialPickerSearch}
                            onSearchChange={setMaterialPickerSearch}
                            searchPlaceholder="Type Item Code or text to filter Material"
                            selectLabel="Material"
                            selectValue={materialDetailId}
                            selectPlaceholder="Select Material"
                            onOpenChange={(isOpen) =>
                              setMaterialPickerOpen("detail-material", isOpen)
                            }
                            options={materialMasterList
                              .filter(
                                (row) =>
                                  Number(row.MaterialId) ===
                                    Number(materialDetailId) ||
                                  materialMatchesPickerSearch(
                                    row,
                                    materialPickerSearch,
                                  ),
                              )
                              .map((row) => ({
                                id: row.MaterialId,
                                label: formatMaterialLabel(row),
                                description: row.MaterialDescription,
                                unit: row.MaterialLocalUnitShortName || "",
                                disabled: !String(
                                  row.MaterialLocalUnitShortName || "",
                                ).trim(),
                              }))}
                            onSelect={setMaterialDetailId}
                            lines={materialDetailLines}
                            setLines={setMaterialDetailLines}
                            unitName={
                              materialMasterList.find(
                                (row) =>
                                  Number(row.MaterialId) ===
                                  Number(materialDetailId),
                              )?.MaterialLocalUnitShortName || ""
                            }
                            unitPlaceholder="Material unit"
                            pickerLocked={materialPickerLocked}
                            saving={savingMaterialComponent}
                            editing={Boolean(editingMaterialComponentId)}
                            onCancel={resetMaterialComponentEdit}
                          />
                        ) : editingMaterialComponentId ? (
                          <>
                            <div style={{ marginBottom: 14 }}>
                              <Field label="Search Text or Item Code">
                                <input
                                  type="text"
                                  value={materialPickerSearch}
                                  onChange={(e) =>
                                    setMaterialPickerSearch(e.target.value)
                                  }
                                  placeholder="Type Item Code or text to filter Material"
                                  onKeyDown={(e) => {
                                    if (e.key === "Enter") e.preventDefault();
                                  }}
                                  style={inputStyle}
                                />
                              </Field>
                            </div>
                            <div
                              style={{
                                display: "grid",
                                gridTemplateColumns: "minmax(0, 2fr) minmax(0, 2fr) minmax(0, 0.9fr) minmax(0, 0.9fr) minmax(0, 0.9fr)",
                                gap: 14,
                              }}
                            >
                              <Field label="Material" required>
                                <CatalogOptionList
                                  value={materialComponentForm.MaterialId}
                                  placeholder="Select Material"
                                  search={materialPickerSearch}
                                  inputStyle={inputStyle}
                                  onOpenChange={(isOpen) =>
                                    setMaterialPickerOpen("edit", isOpen)
                                  }
                                  onLeave={() => {
                                    setCatalogHoverTip(null);
                                    setMaterialHoverUnit(null);
                                  }}
                                  onHover={(event, option) => {
                                    const text = fullDescriptionText(
                                      option?.description,
                                    );
                                    setCatalogHoverTip(
                                      text
                                        ? { text, ...catalogTipPosition(event) }
                                        : null,
                                    );
                                    setMaterialHoverUnit({
                                      id: "edit",
                                      unit: String(option?.unit || ""),
                                    });
                                  }}
                                  onSelect={(materialId) =>
                                    onMaterialComponentChange({
                                      target: {
                                        name: "MaterialId",
                                        value: materialId,
                                      },
                                    })
                                  }
                                  options={materialMasterList
                                    .filter(
                                      (m) =>
                                        Number(m.MaterialId) ===
                                          Number(
                                            materialComponentForm.MaterialId,
                                          ) ||
                                        materialMatchesPickerSearch(
                                          m,
                                          materialPickerSearch,
                                        ),
                                    )
                                    .map((m) => ({
                                      id: m.MaterialId,
                                      label: formatMaterialLabel(m),
                                      description: m.MaterialDescription,
                                      unit: m.MaterialLocalUnitShortName || "",
                                      disabled: !String(
                                        m.MaterialLocalUnitShortName || "",
                                      ).trim(),
                                    }))}
                                />
                              </Field>
                              <Field label="Description">
                                <input
                                  name="Description"
                                  value={materialComponentForm.Description}
                                  maxLength={MATERIAL_COMPONENT_DESC_MAX}
                                  onChange={onMaterialComponentChange}
                                  disabled={materialPickerLocked}
                                  style={
                                    materialPickerLocked
                                      ? materialLockedInputStyle
                                      : inputStyle
                                  }
                                />
                              </Field>
                              <Field label="Material Component" required>
                                <input
                                  name="MaterialComponent"
                                  type="number"
                                  step="any"
                                  value={
                                    materialComponentForm.MaterialComponent
                                  }
                                  onChange={onMaterialComponentChange}
                                  required
                                  disabled={materialPickerLocked}
                                  style={
                                    materialPickerLocked
                                      ? materialLockedInputStyle
                                      : inputStyle
                                  }
                                />
                              </Field>
                              <Field label="Local Unit">
                                <input
                                  value={
                                    materialPickerOpenIds.has("edit") &&
                                    materialHoverUnit?.id === "edit"
                                      ? materialHoverUnit.unit
                                      : materialMasterList.find(
                                          (m) =>
                                            Number(m.MaterialId) ===
                                            Number(
                                              materialComponentForm.MaterialId,
                                            ),
                                        )?.MaterialLocalUnitShortName || ""
                                  }
                                  readOnly
                                  disabled={!materialPickerOpenIds.has("edit")}
                                  style={
                                    materialPickerOpenIds.has("edit")
                                      ? materialActiveUnitStyle
                                      : {
                                          ...inputStyle,
                                          background: "#EEF1F4",
                                          color: theme.colors.inkSoft,
                                          cursor: "not-allowed",
                                        }
                                  }
                                />
                              </Field>
                              <Field label="Material Rate">
                                <input
                                  value={formatMaterialRate(
                                    materialMasterList.find(
                                      (m) =>
                                        Number(m.MaterialId) ===
                                        Number(
                                          materialComponentForm.MaterialId,
                                        ),
                                    )?.MaterialRate,
                                  )}
                                  disabled
                                  readOnly
                                  style={
                                    materialPickerLocked
                                      ? materialLockedInputStyle
                                      : {
                                          ...inputStyle,
                                          background: "#EEF1F4",
                                          color: theme.colors.inkSoft,
                                          cursor: "not-allowed",
                                        }
                                  }
                                />
                              </Field>
                            </div>
                            <div
                              style={{
                                display: "flex",
                                gap: 10,
                                marginTop: 18,
                              }}
                            >
                              <PrimaryButton
                                disabled={
                                  savingMaterialComponent || materialPickerLocked
                                }
                              >
                                {savingMaterialComponent
                                  ? "Saving…"
                                  : "Update component"}
                              </PrimaryButton>
                              <SecondaryButton
                                type="button"
                                onClick={resetMaterialComponentEdit}
                                disabled={materialPickerLocked}
                              >
                                Cancel edit
                              </SecondaryButton>
                            </div>
                          </>
                        ) : (
                          <>
                            <div
                              style={{
                                fontSize: 13,
                                fontWeight: 600,
                                marginBottom: 10,
                                color: theme.colors.ink,
                              }}
                            >
                              Add components (one or more)
                            </div>
                            <div style={{ marginBottom: 12 }}>
                              <Field label="Search Text or Item Code">
                                <input
                                  type="text"
                                  value={materialPickerSearch}
                                  onChange={(e) =>
                                    setMaterialPickerSearch(e.target.value)
                                  }
                                  placeholder="Type Item Code or text to filter Material"
                                  onKeyDown={(e) => {
                                    if (e.key === "Enter") e.preventDefault();
                                  }}
                                  style={inputStyle}
                                />
                              </Field>
                            </div>
                            <div
                              style={{
                                display: "grid",
                                gap: 12,
                              }}
                            >
                              {materialDraftRows.map((row, index) => {
                                const selectedMaterial =
                                  materialMasterList.find(
                                    (m) =>
                                      Number(m.MaterialId) ===
                                      Number(row.MaterialId),
                                  );
                                const unitName =
                                  selectedMaterial?.MaterialLocalUnitShortName ||
                                  "";
                                const materialRate = formatMaterialRate(
                                  selectedMaterial?.MaterialRate,
                                );
                                return (
                                  <div
                                    key={row.key}
                                    style={{
                                      display: "grid",
                                      gridTemplateColumns:
                                        "minmax(0, 2fr) minmax(0, 2fr) minmax(0, 0.9fr) minmax(0, 0.9fr) minmax(0, 0.9fr) auto",
                                      gap: 12,
                                      alignItems: "end",
                                      padding: 12,
                                      border: `1px solid ${theme.colors.line}`,
                                      borderRadius: 8,
                                      background: "#fff",
                                    }}
                                  >
                                    <Field
                                      label={`Material ${index + 1}`}
                                      required
                                    >
                                      <CatalogOptionList
                                        value={row.MaterialId}
                                        placeholder="Select Material"
                                        search={materialPickerSearch}
                                        inputStyle={inputStyle}
                                        onOpenChange={(isOpen) =>
                                          setMaterialPickerOpen(row.key, isOpen)
                                        }
                                        onLeave={() => {
                                          setCatalogHoverTip(null);
                                          setMaterialHoverUnit(null);
                                        }}
                                        onHover={(event, option) => {
                                          const text = fullDescriptionText(
                                            option?.description,
                                          );
                                          setCatalogHoverTip(
                                            text
                                              ? {
                                                  text,
                                                  ...catalogTipPosition(event),
                                                }
                                              : null,
                                          );
                                          setMaterialHoverUnit({
                                            id: row.key,
                                            unit: String(option?.unit || ""),
                                          });
                                        }}
                                        onSelect={(materialId) =>
                                          onMaterialDraftChange(
                                            row.key,
                                            "MaterialId",
                                            materialId,
                                          )
                                        }
                                        options={materialMasterList
                                          .filter(
                                            (m) =>
                                              Number(m.MaterialId) ===
                                                Number(row.MaterialId) ||
                                              materialMatchesPickerSearch(
                                                m,
                                                materialPickerSearch,
                                              ),
                                          )
                                          .map((m) => ({
                                            id: m.MaterialId,
                                            label: formatMaterialLabel(m),
                                            description: m.MaterialDescription,
                                            unit:
                                              m.MaterialLocalUnitShortName || "",
                                            disabled: !String(
                                              m.MaterialLocalUnitShortName || "",
                                            ).trim(),
                                          }))}
                                      />
                                    </Field>
                                    <Field label="Description">
                                      <input
                                        value={row.Description}
                                        maxLength={MATERIAL_COMPONENT_DESC_MAX}
                                        onChange={(e) =>
                                          onMaterialDraftChange(
                                            row.key,
                                            "Description",
                                            e.target.value,
                                          )
                                        }
                                        disabled={materialPickerLocked}
                                        style={
                                          materialPickerLocked
                                            ? materialLockedInputStyle
                                            : inputStyle
                                        }
                                      />
                                    </Field>
                                    <Field
                                      label="Material Component"
                                      required
                                    >
                                      <input
                                        type="number"
                                        step="any"
                                        value={row.MaterialComponent}
                                        onChange={(e) =>
                                          onMaterialDraftChange(
                                            row.key,
                                            "MaterialComponent",
                                            e.target.value,
                                          )
                                        }
                                        disabled={materialPickerLocked}
                                        style={
                                          materialPickerLocked
                                            ? materialLockedInputStyle
                                            : inputStyle
                                        }
                                      />
                                    </Field>
                                    <Field label="Local Unit">
                                      <input
                                        value={
                                          materialPickerOpenIds.has(row.key) &&
                                          materialHoverUnit?.id === row.key
                                            ? materialHoverUnit.unit
                                            : unitName
                                        }
                                        readOnly
                                        disabled={
                                          !materialPickerOpenIds.has(row.key)
                                        }
                                        placeholder="From selected material"
                                        style={
                                          materialPickerOpenIds.has(row.key)
                                            ? materialActiveUnitStyle
                                            : {
                                                ...inputStyle,
                                                background: "#EEF1F4",
                                                color: theme.colors.inkSoft,
                                                cursor: "not-allowed",
                                              }
                                        }
                                      />
                                    </Field>
                                    <Field label="Material Rate">
                                      <input
                                        value={materialRate}
                                        disabled
                                        readOnly
                                        placeholder="From selected material"
                                        style={
                                          materialPickerLocked
                                            ? materialLockedInputStyle
                                            : {
                                                ...inputStyle,
                                                background: "#EEF1F4",
                                                color: theme.colors.inkSoft,
                                                cursor: "not-allowed",
                                              }
                                        }
                                      />
                                    </Field>
                                    <SecondaryButton
                                      type="button"
                                      disabled={materialPickerLocked}
                                      onClick={() =>
                                        removeMaterialDraftRow(row.key)
                                      }
                                      style={{ marginBottom: 2 }}
                                    >
                                      Remove
                                    </SecondaryButton>
                                  </div>
                                );
                              })}
                            </div>
                            <div
                              style={{
                                display: "flex",
                                gap: 10,
                                marginTop: 18,
                                flexWrap: "wrap",
                              }}
                            >
                              <SecondaryButton
                                type="button"
                                disabled={materialPickerLocked}
                                onClick={addMaterialDraftRow}
                              >
                                + Add another material
                              </SecondaryButton>
                              <PrimaryButton
                                disabled={
                                  savingMaterialComponent || materialPickerLocked
                                }
                              >
                                {savingMaterialComponent
                                  ? "Saving…"
                                  : materialDraftRows.filter(
                                        (r) =>
                                          r.MaterialId &&
                                          r.MaterialComponent !== "",
                                      ).length > 1
                                    ? "Save all components"
                                    : "Save component"}
                              </PrimaryButton>
                            </div>
                          </>
                        )}
                      </FormShell>
                    </div>
                  </>
                )}
              </Card>
              </div>
              </div>
              <div
                style={
                  itemCatalogPickerOpen || materialPickerLocked
                    ? { pointerEvents: "none", opacity: 0.55 }
                    : undefined
                }
              >
              <LabourComponentsPanel
                apiBase={API_BASE}
                userId={currentUser?.UserId}
                itemId={selectedMaterialItemId}
                regionId={materialRegionId}
                regionIds={componentCatalogRegionIds}
                canEdit={canManageMaterials || canManageExtraItemRa}
                detailEntry={activeMaster === "extra-item-ra"}
                inputStyle={inputStyle}
              />
              <MachineryComponentsPanel
                apiBase={API_BASE}
                userId={currentUser?.UserId}
                itemId={selectedMaterialItemId}
                regionId={materialRegionId}
                regionIds={componentCatalogRegionIds}
                canEdit={canManageMaterials || canManageExtraItemRa}
                detailEntry={activeMaster === "extra-item-ra"}
                inputStyle={inputStyle}
              />
              <RateAnalysisParametersPanel
                apiBase={API_BASE}
                userId={currentUser?.UserId}
                itemId={selectedMaterialItemId}
                regionId={materialRegionId}
                raLogic={materialRALogic}
                canEdit={canManageMaterials || canManageExtraItemRa}
                inputStyle={inputStyle}
                onCompletedRate={(savedItemId, completedRate) => {
                  setMaterialItemList((rows) =>
                    rows.map((row) =>
                      Number(row.ItemId) === Number(savedItemId)
                        ? { ...row, CompletedRate: completedRate }
                        : row,
                    ),
                  );
                }}
              />
              </div>
              </div>
            </>
          )}

          {/* ── Items ── */}
          {activeMaster === "items" && (
            <>
              <Card
                eyebrow="Master · SSR Item"
                title="Create Estimate Here"
                titleAction={
                  <div style={{ display: "flex", gap: 8, flexShrink: 0 }}>
                    <button
                      type="button"
                      onClick={() => setProcedureOpen(true)}
                      style={{
                        fontSize: 13,
                        fontWeight: 600,
                        padding: "8px 12px",
                        borderRadius: 8,
                        border: `1px solid ${theme.colors.navy}`,
                        background: "#fff",
                        color: theme.colors.navy,
                        cursor: "pointer",
                      }}
                    >
                      Procedure
                    </button>
                    {isSuperAdmin ? (
                      <button
                        type="button"
                        onClick={() => {
                          setLogicDocMenu([
                            { process: "GENERATE_ESTIMATE", label: "Generate Estimate" },
                            { process: "DELETE_WORK", label: "Delete Works" },
                            { process: "COPY_ABSTRACT", label: "Copy Work" },
                            { process: "IMPORT", label: "Import" },
                            { process: "IMPORT_ESTIMATE", label: "Import Estimate" },
                            { process: "EXPORT_EXCEL", label: "Export To Excel" },
                          ]);
                          setLogicDocProcess("");
                        }}
                        style={{
                          fontSize: 13,
                          fontWeight: 600,
                          padding: "8px 12px",
                          borderRadius: 8,
                          border: `1px solid ${theme.colors.navy}`,
                          background: "#fff",
                          color: theme.colors.navy,
                          cursor: "pointer",
                        }}
                      >
                        Logic–Functionality
                      </button>
                    ) : null}
                  </div>
                }
                subtitle="Interface to Select Items of your choice from SSR / NON SSR and Enter / Import Measurements..."
              >
                <FormShell onSubmit={loadItems}>
                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns: "1fr 1fr",
                      gap: 14,
                    }}
                  >
                    {isSuperAdmin && (
                      <>
                        <Field label="Organization" required>
                          <select
                            value={estimationFilterOrgId}
                            onChange={async (e) => {
                              const value = e.target.value;
                              setEstimationFilterOrgId(value);
                              setEstimationFilterUserId("");
                              setEstimationFilterUsers([]);
                              setEstimationWorksList([]);
                              setSelectedProjectId(0);
                              setSelectedSubWorkId(0);
                              setMeasurementGroupsOpen(false);
                              setSubWorks([]);
                              setCheckedItemsList([]);
                              setCheckedItemIds([]);
                              setItemRegion("");
                              setItemSsrYearId("");
                              setItemCategoryId("");
                              setSubCategoryItemId("");
                              setSsrYears([]);
                              setItemCategories([]);
                              setSubCategories([]);
                              setItemList([]);
                              setEstimationItemSearch("");
                              clearEstimationOutputs();
                              await loadEstimationFilterUsers(value);
                            }}
                            style={inputStyle}
                          >
                            <option value="">Select Organization</option>
                            {organizations.map((org) => (
                              <option
                                key={org.OrganizationId}
                                value={org.OrganizationId}
                              >
                                {org.OrgName || org.OrgCode || org.OrganizationId}
                              </option>
                            ))}
                          </select>
                        </Field>
                        <Field label="User" required>
                          <select
                            value={estimationFilterUserId}
                            onChange={async (e) => {
                              const value = e.target.value;
                              setEstimationFilterUserId(value);
                              setSelectedProjectId(0);
                              setSelectedSubWorkId(0);
                              setMeasurementGroupsOpen(false);
                              setSubWorks([]);
                              setCheckedItemsList([]);
                              setCheckedItemIds([]);
                              setItemRegion("");
                              setItemSsrYearId("");
                              setItemCategoryId("");
                              setSubCategoryItemId("");
                              setSsrYears([]);
                              setItemCategories([]);
                              setSubCategories([]);
                              setItemList([]);
                              setEstimationItemSearch("");
                              clearEstimationOutputs();
                              await loadEstimationWorksForUser(value);
                            }}
                            disabled={!estimationFilterOrgId}
                            style={inputStyle}
                          >
                            <option value="">
                              {estimationFilterOrgId
                                ? "Select User"
                                : "Select Organization first"}
                            </option>
                            {estimationFilterUsers.map((u) => (
                              <option key={u.UserId} value={u.UserId}>
                                {u.UserName || u.UserLoginName || u.UserId}
                              </option>
                            ))}
                          </select>
                        </Field>
                      </>
                    )}
                    <Field label="Select Work" required>
                      <select
                        name="Works"
                        value={selectedProjectId || ""}
                        onChange={(e) => {
                          const workId = e.target.value;
                          setSelectedProjectId(workId);
                          setSelectedSubWorkId(0);
                          setMeasurementGroupsOpen(false);
                          setSubWorks([]);
                          setCheckedItemsList([]);
                          setCheckedItemIds([]);
                          setItemRegion("");
                          setItemSsrYearId("");
                          setItemCategoryId("");
                          setSubCategoryItemId("");
                          setSsrYears([]);
                          setItemCategories([]);
                          setSubCategories([]);
                          setItemList([]);
                          setEstimationItemSearch("");
                          clearEstimationOutputs();
                          loadSubWorks(workId);
                        }}
                        disabled={isSuperAdmin && !estimationFilterUserId}
                        style={inputStyle}
                      >
                        <option value="">
                          {isSuperAdmin && !estimationFilterUserId
                            ? "Select Organization and User first"
                            : "Select Work"}
                        </option>
                        {estimationWorksList.map((work) => (
                          <option
                            key={work.MasterWorkId}
                            value={work.MasterWorkId}
                          >
                            {work.WorkName}
                            {isOrgAdmin && work.UserName
                              ? ` (${work.UserName})`
                              : ""}
                          </option>
                        ))}
                      </select>
                    </Field>

                    <Field label="Select Sub Work" required>
                      <select
                        name="SubWork"
                        value={selectedSubWorkId || ""}
                        onChange={(e) => {
                          const subWorkId = e.target.value;
                          setSelectedSubWorkId(subWorkId);
                          if (!subWorkId) setMeasurementGroupsOpen(false);
                          setCheckedItemsList([]);
                          setCheckedItemIds([]);
                          setItemRegion("");
                          setItemSsrYearId("");
                          setItemCategoryId("");
                          setSubCategoryItemId("");
                          setSsrYears([]);
                          setItemCategories([]);
                          setSubCategories([]);
                          setItemList([]);
                          setEstimationItemSearch("");
                          clearEstimationOutputs();
                        }}
                        disabled={!selectedProjectId}
                        style={inputStyle}
                      >
                        <option value="">Select Sub Work</option>
                        {subWorks.map((subWork) => (
                          <option
                            key={subWork.SubWorkId}
                            value={subWork.SubWorkId}
                          >
                            {subWork.SubWorkName}
                          </option>
                        ))}
                      </select>
                    </Field>

                    {isSuperAdmin && !estimationFilterUserId ? (
                      <div
                        style={{
                          gridColumn: "1 / -1",
                          color: theme.colors.red || "#B42318",
                          fontSize: 13.5,
                          fontWeight: 600,
                          padding: "2px 0 4px",
                        }}
                      >
                        Please Select Organization and User
                      </div>
                    ) : (
                      !(selectedProjectId && selectedSubWorkId) && (
                        <div
                          style={{
                            gridColumn: "1 / -1",
                            color: theme.colors.red || "#B42318",
                            fontSize: 13.5,
                            fontWeight: 600,
                            padding: "2px 0 4px",
                          }}
                        >
                          Please Select Work and Sub Work
                        </div>
                      )
                    )}

                    <Field label="SSR Region" required>
                      <select
                        name="SSRRegionId"
                        value={itemRegion}
                        onChange={(e) => {
                          const regionId = e.target.value;
                          setItemRegion(regionId);
                          setItemSsrYearId("");
                          setItemCategoryId("");
                          setSubCategoryItemId("");
                          setSubCategories([]);
                          setItemList([]);
                          loadSsrYears(regionId);
                          loadRegionBasedCategories(regionId);
                        }}
                        required
                        disabled={!(selectedProjectId && selectedSubWorkId)}
                        style={{
                          ...inputStyle,
                          ...(!(selectedProjectId && selectedSubWorkId)
                            ? {
                                background: "#EEF1F4",
                                color: theme.colors.inkSoft,
                                cursor: "not-allowed",
                              }
                            : {}),
                        }}
                      >
                        <option value="">
                          {selectedProjectId && selectedSubWorkId
                            ? "Select SSR Region"
                            : "Please Select Work and Sub Work"}
                        </option>
                        {estimationRegions.map((r) => (
                          <option key={r.SSRRegionId} value={r.SSRRegionId}>
                            {r.SSRRegionShortName || r.SSRRegionName}
                          </option>
                        ))}
                      </select>
                    </Field>

                    <Field label="SSR Year" required>
                      <select
                        name="SSRYearId"
                        value={itemSsrYearId}
                        onChange={(e) => {
                          setItemSsrYearId(e.target.value);
                          setItemList([]);
                        }}
                        required
                        disabled={!itemRegion}
                        style={inputStyle}
                      >
                        <option value="">
                          {itemRegion
                            ? "Select SSR Year"
                            : "Select SSR Region first"}
                        </option>
                        {ssrYears.map((y) => (
                          <option key={y.YearId} value={y.YearId}>
                            {y.Year}
                          </option>
                        ))}
                      </select>
                    </Field>

                    <Field
                      label="SSR Category"
                      required={!isEstimationCategoryOptional(itemRegion)}
                    >
                      <select
                        name="SSRCategoryId"
                        value={itemCategoryId}
                        onChange={(e) => {
                          const categoryId = e.target.value;
                          setItemCategoryId(categoryId);
                          setSubCategoryItemId("");
                          setItemList([]);
                          loadCategoryBasedSubCategories(categoryId);
                        }}
                        required={!isEstimationCategoryOptional(itemRegion)}
                        disabled={!itemRegion}
                        style={inputStyle}
                      >
                        <option value="">Select SSR Category</option>
                        {itemCategories.map((c) => (
                          <option
                            key={c.SSRCategoryId}
                            value={c.SSRCategoryId}
                          >
                            {c.SSRCategoryShortName || c.SSRCategoryName}
                          </option>
                        ))}
                      </select>
                    </Field>

                    <Field label="SSR Sub Category">
                      <select
                        name="SSRSubCategoryId"
                        value={subCategoryItemId}
                        onChange={(e) => setSubCategoryItemId(e.target.value)}
                        disabled={!itemCategoryId}
                        style={inputStyle}
                      >
                        <option value="">All Sub Categories</option>
                        {subCategories.map((s) => (
                          <option
                            key={s.SSRSubCategoryId}
                            value={s.SSRSubCategoryId}
                          >
                            {s.SSRSubCategoryName}
                          </option>
                        ))}
                      </select>
                    </Field>
                  </div>

                  <div style={{ marginTop: 14 }}>
                    <Field label="Search">
                      <input
                        type="text"
                        value={estimationItemSearch}
                        onChange={(e) => setEstimationItemSearch(e.target.value)}
                        placeholder="Enter Item Code or Text String to Match your Search"
                        style={{
                          ...inputStyle,
                          background: "#FFE0B8",
                          borderColor: "#F0B06A",
                        }}
                      />
                    </Field>
                  </div>

                  <div
                    style={{
                      marginTop: 18,
                      display: "flex",
                      flexWrap: "wrap",
                      gap: 8,
                      alignItems: "center",
                    }}
                  >
                    <PrimaryButton>View ALL Items</PrimaryButton>
                    <Button
                      type="button"
                      color="primary"
                      variant="solid"
                      onClick={handleViewCheckedItems}
                      sx={{
                        fontSize: 13,
                        textTransform: "none",
                      }}
                    >
                      View Selected Items
                    </Button>
                    <Button
                      type="button"
                      color="primary"
                      variant="solid"
                      onClick={() => handleGenerateEstimate()}
                      disabled={!selectedProjectId || loadingEstimate}
                      sx={{
                        fontSize: 13,
                        textTransform: "none",
                      }}
                      title={
                        !selectedProjectId
                          ? "Select Work first"
                          : "Generate Estimate"
                      }
                    >
                      {loadingEstimate ? "Generating…" : "Generate Estimate"}
                    </Button>
                    <Button
                      type="button"
                      color="primary"
                      variant={measurementGroupsOpen ? "soft" : "solid"}
                      disabled={Number(selectedSubWorkId) <= 0}
                      onClick={() => {
                        if (Number(selectedSubWorkId) <= 0) return;
                        window.alert("User Can Add New Measurement Groups here");
                        if (measurementGroupsOpen) {
                          setMeasurementGroupsReload((n) => n + 1);
                          return;
                        }
                        setMeasurementGroupsOpen(true);
                      }}
                      title={
                        Number(selectedSubWorkId) > 0
                          ? "Add Measurement Groups"
                          : "Select Sub Work first"
                      }
                      sx={{
                        fontSize: 13,
                        textTransform: "none",
                      }}
                    >
                      Add Measurement Groups
                    </Button>
                    <div
                      style={{
                        marginLeft: "auto",
                        display: "flex",
                        gap: 8,
                        alignItems: "center",
                      }}
                    >
                    <Button
                      type="button"
                      color="primary"
                      variant="solid"
                      disabled={
                        Number(currentUser?.OrganizationId) !==
                        INDIVIDUAL_ORGANIZATION_ID
                      }
                      onClick={openCreateStamp}
                      title={
                        Number(currentUser?.OrganizationId) ===
                        INDIVIDUAL_ORGANIZATION_ID
                          ? "Create the stamp printed at the end of each report"
                          : "Create Stamp is available only for Organization 3"
                      }
                      sx={{
                        fontSize: 13,
                        textTransform: "none",
                      }}
                    >
                      Create Stamp
                    </Button>
                    <Button
                      type="button"
                      color="danger"
                      variant="solid"
                      disabled={Boolean(purgingWorkId)}
                      onClick={openDeleteWork}
                      title={
                        isSuperAdminUser(currentUser)
                          ? "Permanently delete a work and its records"
                          : "Mark the selected work for deletion"
                      }
                      sx={{
                        fontSize: 13,
                        textTransform: "none",
                      }}
                    >
                      DELETE WORK
                    </Button>
                    <Button
                      type="button"
                      color="primary"
                      variant="solid"
                      disabled={!selectedProjectId}
                      onClick={handleCopyAbstract}
                      title={
                        selectedProjectId
                          ? "Copy the selected work"
                          : "Select Work first"
                      }
                      sx={{
                        fontSize: 13,
                        textTransform: "none",
                      }}
                    >
                      Copy Work
                    </Button>
                    <Button
                      type="button"
                      color="primary"
                      variant="solid"
                      disabled={!isSuperAdminUser(currentUser)}
                      loading={
                        isSuperAdminUser(currentUser) && importingCivilEstimate
                      }
                      onClick={handleImportCivilEstimate}
                      title={
                        isSuperAdminUser(currentUser)
                          ? "Import Civil Estimate"
                          : "IMPORT is available to SuperAdmin only"
                      }
                      sx={{
                        fontSize: 13,
                        textTransform: "none",
                      }}
                    >
                      IMPORT
                    </Button>
                    <Button
                      type="button"
                      color="primary"
                      variant="solid"
                      disabled={!canImportEstimate(currentUser)}
                      onClick={handleImportEstimateFolder}
                      title={
                        canImportEstimate(currentUser)
                          ? "Import an ExportedWorks folder"
                          : "IMPORT Estimate is available to SuperAdmin, OrgAdmin, and user category 3"
                      }
                      sx={{
                        fontSize: 13,
                        textTransform: "none",
                      }}
                    >
                      IMPORT Estimate
                    </Button>
                    <Dropdown>
                      <MenuButton
                        type="button"
                        color="primary"
                        variant="solid"
                        disabled={!selectedProjectId}
                        title={
                          !selectedProjectId
                            ? "Select Work first"
                            : "Reports"
                        }
                        sx={{
                          fontSize: 13,
                          textTransform: "none",
                        }}
                      >
                        Reports
                      </MenuButton>
                      <Menu
                        placement="bottom-end"
                        sx={{
                          minWidth: 240,
                          zIndex: 1300,
                        }}
                      >
                        <MenuItem
                          onClick={() => {
                            clearEstimationOutputs();
                            setGenerateReportType("abstract");
                            setGenerateReportModalOpen(true);
                          }}
                        >
                          Generate Abstract Report
                        </MenuItem>
                        <MenuItem
                          onClick={() => {
                            if (!selectedProjectId) {
                              alert("Please select a Work first.");
                              return;
                            }
                            setExportExcelChoiceOpen(true);
                          }}
                        >
                          Export To Excel
                        </MenuItem>
                        <MenuItem onClick={() => handleGenerateRecapReport()}>
                          Generate Recap Report
                        </MenuItem>
                        <MenuItem
                          onClick={() => {
                            clearEstimationOutputs();
                            setGenerateReportType("measurement");
                            setGenerateReportModalOpen(true);
                          }}
                        >
                          Generate Measurement Report
                        </MenuItem>
                        <MenuItem
                          onClick={() => handleGenerateRateAnalysisReport()}
                          title={
                            !selectedProjectId
                              ? "Please Select Work"
                              : "Rate Analysis Report"
                          }
                        >
                          Rate Analysis Report
                        </MenuItem>
                        <MenuItem
                          onClick={() => handleGenerateLeadStatementReport()}
                          title={
                            !selectedProjectId
                              ? "Please Select Work"
                              : "Lead Statement"
                          }
                        >
                          Lead Statement
                        </MenuItem>
                        <MenuItem
                          onClick={() =>
                            handleGenerateMaterialConsumptionReport()
                          }
                          title={
                            !selectedProjectId
                              ? "Please Select Work"
                              : "Material Consumption"
                          }
                        >
                          Material Consumption
                        </MenuItem>
                      </Menu>
                    </Dropdown>
                    </div>
                  </div>
                </FormShell>
                {measurementGroupsOpen &&
                  selectedProjectId &&
                  selectedSubWorkId && (
                    <WorkMeasurementGroupsPanel
                      apiBase={API_BASE}
                      userId={currentUser?.UserId}
                      workId={selectedProjectId}
                      subWorkId={selectedSubWorkId}
                      reloadToken={measurementGroupsReload}
                      onClose={() => setMeasurementGroupsOpen(false)}
                    />
                  )}
              </Card>

              {estimatePanelOpen && (
                <>
                  <Card
                    eyebrow="Estimate · Standard Addition"
                    title="Work Standard Additions"
                    subtitle="One row per distinct SSR Region from checked items (and any previously saved WorkStandardAddition). Prior saves are pre-selected; others start blank."
                  >
                    {!estimateRegions.length ? (
                      <div style={{ color: theme.colors.inkSoft, fontSize: 14 }}>
                        No matching MasterStandardAddition rows for regions used
                        by this work.
                      </div>
                    ) : (
                      <>
                        <div
                          style={{
                            display: "grid",
                            gap: 14,
                          }}
                        >
                          {estimateRegions.map((region) => (
                            <div
                              key={region.SSRRegionId}
                              style={{
                                display: "grid",
                                gap: 14,
                                padding: 12,
                                border: `1px solid ${theme.colors.line}`,
                                borderRadius: 8,
                                background: theme.colors.paper,
                              }}
                            >
                              <div
                                style={{
                                  display: "grid",
                                  gridTemplateColumns: "1fr 2fr",
                                  gap: 14,
                                  alignItems: "end",
                                }}
                              >
                                <Field label="SSR Region">
                                  <input
                                    value={
                                      region.SSRRegionName ||
                                      region.SSRRegionShortName ||
                                      ""
                                    }
                                    disabled
                                    readOnly
                                    style={{
                                      ...inputStyle,
                                      background: "#EEF1F4",
                                      color: theme.colors.inkSoft,
                                      cursor: "not-allowed",
                                    }}
                                  />
                                </Field>
                                <Field
                                  label={
                                    Number(region.SSRRegionId) === 2
                                      ? "Description + Factor"
                                      : "Description + Percentage"
                                  }
                                >
                                  <select
                                    value={region.selectedAdditionId || ""}
                                    onChange={(e) =>
                                      onEstimateAdditionChange(
                                        region.SSRRegionId,
                                        e.target.value,
                                      )
                                    }
                                    style={inputStyle}
                                  >
                                    <option value="">
                                      Select standard addition (optional)
                                    </option>
                                    {(region.options || []).map((opt) => (
                                      <option
                                        key={opt.MasterStandardAdditionId}
                                        value={opt.MasterStandardAdditionId}
                                      >
                                        {opt.Description}
                                        {opt.Percentage !== null &&
                                        opt.Percentage !== undefined
                                          ? ` — ${opt.Percentage}${
                                              Number(region.SSRRegionId) === 2
                                                ? ""
                                                : "%"
                                            }`
                                          : ""}
                                        {opt.Year ? ` (${opt.Year})` : ""}
                                      </option>
                                    ))}
                                  </select>
                                </Field>
                              </div>
                              <div
                                style={{
                                  display: "grid",
                                  gridTemplateColumns: "1fr 1fr 1fr",
                                  gap: 14,
                                  alignItems: "end",
                                }}
                              >
                                <Field label="Apply For Lead">
                                  <div
                                    style={{
                                      display: "flex",
                                      alignItems: "center",
                                      gap: 16,
                                      minHeight: 42,
                                    }}
                                  >
                                    <label
                                      style={{
                                        display: "flex",
                                        alignItems: "center",
                                        gap: 6,
                                        fontWeight: 500,
                                        cursor: "pointer",
                                      }}
                                    >
                                      <input
                                        type="radio"
                                        name={`applyForLead-${region.SSRRegionId}`}
                                        checked={region.ApplyForLead !== false}
                                        onChange={() =>
                                          onEstimateApplyForLeadChange(
                                            region.SSRRegionId,
                                            true,
                                          )
                                        }
                                      />
                                      Yes
                                    </label>
                                    <label
                                      style={{
                                        display: "flex",
                                        alignItems: "center",
                                        gap: 6,
                                        fontWeight: 500,
                                        cursor: "pointer",
                                      }}
                                    >
                                      <input
                                        type="radio"
                                        name={`applyForLead-${region.SSRRegionId}`}
                                        checked={region.ApplyForLead === false}
                                        onChange={() =>
                                          onEstimateApplyForLeadChange(
                                            region.SSRRegionId,
                                            false,
                                          )
                                        }
                                      />
                                      No
                                    </label>
                                  </div>
                                </Field>
                                <Field label="Apply Labour Cess">
                                  <div
                                    style={{
                                      display: "flex",
                                      alignItems: "center",
                                      gap: 16,
                                      minHeight: 42,
                                      opacity: region.selectedAdditionId
                                        ? 1
                                        : 0.55,
                                    }}
                                  >
                                    <label
                                      style={{
                                        display: "flex",
                                        alignItems: "center",
                                        gap: 6,
                                        fontWeight: 500,
                                        cursor: region.selectedAdditionId
                                          ? "pointer"
                                          : "not-allowed",
                                      }}
                                    >
                                      <input
                                        type="radio"
                                        name={`applyLabourCess-${region.SSRRegionId}`}
                                        checked={
                                          region.ApplyLabourCess === true
                                        }
                                        disabled={!region.selectedAdditionId}
                                        onChange={() =>
                                          onEstimateApplyLabourCessChange(
                                            region.SSRRegionId,
                                            true,
                                          )
                                        }
                                      />
                                      Yes
                                    </label>
                                    <label
                                      style={{
                                        display: "flex",
                                        alignItems: "center",
                                        gap: 6,
                                        fontWeight: 500,
                                        cursor: region.selectedAdditionId
                                          ? "pointer"
                                          : "not-allowed",
                                      }}
                                    >
                                      <input
                                        type="radio"
                                        name={`applyLabourCess-${region.SSRRegionId}`}
                                        checked={
                                          region.ApplyLabourCess !== true
                                        }
                                        disabled={!region.selectedAdditionId}
                                        onChange={() =>
                                          onEstimateApplyLabourCessChange(
                                            region.SSRRegionId,
                                            false,
                                          )
                                        }
                                      />
                                      No
                                    </label>
                                  </div>
                                </Field>
                                <Field label="Labour Cess">
                                  <div
                                    style={{
                                      display: "flex",
                                      alignItems: "center",
                                      gap: 8,
                                      opacity:
                                        region.selectedAdditionId &&
                                        region.ApplyLabourCess === true
                                          ? 1
                                          : 0.55,
                                    }}
                                  >
                                    <input
                                      type="number"
                                      step="any"
                                      min="0"
                                      value={
                                        region.selectedAdditionId &&
                                        region.ApplyLabourCess === true
                                          ? region.LabourCess ?? ""
                                          : ""
                                      }
                                      onChange={(e) =>
                                        onEstimateLabourCessChange(
                                          region.SSRRegionId,
                                          e.target.value,
                                        )
                                      }
                                      placeholder="e.g. 1.5"
                                      required={
                                        Boolean(region.selectedAdditionId) &&
                                        region.ApplyLabourCess === true
                                      }
                                      disabled={
                                        !region.selectedAdditionId ||
                                        region.ApplyLabourCess !== true
                                      }
                                      style={{
                                        ...inputStyle,
                                        flex: 1,
                                        ...(!region.selectedAdditionId ||
                                        region.ApplyLabourCess !== true
                                          ? {
                                              background: "#EEF1F4",
                                              color: theme.colors.inkSoft,
                                              cursor: "not-allowed",
                                            }
                                          : null),
                                      }}
                                    />
                                    <span
                                      style={{
                                        fontWeight: 700,
                                        color: theme.colors.inkSoft,
                                        minWidth: 18,
                                      }}
                                    >
                                      %
                                    </span>
                                  </div>
                                </Field>
                              </div>
                            </div>
                          ))}
                        </div>
                        <div style={{ marginTop: 18 }}>
                          <PrimaryButton
                            type="button"
                            onClick={saveEstimateStandardAdditions}
                            disabled={savingEstimateAdditions}
                            title="Step 1 of 3"
                          >
                            {savingEstimateAdditions
                              ? "Saving…"
                              : "Save Standard Additions"}
                          </PrimaryButton>
                          {estimateAdditionsSaved && (
                            <div
                              style={{
                                marginTop: 8,
                                fontSize: 13,
                                color: theme.colors.green,
                              }}
                            >
                              Standard Additions saved.
                              {estimateLeadGroups.length > 0
                                ? " Lead Details is now enabled."
                                : " Work Material is now enabled."}
                            </div>
                          )}
                        </div>
                      </>
                    )}
                  </Card>

                  {estimateLeadGroups.length === 0 ? (
                    <Card
                      eyebrow="Estimate · Lead"
                      title={`Lead Details for the Materials required for ${estimateWorkName || "selected work"}`}
                      subtitle="No material components found for items in this work's abstract."
                    >
                      <div style={{ color: theme.colors.inkSoft, fontSize: 14 }}>
                        Add abstract items with material components, then
                        generate estimate again.
                      </div>
                    </Card>
                  ) : (
                    estimateLeadGroups.map((group) => (
                      <Card
                        key={group.SSRRegionId}
                        eyebrow="Estimate · Lead"
                        title={`Lead Details for the Materials required for ${estimateWorkName || "selected work"} for ${group.SSRRegionShortName || group.SSRRegionName || "Region"}`}
                        subtitle="Enter Lead in Km to calculate Lead. Quary Name and Remarks are optional."
                      >
                        <div
                          style={{
                            overflowX: "auto",
                            border: `1px solid ${theme.colors.line}`,
                            borderRadius: 10,
                          }}
                        >
                          <table className="wrms-table">
                            <thead>
                              <tr>
                                <th>Sr.No.</th>
                                <th>Quary Name</th>
                                <th>Material</th>
                                <th>Lead in Km.</th>
                                <th>Unit</th>
                                <th>Remarks</th>
                                <th>Lead</th>
                              </tr>
                            </thead>
                            <tbody>
                              {(group.rows || []).map((row, index) => {
                                const calcKey = `${group.SSRRegionId}-${row.MaterialId}`;
                                return (
                                  <tr key={`${group.SSRRegionId}-${row.MaterialId}`}>
                                    <td
                                      style={{ fontFamily: theme.font.mono }}
                                    >
                                      {index + 1}
                                    </td>
                                    <td>
                                      <input
                                        value={row.QuaryName || ""}
                                        onChange={(e) =>
                                          onEstimateLeadFieldChange(
                                            group.SSRRegionId,
                                            row.MaterialId,
                                            "QuaryName",
                                            e.target.value,
                                          )
                                        }
                                        style={{ ...inputStyle, width: "100%" }}
                                        placeholder="Optional"
                                      />
                                    </td>
                                    <td>
                                      {row.MaterialShortDescription ||
                                        row.MaterialId}
                                    </td>
                                    <td>
                                      <input
                                        type="number"
                                        step="any"
                                        value={
                                          row.LeadDistanceKm === null ||
                                          row.LeadDistanceKm === undefined
                                            ? "0"
                                            : row.LeadDistanceKm
                                        }
                                        onChange={(e) =>
                                          onEstimateLeadFieldChange(
                                            group.SSRRegionId,
                                            row.MaterialId,
                                            "LeadDistanceKm",
                                            e.target.value,
                                          )
                                        }
                                        onBlur={(e) =>
                                          recalculateLeadForRow(
                                            group.SSRRegionId,
                                            row.MaterialId,
                                            e.target.value === ""
                                              ? "0"
                                              : e.target.value,
                                          )
                                        }
                                        required
                                        style={{ ...inputStyle, width: "100%" }}
                                        placeholder="0"
                                      />
                                    </td>
                                    <td>
                                      {row.UnitShortName || row.MaterialUnitId}
                                    </td>
                                    <td>
                                      <input
                                        value={row.Remarks || ""}
                                        onChange={(e) =>
                                          onEstimateLeadFieldChange(
                                            group.SSRRegionId,
                                            row.MaterialId,
                                            "Remarks",
                                            e.target.value,
                                          )
                                        }
                                        style={{ ...inputStyle, width: "100%" }}
                                        placeholder="Optional"
                                      />
                                    </td>
                                    <td
                                      style={{
                                        fontFamily: theme.font.mono,
                                        whiteSpace: "nowrap",
                                      }}
                                    >
                                      {calculatingLeadKey === calcKey
                                        ? "…"
                                        : row.Lead === null ||
                                            row.Lead === undefined
                                          ? "—"
                                          : Number(row.Lead).toFixed(2)}
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                      </Card>
                    ))
                  )}

                  {estimateLeadGroups.length > 0 && (
                    <div style={{ marginTop: 4 }}>
                      <PrimaryButton
                        type="button"
                        onClick={saveEstimateLeads}
                        disabled={
                          savingEstimateLeads || !estimateAdditionsSaved
                        }
                        title={
                          !estimateAdditionsSaved
                            ? "Save Standard Additions first"
                            : "Step 2 of 3"
                        }
                      >
                        {savingEstimateLeads
                          ? "Saving…"
                          : "Save / Update Lead Details"}
                      </PrimaryButton>
                      {!estimateAdditionsSaved ? (
                        <div
                          style={{
                            marginTop: 8,
                            fontSize: 13,
                            color: theme.colors.inkSoft,
                          }}
                        >
                          Save Standard Additions first to enable this step.
                        </div>
                      ) : estimateLeadsSaved ? (
                        <div
                          style={{
                            marginTop: 8,
                            fontSize: 13,
                            color: theme.colors.green,
                          }}
                        >
                          Lead Details saved. Work Material is now enabled.
                        </div>
                      ) : null}
                    </div>
                  )}

                  <Card
                    eyebrow="Estimate · Work Material"
                    title="Generate Rate Analysis"
                    subtitle="Deletes existing WorkMaterial for this Work, rebuilds from MasterRAComponent + WorkLead, and updates WorkAbstract IsRA / RateString / FinalRate."
                  >
                    <PrimaryButton
                      type="button"
                      onClick={populateWorkMaterials}
                      disabled={
                        savingWorkMaterials ||
                        !selectedProjectId ||
                        !estimateAdditionsSaved ||
                        !estimateLeadsSaved
                      }
                      title={
                        !estimateAdditionsSaved
                          ? "Save Standard Additions first"
                          : !estimateLeadsSaved
                            ? "Save Lead Details first"
                            : "Step 3 of 3"
                      }
                    >
                      {savingWorkMaterials
                        ? "Updating…"
                        : "Calculate Rate Analysis"}
                    </PrimaryButton>
                    {(!estimateAdditionsSaved || !estimateLeadsSaved) && (
                      <div
                        style={{
                          marginTop: 8,
                          fontSize: 13,
                          color: theme.colors.inkSoft,
                        }}
                      >
                        {!estimateAdditionsSaved
                          ? "Save Standard Additions first to enable this step."
                          : "Save / Update Lead Details first to enable this step."}
                      </div>
                    )}
                  </Card>
                </>
              )}

              <Card style={{ paddingTop: 8 }}>
                <Tabs
                  value={estimationTab}
                  onChange={(_, value) => {
                    const tab = Number(value);
                    setEstimationTab(tab);
                    clearEstimationOutputs();
                    if (tab === 1) {
                      if (!selectedProjectId || !selectedSubWorkId) {
                        alert("Please select Work and Sub Work first.");
                        return;
                      }
                      getCheckedItemsList();
                      getCheckedItems();
                    }
                  }}
                  sx={{
                    "--Tabs-gap": "0px",
                    background: "transparent",
                  }}
                >
                  <TabList
                    sx={{
                      gap: 2,
                      borderBottom: `2px solid ${theme.colors.line}`,
                      "--ListItem-minHeight": "40px",
                    }}
                  >
                    <Tab
                      value={0}
                      sx={{
                        fontWeight: 600,
                        fontSize: 13,
                        textTransform: "none",
                        letterSpacing: "0.01em",
                      }}
                    >
                      View ALL Items
                    </Tab>
                    <Tab
                      value={1}
                      sx={{
                        fontWeight: 600,
                        fontSize: 13,
                        textTransform: "none",
                        letterSpacing: "0.01em",
                      }}
                    >
                      View Selected Items AND Enter Measurement
                    </Tab>
                  </TabList>

                  {/* ── Tab 0: SSR Items List ── */}
                  <TabPanel value={0}>
                    {itemList.length > 0 ? (
                      <div style={{ marginTop: 18 }}>
                        <div
                          style={{
                            overflowX: "auto",
                            border: `1px solid ${theme.colors.line}`,
                            borderRadius: 10,
                          }}
                        >
                          <table className="wrms-table">
                            <thead>
                              <tr>
                                <th>Select</th>
                                <th>ID</th>
                                <th>Number</th>
                                <th>Item Name</th>
                                <th>Unit</th>
                                <th>Rate</th>
                              </tr>
                            </thead>
                            <tbody>
                              {itemList.map((item) => {
                                // Selectable when item has a CompletedRate.
                                // Parent wording rows usually have no rate.
                                const canSelect =
                                  item.CompletedRate != null &&
                                  item.CompletedRate !== "" &&
                                  Number.isFinite(Number(item.CompletedRate));
                                return (
                                  <tr
                                    key={item.ItemId}
                                    style={
                                      !canSelect
                                        ? { background: "rgba(0,0,0,0.03)" }
                                        : undefined
                                    }
                                  >
                                    <td>
                                      {canSelect ? (
                                        <input
                                          type="checkbox"
                                          value={item.ItemId}
                                          checked={
                                            checkedItemIds.includes(
                                              Number(item.ItemId),
                                            ) ||
                                            selectedItems.includes(
                                              Number(item.ItemId),
                                            )
                                          }
                                          onChange={(e) => {
                                            const itemId = Number(item.ItemId);
                                            if (e.target.checked) {
                                              setSelectedItems((prev) => [
                                                ...new Set([...prev, itemId]),
                                              ]);
                                            } else {
                                              setSelectedItems((prev) =>
                                                prev.filter(
                                                  (id) => id !== itemId,
                                                ),
                                              );
                                            }
                                          }}
                                        />
                                      ) : null}
                                    </td>
                                    <td
                                      style={{
                                        fontFamily: theme.font.mono,
                                        color: theme.colors.inkSoft,
                                      }}
                                    >
                                      {item.ItemId}
                                    </td>
                                    <td style={{ fontFamily: theme.font.mono }}>
                                      {item.ItemNumber}
                                    </td>
                                    <td
                                      style={
                                        !canSelect
                                          ? { fontWeight: 600 }
                                          : undefined
                                      }
                                    >
                                      {item.ItemDescription}
                                    </td>
                                    <td style={{ fontFamily: theme.font.mono }}>
                                      {item.UnitShortName ?? ""}
                                    </td>
                                    <td
                                      style={{
                                        fontFamily: theme.font.mono,
                                        textAlign: "right",
                                      }}
                                    >
                                      {formatRupees(item.CompletedRate)}
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                        <div style={{ marginTop: 14 }}>
                          <PrimaryButton type="button" onClick={listInsert}>
                            Insert
                          </PrimaryButton>
                        </div>
                      </div>
                    ) : (
                      <p
                        style={{
                          color: theme.colors.inkSoft,
                          fontSize: 13.5,
                          marginTop: 18,
                          fontStyle: "italic",
                        }}
                      >
                        Run a search above to list matching SSR items.
                      </p>
                    )}
                  </TabPanel>

                  {/* ── Tab 1: Checked Items List — measurement panel auto-shows on checkbox ── */}
                  <TabPanel value={1}>
                    {loadingCheckedItems ? (
                      <p
                        style={{
                          color: theme.colors.inkSoft,
                          fontSize: 13.5,
                          marginTop: 18,
                          fontStyle: "italic",
                        }}
                      >
                        Loading checked items…
                      </p>
                    ) : !selectedProjectId || !selectedSubWorkId ? (
                      <p
                        style={{
                          color: theme.colors.inkSoft,
                          fontSize: 13.5,
                          marginTop: 18,
                          fontStyle: "italic",
                        }}
                      >
                        Select Work and Sub Work above to see previously checked
                        items.
                      </p>
                    ) : (
                      <div style={{ marginTop: 18 }}>
                        <div
                          style={{
                            display: "flex",
                            gap: 8,
                            alignItems: "flex-start",
                            padding: "10px 14px",
                            marginBottom: 14,
                            background: theme.colors.accentSoft,
                            border: "1px solid #CFE1FA",
                            borderRadius: 8,
                            fontSize: 13,
                            color: theme.colors.ink,
                          }}
                        >
                          <span>📐</span>
                          <span>
                            Check a row to open its measurement panel. Enter
                            values or paste from Excel (Description | No | L |
                            B | H). Quantity is the product of No × L × B × H.
                          </span>
                        </div>
                        {checkedItemsList.length > 0 ? (
                          <>
                        <div
                          style={{
                            fontSize: 12,
                            color: theme.colors.inkSoft,
                            marginBottom: 10,
                          }}
                        >
                          Drag ⠿ to change Sub Work sequence (starts at 1 for
                          this Sub Work).
                          {reorderingCheckedList ? " Updating sequence…" : ""}
                        </div>
                        <div
                          style={{
                            overflowX: "auto",
                            border: `1px solid ${theme.colors.line}`,
                            borderRadius: 10,
                          }}
                        >
                          <table className="wrms-table">
                            <thead>
                              <tr>
                                <th style={{ width: 36 }}>Select</th>
                                <th style={{ width: 40 }}>Seq</th>
                                <th style={{ width: 28 }} />
                                <th style={{ width: 50 }}>ID</th>
                                <th style={{ width: 80 }}>Number</th>
                                <th>Item Name</th>
                                <th style={{ width: 70 }}>Unit</th>
                                <th style={{ width: 90 }}>Rate</th>
                              </tr>
                            </thead>
                            <tbody>
                              {checkedItemsList.map((item) => {
                                const isOpen = checkedForMeasurement.has(
                                  item.WorkAbstractId,
                                );
                                return (
                                  <Fragment key={item.WorkAbstractId}>
                                    {/* ── Item row ── */}
                                    <tr
                                      onDragOver={(e) => {
                                        if (!checkedListDragId) return;
                                        e.preventDefault();
                                        e.dataTransfer.dropEffect = "move";
                                      }}
                                      onDrop={(e) => {
                                        e.preventDefault();
                                        const fromId =
                                          e.dataTransfer.getData("text/plain") ||
                                          checkedListDragId;
                                        moveCheckedItem(
                                          fromId,
                                          item.WorkAbstractId,
                                        );
                                        setCheckedListDragId(null);
                                      }}
                                      style={{
                                        ...(isOpen
                                          ? {
                                              background:
                                                theme.colors.accentSoft,
                                            }
                                          : null),
                                        ...(Number(checkedListDragId) ===
                                        Number(item.WorkAbstractId)
                                          ? { opacity: 0.55 }
                                          : null),
                                      }}
                                    >
                                      <td>
                                        <input
                                          type="checkbox"
                                          checked={isOpen}
                                          value={item.WorkAbstractId}
                                          onChange={(e) =>
                                            onCheckedItemToggle(
                                              item.WorkAbstractId,
                                              e.target.checked,
                                            )
                                          }
                                        />
                                      </td>
                                      <td
                                        style={{
                                          fontFamily: theme.font.mono,
                                          fontWeight: 700,
                                          color: theme.colors.accent,
                                          textAlign: "center",
                                        }}
                                      >
                                        {item.Sequence ?? ""}
                                      </td>
                                      <td
                                        draggable={!reorderingCheckedList}
                                        onDragStart={(e) => {
                                          setCheckedListDragId(
                                            item.WorkAbstractId,
                                          );
                                          e.dataTransfer.effectAllowed = "move";
                                          e.dataTransfer.setData(
                                            "text/plain",
                                            String(item.WorkAbstractId),
                                          );
                                        }}
                                        onDragEnd={() =>
                                          setCheckedListDragId(null)
                                        }
                                        title="Drag to reorder"
                                        style={{
                                          cursor: "grab",
                                          color: theme.colors.inkSoft,
                                          textAlign: "center",
                                          userSelect: "none",
                                        }}
                                      >
                                        ⠿
                                      </td>
                                      <td
                                        style={{
                                          fontFamily: theme.font.mono,
                                          color: theme.colors.inkSoft,
                                        }}
                                      >
                                        {item.ItemId}
                                      </td>
                                      <td
                                        style={{ fontFamily: theme.font.mono }}
                                      >
                                        {item.ItemNumber}
                                      </td>
                                      <td>{item.ItemDescription}</td>
                                      <td
                                        style={{ fontFamily: theme.font.mono }}
                                      >
                                        {item.UnitShortName ?? ""}
                                      </td>
                                      <td
                                        style={{
                                          fontFamily: theme.font.mono,
                                          textAlign: "right",
                                        }}
                                      >
                                        {formatRupees(item.CompletedRate)}
                                      </td>
                                    </tr>

                                    {/* ── Inline measurement panel — mounts when checked ── */}
                                    {isOpen && (
                                      <MeasurementPanel
                                        key={`mp-${item.WorkAbstractId}`}
                                        item={item}
                                        projectId={selectedProjectId}
                                        subWorkId={selectedSubWorkId}
                                        userId={currentUser?.UserId}
                                        API_BASE={API_BASE}
                                        onMeasurementsSaved={() =>
                                          collapseCheckedItemMeasurements(
                                            item.WorkAbstractId,
                                          )
                                        }
                                        onCommentSaved={(workAbstractId, comment) => {
                                          setCheckedItemsList((prev) =>
                                            prev.map((row) =>
                                              Number(row.WorkAbstractId) ===
                                              Number(workAbstractId)
                                                ? { ...row, Comment: comment }
                                                : row,
                                            ),
                                          );
                                        }}
                                      />
                                    )}
                                  </Fragment>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                        <div style={{ marginTop: 14 }}>
                          <PrimaryButton type="button" onClick={listUpdate}>
                            Delete Checked Items
                          </PrimaryButton>
                        </div>
                          </>
                        ) : (
                      <p
                        style={{
                          color: theme.colors.inkSoft,
                          fontSize: 13.5,
                          marginTop: 8,
                          fontStyle: "italic",
                        }}
                      >
                        No checked items for this Work and Sub Work yet. Select
                        items in the SSR Items List and click Insert.
                      </p>
                        )}
                      </div>
                    )}
                  </TabPanel>
                </Tabs>
              </Card>
            </>
          )}

          {/* ── Project Master ── */}
          {activeMaster === "master-projects" && (
            <Card
              eyebrow="Master · Project"
              title={
                editingProjectId
                  ? `Edit project #${editingProjectId}`
                  : "Project Master"
              }
              subtitle={
                canManageProjects
                  ? "Create and maintain projects (MasterProject)."
                  : "View projects for your organization. Only OrgAdmin or SuperAdmin can add new projects."
              }
            >
              {canManageProjects ? (
                <FormShell onSubmit={onProjectSubmit}>
                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns: "1fr 1fr",
                      gap: 14,
                    }}
                  >
                    <Field label="Organization" required>
                      <select
                        name="OrganizationId"
                        value={
                          isSuperAdmin
                            ? projectForm.OrganizationId
                            : sessionOrgId || projectForm.OrganizationId
                        }
                        onChange={onProjectChange}
                        disabled={!isSuperAdmin}
                        required
                        style={inputStyle}
                      >
                        {isSuperAdmin ? (
                          <>
                            <option value="">Select organization</option>
                            {organizations.map((org) => (
                              <option
                                key={org.OrganizationId}
                                value={org.OrganizationId}
                              >
                                {org.OrgName || org.OrgCode}
                              </option>
                            ))}
                          </>
                        ) : (
                          <option value={sessionOrgId}>
                            {sessionOrgName || "Session organization"}
                          </option>
                        )}
                      </select>
                    </Field>
                    <Field label="Project Code" required>
                      <input
                        name="ProjectCode"
                        value={projectForm.ProjectCode}
                        onChange={onProjectChange}
                        required
                        style={inputStyle}
                      />
                    </Field>
                    <Field label="Project Name" required>
                      <input
                        name="ProjectName"
                        value={projectForm.ProjectName}
                        onChange={onProjectChange}
                        required
                        style={inputStyle}
                      />
                    </Field>
                    <Field label="Client Name">
                      <input
                        name="ClientName"
                        value={projectForm.ClientName}
                        onChange={onProjectChange}
                        style={inputStyle}
                      />
                    </Field>
                    <Field label="Client Contact Info">
                      <input
                        name="ClientContactInfo"
                        value={projectForm.ClientContactInfo}
                        onChange={onProjectChange}
                        style={inputStyle}
                      />
                    </Field>
                    <Field label="Client Address" span>
                      <input
                        name="ClientAddress"
                        value={projectForm.ClientAddress}
                        onChange={onProjectChange}
                        style={inputStyle}
                      />
                    </Field>
                    <Field label="Architect Assigned">
                      <select
                        name="ArchAssigned"
                        value={projectForm.ArchAssigned}
                        onChange={onProjectChange}
                        style={inputStyle}
                      >
                        <option value="">Select user</option>
                        {projectFormOrgUsers.map((u) => (
                          <option key={u.UserId} value={u.UserId}>
                            {u.UserName}
                          </option>
                        ))}
                      </select>
                    </Field>
                    <Field label="Engineer Assigned">
                      <select
                        name="EngrAssigned"
                        value={projectForm.EngrAssigned}
                        onChange={onProjectChange}
                        style={inputStyle}
                      >
                        <option value="">Select user</option>
                        {projectFormOrgUsers.map((u) => (
                          <option key={u.UserId} value={u.UserId}>
                            {u.UserName}
                          </option>
                        ))}
                      </select>
                    </Field>
                    <Field label="DOrder">
                      <input
                        name="DOrder"
                        value={projectForm.DOrder}
                        onChange={onProjectChange}
                        style={inputStyle}
                      />
                    </Field>
                    <Field label="Remarks">
                      <input
                        name="Remarks"
                        value={projectForm.Remarks}
                        onChange={onProjectChange}
                        style={inputStyle}
                      />
                    </Field>
                    <Field label="Mark for deletion">
                      <label
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: 8,
                          fontWeight: 500,
                          minHeight: 42,
                        }}
                      >
                        <input
                          type="checkbox"
                          name="MarkForDeletion"
                          checked={projectForm.MarkForDeletion}
                          onChange={onProjectChange}
                        />
                        Yes
                      </label>
                    </Field>
                  </div>
                  <div style={{ display: "flex", gap: 10, marginTop: 18 }}>
                    <PrimaryButton disabled={savingProject}>
                      {savingProject
                        ? "Saving…"
                        : editingProjectId
                          ? "Update project"
                          : "Save project"}
                    </PrimaryButton>
                    {editingProjectId && (
                      <SecondaryButton onClick={resetProjectEdit}>
                        Cancel edit
                      </SecondaryButton>
                    )}
                  </div>
                </FormShell>
              ) : (
                <div
                  style={{
                    marginBottom: 18,
                    padding: "11px 14px",
                    borderRadius: 8,
                    background: theme.colors.amberSoft,
                    color: theme.colors.amber,
                    border: "1px solid #F0D7A8",
                    fontSize: 13.5,
                  }}
                >
                  View only — new projects can be added by OrgAdmin or SuperAdmin.
                </div>
              )}

              {isSuperAdmin && (
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "minmax(220px, 320px) 1fr",
                    gap: 14,
                    alignItems: "end",
                    marginBottom: 14,
                  }}
                >
                  <Field label="Filter by Organization">
                    <select
                      value={projectListOrgFilter}
                      onChange={(e) => setProjectListOrgFilter(e.target.value)}
                      style={inputStyle}
                    >
                      <option value="">All organizations</option>
                      {organizations.map((org) => (
                        <option
                          key={org.OrganizationId}
                          value={org.OrganizationId}
                        >
                          {org.OrgName || org.OrgCode}
                        </option>
                      ))}
                    </select>
                  </Field>
                </div>
              )}

              <div
                style={{
                  overflowX: "auto",
                  border: `1px solid ${theme.colors.line}`,
                  borderRadius: 10,
                }}
              >
                <table className="wrms-table">
                  <thead>
                    <tr>
                      <th>ID</th>
                      <th>Organization</th>
                      <th>Code</th>
                      <th>Name</th>
                      <th>Client</th>
                      <th>Architect</th>
                      <th>Engineer</th>
                      <th>DOrder</th>
                      <th>Deleted</th>
                      {canManageProjects && <th>Action</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {loadingProjects ? (
                      <EmptyRow colSpan={canManageProjects ? 10 : 9}>
                        Loading…
                      </EmptyRow>
                    ) : filteredProjectMasterList.length ? (
                      filteredProjectMasterList.map((p) => {
                        const archName =
                          projectFormOrgUsers.find(
                            (u) => Number(u.UserId) === Number(p.ArchAssigned),
                          )?.UserName ||
                          orgUsers.find(
                            (u) => Number(u.UserId) === Number(p.ArchAssigned),
                          )?.UserName ||
                          p.ArchAssigned ||
                          "—";
                        const engrName =
                          projectFormOrgUsers.find(
                            (u) => Number(u.UserId) === Number(p.EngrAssigned),
                          )?.UserName ||
                          orgUsers.find(
                            (u) => Number(u.UserId) === Number(p.EngrAssigned),
                          )?.UserName ||
                          p.EngrAssigned ||
                          "—";
                        return (
                          <tr key={p.ProjectId}>
                            <td
                              style={{
                                fontFamily: theme.font.mono,
                                color: theme.colors.inkSoft,
                              }}
                            >
                              {p.ProjectId}
                            </td>
                            <td>
                              <Badge tone="accent">
                                {p.OrgName ||
                                  p.OrgCode ||
                                  sessionOrgName ||
                                  p.OrganizationID}
                              </Badge>
                            </td>
                            <td style={{ fontFamily: theme.font.mono }}>
                              {p.ProjectCode}
                            </td>
                            <td>{p.ProjectName}</td>
                            <td>{p.ClientName || "—"}</td>
                            <td>{archName}</td>
                            <td>{engrName}</td>
                            <td
                              style={{
                                fontFamily: theme.font.mono,
                                textAlign: "right",
                              }}
                            >
                              {p.DOrder ?? "—"}
                            </td>
                            <td>
                              <Badge
                                tone={p.MarkForDeletion ? "red" : "green"}
                              >
                                {p.MarkForDeletion ? "Yes" : "No"}
                              </Badge>
                            </td>
                            {canManageProjects && (
                              <td>
                                <SecondaryButton
                                  onClick={() => startProjectEdit(p)}
                                >
                                  Edit
                                </SecondaryButton>
                              </td>
                            )}
                          </tr>
                        );
                      })
                    ) : (
                      <EmptyRow colSpan={canManageProjects ? 10 : 9}>
                        No projects found
                        {canManageProjects ? " — add one above." : "."}
                      </EmptyRow>
                    )}
                  </tbody>
                </table>
              </div>
            </Card>
          )}

          {/* ── Works ── */}
          {activeMaster === "works" && (
            <Card
              eyebrow="Master · Work"
              title={
                editingWorkId ? `Edit work #${editingWorkId}` : "Work Master"
              }
              subtitle={
                isSuperAdmin
                  ? "Select Organization and User to view or maintain that user’s works. Soft-deleted works remain visible here so you can UnDelete them."
                  : isOrgAdmin
                    ? "Works for your organization, ordered by Project Code."
                    : "Works created by you, ordered by Project Code. Project is optional."
              }
            >
              {isSuperAdmin && (
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "1fr 1fr",
                    gap: 14,
                    marginBottom: 16,
                  }}
                >
                  <Field label="Organization" required>
                    <select
                      value={workMasterFilterOrgId}
                      onChange={async (e) => {
                        const value = e.target.value;
                        setWorkMasterFilterOrgId(value);
                        setWorkMasterFilterUserId("");
                        setWorkMasterUsers([]);
                        setWorkMasterList([]);
                        resetWorkEdit();
                        await loadWorkMasterUsers(value);
                        await loadWorkMasterProjects(value);
                      }}
                      style={{ ...inputStyle, width: "100%" }}
                    >
                      <option value="">Select Organization</option>
                      {organizations.map((org) => (
                        <option
                          key={org.OrganizationId}
                          value={org.OrganizationId}
                        >
                          {org.OrgName || org.OrgCode || org.OrganizationId}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <Field label="User" required>
                    <select
                      value={workMasterFilterUserId}
                      onChange={async (e) => {
                        const value = e.target.value;
                        setWorkMasterFilterUserId(value);
                        resetWorkEdit();
                        await loadWorkMasterList(
                          workMasterFilterOrgId,
                          value,
                        );
                      }}
                      disabled={!workMasterFilterOrgId}
                      style={{ ...inputStyle, width: "100%" }}
                    >
                      <option value="">
                        {workMasterFilterOrgId
                          ? "Select User"
                          : "Select Organization first"}
                      </option>
                      {workMasterUsers.map((u) => (
                        <option key={u.UserId} value={u.UserId}>
                          {u.UserName || u.UserLoginName || u.UserId}
                        </option>
                      ))}
                    </select>
                  </Field>
                </div>
              )}

              <FormShell onSubmit={onWorkSubmit}>
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "1fr 3fr",
                    gap: 14,
                  }}
                >
                  <Field label="Select Project" span>
                    <select
                      name="ProjectId"
                      value={workForm.ProjectId}
                      onChange={onWorkChange}
                      style={{ ...inputStyle, width: "100%" }}
                    >
                      <option value="">No Project</option>
                      {(isSuperAdmin ? workMasterProjects : projects).map(
                        (project) => (
                          <option
                            key={project.ProjectId}
                            value={project.ProjectId}
                          >
                            {project.ProjectCode
                              ? `${project.ProjectCode} — ${project.ProjectName}`
                              : project.ProjectName}
                          </option>
                        ),
                      )}
                    </select>
                  </Field>
                  <Field label="Work Name" required span>
                    <textarea
                      name="WorkName"
                      value={workForm.WorkName}
                      onChange={onWorkChange}
                      required
                      rows={3}
                      style={{
                        ...inputStyle,
                        width: "100%",
                        minHeight: 72,
                        resize: "vertical",
                        fontFamily: "inherit",
                      }}
                    />
                  </Field>
                  <Field label="Created Date" required>
                    <input
                      name="CreationDate"
                      type="date"
                      value={workForm.CreationDate || ""}
                      onChange={onWorkChange}
                      required
                      style={{ ...inputStyle, width: "100%" }}
                    />
                  </Field>
                  <Field label="Remarks">
                    <input
                      name="Remarks"
                      value={workForm.Remarks}
                      onChange={onWorkChange}
                      style={{ ...inputStyle, width: "100%" }}
                    />
                  </Field>
                </div>

                <div style={{ display: "flex", gap: 10, marginTop: 18 }}>
                  <PrimaryButton
                    disabled={
                      savingWork ||
                      deletingWork ||
                      (isSuperAdmin &&
                        !editingWorkId &&
                        !workMasterFilterUserId)
                    }
                  >
                    {savingWork
                      ? "Saving…"
                      : editingWorkId
                        ? "Update work"
                        : "Save work"}
                  </PrimaryButton>
                  {editingWorkId && (
                    <SecondaryButton
                      onClick={resetWorkEdit}
                      disabled={savingWork || deletingWork}
                    >
                      Cancel edit
                    </SecondaryButton>
                  )}
                  {editingWorkId && !workForm.MarkForDeletion && (
                    <SecondaryButton
                      onClick={softDeleteWork}
                      disabled={savingWork || deletingWork}
                      style={{
                        borderColor: theme.colors.red,
                        color: theme.colors.red,
                      }}
                    >
                      {deletingWork ? "Deleting…" : "Delete"}
                    </SecondaryButton>
                  )}
                  {editingWorkId &&
                    workForm.MarkForDeletion &&
                    isSuperAdmin && (
                      <SecondaryButton
                        onClick={undeleteWork}
                        disabled={savingWork || deletingWork}
                        style={{
                          borderColor: theme.colors.green,
                          color: theme.colors.green,
                        }}
                      >
                        {deletingWork ? "Restoring…" : "UnDelete"}
                      </SecondaryButton>
                    )}
                </div>
              </FormShell>

              <div
                style={{
                  overflowX: "auto",
                  border: `1px solid ${theme.colors.line}`,
                  borderRadius: 10,
                }}
              >
                <table className="wrms-table">
                  <thead>
                    <tr>
                      <th>ID</th>
                      {(isSuperAdmin || isOrgAdmin) && <th>Organization</th>}
                      <th>Project Code</th>
                      <th>Work Name</th>
                      <th>Created Date</th>
                      {(isSuperAdmin || isOrgAdmin) && <th>User</th>}
                      <th>Remarks</th>
                      {isSuperAdmin && <th>Deleted</th>}
                      <th>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {loadingWorks ? (
                      <EmptyRow
                        colSpan={
                          isSuperAdmin ? 9 : isOrgAdmin ? 8 : 6
                        }
                      >
                        Loading…
                      </EmptyRow>
                    ) : isSuperAdmin &&
                      (!workMasterFilterOrgId ||
                        !workMasterFilterUserId) ? (
                      <EmptyRow colSpan={9}>
                        Select Organization and User above to view works.
                      </EmptyRow>
                    ) : workMasterList.length ? (
                      workMasterList.map((work) => (
                        <tr key={work.MasterWorkId}>
                          <td
                            style={{
                              fontFamily: theme.font.mono,
                              color: theme.colors.inkSoft,
                            }}
                          >
                            {work.MasterWorkId}
                          </td>
                          {(isSuperAdmin || isOrgAdmin) && (
                            <td>
                              {work.OrgName ||
                                work.OrgCode ||
                                work.OrganizationID ||
                                "—"}
                            </td>
                          )}
                          <td style={{ fontFamily: theme.font.mono }}>
                            {work.ProjectCode || "—"}
                          </td>
                          <td>{work.WorkName}</td>
                          <td style={{ fontFamily: theme.font.mono }}>
                            {work.CreationDate
                              ? formatWorkCreationDate(work.CreationDate)
                              : "—"}
                          </td>
                          {(isSuperAdmin || isOrgAdmin) && (
                            <td>{work.UserName || work.UserId || "—"}</td>
                          )}
                          <td>{work.Remarks || "—"}</td>
                          {isSuperAdmin && (
                            <td>
                              <Badge
                                tone={
                                  work.MarkForDeletion ? "red" : "green"
                                }
                              >
                                {work.MarkForDeletion ? "Yes" : "No"}
                              </Badge>
                            </td>
                          )}
                          <td>
                            <SecondaryButton
                              onClick={() => startWorkEdit(work)}
                            >
                              Edit
                            </SecondaryButton>
                          </td>
                        </tr>
                      ))
                    ) : (
                      <EmptyRow
                        colSpan={
                          isSuperAdmin ? 9 : isOrgAdmin ? 8 : 6
                        }
                      >
                        No works found — add one above.
                      </EmptyRow>
                    )}
                  </tbody>
                </table>
              </div>
            </Card>
          )}

          {/* ── Sub Work ── */}
          {activeMaster === "sub-work" && (
            <Card
              eyebrow="Master · Sub Work"
              title={
                editingSubWorkId
                  ? `Edit sub work #${editingSubWorkId}`
                  : "Sub Work Master"
              }
              subtitle={
                isSuperAdmin
                  ? "Select Organization and User, then a Work, to maintain that user’s sub-works. Soft-deleted sub-works remain visible so you can UnDelete them."
                  : "Select a work, then create and maintain its sub-works."
              }
            >
              {isSuperAdmin && (
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "1fr 1fr",
                    gap: 14,
                    marginBottom: 16,
                  }}
                >
                  <Field label="Organization" required>
                    <select
                      value={subWorkMasterFilterOrgId}
                      onChange={async (e) => {
                        const value = e.target.value;
                        setSubWorkMasterFilterOrgId(value);
                        setSubWorkMasterFilterUserId("");
                        setSubWorkMasterUsers([]);
                        setSubWorkMasterWorks([]);
                        setSubWorksMasterList([]);
                        setSubWorkForm(initialSubWorkForm);
                        setEditingSubWorkId(null);
                        await loadSubWorkMasterUsers(value);
                      }}
                      style={{ ...inputStyle, width: "100%" }}
                    >
                      <option value="">Select Organization</option>
                      {organizations.map((org) => (
                        <option
                          key={org.OrganizationId}
                          value={org.OrganizationId}
                        >
                          {org.OrgName || org.OrgCode || org.OrganizationId}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <Field label="User" required>
                    <select
                      value={subWorkMasterFilterUserId}
                      onChange={async (e) => {
                        const value = e.target.value;
                        setSubWorkMasterFilterUserId(value);
                        setSubWorksMasterList([]);
                        setSubWorkForm(initialSubWorkForm);
                        setEditingSubWorkId(null);
                        await loadSubWorkMasterWorks(value);
                      }}
                      disabled={!subWorkMasterFilterOrgId}
                      style={{ ...inputStyle, width: "100%" }}
                    >
                      <option value="">
                        {subWorkMasterFilterOrgId
                          ? "Select User"
                          : "Select Organization first"}
                      </option>
                      {subWorkMasterUsers.map((u) => (
                        <option key={u.UserId} value={u.UserId}>
                          {u.UserName || u.UserLoginName || u.UserId}
                        </option>
                      ))}
                    </select>
                  </Field>
                </div>
              )}

              <FormShell onSubmit={onSubWorkSubmit}>
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "1fr",
                    gap: 14,
                  }}
                >
                  <Field label="Select Work" required>
                    <select
                      name="WorkId"
                      value={subWorkForm.WorkId}
                      onChange={onSubWorkChange}
                      required
                      disabled={
                        isSuperAdmin &&
                        (!subWorkMasterFilterOrgId ||
                          !subWorkMasterFilterUserId)
                      }
                      style={{ ...inputStyle, width: "100%" }}
                    >
                      <option value="">
                        {isSuperAdmin && !subWorkMasterFilterUserId
                          ? "Select Organization and User first"
                          : "Select Work"}
                      </option>
                      {(isSuperAdmin ? subWorkMasterWorks : worksList).map(
                        (work) => (
                          <option
                            key={work.MasterWorkId}
                            value={work.MasterWorkId}
                          >
                            {work.WorkName}
                            {work.ProjectCode
                              ? ` (${work.ProjectCode})`
                              : ""}
                          </option>
                        ),
                      )}
                    </select>
                  </Field>

                  <Field label="Sub Work Name" required>
                    <textarea
                      name="SubWorkName"
                      value={subWorkForm.SubWorkName}
                      onChange={onSubWorkChange}
                      required
                      rows={2}
                      style={{
                        ...inputStyle,
                        width: "100%",
                        minHeight: 56,
                        resize: "vertical",
                        fontFamily: "inherit",
                      }}
                    />
                  </Field>

                  <Field label="Sequence">
                    <input
                      name="Sequence"
                      type="number"
                      min="1"
                      step="1"
                      value={subWorkForm.Sequence}
                      onChange={onSubWorkChange}
                      placeholder="Optional — auto by entry order"
                      style={{ ...inputStyle, width: "100%" }}
                      title="Leave blank to assign next Sequence for this Work"
                    />
                  </Field>
                </div>

                <div style={{ display: "flex", gap: 10, marginTop: 18 }}>
                  <PrimaryButton
                    disabled={
                      savingSubWork ||
                      deletingSubWork ||
                      (isSuperAdmin && !subWorkMasterFilterUserId)
                    }
                  >
                    {savingSubWork
                      ? "Saving…"
                      : editingSubWorkId
                        ? "Update sub work"
                        : "Save sub work"}
                  </PrimaryButton>
                  {editingSubWorkId && (
                    <SecondaryButton
                      onClick={resetSubWorkEdit}
                      disabled={savingSubWork || deletingSubWork}
                    >
                      Cancel edit
                    </SecondaryButton>
                  )}
                  {editingSubWorkId && !subWorkForm.MarkForDeletion && (
                    <SecondaryButton
                      onClick={softDeleteSubWork}
                      disabled={savingSubWork || deletingSubWork}
                      style={{
                        borderColor: theme.colors.red,
                        color: theme.colors.red,
                      }}
                    >
                      {deletingSubWork ? "Deleting…" : "Delete"}
                    </SecondaryButton>
                  )}
                  {editingSubWorkId &&
                    subWorkForm.MarkForDeletion &&
                    isSuperAdmin && (
                      <SecondaryButton
                        onClick={undeleteSubWork}
                        disabled={savingSubWork || deletingSubWork}
                        style={{
                          borderColor: theme.colors.green,
                          color: theme.colors.green,
                        }}
                      >
                        {deletingSubWork ? "Restoring…" : "UnDelete"}
                      </SecondaryButton>
                    )}
                </div>
              </FormShell>

              {subWorkForm.WorkId &&
                subWorksMasterList.some((s) => !s.MarkForDeletion) && (
                <div
                  style={{
                    fontSize: 12.5,
                    color: theme.colors.inkSoft,
                    marginBottom: 8,
                  }}
                >
                  Drag ⠿ to change Sub Work sequence (starts at 1 for this
                  Work).
                  {reorderingSubWorks ? " Updating sequence…" : ""}
                </div>
              )}
              <div
                style={{
                  overflowX: "auto",
                  border: `1px solid ${theme.colors.line}`,
                  borderRadius: 10,
                }}
              >
                <table className="wrms-table">
                  <thead>
                    <tr>
                      <th style={{ width: 40 }}>Seq</th>
                      <th style={{ width: 28 }} />
                      <th>ID</th>
                      <th>Work</th>
                      <th>Sub Work Name</th>
                      {isSuperAdmin && <th>Deleted</th>}
                      <th>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {isSuperAdmin &&
                    (!subWorkMasterFilterOrgId ||
                      !subWorkMasterFilterUserId) ? (
                      <EmptyRow colSpan={isSuperAdmin ? 7 : 6}>
                        Select Organization and User above to manage
                        sub-works.
                      </EmptyRow>
                    ) : !subWorkForm.WorkId ? (
                      <EmptyRow colSpan={isSuperAdmin ? 7 : 6}>
                        Select a work above to list sub-works.
                      </EmptyRow>
                    ) : loadingSubWorksMaster ? (
                      <EmptyRow colSpan={isSuperAdmin ? 7 : 6}>
                        Loading…
                      </EmptyRow>
                    ) : subWorksMasterList.length ? (
                      subWorksMasterList.map((subWork) => {
                        const isDeleted = Boolean(subWork.MarkForDeletion);
                        return (
                          <tr
                            key={subWork.SubWorkId}
                            onDragOver={(e) => {
                              if (!subWorkListDragId || isDeleted) return;
                              e.preventDefault();
                              e.dataTransfer.dropEffect = "move";
                            }}
                            onDrop={(e) => {
                              if (isDeleted) return;
                              e.preventDefault();
                              const fromId =
                                e.dataTransfer.getData("text/plain") ||
                                subWorkListDragId;
                              moveSubWorkItem(fromId, subWork.SubWorkId);
                              setSubWorkListDragId(null);
                            }}
                            style={
                              Number(subWorkListDragId) ===
                              Number(subWork.SubWorkId)
                                ? { opacity: 0.55 }
                                : isDeleted
                                  ? { opacity: 0.7 }
                                  : undefined
                            }
                          >
                            <td
                              style={{
                                fontFamily: theme.font.mono,
                                fontWeight: 700,
                                color: theme.colors.accent,
                                textAlign: "center",
                              }}
                            >
                              {isDeleted ? "—" : subWork.Sequence ?? ""}
                            </td>
                            <td
                              draggable={!reorderingSubWorks && !isDeleted}
                              onDragStart={(e) => {
                                if (isDeleted) {
                                  e.preventDefault();
                                  return;
                                }
                                setSubWorkListDragId(subWork.SubWorkId);
                                e.dataTransfer.effectAllowed = "move";
                                e.dataTransfer.setData(
                                  "text/plain",
                                  String(subWork.SubWorkId),
                                );
                              }}
                              onDragEnd={() => setSubWorkListDragId(null)}
                              title={
                                isDeleted
                                  ? "Deleted — cannot reorder"
                                  : "Drag to reorder"
                              }
                              style={{
                                cursor:
                                  reorderingSubWorks || isDeleted
                                    ? "default"
                                    : "grab",
                                color: theme.colors.inkSoft,
                                textAlign: "center",
                                userSelect: "none",
                              }}
                            >
                              {isDeleted ? "" : "⠿"}
                            </td>
                            <td
                              style={{
                                fontFamily: theme.font.mono,
                                color: theme.colors.inkSoft,
                              }}
                            >
                              {subWork.SubWorkId}
                            </td>
                            <td>
                              {subWork.WorkName ||
                                (isSuperAdmin
                                  ? subWorkMasterWorks
                                  : worksList
                                ).find(
                                  (w) =>
                                    Number(w.MasterWorkId) ===
                                    Number(subWork.WorkId),
                                )?.WorkName ||
                                "—"}
                            </td>
                            <td>{subWork.SubWorkName}</td>
                            {isSuperAdmin && (
                              <td>
                                <Badge tone={isDeleted ? "red" : "green"}>
                                  {isDeleted ? "Yes" : "No"}
                                </Badge>
                              </td>
                            )}
                            <td>
                              <SecondaryButton
                                onClick={() => startSubWorkEdit(subWork)}
                              >
                                Edit
                              </SecondaryButton>
                            </td>
                          </tr>
                        );
                      })
                    ) : (
                      <EmptyRow colSpan={isSuperAdmin ? 7 : 6}>
                        No sub works found for this work — add one above.
                      </EmptyRow>
                    )}
                  </tbody>
                </table>
              </div>
            </Card>
          )}

          {/* ── Measurement Groups ── */}
          {activeMaster === "measurement-groups" &&
            canManageMeasurementGroups && (
            <Card
              eyebrow="Master · Measurement Group"
              title={
                editingMeasurementGroupId
                  ? `Edit measurement group #${editingMeasurementGroupId}`
                  : "Add Measurement Groups"
              }
              subtitle={
                Number(currentUser?.OrganizationId) ===
                INDIVIDUAL_ORGANIZATION_ID
                  ? "Groups are saved for the signed-in user. Sequence is numbered separately for each user and can be changed in the list below."
                  : "Groups are saved for the signed-in organization. Sequence is assigned automatically for this organization and can be changed in the list below."
              }
            >
              <FormShell onSubmit={onMeasurementGroupSubmit}>
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "minmax(0, 2.2fr) minmax(140px, 1fr) minmax(120px, 0.85fr)",
                    gap: 14,
                    alignItems: "start",
                  }}
                >
                  <Field label="Group Name (Max 50 Characters)" required>
                    <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                      <input
                        name="GroupName"
                        value={measurementGroupForm.GroupName}
                        onChange={onMeasurementGroupChange}
                        required
                        maxLength={MEASUREMENT_GROUP_NAME_MAX}
                        readOnly={Boolean(
                          editingMeasurementGroupId && groupNameLocked,
                        )}
                        style={{
                          ...inputStyle,
                          width: "100%",
                          background:
                            editingMeasurementGroupId && groupNameLocked
                              ? "#F3F1EA"
                              : inputStyle.background,
                        }}
                      />
                      {editingMeasurementGroupId && groupNameLocked && (
                        <SecondaryButton onClick={requestGroupNameEdit}>
                          Change name
                        </SecondaryButton>
                      )}
                    </div>
                    {editingMeasurementGroupId && groupNameLocked && (
                      <span
                        style={{
                          fontSize: 12,
                          fontWeight: 500,
                          color: theme.colors.amber,
                        }}
                      >
                        Group Name is locked. Use Change name to rename.
                      </span>
                    )}
                  </Field>
                  <Field label="Percentage" required>
                    <input
                      name="Percentage"
                      type="number"
                      step="any"
                      value={measurementGroupForm.Percentage}
                      onChange={onMeasurementGroupChange}
                      required
                      style={{ ...inputStyle, width: "100%" }}
                    />
                  </Field>
                  <Field label="Is Active" required>
                    <select
                      name="IsActive"
                      value={measurementGroupForm.IsActive ? "true" : "false"}
                      onChange={onMeasurementGroupChange}
                      required
                      style={{ ...inputStyle, width: "100%" }}
                    >
                      <option value="true">Yes</option>
                      <option value="false">No</option>
                    </select>
                  </Field>
                  {editingMeasurementGroupId && (
                    <Field label="Sequence">
                      <input
                        value={measurementGroupForm.Sequence}
                        readOnly
                        style={{
                          ...inputStyle,
                          background: "#F3F1EA",
                        }}
                        title="Change order by dragging rows in the list"
                      />
                    </Field>
                  )}
                  <Field label="Remarks (Max 200 Characters)" span>
                    <textarea
                      name="Remarks"
                      value={measurementGroupForm.Remarks}
                      onChange={onMeasurementGroupChange}
                      maxLength={MEASUREMENT_GROUP_REMARKS_MAX}
                      rows={3}
                      style={{
                        ...inputStyle,
                        width: "100%",
                        minHeight: 72,
                        resize: "vertical",
                        fontFamily: "inherit",
                      }}
                    />
                    <span
                      style={{
                        fontSize: 12,
                        fontWeight: 500,
                        color: theme.colors.inkSoft,
                      }}
                    >
                      {String(measurementGroupForm.Remarks || "").length}/
                      {MEASUREMENT_GROUP_REMARKS_MAX}
                    </span>
                  </Field>
                </div>
                <div style={{ display: "flex", gap: 10, marginTop: 18 }}>
                  <PrimaryButton disabled={savingMeasurementGroup}>
                    {savingMeasurementGroup
                      ? "Saving…"
                      : editingMeasurementGroupId
                        ? "Update group"
                        : "Save group"}
                  </PrimaryButton>
                  {editingMeasurementGroupId && (
                    <SecondaryButton
                      onClick={resetMeasurementGroupEdit}
                      disabled={savingMeasurementGroup}
                    >
                      Cancel edit
                    </SecondaryButton>
                  )}
                </div>
              </FormShell>

              {measurementGroupList.length > 0 && (
                <div
                  style={{
                    fontSize: 12.5,
                    color: theme.colors.inkSoft,
                    marginBottom: 8,
                  }}
                >
                  Drag ⠿ or use ▲ ▼ to change group sequence (starts at 1).
                  {reorderingMeasurementGroups ? " Updating sequence…" : ""}
                </div>
              )}
              <div
                style={{
                  overflowX: "auto",
                  border: `1px solid ${theme.colors.line}`,
                  borderRadius: 10,
                }}
              >
                <table className="wrms-table">
                  <thead>
                    <tr>
                      <th style={{ width: 40 }}>Seq</th>
                      <th style={{ width: 28 }} />
                      <th>ID</th>
                      <th>Group Name</th>
                      <th>Percentage</th>
                      <th>Active</th>
                      <th>Remarks</th>
                      <th>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {loadingMeasurementGroups ? (
                      <EmptyRow colSpan={8}>Loading…</EmptyRow>
                    ) : measurementGroupList.length ? (
                      measurementGroupList.map((row) => {
                        const isActive =
                          row.IsActive !== false && row.IsActive !== "f";
                        return (
                          <tr
                            key={row.GroupId}
                            onDragOver={(e) => {
                              if (!measurementGroupDragId) return;
                              e.preventDefault();
                              e.dataTransfer.dropEffect = "move";
                            }}
                            onDrop={(e) => {
                              e.preventDefault();
                              const fromId =
                                e.dataTransfer.getData("text/plain") ||
                                measurementGroupDragId;
                              moveMeasurementGroup(fromId, row.GroupId);
                              setMeasurementGroupDragId(null);
                            }}
                            style={
                              Number(measurementGroupDragId) ===
                              Number(row.GroupId)
                                ? { opacity: 0.55 }
                                : undefined
                            }
                          >
                            <td
                              style={{
                                fontFamily: theme.font.mono,
                                fontWeight: 700,
                                color: theme.colors.accent,
                                textAlign: "center",
                              }}
                            >
                              {row.Sequence ?? ""}
                            </td>
                            <td
                              draggable={!reorderingMeasurementGroups}
                              onDragStart={(e) => {
                                setMeasurementGroupDragId(row.GroupId);
                                e.dataTransfer.effectAllowed = "move";
                                e.dataTransfer.setData(
                                  "text/plain",
                                  String(row.GroupId),
                                );
                              }}
                              onDragEnd={() => setMeasurementGroupDragId(null)}
                              title="Drag to reorder"
                              style={{
                                cursor: reorderingMeasurementGroups
                                  ? "default"
                                  : "grab",
                                color: theme.colors.inkSoft,
                                textAlign: "center",
                                userSelect: "none",
                              }}
                            >
                              ⠿
                            </td>
                            <td
                              style={{
                                fontFamily: theme.font.mono,
                                color: theme.colors.inkSoft,
                              }}
                            >
                              {row.GroupId}
                            </td>
                            <td>{row.GroupName}</td>
                            <td style={{ fontFamily: theme.font.mono }}>
                              {row.Percentage ?? ""}
                            </td>
                            <td>
                              <Badge tone={isActive ? "green" : "red"}>
                                {isActive ? "Yes" : "No"}
                              </Badge>
                            </td>
                            <td>{row.Remarks || "—"}</td>
                            <td>
                              <div
                                style={{
                                  display: "flex",
                                  gap: 6,
                                  alignItems: "center",
                                  flexWrap: "wrap",
                                }}
                              >
                                <GhostIconButton
                                  onClick={() =>
                                    shiftMeasurementGroup(row.GroupId, -1)
                                  }
                                  disabled={
                                    reorderingMeasurementGroups ||
                                    measurementGroupList.findIndex(
                                      (g) =>
                                        Number(g.GroupId) ===
                                        Number(row.GroupId),
                                    ) === 0
                                  }
                                  title="Move up"
                                >
                                  ▲
                                </GhostIconButton>
                                <GhostIconButton
                                  onClick={() =>
                                    shiftMeasurementGroup(row.GroupId, 1)
                                  }
                                  disabled={
                                    reorderingMeasurementGroups ||
                                    measurementGroupList.findIndex(
                                      (g) =>
                                        Number(g.GroupId) ===
                                        Number(row.GroupId),
                                    ) ===
                                      measurementGroupList.length - 1
                                  }
                                  title="Move down"
                                >
                                  ▼
                                </GhostIconButton>
                                <SecondaryButton
                                  onClick={() => startMeasurementGroupEdit(row)}
                                >
                                  Edit
                                </SecondaryButton>
                              </div>
                            </td>
                          </tr>
                        );
                      })
                    ) : (
                      <EmptyRow colSpan={8}>
                        No measurement groups found — add one above.
                      </EmptyRow>
                    )}
                  </tbody>
                </table>
              </div>
            </Card>
          )}
        </main>
      </div>
      <LogicFunctionalityModal
        open={procedureOpen}
        onClose={() => setProcedureOpen(false)}
        processCode="PROCEDURE"
        eyebrow="PROCEDURE"
        requestPath="/api/procedure"
        apiBase={API_BASE}
        userId={currentUser?.UserId}
      />
      {isSuperAdmin && (
        <LogicFunctionalityModal
          open={Boolean(logicDocMenu) || Boolean(logicDocProcess)}
          onClose={() => {
            setLogicDocMenu(null);
            setLogicDocProcess("");
          }}
          menu={logicDocMenu}
          onSelect={setLogicDocProcess}
          processCode={logicDocProcess}
          apiBase={API_BASE}
          userId={currentUser?.UserId}
        />
      )}
      <Modal open={recapPrepOpen} onClose={closeRecapPreparation}>
        <ModalDialog
          sx={{
            width: 760,
            maxWidth: "94vw",
            maxHeight: "88vh",
            overflow: "auto",
          }}
        >
          <Typography
            level="title-lg"
            sx={{ textAlign: "center", textDecoration: "underline" }}
          >
            Recapitulation Sheet
          </Typography>
          <Typography level="body-sm" sx={{ textAlign: "center", mt: 0.75 }}>
            Select Radio Button for Work Portion
          </Typography>
          {(() => {
            const subTotal = recapPrepRows.reduce(
              (sum, row) => sum + (Number(row.amount) || 0),
              0,
            );
            const chargeLines = recapCharges
              .map((charge) =>
                recapChargeLine(charge, recapPrepRows, recapOptions),
              )
              .filter(Boolean);
            const grandTotal = chargeLines.reduce(
              (sum, line) => sum + line.amount,
              subTotal,
            );
            const moneyRow = (keyName, label, amount, bold = false) => (
              <div
                key={keyName}
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  gap: 16,
                  padding: "6px 0 6px 36px",
                  fontWeight: bold ? 700 : 500,
                }}
              >
                <span>{label}</span>
                <span style={{ fontVariantNumeric: "tabular-nums" }}>
                  {formatRupees(amount)}
                </span>
              </div>
            );
            return (
              <div style={{ marginTop: 16, color: theme.colors.ink }}>
                {recapPrepRows.map((row, index) => (
                  <div
                    key={row.subWorkId}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 10,
                      padding: "7px 0",
                    }}
                  >
                    <span style={{ width: 24, fontWeight: 700 }}>{index + 1}</span>
                    <input
                      type="radio"
                      checked={row.isWorkPortion}
                      title="IsWorkPortion"
                      aria-label={`IsWorkPortion for ${row.label}`}
                      onChange={() => {}}
                      onClick={() =>
                        setRecapPrepRows((prev) =>
                          prev.map((item) =>
                            item.subWorkId === row.subWorkId
                              ? { ...item, isWorkPortion: !item.isWorkPortion }
                              : item,
                          ),
                        )
                      }
                    />
                    <span style={{ flex: 1 }}>{row.label}</span>
                    <span style={{ fontVariantNumeric: "tabular-nums" }}>
                      {formatRupees(row.amount)}
                    </span>
                  </div>
                ))}
                <div
                  style={{
                    borderTop: "1px dashed #8aa0b8",
                    margin: "10px 0",
                  }}
                />
                {moneyRow("total", "Total Amount", subTotal)}
                {chargeLines.map((line, index) =>
                  moneyRow(`charge-${index}`, line.label, line.amount),
                )}
                <div
                  style={{
                    borderTop: "1px dashed #8aa0b8",
                    margin: "10px 0",
                  }}
                />
                {moneyRow("grand", "Grand Total", grandTotal, true)}
                {moneyRow("round", "Round off", Math.round(grandTotal))}
              </div>
            );
          })()}
          <Typography level="title-sm" sx={{ mt: 2, mb: 1 }}>
            Additional charges
          </Typography>
          <div style={{ display: "grid", gap: 14 }}>
            {recapCharges.map((charge, index) => (
              <div
                key={charge.key}
                style={{
                  display: "grid",
                  gridTemplateColumns: "1.4fr 0.7fr auto",
                  gap: 12,
                  alignItems: "end",
                }}
              >
                <Field label="Description">
                  <select
                    value={charge.recapId}
                    onChange={(e) => {
                      const value = e.target.value;
                      setRecapCharges((prev) =>
                        prev.map((item) =>
                          item.key === charge.key
                            ? { ...item, recapId: value }
                            : item,
                        ),
                      );
                    }}
                    style={inputStyle}
                  >
                    <option value="">Select Description</option>
                    {recapOptions.map((option) => (
                      <option key={option.RecapId} value={option.RecapId}>
                        {option.Description}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Percentage">
                  <input
                    type="number"
                    step="0.01"
                    value={charge.percentage}
                    onChange={(e) => {
                      const value = e.target.value;
                      setRecapCharges((prev) =>
                        prev.map((item) =>
                          item.key === charge.key
                            ? { ...item, percentage: value }
                            : item,
                        ),
                      );
                    }}
                    style={inputStyle}
                  />
                </Field>
                <label
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 8,
                    fontWeight: 600,
                    minHeight: 42,
                  }}
                >
                  <input
                    type="radio"
                    checked={charge.applyOnWorkPortion}
                    title="Apply On Work Portion"
                    aria-label={`Apply On Work Portion for charge ${index + 1}`}
                    onChange={() => {}}
                    onClick={() =>
                      setRecapCharges((prev) =>
                        prev.map((item) =>
                          item.key === charge.key
                            ? {
                                ...item,
                                applyOnWorkPortion: !item.applyOnWorkPortion,
                              }
                            : item,
                        ),
                      )
                    }
                  />
                  Apply On Work Portion
                </label>
              </div>
            ))}
          </div>
          <div style={{ display: "flex", gap: 10, marginTop: 16 }}>
            <SecondaryButton
              type="button"
              onClick={() =>
                setRecapCharges((prev) => [...prev, blankRecapCharge()])
              }
            >
              Add another
            </SecondaryButton>
            <PrimaryButton
              type="button"
              onClick={handleShowRecapReport}
              disabled={recapPrepSaving}
            >
              {recapPrepSaving ? "Preparing report…" : "Show Report"}
            </PrimaryButton>
            <SecondaryButton type="button" onClick={closeRecapPreparation}>
              Close
            </SecondaryButton>
          </div>
        </ModalDialog>
      </Modal>
      <Modal
        open={exportExcelChoiceOpen}
        onClose={() => setExportExcelChoiceOpen(false)}
      >
        <ModalDialog sx={{ width: 420, maxWidth: "94vw" }}>
          <Typography level="title-md">Export To Excel</Typography>
          <Typography level="body-sm" sx={{ mt: 0.5 }}>
            Choose how the Measurements sheet should be filled.
          </Typography>
          <Box sx={{ mt: 2, display: "grid", gap: 1 }}>
            <Button
              type="button"
              variant="outlined"
              onClick={() => handleExportEstimateExcel(false)}
              sx={{ textTransform: "none", justifyContent: "flex-start" }}
            >
              1. Export Without Measurements
            </Button>
            <Button
              type="button"
              variant="solid"
              onClick={() => handleExportEstimateExcel(true)}
              sx={{ textTransform: "none", justifyContent: "flex-start" }}
            >
              2. Export With Measurements
            </Button>
          </Box>
        </ModalDialog>
      </Modal>
      <Modal open={stampOpen} onClose={() => !stampSaving && setStampOpen(false)}>
        <ModalDialog sx={{ width: 480, maxWidth: "94vw" }}>
          <Typography level="title-md">Create Stamp</Typography>
          <Typography level="body-sm" sx={{ mt: 0.5, mb: 1.5 }}>
            These two lines are printed at the end of each report, on the
            selected side.
          </Typography>
          <div style={{ display: "grid", gap: 14 }}>
            <Field label="Select Designation">
              <select
                value={stampDesignationId}
                onChange={(e) => setStampDesignationId(e.target.value)}
                style={inputStyle}
              >
                <option value="">Select Designation</option>
                {stampDesignations.map((row) => (
                  <option key={row.DesignationId} value={row.DesignationId}>
                    {row.DesignationName}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Select Office">
              <select
                value={stampOfficeId}
                onChange={(e) => setStampOfficeId(e.target.value)}
                style={inputStyle}
              >
                <option value="">Select Office</option>
                {stampOffices.map((row) => (
                  <option key={row.OfficeId} value={row.OfficeId}>
                    {row.Description}
                  </option>
                ))}
              </select>
            </Field>
            <div>
              <div style={{ fontWeight: 600, marginBottom: 8 }}>
                Select Side Right or Left
              </div>
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  width: "70%",
                }}
              >
                <label style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
                  <input
                    type="radio"
                    name="stampSide"
                    checked={stampSide === "left"}
                    onChange={() => setStampSide("left")}
                  />
                  Left
                </label>
                <label style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
                  <input
                    type="radio"
                    name="stampSide"
                    checked={stampSide === "right"}
                    onChange={() => setStampSide("right")}
                  />
                  Right
                </label>
              </div>
            </div>
          </div>
          <div style={{ display: "flex", gap: 10, marginTop: 16 }}>
            <PrimaryButton type="button" onClick={saveCreateStamp} disabled={stampSaving}>
              {stampSaving ? "Saving…" : "Save Stamp"}
            </PrimaryButton>
            <SecondaryButton
              type="button"
              onClick={() => setStampOpen(false)}
              disabled={stampSaving}
            >
              Close
            </SecondaryButton>
          </div>
        </ModalDialog>
      </Modal>
      <GenerateReportModal
        open={generateReportModalOpen}
        onClose={() => setGenerateReportModalOpen(false)}
        API_BASE={API_BASE}
        works={estimationWorksList}
        defaultWorkId={selectedProjectId}
        reportType={generateReportType}
        userId={currentUser?.UserId}
      />
      <ImportCivilEstimateModal
        open={importCivilEstimateOpen}
        onClose={() => {
          setImportCivilEstimateOpen(false);
          setCivilEstimateDb(null);
        }}
        works={civilEstimateWorks}
        API_BASE={API_BASE}
        userId={currentUser?.UserId}
        database={civilEstimateDb}
      />
      <Modal
        open={deleteWorkOpen}
        onClose={() => {
          if (purgingWorkId) return;
          setDeleteWorkOpen(false);
        }}
      >
        <ModalDialog sx={{ width: 640, maxWidth: "94vw" }}>
          <Typography level="title-md">Delete Work</Typography>
          <Typography level="body-sm" sx={{ mt: 0.5 }}>
            Select an organisation, then a user, then a work.
          </Typography>
          <select
            value={deleteWorkOrgId}
            onChange={(event) => loadDeleteWorkUsers(event.target.value)}
            style={{ marginTop: 12, width: "100%", padding: "8px 10px" }}
          >
            <option value="">Select Organisation</option>
            {organizations.map((org) => (
              <option key={org.OrganizationId} value={org.OrganizationId}>
                {org.OrgName || org.OrgCode}
              </option>
            ))}
          </select>
          <select
            value={deleteWorkUserId}
            onChange={(event) =>
              loadWorksForDelete(deleteWorkOrgId, event.target.value)
            }
            disabled={!deleteWorkOrgId}
            style={{ marginTop: 12, width: "100%", padding: "8px 10px" }}
          >
            <option value="">
              {deleteWorkOrgId ? "Select User" : "Select Organisation first"}
            </option>
            {deleteWorkUsers.map((user) => (
              <option key={user.UserId} value={user.UserId}>
                {user.UserName || user.UserLoginName || user.UserId}
              </option>
            ))}
          </select>
          <div style={{ marginTop: 12, maxHeight: 320, overflowY: "auto" }}>
            {!deleteWorkOrgId || !deleteWorkUserId ? null : loadingDeleteWorks ? (
              <Typography level="body-sm">Loading works…</Typography>
            ) : deleteWorkList.length === 0 ? (
              <Typography level="body-sm">No works found for this user.</Typography>
            ) : (
              deleteWorkList.map((work) => (
                <Button
                  key={work.MasterWorkId}
                  type="button"
                  variant="outlined"
                  color="danger"
                  loading={purgingWorkId === Number(work.MasterWorkId)}
                  disabled={Boolean(purgingWorkId)}
                  onClick={() => purgeSelectedWork(work)}
                  sx={{
                    mt: 0.75,
                    width: "100%",
                    justifyContent: "flex-start",
                    textTransform: "none",
                  }}
                >
                  {`(${work.UserName || "Unknown"}) ${work.WorkName || ""}`}
                </Button>
              ))
            )}
          </div>
          <Box sx={{ mt: 2, display: "flex", justifyContent: "flex-end" }}>
            <Button
              variant="outlined"
              disabled={Boolean(purgingWorkId)}
              onClick={() => setDeleteWorkOpen(false)}
            >
              Close
            </Button>
          </Box>
        </ModalDialog>
      </Modal>
      <Modal
        open={Boolean(importEstimateNotice)}
        onClose={(_, reason) => {
          if (importEstimateProceeding) return;
          if (reason === "backdropClick" || reason === "escapeKeyDown") return;
        }}
      >
        <ModalDialog sx={{ width: 560, maxWidth: "94vw" }}>
          {importEstimateNotice?.phase === "done" ? (
            <>
              <Typography level="body-md">
                Works and Sub Works are Created and Items - Measurements inserted in respective tables{" "}
                {(importEstimateNotice.issues || []).length
                  ? "With Following Issues,"
                  : "With NO Issues,"}
              </Typography>
              {(importEstimateNotice.issues || []).map((issue) => (
                <Typography key={issue.itemNo} level="body-md" sx={{ mt: 0.75 }}>
                  The <strong>ITEMNO {issue.itemNo}</strong>
                  {issue.itemCode ? ` -- ${issue.itemCode}` : ""}
                  {issue.itemDescription ? ` ${issue.itemDescription}` : ""} could NOT be
                  imported since this item does not exist in the online Software.
                </Typography>
              ))}
              <Box sx={{ mt: 2, display: "flex", justifyContent: "flex-end" }}>
                <Button
                  variant="solid"
                  onClick={() => setImportEstimateNotice(null)}
                >
                  OK
                </Button>
              </Box>
            </>
          ) : (
            <>
          <Typography level="body-md">
            <strong>{importEstimateNotice?.headerLine}</strong>
            {" have decided to IMPORT the work"}
          </Typography>
          <Typography level="body-md" sx={{ mt: 1.25 }}>
            <strong>Name Of Work</strong>
          </Typography>
          <Typography level="body-md">
            {importEstimateNotice?.workName}
          </Typography>
          <Typography level="body-md" sx={{ mt: 1.5 }}>
            <strong>Name of Sub-Work</strong>
          </Typography>
          {(importEstimateNotice?.subWorkNames || []).map((name, index) => (
            <Typography key={`${name}-${index}`} level="body-md">
              {name}
            </Typography>
          ))}
          <Box sx={{ mt: 2, display: "flex", justifyContent: "flex-end", gap: 1 }}>
          <Button
            variant="outlined"
            disabled={importEstimateProceeding}
            onClick={() => {
              if (importEstimateProceeding) return;
              window.alert("You have decided to Quit the IMPORT");
              setImportEstimateNotice(null);
            }}
          >
            Cancel
          </Button>
          <Button
            variant="solid"
            loading={importEstimateProceeding}
            onClick={async () => {
              if (!importEstimateNotice || importEstimateProceeding) return;
              setImportEstimateProceeding(true);
              try {
                const res = await fetch(`${API_BASE}/api/civil-estimate/import-text`, {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({
                    userId: currentUser?.UserId,
                    works: importEstimateNotice.works,
                    subWorks: importEstimateNotice.subWorkRows,
                    measurements: importEstimateNotice.measurements,
                    details: importEstimateNotice.details,
                    headerLine: importEstimateNotice.headerLine,
                  }),
                });
                const data = await res.json().catch(() => ({}));
                if (!res.ok) {
                  window.alert(data.message || "Could not import the selected work.");
                  return;
                }
                setImportEstimateNotice((current) =>
                  current
                    ? { ...current, phase: "done", issues: data.issues || [] }
                    : current,
                );
              } catch (err) {
                window.alert(err?.message || "Could not import the selected work.");
              } finally {
                setImportEstimateProceeding(false);
              }
            }}
          >
            OK
          </Button>
          </Box>
            </>
          )}
        </ModalDialog>
      </Modal>
      <UserProfileModal
        open={profileOpen}
        onClose={() => setProfileOpen(false)}
        API_BASE={API_BASE}
        userId={currentUser?.UserId}
        onSaved={onProfileSaved}
      />
    </>
  );
}
