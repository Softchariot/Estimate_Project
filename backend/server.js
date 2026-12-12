const express = require("express");
const cors = require("cors");
const fs = require("fs");
const path = require("path");
const { Pool, Client } = require("pg");
require("dotenv").config({ path: path.join(__dirname, ".env") });
const PDFDocument = require("pdfkit");
const ExcelJS = require("exceljs");
const {
  TERMS_VERSION,
  TERMS_OF_USE_TEXT,
  TERMS_DECLARATION,
  buildUserApprovalEmail,
  buildOrganizationApprovalEmail,
} = require("./termsOfUse");
const {
  ensureUserLogTrackSchema,
  openUserLogSession,
  expireStaleUserLogSessions,
  closeUserLogSession,
  heartbeatUserLogSession,
  ExistingUserSessionError,
} = require("./userLogTrack");
const {
  ensureMasterMeasurementGroupSchema,
  registerMeasurementGroupRoutes,
} = require("./measurementGroups");
const {
  ensureWorkMeasurementGroupSchema,
  registerWorkMeasurementGroupRoutes,
} = require("./workMeasurementGroups");
const {
  registerCivilEstimateImportRoutes,
} = require("./civilEstimateImport");
const { resolveLogicDocument } = require("./logicDocumentation");

const app = express();
const port = process.env.PORT || 4000;
app.set("trust proxy", true);

// const allowedOrigins = ("https://estimate-project-omega.vercel.app/" || "http://localhost:3000" || "http://127.0.0.1:3000")
//   .split(",")
//   .map((origin) => origin.trim())
//   .filter(Boolean);

app.use((req, res, next) => {
  res.setHeader("Access-Control-Allow-Private-Network", "true");
  next();
});
app.use(
  cors({
    origin: true,
    exposedHeaders: ["Content-Disposition"],
  }),
);
app.use(express.json({ limit: "4mb" }));

const useSsl = String(process.env.DB_SSL || "false").toLowerCase() === "true";
const connectionString =
  process.env.DB_STRING ||
  process.env.DATABASE_URL ||
  "";

if (!connectionString) {
  console.error(
    "Missing DB_STRING (or DATABASE_URL). Set it in backend/.env — never commit credentials.",
  );
  process.exit(1);
}

// Neon / managed Postgres often need SSL even when DB_SSL is unset
const needsSsl =
  useSsl ||
  /sslmode=require/i.test(connectionString) ||
  /\.neon\.tech/i.test(connectionString);

const pool = new Pool({
  connectionString,
  ssl: needsSsl ? { rejectUnauthorized: false } : false,
});

registerCivilEstimateImportRoutes(app, pool);

registerMeasurementGroupRoutes(app, pool);
registerWorkMeasurementGroupRoutes(app, pool);

pool.on("connect", (client) => {
  client.query("SET TIME ZONE 'Asia/Kolkata'");
});

function isSessionUuid(value) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
    String(value || "")
  );
}

async function jsonLoginUser(req, res, user) {
  delete user.UserPWD;
  delete user.OrgIsActive;
  try {
    const session = await openUserLogSession(pool, req, user);
    user.SessionId = session.sessionId;
  } catch (err) {
    if (err instanceof ExistingUserSessionError) {
      return res.status(409).json({ message: err.message });
    }
    console.error("UserLogTrack login insert failed:", err);
  }
  return res.json(user);
}

/** Convert a whole-rupee amount to Indian currency words. */
function amountInIndianWords(amount) {
  const n = Math.round(Number(amount) || 0);
  if (n === 0) return "Rupees Zero Only";

  const ones = [
    "",
    "One",
    "Two",
    "Three",
    "Four",
    "Five",
    "Six",
    "Seven",
    "Eight",
    "Nine",
    "Ten",
    "Eleven",
    "Twelve",
    "Thirteen",
    "Fourteen",
    "Fifteen",
    "Sixteen",
    "Seventeen",
    "Eighteen",
    "Nineteen",
  ];
  const tens = [
    "",
    "",
    "Twenty",
    "Thirty",
    "Forty",
    "Fifty",
    "Sixty",
    "Seventy",
    "Eighty",
    "Ninety",
  ];

  const twoDigits = (num) => {
    if (num < 20) return ones[num];
    const t = Math.floor(num / 10);
    const o = num % 10;
    return `${tens[t]}${o ? ` ${ones[o]}` : ""}`.trim();
  };

  const threeDigits = (num) => {
    const h = Math.floor(num / 100);
    const rest = num % 100;
    const parts = [];
    if (h) parts.push(`${ones[h]} Hundred`);
    if (rest) parts.push(twoDigits(rest));
    return parts.join(" ");
  };

  const crore = Math.floor(n / 10000000);
  const lakh = Math.floor((n % 10000000) / 100000);
  const thousand = Math.floor((n % 100000) / 1000);
  const hundred = n % 1000;

  const parts = [];
  if (crore) parts.push(`${threeDigits(crore)} Crore`);
  if (lakh) parts.push(`${twoDigits(lakh)} Lakh`);
  if (thousand) parts.push(`${twoDigits(thousand)} Thousand`);
  if (hundred) parts.push(threeDigits(hundred));

  return `Rupees ${parts.join(" ")} Only`;
}

/** Fonts that can render the ₹ glyph (Helvetica cannot). */
function resolveRupeeFontPaths() {
  const candidates = [
    {
      regular: path.join(__dirname, "fonts", "NotoSans-Regular.ttf"),
      bold: path.join(__dirname, "fonts", "NotoSans-Bold.ttf"),
    },
    {
      regular: "C:\\Windows\\Fonts\\arial.ttf",
      bold: "C:\\Windows\\Fonts\\arialbd.ttf",
    },
    {
      regular: "C:\\Windows\\Fonts\\calibri.ttf",
      bold: "C:\\Windows\\Fonts\\calibrib.ttf",
    },
  ];
  for (const c of candidates) {
    if (fs.existsSync(c.regular)) {
      return {
        regular: c.regular,
        bold: fs.existsSync(c.bold) ? c.bold : c.regular,
      };
    }
  }
  return null;
}

/**
 * Register Unicode fonts on a PDFDocument so ₹ amounts render correctly.
 * The online host has no Windows fonts, and Helvetica has no rupee glyph,
 * so the embedded Noto Sans files are used first.
 */
function registerRupeeFonts(doc) {
  try {
    const embedded = require("./rupeeFontData");
    if (embedded && embedded.regular) {
      doc.registerFont("Rupee", embedded.regular);
      doc.registerFont("Rupee-Bold", embedded.bold || embedded.regular);
      return { regular: "Rupee", bold: "Rupee-Bold" };
    }
  } catch (err) {
    console.error("Failed to register embedded rupee fonts:", err.message);
  }

  const fonts = resolveRupeeFontPaths();
  if (!fonts) return { regular: "Helvetica", bold: "Helvetica-Bold" };
  try {
    doc.registerFont("Rupee", fonts.regular);
    doc.registerFont("Rupee-Bold", fonts.bold);
    return { regular: "Rupee", bold: "Rupee-Bold" };
  } catch (err) {
    console.error("Failed to register rupee fonts:", err.message);
    return { regular: "Helvetica", bold: "Helvetica-Bold" };
  }
}

/** Format amount with ₹ and Indian grouping. */
function formatInrAmount(n, { roundToRupee = false } = {}) {
  const value = roundToRupee
    ? Math.round(Number(n || 0))
    : Number(n || 0);
  const formatted = value.toLocaleString("en-IN", {
    minimumFractionDigits: roundToRupee ? 0 : 2,
    maximumFractionDigits: roundToRupee ? 0 : 2,
  });
  return `₹  ${formatted}`;
}

const TRIAL_REPORT_FOOTER =
  "SoftChariot Estimation | Trial Version | For Evaluation Only";
const TRIAL_REPORT_WATERMARK = "SOFTCHARIOT — TRIAL VERSION";

/** Faint diagonal watermark + trial footer on every buffered page. */
function applyTrialReportBranding(doc, { pageNumberText } = {}) {
  const range = doc.bufferedPageRange();
  const pageCount = range.count;
  for (let i = 0; i < pageCount; i += 1) {
    doc.switchToPage(range.start + i);
    const page = doc.page;
    const savedMargins = {
      bottom: page.margins.bottom,
      top: page.margins.top,
      left: page.margins.left,
      right: page.margins.right,
    };
    page.margins.bottom = 0;
    page.margins.top = 0;
    page.margins.left = 0;
    page.margins.right = 0;

    const w = page.width;
    const h = page.height;

    doc.save();
    doc.fillColor("#888888");
    doc.opacity(0.08);
    doc.translate(w / 2, h / 2);
    doc.rotate(-32);
    doc.font("Helvetica-Bold").fontSize(32);
    doc.text(TRIAL_REPORT_WATERMARK, -300, -18, {
      width: 600,
      align: "center",
      lineBreak: false,
    });
    doc.restore();

    doc.fillColor("#6a6a6a");
    doc.font("Helvetica").fontSize(8);
    if (typeof pageNumberText === "function") {
      doc.text(pageNumberText(i, pageCount), 40, h - 40, {
        width: w - 80,
        align: "center",
        lineBreak: false,
      });
    }
    doc.text(TRIAL_REPORT_FOOTER, 40, h - 24, {
      width: w - 80,
      align: "center",
      lineBreak: false,
    });
    doc.fillColor("#000000");

    page.margins.bottom = savedMargins.bottom;
    page.margins.top = savedMargins.top;
    page.margins.left = savedMargins.left;
    page.margins.right = savedMargins.right;
  }
}

async function ensureUserReportStampSchema() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS "UserReportStamp" (
      "UserStampId" integer GENERATED BY DEFAULT AS IDENTITY,
      "UserId" bigint NOT NULL,
      "DesignationId" bigint,
      "OfficeDescription" character varying,
      "Side" character varying(5) NOT NULL,
      CONSTRAINT "UserStampId" PRIMARY KEY ("UserStampId"),
      CONSTRAINT "UQ_UserReportStamp_User" UNIQUE ("UserId"),
      CONSTRAINT "FK_UserReportStamp_User"
        FOREIGN KEY ("UserId") REFERENCES "MasterUser" ("UserId"),
      CONSTRAINT "FK_UserReportStamp_Designation"
        FOREIGN KEY ("DesignationId") REFERENCES "MasterDesignation" ("DesignationId")
    )
  `);
  await pool.query(`
    ALTER TABLE "UserReportStamp" DROP COLUMN IF EXISTS "DesignationName"
  `);
  await pool.query(`
    ALTER TABLE "UserReportStamp" DROP COLUMN IF EXISTS "OfficeId"
  `);
  await pool.query(`
    ALTER TABLE "UserReportStamp"
      ADD COLUMN IF NOT EXISTS "UserStampId" integer GENERATED BY DEFAULT AS IDENTITY
  `);
  await pool.query(`
    ALTER TABLE "UserReportStamp"
      ALTER COLUMN "UserId" TYPE bigint
  `);
  await pool.query(`
    DO $$
    BEGIN
      IF EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'UserReportStamp_pkey'
          AND conrelid = '"UserReportStamp"'::regclass
      ) THEN
        ALTER TABLE "UserReportStamp" DROP CONSTRAINT "UserReportStamp_pkey";
      END IF;
      IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'UserStampId'
          AND conrelid = '"UserReportStamp"'::regclass
      ) THEN
        ALTER TABLE "UserReportStamp"
          ADD CONSTRAINT "UserStampId" PRIMARY KEY ("UserStampId");
      END IF;
      IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'UQ_UserReportStamp_User'
      ) THEN
        ALTER TABLE "UserReportStamp"
          ADD CONSTRAINT "UQ_UserReportStamp_User" UNIQUE ("UserId");
      END IF;
      IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'FK_UserReportStamp_User'
      ) THEN
        ALTER TABLE "UserReportStamp"
          ADD CONSTRAINT "FK_UserReportStamp_User"
          FOREIGN KEY ("UserId") REFERENCES "MasterUser" ("UserId");
      END IF;
      IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'FK_UserReportStamp_Designation'
      ) THEN
        ALTER TABLE "UserReportStamp"
          ADD CONSTRAINT "FK_UserReportStamp_Designation"
          FOREIGN KEY ("DesignationId")
          REFERENCES "MasterDesignation" ("DesignationId");
      END IF;
    END $$;
  `);
}

async function loadReportStamp(userId) {
  const id = Number(userId);
  if (!id) return null;
  await ensureUserReportStampSchema();
  const result = await pool.query(
    `SELECT d."DesignationName", s."OfficeDescription", s."Side"
     FROM "UserReportStamp" s
     LEFT JOIN "MasterDesignation" d ON d."DesignationId" = s."DesignationId"
     WHERE s."UserId" = $1`,
    [id],
  );
  const row = result.rows[0];
  if (!row) return null;
  return {
    designationName: row.DesignationName || "",
    officeDescription: row.OfficeDescription || "",
    side: String(row.Side || "").toLowerCase() === "left" ? "left" : "right",
  };
}

function drawReportStamp(doc, stamp) {
  if (!stamp) return;
  const designationName = String(stamp.designationName || "").trim();
  const officeDescription = String(stamp.officeDescription || "").trim();
  if (!designationName && !officeDescription) return;

  const side = stamp.side === "left" ? "left" : "right";
  const left = doc.page.margins.left;
  const right = doc.page.width - doc.page.margins.right;
  const maxWidth = Math.max(right - left, 1);
  doc.font("Helvetica").fontSize(10);
  const officeWidth = officeDescription
    ? Math.min(doc.widthOfString(officeDescription), maxWidth)
    : 0;
  doc.font("Helvetica-Bold").fontSize(10);
  const designationWidth = designationName
    ? Math.min(doc.widthOfString(designationName), maxWidth)
    : 0;
  const blockWidth = Math.max(officeWidth, designationWidth, 1);
  const x = side === "left" ? left : right - blockWidth;
  // Existing space, plus one more line for the signature above the designation.
  doc.moveDown(2.4);
  if (doc.y > doc.page.height - doc.page.margins.bottom - 40) {
    doc.addPage();
  }
  const y = doc.y;
  doc.fillColor("#000000");
  doc.font("Helvetica-Bold").fontSize(10);
  if (designationName) {
    doc.text(designationName, x, y, { width: blockWidth, align: "center" });
  }
  doc.font("Helvetica").fontSize(10);
  if (officeDescription) {
    const officeY = designationName ? y + 14 : y;
    doc.text(officeDescription, x, officeY, {
      width: blockWidth,
      align: "center",
    });
  }
}

async function applyReportClose(doc, userId, brandingOptions) {
  drawReportStamp(doc, await loadReportStamp(userId));
  applyTrialReportBranding(doc, brandingOptions);
}

/**
 * WorkAbstract historically keyed "ProjectId" to MasterProject.
 * Estimation now selects MasterWork, so we add "WorkId" -> MasterWork and
 * stop forcing ProjectId as the work key (avoids FK failures + ID collisions).
 */
async function ensureWorkAbstractSchema() {
  await pool.query(`
    ALTER TABLE "WorkAbstract"
      DROP CONSTRAINT IF EXISTS "FK_WorkAbstract_Project"
  `);
  await pool.query(`
    ALTER TABLE "WorkAbstract"
      ALTER COLUMN "ProjectId" DROP NOT NULL
  `);
  await pool.query(`
    ALTER TABLE "WorkAbstract"
      ADD COLUMN IF NOT EXISTS "WorkId" integer
  `);
  await pool.query(`
    ALTER TABLE "WorkAbstract"
      ADD COLUMN IF NOT EXISTS "IsRA" boolean NOT NULL DEFAULT false
  `);
  await pool.query(`
    ALTER TABLE "WorkAbstract"
      ADD COLUMN IF NOT EXISTS "RateString" character varying
  `);
  await pool.query(`
    ALTER TABLE "WorkAbstract"
      ALTER COLUMN "RateString" TYPE text
  `);
  await pool.query(`
    ALTER TABLE "WorkAbstract"
      ADD COLUMN IF NOT EXISTS "FinalRate" numeric
  `);
  await pool.query(`
    ALTER TABLE "WorkAbstract"
      ADD COLUMN IF NOT EXISTS "Comment" character varying
  `);
  await pool.query(`
    ALTER TABLE "WorkAbstract"
      ADD COLUMN IF NOT EXISTS "GroupId" integer
  `);
  await pool.query(`
    ALTER TABLE "WorkAbstract"
      ADD COLUMN IF NOT EXISTS "Quantity" double precision
  `);
  await pool.query(`
    DO $$
    BEGIN
      IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'FK_WorkAbstract_Work'
      ) THEN
        ALTER TABLE "WorkAbstract"
          ADD CONSTRAINT "FK_WorkAbstract_Work"
          FOREIGN KEY ("WorkId") REFERENCES "MasterWork"("MasterWorkId");
      END IF;
    END $$;
  `);
  // Do not auto-migrate ProjectId -> WorkId: MasterWorkId can collide with
  // historical MasterProject ids, which would mix old project abstracts into
  // the Estimation Checked Items List.
  console.log(
    "WorkAbstract schema ensured (WorkId, IsRA, RateString, FinalRate, Comment).",
  );
}

/** Ensure MasterWork.CreationDate exists for Work Master. */
async function ensureMasterWorkCreationDate() {
  await pool.query(`
    ALTER TABLE "MasterWork"
      ADD COLUMN IF NOT EXISTS "CreationDate" date
  `);
  console.log("MasterWork CreationDate ensured.");
}

/** Renumber WorkAbstract.Sequence per Work + SubWork (1, 2, 3…). */
async function renumberWorkAbstractSequences(workId, subWorkId, client = pool) {
  await client.query(
    `
    WITH ranked AS (
      SELECT "WorkAbstractId",
             ROW_NUMBER() OVER (
               ORDER BY COALESCE("Sequence", 999999), "WorkAbstractId"
             ) AS rn
      FROM "WorkAbstract"
      WHERE "WorkId" = $1 AND "SubWorkId" = $2
    )
    UPDATE "WorkAbstract" wa
    SET "Sequence" = ranked.rn
    FROM ranked
    WHERE wa."WorkAbstractId" = ranked."WorkAbstractId"
    `,
    [workId, subWorkId],
  );
}

/** Backfill / repair WorkAbstract sequences SubWork-wise. */
async function ensureWorkAbstractSequence() {
  // Repair groups that have nulls or duplicate Sequence within WorkId+SubWorkId
  await pool.query(`
    WITH problem_groups AS (
      SELECT "WorkId", "SubWorkId"
      FROM "WorkAbstract"
      WHERE "WorkId" IS NOT NULL
      GROUP BY "WorkId", "SubWorkId"
      HAVING COUNT(*) FILTER (WHERE "Sequence" IS NULL) > 0
          OR COUNT(*) <> COUNT(DISTINCT "Sequence")
    ),
    ranked AS (
      SELECT wa."WorkAbstractId",
             ROW_NUMBER() OVER (
               PARTITION BY wa."WorkId", wa."SubWorkId"
               ORDER BY COALESCE(wa."Sequence", 999999), wa."WorkAbstractId"
             ) AS rn
      FROM "WorkAbstract" wa
      INNER JOIN problem_groups pg
        ON pg."WorkId" = wa."WorkId"
       AND pg."SubWorkId" = wa."SubWorkId"
    )
    UPDATE "WorkAbstract" wa
    SET "Sequence" = ranked.rn
    FROM ranked
    WHERE wa."WorkAbstractId" = ranked."WorkAbstractId"
  `);
  console.log("WorkAbstract Sequence ensured (SubWork-wise).");
}


const RA_COMPONENT_TYPE_MATERIAL = "Ma";
const RA_COMPONENT_TYPE_LABOUR = "La";
const RA_COMPONENT_TYPE_MACHINERY = "Mc";
const RA_COMPONENT_TYPE_ITEM = "It";
const RA_COMPONENT_DESC_MAX = 100;

async function ensureRAComponentYearIdNullable() {
  await pool.query(`
    ALTER TABLE public."MasterRAComponent"
      ALTER COLUMN "YearId" DROP NOT NULL
  `);
}

async function ensureQuantityColumnScale3(tableName, columnName) {
  const current = await pool.query(
    `SELECT data_type, numeric_scale
     FROM information_schema.columns
     WHERE table_schema = 'public'
       AND table_name = $1
       AND column_name = $2`,
    [tableName, columnName],
  );
  const column = current.rows[0];
  if (!column) return;
  if (column.data_type === "numeric" && Number(column.numeric_scale) === 3) {
    return;
  }
  await pool.query(
    `ALTER TABLE public."${tableName}"
       ALTER COLUMN "${columnName}" TYPE numeric(18,3)
       USING ROUND("${columnName}"::numeric, 3)`,
  );
  console.log(`${tableName}.${columnName} set to 3 decimal places.`);
}

async function ensureRAComponentTypeItem() {
  await pool.query(`
    ALTER TABLE public."MasterRAComponent"
      DROP CONSTRAINT IF EXISTS "MasterRAComponent_ComponentType_check"
  `);
  await pool.query(`
    ALTER TABLE public."MasterRAComponent"
      ADD CONSTRAINT "MasterRAComponent_ComponentType_check"
      CHECK ("ComponentType" IN ('Ma', 'La', 'Mc', 'Le', 'Ot', 'It'))
  `);
  console.log("MasterRAComponent ComponentType It ensured.");
}

async function ensureRAComponentIdSequence() {
  const seqRes = await pool.query(`
    SELECT pg_get_serial_sequence('"MasterRAComponent"', 'RAComponentId') AS seq
  `);
  const seq = seqRes.rows[0]?.seq;
  if (!seq) return;
  const maxRes = await pool.query(
    `SELECT COALESCE(MAX("RAComponentId"), 0)::bigint AS max
     FROM "MasterRAComponent"`,
  );
  await pool.query(
    `SELECT setval($1::regclass, GREATEST($2::bigint, 1), true)`,
    [seq, maxRes.rows[0].max],
  );
}

/** Ensure WorkMeasurement.Sequence is populated per item (starts at 1). */
async function ensureWorkMeasurementSequence() {
  await pool.query(`
    ALTER TABLE "WorkMeasurement"
      ADD COLUMN IF NOT EXISTS "Sequence" integer
  `);

  // Backfill nulls
  await pool.query(`
    WITH ranked AS (
      SELECT "MeasurementId",
             ROW_NUMBER() OVER (
               PARTITION BY "WorkAbstractId"
               ORDER BY COALESCE("Sequence", 999999), "MeasurementId"
             ) AS rn
      FROM "WorkMeasurement"
      WHERE "WorkAbstractId" IN (
        SELECT DISTINCT "WorkAbstractId"
        FROM "WorkMeasurement"
        WHERE "Sequence" IS NULL
      )
    )
    UPDATE "WorkMeasurement" wm
    SET "Sequence" = ranked.rn
    FROM ranked
    WHERE wm."MeasurementId" = ranked."MeasurementId"
      AND wm."Sequence" IS NULL
  `);

  // Fix duplicate Sequence values within the same item (e.g. parallel inserts)
  await pool.query(`
    WITH dups AS (
      SELECT "WorkAbstractId"
      FROM "WorkMeasurement"
      GROUP BY "WorkAbstractId", "Sequence"
      HAVING COUNT(*) > 1
    ),
    ranked AS (
      SELECT wm."MeasurementId",
             ROW_NUMBER() OVER (
               PARTITION BY wm."WorkAbstractId"
               ORDER BY wm."MeasurementId"
             ) AS rn
      FROM "WorkMeasurement" wm
      INNER JOIN dups d ON d."WorkAbstractId" = wm."WorkAbstractId"
    )
    UPDATE "WorkMeasurement" wm
    SET "Sequence" = ranked.rn
    FROM ranked
    WHERE wm."MeasurementId" = ranked."MeasurementId"
  `);

  console.log("WorkMeasurement Sequence ensured.");
}

/**
 * Description-only rows store NULL for No/L/B/H and Quantity.
 * Drop NOT NULL on those columns if present.
 */
async function ensureWorkMeasurementNullableQuantity() {
  const columns = ["Quantity", "Number", "Length", "Breadth", "Height"];
  for (const col of columns) {
    await pool.query(
      `ALTER TABLE "WorkMeasurement" ALTER COLUMN "${col}" DROP NOT NULL`,
    ).catch(() => {
      // Column already nullable or missing — ignore
    });
  }
  console.log("WorkMeasurement nullable Quantity/dims ensured.");
}

function parseMeasurementGroupId(value) {
  if (value === null || value === undefined || value === "") return null;
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : null;
}

/** WorkMeasurement.GroupId links a row to WorkMeasurementGroup.GroupId. */
async function ensureWorkMeasurementGroupId() {
  await pool.query(`
    ALTER TABLE "WorkMeasurement"
      ADD COLUMN IF NOT EXISTS "GroupId" integer
  `);
  try {
    await pool.query(`
      ALTER TABLE "WorkMeasurement"
        ADD CONSTRAINT "FK_WorkMeasurement_Group"
        FOREIGN KEY ("GroupId")
        REFERENCES public."MasterMeasurementGroup" ("GroupId")
    `);
  } catch (error) {
    if (error.code !== "42710") {
      console.warn("WorkMeasurement GroupId FK:", error.message);
    }
  }
  console.log("WorkMeasurement GroupId ensured.");
}

async function renumberWorkMeasurementSequences(workAbstractId, client = pool) {
  await client.query(
    `
    WITH ranked AS (
      SELECT "MeasurementId",
             ROW_NUMBER() OVER (
               ORDER BY COALESCE("Sequence", 999999), "MeasurementId"
             ) AS rn
      FROM "WorkMeasurement"
      WHERE "WorkAbstractId" = $1
    )
    UPDATE "WorkMeasurement" wm
    SET "Sequence" = ranked.rn
    FROM ranked
    WHERE wm."MeasurementId" = ranked."MeasurementId"
    `,
    [workAbstractId],
  );
}

// const client = await pool.connect();

// ? new Pool({
//     connectionString,
//     ssl: useSsl ? { rejectUnauthorized: false } : false
//   })
// : new Pool({
//     host: process.env.DB_HOST || "localhost",
//     port: Number(process.env.DB_PORT || 5432),
//     database: process.env.DB_NAME || "01_WERMS",
//     user: process.env.DB_USER || "postgres",
//     password: process.env.DB_PASSWORD || "",
//     ssl: useSsl ? { rejectUnauthorized: false } : false
//   });

// pool.on("error", (err) => {
//   console.error("Unexpected database pool error", err);
// });

app.get("/", async (_req, res) => {
  res.json({ message: "Welcome to Estimate Project Server." });
});

app.get("/health", async (_req, res) => {
  try {
    const result = await pool.query("SELECT 1");
    res.json({ ok: true, message: "API and DB are reachable." });
  } catch (error) {
    console.error(error);
    res.status(500).json({ ok: false, message: error.message });
  }
});

app.get("/api/ssr-regions", async (_req, res) => {
  try {
    const result = await pool.query(
      `SELECT "SSRRegionId", "SSRRegionName", "SSRRegionShortName", "DOrder", "DOrder1", "Remarks", "MarkForDeletion"
       FROM "MasterSSRRegion"
       ORDER BY "DOrder" ASC NULLS LAST, "SSRRegionName" ASC`,
    );
    res.json(result.rows);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: error.message });
  }
});

/**
 * Estimation "Select Region" list:
 * - Normal regions: all except SSRRegionId 3 and 4
 * - Region 3: only if MasterItem has RegionId=3 created by a user in session OrganizationId
 * - Region 4: only if MasterItem has RegionId=4 created by session UserId
 */
app.get("/api/estimation-regions", async (req, res) => {
  const userId = Number(req.query.userId);
  if (!userId) {
    return res.status(400).json({ message: "userId is required." });
  }

  const REGION_ORG_NON_SSR = 3;
  const REGION_USER_NON_SSR = 4;

  try {
    await ensureMasterItemUserId();

    const userResult = await pool.query(
      `SELECT u."UserId", u."OrganizationId"
       FROM "MasterUser" u
       WHERE u."UserId" = $1
         AND COALESCE(u."MarkForDeletion", false) = false`,
      [userId],
    );
    const actor = userResult.rows[0];
    if (!actor) {
      return res.status(403).json({ message: "User not found or inactive." });
    }

    const orgId = Number(actor.OrganizationId) || null;
    const includeRegionIds = [];

    // Always list normal regions (everything except 3 and 4)
    const normal = await pool.query(
      `SELECT "SSRRegionId", "SSRRegionName", "SSRRegionShortName", "DOrder", "DOrder1", "Remarks"
       FROM "MasterSSRRegion"
       WHERE "SSRRegionId" NOT IN ($1, $2)
         AND COALESCE("MarkForDeletion", false) = false
       ORDER BY "DOrder" ASC NULLS LAST, "SSRRegionName" ASC`,
      [REGION_ORG_NON_SSR, REGION_USER_NON_SSR],
    );

    // Conditional Region 3 — org-scoped NON SSR items
    if (orgId) {
      const region3 = await pool.query(
        `SELECT EXISTS (
           SELECT 1
           FROM "MasterItem" i
           INNER JOIN "MasterUser" creator ON creator."UserId" = i."UserId"
           WHERE i."RegionId" = $1
             AND creator."OrganizationId" = $2
         ) AS "HasItems"`,
        [REGION_ORG_NON_SSR, orgId],
      );
      if (region3.rows[0]?.HasItems === true) {
        includeRegionIds.push(REGION_ORG_NON_SSR);
      }
    }

    // Conditional Region 4 — user-scoped NON SSR items
    const region4 = await pool.query(
      `SELECT EXISTS (
         SELECT 1
         FROM "MasterItem" i
         WHERE i."RegionId" = $1
           AND i."UserId" = $2
       ) AS "HasItems"`,
      [REGION_USER_NON_SSR, userId],
    );
    if (region4.rows[0]?.HasItems === true) {
      includeRegionIds.push(REGION_USER_NON_SSR);
    }

    let conditional = [];
    if (includeRegionIds.length) {
      const condResult = await pool.query(
        `SELECT "SSRRegionId", "SSRRegionName", "SSRRegionShortName", "DOrder", "DOrder1", "Remarks"
         FROM "MasterSSRRegion"
         WHERE "SSRRegionId" = ANY($1::int[])
           AND COALESCE("MarkForDeletion", false) = false
         ORDER BY "DOrder" ASC NULLS LAST, "SSRRegionName" ASC`,
        [includeRegionIds],
      );
      conditional = condResult.rows;
    }

    const byId = new Map();
    for (const row of [...normal.rows, ...conditional]) {
      byId.set(Number(row.SSRRegionId), row);
    }
    const merged = Array.from(byId.values()).sort((a, b) => {
      const ao =
        a.DOrder === null || a.DOrder === undefined
          ? Number.POSITIVE_INFINITY
          : Number(a.DOrder);
      const bo =
        b.DOrder === null || b.DOrder === undefined
          ? Number.POSITIVE_INFINITY
          : Number(b.DOrder);
      if (ao !== bo) return ao - bo;
      return String(a.SSRRegionName || "").localeCompare(
        String(b.SSRRegionName || ""),
      );
    });

    return res.json({
      data: merged,
      meta: {
        userId,
        organizationId: orgId,
        includedConditionalRegionIds: includeRegionIds,
      },
    });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ message: error.message });
  }
});

app.get("/api/ra-component-regions", async (req, res) => {
  try {
    const access = await resolveRaComponentAccess(req.query.userId);
    if (access.error) {
      return res
        .status(access.error.status)
        .json({ message: access.error.message });
    }

    const params = [];
    let where = `WHERE COALESCE("MarkForDeletion", false) = false`;
    if (access.scope === "category3") {
      params.push(RA_COMPONENT_CATEGORY3_REGION_ID);
      where += ` AND "SSRRegionId" = $1`;
    } else if (access.scope === "orgadmin") {
      params.push(RA_COMPONENT_ORG_ADMIN_REGION_ID);
      where += ` AND "SSRRegionId" = $1`;
    }

    const result = await pool.query(
      `SELECT "SSRRegionId", "SSRRegionName", "SSRRegionShortName",
              "DOrder", "DOrder1", "Remarks"
       FROM "MasterSSRRegion"
       ${where}
       ORDER BY "DOrder" ASC NULLS LAST, "SSRRegionName" ASC`,
      params,
    );
    return res.json({ data: result.rows, scope: access.scope });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ message: error.message });
  }
});

app.post("/api/ssr-regions", async (req, res) => {
  const { SSRRegionName, SSRRegionShortName, DOrder, DOrder1, Remarks, MarkForDeletion } =
    req.body;

  if (!SSRRegionName || !SSRRegionShortName) {
    return res.status(400).json({
      message: "SSRRegionName and SSRRegionShortName are required.",
    });
  }

  try {
    const result = await pool.query(
      `INSERT INTO "MasterSSRRegion"
       ("SSRRegionName", "SSRRegionShortName", "DOrder", "DOrder1", "Remarks", "MarkForDeletion")
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING "SSRRegionId", "SSRRegionName", "SSRRegionShortName", "DOrder", "DOrder1", "Remarks", "MarkForDeletion"`,
      [
        SSRRegionName.trim(),
        SSRRegionShortName.trim(),
        DOrder === "" || DOrder === null ? null : Number(DOrder),
        DOrder1 === "" || DOrder1 === null ? null : Number(DOrder1),
        Remarks ? Remarks.trim() : null,
        Boolean(MarkForDeletion),
      ],
    );

    return res.status(201).json(result.rows[0]);
  } catch (error) {
    console.error(error);
    return res.status(500).json({ message: error.message });
  }
});

app.get("/api/ssr-categories/:regionId", async (req, res) => {
  const { regionId } = req.params;

  try {
    const result = await pool.query(
      `SELECT "SSRCategoryId", "SSRRegionId", "SSRCategoryName", "SSRCategoryShortName"
       FROM "MasterSSRCategory"
       WHERE "SSRRegionId" = $1
       ORDER BY "DOrder" ASC NULLS LAST, "SSRCategoryName" ASC`,
      [regionId],
    );
    return res.status(200).json(result.rows);
  } catch (err) {
    console.error(err);
    return res.status(500).json({ message: err.message });
  }
});

app.get("/api/ssr-sub-categories", async (_req, res) => {
  try {
    const result = await pool.query(
      `SELECT sc."SSRSubCategoryId", sc."SSRCategoryId",
              c."SSRCategoryName", c."SSRCategoryShortName", c."SSRRegionId",
              r."SSRRegionName", r."SSRRegionShortName",
              sc."SSRSubCategoryName", sc."SSRSubCategoryShortName",
              sc."DOrder", sc."DOrder1", sc."Remarks", sc."MarkForDeletion"
       FROM "MasterSSRSubCategory" sc
       INNER JOIN "MasterSSRCategory" c ON c."SSRCategoryId" = sc."SSRCategoryId"
       INNER JOIN "MasterSSRRegion" r ON r."SSRRegionId" = c."SSRRegionId"
       ORDER BY sc."DOrder" ASC NULLS LAST, sc."SSRSubCategoryName" ASC`,
    );
    return res.json(result.rows);
  } catch (error) {
    console.error(error);
    return res.status(500).json({ message: error.message });
  }
});

app.get("/api/ssr-sub-categories/:categoryId", async (req, res) => {
  const { categoryId } = req.params;
  console.log("Category ID: ", categoryId);
  try {
    const result = await pool.query(
      `SELECT "SSRSubCategoryId", "SSRSubCategoryName", "SSRSubCategoryShortName"
       FROM "MasterSSRSubCategory"
       WHERE "SSRCategoryId" = $1
       ORDER BY "DOrder";`,
      [categoryId],
    );
    return res.status(200).send({ data: result.rows });
  } catch (err) {
    console.error(err);
  }
});

app.post("/api/ssr-sub-categories", async (req, res) => {
  const {
    SSRCategoryId,
    SSRSubCategoryName,
    SSRSubCategoryShortName,
    DOrder,
    DOrder1,
    Remarks,
    MarkForDeletion,
  } = req.body;

  if (!SSRCategoryId || !SSRSubCategoryName || !SSRSubCategoryShortName) {
    return res.status(400).json({
      message:
        "SSRCategoryId, SSRSubCategoryName and SSRSubCategoryShortName are required.",
    });
  }

  try {
    const result = await pool.query(
      `INSERT INTO "MasterSSRSubCategory"
       ("SSRCategoryId", "SSRSubCategoryName", "SSRSubCategoryShortName", "DOrder", "DOrder1", "Remarks", "MarkForDeletion")
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING "SSRSubCategoryId", "SSRCategoryId", "SSRSubCategoryName", "SSRSubCategoryShortName",
                 "DOrder", "DOrder1", "Remarks", "MarkForDeletion"`,
      [
        Number(SSRCategoryId),
        SSRSubCategoryName.trim(),
        SSRSubCategoryShortName.trim(),
        DOrder === "" || DOrder === null || DOrder === undefined
          ? null
          : Number(DOrder),
        DOrder1 === "" || DOrder1 === null || DOrder1 === undefined
          ? null
          : Number(DOrder1),
        Remarks ? Remarks.trim() : null,
        Boolean(MarkForDeletion),
      ],
    );
    return res.status(201).json(result.rows[0]);
  } catch (error) {
    console.error(error);
    return res.status(500).json({ message: error.message });
  }
});

app.put("/api/ssr-sub-categories/:id", async (req, res) => {
  const { id } = req.params;
  const {
    SSRCategoryId,
    SSRSubCategoryName,
    SSRSubCategoryShortName,
    DOrder,
    DOrder1,
    Remarks,
    MarkForDeletion,
  } = req.body;

  if (!SSRCategoryId || !SSRSubCategoryName || !SSRSubCategoryShortName) {
    return res.status(400).json({
      message:
        "SSRCategoryId, SSRSubCategoryName and SSRSubCategoryShortName are required.",
    });
  }

  try {
    const result = await pool.query(
      `UPDATE "MasterSSRSubCategory"
       SET "SSRCategoryId" = $1,
           "SSRSubCategoryName" = $2,
           "SSRSubCategoryShortName" = $3,
           "DOrder" = $4,
           "DOrder1" = $5,
           "Remarks" = $6,
           "MarkForDeletion" = $7
       WHERE "SSRSubCategoryId" = $8
       RETURNING "SSRSubCategoryId", "SSRCategoryId", "SSRSubCategoryName", "SSRSubCategoryShortName",
                 "DOrder", "DOrder1", "Remarks", "MarkForDeletion"`,
      [
        Number(SSRCategoryId),
        SSRSubCategoryName.trim(),
        SSRSubCategoryShortName.trim(),
        DOrder === "" || DOrder === null || DOrder === undefined
          ? null
          : Number(DOrder),
        DOrder1 === "" || DOrder1 === null || DOrder1 === undefined
          ? null
          : Number(DOrder1),
        Remarks ? Remarks.trim() : null,
        Boolean(MarkForDeletion),
        Number(id),
      ],
    );

    if (!result.rows[0]) {
      return res.status(404).json({ message: "Subcategory not found." });
    }

    return res.json(result.rows[0]);
  } catch (error) {
    console.error(error);
    return res.status(500).json({ message: error.message });
  }
});

app.get("/api/master-years", async (req, res) => {
  const { regionId } = req.query;
  try {
    if (regionId !== undefined && regionId !== null && String(regionId).trim() !== "") {
      const result = await pool.query(
        `SELECT DISTINCT y."YearId", y."Year", y."DOrder", y."DOrder1", y."Remarks"
         FROM "MasterYear" y
         INNER JOIN "MasterItem" i ON i."SSRYearId" = y."YearId"
         WHERE i."RegionId" = $1
         ORDER BY y."DOrder" ASC NULLS LAST, y."Year" ASC`,
        [Number(regionId)],
      );
      return res.json(result.rows);
    }

    const result = await pool.query(
      `SELECT "YearId", "Year", "DOrder", "DOrder1", "Remarks"
       FROM "MasterYear"
       ORDER BY "DOrder" ASC NULLS LAST, "Year" ASC`,
    );
    return res.json(result.rows);
  } catch (error) {
    console.error(error);
    return res.status(500).json({ message: error.message });
  }
});

app.get("/api/ssr-items-load", async (req, res) => {
  const { regionId, categoryId, subCategoryId, ssrYearId, search, userId } = req.query;
  console.log("Region Id: ", regionId);
  console.log("Category Id: ", categoryId);
  console.log("Sub Category Id: ", subCategoryId);
  console.log("SSR Year Id: ", ssrYearId);
  console.log("Search: ", search);

  if (!regionId) {
    return res.status(400).json({
      message: "regionId is required.",
    });
  }

  try {
    const params = [regionId];
    let query = `
      SELECT
        i."ItemId",
        i."ItemNumber",
        i."ItemCode",
        i."ItemDescription",
        i."CompletedRate",
        i."UnitId",
        i."SSRYearId",
        i."CategoryId",
        i."SubCategoryId",
        u."UnitShortName"
      FROM "MasterItem" i
      LEFT JOIN "MasterUnit" u ON u."UnitId" = i."UnitId"
      LEFT JOIN "MasterSSRCategory" c ON c."SSRCategoryId" = i."CategoryId"
      LEFT JOIN "MasterSSRSubCategory" sc ON sc."SSRSubCategoryId" = i."SubCategoryId"
      WHERE i."RegionId" = $1`;

    if (categoryId !== undefined && categoryId !== null && String(categoryId).trim() !== "") {
      params.push(categoryId);
      query += ` AND i."CategoryId" = $${params.length}`;
    }

    if (ssrYearId !== undefined && ssrYearId !== null && String(ssrYearId).trim() !== "") {
      params.push(ssrYearId);
      query += ` AND i."SSRYearId" = $${params.length}`;
    }

    if (subCategoryId !== undefined && subCategoryId !== null && String(subCategoryId).trim() !== "") {
      params.push(subCategoryId);
      query += ` AND i."SubCategoryId" = $${params.length}`;
    }

    const searchText = String(search || "").trim();
    if (searchText) {
      const escaped = searchText.replace(/[\\%_]/g, "\\$&");
      params.push(`%${escaped}%`);
      query += ` AND (
        COALESCE(i."ItemCode", '') ILIKE $${params.length} ESCAPE '\\'
        OR i."ItemNumber" ILIKE $${params.length} ESCAPE '\\'
        OR COALESCE(i."ItemDescription", '') ILIKE $${params.length} ESCAPE '\\'
      )`;
    }

    if (
      String(req.query.raComponent || "") === "1" ||
      String(req.query.raComponent || "").toLowerCase() === "true"
    ) {
      const access = await resolveRaComponentAccess(userId);
      if (access.error) {
        return res
          .status(access.error.status)
          .json({ message: access.error.message });
      }
      const selectedRegion = Number(regionId);
      if (access.scope === "category3") {
        if (selectedRegion !== RA_COMPONENT_CATEGORY3_REGION_ID) {
          return res.status(403).json({
            message: "This SSR Region is not available for your user.",
          });
        }
        params.push(Number(access.actor.UserId));
        query += ` AND i."UserId" = $${params.length}`;
      } else if (access.scope === "orgadmin") {
        if (selectedRegion !== RA_COMPONENT_ORG_ADMIN_REGION_ID) {
          return res.status(403).json({
            message: "This SSR Region is not available for your user.",
          });
        }
        if (!access.orgCode) {
          return res.status(403).json({
            message: "Organization code was not found for your user.",
          });
        }
        params.push(access.orgCode);
        query += ` AND UPPER(BTRIM(split_part(COALESCE(i."ItemCode", ''), '-', 1))) = UPPER(BTRIM($${params.length}))`;
      }
    } else if (userId) {
      const auth = await requireItemMasterAccess(userId);
      if (!auth.error && auth.isOrgAdmin) {
        const selectedRegion = Number(regionId);
        const orgId = Number(auth.actor.OrganizationId);
        if (
          selectedRegion === ITEM_MASTER_ORG_ADMIN_REGION_ID &&
          Number.isFinite(orgId) &&
          orgId > 0
        ) {
          params.push(orgId);
          query += ` AND i."UserId" IN (
            SELECT mu."UserId" FROM "MasterUser" mu WHERE mu."OrganizationId" = $${params.length}
          )`;
        } else if (selectedRegion === ITEM_MASTER_INDV_USER_REGION_ID) {
          params.push(Number(auth.actor.UserId));
          query += ` AND i."UserId" = $${params.length}`;
        }
      }
    }

    if (String(req.query.listOrder || "") === "itemcode") {
      query += ` ORDER BY
        CASE WHEN COALESCE(i."ItemCode", '') = '' THEN 1 ELSE 0 END,
        regexp_replace(COALESCE(i."ItemCode", ''), '\\d+$', '') ASC,
        COALESCE(substring(i."ItemCode" from '(\\d+)$')::bigint, 0) ASC,
        i."ItemCode" ASC NULLS LAST,
        i."ItemId" ASC`;
    } else if (String(req.query.listOrder || "") === "component") {
      query += `
        ORDER BY c."DOrder" ASC NULLS LAST,
                 COALESCE(NULLIF(c."SSRCategoryShortName", ''), c."SSRCategoryName") ASC NULLS LAST,
                 sc."DOrder" ASC NULLS LAST,
                 COALESCE(NULLIF(sc."SSRSubCategoryShortName", ''), sc."SSRSubCategoryName") ASC NULLS LAST,
                 i."ItemCode" ASC NULLS LAST,
                 i."ItemId" ASC`;
    } else {
      // Numeric by each dot-separated part, so 4.2 comes before 4.10.
      // A letter suffix (4.1.10A) stays with that number, after the plain one.
      query += ` ORDER BY (
        SELECT COALESCE(array_agg(
          COALESCE(NULLIF(substring(part FROM '^[0-9]+'), '')::integer, 0)
          ORDER BY ord
        ), ARRAY[]::integer[])
        FROM unnest(string_to_array(COALESCE(i."ItemNumber", ''), '.'))
          WITH ORDINALITY AS segs(part, ord)
      ) ASC,
      (
        SELECT COALESCE(string_agg(
          lower(COALESCE(substring(part FROM '^[0-9]*([A-Za-z].*)$'), '')),
          '.' ORDER BY ord
        ), '')
        FROM unnest(string_to_array(COALESCE(i."ItemNumber", ''), '.'))
          WITH ORDINALITY AS segs(part, ord)
      ) ASC,
      i."ItemId" ASC`;
    }

    const result = await pool.query(query, params);
    return res.status(200).send({ data: result.rows });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ message: err.message });
  }
});

app.get("/api/ssr-item-master", async (req, res) => {
  const regionId = Number(req.query.regionId);
  const categoryId = Number(req.query.categoryId);
  const subCategoryId = Number(req.query.subCategoryId);
  const access = await requireSsrItemMasterAccess(req.query.userId);
  if (access.error) {
    return res.status(access.error.status).json({ message: access.error.message });
  }
  if (!regionId || !categoryId || !subCategoryId) {
    return res.status(400).json({
      message: "SSR Region, SSR Category, and SSR Sub Category are required.",
    });
  }
  try {
    const result = await pool.query(
      `SELECT i."ItemId", i."ItemNumber", i."ItemDescription",
              u."UnitShortName", i."CompletedRate", i."LabourRate"
       FROM "MasterItem" i
       LEFT JOIN "MasterUnit" u ON u."UnitId" = i."UnitId"
       WHERE i."RegionId" = $1
         AND i."CategoryId" = $2
         AND i."SubCategoryId" = $3
         AND COALESCE(i."MarkForDeletion", false) = false
       ORDER BY i."ItemNumber" ASC NULLS LAST, i."ItemId" ASC`,
      [regionId, categoryId, subCategoryId],
    );
    return res.json({ data: result.rows });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ message: error.message });
  }
});

app.put("/api/ssr-item-master", async (req, res) => {
  const { userId, rows } = req.body || {};
  const access = await requireSsrItemMasterAccess(userId);
  if (access.error) {
    return res.status(access.error.status).json({ message: access.error.message });
  }
  if (!Array.isArray(rows) || !rows.length) {
    return res.status(400).json({ message: "No items to update." });
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    let updated = 0;
    for (let i = 0; i < rows.length; i += 1) {
      const row = rows[i] || {};
      const itemId = Number(row.ItemId);
      if (!itemId) {
        throw Object.assign(new Error(`Row ${i + 1}: ItemId is required.`), {
          status: 400,
        });
      }
      const parseRate = (value, label) => {
        if (value === "" || value === null || value === undefined) return null;
        const n = Number(value);
        if (!Number.isFinite(n)) {
          throw Object.assign(new Error(`Row ${i + 1}: ${label} must be a number.`), {
            status: 400,
          });
        }
        return n;
      };
      const completedRate = parseRate(row.CompletedRate, "Completed Rate");
      const labourRate = parseRate(row.LabourRate, "Labour Rate");
      const result = await client.query(
        `UPDATE "MasterItem"
         SET "CompletedRate" = $1,
             "LabourRate" = $2
         WHERE "ItemId" = $3
           AND COALESCE("MarkForDeletion", false) = false
         RETURNING "ItemId"`,
        [completedRate, labourRate, itemId],
      );
      if (result.rows[0]) updated += 1;
    }
    await client.query("COMMIT");
    return res.json({
      message: `Updated ${updated} item(s).`,
      count: updated,
    });
  } catch (error) {
    try {
      await client.query("ROLLBACK");
    } catch (_) {
      /* ignore */
    }
    console.error(error);
    return res.status(error.status || 500).json({ message: error.message });
  } finally {
    client.release();
  }
});

app.get("/api/work-abstract-get", async (req, res) => {
  const { workId, subWorkId } = req.query;
  console.log("Work Id: ", workId);
  console.log("Sub Work Id: ", subWorkId);
  console.log("Get Checked Items Called");
  try {
    const result = await pool.query(
      `SELECT DISTINCT "ItemId" FROM "WorkAbstract"
       WHERE "WorkId" = $1 AND "SubWorkId" = $2
       ORDER BY "ItemId";`,
      [workId, subWorkId],
    );
    console.log(result);
    console.log("Checked Items: ", result.rows);
    return res.status(200).send({ data: result.rows });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ message: err.message });
  }
});

app.put("/api/ssr-regions/:id", async (req, res) => {
  const { id } = req.params;
  const { SSRRegionName, SSRRegionShortName, DOrder, DOrder1, Remarks, MarkForDeletion } =
    req.body;

  if (!SSRRegionName || !SSRRegionShortName) {
    return res.status(400).json({
      message: "SSRRegionName and SSRRegionShortName are required.",
    });
  }

  try {
    const result = await pool.query(
      `UPDATE "MasterSSRRegion"
       SET "SSRRegionName" = $1,
           "SSRRegionShortName" = $2,
           "DOrder" = $3,
           "DOrder1" = $4,
           "Remarks" = $5,
           "MarkForDeletion" = $6
       WHERE "SSRRegionId" = $7
       RETURNING "SSRRegionId", "SSRRegionName", "SSRRegionShortName", "DOrder", "DOrder1", "Remarks", "MarkForDeletion"`,
      [
        SSRRegionName.trim(),
        SSRRegionShortName.trim(),
        DOrder === "" || DOrder === null ? null : Number(DOrder),
        DOrder1 === "" || DOrder1 === null ? null : Number(DOrder1),
        Remarks ? Remarks.trim() : null,
        Boolean(MarkForDeletion),
        Number(id),
      ],
    );

    if (!result.rows[0]) {
      return res.status(404).json({ message: "Region not found." });
    }

    return res.json(result.rows[0]);
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
});

app.get("/api/ssr-categories", async (_req, res) => {
  try {
    const result = await pool.query(
      `SELECT c."SSRCategoryId", c."SSRRegionId", r."SSRRegionName", r."SSRRegionShortName",
              c."SSRCategoryName", c."SSRCategoryShortName", c."DOrder", c."DOrder1", c."Remarks"
       FROM "MasterSSRCategory" c
       INNER JOIN "MasterSSRRegion" r ON r."SSRRegionId" = c."SSRRegionId"
       ORDER BY c."DOrder" ASC NULLS LAST, c."SSRCategoryName" ASC`,
    );
    return res.json(result.rows);
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
});

app.get("/api/load-projects", async (req, res) => {
  const { org_id } = req.query;
  console.log("Projects Load Called.");
  console.log("Org Id Passed: ", org_id);
  try {
    const params = [];
    let whereClause = "";
    if (org_id) {
      params.push(org_id);
      whereClause = `WHERE p."OrganizationID" = $1`;
    }

    const result = await pool.query(
      `SELECT p."ProjectId", p."ProjectName", p."ProjectCode", p."OrganizationID",
              o."OrgName", o."OrgCode",
              p."ClientName", p."ClientAddress", p."ClientContactInfo",
              p."DOrder", p."Remarks", p."ArchAssigned", p."EngrAssigned",
              p."MarkForDeletion"
       FROM "MasterProject" p
       LEFT JOIN "MasterOrganization" o ON o."OrganizationId" = p."OrganizationID"
       ${whereClause}
       ORDER BY COALESCE(p."DOrder", 999999), o."OrgName" NULLS LAST, p."ProjectCode"`,
      params,
    );
    return res.status(200).send({ data: result.rows });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ message: err.message });
  }
});

app.get("/api/org-users", async (req, res) => {
  const organizationId = Number(req.query.organizationId || req.query.org_id);
  const orgCode = String(req.query.orgCode || "").trim();
  if (!organizationId && !orgCode) {
    return res
      .status(400)
      .json({ message: "organizationId query parameter is required." });
  }

  try {
    const result = orgCode
      ? await pool.query(
          `SELECT u."UserId", u."UserName", u."UserLoginName"
           FROM "MasterUser" u
           INNER JOIN "MasterOrganization" o
             ON o."OrganizationId" = u."OrganizationId"
           WHERE UPPER(BTRIM(o."OrgCode")) = UPPER(BTRIM($1))
             AND COALESCE(u."MarkForDeletion", false) = false
           ORDER BY u."UserName"`,
          [orgCode],
        )
      : await pool.query(
          `SELECT "UserId", "UserName", "UserLoginName"
           FROM "MasterUser"
           WHERE "OrganizationId" = $1
             AND COALESCE("MarkForDeletion", false) = false
           ORDER BY "UserName"`,
          [organizationId],
        );
    return res.json(result.rows);
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
});

app.get("/api/countries", async (_req, res) => {
  try {
    const result = await pool.query(
      `SELECT "CountryId", "CountryName"
       FROM "MasterCountry"
       WHERE COALESCE("MarkForDeletion", false) = false
       ORDER BY COALESCE("DOrder", 999999), "CountryName"`,
    );
    return res.json(result.rows);
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
});

app.get("/api/states", async (req, res) => {
  const countryId = Number(req.query.countryId);
  if (!countryId) {
    return res
      .status(400)
      .json({ message: "countryId query parameter is required." });
  }

  try {
    const result = await pool.query(
      `SELECT "StateId", "CountryId", "StateName"
       FROM "MasterState"
       WHERE "CountryId" = $1
         AND COALESCE("MarkForDeletion", false) = false
       ORDER BY COALESCE("DOrder", 999999), "StateName"`,
      [countryId],
    );
    return res.json(result.rows);
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
});

app.get("/api/districts", async (req, res) => {
  const stateId = Number(req.query.stateId);
  if (!stateId) {
    return res
      .status(400)
      .json({ message: "stateId query parameter is required." });
  }

  try {
    const result = await pool.query(
      `SELECT "DistrictId", "StateId", "DistrictName"
       FROM "MasterDistrict"
       WHERE "StateId" = $1
         AND COALESCE("MarkForDeletion", false) = false
       ORDER BY COALESCE("DOrder", 999999), "DistrictName"`,
      [stateId],
    );
    return res.json(result.rows);
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
});

app.get("/api/master-organizations", async (_req, res) => {
  try {
    const result = await pool.query(
      `SELECT o."OrganizationId", o."OrgCode", o."OrgName", o."OrgAddress",
              o."OrgCountryId", o."OrgStateId", o."OrgDistrictId",
              o."OrgPinZip", o."OrgEmail", o."OrgContact",
              o."OrgContactPerson", o."OrgConPerDesig",
              o."DOrder",
              COALESCE(o."IsActive", true) AS "IsActive",
              c."CountryName", s."StateName", d."DistrictName"
       FROM "MasterOrganization" o
       LEFT JOIN "MasterCountry" c ON c."CountryId" = o."OrgCountryId"
       LEFT JOIN "MasterState" s ON s."StateId" = o."OrgStateId"
       LEFT JOIN "MasterDistrict" d ON d."DistrictId" = o."OrgDistrictId"
       ORDER BY COALESCE(o."DOrder", 999999), o."OrgCode"`,
    );
    return res.json(result.rows);
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
});

app.post("/api/master-organizations", async (req, res) => {
  const {
    orgCode,
    orgName,
    orgAddress,
    orgCountryId,
    orgStateId,
    orgDistrictId,
    orgPinZip,
    orgEmail,
    orgContact,
    orgContactPerson,
    orgConPerDesig,
    dOrder,
    isActive,
  } = req.body || {};

  if (!orgCode || !String(orgCode).trim()) {
    return res.status(400).json({ message: "Organization code is required." });
  }

  try {
    const result = await pool.query(
      `INSERT INTO "MasterOrganization"
        ("OrgCode", "OrgName", "OrgAddress", "OrgCountryId", "OrgStateId",
         "OrgDistrictId", "OrgPinZip", "OrgEmail", "OrgContact",
         "OrgContactPerson", "OrgConPerDesig", "DOrder", "IsActive")
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)
       RETURNING "OrganizationId", "OrgCode", "OrgName", "OrgAddress",
                 "OrgCountryId", "OrgStateId", "OrgDistrictId",
                 "OrgPinZip", "OrgEmail", "OrgContact",
                 "OrgContactPerson", "OrgConPerDesig",
                 "DOrder", "IsActive"`,
      [
        String(orgCode).trim(),
        orgName ? String(orgName).trim() : null,
        orgAddress ? String(orgAddress).trim() : null,
        orgCountryId ? Number(orgCountryId) : null,
        orgStateId ? Number(orgStateId) : null,
        orgDistrictId ? Number(orgDistrictId) : null,
        orgPinZip ? String(orgPinZip).trim() : null,
        orgEmail ? String(orgEmail).trim() : null,
        orgContact ? String(orgContact).trim() : null,
        orgContactPerson ? String(orgContactPerson).trim() : null,
        orgConPerDesig ? String(orgConPerDesig).trim() : null,
        dOrder === "" || dOrder === null || dOrder === undefined
          ? null
          : Number(dOrder),
        isActive === undefined || isActive === null ? true : Boolean(isActive),
      ],
    );
    return res.status(201).json({
      message: "Organization created successfully.",
      data: result.rows[0],
    });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
});

app.put("/api/master-organizations/:id", async (req, res) => {
  const organizationId = Number(req.params.id);
  if (!organizationId) {
    return res
      .status(400)
      .json({ message: "Valid organization id is required." });
  }

  const {
    orgCode,
    orgName,
    orgAddress,
    orgCountryId,
    orgStateId,
    orgDistrictId,
    orgPinZip,
    orgEmail,
    orgContact,
    orgContactPerson,
    orgConPerDesig,
    dOrder,
    isActive,
  } = req.body || {};

  if (!orgCode || !String(orgCode).trim()) {
    return res.status(400).json({ message: "Organization code is required." });
  }

  try {
    const result = await pool.query(
      `UPDATE "MasterOrganization"
       SET "OrgCode" = $1,
           "OrgName" = $2,
           "OrgAddress" = $3,
           "OrgCountryId" = $4,
           "OrgStateId" = $5,
           "OrgDistrictId" = $6,
           "OrgPinZip" = $7,
           "OrgEmail" = $8,
           "OrgContact" = $9,
           "OrgContactPerson" = $10,
           "OrgConPerDesig" = $11,
           "DOrder" = $12,
           "IsActive" = $13
       WHERE "OrganizationId" = $14
       RETURNING "OrganizationId", "OrgCode", "OrgName", "OrgAddress",
                 "OrgCountryId", "OrgStateId", "OrgDistrictId",
                 "OrgPinZip", "OrgEmail", "OrgContact",
                 "OrgContactPerson", "OrgConPerDesig",
                 "DOrder", "IsActive"`,
      [
        String(orgCode).trim(),
        orgName ? String(orgName).trim() : null,
        orgAddress ? String(orgAddress).trim() : null,
        orgCountryId ? Number(orgCountryId) : null,
        orgStateId ? Number(orgStateId) : null,
        orgDistrictId ? Number(orgDistrictId) : null,
        orgPinZip ? String(orgPinZip).trim() : null,
        orgEmail ? String(orgEmail).trim() : null,
        orgContact ? String(orgContact).trim() : null,
        orgContactPerson ? String(orgContactPerson).trim() : null,
        orgConPerDesig ? String(orgConPerDesig).trim() : null,
        dOrder === "" || dOrder === null || dOrder === undefined
          ? null
          : Number(dOrder),
        isActive === undefined || isActive === null ? true : Boolean(isActive),
        organizationId,
      ],
    );

    if (!result.rows[0]) {
      return res.status(404).json({ message: "Organization not found." });
    }

    return res.json({
      message: "Organization updated successfully.",
      data: result.rows[0],
    });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
});

app.get("/api/user-categories", async (req, res) => {
  const organizationId = Number(req.query.organizationId);
  if (!organizationId) {
    return res
      .status(400)
      .json({ message: "organizationId query parameter is required." });
  }

  try {
    const result = await pool.query(
      `SELECT "UserCategoryId", "UserCategoryName", "OrganizationId"
       FROM "MasterUserCategory"
       WHERE "OrganizationId" = $1
         AND COALESCE("MarkForDeletion", false) = false
       ORDER BY "UserCategoryName"`,
      [organizationId],
    );
    return res.json(result.rows);
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
});

app.get("/api/master-users", async (req, res) => {
  const organizationId = Number(req.query.organizationId);
  const hasOrgFilter = Boolean(organizationId);

  try {
    const result = await pool.query(
      `SELECT u."UserId", u."UserCategoryId", u."OrganizationId", u."DesignationId",
              u."UserLoginName", u."UserName", u."UserAddress",
              u."UserDateOfJoining", u."UserDateOfBirth", u."UserContact",
              u."UserEmail", u."MarkForDeletion", u."IsActive",
              u."DateOfRelieving", u."DOrder", u."Remarks",
              o."OrgCode", o."OrgName",
              d."DesignationName",
              uc."UserCategoryName"
       FROM "MasterUser" u
       INNER JOIN "MasterOrganization" o ON o."OrganizationId" = u."OrganizationId"
       LEFT JOIN "MasterDesignation" d ON d."DesignationId" = u."DesignationId"
       LEFT JOIN "MasterUserCategory" uc ON uc."UserCategoryId" = u."UserCategoryId"
       WHERE ($1::boolean = false OR u."OrganizationId" = $2)
       ORDER BY u."OrganizationId" ASC, u."UserId" ASC`,
      [hasOrgFilter, hasOrgFilter ? organizationId : null],
    );
    return res.json(result.rows);
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
});

app.post("/api/master-users", async (req, res) => {
  const {
    userCategoryId,
    organizationId,
    designationId,
    userLoginName,
    userName,
    userAddress,
    userDateOfJoining,
    userDateOfBirth,
    userContact,
    userEmail,
    userPWD,
    isActive,
    dateOfRelieving,
    dOrder,
    remarks,
    markForDeletion,
  } = req.body || {};

  if (!organizationId) {
    return res.status(400).json({ message: "Organization is required." });
  }
  if (!userCategoryId) {
    return res.status(400).json({ message: "User category is required." });
  }
  if (!designationId) {
    return res.status(400).json({ message: "Designation is required." });
  }
  if (!userLoginName || !String(userLoginName).trim()) {
    return res.status(400).json({ message: "User login name is required." });
  }
  if (!userName || !String(userName).trim()) {
    return res.status(400).json({ message: "User name is required." });
  }
  if (!userPWD || !String(userPWD).trim()) {
    return res.status(400).json({ message: "Password is required." });
  }

  try {
    const result = await pool.query(
      `INSERT INTO "MasterUser"
        ("UserCategoryId", "OrganizationId", "DesignationId", "UserLoginName",
         "UserName", "UserAddress", "UserDateOfJoining", "UserDateOfBirth",
         "UserContact", "UserEmail", "MarkForDeletion", "UserPWD", "IsActive",
         "DateOfRelieving", "DOrder", "Remarks")
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16)
       RETURNING "UserId", "UserCategoryId", "OrganizationId", "DesignationId",
                 "UserLoginName", "UserName", "UserAddress",
                 "UserDateOfJoining", "UserDateOfBirth", "UserContact",
                 "UserEmail", "MarkForDeletion", "IsActive",
                 "DateOfRelieving", "DOrder", "Remarks"`,
      [
        Number(userCategoryId),
        Number(organizationId),
        Number(designationId),
        String(userLoginName).trim(),
        String(userName).trim(),
        userAddress ? String(userAddress).trim() : null,
        userDateOfJoining || null,
        userDateOfBirth || null,
        userContact ? String(userContact).trim() : null,
        userEmail ? String(userEmail).trim() : null,
        Boolean(markForDeletion),
        String(userPWD),
        isActive === undefined || isActive === null ? true : Boolean(isActive),
        dateOfRelieving || null,
        dOrder === "" || dOrder === null || dOrder === undefined
          ? null
          : Number(dOrder),
        remarks ? String(remarks).trim() : null,
      ],
    );
    return res.status(201).json({
      message: "User created successfully.",
      data: result.rows[0],
    });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
});

app.put("/api/master-users/:id", async (req, res) => {
  const userId = Number(req.params.id);
  if (!userId) {
    return res.status(400).json({ message: "Valid user id is required." });
  }

  const {
    userCategoryId,
    organizationId,
    designationId,
    userLoginName,
    userName,
    userAddress,
    userDateOfJoining,
    userDateOfBirth,
    userContact,
    userEmail,
    userPWD,
    isActive,
    dateOfRelieving,
    dOrder,
    remarks,
    markForDeletion,
  } = req.body || {};

  if (!organizationId) {
    return res.status(400).json({ message: "Organization is required." });
  }
  if (!userCategoryId) {
    return res.status(400).json({ message: "User category is required." });
  }
  if (!designationId) {
    return res.status(400).json({ message: "Designation is required." });
  }
  if (!userLoginName || !String(userLoginName).trim()) {
    return res.status(400).json({ message: "User login name is required." });
  }
  if (!userName || !String(userName).trim()) {
    return res.status(400).json({ message: "User name is required." });
  }

  try {
    const previous = await pool.query(
      `SELECT "IsActive" FROM "MasterUser" WHERE "UserId" = $1`,
      [userId],
    );
    const wasActive = previous.rows[0]
      ? previous.rows[0].IsActive !== false && previous.rows[0].IsActive !== "f"
      : true;

    const result = await pool.query(
      `UPDATE "MasterUser"
       SET "UserCategoryId" = $1,
           "OrganizationId" = $2,
           "DesignationId" = $3,
           "UserLoginName" = $4,
           "UserName" = $5,
           "UserAddress" = $6,
           "UserDateOfJoining" = $7,
           "UserDateOfBirth" = $8,
           "UserContact" = $9,
           "UserEmail" = $10,
           "MarkForDeletion" = $11,
           "UserPWD" = CASE
             WHEN $12::text IS NULL OR TRIM($12::text) = '' THEN "UserPWD"
             ELSE $12::text
           END,
           "IsActive" = $13,
           "DateOfRelieving" = $14,
           "DOrder" = $15,
           "Remarks" = $16
       WHERE "UserId" = $17
       RETURNING "UserId", "UserCategoryId", "OrganizationId", "DesignationId",
                 "UserLoginName", "UserName", "UserAddress",
                 "UserDateOfJoining", "UserDateOfBirth", "UserContact",
                 "UserEmail", "MarkForDeletion", "IsActive",
                 "DateOfRelieving", "DOrder", "Remarks"`,
      [
        Number(userCategoryId),
        Number(organizationId),
        Number(designationId),
        String(userLoginName).trim(),
        String(userName).trim(),
        userAddress ? String(userAddress).trim() : null,
        userDateOfJoining || null,
        userDateOfBirth || null,
        userContact ? String(userContact).trim() : null,
        userEmail ? String(userEmail).trim() : null,
        Boolean(markForDeletion),
        userPWD ? String(userPWD) : null,
        isActive === undefined || isActive === null ? true : Boolean(isActive),
        dateOfRelieving || null,
        dOrder === "" || dOrder === null || dOrder === undefined
          ? null
          : Number(dOrder),
        remarks ? String(remarks).trim() : null,
        userId,
      ],
    );

    if (!result.rows[0]) {
      return res.status(404).json({ message: "User not found." });
    }

    const nowActive =
      result.rows[0].IsActive !== false && result.rows[0].IsActive !== "f";
    if (!wasActive && nowActive && result.rows[0].UserEmail) {
      const org = await pool.query(
        `SELECT "OrgCode" FROM "MasterOrganization" WHERE "OrganizationId" = $1`,
        [result.rows[0].OrganizationId],
      );
      const mail = buildUserApprovalEmail({
        userName: result.rows[0].UserName,
        loginName: result.rows[0].UserLoginName,
        orgCode: org.rows[0]?.OrgCode,
      });
      await sendAppEmail({
        to: result.rows[0].UserEmail,
        cc: getApprovalCopyEmail(),
        subject: mail.subject,
        text: mail.text,
        html: mail.html,
      });
    }

    return res.json({
      message: "User updated successfully.",
      data: result.rows[0],
    });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
});

app.post("/api/insert-work-abstract", async (req, res) => {
  const { projectId, workId, subWorkId, items } = req.body;
  const resolvedWorkId = Number(workId || projectId);
  const resolvedSubWorkId = Number(subWorkId);
  const itemIds = Array.isArray(items)
    ? [...new Set(items.map((id) => Number(id)).filter((id) => id > 0))]
    : [];

  console.log("Work Id (Work Abstract): ", resolvedWorkId);
  console.log("SubWork Id (Work Abstract): ", resolvedSubWorkId);
  console.log("Items List (Work Abstract): ", itemIds);

  if (!resolvedWorkId || !resolvedSubWorkId) {
    return res.status(400).json({
      message: "Work and Sub Work are required.",
    });
  }
  if (itemIds.length === 0) {
    return res.status(400).json({
      message: "Please check at least one item in the SSR Item List.",
    });
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    // Serialize Sequence assignment per Work + SubWork
    await client.query(`SELECT pg_advisory_xact_lock($1, $2)`, [
      resolvedWorkId,
      resolvedSubWorkId,
    ]);

    const workRow = await client.query(
      `SELECT "MasterWorkId", "ProjectId" FROM "MasterWork" WHERE "MasterWorkId" = $1`,
      [resolvedWorkId],
    );
    if (!workRow.rows[0]) {
      await client.query("ROLLBACK");
      return res.status(404).json({ message: "Selected Work was not found." });
    }
    const linkedProjectId = workRow.rows[0].ProjectId
      ? Number(workRow.rows[0].ProjectId)
      : null;

    const existing = await client.query(
      `SELECT "ItemId" FROM "WorkAbstract"
       WHERE "WorkId" = $1 AND "SubWorkId" = $2 AND "ItemId" = ANY($3::int[])`,
      [resolvedWorkId, resolvedSubWorkId, itemIds],
    );
    const already = new Set(existing.rows.map((r) => Number(r.ItemId)));
    const toInsert = itemIds.filter((id) => !already.has(id));

    const maxSeq = await client.query(
      `SELECT COALESCE(MAX("Sequence"), 0) AS "MaxSequence"
       FROM "WorkAbstract"
       WHERE "WorkId" = $1 AND "SubWorkId" = $2`,
      [resolvedWorkId, resolvedSubWorkId],
    );
    let nextSequence = Number(maxSeq.rows[0]?.MaxSequence || 0) + 1;

    const itemRates = await client.query(
      `SELECT "ItemId", "CompletedRate"
       FROM "MasterItem"
       WHERE "ItemId" = ANY($1::int[])`,
      [toInsert],
    );
    const rateByItem = new Map(
      itemRates.rows.map((row) => [Number(row.ItemId), row.CompletedRate]),
    );

    let inserted = 0;
    for (const itemId of toInsert) {
      await client.query(
        `INSERT INTO "WorkAbstract"
        ("ProjectId", "WorkId", "SubWorkId", "ItemId", "Sequence", "FinalRate")
        VALUES ($1, $2, $3, $4, $5, $6);`,
        [
          linkedProjectId,
          resolvedWorkId,
          resolvedSubWorkId,
          itemId,
          nextSequence,
          rateByItem.has(itemId) ? rateByItem.get(itemId) : null,
        ],
      );
      nextSequence += 1;
      inserted += 1;
    }

    await client.query("COMMIT");
    return res.status(200).send({
      message:
        inserted === 0
          ? "Selected items were already in the Checked Items List."
          : `Inserted ${inserted} item(s) into the Checked Items List.`,
      inserted,
      skipped: itemIds.length - inserted,
    });
  } catch (err) {
    await client.query("ROLLBACK");
    console.error(err);
    return res.status(500).json({ message: err.message });
  } finally {
    client.release();
  }
});

app.post("/api/insert-work", async (req, res) => {
  const { workName, projectId, userId, remarks, markForDeletion, creationDate } =
    req.body;

  if (!workName || !String(workName).trim()) {
    return res.status(400).json({ message: "Work name is required." });
  }
  if (!userId) {
    return res.status(400).json({ message: "User is required." });
  }

  const projectIdValue =
    projectId === null ||
    projectId === undefined ||
    projectId === "" ||
    projectId === 0
      ? null
      : Number(projectId);

  const creationDateValue =
    creationDate && String(creationDate).trim()
      ? String(creationDate).trim().slice(0, 10)
      : null;

  try {
    await ensureMasterWorkCreationDate();
    const result = await pool.query(
      `INSERT INTO "MasterWork"
       ("WorkName", "ProjectId", "UserId", "Remarks", "MarkForDeletion", "CreationDate")
       VALUES ($1, $2, $3, $4, $5, COALESCE($6::date, CURRENT_DATE))
       RETURNING "MasterWorkId", "WorkName", "ProjectId", "UserId", "Remarks",
                 "MarkForDeletion",
                 to_char("CreationDate", 'YYYY-MM-DD') AS "CreationDate"`,
      [
        String(workName).trim(),
        projectIdValue,
        Number(userId),
        remarks ? String(remarks).trim() : null,
        false,
        creationDateValue,
      ],
    );
    return res.status(201).send({
      message: "Work Created Successfully.",
      data: result.rows[0],
    });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ message: err.message });
  }
});

app.post("/api/copy-work-abstract", async (req, res) => {
  const sourceWorkId = Number(req.body?.workId || req.body?.projectId);
  const userId = Number(req.body?.userId);
  if (!sourceWorkId) {
    return res.status(400).json({ message: "Work is required." });
  }
  if (!userId) {
    return res.status(400).json({ message: "User is required." });
  }

  const actorResult = await pool.query(
    `SELECT u."UserId", u."OrganizationId", uc."UserCategoryName"
     FROM "MasterUser" u
     LEFT JOIN "MasterUserCategory" uc
       ON uc."UserCategoryId" = u."UserCategoryId"
     WHERE u."UserId" = $1
       AND COALESCE(u."MarkForDeletion", false) = false`,
    [userId],
  );
  const actor = actorResult.rows[0];
  if (!actor) {
    return res.status(403).json({ message: "User was not found." });
  }
  const actorCategory = String(actor.UserCategoryName || "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "");

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const source = await client.query(
      `SELECT w."MasterWorkId", w."WorkName", w."ProjectId", w."UserId",
              owner."OrganizationId" AS "OwnerOrganizationId"
       FROM "MasterWork" w
       LEFT JOIN "MasterUser" owner ON owner."UserId" = w."UserId"
       WHERE w."MasterWorkId" = $1`,
      [sourceWorkId],
    );
    if (!source.rows[0]) {
      await client.query("ROLLBACK");
      return res.status(404).json({ message: "Selected Work was not found." });
    }
    const ownsWork = Number(source.rows[0].UserId) === Number(actor.UserId);
    const orgAdminOfWork =
      actorCategory === "orgadmin" &&
      Number(actor.OrganizationId) === Number(source.rows[0].OwnerOrganizationId);
    if (actorCategory !== "superadmin" && !ownsWork && !orgAdminOfWork) {
      await client.query("ROLLBACK");
      return res.status(403).json({
        message: "You can copy only a work you are allowed to use.",
      });
    }

    const sourceName = String(source.rows[0].WorkName || "").trim();
    const copyName = `Copy Of ${sourceName}`.trim();
    const created = await client.query(
      `INSERT INTO "MasterWork"
        ("WorkName", "ProjectId", "UserId", "Remarks", "MarkForDeletion", "CreationDate")
       VALUES ($1, $2, $3, NULL, false, CURRENT_DATE)
       RETURNING "MasterWorkId", "WorkName"`,
      [copyName, source.rows[0].ProjectId ?? null, userId],
    );
    const newWorkId = Number(created.rows[0].MasterWorkId);

    const subWorks = await client.query(
      `SELECT "SubWorkId", "SubWorkName", "Sequence"
       FROM "MasterSubWork"
       WHERE "WorkId" = $1
         AND COALESCE("MarkForDeletion", false) = false
       ORDER BY COALESCE("Sequence", 999999), "SubWorkId"`,
      [sourceWorkId],
    );
    const oldSubIds = [];
    const newSubIds = [];
    for (const subWork of subWorks.rows) {
      const inserted = await client.query(
        `INSERT INTO "MasterSubWork"
          ("WorkId", "SubWorkName", "Sequence", "MarkForDeletion")
         VALUES ($1, $2, $3, false)
         RETURNING "SubWorkId"`,
        [newWorkId, subWork.SubWorkName, subWork.Sequence],
      );
      oldSubIds.push(Number(subWork.SubWorkId));
      newSubIds.push(Number(inserted.rows[0].SubWorkId));
    }

    let abstractsCopied = 0;
    let measurementsCopied = 0;
    if (oldSubIds.length > 0) {
      const copied = await client.query(
        `WITH src AS (
           SELECT wa."WorkAbstractId",
                  wa."ProjectId",
                  mapped.new_id AS new_sub_id,
                  wa."ItemId",
                  wa."Sequence",
                  COALESCE(wa."IsRA", false) AS "IsRA",
                  i."CompletedRate" AS "FinalRate",
                  ROW_NUMBER() OVER (
                    PARTITION BY mapped.new_id, wa."ItemId", wa."Sequence"
                    ORDER BY wa."WorkAbstractId"
                  ) AS rn
           FROM "WorkAbstract" wa
           JOIN unnest($2::int[], $3::int[]) AS mapped(old_id, new_id)
             ON mapped.old_id = wa."SubWorkId"
           LEFT JOIN "MasterItem" i ON i."ItemId" = wa."ItemId"
           WHERE wa."WorkId" = $4
         ),
         ins AS (
           INSERT INTO "WorkAbstract"
             ("ProjectId", "WorkId", "SubWorkId", "ItemId", "Sequence",
              "IsRA", "FinalRate", "Comment", "GroupId",
              "GroupPercentage", "GroupSequence")
           SELECT src."ProjectId", $1, src.new_sub_id, src."ItemId", src."Sequence",
                  src."IsRA", src."FinalRate",
                  NULL, NULL, NULL, NULL
           FROM src
           RETURNING "WorkAbstractId", "SubWorkId", "ItemId", "Sequence"
         ),
         ins_numbered AS (
           SELECT ins.*,
                  ROW_NUMBER() OVER (
                    PARTITION BY ins."SubWorkId", ins."ItemId", ins."Sequence"
                    ORDER BY ins."WorkAbstractId"
                  ) AS rn
           FROM ins
         ),
         meas AS (
           INSERT INTO "WorkMeasurement"
             ("WorkAbstractId", "Description", "Quantity", "Remarks",
              "Number", "Length", "Breadth", "Height", "Sequence", "GroupId")
           SELECT n."WorkAbstractId",
                  COALESCE(wm."Description", ''),
                  wm."Quantity",
                  wm."Remarks",
                  wm."Number",
                  wm."Length",
                  wm."Breadth",
                  wm."Height",
                  wm."Sequence",
                  wm."GroupId"
           FROM src s
           JOIN ins_numbered n
             ON n."SubWorkId" = s.new_sub_id
            AND n."ItemId" IS NOT DISTINCT FROM s."ItemId"
            AND n."Sequence" IS NOT DISTINCT FROM s."Sequence"
            AND n.rn = s.rn
           JOIN "WorkMeasurement" wm
             ON wm."WorkAbstractId" = s."WorkAbstractId"
           RETURNING "MeasurementId"
         )
         SELECT (SELECT COUNT(*)::int FROM ins) AS abstracts,
                (SELECT COUNT(*)::int FROM meas) AS measurements`,
        [newWorkId, oldSubIds, newSubIds, sourceWorkId],
      );
      abstractsCopied = Number(copied.rows[0]?.abstracts || 0);
      measurementsCopied = Number(copied.rows[0]?.measurements || 0);
    }

    const leadsCopied = await client.query(
      `INSERT INTO "WorkLead"
         ("MasterWorkId", "MaterialId", "Lead", "MaterialUnitId",
          "QuaryName", "Remarks", "LeadDistanceKm")
       SELECT $1, "MaterialId", "Lead", "MaterialUnitId",
              "QuaryName", "Remarks", "LeadDistanceKm"
       FROM "WorkLead"
       WHERE "MasterWorkId" = $2`,
      [newWorkId, sourceWorkId],
    );
    const materialsCopied = await client.query(
      `INSERT INTO "WorkMaterial"
         ("WorkId", "SubWorkId", "ItemId", "Sequence", "MaterialId",
          "Component", "UnitId", "LeadDistanceKm", "Lead", "Amount", "Remarks")
       SELECT $1,
              mapped.new_id,
              wm."ItemId",
              wm."Sequence",
              wm."MaterialId",
              wm."Component",
              wm."UnitId",
              wm."LeadDistanceKm",
              wm."Lead",
              wm."Amount",
              wm."Remarks"
       FROM "WorkMaterial" wm
       LEFT JOIN unnest($2::int[], $3::int[]) AS mapped(old_id, new_id)
         ON mapped.old_id = wm."SubWorkId"
       WHERE wm."WorkId" = $4
         AND (wm."SubWorkId" IS NULL OR mapped.new_id IS NOT NULL)`,
      [newWorkId, oldSubIds, newSubIds, sourceWorkId],
    );
    const additionsCopied = await client.query(
      `INSERT INTO "WorkStandardAddition"
         ("MasterWorkId", "SSRRegionId", "Description", "Percentage",
          "ApplyForLead", "ApplyLabourCess", "LabourCess")
       SELECT $1, "SSRRegionId", "Description", "Percentage",
              "ApplyForLead", "ApplyLabourCess", "LabourCess"
       FROM "WorkStandardAddition"
       WHERE "MasterWorkId" = $2`,
      [newWorkId, sourceWorkId],
    );

    await client.query("COMMIT");
    return res.status(201).json({
      message: "Copy of Selected Work successfully created",
      workId: newWorkId,
      workName: created.rows[0].WorkName,
      subWorks: newSubIds.length,
      abstracts: abstractsCopied,
      measurements: measurementsCopied,
      leads: leadsCopied.rowCount || 0,
      materials: materialsCopied.rowCount || 0,
      standardAdditions: additionsCopied.rowCount || 0,
    });
  } catch (err) {
    try {
      await client.query("ROLLBACK");
    } catch (_) {
      /* ignore */
    }
    console.error(err);
    return res.status(500).json({ message: err.message });
  } finally {
    client.release();
  }
});

async function assertSuperAdminActor(userId, deniedMessage) {
  const actorId = Number(userId);
  if (!actorId) {
    const error = new Error("User is required.");
    error.status = 400;
    throw error;
  }
  const user = await pool.query(
    `SELECT uc."UserCategoryName"
     FROM "MasterUser" u
     LEFT JOIN "MasterUserCategory" uc
       ON uc."UserCategoryId" = u."UserCategoryId"
     WHERE u."UserId" = $1
       AND COALESCE(u."MarkForDeletion", false) = false`,
    [actorId],
  );
  const category = String(user.rows[0]?.UserCategoryName || "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "");
  if (category !== "superadmin") {
    const error = new Error(
      deniedMessage || "Only SuperAdmin can delete a work.",
    );
    error.status = 403;
    throw error;
  }
  return actorId;
}

app.get("/api/works-for-delete", async (req, res) => {
  const organizationId = Number(req.query.organizationId);
  const ownerUserId = Number(req.query.ownerUserId);
  try {
    await assertSuperAdminActor(req.query.userId);
    if (!organizationId) {
      return res.status(400).json({ message: "Organisation is required." });
    }
    if (!ownerUserId) {
      return res.status(400).json({ message: "User is required." });
    }
    const result = await pool.query(
      `SELECT w."MasterWorkId", w."WorkName", u."UserName"
       FROM "MasterWork" w
       INNER JOIN "MasterUser" u ON u."UserId" = w."UserId"
       WHERE u."OrganizationId" = $1
         AND w."UserId" = $2
       ORDER BY w."WorkName" ASC,
                w."MasterWorkId" ASC`,
      [organizationId, ownerUserId],
    );
    return res.json({ data: result.rows });
  } catch (err) {
    console.error(err);
    return res.status(err.status || 500).json({
      message: err.message || "Could not load works.",
    });
  }
});

app.post("/api/master-works/:id/purge", async (req, res) => {
  const workId = Number(req.params.id);
  if (!workId) {
    return res.status(400).json({ message: "A work is required." });
  }
  const client = await pool.connect();
  try {
    await assertSuperAdminActor(req.body?.userId);
    await client.query("BEGIN");
    const work = await client.query(
      `SELECT "MasterWorkId", "WorkName" FROM "MasterWork" WHERE "MasterWorkId" = $1`,
      [workId],
    );
    if (!work.rows[0]) {
      await client.query("ROLLBACK");
      return res.status(404).json({ message: "Work was not found." });
    }
    await client.query(`DELETE FROM "WorkMeasurementGroup" WHERE "WorkId" = $1`, [
      workId,
    ]);
    await client.query(
      `DELETE FROM "WorkMeasurement"
       WHERE "WorkAbstractId" IN (
         SELECT "WorkAbstractId" FROM "WorkAbstract" WHERE "WorkId" = $1
       )`,
      [workId],
    );
    await client.query(`DELETE FROM "WorkMaterial" WHERE "WorkId" = $1`, [workId]);
    await client.query(`DELETE FROM "WorkLead" WHERE "MasterWorkId" = $1`, [workId]);
    await client.query(
      `DELETE FROM "WorkStandardAddition" WHERE "MasterWorkId" = $1`,
      [workId],
    );
    await client.query(`DELETE FROM "WorkAbstract" WHERE "WorkId" = $1`, [workId]);
    await client.query(`DELETE FROM "MasterSubWork" WHERE "WorkId" = $1`, [workId]);
    await client.query(`DELETE FROM "MasterWork" WHERE "MasterWorkId" = $1`, [workId]);
    await client.query("COMMIT");
    return res.json({
      message: "Work deleted.",
      workName: work.rows[0].WorkName,
    });
  } catch (err) {
    try {
      await client.query("ROLLBACK");
    } catch (_) {
      /* ignore */
    }
    console.error(err);
    return res.status(err.status || 500).json({
      message: err.message || "Could not delete the work.",
    });
  } finally {
    client.release();
  }
});

app.get("/api/load-works", async (req, res) => {
  const {
    userId,
    organizationId,
    userCategory,
    filterUserId,
    includeDeleted,
    ownerOnly,
  } = req.query;

  if (!userId) {
    return res.status(400).json({ message: "userId is required." });
  }

  const category = String(userCategory || "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "");
  const isSuperAdmin = category === "superadmin";
  const isOrgAdmin = category === "orgadmin";
  const showDeleted =
    String(includeDeleted || "").toLowerCase() === "true" ||
    String(includeDeleted || "") === "1";
  const onlyOwned =
    String(ownerOnly || "").toLowerCase() === "true" ||
    String(ownerOnly || "") === "1";
  const organizationScope =
    String(req.query.organizationScope || "").toLowerCase() === "true" ||
    String(req.query.organizationScope || "") === "1";
  const targetUserId =
    filterUserId !== undefined &&
    filterUserId !== null &&
    String(filterUserId).trim() !== ""
      ? Number(filterUserId)
      : null;

  try {
    await ensureMasterWorkCreationDate();
    const selectSql = `
      SELECT w."MasterWorkId", w."WorkName", w."ProjectId", w."UserId",
             w."Remarks", w."MarkForDeletion",
             to_char(w."CreationDate", 'YYYY-MM-DD') AS "CreationDate",
             p."ProjectCode", p."ProjectName",
             COALESCE(p."OrganizationID", u."OrganizationId") AS "OrganizationID",
             COALESCE(o."OrgName", uo."OrgName") AS "OrgName",
             COALESCE(o."OrgCode", uo."OrgCode") AS "OrgCode",
             u."UserName"
      FROM "MasterWork" w
      LEFT JOIN "MasterProject" p ON p."ProjectId" = w."ProjectId"
      LEFT JOIN "MasterOrganization" o ON o."OrganizationId" = p."OrganizationID"
      LEFT JOIN "MasterUser" u ON u."UserId" = w."UserId"
      LEFT JOIN "MasterOrganization" uo ON uo."OrganizationId" = u."OrganizationId"
    `;

    const notDeletedClause = `COALESCE(w."MarkForDeletion", false) = false`;
    let result;

    // Estimation dropdown for OrgAdmin: every work prepared by every user
    // in the admin's organization. Organization comes from MasterUser, not
    // from the request.
    if (organizationScope) {
      const actorResult = await pool.query(
        `SELECT u."UserId", u."OrganizationId", uc."UserCategoryName"
         FROM "MasterUser" u
         INNER JOIN "MasterUserCategory" uc
           ON uc."UserCategoryId" = u."UserCategoryId"
         WHERE u."UserId" = $1
           AND COALESCE(u."MarkForDeletion", false) = false`,
        [Number(userId)],
      );
      const actor = actorResult.rows[0];
      const actorCategory = String(actor?.UserCategoryName || "")
        .trim()
        .toLowerCase()
        .replace(/\s+/g, "");
      const actorOrgId = Number(actor?.OrganizationId);
      if (
        actor &&
        actorCategory === "orgadmin" &&
        Number.isFinite(actorOrgId) &&
        actorOrgId > 0
      ) {
        result = await pool.query(
          `${selectSql}
           WHERE u."OrganizationId" = $1
             AND ${notDeletedClause}
           ORDER BY u."UserName" ASC NULLS LAST,
                    w."WorkName" ASC,
                    w."MasterWorkId" ASC`,
          [actorOrgId],
        );
        return res.status(200).send({ data: result.rows });
      }
    }

    // Estimation / own-works lists: always restrict to the logged-in user,
    // regardless of SuperAdmin / OrgAdmin privileges.
    if (onlyOwned) {
      result = await pool.query(
        `${selectSql}
         WHERE w."UserId" = $1
           AND ${notDeletedClause}
         ORDER BY p."ProjectCode" ASC NULLS LAST,
                  w."MasterWorkId" ASC`,
        [Number(userId)],
      );
      return res.status(200).send({ data: result.rows });
    }

    if (isSuperAdmin) {
      // Work Master SuperAdmin: list only after Organization + User are chosen.
      // includeDeleted=true keeps soft-deleted rows so SuperAdmin can undelete.
      if (targetUserId) {
        const whereParts = [`w."UserId" = $1`];
        if (!showDeleted) whereParts.push(notDeletedClause);
        result = await pool.query(
          `${selectSql}
           WHERE ${whereParts.join(" AND ")}
           ORDER BY p."ProjectCode" ASC NULLS LAST,
                    w."MasterWorkId" ASC`,
          [targetUserId],
        );
      } else if (showDeleted) {
        // No user filter yet on Work Master screen → empty list
        result = { rows: [] };
      } else {
        // Fallback general listing: only the logged-in SuperAdmin's own works
        result = await pool.query(
          `${selectSql}
           WHERE w."UserId" = $1
             AND ${notDeletedClause}
           ORDER BY p."ProjectCode" ASC NULLS LAST,
                    w."MasterWorkId" ASC`,
          [Number(userId)],
        );
      }
    } else if (isOrgAdmin) {
      if (!organizationId) {
        return res
          .status(400)
          .json({ message: "organizationId is required for OrgAdmin." });
      }
      result = await pool.query(
        `${selectSql}
         WHERE COALESCE(p."OrganizationID", u."OrganizationId") = $1
           AND ${notDeletedClause}
         ORDER BY p."ProjectCode" ASC NULLS LAST,
                  w."MasterWorkId" ASC`,
        [Number(organizationId)],
      );
    } else {
      result = await pool.query(
        `${selectSql}
         WHERE w."UserId" = $1
           AND ${notDeletedClause}
         ORDER BY p."ProjectCode" ASC NULLS LAST,
                  w."MasterWorkId" ASC`,
        [Number(userId)],
      );
    }

    return res.status(200).send({ data: result.rows });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ message: err.message });
  }
});

app.put("/api/master-works/:id", async (req, res) => {
  const workId = Number(req.params.id);
  if (!workId) {
    return res.status(400).json({ message: "Valid work id is required." });
  }

  const { workName, projectId, remarks, markForDeletion, creationDate } =
    req.body || {};

  if (!workName || !String(workName).trim()) {
    return res.status(400).json({ message: "Work name is required." });
  }

  const projectIdValue =
    projectId === null ||
    projectId === undefined ||
    projectId === "" ||
    projectId === 0
      ? null
      : Number(projectId);

  const creationDateValue =
    creationDate && String(creationDate).trim()
      ? String(creationDate).trim().slice(0, 10)
      : null;

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await ensureMasterWorkCreationDate();

    const markDeleted =
      markForDeletion === undefined || markForDeletion === null
        ? null
        : Boolean(markForDeletion);

    let result;
    if (markDeleted === null) {
      result = await client.query(
        `UPDATE "MasterWork"
         SET "WorkName" = $1,
             "ProjectId" = $2,
             "Remarks" = $3,
             "CreationDate" = COALESCE($4::date, CURRENT_DATE)
         WHERE "MasterWorkId" = $5
         RETURNING "MasterWorkId", "WorkName", "ProjectId", "UserId", "Remarks",
                   "MarkForDeletion",
                   to_char("CreationDate", 'YYYY-MM-DD') AS "CreationDate"`,
        [
          String(workName).trim(),
          projectIdValue,
          remarks ? String(remarks).trim() : null,
          creationDateValue,
          workId,
        ],
      );
    } else {
      result = await client.query(
        `UPDATE "MasterWork"
         SET "WorkName" = $1,
             "ProjectId" = $2,
             "Remarks" = $3,
             "MarkForDeletion" = $4,
             "CreationDate" = COALESCE($5::date, CURRENT_DATE)
         WHERE "MasterWorkId" = $6
         RETURNING "MasterWorkId", "WorkName", "ProjectId", "UserId", "Remarks",
                   "MarkForDeletion",
                   to_char("CreationDate", 'YYYY-MM-DD') AS "CreationDate"`,
        [
          String(workName).trim(),
          projectIdValue,
          remarks ? String(remarks).trim() : null,
          markDeleted,
          creationDateValue,
          workId,
        ],
      );
      await client.query(
        `UPDATE "MasterSubWork"
         SET "MarkForDeletion" = $1
         WHERE "WorkId" = $2`,
        [markDeleted, workId],
      );
    }

    if (!result.rows[0]) {
      await client.query("ROLLBACK");
      return res.status(404).json({ message: "Work not found." });
    }

    await client.query("COMMIT");
    return res.json({
      message: "Work updated successfully.",
      data: result.rows[0],
    });
  } catch (err) {
    await client.query("ROLLBACK");
    console.error(err);
    return res.status(500).json({ message: err.message });
  } finally {
    client.release();
  }
});

app.post("/api/master-works/:id/mark-for-deletion", async (req, res) => {
  const workId = Number(req.params.id);
  const actorId = Number(req.body?.userId);
  if (!workId) {
    return res.status(400).json({ message: "A work is required." });
  }
  if (!actorId) {
    return res.status(400).json({ message: "User is required." });
  }

  try {
    const actorResult = await pool.query(
      `SELECT u."UserId", u."OrganizationId", uc."UserCategoryName"
       FROM "MasterUser" u
       LEFT JOIN "MasterUserCategory" uc
         ON uc."UserCategoryId" = u."UserCategoryId"
       WHERE u."UserId" = $1
         AND COALESCE(u."MarkForDeletion", false) = false`,
      [actorId],
    );
    const actor = actorResult.rows[0];
    if (!actor) {
      return res.status(403).json({ message: "User was not found." });
    }
    const category = String(actor.UserCategoryName || "")
      .trim()
      .toLowerCase()
      .replace(/\s+/g, "");
    if (category === "superadmin") {
      return res.status(403).json({
        message: "SuperAdmin deletes a work permanently from Delete Work.",
      });
    }

    const workResult = await pool.query(
      `SELECT w."MasterWorkId", w."WorkName", w."UserId",
              owner."OrganizationId" AS "OwnerOrganizationId"
       FROM "MasterWork" w
       LEFT JOIN "MasterUser" owner ON owner."UserId" = w."UserId"
       WHERE w."MasterWorkId" = $1`,
      [workId],
    );
    const work = workResult.rows[0];
    if (!work) {
      return res.status(404).json({ message: "Work was not found." });
    }

    const ownsWork = Number(work.UserId) === actorId;
    const orgAdminOfWork =
      category === "orgadmin" &&
      Number(actor.OrganizationId) === Number(work.OwnerOrganizationId);
    if (!ownsWork && !orgAdminOfWork) {
      return res.status(403).json({
        message: "You can mark only your own work for deletion.",
      });
    }

    const updated = await pool.query(
      `UPDATE "MasterWork"
       SET "MarkForDeletion" = true
       WHERE "MasterWorkId" = $1
       RETURNING "MasterWorkId", "WorkName", "MarkForDeletion"`,
      [workId],
    );
    return res.json({
      message: "Work marked for deletion.",
      data: updated.rows[0],
    });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ message: err.message });
  }
});

app.post("/api/master-works/:id/soft-delete", async (req, res) => {
  const workId = Number(req.params.id);
  if (!workId) {
    return res.status(400).json({ message: "Valid work id is required." });
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await client.query(
      `UPDATE "MasterWork"
       SET "MarkForDeletion" = true
       WHERE "MasterWorkId" = $1
       RETURNING "MasterWorkId", "WorkName", "ProjectId", "UserId", "Remarks",
                 "MarkForDeletion",
                 to_char("CreationDate", 'YYYY-MM-DD') AS "CreationDate"`,
      [workId],
    );
    if (!result.rows[0]) {
      await client.query("ROLLBACK");
      return res.status(404).json({ message: "Work not found." });
    }
    await client.query(
      `UPDATE "MasterSubWork"
       SET "MarkForDeletion" = true
       WHERE "WorkId" = $1`,
      [workId],
    );
    await client.query("COMMIT");
    return res.json({
      message: "Work and its sub-works marked for deletion.",
      data: result.rows[0],
    });
  } catch (err) {
    await client.query("ROLLBACK");
    console.error(err);
    return res.status(500).json({ message: err.message });
  } finally {
    client.release();
  }
});

app.post("/api/master-works/:id/undelete", async (req, res) => {
  const workId = Number(req.params.id);
  if (!workId) {
    return res.status(400).json({ message: "Valid work id is required." });
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await client.query(
      `UPDATE "MasterWork"
       SET "MarkForDeletion" = false
       WHERE "MasterWorkId" = $1
       RETURNING "MasterWorkId", "WorkName", "ProjectId", "UserId", "Remarks",
                 "MarkForDeletion",
                 to_char("CreationDate", 'YYYY-MM-DD') AS "CreationDate"`,
      [workId],
    );
    if (!result.rows[0]) {
      await client.query("ROLLBACK");
      return res.status(404).json({ message: "Work not found." });
    }
    await client.query(
      `UPDATE "MasterSubWork"
       SET "MarkForDeletion" = false
       WHERE "WorkId" = $1`,
      [workId],
    );
    await client.query("COMMIT");
    return res.json({
      message: "Work and its sub-works restored.",
      data: result.rows[0],
    });
  } catch (err) {
    await client.query("ROLLBACK");
    console.error(err);
    return res.status(500).json({ message: err.message });
  } finally {
    client.release();
  }
});

app.get("/api/load-sub-works", async (req, res) => {
  const { projectId, workId, masterWorkId, includeDeleted } = req.query;
  const resolvedWorkId = workId || masterWorkId;
  const showDeleted =
    String(includeDeleted || "").toLowerCase() === "true" ||
    String(includeDeleted || "") === "1";
  console.log("Project Id: ", projectId);
  console.log("Work Id: ", resolvedWorkId);

  try {
    if (resolvedWorkId) {
      const whereParts = [
        `sw."WorkId" = $1`,
        `COALESCE(w."MarkForDeletion", false) = false`,
      ];
      if (!showDeleted) {
        whereParts.push(`COALESCE(sw."MarkForDeletion", false) = false`);
      }
      const result = await pool.query(
        `SELECT sw."SubWorkId", sw."SubWorkName", sw."WorkId",
                sw."Sequence", sw."MarkForDeletion",
                w."WorkName", p."ProjectCode", p."ProjectName", w."ProjectId"
         FROM "MasterSubWork" sw
         INNER JOIN "MasterWork" w ON w."MasterWorkId" = sw."WorkId"
         LEFT JOIN "MasterProject" p ON p."ProjectId" = w."ProjectId"
         WHERE ${whereParts.join(" AND ")}
         ORDER BY COALESCE(sw."Sequence", 999999), sw."SubWorkId"`,
        [Number(resolvedWorkId)],
      );
      return res.status(200).send({ data: result.rows });
    }

    if (!projectId) {
      return res.status(400).json({
        message: "workId or projectId query parameter is required.",
      });
    }

    // Estimation: load sub-works for all MasterWorks under a project
    const result = await pool.query(
      `SELECT sw."SubWorkId", sw."SubWorkName", sw."WorkId",
              sw."Sequence", sw."MarkForDeletion",
              w."WorkName", w."ProjectId"
       FROM "MasterSubWork" sw
       INNER JOIN "MasterWork" w ON w."MasterWorkId" = sw."WorkId"
       WHERE w."ProjectId" = $1
         AND COALESCE(w."MarkForDeletion", false) = false
         AND COALESCE(sw."MarkForDeletion", false) = false
       ORDER BY COALESCE(sw."Sequence", 999999), sw."SubWorkId"`,
      [Number(projectId)],
    );
    return res.status(200).send({ data: result.rows });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ message: err.message });
  }
});

app.get("/api/load-all-sub-works", async (req, res) => {
  console.log("Load All Sub Works Called.");
  try {
    const result = await pool.query(
      `SELECT sw."SubWorkId", sw."SubWorkName", sw."WorkId",
              sw."Sequence", sw."MarkForDeletion",
              w."WorkName"
       FROM "MasterSubWork" sw
       LEFT JOIN "MasterWork" w ON w."MasterWorkId" = sw."WorkId"
       WHERE COALESCE(sw."MarkForDeletion", false) = false
         AND COALESCE(w."MarkForDeletion", false) = false
       ORDER BY sw."SubWorkId"`,
    );
    return res.status(200).send({ data: result.rows });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ message: error.message });
  }
});

app.post("/api/ssr-categories", async (req, res) => {
  const {
    SSRRegionId,
    SSRCategoryName,
    SSRCategoryShortName,
    DOrder,
    DOrder1,
    Remarks,
  } = req.body;

  if (!SSRRegionId || !SSRCategoryName || !SSRCategoryShortName) {
    return res.status(400).json({
      message:
        "SSRRegionId, SSRCategoryName and SSRCategoryShortName are required.",
    });
  }

  try {
    const result = await pool.query(
      `INSERT INTO "MasterSSRCategory"
       ("SSRRegionId", "SSRCategoryName", "SSRCategoryShortName", "DOrder", "DOrder1", "Remarks")
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING "SSRCategoryId", "SSRRegionId", "SSRCategoryName", "SSRCategoryShortName", "DOrder", "DOrder1", "Remarks"`,
      [
        Number(SSRRegionId),
        SSRCategoryName.trim(),
        SSRCategoryShortName.trim(),
        DOrder === "" || DOrder === null ? null : Number(DOrder),
        DOrder1 === "" || DOrder1 === null ? null : Number(DOrder1),
        Remarks ? Remarks.trim() : null,
      ],
    );
    return res.status(201).json(result.rows[0]);
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
});

app.put("/api/ssr-categories/:id", async (req, res) => {
  const { id } = req.params;
  const {
    SSRRegionId,
    SSRCategoryName,
    SSRCategoryShortName,
    DOrder,
    DOrder1,
    Remarks,
  } = req.body;

  if (!SSRRegionId || !SSRCategoryName || !SSRCategoryShortName) {
    return res.status(400).json({
      message:
        "SSRRegionId, SSRCategoryName and SSRCategoryShortName are required.",
    });
  }

  try {
    const result = await pool.query(
      `UPDATE "MasterSSRCategory"
       SET "SSRRegionId" = $1,
           "SSRCategoryName" = $2,
           "SSRCategoryShortName" = $3,
           "DOrder" = $4,
           "DOrder1" = $5,
           "Remarks" = $6
       WHERE "SSRCategoryId" = $7
       RETURNING "SSRCategoryId", "SSRRegionId", "SSRCategoryName", "SSRCategoryShortName", "DOrder", "DOrder1", "Remarks"`,
      [
        Number(SSRRegionId),
        SSRCategoryName.trim(),
        SSRCategoryShortName.trim(),
        DOrder === "" || DOrder === null ? null : Number(DOrder),
        DOrder1 === "" || DOrder1 === null ? null : Number(DOrder1),
        Remarks ? Remarks.trim() : null,
        Number(id),
      ],
    );

    if (!result.rows[0]) {
      return res.status(404).json({ message: "Category not found." });
    }

    return res.json(result.rows[0]);
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
});

app.get("/api/get-items-checked-list", async (req, res) => {
  console.log("Get Checked Items List Called.");
  const { projectId, workId, subWorkId } = req.query;
  const resolvedWorkId = Number(workId || projectId);
  const resolvedSubWorkId = Number(subWorkId);
  console.log("Work Id: ", resolvedWorkId);
  console.log("Sub Work Id: ", resolvedSubWorkId);
  if (!resolvedWorkId || !resolvedSubWorkId) {
    return res
      .status(400)
      .send({ message: "WorkId and SubWorkId are required." });
  }
  try {
    // Heal duplicate / null sequences for this SubWork
    const healCheck = await pool.query(
      `SELECT
         COUNT(*) FILTER (WHERE "Sequence" IS NULL)::int AS nulls,
         COUNT(*)::int AS total,
         COUNT(DISTINCT "Sequence")::int AS distinct_seq
       FROM "WorkAbstract"
       WHERE "WorkId" = $1 AND "SubWorkId" = $2`,
      [resolvedWorkId, resolvedSubWorkId],
    );
    const heal = healCheck.rows[0];
    if (
      heal &&
      (Number(heal.nulls) > 0 || Number(heal.total) !== Number(heal.distinct_seq))
    ) {
      await renumberWorkAbstractSequences(resolvedWorkId, resolvedSubWorkId);
    }

    // One list row per item. Group rows stay in WorkAbstract for rate analysis.
    const result = await pool.query(
      `SELECT picked."WorkAbstractId", picked."ItemId", picked."Sequence", picked."Comment",
              i."ItemNumber", i."ItemDescription",
              i."CompletedRate", u."UnitShortName"
       FROM (
         SELECT DISTINCT ON (w."ItemId")
                w."WorkAbstractId", w."ItemId", w."Sequence", w."Comment"
         FROM "WorkAbstract" w
         WHERE w."WorkId" = $1 AND w."SubWorkId" = $2
         ORDER BY w."ItemId",
                  CASE WHEN w."GroupId" IS NULL THEN 0 ELSE 1 END,
                  COALESCE(w."Sequence", 999999),
                  w."WorkAbstractId"
       ) picked
       JOIN "MasterItem" i ON i."ItemId" = picked."ItemId"
       LEFT JOIN "MasterUnit" u ON u."UnitId" = i."UnitId"
       ORDER BY COALESCE(picked."Sequence", 999999) ASC, picked."WorkAbstractId" ASC`,
      [resolvedWorkId, resolvedSubWorkId],
    );
    const data = result.rows.map((row, index) => ({
      ...row,
      Sequence: index + 1,
    }));
    return res.status(200).send({ data });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ message: err.message });
  }
});

/** Save Comment on a WorkAbstract row (checked item). Max 500 characters. */
app.put("/api/work-abstract/:workAbstractId/comment", async (req, res) => {
  const workAbstractId = Number(req.params.workAbstractId);
  if (!workAbstractId) {
    return res.status(400).json({ message: "workAbstractId is required." });
  }
  const COMMENT_MAX_LEN = 500;
  let comment =
    req.body?.comment === null || req.body?.comment === undefined
      ? null
      : String(req.body.comment);
  if (comment !== null) {
    if (comment.length > COMMENT_MAX_LEN) {
      return res.status(400).json({
        message: `Comment cannot exceed ${COMMENT_MAX_LEN} characters.`,
      });
    }
    comment = comment.trim() || null;
  }

  try {
    await ensureWorkAbstractSchema();
    const result = await pool.query(
      `UPDATE "WorkAbstract"
       SET "Comment" = $1
       WHERE "WorkAbstractId" = $2
       RETURNING "WorkAbstractId", "ItemId", "Comment"`,
      [comment, workAbstractId],
    );
    if (!result.rows[0]) {
      return res.status(404).json({ message: "Checked item was not found." });
    }
    return res.status(200).json({
      message: "Comment saved successfully.",
      data: result.rows[0],
    });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ message: err.message });
  }
});

app.put("/api/work-abstract/reorder", async (req, res) => {
  const { workId, projectId, subWorkId, orderedIds } = req.body || {};
  const resolvedWorkId = Number(workId || projectId);
  const resolvedSubWorkId = Number(subWorkId);
  const ids = Array.isArray(orderedIds)
    ? orderedIds.map((id) => Number(id)).filter((id) => id > 0)
    : [];

  if (!resolvedWorkId || !resolvedSubWorkId || ids.length === 0) {
    return res.status(400).json({
      message: "workId, subWorkId and orderedIds are required.",
    });
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    const existing = await client.query(
      `SELECT "WorkAbstractId", "ItemId", "GroupId", "Sequence"
       FROM "WorkAbstract"
       WHERE "WorkId" = $1 AND "SubWorkId" = $2
       ORDER BY COALESCE("Sequence", 999999), "WorkAbstractId"`,
      [resolvedWorkId, resolvedSubWorkId],
    );
    const byItem = new Map();
    for (const row of existing.rows) {
      const itemId = Number(row.ItemId);
      if (!byItem.has(itemId)) byItem.set(itemId, []);
      byItem.get(itemId).push(row);
    }
    const canonicalOf = new Map();
    for (const rows of byItem.values()) {
      rows.sort((a, b) => {
        const aNull = a.GroupId == null ? 0 : 1;
        const bNull = b.GroupId == null ? 0 : 1;
        if (aNull !== bNull) return aNull - bNull;
        return (
          (Number(a.Sequence) || 0) - (Number(b.Sequence) || 0) ||
          Number(a.WorkAbstractId) - Number(b.WorkAbstractId)
        );
      });
      canonicalOf.set(Number(rows[0].WorkAbstractId), rows);
    }
    if (
      ids.length !== canonicalOf.size ||
      ids.some((id) => !canonicalOf.has(id))
    ) {
      await client.query("ROLLBACK");
      return res.status(400).json({
        message:
          "orderedIds must include every checked item for this Sub Work exactly once.",
      });
    }

    await client.query(
      `UPDATE "WorkAbstract"
       SET "Sequence" = "Sequence" + 100000
       WHERE "WorkId" = $1 AND "SubWorkId" = $2`,
      [resolvedWorkId, resolvedSubWorkId],
    );

    let sequence = 1;
    for (const id of ids) {
      for (const row of canonicalOf.get(id)) {
        await client.query(
          `UPDATE "WorkAbstract"
           SET "Sequence" = $1
           WHERE "WorkAbstractId" = $2 AND "WorkId" = $3 AND "SubWorkId" = $4`,
          [sequence, Number(row.WorkAbstractId), resolvedWorkId, resolvedSubWorkId],
        );
        sequence += 1;
      }
    }

    await client.query("COMMIT");
    return res.status(200).json({ message: "Checked item sequence updated." });
  } catch (err) {
    await client.query("ROLLBACK");
    console.error(err);
    return res.status(500).json({ message: err.message });
  } finally {
    client.release();
  }
});

app.post("/api/insert-project", async (req, res) => {
  const {
    projectName,
    projectCode,
    organizationId,
    userId,
    clientName,
    clientAddress,
    clientContactInfo,
    dOrder,
    remarks,
    archAssigned,
    engrAssigned,
    markForDeletion,
  } = req.body;

  if (!projectCode || !String(projectCode).trim()) {
    return res.status(400).json({ message: "Project code is required." });
  }
  if (!projectName || !String(projectName).trim()) {
    return res.status(400).json({ message: "Project name is required." });
  }
  if (!organizationId) {
    return res.status(400).json({ message: "Organization is required." });
  }
  if (!userId) {
    return res.status(400).json({ message: "User is required." });
  }

  try {
    const userCheck = await pool.query(
      `SELECT u."UserId", u."OrganizationId", uc."UserCategoryName"
       FROM "MasterUser" u
       INNER JOIN "MasterUserCategory" uc
         ON uc."UserCategoryId" = u."UserCategoryId"
       WHERE u."UserId" = $1
         AND COALESCE(u."MarkForDeletion", false) = false`,
      [Number(userId)],
    );
    const actor = userCheck.rows[0];
    if (!actor) {
      return res.status(403).json({ message: "User not found or inactive." });
    }
    const category = String(actor.UserCategoryName || "")
      .trim()
      .toLowerCase()
      .replace(/\s+/g, "");
    const isSuperAdmin = category === "superadmin";
    const isOrgAdmin = category === "orgadmin";
    if (!isOrgAdmin && !isSuperAdmin) {
      return res.status(403).json({
        message: "Only OrgAdmin or SuperAdmin can create projects.",
      });
    }
    if (isOrgAdmin && Number(actor.OrganizationId) !== Number(organizationId)) {
      return res.status(403).json({
        message: "You can only create projects for your organization.",
      });
    }

    const result = await pool.query(
      `INSERT INTO "MasterProject"
        ("ProjectName", "OrganizationID", "ProjectCode", "ClientName",
         "ClientAddress", "ClientContactInfo", "DOrder", "Remarks",
         "ArchAssigned", "EngrAssigned", "MarkForDeletion")
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
       RETURNING "ProjectId", "ProjectName", "ProjectCode", "OrganizationID",
                 "ClientName", "ClientAddress", "ClientContactInfo",
                 "DOrder", "Remarks", "ArchAssigned", "EngrAssigned",
                 "MarkForDeletion"`,
      [
        String(projectName).trim(),
        Number(organizationId),
        String(projectCode).trim(),
        clientName ? String(clientName).trim() : null,
        clientAddress ? String(clientAddress).trim() : null,
        clientContactInfo ? String(clientContactInfo).trim() : null,
        dOrder === "" || dOrder === null || dOrder === undefined
          ? null
          : Number(dOrder),
        remarks ? String(remarks).trim() : null,
        archAssigned ? Number(archAssigned) : null,
        engrAssigned ? Number(engrAssigned) : null,
        Boolean(markForDeletion),
      ],
    );
    return res.status(201).json({
      message: "Project created successfully.",
      data: result.rows[0],
    });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ message: err.message });
  }
});

app.put("/api/master-projects/:id", async (req, res) => {
  const projectId = Number(req.params.id);
  if (!projectId) {
    return res.status(400).json({ message: "Valid project id is required." });
  }

  const {
    projectName,
    projectCode,
    organizationId,
    userId,
    clientName,
    clientAddress,
    clientContactInfo,
    dOrder,
    remarks,
    archAssigned,
    engrAssigned,
    markForDeletion,
  } = req.body;

  if (!projectCode || !String(projectCode).trim()) {
    return res.status(400).json({ message: "Project code is required." });
  }
  if (!projectName || !String(projectName).trim()) {
    return res.status(400).json({ message: "Project name is required." });
  }
  if (!organizationId) {
    return res.status(400).json({ message: "Organization is required." });
  }
  if (!userId) {
    return res.status(400).json({ message: "User is required." });
  }

  try {
    const userCheck = await pool.query(
      `SELECT u."UserId", u."OrganizationId", uc."UserCategoryName"
       FROM "MasterUser" u
       INNER JOIN "MasterUserCategory" uc
         ON uc."UserCategoryId" = u."UserCategoryId"
       WHERE u."UserId" = $1
         AND COALESCE(u."MarkForDeletion", false) = false`,
      [Number(userId)],
    );
    const actor = userCheck.rows[0];
    if (!actor) {
      return res.status(403).json({ message: "User not found or inactive." });
    }
    const category = String(actor.UserCategoryName || "")
      .trim()
      .toLowerCase()
      .replace(/\s+/g, "");
    const isSuperAdmin = category === "superadmin";
    const isOrgAdmin = category === "orgadmin";
    if (!isOrgAdmin && !isSuperAdmin) {
      return res.status(403).json({
        message: "Only OrgAdmin or SuperAdmin can update projects.",
      });
    }
    if (isOrgAdmin && Number(actor.OrganizationId) !== Number(organizationId)) {
      return res.status(403).json({
        message: "You can only update projects for your organization.",
      });
    }

    const result = await pool.query(
      `UPDATE "MasterProject"
       SET "ProjectName" = $1,
           "OrganizationID" = $2,
           "ProjectCode" = $3,
           "ClientName" = $4,
           "ClientAddress" = $5,
           "ClientContactInfo" = $6,
           "DOrder" = $7,
           "Remarks" = $8,
           "ArchAssigned" = $9,
           "EngrAssigned" = $10,
           "MarkForDeletion" = $11
       WHERE "ProjectId" = $12
         AND ($13::boolean OR "OrganizationID" = $2)
       RETURNING "ProjectId", "ProjectName", "ProjectCode", "OrganizationID",
                 "ClientName", "ClientAddress", "ClientContactInfo",
                 "DOrder", "Remarks", "ArchAssigned", "EngrAssigned",
                 "MarkForDeletion"`,
      [
        String(projectName).trim(),
        Number(organizationId),
        String(projectCode).trim(),
        clientName ? String(clientName).trim() : null,
        clientAddress ? String(clientAddress).trim() : null,
        clientContactInfo ? String(clientContactInfo).trim() : null,
        dOrder === "" || dOrder === null || dOrder === undefined
          ? null
          : Number(dOrder),
        remarks ? String(remarks).trim() : null,
        archAssigned ? Number(archAssigned) : null,
        engrAssigned ? Number(engrAssigned) : null,
        Boolean(markForDeletion),
        projectId,
        isSuperAdmin,
      ],
    );

    if (!result.rows[0]) {
      return res.status(404).json({ message: "Project not found." });
    }

    return res.json({
      message: "Project updated successfully.",
      data: result.rows[0],
    });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ message: err.message });
  }
});

/** Next MasterSubWork.Sequence for a Work (entry order). */
async function nextMasterSubWorkSequence(workId, client = pool) {
  const maxSeq = await client.query(
    `SELECT COALESCE(MAX("Sequence"), 0) + 1 AS "NextSequence"
     FROM "MasterSubWork"
     WHERE "WorkId" = $1
       AND COALESCE("MarkForDeletion", false) = false`,
    [Number(workId)],
  );
  return Number(maxSeq.rows[0]?.NextSequence || 1);
}

app.post("/api/insert-subwork", async (req, res) => {
  const { workId, masterWorkId, subWorkName, sequence, markForDeletion } =
    req.body || {};
  const resolvedWorkId = Number(workId || masterWorkId);

  if (!subWorkName || !String(subWorkName).trim()) {
    return res.status(400).json({ message: "Sub Work name is required." });
  }
  if (!resolvedWorkId) {
    return res.status(400).json({ message: "Work is required." });
  }

  try {
    const workCheck = await pool.query(
      `SELECT "MasterWorkId" FROM "MasterWork" WHERE "MasterWorkId" = $1`,
      [resolvedWorkId],
    );
    if (!workCheck.rows[0]) {
      return res.status(400).json({ message: "Selected work was not found." });
    }

    let resolvedSequence =
      sequence === "" || sequence === null || sequence === undefined
        ? null
        : Number(sequence);
    if (
      resolvedSequence === null ||
      Number.isNaN(resolvedSequence)
    ) {
      // No Sequence entered — assign next by entry order for this Work
      resolvedSequence = await nextMasterSubWorkSequence(resolvedWorkId);
    }

    const result = await pool.query(
      `INSERT INTO "MasterSubWork"
        ("WorkId", "SubWorkName", "Sequence", "MarkForDeletion")
       VALUES ($1, $2, $3, $4)
       RETURNING "SubWorkId", "WorkId", "SubWorkName", "Sequence", "MarkForDeletion"`,
      [
        resolvedWorkId,
        String(subWorkName).trim(),
        resolvedSequence,
        false,
      ],
    );
    return res.status(201).send({
      message: "Sub Work Created.",
      data: result.rows[0],
    });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ message: err.message });
  }
});

/** Reorder MasterSubWork.Sequence for a Work (1, 2, 3…). */
app.put("/api/master-sub-works/reorder", async (req, res) => {
  const { workId, masterWorkId, orderedIds } = req.body || {};
  const resolvedWorkId = Number(workId || masterWorkId);
  const ids = Array.isArray(orderedIds)
    ? orderedIds.map((id) => Number(id)).filter((id) => id > 0)
    : [];

  if (!resolvedWorkId || ids.length === 0) {
    return res.status(400).json({
      message: "workId and orderedIds are required.",
    });
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    const existing = await client.query(
      `SELECT "SubWorkId" FROM "MasterSubWork"
       WHERE "WorkId" = $1
         AND COALESCE("MarkForDeletion", false) = false`,
      [resolvedWorkId],
    );
    const existingIds = new Set(
      existing.rows.map((r) => Number(r.SubWorkId)),
    );
    if (
      ids.length !== existingIds.size ||
      ids.some((id) => !existingIds.has(id))
    ) {
      await client.query("ROLLBACK");
      return res.status(400).json({
        message:
          "orderedIds must include every Sub Work for this Work exactly once.",
      });
    }

    await client.query(
      `UPDATE "MasterSubWork"
       SET "Sequence" = "Sequence" + 100000
       WHERE "WorkId" = $1
         AND COALESCE("MarkForDeletion", false) = false`,
      [resolvedWorkId],
    );

    for (let i = 0; i < ids.length; i += 1) {
      await client.query(
        `UPDATE "MasterSubWork"
         SET "Sequence" = $1
         WHERE "SubWorkId" = $2 AND "WorkId" = $3`,
        [i + 1, ids[i], resolvedWorkId],
      );
    }

    await client.query("COMMIT");
    return res.status(200).json({ message: "Sub Work sequence updated." });
  } catch (err) {
    try {
      await client.query("ROLLBACK");
    } catch (_) {
      /* ignore */
    }
    console.error(err);
    return res.status(500).json({ message: err.message });
  } finally {
    client.release();
  }
});

app.put("/api/master-sub-works/:id", async (req, res) => {
  const subWorkId = Number(req.params.id);
  if (!subWorkId) {
    return res.status(400).json({ message: "Valid sub work id is required." });
  }

  const { workId, masterWorkId, subWorkName, sequence, markForDeletion } =
    req.body || {};
  const resolvedWorkId = Number(workId || masterWorkId);

  if (!subWorkName || !String(subWorkName).trim()) {
    return res.status(400).json({ message: "Sub Work name is required." });
  }
  if (!resolvedWorkId) {
    return res.status(400).json({ message: "Work is required." });
  }

  try {
    const workCheck = await pool.query(
      `SELECT "MasterWorkId" FROM "MasterWork" WHERE "MasterWorkId" = $1`,
      [resolvedWorkId],
    );
    if (!workCheck.rows[0]) {
      return res.status(400).json({ message: "Selected work was not found." });
    }

    const existing = await pool.query(
      `SELECT "Sequence" FROM "MasterSubWork" WHERE "SubWorkId" = $1`,
      [subWorkId],
    );
    if (!existing.rows[0]) {
      return res.status(404).json({ message: "Sub Work not found." });
    }

    let resolvedSequence =
      sequence === "" || sequence === null || sequence === undefined
        ? null
        : Number(sequence);
    if (
      resolvedSequence === null ||
      Number.isNaN(resolvedSequence)
    ) {
      // Keep existing Sequence; if it was never set, assign next by entry order
      const existingSeq = existing.rows[0].Sequence;
      resolvedSequence =
        existingSeq === null || existingSeq === undefined
          ? await nextMasterSubWorkSequence(resolvedWorkId)
          : Number(existingSeq);
    }

    const result = await pool.query(
      `UPDATE "MasterSubWork"
       SET "WorkId" = $1,
           "SubWorkName" = $2,
           "Sequence" = $3
       WHERE "SubWorkId" = $4
       RETURNING "SubWorkId", "WorkId", "SubWorkName", "Sequence", "MarkForDeletion"`,
      [
        resolvedWorkId,
        String(subWorkName).trim(),
        resolvedSequence,
        subWorkId,
      ],
    );

    if (!result.rows[0]) {
      return res.status(404).json({ message: "Sub Work not found." });
    }

    return res.json({
      message: "Sub Work updated successfully.",
      data: result.rows[0],
    });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ message: err.message });
  }
});

app.post("/api/master-sub-works/:id/soft-delete", async (req, res) => {
  const subWorkId = Number(req.params.id);
  if (!subWorkId) {
    return res.status(400).json({ message: "Valid sub work id is required." });
  }

  try {
    const result = await pool.query(
      `UPDATE "MasterSubWork"
       SET "MarkForDeletion" = true
       WHERE "SubWorkId" = $1
       RETURNING "SubWorkId", "WorkId", "SubWorkName", "Sequence", "MarkForDeletion"`,
      [subWorkId],
    );
    if (!result.rows[0]) {
      return res.status(404).json({ message: "Sub Work not found." });
    }
    return res.json({
      message: "Sub Work marked for deletion.",
      data: result.rows[0],
    });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ message: err.message });
  }
});

app.post("/api/master-sub-works/:id/undelete", async (req, res) => {
  const subWorkId = Number(req.params.id);
  if (!subWorkId) {
    return res.status(400).json({ message: "Valid sub work id is required." });
  }

  try {
    const result = await pool.query(
      `UPDATE "MasterSubWork"
       SET "MarkForDeletion" = false
       WHERE "SubWorkId" = $1
       RETURNING "SubWorkId", "WorkId", "SubWorkName", "Sequence", "MarkForDeletion"`,
      [subWorkId],
    );
    if (!result.rows[0]) {
      return res.status(404).json({ message: "Sub Work not found." });
    }
    return res.json({
      message: "Sub Work restored.",
      data: result.rows[0],
    });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ message: err.message });
  }
});

app.post("/api/auth/validate-organization", async (req, res) => {
  const { orgCode } = req.body;

  if (!orgCode || !String(orgCode).trim()) {
    return res.status(400).json({ message: "Organization code is required." });
  }

  try {
    const result = await pool.query(
      `SELECT "OrganizationId", "OrgCode", "OrgName",
              COALESCE("IsActive", true) AS "IsActive"
       FROM "MasterOrganization"
       WHERE UPPER("OrgCode") = UPPER($1)`,
      [String(orgCode).trim()],
    );

    if (!result.rows[0]) {
      return res.status(404).json({
        message: "Organization not found. Please check the organization code.",
      });
    }

    if (result.rows[0].IsActive === false) {
      return res.status(403).json({
        message:
          "This organization is pending SuperAdmin approval and cannot be used for login yet.",
      });
    }

    return res.json({
      OrganizationId: result.rows[0].OrganizationId,
      OrgCode: result.rows[0].OrgCode,
      OrgName: result.rows[0].OrgName,
    });
  } catch (error) {
    // Fallback if IsActive column missing
    if (error.message && /IsActive/i.test(error.message)) {
      try {
        const result = await pool.query(
          `SELECT "OrganizationId", "OrgCode", "OrgName"
           FROM "MasterOrganization"
           WHERE UPPER("OrgCode") = UPPER($1)`,
          [String(orgCode).trim()],
        );
        if (!result.rows[0]) {
          return res.status(404).json({
            message:
              "Organization not found. Please check the organization code.",
          });
        }
        return res.json(result.rows[0]);
      } catch (err2) {
        return res.status(500).json({ message: err2.message });
      }
    }
    return res.status(500).json({ message: error.message });
  }
});

app.post("/api/insert-work-measurements", async (req, res) => {
  const {
    workAbstractId,
    description,
    expression,
    quantity,
    number,
    length,
    breadth,
    height,
    groupId,
  } = req.body;

  const normalizeDimText = (value) => {
    if (value === null || value === undefined) return null;
    let s = String(value).trim();
    if (!s) return null;
    if (s.startsWith("=")) s = s.slice(1).trim();
    return s || null;
  };

  console.log("Work Abstract Id: ", workAbstractId);
  console.log("Description: ", description);
  console.log("Expression: ", expression);
  console.log("Quantity: ", quantity);
  console.log("Number: ", number);
  console.log("Length: ", length);
  console.log("Breadth: ", breadth);
  console.log("Height: ", height);

  try {
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      // Serialize sequence assignment per WorkAbstractId (avoids all rows getting 1)
      await client.query(`SELECT pg_advisory_xact_lock($1)`, [
        Number(workAbstractId),
      ]);

      const nextSeq = await client.query(
        `SELECT COALESCE(MAX("Sequence"), 0) + 1 AS "NextSequence"
         FROM "WorkMeasurement"
         WHERE "WorkAbstractId" = $1`,
        [workAbstractId],
      );
      const sequence = Number(nextSeq.rows[0]?.NextSequence || 1);

      const numT = normalizeDimText(number);
      const lenT = normalizeDimText(length);
      const brdT = normalizeDimText(breadth);
      const hgtT = normalizeDimText(height);
      const dimsEmpty = !numT && !lenT && !brdT && !hgtT;
      const qtyVal = dimsEmpty
        ? null
        : quantity === null || quantity === undefined || quantity === ""
          ? null
          : Number(quantity);

      const result = await client.query(
        `INSERT INTO "WorkMeasurement"
          ("WorkAbstractId", "Description", "Quantity", "Number", "Length", "Breadth", "Height", "Sequence", "GroupId")
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
         RETURNING "MeasurementId", "Sequence", "GroupId";`,
        [
          workAbstractId,
          description ?? "",
          qtyVal,
          numT,
          lenT,
          brdT,
          hgtT,
          sequence,
          parseMeasurementGroupId(groupId),
        ],
      );
      await client.query("COMMIT");
      return res.status(200).send({
        message: "Measurements Successfully Recorded.",
        data: {
          MeasurementId: result.rows[0].MeasurementId,
          Sequence: result.rows[0].Sequence,
        },
      });
    } catch (err) {
      await client.query("ROLLBACK");
      throw err;
    } finally {
      client.release();
    }
  } catch (err) {
    console.error(err);
    return res.status(500).send({ message: err.message || "Failed to insert measurement." });
  }
});

app.get("/api/measurements", async (req, res) => {
  console.log("Measurments API called.");
  const { workAbstractId } = req.query;

  console.log("Work Abstract Id: ", workAbstractId);

  try {
    // Heal duplicate sequences for this item (e.g. older parallel saves)
    const dupCheck = await pool.query(
      `SELECT "Sequence", COUNT(*)::int AS cnt
       FROM "WorkMeasurement"
       WHERE "WorkAbstractId" = $1
       GROUP BY "Sequence"
       HAVING COUNT(*) > 1
       LIMIT 1`,
      [workAbstractId],
    );
    if (dupCheck.rows.length > 0) {
      await renumberWorkMeasurementSequences(workAbstractId);
    }

    const result = await pool.query(
      `SELECT "MeasurementId", "Description", "Number", "Length", "Breadth", "Height", "Quantity", "Sequence", "GroupId"
       FROM "WorkMeasurement"
       WHERE "WorkAbstractId" = $1
       ORDER BY "Sequence" ASC, "MeasurementId" ASC`,
      [workAbstractId],
    );
    return res.status(200).send({ data: result.rows });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ message: err.message });
  }
});

// PUT route for editing existing rows
app.put("/api/update-work-measurements/:id", async (req, res) => {
  const { id } = req.params;
  const { description, expression, number, length, breadth, height, quantity, groupId } =
    req.body;

  const normalizeDimText = (value) => {
    if (value === null || value === undefined) return null;
    let s = String(value).trim();
    if (!s) return null;
    if (s.startsWith("=")) s = s.slice(1).trim();
    return s || null;
  };

  try {
    const numT = normalizeDimText(number);
    const lenT = normalizeDimText(length);
    const brdT = normalizeDimText(breadth);
    const hgtT = normalizeDimText(height);
    const dimsEmpty = !numT && !lenT && !brdT && !hgtT;
    const qtyVal = dimsEmpty
      ? null
      : quantity === null || quantity === undefined || quantity === ""
        ? null
        : Number(quantity);

    const result = await pool.query(
      `UPDATE "WorkMeasurement" 
       SET "Description"=$1, "Number"=$2, "Length"=$3, "Breadth"=$4, "Height"=$5, "Quantity"=$6, "GroupId"=$7
       WHERE "MeasurementId"=$8
       RETURNING "MeasurementId";`,
      [
        description,
        numT,
        lenT,
        brdT,
        hgtT,
        qtyVal,
        parseMeasurementGroupId(groupId),
        id,
      ],
    );
    if (!result.rows[0]) {
      return res.status(404).send({ message: "Measurement not found." });
    }
    return res.status(200).send({ message: "Measurement Updated." });
  } catch (err) {
    console.error(err);
    return res.status(500).send({ message: err.message || "Failed to update measurement." });
  }
});

app.put("/api/measurements/reorder", async (req, res) => {
  const { workAbstractId, orderedIds } = req.body || {};
  const abstractId = Number(workAbstractId);
  const ids = Array.isArray(orderedIds)
    ? orderedIds.map((id) => Number(id)).filter((id) => id > 0)
    : [];

  if (!abstractId || ids.length === 0) {
    return res.status(400).json({
      message: "workAbstractId and orderedIds are required.",
    });
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    const existing = await client.query(
      `SELECT "MeasurementId" FROM "WorkMeasurement" WHERE "WorkAbstractId" = $1`,
      [abstractId],
    );
    const existingIds = new Set(existing.rows.map((r) => Number(r.MeasurementId)));
    if (ids.length !== existingIds.size || ids.some((id) => !existingIds.has(id))) {
      await client.query("ROLLBACK");
      return res.status(400).json({
        message: "orderedIds must include every measurement for this item exactly once.",
      });
    }

    // Temporary offset avoids unique conflicts if a unique index is added later
    await client.query(
      `UPDATE "WorkMeasurement"
       SET "Sequence" = "Sequence" + 100000
       WHERE "WorkAbstractId" = $1`,
      [abstractId],
    );

    for (let i = 0; i < ids.length; i += 1) {
      await client.query(
        `UPDATE "WorkMeasurement"
         SET "Sequence" = $1
         WHERE "MeasurementId" = $2 AND "WorkAbstractId" = $3`,
        [i + 1, ids[i], abstractId],
      );
    }

    await client.query("COMMIT");
    return res.status(200).json({ message: "Measurement sequence updated." });
  } catch (err) {
    await client.query("ROLLBACK");
    console.error(err);
    return res.status(500).json({ message: err.message });
  } finally {
    client.release();
  }
});

app.delete("/api/measurements/:id", async (req, res) => {
  const { id } = req.params;
  try {
    const existing = await pool.query(
      `DELETE FROM "WorkMeasurement"
       WHERE "MeasurementId" = $1
       RETURNING "MeasurementId", "WorkAbstractId"`,
      [id],
    );
    if (!existing.rows[0]) {
      return res.status(404).json({ message: "Measurement not found." });
    }
    await renumberWorkMeasurementSequences(existing.rows[0].WorkAbstractId);
    return res.status(200).json({ message: "Measurement deleted." });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ message: err.message });
  }
});

app.post("/api/auth/login", async (req, res) => {
  const { orgCode, userLoginName, password } = req.body;
  const pendingMsg =
    "User Authentication Pending or Failed, Contact the Admin";

  if (!orgCode || !String(orgCode).trim()) {
    return res.status(400).json({ message: "Organization code is required." });
  }
  if (!userLoginName || !String(userLoginName).trim()) {
    return res.status(400).json({ message: "User name is required." });
  }
  if (!password) {
    return res.status(400).json({ message: "Password is required." });
  }

  const org = String(orgCode).trim();
  const login = String(userLoginName).trim();

  try {
    // Prefer org+login match; LEFT JOIN so missing designation still finds the user
    const found = await pool.query(
      `SELECT u."UserId", u."UserCategoryId", u."OrganizationId", u."DesignationId",
              u."UserLoginName", u."UserName", u."UserAddress",
              u."UserDateOfJoining", u."UserDateOfBirth", u."UserContact",
              u."UserEmail", u."MarkForDeletion", u."UserPWD", u."IsActive",
              u."DateOfRelieving", u."DOrder", u."Remarks",
              d."DesignationName", uc."UserCategoryName",
              o."OrgCode", o."OrgName",
              COALESCE(o."IsActive", true) AS "OrgIsActive"
       FROM "MasterUser" u
       INNER JOIN "MasterOrganization" o ON o."OrganizationId" = u."OrganizationId"
       LEFT JOIN "MasterDesignation" d ON d."DesignationId" = u."DesignationId"
       LEFT JOIN "MasterUserCategory" uc ON uc."UserCategoryId" = u."UserCategoryId"
       WHERE UPPER(o."OrgCode") = UPPER($1)
         AND UPPER(u."UserLoginName") = UPPER($2)
         AND COALESCE(u."MarkForDeletion", false) = false`,
      [org, login],
    );

    let user = found.rows[0] || null;

    // Same login under another org / inactive signup — still show pending message
    if (!user) {
      const byLogin = await pool.query(
        `SELECT u."UserId", u."UserPWD", u."IsActive",
                o."OrgCode", COALESCE(o."IsActive", true) AS "OrgIsActive"
         FROM "MasterUser" u
         INNER JOIN "MasterOrganization" o ON o."OrganizationId" = u."OrganizationId"
         WHERE UPPER(u."UserLoginName") = UPPER($1)
           AND COALESCE(u."MarkForDeletion", false) = false
         ORDER BY u."UserId" DESC
         LIMIT 5`,
        [login],
      );
      const inactive = byLogin.rows.find(
        (r) => r.IsActive === false || r.IsActive === "f" || r.OrgIsActive === false,
      );
      if (inactive) {
        return res.status(403).json({ message: pendingMsg });
      }
      return res
        .status(401)
        .json({ message: "Invalid user name or password." });
    }

    const userActive = user.IsActive !== false && user.IsActive !== "f";
    const orgActive = user.OrgIsActive !== false && user.OrgIsActive !== "f";

    if (!userActive || !orgActive) {
      return res.status(403).json({ message: pendingMsg });
    }

    if (String(user.UserPWD ?? "") !== String(password)) {
      return res
        .status(401)
        .json({ message: "Invalid user name or password." });
    }

    return jsonLoginUser(req, res, user);
  } catch (error) {
    console.error("Login error:", error);
    // Fallback without Org IsActive column
    if (error.message && /IsActive/i.test(error.message)) {
      try {
        const found = await pool.query(
          `SELECT u."UserId", u."UserCategoryId", u."OrganizationId", u."DesignationId",
                  u."UserLoginName", u."UserName", u."UserAddress",
                  u."UserDateOfJoining", u."UserDateOfBirth", u."UserContact",
                  u."UserEmail", u."MarkForDeletion", u."UserPWD", u."IsActive",
                  u."DateOfRelieving", u."DOrder", u."Remarks",
                  d."DesignationName", uc."UserCategoryName",
                  o."OrgCode", o."OrgName"
           FROM "MasterUser" u
           INNER JOIN "MasterOrganization" o ON o."OrganizationId" = u."OrganizationId"
           LEFT JOIN "MasterDesignation" d ON d."DesignationId" = u."DesignationId"
           LEFT JOIN "MasterUserCategory" uc ON uc."UserCategoryId" = u."UserCategoryId"
           WHERE UPPER(o."OrgCode") = UPPER($1)
             AND UPPER(u."UserLoginName") = UPPER($2)
             AND COALESCE(u."MarkForDeletion", false) = false`,
          [org, login],
        );
        if (!found.rows[0]) {
          const byLogin = await pool.query(
            `SELECT u."IsActive"
             FROM "MasterUser" u
             WHERE UPPER(u."UserLoginName") = UPPER($1)
               AND COALESCE(u."MarkForDeletion", false) = false
             LIMIT 1`,
            [login],
          );
          if (
            byLogin.rows[0] &&
            (byLogin.rows[0].IsActive === false ||
              byLogin.rows[0].IsActive === "f")
          ) {
            return res.status(403).json({ message: pendingMsg });
          }
          return res
            .status(401)
            .json({ message: "Invalid user name or password." });
        }
        const user = found.rows[0];
        if (user.IsActive === false || user.IsActive === "f") {
          return res.status(403).json({ message: pendingMsg });
        }
        if (String(user.UserPWD ?? "") !== String(password)) {
          return res
            .status(401)
            .json({ message: "Invalid user name or password." });
        }
        return jsonLoginUser(req, res, user);
      } catch (err2) {
        return res.status(500).json({ message: err2.message });
      }
    }
    if (error.message && error.message.includes('"UserPWD"')) {
      return res.status(500).json({
        message:
          "UserPWD column is missing. Run database/add_master_user_pwd.sql on your database.",
      });
    }
    return res.status(500).json({ message: error.message });
  }
});

app.post("/api/auth/logout", async (req, res) => {
  const sessionId = req.body?.sessionId;
  const requested = String(req.body?.reason || "UserLogout");
  let status = "LoggedOut";
  let reason = "UserLogout";
  if (requested === "SessionExpired") {
    status = "Expired";
    reason = "SessionExpired";
  }
  if (!isSessionUuid(sessionId)) {
    return res.status(400).json({ message: "Valid sessionId is required." });
  }
  try {
    await closeUserLogSession(pool, sessionId, status, reason);
    return res.json({ ok: true });
  } catch (err) {
    console.error("Logout track error:", err);
    return res.status(500).json({ message: err.message });
  }
});

app.post("/api/auth/session-heartbeat", async (req, res) => {
  const sessionId = req.body?.sessionId;
  if (!isSessionUuid(sessionId)) {
    return res.status(400).json({ message: "Valid sessionId is required." });
  }
  try {
    const result = await heartbeatUserLogSession(pool, sessionId);
    if (!result.ok) {
      return res.status(401).json({ message: "Session expired." });
    }
    return res.json({ ok: true });
  } catch (err) {
    console.error("Heartbeat error:", err);
    return res.status(500).json({ message: err.message });
  }
});

app.get("/api/user-log-track", async (req, res) => {
  const organizationId = Number(req.query.organizationId);
  const userId = Number(req.query.userId);
  if (!organizationId) {
    return res.status(400).json({ message: "Organization is required." });
  }

  try {
    const org = await pool.query(
      `SELECT "OrganizationId", "OrgName"
       FROM "MasterOrganization"
       WHERE "OrganizationId" = $1`,
      [organizationId],
    );
    if (!org.rows[0]) {
      return res.status(404).json({ message: "Organization not found." });
    }

    await expireStaleUserLogSessions(pool);

    let selectedUserName = null;
    if (userId) {
      const foundUser = await pool.query(
        `SELECT "UserId", "UserName", "OrganizationId"
         FROM "MasterUser"
         WHERE "UserId" = $1
           AND COALESCE("MarkForDeletion", false) = false`,
        [userId],
      );
      if (!foundUser.rows[0]) {
        return res.status(404).json({ message: "User not found." });
      }
      if (Number(foundUser.rows[0].OrganizationId) !== organizationId) {
        return res.status(400).json({
          message: "Selected user does not belong to this organization.",
        });
      }
      selectedUserName = foundUser.rows[0].UserName;
    }

    const result = await pool.query(
      `SELECT t."UserLogTrackId", t."UserId", u."UserName",
              t."LoginDateTime", t."LogoutDateTime",
              t."Latitude", t."Longitude",
              t."SessionStatus", t."DeviceType", t."Browser",
              COALESCE(wc."WorkCount", 0) AS "WorkCount"
       FROM public."UserLogTrack" t
       INNER JOIN public."MasterUser" u ON u."UserId" = t."UserId"
       LEFT JOIN (
         SELECT "UserId", COUNT(*)::int AS "WorkCount"
         FROM "MasterWork"
         GROUP BY "UserId"
       ) wc ON wc."UserId" = t."UserId"
       WHERE t."OrganizationId" = $1
         AND ($2::bigint IS NULL OR t."UserId" = $2)
       ORDER BY t."LoginDateTime" DESC`,
      [organizationId, userId || null],
    );

    return res.json({
      organizationName: org.rows[0].OrgName,
      userName: selectedUserName,
      rows: result.rows,
    });
  } catch (error) {
    console.error("User log track load error:", error);
    return res.status(500).json({ message: error.message });
  }
});

app.get("/api/auth/user-profile/:userId", async (req, res) => {
  const userId = Number(req.params.userId);
  if (!userId) {
    return res.status(400).json({ message: "Valid user id is required." });
  }

  try {
    const result = await pool.query(
      `SELECT u."UserId", u."UserCategoryId", u."OrganizationId", u."DesignationId",
              u."UserLoginName", u."UserName", u."UserAddress",
              u."UserDateOfJoining", u."UserDateOfBirth", u."UserContact",
              u."UserEmail", u."MarkForDeletion", u."UserPWD", u."IsActive",
              u."DateOfRelieving", u."DOrder", u."Remarks",
              d."DesignationName", uc."UserCategoryName",
              o."OrgCode", o."OrgName"
       FROM "MasterUser" u
       INNER JOIN "MasterOrganization" o ON o."OrganizationId" = u."OrganizationId"
       INNER JOIN "MasterDesignation" d ON d."DesignationId" = u."DesignationId"
       INNER JOIN "MasterUserCategory" uc ON uc."UserCategoryId" = u."UserCategoryId"
       WHERE u."UserId" = $1
         AND COALESCE(u."MarkForDeletion", false) = false`,
      [userId],
    );

    if (!result.rows[0]) {
      return res.status(404).json({ message: "User not found." });
    }

    return res.json(result.rows[0]);
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
});

app.put("/api/auth/user-profile/:userId", async (req, res) => {
  const userId = Number(req.params.userId);
  if (!userId) {
    return res.status(400).json({ message: "Valid user id is required." });
  }

  const {
    userAddress,
    userDateOfJoining,
    userDateOfBirth,
    designationId,
  } = req.body || {};

  if (!designationId) {
    return res.status(400).json({ message: "Designation is required." });
  }

  try {
    const result = await pool.query(
      `UPDATE "MasterUser" u
       SET "UserAddress" = $1,
           "UserDateOfJoining" = $2,
           "UserDateOfBirth" = $3,
           "DesignationId" = $4
       FROM "MasterDesignation" d
       WHERE u."UserId" = $5
         AND d."DesignationId" = $4
         AND d."OrganizationId" = u."OrganizationId"
         AND COALESCE(u."MarkForDeletion", false) = false
         AND COALESCE(d."MarkForDeletion", false) = false
       RETURNING u."UserId", u."UserCategoryId", u."OrganizationId", u."DesignationId",
                 u."UserLoginName", u."UserName", u."UserAddress",
                 u."UserDateOfJoining", u."UserDateOfBirth", u."UserContact",
                 u."UserEmail", u."MarkForDeletion", u."UserPWD", u."IsActive",
                 u."DateOfRelieving", u."DOrder", u."Remarks"`,
      [
        userAddress != null ? String(userAddress) : null,
        userDateOfJoining || null,
        userDateOfBirth || null,
        Number(designationId),
        userId,
      ],
    );

    if (!result.rows[0]) {
      return res.status(404).json({
        message:
          "User not found or designation is invalid for this organization.",
      });
    }

    const joined = await pool.query(
      `SELECT u."UserId", u."UserCategoryId", u."OrganizationId", u."DesignationId",
              u."UserLoginName", u."UserName", u."UserAddress",
              u."UserDateOfJoining", u."UserDateOfBirth", u."UserContact",
              u."UserEmail", u."MarkForDeletion", u."UserPWD", u."IsActive",
              u."DateOfRelieving", u."DOrder", u."Remarks",
              d."DesignationName", uc."UserCategoryName",
              o."OrgCode", o."OrgName"
       FROM "MasterUser" u
       INNER JOIN "MasterOrganization" o ON o."OrganizationId" = u."OrganizationId"
       INNER JOIN "MasterDesignation" d ON d."DesignationId" = u."DesignationId"
       INNER JOIN "MasterUserCategory" uc ON uc."UserCategoryId" = u."UserCategoryId"
       WHERE u."UserId" = $1`,
      [userId],
    );

    return res.json(joined.rows[0]);
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
});

app.get("/api/designations", async (req, res) => {
  const organizationId = Number(req.query.organizationId);
  if (!organizationId) {
    return res
      .status(400)
      .json({ message: "organizationId query parameter is required." });
  }

  try {
    const result = await pool.query(
      `SELECT "DesignationId", "DesignationName", "DesignationShortName"
       FROM "MasterDesignation"
       WHERE "OrganizationId" = $1
         AND COALESCE("MarkForDeletion", false) = false
       ORDER BY COALESCE("DOrder", 999999), "DesignationName"`,
      [organizationId],
    );
    return res.json(result.rows);
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
});

async function assertStampUser(userId) {
  const id = Number(userId);
  if (!id) {
    const error = new Error("userId is required.");
    error.status = 400;
    throw error;
  }
  const result = await pool.query(
    `SELECT "OrganizationId"
     FROM "MasterUser"
     WHERE "UserId" = $1
       AND COALESCE("MarkForDeletion", false) = false`,
    [id],
  );
  if (Number(result.rows[0]?.OrganizationId) !== 3) {
    const error = new Error("Create Stamp is available only for Organization 3.");
    error.status = 403;
    throw error;
  }
  return id;
}

async function loadOfficeActor(userId) {
  const id = Number(userId);
  if (!id) {
    const error = new Error("userId is required.");
    error.status = 400;
    throw error;
  }
  const result = await pool.query(
    `SELECT "UserId", "OrganizationId"
     FROM "MasterUser"
     WHERE "UserId" = $1
       AND COALESCE("MarkForDeletion", false) = false`,
    [id],
  );
  const actor = result.rows[0];
  if (!actor || !Number(actor.OrganizationId)) {
    const error = new Error("User was not found.");
    error.status = 403;
    throw error;
  }
  return {
    userId: Number(actor.UserId),
    organizationId: Number(actor.OrganizationId),
  };
}

app.get("/api/master-offices", async (req, res) => {
  try {
    const actor = await loadOfficeActor(req.query.userId);
    const result = await pool.query(
      `SELECT "OfficeId", "Description"
       FROM "MasterOffice"
       WHERE "OrganizationId" = $1
       ORDER BY "Description" ASC, "OfficeId" ASC`,
      [actor.organizationId],
    );
    return res.json(result.rows);
  } catch (error) {
    return res.status(error.status || 500).json({ message: error.message });
  }
});

app.post("/api/master-offices", async (req, res) => {
  try {
    const actor = await loadOfficeActor(req.body?.userId);
    const description = String(req.body?.description || "").trim();
    if (!description) {
      return res.status(400).json({ message: "Description is required." });
    }
    const result = await pool.query(
      `INSERT INTO "MasterOffice" ("Description", "UserId", "OrganizationId")
       VALUES ($1, $2, $3)
       RETURNING "OfficeId", "Description"`,
      [description, actor.userId, actor.organizationId],
    );
    return res.status(201).json(result.rows[0]);
  } catch (error) {
    return res.status(error.status || 500).json({ message: error.message });
  }
});

app.put("/api/master-offices/:id", async (req, res) => {
  const officeId = Number(req.params.id);
  if (!officeId) {
    return res.status(400).json({ message: "A valid office is required." });
  }
  try {
    const actor = await loadOfficeActor(req.body?.userId);
    const description = String(req.body?.description || "").trim();
    if (!description) {
      return res.status(400).json({ message: "Description is required." });
    }
    const result = await pool.query(
      `UPDATE "MasterOffice"
       SET "Description" = $1
       WHERE "OfficeId" = $2
         AND "OrganizationId" = $3
       RETURNING "OfficeId", "Description"`,
      [description, officeId, actor.organizationId],
    );
    if (!result.rows[0]) {
      return res.status(404).json({ message: "Office was not found." });
    }
    return res.json(result.rows[0]);
  } catch (error) {
    return res.status(error.status || 500).json({ message: error.message });
  }
});

app.get("/api/report-stamp-options", async (req, res) => {
  try {
    await assertStampUser(req.query.userId);
    const [designations, offices] = await Promise.all([
      pool.query(
        `SELECT "DesignationId", "DesignationName"
         FROM "MasterDesignation"
         WHERE "OrganizationId" = 3
           AND COALESCE("MarkForDeletion", false) = false
         ORDER BY COALESCE("DOrder", 999999), "DesignationName"`,
      ),
      pool.query(
        `SELECT "OfficeId", "Description"
         FROM "MasterOffice"
         WHERE "OrganizationId" = 3
         ORDER BY "Description" ASC, "OfficeId" ASC`,
      ),
    ]);
    return res.json({
      designations: designations.rows,
      offices: offices.rows,
    });
  } catch (error) {
    return res.status(error.status || 500).json({ message: error.message });
  }
});

app.get("/api/report-stamp", async (req, res) => {
  try {
    const userId = await assertStampUser(req.query.userId);
    await ensureUserReportStampSchema();
    const result = await pool.query(
      `SELECT "DesignationId", "OfficeDescription", "Side"
       FROM "UserReportStamp"
       WHERE "UserId" = $1`,
      [userId],
    );
    return res.json({ stamp: result.rows[0] || null });
  } catch (error) {
    return res.status(error.status || 500).json({ message: error.message });
  }
});

app.post("/api/report-stamp", async (req, res) => {
  try {
    const userId = await assertStampUser(req.body?.userId);
    const designationId = Number(req.body?.designationId);
    const officeId = Number(req.body?.officeId);
    const side = String(req.body?.side || "").toLowerCase();
    if (!designationId) {
      return res.status(400).json({ message: "Select Designation." });
    }
    if (!officeId) {
      return res.status(400).json({ message: "Select Office." });
    }
    if (side !== "left" && side !== "right") {
      return res.status(400).json({ message: "Select Side Right or Left." });
    }
    const designation = await pool.query(
      `SELECT "DesignationId"
       FROM "MasterDesignation"
       WHERE "DesignationId" = $1
         AND "OrganizationId" = 3
         AND COALESCE("MarkForDeletion", false) = false`,
      [designationId],
    );
    if (!designation.rows[0]) {
      return res.status(400).json({ message: "Selected Designation was not found." });
    }
    const office = await pool.query(
      `SELECT "Description"
       FROM "MasterOffice"
       WHERE "OfficeId" = $1
         AND "OrganizationId" = 3`,
      [officeId],
    );
    if (!office.rows[0]) {
      return res.status(400).json({ message: "Selected Office was not found." });
    }
    await ensureUserReportStampSchema();
    await pool.query(
      `INSERT INTO "UserReportStamp"
         ("UserId", "DesignationId", "OfficeDescription", "Side")
       VALUES ($1, $2, $3, $4)
       ON CONFLICT ("UserId") DO UPDATE
         SET "DesignationId" = EXCLUDED."DesignationId",
             "OfficeDescription" = EXCLUDED."OfficeDescription",
             "Side" = EXCLUDED."Side"`,
      [
        userId,
        designationId,
        office.rows[0].Description || "",
        side,
      ],
    );
    return res.json({ message: "Stamp saved." });
  } catch (error) {
    return res.status(error.status || 500).json({ message: error.message });
  }
});

app.get("/api/branches", async (req, res) => {
  const organizationId = Number(req.query.organizationId);
  if (!organizationId) {
    return res
      .status(400)
      .json({ message: "organizationId query parameter is required." });
  }

  try {
    const result = await pool.query(
      `SELECT "BranchID", "OrganisationID", "BranchCode", "BranchName"
       FROM "MasterBranch"
       WHERE "OrganisationID" = $1
       ORDER BY COALESCE("DOrder", 999999), "BranchName"`,
      [organizationId],
    );
    return res.json(result.rows);
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
});

app.get("/api/master-designations", async (_req, res) => {
  try {
    const result = await pool.query(
      `SELECT d."DesignationId", d."OrganizationId", d."DesignationName",
              d."DesignationShortName", d."Remarks", d."DOrder", d."DOrder1",
              d."MarkForDeletion", d."BranchId",
              o."OrgCode", o."OrgName",
              b."BranchCode", b."BranchName"
       FROM "MasterDesignation" d
       INNER JOIN "MasterOrganization" o ON o."OrganizationId" = d."OrganizationId"
       LEFT JOIN "MasterBranch" b ON b."BranchID" = d."BranchId"
       ORDER BY COALESCE(d."DOrder", 999999), d."DesignationName"`,
    );
    return res.json(result.rows);
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
});

app.post("/api/master-designations", async (req, res) => {
  const {
    organizationId,
    designationName,
    designationShortName,
    remarks,
    dOrder,
    dOrder1,
    branchId,
    markForDeletion,
  } = req.body || {};

  if (!organizationId) {
    return res.status(400).json({ message: "Organization is required." });
  }
  if (!designationName || !String(designationName).trim()) {
    return res.status(400).json({ message: "Designation name is required." });
  }
  if (!designationShortName || !String(designationShortName).trim()) {
    return res
      .status(400)
      .json({ message: "Designation short name is required." });
  }

  try {
    const result = await pool.query(
      `INSERT INTO "MasterDesignation"
        ("OrganizationId", "DesignationName", "DesignationShortName",
         "Remarks", "DOrder", "DOrder1", "MarkForDeletion", "BranchId")
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
       RETURNING "DesignationId", "OrganizationId", "DesignationName",
                 "DesignationShortName", "Remarks", "DOrder", "DOrder1",
                 "MarkForDeletion", "BranchId"`,
      [
        Number(organizationId),
        String(designationName).trim(),
        String(designationShortName).trim(),
        remarks ? String(remarks).trim() : null,
        dOrder === "" || dOrder === null || dOrder === undefined
          ? null
          : Number(dOrder),
        dOrder1 === "" || dOrder1 === null || dOrder1 === undefined
          ? null
          : Number(dOrder1),
        Boolean(markForDeletion),
        branchId ? Number(branchId) : null,
      ],
    );
    return res.status(201).json({
      message: "Designation created successfully.",
      data: result.rows[0],
    });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
});

app.put("/api/master-designations/:id", async (req, res) => {
  const designationId = Number(req.params.id);
  if (!designationId) {
    return res.status(400).json({ message: "Valid designation id is required." });
  }

  const {
    organizationId,
    designationName,
    designationShortName,
    remarks,
    dOrder,
    dOrder1,
    branchId,
    markForDeletion,
  } = req.body || {};

  if (!organizationId) {
    return res.status(400).json({ message: "Organization is required." });
  }
  if (!designationName || !String(designationName).trim()) {
    return res.status(400).json({ message: "Designation name is required." });
  }
  if (!designationShortName || !String(designationShortName).trim()) {
    return res
      .status(400)
      .json({ message: "Designation short name is required." });
  }

  try {
    const result = await pool.query(
      `UPDATE "MasterDesignation"
       SET "OrganizationId" = $1,
           "DesignationName" = $2,
           "DesignationShortName" = $3,
           "Remarks" = $4,
           "DOrder" = $5,
           "DOrder1" = $6,
           "MarkForDeletion" = $7,
           "BranchId" = $8
       WHERE "DesignationId" = $9
       RETURNING "DesignationId", "OrganizationId", "DesignationName",
                 "DesignationShortName", "Remarks", "DOrder", "DOrder1",
                 "MarkForDeletion", "BranchId"`,
      [
        Number(organizationId),
        String(designationName).trim(),
        String(designationShortName).trim(),
        remarks ? String(remarks).trim() : null,
        dOrder === "" || dOrder === null || dOrder === undefined
          ? null
          : Number(dOrder),
        dOrder1 === "" || dOrder1 === null || dOrder1 === undefined
          ? null
          : Number(dOrder1),
        Boolean(markForDeletion),
        branchId ? Number(branchId) : null,
        designationId,
      ],
    );

    if (!result.rows[0]) {
      return res.status(404).json({ message: "Designation not found." });
    }

    return res.json({
      message: "Designation updated successfully.",
      data: result.rows[0],
    });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
});

app.get("/api/master-units", async (_req, res) => {
  try {
    const result = await pool.query(
      `SELECT "UnitId", "UnitName", "UnitShortName", "DOrder", "DOrder1",
              "Remarks", "MarkForDeletion"
       FROM "MasterUnit"
       ORDER BY "DOrder" ASC NULLS LAST, "UnitName" ASC`,
    );
    return res.json(result.rows);
  } catch (error) {
    console.error(error);
    return res.status(500).json({ message: error.message });
  }
});

app.post("/api/master-units", async (req, res) => {
  const {
    UnitName,
    UnitShortName,
    DOrder,
    DOrder1,
    Remarks,
    MarkForDeletion,
  } = req.body || {};

  if (!UnitName || !String(UnitName).trim()) {
    return res.status(400).json({ message: "UnitName is required." });
  }
  if (!UnitShortName || !String(UnitShortName).trim()) {
    return res.status(400).json({ message: "UnitShortName is required." });
  }

  try {
    const result = await pool.query(
      `INSERT INTO "MasterUnit"
       ("UnitName", "UnitShortName", "DOrder", "DOrder1", "Remarks", "MarkForDeletion")
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING "UnitId", "UnitName", "UnitShortName", "DOrder", "DOrder1",
                 "Remarks", "MarkForDeletion"`,
      [
        String(UnitName).trim(),
        String(UnitShortName).trim(),
        DOrder === "" || DOrder === null || DOrder === undefined
          ? null
          : Number(DOrder),
        DOrder1 === "" || DOrder1 === null || DOrder1 === undefined
          ? null
          : Number(DOrder1),
        Remarks ? String(Remarks).trim() : null,
        Boolean(MarkForDeletion),
      ],
    );
    return res.status(201).json(result.rows[0]);
  } catch (error) {
    console.error(error);
    return res.status(500).json({ message: error.message });
  }
});

app.put("/api/master-units/:id", async (req, res) => {
  const { id } = req.params;
  const {
    UnitName,
    UnitShortName,
    DOrder,
    DOrder1,
    Remarks,
    MarkForDeletion,
  } = req.body || {};

  if (!UnitName || !String(UnitName).trim()) {
    return res.status(400).json({ message: "UnitName is required." });
  }
  if (!UnitShortName || !String(UnitShortName).trim()) {
    return res.status(400).json({ message: "UnitShortName is required." });
  }

  try {
    const result = await pool.query(
      `UPDATE "MasterUnit"
       SET "UnitName" = $1,
           "UnitShortName" = $2,
           "DOrder" = $3,
           "DOrder1" = $4,
           "Remarks" = $5,
           "MarkForDeletion" = $6
       WHERE "UnitId" = $7
       RETURNING "UnitId", "UnitName", "UnitShortName", "DOrder", "DOrder1",
                 "Remarks", "MarkForDeletion"`,
      [
        String(UnitName).trim(),
        String(UnitShortName).trim(),
        DOrder === "" || DOrder === null || DOrder === undefined
          ? null
          : Number(DOrder),
        DOrder1 === "" || DOrder1 === null || DOrder1 === undefined
          ? null
          : Number(DOrder1),
        Remarks ? String(Remarks).trim() : null,
        Boolean(MarkForDeletion),
        Number(id),
      ],
    );

    if (!result.rows[0]) {
      return res.status(404).json({ message: "Unit not found." });
    }

    return res.json(result.rows[0]);
  } catch (error) {
    console.error(error);
    return res.status(500).json({ message: error.message });
  }
});

/** OrgAdmin / IndvUser NON-SSR region locks for Item Master. */
const ITEM_MASTER_ORG_ADMIN_REGION_ID = 3;
const ITEM_MASTER_INDV_USER_REGION_ID = 4;
const RA_COMPONENT_USER_CATEGORY_ID = 3;
const RA_COMPONENT_ORG_ADMIN_REGION_ID = 3;
const RA_COMPONENT_CATEGORY3_REGION_ID = 4;

/** R.A. Component and Extra Item R A, from MasterUser + MasterUserCategory. */
async function resolveRaComponentAccess(userId) {
  if (!userId) {
    return { error: { status: 400, message: "userId is required." } };
  }
  const result = await pool.query(
    `SELECT u."UserId", u."UserCategoryId", u."OrganizationId",
            uc."UserCategoryName", o."OrgCode"
     FROM "MasterUser" u
     INNER JOIN "MasterUserCategory" uc
       ON uc."UserCategoryId" = u."UserCategoryId"
     LEFT JOIN "MasterOrganization" o
       ON o."OrganizationId" = u."OrganizationId"
     WHERE u."UserId" = $1
       AND COALESCE(u."MarkForDeletion", false) = false`,
    [Number(userId)],
  );
  const actor = result.rows[0];
  if (!actor) {
    return { error: { status: 403, message: "User not found or inactive." } };
  }
  const category = normalizeUserCategoryName(actor.UserCategoryName);
  const isSuperAdmin = category === "superadmin";
  const isOrgAdmin = category === "orgadmin";
  const categoryId = Number(actor.UserCategoryId);
  let scope = null;
  if (isSuperAdmin) scope = "superadmin";
  else if (categoryId === RA_COMPONENT_USER_CATEGORY_ID) scope = "category3";
  else if (isOrgAdmin) scope = "orgadmin";
  if (!scope) {
    return {
      error: {
        status: 403,
        message: "R.A. Component is not available for this user.",
      },
    };
  }
  return {
    actor,
    scope,
    isSuperAdmin: scope === "superadmin",
    isOrgAdmin: scope === "orgadmin",
    orgCode: actor.OrgCode == null ? "" : String(actor.OrgCode).trim(),
  };
}

async function assertRaComponentItemAccess(auth, itemId) {
  if (!auth || auth.scope === "superadmin") return null;
  const itemResult = await pool.query(
    `SELECT "UserId", "RegionId", "ItemCode"
     FROM "MasterItem"
     WHERE "ItemId" = $1`,
    [Number(itemId)],
  );
  const item = itemResult.rows[0];
  if (!item) return { status: 404, message: "Item not found." };
  if (auth.scope === "category3") {
    if (
      Number(item.RegionId) !== RA_COMPONENT_CATEGORY3_REGION_ID ||
      Number(item.UserId) !== Number(auth.actor.UserId)
    ) {
      return {
        status: 403,
        message: "You can only manage R.A. Components for your own items.",
      };
    }
    return null;
  }
  const prefix = String(item.ItemCode || "").split("-")[0].trim();
  if (
    Number(item.RegionId) !== RA_COMPONENT_ORG_ADMIN_REGION_ID ||
    !auth.orgCode ||
    prefix.toUpperCase() !== auth.orgCode.toUpperCase()
  ) {
    return {
      status: 403,
      message:
        "You can only manage R.A. Components for your organization's items.",
    };
  }
  return null;
}

async function ensureMasterItemUserId() {
  await pool.query(`
    ALTER TABLE "MasterItem"
      ADD COLUMN IF NOT EXISTS "UserId" integer
  `);
}

/** Imported MaterialId values can sit ahead of the identity sequence. */
async function ensureMasterMaterialIdSequence() {
  const seqRes = await pool.query(`
    SELECT pg_get_serial_sequence('"MasterMaterial"', 'MaterialId') AS seq
  `);
  let seq = seqRes.rows[0]?.seq;
  if (!seq) {
    const alt = await pool.query(`
      SELECT c.relname AS seq
      FROM pg_class c
      JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE c.relkind = 'S'
        AND n.nspname = 'public'
        AND c.relname = 'MasterMaterial_MaterialId_seq'
      LIMIT 1
    `);
    seq = alt.rows[0]?.seq ? `public."${alt.rows[0].seq}"` : null;
  }
  if (!seq) {
    console.warn("MasterMaterial MaterialId sequence not found — skip sync.");
    return;
  }
  const maxRes = await pool.query(
    `SELECT COALESCE(MAX("MaterialId"), 0)::bigint AS max FROM "MasterMaterial"`,
  );
  await pool.query(
    `SELECT setval($1::regclass, GREATEST($2::bigint, 1), true)`,
    [seq, maxRes.rows[0].max],
  );
  console.log("MasterMaterial Id sequence ensured.");
}

/** Imported ItemId values can sit ahead of the identity sequence. */
async function ensureMasterItemIdSequence() {
  const seqRes = await pool.query(`
    SELECT pg_get_serial_sequence('"MasterItem"', 'ItemId') AS seq
  `);
  const seq = seqRes.rows[0]?.seq;
  if (!seq) return;
  const maxRes = await pool.query(
    `SELECT COALESCE(MAX("ItemId"), 0)::bigint AS max FROM "MasterItem"`,
  );
  await pool.query(
    `SELECT setval($1::regclass, GREATEST($2::bigint, 1), true)`,
    [seq, maxRes.rows[0].max],
  );
}

function normalizeUserCategoryName(name) {
  return String(name || "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "");
}

/** SSR Item Master is limited to SuperAdmin, looked up from MasterUserCategory. */
async function requireSsrItemMasterAccess(userId) {
  if (!userId) {
    return { error: { status: 400, message: "userId is required." } };
  }
  const result = await pool.query(
    `SELECT u."UserId", uc."UserCategoryName"
     FROM "MasterUser" u
     INNER JOIN "MasterUserCategory" uc
       ON uc."UserCategoryId" = u."UserCategoryId"
     WHERE u."UserId" = $1
       AND COALESCE(u."MarkForDeletion", false) = false`,
    [Number(userId)],
  );
  const actor = result.rows[0];
  if (!actor) {
    return { error: { status: 403, message: "User not found or inactive." } };
  }
  const category = normalizeUserCategoryName(actor.UserCategoryName);
  const isSuperAdmin = category === "superadmin";
  if (!isSuperAdmin) {
    return {
      error: {
        status: 403,
        message: "Only SuperAdmin can maintain SSR Item Master.",
      },
    };
  }
  return { actor, isSuperAdmin };
}

async function requireItemMasterAccess(userId) {
  if (!userId) {
    return { error: { status: 400, message: "userId is required." } };
  }
  const result = await pool.query(
    `SELECT u."UserId", u."OrganizationId", uc."UserCategoryName"
     FROM "MasterUser" u
     INNER JOIN "MasterUserCategory" uc
       ON uc."UserCategoryId" = u."UserCategoryId"
     WHERE u."UserId" = $1
       AND COALESCE(u."MarkForDeletion", false) = false`,
    [Number(userId)],
  );
  const actor = result.rows[0];
  if (!actor) {
    return { error: { status: 403, message: "User not found or inactive." } };
  }
  const category = normalizeUserCategoryName(actor.UserCategoryName);
  const isSuperAdmin = category === "superadmin";
  const isOrgAdmin = category === "orgadmin";
  const isIndvUser = category === "indvuser";
  if (!isSuperAdmin && !isOrgAdmin && !isIndvUser) {
    return {
      error: {
        status: 403,
        message:
          "Only SuperAdmin, OrgAdmin, or IndvUser can access Item Master.",
      },
    };
  }
  let allowedRegionId = null;
  if (isOrgAdmin) allowedRegionId = ITEM_MASTER_ORG_ADMIN_REGION_ID;
  if (isIndvUser) allowedRegionId = ITEM_MASTER_INDV_USER_REGION_ID;
  return {
    actor,
    isSuperAdmin,
    isOrgAdmin,
    isIndvUser,
    allowedRegionId,
  };
}

/** OrgAdmin may only access NON SSR items created by users in their organization. */
async function assertOrgAdminItemOwnership(auth, itemUserId) {
  if (!auth.isOrgAdmin) return null;
  const orgId = Number(auth.actor.OrganizationId);
  if (!orgId) {
    return {
      status: 403,
      message: "Organization is required for Organization Admin Item Master access.",
    };
  }
  if (itemUserId === null || itemUserId === undefined || itemUserId === "") {
    return {
      status: 403,
      message:
        "You can only view or edit NON SSR items entered by your organization.",
    };
  }
  const owner = await pool.query(
    `SELECT "OrganizationId" FROM "MasterUser" WHERE "UserId" = $1`,
    [Number(itemUserId)],
  );
  if (
    !owner.rows[0] ||
    Number(owner.rows[0].OrganizationId) !== orgId
  ) {
    return {
      status: 403,
      message:
        "You can only view or edit NON SSR items entered by your organization.",
    };
  }
  return null;
}

function escapeLikePattern(value) {
  return String(value).replace(/[\\%_]/g, "\\$&");
}

/** Next NON DSR Item Code: {OrgCode}-AR-{n}, counted per organization. */
async function nextOrgItemNumber(db, organizationId) {
  const orgResult = await db.query(
    `SELECT "OrgCode" FROM "MasterOrganization" WHERE "OrganizationId" = $1`,
    [Number(organizationId)],
  );
  const orgCode = String(orgResult.rows[0]?.OrgCode || "").trim();
  if (!orgCode) {
    const error = new Error(
      "Organization code is required to generate Item Code.",
    );
    error.status = 400;
    throw error;
  }

  await db.query(`SELECT pg_advisory_xact_lock(hashtext($1)::bigint)`, [
    `nondsr-item-${Number(organizationId)}`,
  ]);

  const prefix = `${orgCode}-AR-`;
  const existing = await db.query(
    `SELECT i."ItemNumber", i."ItemCode"
     FROM "MasterItem" i
     INNER JOIN "MasterUser" u ON u."UserId" = i."UserId"
     WHERE u."OrganizationId" = $1
       AND (
         i."ItemNumber" ILIKE $2 ESCAPE '\\'
         OR i."ItemCode" ILIKE $2 ESCAPE '\\'
       )`,
    [Number(organizationId), `${escapeLikePattern(prefix)}%`],
  );

  let max = 0;
  const prefixLower = prefix.toLowerCase();
  const consider = (raw) => {
    const value = String(raw || "").trim();
    if (!value.toLowerCase().startsWith(prefixLower)) return;
    const suffix = value.slice(prefix.length);
    if (!/^\d+$/.test(suffix)) return;
    const n = Number(suffix);
    if (n > max) max = n;
  };
  for (const row of existing.rows) {
    consider(row.ItemNumber);
    consider(row.ItemCode);
  }
  return `${prefix}${max + 1}`;
}

/** Next NON DSR Material Item Code: {OrgCode}-MR-{n}, counted per organization. */
async function nextOrgMaterialItemCode(db, organizationId) {
  const orgResult = await db.query(
    `SELECT "OrgCode" FROM "MasterOrganization" WHERE "OrganizationId" = $1`,
    [Number(organizationId)],
  );
  const orgCode = String(orgResult.rows[0]?.OrgCode || "").trim();
  if (!orgCode) {
    const error = new Error(
      "Organization code is required to generate Item Code.",
    );
    error.status = 400;
    throw error;
  }

  await db.query(`SELECT pg_advisory_xact_lock(hashtext($1)::bigint)`, [
    `nondsr-material-${Number(organizationId)}`,
  ]);

  const prefix = `${orgCode}-MR-`;
  const existing = await db.query(
    `SELECT m."ItemNumber", m."ItemCode"
     FROM "MasterMaterial" m
     INNER JOIN "MasterUser" u ON u."UserId" = m."UserId"
     WHERE u."OrganizationId" = $1
       AND (
         m."ItemNumber" ILIKE $2 ESCAPE '\\'
         OR m."ItemCode" ILIKE $2 ESCAPE '\\'
       )`,
    [Number(organizationId), `${escapeLikePattern(prefix)}%`],
  );

  let max = 0;
  const prefixLower = prefix.toLowerCase();
  const consider = (raw) => {
    const value = String(raw || "").trim();
    if (!value.toLowerCase().startsWith(prefixLower)) return;
    const suffix = value.slice(prefix.length);
    if (!/^\d+$/.test(suffix)) return;
    const n = Number(suffix);
    if (n > max) max = n;
  };
  for (const row of existing.rows) {
    consider(row.ItemNumber);
    consider(row.ItemCode);
  }
  return `${prefix}${max + 1}`;
}

function isNonDsrRegion(regionId) {
  const id = Number(regionId);
  return (
    id === ITEM_MASTER_ORG_ADMIN_REGION_ID ||
    id === ITEM_MASTER_INDV_USER_REGION_ID
  );
}

const MASTER_ITEM_SELECT = `
  SELECT i."ItemId", i."UserId", i."RegionId", i."CategoryId", i."SubCategoryId",
         i."SSRYearId", i."UnitId", i."ItemNumber", i."ItemDescription",
         i."ItemShortDescription", i."CompletedRate", i."LabourRate",
         i."PageNumber", i."MarkForDeletion",
         i."ItemCode", i."Number", i."SubNumber", i."ItemSpecification",
         to_char(i."EffectiveDate", 'YYYY-MM-DD') AS "EffectiveDate",
         r."SSRRegionShortName", r."SSRRegionName",
         c."SSRCategoryShortName", c."SSRCategoryName",
         sc."SSRSubCategoryShortName", sc."SSRSubCategoryName",
         y."Year" AS "SSRYear",
         u."UnitShortName", u."UnitName",
         mu."UserName", mu."UserLoginName",
         mu."OrganizationId" AS "CreatorOrganizationId"
  FROM "MasterItem" i
  LEFT JOIN "MasterSSRRegion" r ON r."SSRRegionId" = i."RegionId"
  LEFT JOIN "MasterSSRCategory" c ON c."SSRCategoryId" = i."CategoryId"
  LEFT JOIN "MasterSSRSubCategory" sc ON sc."SSRSubCategoryId" = i."SubCategoryId"
  LEFT JOIN "MasterYear" y ON y."YearId" = i."SSRYearId"
  LEFT JOIN "MasterUnit" u ON u."UnitId" = i."UnitId"
  LEFT JOIN "MasterUser" mu ON mu."UserId" = i."UserId"
`;

app.get("/api/master-items", async (req, res) => {
  const userId = Number(req.query.userId);
  const regionIdFilter =
    req.query.regionId !== undefined &&
    req.query.regionId !== null &&
    String(req.query.regionId).trim() !== ""
      ? Number(req.query.regionId)
      : null;
  const categoryIdFilter =
    req.query.categoryId !== undefined &&
    req.query.categoryId !== null &&
    String(req.query.categoryId).trim() !== ""
      ? Number(req.query.categoryId)
      : null;
  const subCategoryIdFilter =
    req.query.subCategoryId !== undefined &&
    req.query.subCategoryId !== null &&
    String(req.query.subCategoryId).trim() !== ""
      ? Number(req.query.subCategoryId)
      : null;
  const ssrYearIdFilter =
    req.query.ssrYearId !== undefined &&
    req.query.ssrYearId !== null &&
    String(req.query.ssrYearId).trim() !== ""
      ? Number(req.query.ssrYearId)
      : null;

  const auth = await requireItemMasterAccess(userId);
  if (auth.error) {
    return res.status(auth.error.status).json({ message: auth.error.message });
  }

  if (!regionIdFilter || !ssrYearIdFilter) {
    return res.status(400).json({
      message: "SSR Region and SSR Year are required to list items.",
    });
  }
  if (
    auth.allowedRegionId &&
    Number(auth.allowedRegionId) !== Number(regionIdFilter)
  ) {
    return res.status(403).json({
      message: "You can only list items for your allowed NON SSR region.",
    });
  }
  const organizationIdFilter =
    req.query.organizationId !== undefined &&
    req.query.organizationId !== null &&
    String(req.query.organizationId).trim() !== ""
      ? Number(req.query.organizationId)
      : null;
  const ownerUserIdFilter =
    req.query.ownerUserId !== undefined &&
    req.query.ownerUserId !== null &&
    String(req.query.ownerUserId).trim() !== ""
      ? Number(req.query.ownerUserId)
      : null;
  const superAdminOrgList =
    auth.isSuperAdmin && Number(regionIdFilter) === 3;
  const superAdminUserList =
    auth.isSuperAdmin && Number(regionIdFilter) === 4;
  if (superAdminOrgList && !organizationIdFilter) {
    return res.status(400).json({
      message: "Organisation is required for this SSR Region.",
    });
  }
  if (superAdminUserList && !ownerUserIdFilter) {
    return res.status(400).json({
      message: "User is required for this SSR Region.",
    });
  }

  try {
    await ensureMasterItemUserId();
    const params = [regionIdFilter, ssrYearIdFilter];
    let filterSql = ` WHERE i."RegionId" = $1
          AND i."SSRYearId" = $2`;
    if (categoryIdFilter) {
      params.push(categoryIdFilter);
      filterSql += ` AND i."CategoryId" = $${params.length}`;
    }
    if (subCategoryIdFilter) {
      params.push(subCategoryIdFilter);
      filterSql += ` AND i."SubCategoryId" = $${params.length}`;
    }
    if (superAdminOrgList) {
      params.push(organizationIdFilter);
      filterSql += `
          AND EXISTS (
            SELECT 1
            FROM "MasterUser" creator
            WHERE creator."UserId" = i."UserId"
              AND creator."OrganizationId" = $${params.length}
          )`;
    }
    if (superAdminUserList) {
      params.push(ownerUserIdFilter);
      filterSql += ` AND i."UserId" = $${params.length}`;
    }
    if (auth.isOrgAdmin) {
      const orgId = Number(auth.actor.OrganizationId);
      if (!orgId) {
        return res.status(403).json({
          message:
            "Organization is required for Organization Admin Item Master access.",
        });
      }
      params.push(orgId);
      filterSql += `
          AND EXISTS (
            SELECT 1
            FROM "MasterUser" creator
            WHERE creator."UserId" = i."UserId"
              AND creator."OrganizationId" = $${params.length}
          )`;
    }
    const sql =
      MASTER_ITEM_SELECT +
      filterSql +
      `
        ORDER BY
          CASE WHEN COALESCE(i."ItemCode", '') = '' THEN 1 ELSE 0 END,
          regexp_replace(COALESCE(i."ItemCode", ''), '\\d+$', '') ASC,
          COALESCE(substring(i."ItemCode" from '(\\d+)$')::bigint, 0) ASC,
          i."ItemCode" ASC NULLS LAST,
          i."ItemId" ASC
        LIMIT 500`;
    const result = await pool.query(sql, params);
    return res.json({
      data: result.rows,
      meta: {
        isSuperAdmin: auth.isSuperAdmin,
        isOrgAdmin: auth.isOrgAdmin,
        isIndvUser: auth.isIndvUser,
        allowedRegionId: auth.allowedRegionId,
        organizationId: auth.actor.OrganizationId || null,
      },
    });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ message: error.message });
  }
});

app.get("/api/master-items/next-number", async (req, res) => {
  const auth = await requireItemMasterAccess(Number(req.query.userId));
  if (auth.error) {
    return res.status(auth.error.status).json({ message: auth.error.message });
  }
  const orgId = Number(auth.actor.OrganizationId);
  if (!orgId) {
    return res.status(400).json({
      message: "Organization is required to generate Item Code.",
    });
  }
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const itemCode = await nextOrgItemNumber(client, orgId);
    await client.query("ROLLBACK");
    return res.json({ itemCode, organizationId: orgId });
  } catch (error) {
    try {
      await client.query("ROLLBACK");
    } catch (_) {
      /* already closed */
    }
    console.error(error);
    return res
      .status(error.status || 500)
      .json({ message: error.message });
  } finally {
    client.release();
  }
});

app.get("/api/master-items/:id", async (req, res) => {
  const userId = Number(req.query.userId);
  const itemId = Number(req.params.id);
  if (!itemId) {
    return res.status(400).json({ message: "Valid ItemId is required." });
  }

  const auth = await requireItemMasterAccess(userId);
  if (auth.error) {
    return res.status(auth.error.status).json({ message: auth.error.message });
  }

  try {
    await ensureMasterItemUserId();
    const params = [itemId];
    let sql = `${MASTER_ITEM_SELECT} WHERE i."ItemId" = $1`;
    if (auth.allowedRegionId) {
      params.push(auth.allowedRegionId);
      sql += ` AND i."RegionId" = $${params.length}`;
    }
    const result = await pool.query(sql, params);
    if (!result.rows[0]) {
      return res.status(404).json({ message: "Item not found." });
    }
    const ownershipError = await assertOrgAdminItemOwnership(
      auth,
      result.rows[0].UserId,
    );
    if (ownershipError) {
      return res
        .status(ownershipError.status)
        .json({ message: ownershipError.message });
    }
    return res.json(result.rows[0]);
  } catch (error) {
    console.error(error);
    return res.status(500).json({ message: error.message });
  }
});

function parseOptionalNumber(value) {
  if (value === "" || value === null || value === undefined) return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function todayIsoDate() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function parseItemEffectiveDate(value) {
  const text = String(value || "").trim().slice(0, 10);
  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) return text;
  return todayIsoDate();
}

function parseOptionalBool(value) {
  if (value === true || value === "true" || value === 1 || value === "1") {
    return true;
  }
  if (value === false || value === "false" || value === 0 || value === "0") {
    return false;
  }
  return null;
}

app.post("/api/master-items", async (req, res) => {
  const body = req.body || {};
  const actingUserId = Number(body.actingUserId || body.userId);
  const auth = await requireItemMasterAccess(actingUserId);
  if (auth.error) {
    return res.status(auth.error.status).json({ message: auth.error.message });
  }

  const regionId = Number(body.RegionId || body.regionId);
  if (!regionId) {
    return res.status(400).json({ message: "Region is required." });
  }
  if (auth.allowedRegionId && Number(auth.allowedRegionId) !== regionId) {
    return res.status(403).json({
      message: auth.isOrgAdmin
        ? "Organization Admins can only add data for NON SSR items (Region Id 3)."
        : "Individual Users can only add data for NON SSR items (Region Id 4).",
    });
  }
  if (!body.ItemDescription || !String(body.ItemDescription).trim()) {
    return res.status(400).json({ message: "Item Description is required." });
  }
  if (String(body.ItemShortDescription || "").trim().length > 150) {
    return res.status(400).json({
      message: "Item Short Description must be at most 150 characters.",
    });
  }
  const autoItemNumber =
    isNonDsrRegion(regionId) || auth.isOrgAdmin || auth.isIndvUser;
  const typedItemNumber = String(body.ItemNumber || "").trim();
  if (!typedItemNumber) {
    return res.status(400).json({ message: "Item Number is required." });
  }
  if (typedItemNumber.length > 50) {
    return res.status(400).json({
      message: "Item Number must be at most 50 characters.",
    });
  }

  const client = await pool.connect();
  try {
    await ensureMasterItemUserId();
    await ensureMasterItemIdSequence();
    await client.query("BEGIN");
    let itemNumber;
    let itemCode;
    if (autoItemNumber) {
      const orgId = Number(auth.actor.OrganizationId);
      if (!orgId) {
        await client.query("ROLLBACK");
        return res.status(400).json({
          message: "Organization is required to generate Item Code.",
        });
      }
      itemCode = await nextOrgItemNumber(client, orgId);
      itemNumber = typedItemNumber;
    } else {
      itemNumber = typedItemNumber;
      itemCode = String(body.ItemCode || "").trim();
    }
    if (itemCode.length > 20) {
      await client.query("ROLLBACK");
      return res.status(400).json({
        message: "Item Code must be at most 20 characters.",
      });
    }
    const result = await client.query(
      `INSERT INTO "MasterItem"
        ("UserId", "RegionId", "CategoryId", "SubCategoryId", "SSRYearId", "UnitId",
         "ItemNumber", "ItemCode", "ItemDescription", "ItemShortDescription",
         "CompletedRate", "LabourRate", "PageNumber", "EffectiveDate", "MarkForDeletion")
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)
       RETURNING "ItemId"`,
      [
        Number(auth.actor.UserId),
        regionId,
        parseOptionalNumber(body.CategoryId),
        parseOptionalNumber(body.SubCategoryId),
        parseOptionalNumber(body.SSRYearId),
        parseOptionalNumber(body.UnitId),
        itemNumber || "",
        itemCode || null,
        String(body.ItemDescription).trim(),
        body.ItemShortDescription
          ? String(body.ItemShortDescription).trim()
          : null,
        parseOptionalNumber(body.CompletedRate),
        parseOptionalNumber(body.LabourRate),
        null,
        parseItemEffectiveDate(body.EffectiveDate),
        false,
      ],
    );
    const createdId = result.rows[0].ItemId;
    await client.query("COMMIT");
    const joined = await pool.query(
      `${MASTER_ITEM_SELECT} WHERE i."ItemId" = $1`,
      [createdId],
    );
    return res.status(201).json({
      message: "Item created successfully.",
      data: joined.rows[0],
    });
  } catch (error) {
    try {
      await client.query("ROLLBACK");
    } catch (_) {
      /* already closed */
    }
    console.error(error);
    return res
      .status(error.status || 500)
      .json({ message: error.message });
  } finally {
    client.release();
  }
});

app.put("/api/master-items/:id", async (req, res) => {
  const itemId = Number(req.params.id);
  const body = req.body || {};
  const actingUserId = Number(body.actingUserId || body.userId);
  if (!itemId) {
    return res.status(400).json({ message: "Valid ItemId is required." });
  }

  const auth = await requireItemMasterAccess(actingUserId);
  if (auth.error) {
    return res.status(auth.error.status).json({ message: auth.error.message });
  }

  try {
    await ensureMasterItemUserId();
    const existing = await pool.query(
      `SELECT "ItemId", "RegionId", "UserId", "ItemNumber", "ItemCode"
       FROM "MasterItem" WHERE "ItemId" = $1`,
      [itemId],
    );
    if (!existing.rows[0]) {
      return res.status(404).json({ message: "Item not found." });
    }
    if (
      auth.allowedRegionId &&
      Number(existing.rows[0].RegionId) !== Number(auth.allowedRegionId)
    ) {
      return res.status(403).json({
        message: "You can only update NON SSR items for your allowed region.",
      });
    }
    const ownershipError = await assertOrgAdminItemOwnership(
      auth,
      existing.rows[0].UserId,
    );
    if (ownershipError) {
      return res
        .status(ownershipError.status)
        .json({ message: ownershipError.message });
    }

    const regionId = Number(body.RegionId || body.regionId);
    if (!regionId) {
      return res.status(400).json({ message: "Region is required." });
    }
    if (auth.allowedRegionId && Number(auth.allowedRegionId) !== regionId) {
      return res.status(403).json({
        message: "You cannot change Region outside your allowed NON SSR region.",
      });
    }
    if (!body.ItemDescription || !String(body.ItemDescription).trim()) {
      return res.status(400).json({ message: "Item Description is required." });
    }
    if (String(body.ItemShortDescription || "").trim().length > 150) {
      return res.status(400).json({
        message: "Item Short Description must be at most 150 characters.",
      });
    }
    const keepGeneratedCode =
      isNonDsrRegion(regionId) ||
      isNonDsrRegion(existing.rows[0].RegionId) ||
      auth.isOrgAdmin ||
      auth.isIndvUser;
    const existingCode = String(existing.rows[0].ItemCode || "").trim();
    const existingNumber = String(existing.rows[0].ItemNumber || "").trim();
    const generatedCode = /^.+-AR-\d+$/i;
    let itemCode;
    let itemNumber;
    if (keepGeneratedCode) {
      if (generatedCode.test(existingCode)) {
        itemCode = existingCode;
      } else if (!existingCode && generatedCode.test(existingNumber)) {
        itemCode = existingNumber;
      } else {
        itemCode = existingCode;
      }
      itemNumber = String(body.ItemNumber || "").trim();
    } else {
      itemNumber = String(body.ItemNumber || "").trim();
      itemCode = String(body.ItemCode || "").trim();
    }
    if (!itemNumber) {
      return res.status(400).json({ message: "Item Number is required." });
    }
    if (itemNumber.length > 50) {
      return res.status(400).json({
        message: "Item Number must be at most 50 characters.",
      });
    }
    if (itemCode.length > 20) {
      return res.status(400).json({
        message: "Item Code must be at most 20 characters.",
      });
    }
    await pool.query(
      `UPDATE "MasterItem"
       SET "RegionId" = $1,
           "CategoryId" = $2,
           "SubCategoryId" = $3,
           "SSRYearId" = $4,
           "UnitId" = $5,
           "ItemNumber" = $6,
           "ItemCode" = $7,
           "ItemDescription" = $8,
           "ItemShortDescription" = $9,
           "CompletedRate" = $10,
           "LabourRate" = $11,
           "EffectiveDate" = $12,
           "MarkForDeletion" = false
       WHERE "ItemId" = $13`,
      [
        regionId,
        parseOptionalNumber(body.CategoryId),
        parseOptionalNumber(body.SubCategoryId),
        parseOptionalNumber(body.SSRYearId),
        parseOptionalNumber(body.UnitId),
        itemNumber || "",
        itemCode || null,
        String(body.ItemDescription).trim(),
        body.ItemShortDescription
          ? String(body.ItemShortDescription).trim()
          : null,
        parseOptionalNumber(body.CompletedRate),
        parseOptionalNumber(body.LabourRate),
        parseItemEffectiveDate(body.EffectiveDate),
        itemId,
      ],
    );

    const joined = await pool.query(
      `${MASTER_ITEM_SELECT} WHERE i."ItemId" = $1`,
      [itemId],
    );
    return res.json({
      message: "Item updated successfully.",
      data: joined.rows[0],
    });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ message: error.message });
  }
});

/** OrgAdmin may only access NON SSR materials created by users in their organization. */
async function assertOrgAdminMaterialOwnership(auth, materialUserId) {
  if (!auth.isOrgAdmin) return null;
  const orgId = Number(auth.actor.OrganizationId);
  if (!orgId) {
    return {
      status: 403,
      message:
        "Organization is required for Organization Admin material access.",
    };
  }
  if (
    materialUserId === null ||
    materialUserId === undefined ||
    materialUserId === ""
  ) {
    return {
      status: 403,
      message:
        "You can only view or edit NON SSR materials entered by your organization.",
    };
  }
  const owner = await pool.query(
    `SELECT "OrganizationId" FROM "MasterUser" WHERE "UserId" = $1`,
    [Number(materialUserId)],
  );
  if (!owner.rows[0] || Number(owner.rows[0].OrganizationId) !== orgId) {
    return {
      status: 403,
      message:
        "You can only view or edit NON SSR materials entered by your organization.",
    };
  }
  return null;
}

function parseMaterialFactor(value, fallback) {
  if (value === "" || value === null || value === undefined) return fallback;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

const MASTER_MATERIAL_SELECT = `
  SELECT m."MaterialId", m."UserId", m."SSRRegionId", m."CategoryId",
         m."SubCategoryId", m."YearId", m."ItemCode", m."ItemNumber",
         m."MaterialDescription", m."MaterialShortDescription",
         m."MaterialUnitId", m."MaterialLocalUnitId",
         m."ConversionFactor", m."MaterialLoadFactor", m."IsManual",
         m."MaterialRate", m."Remarks",
         r."SSRRegionShortName", r."SSRRegionName",
         c."SSRCategoryShortName", c."SSRCategoryName",
         sc."SSRSubCategoryShortName", sc."SSRSubCategoryName",
         y."Year" AS "SSRYear",
         u."UnitShortName" AS "MaterialUnitShortName",
         u."UnitName" AS "MaterialUnitName",
         lu."UnitShortName" AS "MaterialLocalUnitShortName",
         lu."UnitName" AS "MaterialLocalUnitName",
         mu."UserName", mu."UserLoginName",
         mu."OrganizationId" AS "CreatorOrganizationId"
  FROM "MasterMaterial" m
  LEFT JOIN "MasterSSRRegion" r ON r."SSRRegionId" = m."SSRRegionId"
  LEFT JOIN "MasterSSRCategory" c ON c."SSRCategoryId" = m."CategoryId"
  LEFT JOIN "MasterSSRSubCategory" sc
    ON sc."SSRSubCategoryId" = m."SubCategoryId"
  LEFT JOIN "MasterYear" y ON y."YearId" = m."YearId"
  LEFT JOIN "MasterUnit" u ON u."UnitId" = m."MaterialUnitId"
  LEFT JOIN "MasterUnit" lu ON lu."UnitId" = m."MaterialLocalUnitId"
  LEFT JOIN "MasterUser" mu ON mu."UserId" = m."UserId"
`;

app.get("/api/non-dsr-materials", async (req, res) => {
  const userId = Number(req.query.userId);
  const regionIdFilter =
    req.query.regionId !== undefined &&
    req.query.regionId !== null &&
    String(req.query.regionId).trim() !== ""
      ? Number(req.query.regionId)
      : null;
  const categoryIdFilter =
    req.query.categoryId !== undefined &&
    req.query.categoryId !== null &&
    String(req.query.categoryId).trim() !== ""
      ? Number(req.query.categoryId)
      : null;
  const subCategoryIdFilter =
    req.query.subCategoryId !== undefined &&
    req.query.subCategoryId !== null &&
    String(req.query.subCategoryId).trim() !== ""
      ? Number(req.query.subCategoryId)
      : null;
  const ssrYearIdFilter =
    req.query.ssrYearId !== undefined &&
    req.query.ssrYearId !== null &&
    String(req.query.ssrYearId).trim() !== ""
      ? Number(req.query.ssrYearId)
      : null;

  const auth = await requireItemMasterAccess(userId);
  if (auth.error) {
    return res.status(auth.error.status).json({ message: auth.error.message });
  }
  if (!regionIdFilter) {
    return res.status(400).json({
      message: "SSR Region is required to list materials.",
    });
  }
  if (
    auth.allowedRegionId &&
    Number(auth.allowedRegionId) !== Number(regionIdFilter)
  ) {
    return res.status(403).json({
      message: "You can only list materials for your allowed NON SSR region.",
    });
  }
  const organizationIdFilter =
    req.query.organizationId !== undefined &&
    req.query.organizationId !== null &&
    String(req.query.organizationId).trim() !== ""
      ? Number(req.query.organizationId)
      : null;
  const ownerUserIdFilter =
    req.query.ownerUserId !== undefined &&
    req.query.ownerUserId !== null &&
    String(req.query.ownerUserId).trim() !== ""
      ? Number(req.query.ownerUserId)
      : null;
  const superAdminOrgList =
    auth.isSuperAdmin && Number(regionIdFilter) === 3;
  const superAdminUserList =
    auth.isSuperAdmin && Number(regionIdFilter) === 4;
  if (superAdminOrgList && !organizationIdFilter) {
    return res.status(400).json({
      message: "Organisation is required for this SSR Region.",
    });
  }
  if (superAdminUserList && !ownerUserIdFilter) {
    return res.status(400).json({
      message: "User is required for this SSR Region.",
    });
  }

  try {
    const params = [regionIdFilter];
    let filterSql = ` WHERE m."SSRRegionId" = $1`;
    if (ssrYearIdFilter) {
      params.push(ssrYearIdFilter);
      filterSql += ` AND (m."YearId" = $${params.length} OR m."YearId" IS NULL)`;
    }
    if (categoryIdFilter) {
      params.push(categoryIdFilter);
      filterSql += ` AND m."CategoryId" = $${params.length}`;
    }
    if (subCategoryIdFilter) {
      params.push(subCategoryIdFilter);
      filterSql += ` AND m."SubCategoryId" = $${params.length}`;
    }
    if (superAdminOrgList) {
      params.push(organizationIdFilter);
      filterSql += `
          AND EXISTS (
            SELECT 1
            FROM "MasterUser" creator
            WHERE creator."UserId" = m."UserId"
              AND creator."OrganizationId" = $${params.length}
          )`;
    }
    if (superAdminUserList) {
      params.push(ownerUserIdFilter);
      filterSql += ` AND m."UserId" = $${params.length}`;
    }
    if (auth.isOrgAdmin) {
      const orgId = Number(auth.actor.OrganizationId);
      if (!orgId) {
        return res.status(403).json({
          message:
            "Organization is required for Organization Admin material access.",
        });
      }
      params.push(orgId);
      filterSql += `
          AND EXISTS (
            SELECT 1
            FROM "MasterUser" creator
            WHERE creator."UserId" = m."UserId"
              AND creator."OrganizationId" = $${params.length}
          )`;
    }
    const result = await pool.query(
      MASTER_MATERIAL_SELECT +
        filterSql +
        `
        ORDER BY
          CASE WHEN COALESCE(m."ItemCode", '') = '' THEN 1 ELSE 0 END,
          regexp_replace(COALESCE(m."ItemCode", ''), '\\d+$', '') ASC,
          COALESCE(substring(m."ItemCode" from '(\\d+)$')::bigint, 0) ASC,
          m."ItemCode" ASC NULLS LAST,
          m."MaterialId" ASC
        LIMIT 500`,
      params,
    );
    return res.json({
      data: result.rows,
      meta: {
        isSuperAdmin: auth.isSuperAdmin,
        isOrgAdmin: auth.isOrgAdmin,
        isIndvUser: auth.isIndvUser,
        allowedRegionId: auth.allowedRegionId,
        organizationId: auth.actor.OrganizationId || null,
      },
    });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ message: error.message });
  }
});

app.get("/api/non-dsr-materials/next-number", async (req, res) => {
  const auth = await requireItemMasterAccess(Number(req.query.userId));
  if (auth.error) {
    return res.status(auth.error.status).json({ message: auth.error.message });
  }
  const orgId = Number(auth.actor.OrganizationId);
  if (!orgId) {
    return res.status(400).json({
      message: "Organization is required to generate Item Code.",
    });
  }
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const itemCode = await nextOrgMaterialItemCode(client, orgId);
    await client.query("ROLLBACK");
    return res.json({ itemCode, organizationId: orgId });
  } catch (error) {
    try {
      await client.query("ROLLBACK");
    } catch (_) {
      /* already closed */
    }
    console.error(error);
    return res.status(error.status || 500).json({ message: error.message });
  } finally {
    client.release();
  }
});

function readNonDsrMaterialBody(body) {
  const description = String(body.MaterialDescription || "").trim();
  const shortDescription = String(body.MaterialShortDescription || "").trim();
  const itemNumber = String(body.ItemNumber || "").trim();
  const remarks = String(body.Remarks || "").trim();
  const conversionFactor = parseMaterialFactor(body.ConversionFactor, 1);
  const loadFactor = parseMaterialFactor(body.MaterialLoadFactor, 0);
  return {
    description,
    shortDescription,
    itemNumber,
    remarks,
    conversionFactor,
    loadFactor,
    isManual: parseOptionalBool(body.IsManual) === true,
    materialRate: parseOptionalNumber(body.MaterialRate),
    unitId: parseOptionalNumber(body.MaterialUnitId),
    localUnitId: parseOptionalNumber(body.MaterialLocalUnitId),
    yearId: parseOptionalNumber(body.YearId || body.SSRYearId),
  };
}

function validateNonDsrMaterialFields(fields) {
  if (!fields.description) return "Material Description is required.";
  if (fields.description.length > 500) {
    return "Material Description must be at most 500 characters.";
  }
  if (fields.shortDescription.length > 110) {
    return "Material Short Description must be at most 110 characters.";
  }
  if (!fields.yearId) return "SSR Year is required.";
  if (!fields.itemNumber) return "Item Number is required.";
  if (fields.itemNumber.length > 50) {
    return "Item Number must be at most 50 characters.";
  }
  if (!fields.unitId) return "Unit is required.";
  if (!fields.localUnitId) return "Local Unit is required.";
  if (fields.conversionFactor === null) {
    return "Conversion Factor must be a number.";
  }
  if (fields.loadFactor === null) return "Load Factor must be a number.";
  if (fields.remarks.length > 100) {
    return "Remarks must be at most 100 characters.";
  }
  return "";
}

app.post("/api/non-dsr-materials", async (req, res) => {
  const body = req.body || {};
  const actingUserId = Number(body.actingUserId || body.userId);
  const auth = await requireItemMasterAccess(actingUserId);
  if (auth.error) {
    return res.status(auth.error.status).json({ message: auth.error.message });
  }

  const regionId = Number(body.SSRRegionId || body.RegionId || body.regionId);
  if (!regionId) {
    return res.status(400).json({ message: "Region is required." });
  }
  if (auth.allowedRegionId && Number(auth.allowedRegionId) !== regionId) {
    return res.status(403).json({
      message: auth.isOrgAdmin
        ? "Organization Admins can only add data for NON SSR materials (Region Id 3)."
        : "Individual Users can only add data for NON SSR materials (Region Id 4).",
    });
  }
  const fields = readNonDsrMaterialBody(body);
  const fieldError = validateNonDsrMaterialFields(fields);
  if (fieldError) return res.status(400).json({ message: fieldError });

  const autoItemCode =
    isNonDsrRegion(regionId) || auth.isOrgAdmin || auth.isIndvUser;
  const client = await pool.connect();
  try {
    await ensureMasterMaterialIdSequence();
    await client.query("BEGIN");
    let itemCode;
    if (autoItemCode) {
      const orgId = Number(auth.actor.OrganizationId);
      if (!orgId) {
        await client.query("ROLLBACK");
        return res.status(400).json({
          message: "Organization is required to generate Item Code.",
        });
      }
      itemCode = await nextOrgMaterialItemCode(client, orgId);
    } else {
      itemCode = String(body.ItemCode || "").trim();
    }
    if (itemCode.length > 20) {
      await client.query("ROLLBACK");
      return res.status(400).json({
        message: "Item Code must be at most 20 characters.",
      });
    }
    const result = await client.query(
      `INSERT INTO "MasterMaterial"
        ("SSRRegionId", "MaterialDescription", "MaterialShortDescription",
         "MaterialUnitId", "MaterialLocalUnitId", "ConversionFactor",
         "MaterialLoadFactor", "IsManual", "UserId", "ItemCode", "ItemNumber",
         "CategoryId", "SubCategoryId", "YearId", "MaterialRate", "Remarks")
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16)
       RETURNING "MaterialId"`,
      [
        regionId,
        fields.description,
        fields.shortDescription,
        fields.unitId,
        fields.localUnitId,
        fields.conversionFactor,
        fields.loadFactor,
        fields.isManual,
        Number(auth.actor.UserId),
        itemCode || null,
        fields.itemNumber,
        parseOptionalNumber(body.CategoryId),
        parseOptionalNumber(body.SubCategoryId),
        fields.yearId,
        fields.materialRate,
        fields.remarks || null,
      ],
    );
    const createdId = result.rows[0].MaterialId;
    await client.query("COMMIT");
    const joined = await pool.query(
      `${MASTER_MATERIAL_SELECT} WHERE m."MaterialId" = $1`,
      [createdId],
    );
    return res.status(201).json({
      message: "Material created successfully.",
      data: joined.rows[0],
    });
  } catch (error) {
    try {
      await client.query("ROLLBACK");
    } catch (_) {
      /* already closed */
    }
    console.error(error);
    return res.status(error.status || 500).json({ message: error.message });
  } finally {
    client.release();
  }
});

app.put("/api/non-dsr-materials/:id", async (req, res) => {
  const materialId = Number(req.params.id);
  const body = req.body || {};
  const actingUserId = Number(body.actingUserId || body.userId);
  if (!materialId) {
    return res.status(400).json({ message: "Valid MaterialId is required." });
  }
  const auth = await requireItemMasterAccess(actingUserId);
  if (auth.error) {
    return res.status(auth.error.status).json({ message: auth.error.message });
  }

  try {
    const existing = await pool.query(
      `SELECT "MaterialId", "SSRRegionId", "UserId", "ItemNumber", "ItemCode"
       FROM "MasterMaterial" WHERE "MaterialId" = $1`,
      [materialId],
    );
    if (!existing.rows[0]) {
      return res.status(404).json({ message: "Material not found." });
    }
    if (
      auth.allowedRegionId &&
      Number(existing.rows[0].SSRRegionId) !== Number(auth.allowedRegionId)
    ) {
      return res.status(403).json({
        message:
          "You can only update NON SSR materials for your allowed region.",
      });
    }
    const ownershipError = await assertOrgAdminMaterialOwnership(
      auth,
      existing.rows[0].UserId,
    );
    if (ownershipError) {
      return res
        .status(ownershipError.status)
        .json({ message: ownershipError.message });
    }

    const regionId = Number(body.SSRRegionId || body.RegionId || body.regionId);
    if (!regionId) {
      return res.status(400).json({ message: "Region is required." });
    }
    if (auth.allowedRegionId && Number(auth.allowedRegionId) !== regionId) {
      return res.status(403).json({
        message:
          "You cannot change Region outside your allowed NON SSR region.",
      });
    }
    const fields = readNonDsrMaterialBody(body);
    const fieldError = validateNonDsrMaterialFields(fields);
    if (fieldError) return res.status(400).json({ message: fieldError });

    const keepGeneratedCode =
      isNonDsrRegion(regionId) ||
      isNonDsrRegion(existing.rows[0].SSRRegionId) ||
      auth.isOrgAdmin ||
      auth.isIndvUser;
    const existingCode = String(existing.rows[0].ItemCode || "").trim();
    const existingNumber = String(existing.rows[0].ItemNumber || "").trim();
    const generatedCode = /^.+-MR-\d+$/i;
    let itemCode;
    if (keepGeneratedCode) {
      if (generatedCode.test(existingCode)) itemCode = existingCode;
      else if (!existingCode && generatedCode.test(existingNumber)) {
        itemCode = existingNumber;
      } else itemCode = existingCode;
    } else {
      itemCode = String(body.ItemCode || "").trim();
    }
    if (itemCode.length > 20) {
      return res.status(400).json({
        message: "Item Code must be at most 20 characters.",
      });
    }

    await pool.query(
      `UPDATE "MasterMaterial"
       SET "SSRRegionId" = $1,
           "CategoryId" = $2,
           "SubCategoryId" = $3,
           "YearId" = $4,
           "ItemNumber" = $5,
           "ItemCode" = $6,
           "MaterialDescription" = $7,
           "MaterialShortDescription" = $8,
           "MaterialUnitId" = $9,
           "MaterialLocalUnitId" = $10,
           "ConversionFactor" = $11,
           "MaterialLoadFactor" = $12,
           "IsManual" = $13,
           "MaterialRate" = $14,
           "Remarks" = $15
       WHERE "MaterialId" = $16`,
      [
        regionId,
        parseOptionalNumber(body.CategoryId),
        parseOptionalNumber(body.SubCategoryId),
        fields.yearId,
        fields.itemNumber,
        itemCode || null,
        fields.description,
        fields.shortDescription,
        fields.unitId,
        fields.localUnitId,
        fields.conversionFactor,
        fields.loadFactor,
        fields.isManual,
        fields.materialRate,
        fields.remarks || null,
        materialId,
      ],
    );
    const joined = await pool.query(
      `${MASTER_MATERIAL_SELECT} WHERE m."MaterialId" = $1`,
      [materialId],
    );
    return res.json({
      message: "Material updated successfully.",
      data: joined.rows[0],
    });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ message: error.message });
  }
});

app.delete("/api/delete-selected-items", async (req, res) => {
  const workId = Number(req.query.workId || req.query.projectId);
  const subWorkId = Number(req.query.subWorkId);
  let rawIds = req.query.workAbstractIds || req.query.deleteItems;

  if (!Array.isArray(rawIds)) {
    rawIds = rawIds != null && rawIds !== "" ? [rawIds] : [];
  }
  const workAbstractIds = [
    ...new Set(rawIds.map((id) => Number(id)).filter((id) => id > 0)),
  ];

  if (!workId || !subWorkId) {
    return res.status(400).json({
      message: "workId and subWorkId are required.",
    });
  }
  if (!workAbstractIds.length) {
    return res.status(400).json({
      message: "Select at least one checked item to delete.",
    });
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    const abstracts = await client.query(
      `SELECT "WorkAbstractId", "ItemId"
       FROM "WorkAbstract"
       WHERE "WorkId" = $1
         AND "SubWorkId" = $2
         AND "ItemId" IN (
           SELECT "ItemId" FROM "WorkAbstract"
           WHERE "WorkId" = $1
             AND "SubWorkId" = $2
             AND "WorkAbstractId" = ANY($3::int[])
         )`,
      [workId, subWorkId, workAbstractIds],
    );

    if (!abstracts.rows.length) {
      await client.query("ROLLBACK");
      return res.status(404).json({
        message: "No matching checked items found for this Work and Sub Work.",
      });
    }

    const abstractIds = abstracts.rows.map((r) => Number(r.WorkAbstractId));
    const itemIds = [
      ...new Set(abstracts.rows.map((r) => Number(r.ItemId)).filter((id) => id > 0)),
    ];

    // 1) Measurements for these abstract rows only
    await client.query(
      `DELETE FROM "WorkMeasurement"
       WHERE "WorkAbstractId" = ANY($1::int[])`,
      [abstractIds],
    );

    // 2) Abstract rows for this Work + Sub Work only
    await client.query(
      `DELETE FROM "WorkAbstract"
       WHERE "WorkId" = $1
         AND "SubWorkId" = $2
         AND "WorkAbstractId" = ANY($3::int[])`,
      [workId, subWorkId, abstractIds],
    );

    // 3) WorkMaterial only when ItemId is no longer used by any Sub Work of this Work
    let materialsDeleted = 0;
    for (const itemId of itemIds) {
      const stillUsed = await client.query(
        `SELECT 1
         FROM "WorkAbstract"
         WHERE "WorkId" = $1 AND "ItemId" = $2
         LIMIT 1`,
        [workId, itemId],
      );
      if (stillUsed.rows.length > 0) continue;

      const matDel = await client.query(
        `DELETE FROM "WorkMaterial"
         WHERE "WorkId" = $1 AND "ItemId" = $2`,
        [workId, itemId],
      );
      materialsDeleted += matDel.rowCount || 0;
    }

    await renumberWorkAbstractSequences(workId, subWorkId, client);
    await client.query("COMMIT");

    return res.status(200).json({
      message: `Deleted ${itemIds.length} checked item(s) successfully.`,
      deletedAbstracts: itemIds.length,
      materialsDeleted,
    });
  } catch (err) {
    try {
      await client.query("ROLLBACK");
    } catch (_) {
      /* ignore */
    }
    console.error(err);
    return res.status(500).json({ message: err.message });
  } finally {
    client.release();
  }
});

app.get("/api/get-work-abstract-report", async (req, res) => {
  const { workId, subWorkId } = req.query;

  try {
    const result = await pool.query(
      `SELECT * FROM "WorkAbstract" WHERE "WorkId" = $1 AND "SubWorkId" = $2`,
      [workId, subWorkId],
    );

    return res.json(result.rows);
  } catch (error) {
    console.error(error);
    return res
      .status(500)
      .json({ message: "Failed to fetch work abstract report." });
  }
});

function ancestorItemNumbers(itemNumber) {
  if (!itemNumber) return [];
  const segments = String(itemNumber).split(".");
  const ancestors = [];
  for (let i = segments.length - 1; i >= 2; i -= 1) {
    ancestors.push(segments.slice(0, i).join("."));
  }
  return ancestors.reverse();
}

function assignAbstractItemNumbers(items, startSerial = 0) {
  const mainParentKey = (itemNumber) => {
    const segments = String(itemNumber || "")
      .split(".")
      .map((part) => part.trim())
      .filter(Boolean);
    if (segments.length >= 2) return segments.slice(0, 2).join(".");
    return segments.join(".");
  };
  const letterFor = (n) => {
    let value = n;
    let suffix = "";
    while (value > 0) {
      value -= 1;
      suffix = String.fromCharCode(65 + (value % 26)) + suffix;
      value = Math.floor(value / 26);
    }
    return suffix;
  };
  const lowerLetter = (n) => {
    let value = n;
    let suffix = "";
    while (value > 0) {
      value -= 1;
      suffix = String.fromCharCode(97 + (value % 26)) + suffix;
      value = Math.floor(value / 26);
    }
    return suffix;
  };

  const headingKeys = new Set(
    items
      .filter((item) => item.isParentHeading)
      .map((item) => String(item.ItemNumber || "")),
  );
  const parentOrder = [];
  const rowsByParent = new Map();
  for (const item of items) {
    if (item.isParentHeading) continue;
    const key = mainParentKey(item.ItemNumber) || `item:${item.ItemId}`;
    if (!rowsByParent.has(key)) {
      rowsByParent.set(key, []);
      parentOrder.push(key);
    }
    rowsByParent.get(key).push(item);
  }

  const serialByParent = new Map();
  const childLetter = new Map();
  let serialNo = Number(startSerial) || 0;
  for (const key of parentOrder) {
    serialNo += 1;
    serialByParent.set(key, String(serialNo));
    if (!headingKeys.has(key)) continue;
    const distinctIds = [];
    for (const row of rowsByParent.get(key)) {
      if (!distinctIds.includes(row.ItemId)) distinctIds.push(row.ItemId);
    }
    if (distinctIds.length > 1) {
      distinctIds.forEach((id, index) => {
        childLetter.set(`${key}|${id}`, letterFor(index + 1));
      });
    }
  }

  const shown = new Set();
  const groupCount = new Map();
  for (const item of items) {
    item.reportSerial = "";
    item.groupLabel = "";
    if (item.isParentHeading) {
      const key = String(item.ItemNumber || "");
      if (mainParentKey(key) === key && serialByParent.has(key)) {
        item.reportSerial = serialByParent.get(key);
      }
      continue;
    }
    const key = mainParentKey(item.ItemNumber) || `item:${item.ItemId}`;
    const idKey = `${key}|${item.ItemId}`;
    if (!shown.has(idKey)) {
      shown.add(idKey);
      if (headingKeys.has(key)) {
        const letter = childLetter.get(idKey) || "";
        item.reportSerial = letter
          ? `${serialByParent.get(key) || ""}${letter}`
          : "";
      } else if (item.GroupId == null) {
        item.reportSerial = serialByParent.get(key) || "";
      }
    }
    if (item.GroupId != null) {
      const next = (groupCount.get(idKey) || 0) + 1;
      groupCount.set(idKey, next);
      const serial = serialByParent.get(key) || "";
      item.groupLabel = `${serial}-${lowerLetter(next)}`;
    }
  }
  return serialNo;
}

async function loadAbstractReportModel(projectId, subWorkId) {
  const workResult = await pool.query(
    `SELECT "WorkName" FROM "MasterWork" WHERE "MasterWorkId" = $1`,
    [projectId],
  );
  const projectName = workResult.rows[0]?.WorkName || "Untitled Work";

  const params = [projectId];
  let subWorkFilter = "";
  const subWorkIdNum = Number(subWorkId);
  const isSingleSubWork =
    Boolean(subWorkId) && subWorkId !== "all" && subWorkIdNum > 0;
  if (isSingleSubWork) {
    subWorkFilter = `AND sw."SubWorkId" = $2`;
    params.push(subWorkIdNum);
  }

  const query = `
      SELECT
        sw."SubWorkId",
        sw."SubWorkName",
        wa."WorkAbstractId",
        wa."Sequence",
        wa."FinalRate",
        wa."RateString",
        wa."IsRA",
        wa."GroupId",
        mg."GroupName",
        i."ItemId",
        i."ItemNumber",
        i."ItemDescription",
        i."RegionId",
        i."CategoryId",
        u."UnitShortName",
        r."SSRRegionShortName",
        y."Year" AS "SSRYear",
        COALESCE((
          SELECT SUM(wm."Quantity")
          FROM "WorkMeasurement" wm
          INNER JOIN "WorkAbstract" owner
            ON owner."WorkAbstractId" = wm."WorkAbstractId"
          WHERE owner."WorkId" = wa."WorkId"
            AND owner."SubWorkId" = wa."SubWorkId"
            AND owner."ItemId" = wa."ItemId"
            AND (
              wm."GroupId" IS NOT DISTINCT FROM wa."GroupId"
              OR (
                wa."GroupId" IS NULL
                AND NOT EXISTS (
                  SELECT 1
                  FROM "WorkAbstract" sib
                  WHERE sib."WorkId" = wa."WorkId"
                    AND sib."SubWorkId" = wa."SubWorkId"
                    AND sib."ItemId" = wa."ItemId"
                    AND sib."GroupId" IS NOT NULL
                )
              )
            )
        ), 0) AS "Quantity"
      FROM "WorkAbstract" wa
      INNER JOIN "MasterItem" i ON i."ItemId" = wa."ItemId"
      INNER JOIN "MasterSubWork" sw ON sw."SubWorkId" = wa."SubWorkId"
      LEFT JOIN "MasterUnit" u ON u."UnitId" = i."UnitId"
      LEFT JOIN "MasterSSRRegion" r ON r."SSRRegionId" = i."RegionId"
      LEFT JOIN "MasterYear" y ON y."YearId" = i."SSRYearId"
      LEFT JOIN "MasterMeasurementGroup" mg ON mg."GroupId" = wa."GroupId"
      WHERE wa."WorkId" = $1
      ${subWorkFilter}
      ORDER BY
        COALESCE(sw."Sequence", 999999) ASC,
        sw."SubWorkName" ASC,
        COALESCE(wa."Sequence", 999999) ASC,
        wa."WorkAbstractId" ASC
    `;

  const { rows } = await pool.query(query, params);
  if (rows.length === 0) {
    return {
      error: { status: 404, message: "No items found for this selection." },
    };
  }

  const neededParents = new Set();
  for (const row of rows) {
    for (const ancestor of ancestorItemNumbers(row.ItemNumber)) {
      neededParents.add(ancestor);
    }
  }

  const parentByKey = new Map();
  if (neededParents.size > 0) {
    const parentResult = await pool.query(
      `SELECT "ItemNumber", "ItemDescription", "RegionId", "CategoryId"
       FROM "MasterItem"
       WHERE "ItemNumber" = ANY($1::text[])`,
      [Array.from(neededParents)],
    );
    for (const p of parentResult.rows) {
      const key = `${p.RegionId}|${p.CategoryId}|${p.ItemNumber}`;
      if (!parentByKey.has(key)) {
        parentByKey.set(key, p.ItemDescription || "");
      }
      if (!parentByKey.has(p.ItemNumber)) {
        parentByKey.set(p.ItemNumber, p.ItemDescription || "");
      }
    }
  }

  const resolveParentDescription = (row, ancestorNumber) => {
    const scoped = parentByKey.get(
      `${row.RegionId}|${row.CategoryId}|${ancestorNumber}`,
    );
    if (scoped !== undefined) return scoped;
    return parentByKey.get(ancestorNumber) || "";
  };

  const formatSsrItemNo = (itemNumber, regionShortName, year) => {
    const number = String(itemNumber || "").trim();
    const shortName = String(regionShortName || "").trim();
    const yearText = String(year || "").trim();
    const yearPart = yearText ? `(${yearText})` : "";
    const lines = [shortName, yearPart, number].filter(Boolean);
    return lines.join("\n");
  };

  const subWorkGroups = [];
  const groupIndexBySubWorkId = new Map();
  for (const row of rows) {
    if (!groupIndexBySubWorkId.has(row.SubWorkId)) {
      groupIndexBySubWorkId.set(row.SubWorkId, subWorkGroups.length);
      subWorkGroups.push({
        subWorkId: row.SubWorkId,
        subWorkName: row.SubWorkName,
        items: [],
        printedParents: new Set(),
      });
    }
    const group = subWorkGroups[groupIndexBySubWorkId.get(row.SubWorkId)];
    const regionShortName = row.SSRRegionShortName || "";
    const ssrYear = row.SSRYear || "";

    for (const ancestor of ancestorItemNumbers(row.ItemNumber)) {
      if (group.printedParents.has(ancestor)) continue;
      group.printedParents.add(ancestor);
      const parentDesc = resolveParentDescription(row, ancestor);
      if (!parentDesc) continue;
      group.items.push({
        isParentHeading: true,
        ItemNumber: ancestor,
        DisplayItemNo: formatSsrItemNo(ancestor, regionShortName, ssrYear),
        ItemDescription: parentDesc,
      });
    }

    group.items.push({
      isParentHeading: false,
      ItemId: row.ItemId,
      GroupId: row.GroupId == null ? null : Number(row.GroupId),
      GroupName: row.GroupName || "",
      ItemNumber: row.ItemNumber,
      DisplayItemNo: formatSsrItemNo(row.ItemNumber, regionShortName, ssrYear),
      ItemDescription: row.ItemDescription,
      UnitShortName: row.UnitShortName,
      FinalRate: Number(row.FinalRate || 0),
      RateString: row.RateString || "",
      IsRA: Boolean(row.IsRA),
      Quantity: row.Quantity,
      WorkAbstractId: row.WorkAbstractId,
    });
  }

  return { projectName, subWorkGroups, isSingleSubWork, subWorkIdNum };
}

function estimateExportStamp(date = new Date()) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "short",
    year: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const get = (type) => parts.find((part) => part.type === type)?.value || "";
  const month = get("month").replace(".", "");
  return `${get("day")}-${month}-${get("year")}-${get("hour")}-${get("minute")}-${get("second")}`;
}

app.get("/api/generate-report", async (req, res) => {
  const { projectId, subWorkId } = req.query;

  if (!projectId) {
    return res.status(400).json({ message: "projectId is required." });
  }

  try {
    const report = await loadAbstractReportModel(projectId, subWorkId);
    if (report.error) {
      return res
        .status(report.error.status)
        .json({ message: report.error.message });
    }
    const { projectName, subWorkGroups, isSingleSubWork, subWorkIdNum } =
      report;

    const abstractFileName = isSingleSubWork
      ? `Work-${projectId}-SubWork-${subWorkIdNum}-AbstractReport.pdf`
      : `Work-${projectId}-AbstractReport.pdf`;

    // ── Stream the PDF back as a download ──
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="${abstractFileName}"`,
    );

    const doc = new PDFDocument({ size: "A4", margin: 40, bufferPages: true });
    doc.pipe(res);

    const rupeeFonts = registerRupeeFonts(doc);

    // Amount / totals: round to whole Rupees, Indian grouping with ₹
    const rupees = (n) => formatInrAmount(n, { roundToRupee: true });

    // Item No | SSR Item No | Description | Quantity | Rate/Unit | Amount
    // Amount stays put. Rate/Unit shifts 5% of its x to the right
    // (390 → 410) to close the gap before Amount. Quantity shifts
    // 10% of its x to the right (320 → 352). Description width
    // grows 15% on the right (182 → 209).
    const colX = {
      serial: 40,
      ssrItemNo: 68,
      desc: 128,
      qty: 352,
      rate: 410,
      amount: 502,
    };
    const serialWidth = colX.ssrItemNo - colX.serial - 4;
    const ssrItemNoWidth = colX.desc - colX.ssrItemNo - 6;
    const descWidth = Math.round(182 * 1.15);
    const rateWidth = colX.amount - colX.rate - 6;
    const amountWidth = 555 - colX.amount;
    const pageBottom = doc.page.height - doc.page.margins.bottom;
    const c2ValueWidth = 96;

    const c2RateLines = (rateString) =>
      String(rateString || "")
        .split("\n")
        .map((line) => line.trim())
        .filter(Boolean);

    const c2ValueText = (rawValue) => {
      const text = String(rawValue || "").trim();
      const negative = text.startsWith("(-)");
      const number = text.replace(/^\(-\)\s*/, "");
      const amount = `₹  ${number}`;
      return negative ? `(-) ${amount}` : amount;
    };

    const isRateFormulaLine = (line) =>
      line.startsWith("Final Rate = ") && line.includes("*");

    const rateFormulaParts = (line) => {
      const body = line.slice("Final Rate = ".length);
      const eq = body.lastIndexOf(" = ");
      const expr = (eq === -1 ? body : body.slice(0, eq)).trim();
      const result = eq === -1 ? "" : body.slice(eq + 3).trim();
      const star = expr.indexOf("*");
      const basic = star === -1 ? expr : expr.slice(0, star).trim();
      const factor = star === -1 ? "" : expr.slice(star + 1).trim();
      return {
        label: `Final Rate = ₹  ${basic} * ${factor} =`,
        value: `₹  ${result}`,
      };
    };

    const measureC2RateBlock = (rateString, width) => {
      const labelWidth = Math.max(40, width - c2ValueWidth - 6);
      let height = 0;
      for (const line of c2RateLines(rateString)) {
        if (isRateFormulaLine(line)) {
          const formula = rateFormulaParts(line);
          doc.font(rupeeFonts.regular).fontSize(9);
          height += Math.max(
            11,
            doc.heightOfString(formula.label, { width: labelWidth }),
          );
          continue;
        }
        const eq = line.lastIndexOf(" = ");
        if (eq === -1) {
          doc.font("Helvetica-Bold").fontSize(9);
          height += doc.heightOfString(line, { width });
          continue;
        }
        const label = line.slice(0, eq).trim();
        doc.font("Helvetica").fontSize(9);
        height += Math.max(
          11,
          doc.heightOfString(label, { width: labelWidth }),
        );
      }
      return height;
    };

    const drawC2RateBlock = (rateString, x, y, width) => {
      const labelWidth = Math.max(40, width - c2ValueWidth - 6);
      let cursor = y;
      for (const line of c2RateLines(rateString)) {
        if (isRateFormulaLine(line)) {
          const formula = rateFormulaParts(line);
          doc.font(rupeeFonts.regular).fontSize(9);
          const labelHeight = Math.max(
            11,
            doc.heightOfString(formula.label, { width: labelWidth }),
          );
          doc.text(formula.label, x, cursor, { width: labelWidth });
          doc.text(formula.value, x + width - c2ValueWidth, cursor, {
            width: c2ValueWidth,
            align: "right",
            lineBreak: false,
          });
          cursor += labelHeight;
          continue;
        }
        const eq = line.lastIndexOf(" = ");
        if (eq === -1) {
          doc.font("Helvetica-Bold").fontSize(9);
          const lineHeight = doc.heightOfString(line, { width });
          doc.text(line, x, cursor, { width });
          cursor += lineHeight;
          continue;
        }
        const label = line.slice(0, eq).trim();
        const plainFactor =
          String(rateString).startsWith("C3:") && label !== "Basic Rate";
        const valueText = plainFactor
          ? line.slice(eq + 3).trim()
          : c2ValueText(line.slice(eq + 3));
        doc.font("Helvetica").fontSize(9);
        const labelHeight = Math.max(
          11,
          doc.heightOfString(label, { width: labelWidth }),
        );
        doc.text(label, x, cursor, { width: labelWidth });
        doc.font(plainFactor ? "Helvetica" : rupeeFonts.regular).fontSize(9);
        doc.text(valueText, x + width - c2ValueWidth, cursor, {
          width: c2ValueWidth,
          align: "right",
          lineBreak: false,
        });
        cursor += labelHeight;
      }
      doc.y = cursor;
      return cursor;
    };

    const drawHeader = () => {
      doc.font("Helvetica-Bold").fontSize(14);
      doc.text("Abstract", 0, 40, { align: "center" });
      doc.moveDown(1.5);
      doc.font("Helvetica-Bold").fontSize(10);
      doc.text(`Name of Work :   ${projectName}`, colX.serial, doc.y);
      doc.moveDown(0.5);
    };

    const drawSubWorkTitleAndTableHeader = (groupIdx, subWorkName) => {
      doc.font("Helvetica-Bold").fontSize(10);
      doc.text(
        `${groupIdx + 1}. NAME OF SUB WORK -- ${subWorkName}`,
        colX.serial,
        doc.y,
      );
      doc.moveDown(0.5);
      doc.moveTo(40, doc.y).lineTo(555, doc.y).stroke();
      doc.moveDown(0.3);
      const tableTop = doc.y;
      doc.font("Helvetica-Bold").fontSize(9);
      doc.text("Item No", colX.serial, tableTop, { width: serialWidth });
      doc.text("SSR Item No", colX.ssrItemNo, tableTop, {
        width: ssrItemNoWidth,
      });
      doc.text("Description", colX.desc, tableTop);
      doc.text("Quantity", colX.qty, tableTop);
      doc.text("Rate/Unit", colX.rate, tableTop);
      doc.text("Amount", colX.amount, tableTop, {
        width: amountWidth,
        align: "right",
      });
      const headerBottom = Math.max(
        tableTop + 12,
        doc.heightOfString("SSR Item No", { width: ssrItemNoWidth }) + tableTop,
      );
      doc.y = headerBottom;
      doc.moveDown(0.35);
      doc.moveTo(40, doc.y).lineTo(555, doc.y).stroke();
      doc.moveDown(0.5);
    };


    subWorkGroups.forEach((group, groupIdx) => {
      if (groupIdx > 0) doc.addPage();
      drawHeader();
      drawSubWorkTitleAndTableHeader(groupIdx, group.subWorkName);
      assignAbstractItemNumbers(group.items);

      let subWorkTotal = 0;

      group.items.forEach((item) => {
        const isParent = Boolean(item.isParentHeading);
        const isGroupLine = !isParent && item.GroupId != null;
        const quantity = isParent ? 0 : Number(item.Quantity || 0);
        const rate = isParent ? 0 : Number(item.FinalRate || 0);
        const amount = Math.round(quantity * rate);
        if (!isParent) subWorkTotal += amount;

        const groupLabel = isGroupLine ? item.groupLabel || "" : "";
        const serialText = item.reportSerial || "";
        const ssrItemNoText = isGroupLine
          ? ""
          : item.DisplayItemNo || item.ItemNumber || "";
        const rateString = String(item.RateString || "").trim();
        const c2Aligned =
          !isParent &&
          (rateString.startsWith("C2: Final Rate Calculation") ||
            rateString.startsWith("C3: Final Rate Calculation"));
        const baseDesc = isGroupLine
          ? [groupLabel, String(item.GroupName || "Measurement Group").trim()]
              .filter(Boolean)
              .join("  ")
          : String(item.ItemDescription || "").trim();
        const descText = isParent
          ? baseDesc
          : c2Aligned
            ? baseDesc
            : [baseDesc, rateString].filter(Boolean).join("\n");

        doc.font(isParent ? "Helvetica-Bold" : "Helvetica").fontSize(9);
        const ssrItemNoHeight = doc.heightOfString(ssrItemNoText, {
          width: ssrItemNoWidth,
        });
        const descBodyHeight = doc.heightOfString(descText || " ", {
          width: descWidth,
          align: "justify",
        });
        const c2BlockHeight = c2Aligned
          ? measureC2RateBlock(rateString, descWidth) + 2
          : 0;
        const descHeight = descBodyHeight + c2BlockHeight;
        const rowHeight = Math.max(ssrItemNoHeight, descHeight) + 6;

        if (doc.y + rowHeight > pageBottom - 40) {
          doc.addPage();
          drawHeader();
          drawSubWorkTitleAndTableHeader(groupIdx, group.subWorkName);
        }

        const rowTop = doc.y;

        doc.font(isParent ? "Helvetica-Bold" : "Helvetica").fontSize(9);
        if (serialText) {
          doc.text(serialText, colX.serial, rowTop, { width: serialWidth });
        }
        doc.text(ssrItemNoText, colX.ssrItemNo, rowTop, {
          width: ssrItemNoWidth,
        });
        doc.text(descText, colX.desc, rowTop, {
          width: descWidth,
          align: "justify",
        });
        if (c2Aligned) {
          const blockTop =
            rowTop +
            doc.heightOfString(descText || " ", {
              width: descWidth,
              align: "justify",
            }) +
            2;
          drawC2RateBlock(rateString, colX.desc, blockTop, descWidth);
        }

        if (!isParent) {
          doc.font("Helvetica").fontSize(9);
          doc.text(quantity.toFixed(3), colX.qty, rowTop, { width: 60 });
          doc.font(rupeeFonts.regular).fontSize(9);
          doc.text(
            `${formatInrAmount(rate, { roundToRupee: false })}/${item.UnitShortName || ""}`,
            colX.rate,
            rowTop,
            { width: rateWidth },
          );
          doc.text(rupees(amount), colX.amount, rowTop, {
            width: amountWidth,
            align: "right",
          });
        }

        doc.y = Math.max(doc.y, rowTop + rowHeight);
        doc.moveDown(0.35);
      });

      if (doc.y > pageBottom - 40) {
        doc.addPage();
        drawHeader();
        drawSubWorkTitleAndTableHeader(groupIdx, group.subWorkName);
      }
      doc.moveTo(40, doc.y).lineTo(555, doc.y).stroke();
      doc.moveDown(0.3);
      const totalY = doc.y;
      const contentRight = 555;
      doc.font(rupeeFonts.bold).fontSize(10);
      const totalText = rupees(subWorkTotal);
      const totalTextWidth = doc.widthOfString(totalText);
      doc.font("Helvetica-Bold").fontSize(10);
      const totalLabel = "Total";
      const totalLabelWidth = doc.widthOfString(totalLabel);
      const totalAmountX = contentRight - totalTextWidth;
      doc.text(totalLabel, totalAmountX - 10 - totalLabelWidth, totalY, {
        lineBreak: false,
      });
      doc.font(rupeeFonts.bold).fontSize(10);
      doc.text(totalText, totalAmountX, totalY, { lineBreak: false });

      // Total in words (Indian currency)
      const words = amountInIndianWords(subWorkTotal);
      doc.moveDown(0.6);
      const wordsHeight = doc.heightOfString(words, { width: 515 });
      if (doc.y + wordsHeight > pageBottom - 20) {
        doc.addPage();
        drawHeader();
      }
      doc.font("Helvetica-Oblique").fontSize(9);
      doc.text(words, colX.serial, doc.y, { width: 515 });
    });

    await applyReportClose(doc, req.query.userId);
    doc.end();
  } catch (err) {
    console.error(err);
    if (!res.headersSent) {
      res.status(500).json({ message: err.message });
    }
  }
});

function rupeeSpellSheet(workbook) {
  const existing = workbook.getWorksheet("Spell");
  if (existing) return existing;
  const sheet = workbook.addWorksheet("Spell", { state: "veryHidden" });
  const ones = [
    "",
    "One",
    "Two",
    "Three",
    "Four",
    "Five",
    "Six",
    "Seven",
    "Eight",
    "Nine",
    "Ten",
    "Eleven",
    "Twelve",
    "Thirteen",
    "Fourteen",
    "Fifteen",
    "Sixteen",
    "Seventeen",
    "Eighteen",
    "Nineteen",
  ];
  const tens = [
    "",
    "",
    "Twenty",
    "Thirty",
    "Forty",
    "Fifty",
    "Sixty",
    "Seventy",
    "Eighty",
    "Ninety",
  ];
  for (let n = 0; n < 100; n += 1) {
    let word = "";
    if (n > 0 && n < 20) word = ones[n];
    else if (n >= 20) {
      word = tens[Math.floor(n / 10)];
      if (n % 10) word += ` ${ones[n % 10]}`;
    }
    sheet.getCell(n + 1, 2).value = word;
  }
  return sheet;
}

function writeMeasurementValue(cell, value) {
  if (value === null || value === undefined) return;
  const text = String(value).trim();
  if (!text) return;
  if (/^-?\d+(\.\d+)?$/.test(text)) {
    cell.value = Number(text);
    cell.numFmt = "0.000";
    return;
  }
  if (/^[+\-*/().\d\s]+$/.test(text) && /[+\-*/]/.test(text)) {
    cell.value = { formula: text.replace(/^=/, "") };
    cell.numFmt = "0.000";
    return;
  }
  cell.value = text;
}

function writeMeasurementSheet(
  measureSheet,
  abstractSheet,
  sections,
  { withMeasurements = false, linesByAbstract = new Map() } = {},
) {
  measureSheet.columns = [
    { width: 10 },
    { width: 15 },
    { width: 50 },
    { width: 7 },
    { width: 11 },
    { width: 11 },
    { width: 11 },
    { width: 15 },
  ];
  measureSheet.getColumn(2).alignment = { wrapText: true, vertical: "top" };

  const yellow = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FFFFFF00" },
  };
  const lightBlue = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FFBDD7EE" },
  };
  const blue = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FF5B9BD5" },
  };
  const orange = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FFFFC000" },
  };
  const paint = (row, from, to, fill) => {
    for (let col = from; col <= to; col += 1) {
      row.getCell(col).fill = fill;
    }
  };

  measureSheet.mergeCells("A1:H1");
  const title = measureSheet.getCell("A1");
  title.value = "Measurement Sheet";
  title.font = { bold: true, size: 16 };
  title.alignment = { horizontal: "center", vertical: "middle" };
  measureSheet.getRow(1).height = 22;

  measureSheet.mergeCells("A2:H2");
  const workName = measureSheet.getCell("A2");
  workName.value = { formula: "Abstract!A2" };
  workName.font = { bold: true, size: 12 };
  workName.alignment = { horizontal: "left", vertical: "middle", wrapText: true };
  measureSheet.getRow(2).height = 20;

  const header = measureSheet.getRow(4);
  [
    { col: 1, formula: "Abstract!A4" },
    { col: 2, formula: "Abstract!B4" },
    { col: 3, formula: "Abstract!C4" },
    { col: 4, text: "Nos." },
    { col: 5, text: "L." },
    { col: 6, text: "B." },
    { col: 7, text: "D." },
    { col: 8, text: "Quantity" },
  ].forEach((entry) => {
    const cell = header.getCell(entry.col);
    cell.value = entry.formula ? { formula: entry.formula } : entry.text;
    cell.font = { bold: true };
    cell.alignment = { horizontal: "center", vertical: "middle", wrapText: true };
  });
  header.height = 20;

  let cursor = 5;
  const addRow = () => {
    const row = measureSheet.getRow(cursor);
    cursor += 1;
    return row;
  };

  sections.forEach((section) => {
    const subRow = addRow();
    measureSheet.mergeCells(subRow.number, 1, subRow.number, 2);
    measureSheet.mergeCells(subRow.number, 3, subRow.number, 8);
    subRow.getCell(1).value = { formula: `Abstract!A${section.headerRow}` };
    subRow.getCell(3).value = { formula: `Abstract!C${section.headerRow}` };
    subRow.getCell(1).font = { bold: true };
    subRow.getCell(3).font = { bold: true };
    subRow.getCell(1).alignment = {
      horizontal: "left",
      vertical: "middle",
      wrapText: true,
    };
    subRow.getCell(3).alignment = {
      horizontal: "left",
      vertical: "middle",
      wrapText: true,
    };
    subRow.height = 20;

    section.entries.forEach((entry) => {
      const itemRow = addRow();
      measureSheet.mergeCells(itemRow.number, 3, itemRow.number, 8);
      itemRow.getCell(1).value = { formula: `Abstract!A${entry.row}` };
      itemRow.getCell(2).value = { formula: `Abstract!B${entry.row}` };
      itemRow.getCell(3).value = { formula: `Abstract!C${entry.row}` };
      itemRow.getCell(3).font = { bold: true };
      itemRow.getCell(3).alignment = {
        horizontal: "justify",
        vertical: "top",
        wrapText: true,
      };
      itemRow.height = Math.min(120, Math.max(18, entry.height || 18));

      if (!entry.measured) return;

      const measureRows = [];
      const storedLines = withMeasurements
        ? linesByAbstract.get(Number(entry.workAbstractId)) || []
        : [null, null, null];
      storedLines.forEach((line) => {
        const blank = addRow();
        paint(blank, 1, 8, yellow);
        if (line) {
          blank.getCell(3).value = line.Description || "";
          blank.getCell(3).alignment = {
            horizontal: "left",
            vertical: "top",
            wrapText: true,
          };
          writeMeasurementValue(blank.getCell(4), line.Number);
          writeMeasurementValue(blank.getCell(5), line.Length);
          writeMeasurementValue(blank.getCell(6), line.Breadth);
          writeMeasurementValue(blank.getCell(7), line.Height);
        }
        for (let col = 5; col <= 8; col += 1) {
          if (!blank.getCell(col).numFmt) blank.getCell(col).numFmt = "0.000";
        }
        blank.getCell(8).value = {
          formula: `PRODUCT(D${blank.number}:G${blank.number})`,
        };
        blank.getCell(8).numFmt = "0.000";
        measureRows.push(blank.number);
        blank.height = line?.Description ? 28 : 18;
      });

      const total = addRow();
      measureSheet.mergeCells(total.number, 4, total.number, 7);
      total.getCell(4).value = "Total for this Item: ";
      total.getCell(4).font = { bold: true };
      total.getCell(4).alignment = { horizontal: "right", vertical: "middle" };
      total.getCell(8).value =
        measureRows.length > 0
          ? {
              formula: `SUM(H${measureRows[0]}:H${measureRows[measureRows.length - 1]})`,
            }
          : 0;
      total.getCell(8).numFmt = "0.000";
      total.getCell(8).fill = lightBlue;
      total.height = 18;

      const say = addRow();
      measureSheet.mergeCells(say.number, 4, say.number, 7);
      say.getCell(4).value = "Say: ";
      say.getCell(4).font = { bold: true };
      say.getCell(4).alignment = { horizontal: "right", vertical: "middle" };
      say.getCell(8).value = {
        formula: `MROUND(H${total.number},0.5)`,
      };
      say.getCell(8).numFmt = "0.000";
      say.getCell(8).fill = blue;
      say.height = 18;

      const unit = addRow();
      unit.getCell(7).value = "Unit:";
      unit.getCell(7).font = { bold: true };
      unit.getCell(7).alignment = { horizontal: "right", vertical: "middle" };
      unit.getCell(8).value = { formula: `Abstract!F${entry.row}` };
      unit.height = 18;

      const gap = addRow();
      paint(gap, 1, 8, orange);
      gap.height = 18;

      const abstractQty = abstractSheet.getCell(entry.row, 4);
      abstractQty.value = { formula: `Measurements!H${say.number}` };
      abstractQty.numFmt = "0.000";
      abstractQty.fill = blue;
    });
  });
}

function rupeesInWordsFormula(totalCell) {
  const two = (expr) =>
    `IF((${expr})=0,"",INDEX(Spell!$B$1:$B$100,(${expr})+1))`;
  const three = (expr) => {
    const hundreds = `INT((${expr})/100)`;
    const rest = `MOD((${expr}),100)`;
    return `TRIM(IF(${hundreds}=0,"",INDEX(Spell!$B$1:$B$100,${hundreds}+1)&" Hundred ")&${two(rest)})`;
  };
  const rounded = `ROUND(${totalCell},0)`;
  const crore = `INT((${rounded})/10000000)`;
  const lakh = `INT(MOD((${rounded}),10000000)/100000)`;
  const thousand = `INT(MOD((${rounded}),100000)/1000)`;
  const rest = `MOD((${rounded}),1000)`;
  return (
    `="Rupees "&IF(${rounded}=0,"Zero",TRIM(` +
    `IF(${crore}=0,"",${three(crore)}&" Crore ")&` +
    `IF(${lakh}=0,"",${two(lakh)}&" Lakh ")&` +
    `IF(${thousand}=0,"",${two(thousand)}&" Thousand ")&` +
    `IF(${rest}=0,"",${three(rest)})))&" Only"`
  );
}

app.get("/api/procedure", async (_req, res) => {
  try {
    const doc = resolveLogicDocument("PROCEDURE");
    if (!doc) {
      return res.status(404).json({ message: "Procedure was not found." });
    }
    const markdown = await fs.promises.readFile(doc.absolutePath, "utf8");
    return res.json({
      process: doc.process,
      title: doc.title,
      markdown,
    });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
});

app.get("/api/logic-documentation", async (req, res) => {
  try {
    await assertSuperAdminActor(
      req.query.userId,
      "Logic–Functionality is available to SuperAdmin only.",
    );
    const doc = resolveLogicDocument(req.query.process);
    if (!doc) {
      return res.status(404).json({ message: "Documentation was not found." });
    }
    const markdown = await fs.promises.readFile(doc.absolutePath, "utf8");
    return res.json({
      process: doc.process,
      title: doc.title,
      markdown,
    });
  } catch (error) {
    return res.status(error.status || 500).json({ message: error.message });
  }
});

app.get("/api/export-estimate-excel", async (req, res) => {
  const projectId = req.query.projectId || req.query.workId;
  if (!projectId) {
    return res.status(400).json({ message: "projectId is required." });
  }

  try {
    const report = await loadAbstractReportModel(projectId, "all");
    if (report.error) {
      return res
        .status(report.error.status)
        .json({ message: report.error.message });
    }

    const workbook = new ExcelJS.Workbook();
    workbook.creator = "SoftChariot Estimation";
    const recapSheet = workbook.addWorksheet("RecapSheet");
    const recapLines = [];

    const sheet = workbook.addWorksheet("Abstract");
    sheet.columns = [
      { width: 12 },
      { width: 18 },
      { width: 72 },
      { width: 14 },
      { width: 16 },
      { width: 14 },
      { width: 16 },
      { width: 24 },
    ];

    const mergeFirstSeven = (row) => {
      sheet.mergeCells(row.number, 1, row.number, 7);
    };

    sheet.addRow(["Abstract"]);
    const titleRow = sheet.getRow(1);
    titleRow.font = { bold: true, size: 16 };
    titleRow.alignment = { horizontal: "center", vertical: "middle" };
    mergeFirstSeven(titleRow);
    sheet.addRow([`Name of Work :   ${report.projectName}`]);
    const workNameRow = sheet.getRow(2);
    workNameRow.font = { bold: true, size: 12 };
    workNameRow.alignment = { vertical: "middle", wrapText: true };
    mergeFirstSeven(workNameRow);
    sheet.addRow([]);
    const headerRow = sheet.addRow([
      "Item No",
      "SSR Item No",
      "Description",
      "Quantity",
      "Rate",
      "Unit",
      "Amount",
      "Remarks",
    ]);
    headerRow.font = { bold: true, color: { argb: "FFFFFFFF" } };
    headerRow.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FF1F4E79" },
    };
    headerRow.alignment = { vertical: "middle", wrapText: true };

    const writeRow = (
      values,
      { bold = false, fill = null, mergeTitle = false, justifyDescription = false, subWorkHeader = false } = {},
    ) => {
      const row = sheet.addRow(values);
      row.alignment = { vertical: "top", wrapText: true };
      if (bold) row.font = { bold: true };
      if (fill) {
        row.fill = { type: "pattern", pattern: "solid", fgColor: { argb: fill } };
      }
      if (mergeTitle) mergeFirstSeven(row);
      if (subWorkHeader) {
        sheet.mergeCells(row.number, 1, row.number, 2);
        row.getCell(1).alignment = {
          horizontal: "left",
          vertical: "middle",
          wrapText: true,
        };
        row.getCell(3).alignment = {
          horizontal: "left",
          vertical: "middle",
          wrapText: true,
        };
      }
      if (justifyDescription) {
        row.getCell(3).alignment = {
          horizontal: "justify",
          vertical: "top",
          wrapText: true,
        };
      }
      const lines = values.reduce((count, value) => {
        const text = value == null ? "" : String(value);
        return Math.max(count, text.split("\n").length);
      }, 1);
      row.height = Math.min(160, Math.max(18, lines * 15));
      return row;
    };

    let nextItemNo = 0;
    const measurementSections = [];
    report.subWorkGroups.forEach((group, groupIdx) => {
      nextItemNo = assignAbstractItemNumbers(group.items, nextItemNo);
      const subWorkHeaderRow = writeRow(
        [
          `${groupIdx + 1}. NAME OF SUB WORK --`,
          "",
          group.subWorkName,
          "",
          "",
          "",
          "",
          "",
        ],
        { bold: true, fill: "FFE7EEF7", subWorkHeader: true },
      );
      const measurementSection = {
        headerRow: subWorkHeaderRow.number,
        entries: [],
      };
      measurementSections.push(measurementSection);

      let amountStart = null;
      let amountEnd = null;
      for (const item of group.items) {
        const isParent = Boolean(item.isParentHeading);
        const isGroupLine = !isParent && item.GroupId != null;
        const quantity = isParent ? 0 : Number(item.Quantity || 0);
        const rate = isParent ? 0 : Number(item.FinalRate || 0);
        const qtyValue = Number(quantity.toFixed(3));
        const rateValue = Number(rate.toFixed(2));

        const groupLabel = isGroupLine ? item.groupLabel || "" : "";
        const rateString = String(item.RateString || "").trim();
        const description = isGroupLine
          ? [groupLabel, String(item.GroupName || "Measurement Group").trim()]
              .filter(Boolean)
              .join("  ")
          : String(item.ItemDescription || "").trim();

        const itemRow = writeRow(
          [
            item.reportSerial || "",
            isGroupLine ? "" : item.DisplayItemNo || item.ItemNumber || "",
            description,
            isParent ? "" : qtyValue,
            isParent ? "" : rateValue,
            isParent ? "" : item.UnitShortName || "",
            "",
            "",
          ],
          { bold: isParent, justifyDescription: true },
        );
        measurementSection.entries.push({
          row: itemRow.number,
          measured: !isParent,
          height: itemRow.height,
          workAbstractId: item.WorkAbstractId,
        });
        if (!isParent) {
          const rowNumber = itemRow.number;
          itemRow.getCell(4).numFmt = "0.000";
          itemRow.getCell(5).numFmt = '"₹" #,##0.00';
          itemRow.getCell(7).value = {
            formula: `D${rowNumber}*E${rowNumber}`,
          };
          itemRow.getCell(7).numFmt = '"₹" #,##0.00';
          if (amountStart == null) amountStart = rowNumber;
          amountEnd = rowNumber;
        }
        if (!isParent && rateString) {
          writeRow(
            ["", "", rateString, "", "", "", "", ""],
            { justifyDescription: true },
          );
        }
      }

      const extraAmountRow = sheet.addRow([]);
      const totalRow = writeRow(
        ["", "", "Total For Sub Work", "", "", "", "", ""],
        { bold: true, justifyDescription: true },
      );
      if (amountStart != null) {
        totalRow.getCell(7).value = {
          formula: `SUM(G${amountStart}:G${extraAmountRow.number})`,
        };
        totalRow.getCell(7).numFmt = '"₹" #,##0.00';
      }
      recapLines.push({
        nameRow: subWorkHeaderRow.number,
        totalRow: totalRow.number,
      });
      const wordsRow = writeRow(
        ["", "", "", "", "", "", "", ""],
        { justifyDescription: false },
      );
      wordsRow.getCell(3).value = {
        formula: rupeesInWordsFormula(`G${totalRow.number}`),
      };
      wordsRow.getCell(3).alignment = {
        horizontal: "left",
        vertical: "top",
        wrapText: true,
      };
      sheet.addRow([]);
    });

    recapSheet.columns = [
      { width: 12 },
      { width: 42 },
      { width: 18 },
      { width: 24 },
    ];
    recapSheet.mergeCells("A1:C1");
    const recapTitle = recapSheet.getCell("A1");
    recapTitle.value = "Recapitulation Sheet";
    recapTitle.font = { bold: true, size: 14, underline: true };
    recapTitle.alignment = { horizontal: "center", vertical: "middle" };
    recapSheet.getRow(1).height = 22;

    recapSheet.mergeCells("A2:C2");
    const recapWorkName = recapSheet.getCell("A2");
    recapWorkName.value = { formula: "Abstract!A2" };
    recapWorkName.font = { bold: true, size: 12 };
    recapWorkName.alignment = {
      horizontal: "left",
      vertical: "middle",
      wrapText: true,
    };

    const recapHeader = recapSheet.getRow(4);
    ["S.No.", "Name Of Sub Work", "Amount", "Remarks"].forEach(
      (heading, index) => {
        const cell = recapHeader.getCell(index + 1);
        cell.value = heading;
        cell.font = { bold: true };
        cell.alignment = { horizontal: "left", vertical: "middle" };
      },
    );

    recapLines.forEach((line, index) => {
      const row = recapSheet.getRow(5 + index);
      row.getCell(1).value = index + 1;
      row.getCell(2).value = { formula: `Abstract!C${line.nameRow}` };
      row.getCell(3).value = { formula: `Abstract!G${line.totalRow}` };
      row.getCell(3).numFmt = '"₹" #,##0.00';
      row.getCell(4).value = "";
    });

    const recapTotalRowNumber = 5 + recapLines.length + 1;
    const recapTotal = recapSheet.getRow(recapTotalRowNumber);
    recapTotal.getCell(2).value = "Total";
    recapTotal.getCell(2).font = { bold: true };
    recapTotal.getCell(2).alignment = { horizontal: "right", vertical: "middle" };
    if (recapLines.length > 0) {
      const firstAmountRow = 5;
      const lastAmountRow = 5 + recapLines.length;
      recapTotal.getCell(3).value = {
        formula: `SUM(C${firstAmountRow}:C${lastAmountRow})`,
      };
      recapTotal.getCell(3).numFmt = '"₹" #,##0.00';
      recapTotal.getCell(3).font = { bold: true };
    }

    const wordsLabelRow = recapTotalRowNumber + 1;
    const wordsRowNumber = recapTotalRowNumber + 2;
    const wordsLabel = recapSheet.getCell(`B${wordsLabelRow}`);
    wordsLabel.value = "Total in Words";
    wordsLabel.font = { bold: true };
    wordsLabel.alignment = { horizontal: "left", vertical: "middle" };

    recapSheet.mergeCells(`B${wordsRowNumber}:C${wordsRowNumber}`);
    const wordsCell = recapSheet.getCell(`B${wordsRowNumber}`);
    wordsCell.value = {
      formula: rupeesInWordsFormula(`C${recapTotalRowNumber}`).slice(1),
    };
    wordsCell.font = { italic: true };
    wordsCell.alignment = {
      horizontal: "left",
      vertical: "middle",
      wrapText: true,
    };
    recapSheet.getRow(wordsRowNumber).height = 32;

    const workId = Number(projectId);
    const measureSheet = workbook.addWorksheet("Measurements");
    const withMeasurements =
      String(req.query.withMeasurements || "").trim() === "1";
    const linesByAbstract = new Map();
    if (withMeasurements) {
      const measurementRows = await pool.query(
        `SELECT wm."WorkAbstractId", wm."Description", wm."Number",
                wm."Length", wm."Breadth", wm."Height"
         FROM "WorkMeasurement" wm
         INNER JOIN "WorkAbstract" wa
           ON wa."WorkAbstractId" = wm."WorkAbstractId"
         WHERE wa."WorkId" = $1
         ORDER BY wm."WorkAbstractId" ASC,
                  COALESCE(wm."Sequence", 999999) ASC,
                  wm."MeasurementId" ASC`,
        [workId],
      );
      for (const line of measurementRows.rows) {
        const key = Number(line.WorkAbstractId);
        if (!linesByAbstract.has(key)) linesByAbstract.set(key, []);
        linesByAbstract.get(key).push(line);
      }
    }
    writeMeasurementSheet(measureSheet, sheet, measurementSections, {
      withMeasurements,
      linesByAbstract,
    });
    rupeeSpellSheet(workbook);

    const orgResult = await pool.query(
      `SELECT o."OrgCode"
       FROM "MasterWork" w
       LEFT JOIN "MasterUser" u ON u."UserId" = w."UserId"
       LEFT JOIN "MasterOrganization" o ON o."OrganizationId" = u."OrganizationId"
       WHERE w."MasterWorkId" = $1`,
      [workId],
    );
    const orgCode = String(orgResult.rows[0]?.OrgCode || "")
      .trim()
      .replace(/[\\/:*?"<>|]/g, "")
      .replace(/\s+/g, "");
    const fileName = `Estimate No-${workId}-${orgCode}-${estimateExportStamp()}.xlsx`;
    const buffer = await workbook.xlsx.writeBuffer();
    res.setHeader(
      "Content-Type",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    );
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="${fileName}"`,
    );
    return res.send(Buffer.from(buffer));
  } catch (err) {
    console.error(err);
    if (!res.headersSent) {
      return res.status(500).json({ message: err.message });
    }
  }
});

/**
 * Rate Analysis Report — one block per WorkAbstract where IsRA = true,
 * using WorkMaterial lead/component lines (layout matches RateAnalysis.pdf).
 */
app.get("/api/generate-rate-analysis-report", async (req, res) => {
  const workId = Number(req.query.workId || req.query.projectId);
  if (!workId) {
    return res.status(400).json({ message: "Please Select Work." });
  }

  try {
    const workResult = await pool.query(
      `SELECT "MasterWorkId", "WorkName"
       FROM "MasterWork"
       WHERE "MasterWorkId" = $1`,
      [workId],
    );
    if (!workResult.rows[0]) {
      return res.status(404).json({ message: "Selected Work was not found." });
    }
    const workName = workResult.rows[0].WorkName || "Untitled Work";

    const abstracts = await pool.query(
      `SELECT wa."WorkAbstractId", wa."WorkId", wa."SubWorkId", wa."ItemId",
              wa."Sequence", wa."IsRA", wa."RateString", wa."FinalRate",
              wa."GroupId",
              (SELECT wmg."Percentage"
               FROM "WorkMeasurementGroup" wmg
               WHERE wmg."WorkId" = wa."WorkId"
                 AND wmg."SubWorkId" IS NOT DISTINCT FROM wa."SubWorkId"
                 AND wmg."GroupId" = wa."GroupId"
               ORDER BY wmg."WorkGroupId"
               LIMIT 1) AS "GroupPercentage",
              i."ItemNumber", i."ItemDescription", i."PageNumber",
              i."CompletedRate", i."RegionId", i."SSRYearId",
              u."UnitShortName",
              y."Year" AS "SSRYear",
              r."SSRRegionShortName"
       FROM "WorkAbstract" wa
       INNER JOIN "MasterItem" i ON i."ItemId" = wa."ItemId"
       LEFT JOIN "MasterUnit" u ON u."UnitId" = i."UnitId"
       LEFT JOIN "MasterYear" y ON y."YearId" = i."SSRYearId"
       LEFT JOIN "MasterSSRRegion" r ON r."SSRRegionId" = i."RegionId"
       WHERE wa."WorkId" = $1
         AND wa."IsRA" = true
       ORDER BY wa."WorkId" ASC, wa."SubWorkId" ASC, wa."Sequence" ASC,
                wa."WorkAbstractId" ASC`,
      [workId],
    );

    if (!abstracts.rows.length) {
      return res.status(404).json({
        message:
          "No Rate Analysis items (IsRA = true) found for the selected Work.",
      });
    }

    const additionsResult = await pool.query(
      `SELECT "SSRRegionId", "Description", "Percentage", "ApplyForLead",
              "ApplyLabourCess", "LabourCess"
       FROM "WorkStandardAddition"
       WHERE "MasterWorkId" = $1`,
      [workId],
    );
    const additionByRegion = new Map(
      additionsResult.rows.map((row) => [
        Number(row.SSRRegionId),
        {
          Description: row.Description || "",
          Percentage: Number(row.Percentage) || 0,
          ApplyForLead: row.ApplyForLead !== false,
          ApplyLabourCess: row.ApplyLabourCess === true,
          LabourCess:
            row.LabourCess === null || row.LabourCess === undefined
              ? 0
              : Number(row.LabourCess) || 0,
        },
      ]),
    );

    const ssrYears = [
      ...new Set(
        abstracts.rows.map((r) => r.SSRYear).filter((y) => y != null && y !== ""),
      ),
    ];
    const ssrYearLabel = ssrYears.length ? ssrYears.join(", ") : "—";

    const money2 = (n) =>
      Number(n || 0).toLocaleString("en-IN", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      });
    const qty3 = (n) =>
      Number(n || 0).toLocaleString("en-IN", {
        minimumFractionDigits: 3,
        maximumFractionDigits: 3,
      });
    const rs = (n) => `Rs.${money2(n)}`;

    res.setHeader("Content-Type", "application/pdf");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="Work-${workId}-RateAnalysis.pdf"`,
    );

    const doc = new PDFDocument({ size: "A4", margin: 40, bufferPages: true });
    doc.pipe(res);

    const pageBottom = doc.page.height - doc.page.margins.bottom;
    const left = 40;
    const right = 555;
    const width = right - left;

    const ensureSpace = (needed) => {
      if (doc.y + needed > pageBottom - 30) {
        doc.addPage();
        return true;
      }
      return false;
    };

    const drawRule = () => {
      doc
        .moveTo(left, doc.y)
        .lineTo(right, doc.y)
        .stroke();
      doc.moveDown(0.35);
    };

    // Header
    doc.font("Helvetica-Bold").fontSize(11);
    doc.text(`Name of Work:  ${workName}`, left, doc.y, { width });
    doc.moveDown(0.6);
    doc.font("Helvetica-Bold").fontSize(13);
    doc.text("Rate Analysis Report", left, doc.y, {
      width,
      align: "center",
    });
    doc.moveDown(0.4);
    doc.font("Helvetica-Bold").fontSize(10);
    doc.text(`SSR YEAR ${ssrYearLabel}`, left, doc.y, {
      width,
      align: "center",
    });
    doc.moveDown(0.8);

    let raNo = 0;
    for (const abstract of abstracts.rows) {
      raNo += 1;
      const itemId = Number(abstract.ItemId);
      const catalogRate = Number(abstract.CompletedRate) || 0;
      const groupPercentage =
        abstract.GroupId == null ? 0 : Number(abstract.GroupPercentage) || 0;
      const basicRate =
        abstract.GroupId == null
          ? catalogRate
          : catalogRate * (1 + groupPercentage / 100);
      const unit = abstract.UnitShortName || "";
      const itemNumber = abstract.ItemNumber || "";
      const pageNumber =
        abstract.PageNumber === null || abstract.PageNumber === undefined
          ? ""
          : String(abstract.PageNumber);
      const description = abstract.ItemDescription || "";
      const regionId = Number(abstract.RegionId);
      const addition = additionByRegion.get(regionId) || null;
      const applyLabourCess = addition?.ApplyLabourCess === true;
      const labourCessPct = applyLabourCess
        ? Number(addition.LabourCess) || 0
        : 0;
      const labourCessAmount = applyLabourCess
        ? Number((basicRate * (labourCessPct / 100)).toFixed(2))
        : 0;

      const materials = await pool.query(
        `SELECT wm."Sequence", wm."Component", wm."LeadDistanceKm", wm."Lead",
                wm."Amount", wm."UnitId",
                m."MaterialShortDescription", m."MaterialDescription",
                u."UnitShortName"
         FROM "WorkMaterial" wm
         LEFT JOIN "MasterMaterial" m ON m."MaterialId" = wm."MaterialId"
         LEFT JOIN "MasterUnit" u ON u."UnitId" = wm."UnitId"
         WHERE wm."WorkId" = $1
           AND wm."ItemId" = $2
           AND wm."SubWorkId" IS NOT DISTINCT FROM $3
         ORDER BY COALESCE(wm."Sequence", 999999) ASC, wm."WorkMaterialId" ASC`,
        [workId, itemId, abstract.SubWorkId ?? null],
      );

      ensureSpace(120);
      doc.font("Helvetica-Bold").fontSize(10);
      doc.text(`R.A. NO. : ${raNo} - ${description}`, left, doc.y, {
        width,
        align: "justify",
      });
      doc.moveDown(0.35);

      const regionShortName = String(
        abstract.SSRRegionShortName || "",
      ).trim();
      const metaLeft = `INo${itemNumber}${pageNumber ? `, PgNo ${pageNumber}` : ""}${
        regionShortName ? ` ( ${regionShortName} )` : ""
      }`;
      const metaRight = `Basic Rate.......  ${money2(basicRate)} / ${unit}`;
      doc.font("Helvetica").fontSize(9);
      const metaY = doc.y;
      doc.text(metaLeft, left, metaY, { width: width * 0.55 });
      doc.text(metaRight, left + width * 0.55, metaY, {
        width: width * 0.45,
        align: "right",
      });
      doc.y = Math.max(doc.y, metaY + 12);
      doc.moveDown(0.45);

      if (applyLabourCess) {
        const cessLabel = `Deduct Labour Cess at ${money2(labourCessPct)}% from Basic Rate`;
        doc.font("Helvetica").fontSize(9);
        const labelWidth = width * 0.65;
        const labelHeight = doc.heightOfString(cessLabel, { width: labelWidth });
        ensureSpace(labelHeight + 8);
        const cessY = doc.y;
        doc.text(cessLabel, left, cessY, { width: labelWidth });
        doc.text(rs(labourCessAmount), left + labelWidth, cessY, {
          width: width * 0.35,
          align: "right",
        });
        doc.y = cessY + Math.max(labelHeight, 12);
        doc.moveDown(0.35);
      }

      // Column headers for lead charges
      const colMat = left;
      const colQty = left + 175;
      const colDist = left + 275;
      const colLead = left + 355;
      const colAmt = left + 445;

      ensureSpace(40);
      doc.font("Helvetica-Bold").fontSize(9);
      const hdrY = doc.y;
      doc.text("Add For Lead Charges", colMat, hdrY, { width: 170 });
      doc.text("Qty. / Unit", colQty, hdrY, { width: 95 });
      doc.text("Distance", colDist, hdrY, { width: 75 });
      doc.text("Lead Charge", colLead, hdrY, { width: 85 });
      doc.y = hdrY + 12;
      doc.moveDown(0.2);

      let sumAmount = 0;
      doc.font("Helvetica").fontSize(9);
      if (!materials.rows.length) {
        doc.text("No WorkMaterial rows for this item.", left, doc.y, {
          width,
        });
        doc.moveDown(0.4);
      } else {
        for (const mat of materials.rows) {
          ensureSpace(28);
          const matName =
            mat.MaterialShortDescription ||
            mat.MaterialDescription ||
            `Material ${mat.MaterialId || ""}`;
          const component = Number(mat.Component) || 0;
          const matUnit = mat.UnitShortName || "";
          const distance =
            mat.LeadDistanceKm === null || mat.LeadDistanceKm === undefined
              ? ""
              : `${money2(mat.LeadDistanceKm)} Km.`;
          const lead = Number(mat.Lead) || 0;
          const amount = Number(mat.Amount) || 0;
          sumAmount += amount;

          const rowY = doc.y;
          const matHeight = doc.heightOfString(matName, { width: 165 });
          doc.text(matName, colMat, rowY, { width: 165 });
          doc.text(`${qty3(component)} / ${matUnit}`, colQty, rowY, {
            width: 95,
          });
          doc.text(distance, colDist, rowY, { width: 75 });
          doc.text(rs(lead), colLead, rowY, { width: 85 });
          doc.text(rs(amount), colAmt, rowY, { width: 70, align: "right" });
          doc.y = rowY + Math.max(matHeight, 12) + 4;
        }
      }

      const subTotal = basicRate + sumAmount;
      let additionAmount = 0;
      let additionLabel = "";
      if (addition && Number(addition.Percentage)) {
        const percentage = Number(addition.Percentage) || 0;
        const applyLabourCess = addition.ApplyLabourCess === true;
        const labourCess = Number(addition.LabourCess) || 0;
        // When Apply Labour Cess = Yes, % is on (Basic - Basic*LabourCess%)
        const percentBase = applyLabourCess
          ? basicRate - basicRate * (labourCess / 100)
          : basicRate;

        if (addition.ApplyForLead) {
          // % on (percent base + Lead Amount)
          const includingBase = percentBase + sumAmount;
          additionAmount = includingBase * (percentage / 100);
          additionLabel = `${addition.Description || "Standard Addition"} @ ${money2(percentage)}% Including Lead Charges`;
        } else {
          // % on percent base only (Excluding Lead Charges)
          additionAmount = percentBase * (percentage / 100);
          additionLabel = `${addition.Description || "Standard Addition"} @ ${money2(percentage)}% Excluding Lead Charges`;
        }
      }

      const totalAmount = subTotal + additionAmount;
      const rateValue = Number(totalAmount.toFixed(2));

      ensureSpace(90);
      drawRule();
      doc.font("Helvetica-Bold").fontSize(9);
      {
        const y = doc.y;
        doc.text("Sub Total", left, y, { width: width * 0.65 });
        doc.text(
          rs(applyLabourCess ? subTotal - labourCessAmount : subTotal),
          left + width * 0.65,
          y,
          {
            width: width * 0.35,
            align: "right",
          },
        );
        doc.y = y + 12;
      }
      doc.moveDown(0.2);
      drawRule();

      if (additionLabel) {
        doc.font("Helvetica").fontSize(9);
        const labelWidth = width * 0.65;
        const labelHeight = doc.heightOfString(additionLabel, {
          width: labelWidth,
        });
        ensureSpace(labelHeight + 20);
        {
          const y = doc.y;
          doc.text(additionLabel, left, y, {
            width: labelWidth,
            align: "left",
          });
          doc.text(rs(additionAmount), left + labelWidth, y, {
            width: width * 0.35,
            align: "right",
          });
          doc.y = y + Math.max(labelHeight, 12);
        }
        doc.moveDown(0.2);
        drawRule();
      }

      if (applyLabourCess) {
        const addCessLabel = `Add Labour Cess at ${money2(labourCessPct)}% on Basic Rate`;
        doc.font("Helvetica").fontSize(9);
        const labelWidth = width * 0.65;
        const labelHeight = doc.heightOfString(addCessLabel, {
          width: labelWidth,
        });
        ensureSpace(labelHeight + 16);
        const cessY = doc.y;
        doc.text(addCessLabel, left, cessY, { width: labelWidth });
        doc.text(rs(labourCessAmount), left + labelWidth, cessY, {
          width: width * 0.35,
          align: "right",
        });
        doc.y = cessY + Math.max(labelHeight, 12);
        doc.moveDown(0.2);
        drawRule();
      }

      doc.font("Helvetica-Bold").fontSize(9);
      {
        const y = doc.y;
        doc.text("Total Amount", left, y, { width: width * 0.65 });
        doc.text(rs(totalAmount), left + width * 0.65, y, {
          width: width * 0.35,
          align: "right",
        });
        doc.y = y + 12;
      }
      doc.moveDown(0.2);
      drawRule();
      {
        const y = doc.y;
        doc.text("Rate", left, y, { width: width * 0.45 });
        doc.text(`${rs(rateValue)} / ${unit}`, left + width * 0.45, y, {
          width: width * 0.55,
          align: "right",
        });
        doc.y = y + 12;
      }
      doc.moveDown(0.2);
      drawRule();
      doc.moveDown(0.7);
    }

    // Page numbers + trial branding
    await applyReportClose(doc, req.query.userId, {
      pageNumberText: (i, count) =>
        `Page ${i + 1} of ${count} of Rate Analysis`,
    });

    doc.end();
  } catch (err) {
    console.error(err);
    if (!res.headersSent) {
      res.status(500).json({ message: err.message });
    }
  }
});

async function abstractAmountBySubWork(workId) {
  const model = await loadAbstractReportModel(workId, "all");
  const totals = new Map();
  if (model.error) return totals;
  for (const group of model.subWorkGroups) {
    let total = 0;
    for (const item of group.items) {
      if (item.isParentHeading) continue;
      const quantity = Number(item.Quantity || 0);
      const rate = Number(item.FinalRate || 0);
      total += Math.round(quantity * rate);
    }
    totals.set(Number(group.subWorkId), total);
  }
  return totals;
}

async function loadRecapSubWorks(workId) {
  const result = await pool.query(
    `SELECT sw."SubWorkId", sw."SubWorkName", sw."Sequence",
            COALESCE(sw."IsWorkPortion", false) AS "IsWorkPortion"
     FROM "MasterSubWork" sw
     WHERE sw."WorkId" = $1
       AND COALESCE(sw."MarkForDeletion", false) = false
     ORDER BY COALESCE(sw."Sequence", 999999) ASC, sw."SubWorkId" ASC`,
    [workId],
  );
  const amounts = await abstractAmountBySubWork(workId);
  return result.rows.map((row) => ({
    subWorkId: row.SubWorkId,
    label: row.SubWorkName || `Sub Work #${row.SubWorkId}`,
    sequence: row.Sequence,
    isWorkPortion: row.IsWorkPortion === true,
    amount: amounts.get(Number(row.SubWorkId)) || 0,
  }));
}

function streamRecapPdf(res, { projectId, projectName, subWorkRows, additions, stamp }) {
  res.setHeader("Content-Type", "application/pdf");
  res.setHeader(
    "Content-Disposition",
    `attachment; filename="Work-${projectId}-Recap.pdf"`,
  );

  const doc = new PDFDocument({ size: "A4", margin: 40, bufferPages: true });
  doc.pipe(res);

  const rupeeFonts = registerRupeeFonts(doc);
  const money = (n) => formatInrAmount(n, { roundToRupee: false });
  const subTotal = subWorkRows.reduce((sum, row) => sum + row.amount, 0);
  const additionRows = Array.isArray(additions) ? additions : [];
  const additionTotal = additionRows.reduce(
    (sum, row) => sum + (Number(row.amount) || 0),
    0,
  );
  const grandTotal = subTotal + additionTotal;
  const roundOff = Math.round(grandTotal);

  const left = 40;
  const right = 555;
  const labelX = 40;
  const nameValueX = 150;
  const nameValueWidth = right - nameValueX;
  const numX = 55;
  const subWorkX = 90;
  const amountX = 460;
  const amountWidth = right - amountX;
  const pageBottom = doc.page.height - doc.page.margins.bottom;

  doc.font("Helvetica-Bold").fontSize(14);
  doc.text("Recapitulation Sheet", 0, 40, { align: "center" });
  doc.moveDown(1.2);

  doc.font("Helvetica-Bold").fontSize(10);
  const nameOfWorkTop = doc.y;
  doc.text("Name of Work", labelX, nameOfWorkTop);
  doc.text(projectName, nameValueX, nameOfWorkTop, { width: nameValueWidth });

  doc.moveDown(0.9);
  doc.moveTo(left, doc.y).lineTo(right, doc.y).stroke();
  doc.moveDown(0.3);

  doc.font("Helvetica-Bold").fontSize(10);
  const headingY = doc.y;
  doc.text("Sub Work", subWorkX, headingY);
  doc.text("Amount", amountX, headingY, {
    width: amountWidth,
    align: "right",
  });
  doc.moveDown(0.5);
  doc.moveTo(left, doc.y).lineTo(right, doc.y).stroke();
  doc.moveDown(0.1);
  doc.moveTo(left, doc.y).lineTo(right, doc.y).stroke();
  doc.moveDown(0.6);

  subWorkRows.forEach((row, idx) => {
    if (doc.y > pageBottom - 40) {
      doc.addPage();
    }
    const rowY = doc.y;
    doc.font("Helvetica-Bold").fontSize(10);
    doc.text(String(idx + 1), numX, rowY);
    doc.font("Helvetica").fontSize(10);
    doc.text(row.label, subWorkX, rowY, { width: amountX - subWorkX - 10 });
    doc.font(rupeeFonts.regular).fontSize(10);
    doc.text(money(row.amount), amountX, rowY, {
      width: amountWidth,
      align: "right",
    });
    doc.moveDown(1);
  });

  doc.moveDown(0.3);
  doc.font("Helvetica").fontSize(10);
  doc.text("-".repeat(88), left, doc.y);
  doc.moveDown(0.8);

  const totalLabelY = doc.y;
  doc.font("Helvetica").fontSize(10);
  doc.text("Total Amount", subWorkX, totalLabelY);
  doc.font(rupeeFonts.regular).fontSize(10);
  doc.text(money(subTotal), amountX, totalLabelY, {
    width: amountWidth,
    align: "right",
  });
  doc.moveDown(1);

  additionRows.forEach((addition) => {
    if (doc.y > pageBottom - 40) {
      doc.addPage();
    }
    const additionY = doc.y;
    doc.font("Helvetica").fontSize(10);
    doc.text(addition.label, subWorkX, additionY, {
      width: amountX - subWorkX - 10,
    });
    doc.font(rupeeFonts.regular).fontSize(10);
    doc.text(money(Number(addition.amount) || 0), amountX, additionY, {
      width: amountWidth,
      align: "right",
    });
    doc.moveDown(1);
  });

  const grandLabelY = doc.y;
  doc.font("Helvetica-Bold").fontSize(10);
  doc.text("Grand Total", subWorkX, grandLabelY);
  doc.font(rupeeFonts.bold).fontSize(10);
  doc.text(money(grandTotal), amountX, grandLabelY, {
    width: amountWidth,
    align: "right",
  });
  doc.moveDown(1);

  const roundLabelY = doc.y;
  doc.font("Helvetica").fontSize(10);
  doc.text("Round off", subWorkX, roundLabelY);
  doc.font(rupeeFonts.regular).fontSize(10);
  doc.text(money(roundOff), amountX, roundLabelY, {
    width: amountWidth,
    align: "right",
  });
  doc.moveDown(0.8);

  const words = amountInIndianWords(roundOff);
  doc.font("Helvetica-Oblique").fontSize(10);
  doc.text(words, left, doc.y, { width: right - left });
  doc.moveDown(0.8);

  doc.font("Helvetica").fontSize(10);
  doc.text("-".repeat(88), left, doc.y);

  drawReportStamp(doc, stamp);
  applyTrialReportBranding(doc);
  doc.end();
}

app.get("/api/recap-preparation", async (req, res) => {
  const workId = Number(req.query.projectId || req.query.workId);
  if (!workId) {
    return res.status(400).json({ message: "Work is required." });
  }

  try {
    const workResult = await pool.query(
      `SELECT "WorkName" FROM "MasterWork" WHERE "MasterWorkId" = $1`,
      [workId],
    );
    if (!workResult.rows[0]) {
      return res.status(404).json({ message: "Selected Work was not found." });
    }
    const subWorks = await loadRecapSubWorks(workId);
    if (!subWorks.length) {
      return res.status(404).json({
        message: "No Sub Works found for the selected Work.",
      });
    }
    const recapResult = await pool.query(
      `SELECT "RecapId", "Description"
       FROM "MasterRecap"
       ORDER BY "Description" ASC, "RecapId" ASC`,
    );
    return res.json({
      workName: workResult.rows[0].WorkName || "Untitled Work",
      subWorks,
      recapOptions: recapResult.rows,
    });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ message: err.message });
  }
});

app.get("/api/generate-recap-report", async (req, res) => {
  const { projectId } = req.query;
  console.log("Generate Recapitulation Report Called.");
  console.log("Work Id: ", projectId);

  if (!projectId) {
    return res.status(400).json({ message: "Work is required." });
  }

  try {
    const workResult = await pool.query(
      `SELECT "WorkName" FROM "MasterWork" WHERE "MasterWorkId" = $1`,
      [projectId],
    );
    if (!workResult.rows[0]) {
      return res.status(404).json({ message: "Selected Work was not found." });
    }
    const projectName = workResult.rows[0].WorkName || "Untitled Work";
    const subWorkRows = await loadRecapSubWorks(projectId);
    if (!subWorkRows.length) {
      return res.status(404).json({
        message: "No Sub Works found for the selected Work.",
      });
    }
    streamRecapPdf(res, {
      projectId,
      projectName,
      subWorkRows,
      additions: [],
      stamp: await loadReportStamp(req.query.userId),
    });
  } catch (err) {
    console.error(err);
    if (!res.headersSent) {
      res.status(500).json({ message: err.message });
    }
  }
});

app.post("/api/generate-recap-report", async (req, res) => {
  const projectId = Number(req.body?.projectId || req.body?.workId);
  const submitted = Array.isArray(req.body?.subWorks) ? req.body.subWorks : [];
  const charges = Array.isArray(req.body?.charges) ? req.body.charges : [];

  if (!projectId) {
    return res.status(400).json({ message: "Work is required." });
  }
  if (!submitted.length) {
    return res.status(400).json({ message: "Sub Work list is required." });
  }

  const client = await pool.connect();
  try {
    const workResult = await client.query(
      `SELECT "WorkName" FROM "MasterWork" WHERE "MasterWorkId" = $1`,
      [projectId],
    );
    if (!workResult.rows[0]) {
      return res.status(404).json({ message: "Selected Work was not found." });
    }
    const projectName = workResult.rows[0].WorkName || "Untitled Work";

    const stored = await loadRecapSubWorks(projectId);
    const storedById = new Map(stored.map((row) => [Number(row.subWorkId), row]));
    const ids = submitted.map((row) => Number(row.subWorkId));
    if (
      ids.length !== storedById.size ||
      ids.some((id) => !storedById.has(id)) ||
      new Set(ids).size !== ids.length
    ) {
      return res.status(400).json({
        message: "The Sub Work list must include every Sub Work of this Work once.",
      });
    }

    const subWorkRows = submitted.map((row) => {
      const storedRow = storedById.get(Number(row.subWorkId));
      const amount = Number(row.amount);
      return {
        subWorkId: Number(row.subWorkId),
        label: storedRow.label,
        amount: Number.isFinite(amount) ? amount : 0,
        isWorkPortion: row.isWorkPortion === true,
      };
    });

    await client.query("BEGIN");
    await client.query(
      `UPDATE "MasterSubWork"
       SET "Sequence" = "Sequence" + 100000
       WHERE "WorkId" = $1
         AND COALESCE("MarkForDeletion", false) = false`,
      [projectId],
    );
    for (let i = 0; i < subWorkRows.length; i += 1) {
      await client.query(
        `UPDATE "MasterSubWork"
         SET "Sequence" = $1, "IsWorkPortion" = $2
         WHERE "SubWorkId" = $3 AND "WorkId" = $4`,
        [
          i + 1,
          subWorkRows[i].isWorkPortion,
          subWorkRows[i].subWorkId,
          projectId,
        ],
      );
    }
    await client.query("COMMIT");

    const additions = [];
    for (const charge of charges) {
      const recapId = Number(charge.recapId);
      const percentage = Number(charge.percentage);
      const applyOnWorkPortion = charge.applyOnWorkPortion === true;
      if (!recapId || !Number.isFinite(percentage)) {
        return res.status(400).json({
          message: "Each additional charge needs a Description and a percentage.",
        });
      }
      const recapResult = await client.query(
        `SELECT "Description" FROM "MasterRecap" WHERE "RecapId" = $1`,
        [recapId],
      );
      if (!recapResult.rows[0]) {
        return res.status(400).json({ message: "Selected Description was not found." });
      }
      const description = recapResult.rows[0].Description || "Recap";
      const base = applyOnWorkPortion
        ? subWorkRows
            .filter((row) => row.isWorkPortion)
            .reduce((sum, row) => sum + row.amount, 0)
        : subWorkRows.reduce((sum, row) => sum + row.amount, 0);
      additions.push({
        label: `${description} @ ${percentage}% ${
          applyOnWorkPortion ? "on Work Portion" : "on all Sub Works"
        }`,
        amount: (base * percentage) / 100,
      });
    }

    streamRecapPdf(res, {
      projectId,
      projectName,
      subWorkRows,
      additions,
      stamp: await loadReportStamp(req.body?.userId),
    });
  } catch (err) {
    try {
      await client.query("ROLLBACK");
    } catch (_) {
      /* ignore */
    }
    console.error(err);
    if (!res.headersSent) {
      res.status(500).json({ message: err.message });
    }
  } finally {
    client.release();
  }
});

/**
 * Lead Statement Report — portrait table grouped by SSR Region.
 * Columns: Sr.No. | Material Name | Quarry Name | Lead Distance in Km | Lead Charges
 */
app.get("/api/generate-lead-statement-report", async (req, res) => {
  const workId = Number(req.query.workId || req.query.projectId);
  if (!workId) {
    return res.status(400).json({ message: "Please Select Work." });
  }

  try {
    const workResult = await pool.query(
      `SELECT "MasterWorkId", "WorkName"
       FROM "MasterWork"
       WHERE "MasterWorkId" = $1`,
      [workId],
    );
    if (!workResult.rows[0]) {
      return res.status(404).json({ message: "Selected Work was not found." });
    }
    const workName = workResult.rows[0].WorkName || "Untitled Work";

    const regionResult = await pool.query(
      `SELECT DISTINCT i."RegionId" AS "SSRRegionId",
              r."SSRRegionName", r."SSRRegionShortName"
       FROM "WorkAbstract" wa
       INNER JOIN "MasterItem" i ON i."ItemId" = wa."ItemId"
       INNER JOIN "MasterSSRRegion" r ON r."SSRRegionId" = i."RegionId"
       WHERE wa."WorkId" = $1
         AND i."RegionId" IS NOT NULL
       ORDER BY r."SSRRegionName" ASC`,
      [workId],
    );

    const leadGroups = [];
    for (const region of regionResult.rows) {
      const materialsResult = await pool.query(
        `
        SELECT DISTINCT ON (ra."ComponentId")
          ra."ComponentId" AS "MaterialId",
          m."MaterialShortDescription",
          u."UnitShortName",
          wl."QuaryName",
          wl."LeadDistanceKm",
          wl."Remarks",
          wl."Lead"
        FROM "WorkAbstract" wa
        INNER JOIN "MasterItem" i ON i."ItemId" = wa."ItemId"
        INNER JOIN "MasterRAComponent" ra
          ON ra."ItemId" = i."ItemId"
         AND ra."ComponentType" = $3
        INNER JOIN "MasterMaterial" m
          ON m."MaterialId" = ra."ComponentId"
         AND m."MaterialLoadFactor" > 0
        LEFT JOIN "MasterUnit" u ON u."UnitId" = m."MaterialUnitId"
        LEFT JOIN "WorkLead" wl
          ON wl."MasterWorkId" = $1
         AND wl."MaterialId" = ra."ComponentId"
        WHERE wa."WorkId" = $1
          AND i."RegionId" = $2
        ORDER BY ra."ComponentId", m."MaterialShortDescription" ASC NULLS LAST
        `,
        [workId, region.SSRRegionId, RA_COMPONENT_TYPE_MATERIAL],
      );

      if (!materialsResult.rows.length) continue;

      const rows = [...materialsResult.rows].sort((a, b) =>
        String(a.MaterialShortDescription || "").localeCompare(
          String(b.MaterialShortDescription || ""),
        ),
      );

      leadGroups.push({
        SSRRegionId: region.SSRRegionId,
        SSRRegionName: region.SSRRegionName,
        SSRRegionShortName: region.SSRRegionShortName,
        rows,
      });
    }

    if (!leadGroups.length) {
      return res.status(404).json({
        message:
          "No lead materials found for this work. Add abstract items with material components first.",
      });
    }

    const fmtNum = (value, digits = 2) => {
      if (value === null || value === undefined || value === "") return "";
      const n = Number(value);
      if (!Number.isFinite(n)) return "";
      return n.toLocaleString("en-IN", {
        minimumFractionDigits: digits,
        maximumFractionDigits: digits,
      });
    };

    const fmtLeadKm = (value) => {
      if (value === null || value === undefined || value === "") return "";
      const n = Number(value);
      if (!Number.isFinite(n)) return "";
      const text = Number.isInteger(n) ? String(n) : fmtNum(n, 2);
      return `${text} Km.`;
    };

    res.setHeader("Content-Type", "application/pdf");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="Work-${workId}-LeadStatement.pdf"`,
    );

    const doc = new PDFDocument({
      size: "A4",
      margin: 40,
      bufferPages: true,
    });
    doc.pipe(res);

    const left = 40;
    const right = doc.page.width - 40;
    const width = right - left;
    const pageBottom = doc.page.height - doc.page.margins.bottom;

    // Portrait columns:
    // 1 Sr.No. | 2 Material Name | 3 Quarry Name | 4 Lead Distance in Km | 5 Lead Charges
    const col = {
      sr: left,
      material: left + 40,
      quarry: left + 220,
      leadKm: left + 355,
      lead: left + 445,
    };
    const colW = {
      sr: 40,
      material: 180,
      quarry: 135,
      leadKm: 90,
      lead: right - (left + 445),
    };
    const xLines = [
      left,
      col.material,
      col.quarry,
      col.leadKm,
      col.lead,
      right,
    ];

    const ensureSpace = (needed) => {
      if (doc.y + needed > pageBottom - 24) {
        doc.addPage();
        return true;
      }
      return false;
    };

    const drawOuterBoxTop = (y) => {
      doc.moveTo(left, y).lineTo(right, y).stroke();
    };

    const drawRowBorders = (yTop, yBottom) => {
      doc.moveTo(left, yBottom).lineTo(right, yBottom).stroke();
      for (const x of xLines) {
        doc.moveTo(x, yTop).lineTo(x, yBottom).stroke();
      }
    };

    const drawPageHeader = () => {
      doc.font("Helvetica-Bold").fontSize(14);
      doc.text("Lead Statement", left, doc.y, { width, align: "center" });
      doc.moveDown(0.55);
      doc.font("Helvetica-Bold").fontSize(10);
      doc.text(`Name of Work : ${workName}`, left, doc.y, { width });
      doc.moveDown(0.7);
    };

    const drawColumnHeader = () => {
      const pad = 4;
      const headerLines = [
        { x: col.sr, w: colW.sr, t: "Sr.No.", align: "center" },
        { x: col.material, w: colW.material, t: "Material Name", align: "left" },
        { x: col.quarry, w: colW.quarry, t: "Quarry Name", align: "left" },
        {
          x: col.leadKm,
          w: colW.leadKm,
          t: "Lead Distance\n(in Km.)",
          align: "center",
        },
        {
          x: col.lead,
          w: colW.lead,
          t: "Lead Charges\n(In Rs.)",
          align: "center",
        },
      ];
      const h = Math.max(
        28,
        ...headerLines.map(
          (c) => doc.heightOfString(c.t, { width: c.w - pad * 2 }) + pad * 2,
        ),
      );
      const yTop = doc.y;
      drawOuterBoxTop(yTop);
      doc.font("Helvetica-Bold").fontSize(8);
      for (const c of headerLines) {
        doc.text(c.t, c.x + pad, yTop + pad, {
          width: c.w - pad * 2,
          align: c.align,
        });
      }
      const yBottom = yTop + h;
      drawRowBorders(yTop, yBottom);
      doc.y = yBottom;
    };

    const drawRegionRow = (regionLabel) => {
      const pad = 4;
      const h = 18;
      const yTop = doc.y;
      doc.font("Helvetica-Bold").fontSize(9);
      doc.text(regionLabel, left + pad, yTop + pad, {
        width: width - pad * 2,
        align: "left",
      });
      const yBottom = yTop + h;
      doc.moveTo(left, yBottom).lineTo(right, yBottom).stroke();
      doc.moveTo(left, yTop).lineTo(left, yBottom).stroke();
      doc.moveTo(right, yTop).lineTo(right, yBottom).stroke();
      doc.y = yBottom;
    };

    drawPageHeader();
    drawColumnHeader();

    for (const group of leadGroups) {
      const regionLabel =
        group.SSRRegionName || group.SSRRegionShortName || "Region";

      if (ensureSpace(50)) {
        drawPageHeader();
        drawColumnHeader();
      }
      drawRegionRow(regionLabel);

      let sr = 0;
      for (const row of group.rows) {
        sr += 1;
        const material =
          row.MaterialShortDescription || String(row.MaterialId || "");
        const quarry = row.QuaryName || "";
        const leadKm = fmtLeadKm(row.LeadDistanceKm);
        const leadCharges = fmtNum(row.Lead, 2);
        const pad = 3;

        doc.font("Helvetica").fontSize(8);
        const rowHeight = Math.max(
          16,
          doc.heightOfString(material, { width: colW.material - pad * 2 }) +
            pad * 2,
          doc.heightOfString(quarry, { width: colW.quarry - pad * 2 }) +
            pad * 2,
        );

        if (ensureSpace(rowHeight + 4)) {
          drawPageHeader();
          drawColumnHeader();
          drawRegionRow(`${regionLabel} (contd.)`);
          doc.font("Helvetica").fontSize(8);
        }

        const yTop = doc.y;
        doc.text(String(sr), col.sr + pad, yTop + pad, {
          width: colW.sr - pad * 2,
          align: "center",
        });
        doc.text(material, col.material + pad, yTop + pad, {
          width: colW.material - pad * 2,
        });
        doc.text(quarry, col.quarry + pad, yTop + pad, {
          width: colW.quarry - pad * 2,
        });
        doc.text(leadKm, col.leadKm + pad, yTop + pad, {
          width: colW.leadKm - pad * 2,
          align: "center",
        });
        doc.text(leadCharges, col.lead + pad, yTop + pad, {
          width: colW.lead - pad * 2,
          align: "right",
        });
        const yBottom = yTop + rowHeight;
        drawRowBorders(yTop, yBottom);
        doc.y = yBottom;
      }
    }

    await applyReportClose(doc, req.query.userId, {
      pageNumberText: (i, count) => `Page ${i + 1} of ${count}`,
    });

    doc.end();
  } catch (err) {
    console.error(err);
    if (!res.headersSent) {
      res.status(500).json({ message: err.message });
    }
  }
});

/**
 * Material Consumption Statement.
 * Materials come from WorkMaterial for the selected work. For each material,
 * every WorkAbstract item on that work is checked against MasterRAComponent.
 * Matching rows use that component as the rate of consumption.
 */
app.get("/api/generate-material-consumption-report", async (req, res) => {
  const workId = Number(req.query.workId || req.query.projectId);
  if (!workId) {
    return res.status(400).json({ message: "Please Select Work." });
  }

  try {
    const workResult = await pool.query(
      `SELECT "WorkName" FROM "MasterWork" WHERE "MasterWorkId" = $1`,
      [workId],
    );
    if (!workResult.rows[0]) {
      return res.status(404).json({ message: "Selected Work was not found." });
    }
    const workName = workResult.rows[0].WorkName || "Untitled Work";

    const materialsResult = await pool.query(
      `SELECT wm."MaterialId",
              COALESCE(
                NULLIF(TRIM(MAX(m."MaterialShortDescription")), ''),
                NULLIF(TRIM(MAX(m."MaterialDescription")), ''),
                'Material'
              ) AS "MaterialName",
              MAX(u."UnitShortName") AS "UnitShortName"
       FROM "WorkMaterial" wm
       INNER JOIN "MasterMaterial" m ON m."MaterialId" = wm."MaterialId"
       LEFT JOIN "MasterUnit" u ON u."UnitId" = m."MaterialLocalUnitId"
       WHERE wm."WorkId" = $1
       GROUP BY wm."MaterialId"
       ORDER BY "MaterialName" ASC, wm."MaterialId" ASC`,
      [workId],
    );
    if (!materialsResult.rows.length) {
      return res.status(404).json({
        message:
          "No materials found for this work. Generate the estimate so WorkMaterial is prepared.",
      });
    }

    const abstractsResult = await pool.query(
      `SELECT wa."SubWorkId",
              wa."ItemId",
              i."ItemDescription",
              MIN(wa."Sequence") AS "ItemSequence",
              sw."Sequence" AS "SubWorkSequence",
              SUM(wa."Quantity") AS "AbstractQuantity"
       FROM "WorkAbstract" wa
       INNER JOIN "MasterItem" i ON i."ItemId" = wa."ItemId"
       LEFT JOIN "MasterSubWork" sw ON sw."SubWorkId" = wa."SubWorkId"
       WHERE wa."WorkId" = $1
       GROUP BY wa."SubWorkId", wa."ItemId", i."ItemDescription", sw."Sequence"
       ORDER BY COALESCE(sw."Sequence", 999999) ASC,
                MIN(wa."Sequence") ASC,
                wa."ItemId" ASC`,
      [workId],
    );

    const measuredResult = await pool.query(
      `SELECT wa."SubWorkId", wa."ItemId",
              COALESCE(SUM(meas."Quantity"), 0) AS "MeasuredQuantity"
       FROM "WorkMeasurement" meas
       INNER JOIN "WorkAbstract" wa
         ON wa."WorkAbstractId" = meas."WorkAbstractId"
       WHERE wa."WorkId" = $1
       GROUP BY wa."SubWorkId", wa."ItemId"`,
      [workId],
    );
    const measuredByItem = new Map(
      measuredResult.rows.map((row) => [
        `${row.SubWorkId}:${row.ItemId}`,
        Number(row.MeasuredQuantity) || 0,
      ]),
    );

    const itemIds = [
      ...new Set(abstractsResult.rows.map((row) => Number(row.ItemId))),
    ];
    const materialIds = materialsResult.rows.map((row) =>
      Number(row.MaterialId),
    );
    const componentResult = itemIds.length
      ? await pool.query(
          `SELECT ra."ItemId",
                  ra."ComponentId" AS "MaterialId",
                  COALESCE(SUM(ra."Component"), 0) AS "MaterialComponent"
           FROM "MasterRAComponent" ra
           WHERE ra."ComponentType" = $3
             AND ra."ItemId" = ANY($1::int[])
             AND ra."ComponentId" = ANY($2::int[])
           GROUP BY ra."ItemId", ra."ComponentId"`,
          [itemIds, materialIds, RA_COMPONENT_TYPE_MATERIAL],
        )
      : { rows: [] };
    const componentByKey = new Map(
      componentResult.rows.map((row) => [
        `${row.ItemId}:${row.MaterialId}`,
        Number(row.MaterialComponent) || 0,
      ]),
    );

    const cleanText = (value) =>
      String(value || "")
        .replace(/&amp;/g, "&")
        .replace(/&lt;/g, "<")
        .replace(/&gt;/g, ">")
        .replace(/&quot;/g, '"')
        .replace(/&#39;/g, "'")
        .replace(/\s+/g, " ")
        .trim();
    const fmt3 = (value) => {
      const n = Number(value);
      if (!Number.isFinite(n)) return "0.000";
      return n.toFixed(3);
    };

    const materialSections = [];
    for (const material of materialsResult.rows) {
      const materialId = Number(material.MaterialId);
      const lines = [];
      for (const item of abstractsResult.rows) {
        const componentKey = `${item.ItemId}:${materialId}`;
        if (!componentByKey.has(componentKey)) continue;
        const measured = measuredByItem.get(
          `${item.SubWorkId}:${item.ItemId}`,
        );
        const abstractQty =
          item.AbstractQuantity === null || item.AbstractQuantity === undefined
            ? null
            : Number(item.AbstractQuantity);
        const quantity =
          abstractQty === null || !Number.isFinite(abstractQty)
            ? Number(measured) || 0
            : abstractQty;
        const rate = componentByKey.get(componentKey) || 0;
        const consumption = Number((quantity * rate).toFixed(3));
        const description =
          cleanText(item.ItemDescription) || `Item ${item.ItemId}`;
        lines.push({
          itemNo:
            item.ItemSequence === null || item.ItemSequence === undefined
              ? ""
              : String(item.ItemSequence),
          subWorkNo:
            item.SubWorkSequence === null ||
            item.SubWorkSequence === undefined
              ? ""
              : String(item.SubWorkSequence),
          description:
            description.length > 150
              ? `${description.slice(0, 150)}......`
              : description,
          quantity,
          rate,
          consumption,
        });
      }
      if (!lines.length) continue;
      materialSections.push({
        name: cleanText(material.MaterialName) || `Material ${materialId}`,
        unit: cleanText(material.UnitShortName),
        lines,
      });
    }

    if (!materialSections.length) {
      return res.status(404).json({
        message:
          "No material components were found on the items of this work.",
      });
    }

    res.setHeader("Content-Type", "application/pdf");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="Work-${workId}-MaterialConsumption.pdf"`,
    );

    const doc = new PDFDocument({ size: "A4", margin: 40, bufferPages: true });
    doc.pipe(res);

    const left = 40;
    const right = 555;
    const contentWidth = right - left;
    const colW = {
      sr: 24,
      sub: 44,
      qty: 48,
      rate: 56,
      cons: 60,
    };
    const col = {
      sr: left,
      sub: left + colW.sr,
      desc: left + colW.sr + colW.sub,
      cons: right - colW.cons,
      rate: right - colW.cons - 4 - colW.rate,
      qty: right - colW.cons - 4 - colW.rate - 6 - colW.qty,
    };
    colW.desc = col.qty - col.desc - 6;
    const pageBottom = doc.page.height - doc.page.margins.bottom;
    const contentBottom = pageBottom - 18;

    const drawPageHeader = () => {
      doc.font("Helvetica-Bold").fontSize(13);
      doc.text("MATERIAL CONSUMPTION STATEMENT", left, 40, {
        width: contentWidth,
        align: "center",
      });
      doc.moveDown(0.7);
      const nameY = doc.y;
      doc.font("Helvetica-Bold").fontSize(10);
      doc.text("Name of Work", left, nameY, { lineBreak: false });
      doc.text(workName, left + 100, nameY, {
        width: contentWidth - 100,
      });
      doc.moveDown(0.45);
      doc.moveTo(left, doc.y).lineTo(right, doc.y).stroke();
      doc.moveDown(0.25);

      const headers = [
        { text: "Item\nNo", x: col.sr, w: colW.sr, align: "left" },
        { text: "Sub Work\nNo", x: col.sub, w: colW.sub, align: "left" },
        {
          text: "Material / Item Description",
          x: col.desc,
          w: colW.desc,
          align: "left",
        },
        { text: "Qty.", x: col.qty, w: colW.qty, align: "right" },
        {
          text: "Rate of\nConsumption",
          x: col.rate,
          w: colW.rate,
          align: "right",
        },
        {
          text: "Qty of\nConsumption",
          x: col.cons,
          w: colW.cons,
          align: "right",
        },
      ];
      doc.font("Helvetica-Bold").fontSize(8);
      const headerHeight = Math.max(
        ...headers.map((header) =>
          doc.heightOfString(header.text, { width: header.w }),
        ),
      );
      const headerY = doc.y;
      for (const header of headers) {
        doc.text(header.text, header.x, headerY, {
          width: header.w,
          align: header.align,
        });
      }
      doc.y = headerY + headerHeight + 3;
      doc.moveTo(left, doc.y).lineTo(right, doc.y).stroke();
      doc.moveDown(0.45);
    };

    const ensureSpace = (needed) => {
      if (doc.y + needed <= contentBottom) return false;
      doc.addPage();
      drawPageHeader();
      return true;
    };

    drawPageHeader();

    materialSections.forEach((section, sectionIndex) => {
      doc.font("Helvetica-Bold").fontSize(10);
      const nameHeight = doc.heightOfString(section.name, {
        width: contentWidth,
        align: "center",
      });
      if (sectionIndex > 0) doc.moveDown(0.7);
      if (ensureSpace(nameHeight + 36)) {
        /* header redrawn */
      }
      doc.font("Helvetica-Bold").fontSize(10);
      doc.text(section.name, left, doc.y, {
        width: contentWidth,
        align: "center",
      });
      doc.moveDown(0.35);

      section.lines.forEach((line) => {
        doc.font("Helvetica").fontSize(9);
        const descHeight = doc.heightOfString(line.description, {
          width: colW.desc,
        });
        const rowHeight = Math.max(descHeight, 12);
        if (ensureSpace(rowHeight + 4)) {
          doc.font("Helvetica-Bold").fontSize(10);
          doc.text(`${section.name} (contd.)`, left, doc.y, {
            width: contentWidth,
            align: "center",
          });
          doc.moveDown(0.35);
        }
        const rowY = doc.y;
        doc.font("Helvetica").fontSize(9);
        doc.text(line.itemNo, col.sr, rowY, { width: colW.sr });
        doc.text(line.subWorkNo, col.sub, rowY, { width: colW.sub });
        doc.text(line.description, col.desc, rowY, { width: colW.desc });
        doc.text(fmt3(line.quantity), col.qty, rowY, {
          width: colW.qty,
          align: "right",
        });
        doc.text(fmt3(line.rate), col.rate, rowY, {
          width: colW.rate,
          align: "right",
        });
        doc.text(fmt3(line.consumption), col.cons, rowY, {
          width: colW.cons,
          align: "right",
        });
        doc.y = rowY + rowHeight + 8;
      });

      const total = section.lines.reduce(
        (sum, line) => sum + line.consumption,
        0,
      );
      const totalLabel = `TOTAL ESTIMATED CONSUMPTION OF ${section.name}`;
      const totalValue = section.unit
        ? `${fmt3(total)} ${section.unit}`
        : fmt3(total);
      const labelWidth = col.cons - col.desc - 10;
      doc.font("Helvetica-Bold").fontSize(9);
      const labelHeight = doc.heightOfString(totalLabel, { width: labelWidth });
      if (ensureSpace(labelHeight + 16)) {
        doc.font("Helvetica-Bold").fontSize(10);
        doc.text(`${section.name} (contd.)`, left, doc.y, {
          width: contentWidth,
          align: "center",
        });
        doc.moveDown(0.35);
      }
      const totalY = doc.y;
      doc.font("Helvetica-Bold").fontSize(9);
      doc.text(totalLabel, col.desc, totalY, { width: labelWidth });
      doc.font("Helvetica-Bold").fontSize(9);
      doc.text(totalValue, col.cons, totalY, {
        width: colW.cons,
        align: "right",
      });
      doc.y = totalY + labelHeight + 6;
      doc.save();
      doc.dash(1, { space: 2 });
      doc.moveTo(left, doc.y).lineTo(right, doc.y).stroke();
      doc.restore();
      doc.moveDown(0.2);
    });

    await applyReportClose(doc, req.query.userId);
    doc.end();
  } catch (err) {
    console.error(err);
    if (!res.headersSent) {
      res.status(500).json({ message: err.message });
    }
  }
});

app.get("/api/generate-measurement-report", async (req, res) => {
  const { projectId, subWorkId } = req.query;

  if (!projectId) {
    return res.status(400).json({ message: "projectId is required." });
  }

  try {
    // WorkAbstract."ProjectId" stores MasterWorkId
    const workResult = await pool.query(
      `SELECT "WorkName" FROM "MasterWork" WHERE "MasterWorkId" = $1`,
      [projectId],
    );
    const projectName = workResult.rows[0]?.WorkName || "Untitled Work";

    // ── Pull every WorkAbstract (item) for the work, LEFT JOINed to its
    //    measurements so items with zero measurement rows still come back
    //    (with null measurement columns) instead of being dropped ──
    const params = [projectId];
    let subWorkFilter = "";
    const subWorkIdNum = Number(subWorkId);
    if (subWorkId && subWorkId !== "all" && subWorkIdNum > 0) {
      subWorkFilter = `AND sw."SubWorkId" = $2`;
      params.push(subWorkIdNum);
    }

    const query = `
        SELECT
          sw."SubWorkId",
          sw."SubWorkName",
          wa."WorkAbstractId",
          i."ItemId",
          i."ItemNumber",
          i."ItemDescription",
          y."Year" AS "SSRYear",
          r."SSRRegionShortName",
          u."UnitShortName",
          wm."MeasurementId",
          wm."Sequence",
          wm."Description"    AS "MeasurementDescription",
          wm."Number",
          wm."Length",
          wm."Breadth",
          wm."Height",
          wm."Quantity"       AS "MeasurementQuantity"
        FROM "WorkAbstract" wa
        JOIN "MasterItem" i ON i."ItemId" = wa."ItemId"
        LEFT JOIN "MasterYear" y ON y."YearId" = i."SSRYearId"
        LEFT JOIN "MasterSSRRegion" r ON r."SSRRegionId" = i."RegionId"
        JOIN "MasterUnit" u ON u."UnitId" = i."UnitId"
        JOIN "MasterSubWork" sw ON sw."SubWorkId" = wa."SubWorkId"
        JOIN "WorkMeasurement" wm ON wm."WorkAbstractId" = wa."WorkAbstractId"
        WHERE wa."WorkId" = $1
        ${subWorkFilter}
        ORDER BY sw."SubWorkName",
                 COALESCE(wa."Sequence", 999999) ASC,
                 i."ItemNumber",
                 COALESCE(wm."Sequence", 999999) ASC,
                 wm."MeasurementId" ASC
      `;

    const { rows } = await pool.query(query, params);

    if (rows.length === 0) {
      return res
        .status(404)
        .json({ message: "No items found for this selection." });
    }

    // Join Number/Length/Breadth/Height text for the measurement line
    const formatExpression = (row) => {
      const parts = [row.Number, row.Length, row.Breadth, row.Height]
        .map((v) => {
          if (v === null || v === undefined) return "";
          return String(v).trim().replace(/^=/, "");
        })
        .filter((v) => v !== "" && v !== "0");
      if (parts.length === 0) return "";
      return parts.join(" x ");
    };

    // ── Group rows into SubWork -> Item -> Measurement[] ──
    // Key by ItemId (not WorkAbstractId) so duplicate abstract rows for the
    // same SSR item collapse into one report block.
    const subWorkGroups = [];
    const subWorkIndexById = new Map();
    const itemIndexByKey = new Map();

    for (const row of rows) {
      if (!subWorkIndexById.has(row.SubWorkId)) {
        subWorkIndexById.set(row.SubWorkId, subWorkGroups.length);
        subWorkGroups.push({ subWorkName: row.SubWorkName, items: [] });
      }
      const group = subWorkGroups[subWorkIndexById.get(row.SubWorkId)];
      const itemKey = `${row.SubWorkId}:${row.ItemId}`;

      if (!itemIndexByKey.has(itemKey)) {
        itemIndexByKey.set(itemKey, group.items.length);
        group.items.push({
          itemNumber: row.ItemNumber,
          itemDescription: row.ItemDescription,
          unitShortName: row.UnitShortName,
          ssrYear: row.SSRYear || "",
          regionShortName: row.SSRRegionShortName || "",
          measurements: [],
        });
      }
      const item = group.items[itemIndexByKey.get(itemKey)];

      item.measurements.push({
        measurementId: Number(row.MeasurementId),
        sequence: Number(row.Sequence || 0),
        description: row.MeasurementDescription || "",
        expressionText: formatExpression(row),
        quantity:
          row.MeasurementQuantity === null ||
          row.MeasurementQuantity === undefined
            ? null
            : Number(row.MeasurementQuantity),
      });
    }

    // Order by Sequence (then MeasurementId) — first sequence at the top
    for (const group of subWorkGroups) {
      for (const item of group.items) {
        item.measurements.sort((a, b) => {
          const seqDiff =
            (a.sequence || 999999) - (b.sequence || 999999);
          if (seqDiff !== 0) return seqDiff;
          return a.measurementId - b.measurementId;
        });
      }
    }

    const isSingleSubWork =
      Boolean(subWorkId) && subWorkId !== "all" && subWorkIdNum > 0;
    const measurementFileName = isSingleSubWork
      ? `Work-${projectId}-SubWork-${subWorkIdNum}-MeasurementReport.pdf`
      : `Work-${projectId}-MeasurementReport.pdf`;

    // ── Stream the PDF back as a download ──
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="${measurementFileName}"`,
    );

    // Filing margins: left +20% and right +10% from the 40pt page margin.
    const leftMargin = 40 * 1.2;
    const rightMargin = 40 * 1.1;
    const doc = new PDFDocument({
      size: "A4",
      margins: { top: 40, bottom: 40, left: leftMargin, right: rightMargin },
      bufferPages: true,
    });
    doc.pipe(res);

    const contentRight = doc.page.width - rightMargin;
    const baseLeft = 40;
    const baseRight = 555;
    const baseSpan = baseRight - baseLeft;
    const contentSpan = contentRight - leftMargin;
    const scaleX = (x) => leftMargin + ((x - baseLeft) / baseSpan) * contentSpan;
    const colX = {
      desc: scaleX(40),
      measurement: scaleX(230),
      qty: scaleX(490),
    };
    const descWidth = contentRight - colX.desc; // full-width description line
    const measurementColWidth = colX.qty - colX.measurement - 8;
    const measurementQtyWidth = contentRight - colX.qty;
    const pageBottom = doc.page.height - doc.page.margins.bottom;

    // Title / name of work — SSR year is shown per item, not in the header.
    const drawPageHeader = () => {
      doc.font("Helvetica-Bold").fontSize(14);
      doc.text("Measurement Sheet", 0, 40, {
        width: doc.page.width,
        align: "center",
      });
      doc.moveDown(1.2);
      doc.font("Helvetica-Bold").fontSize(10);
      doc.text(`Name of Work :   ${projectName}`, colX.desc, doc.y, {
        width: descWidth,
      });
      doc.moveDown(0.5);
    };

    const drawSubWorkTitleAndTableHeader = (groupIdx, subWorkName) => {
      doc.font("Helvetica-Bold").fontSize(10);
      doc.text(
        `${groupIdx + 1}. NAME OF SUB WORK -- ${subWorkName}`,
        colX.desc,
        doc.y,
        { width: descWidth },
      );
      doc.moveDown(0.5);
      doc.moveTo(leftMargin, doc.y).lineTo(contentRight, doc.y).stroke();
      doc.moveDown(0.3);
      const tableTop = doc.y;
      doc.text("Item No. & Description", colX.desc, tableTop);
      doc.text("Measurement", colX.measurement, tableTop, {
        width: measurementColWidth,
        align: "left",
      });
      doc.text("Quantity", colX.qty, tableTop, {
        width: measurementQtyWidth,
        align: "right",
      });
      doc.moveDown(0.4);
      doc.font("Helvetica").fontSize(8);
      doc.text(["No.", "L.", "B.", "D."].join(" ".repeat(12)), colX.measurement, doc.y, {
        width: measurementColWidth,
        align: "left",
      });
      doc.moveDown(0.4);
      doc.moveTo(leftMargin, doc.y).lineTo(contentRight, doc.y).stroke();
      doc.moveDown(0.5);
    };

    subWorkGroups.forEach((group, groupIdx) => {
      if (groupIdx > 0) doc.addPage();
      drawPageHeader();
      drawSubWorkTitleAndTableHeader(groupIdx, group.subWorkName);

      const startMeasurementPage = () => {
        doc.addPage();
        drawPageHeader();
        drawSubWorkTitleAndTableHeader(groupIdx, group.subWorkName);
      };

      group.items.forEach((item, itemIdx) => {
        const refParts = [];
        if (item.regionShortName) refParts.push(item.regionShortName);
        if (item.itemNumber) refParts.push(item.itemNumber);
        const numberSuffix = refParts.length
          ? ` (Ref Item No: ${refParts.join(" ")})`
          : "";
        const ssrYearSuffix = item.ssrYear
          ? ` (SSR Year ${item.ssrYear})`
          : "";
        const descriptionWithNumber = `${item.itemDescription || ""}${numberSuffix}${ssrYearSuffix}`;
        const itemLabel = `ITEM NO. : ${itemIdx + 1}  ${descriptionWithNumber}`;
        const leftDescWidth = colX.measurement - colX.desc - 10;
        const lineHeight = 14;

        const measurementRowHeight = (m) => {
          const descText = (m.description || "").trim();
          doc.font("Helvetica").fontSize(9);
          const leftH = descText
            ? doc.heightOfString(descText, { width: leftDescWidth })
            : 0;
          const exprH = doc.heightOfString(m.expressionText || "", {
            width: measurementColWidth,
          });
          return Math.max(leftH, exprH, lineHeight) + 6;
        };

        doc.font("Helvetica").fontSize(9);
        const itemLabelHeight = doc.heightOfString(itemLabel, {
          width: descWidth,
        });
        const firstRowHeight = item.measurements.length
          ? measurementRowHeight(item.measurements[0])
          : lineHeight;

        // Start the item here when the heading and first row fit.
        // Later rows continue on the next page.
        if (doc.y + itemLabelHeight + firstRowHeight + 8 > pageBottom - 20) {
          startMeasurementPage();
        }

        // ── Item heading on the left ──
        doc.font("Helvetica-Bold").fontSize(9);
        doc.text(`ITEM NO. : ${itemIdx + 1}`, colX.desc, doc.y, {
          continued: true,
        });
        doc.font("Helvetica").fontSize(9);
        doc.text(`  ${descriptionWithNumber}`, {
          width: Math.max(80, contentRight - doc.x),
        });
        doc.moveDown(0.4);

        // ── Per row: Description (left) | Measurements (center) | Quantity (right) ──
        let totalQuantity = 0;
        item.measurements.forEach((m) => {
          if (m.quantity != null && isFinite(m.quantity)) {
            totalQuantity += m.quantity;
          }
          const rowH = measurementRowHeight(m);
          if (doc.y + rowH > pageBottom - 20) {
            startMeasurementPage();
            doc.font("Helvetica-Bold").fontSize(9);
            doc.text(`ITEM NO. : ${itemIdx + 1} (contd.)`, colX.desc, doc.y, {
              width: leftDescWidth,
            });
            doc.moveDown(0.3);
          }

          const descText = (m.description || "").trim();
          const rowTop = doc.y;

          doc.font("Helvetica").fontSize(9);
          if (descText) {
            doc.text(descText, colX.desc, rowTop, { width: leftDescWidth });
          }
          doc.text(m.expressionText || "", colX.measurement, rowTop, {
            width: measurementColWidth,
          });
          doc.text(
            m.quantity != null && isFinite(m.quantity)
              ? m.quantity.toFixed(3)
              : "",
            colX.qty,
            rowTop,
            {
              width: measurementQtyWidth,
              align: "right",
            },
          );

          doc.y = Math.max(doc.y, rowTop + rowH - 6);
          doc.moveDown(0.45);
        });

        // ── Total Quantity line ──
        if (doc.y + lineHeight > pageBottom - 20) {
          startMeasurementPage();
        }
        doc.font("Helvetica-Bold").fontSize(9);
        const totalY = doc.y;
        doc.text("Total Quantity", colX.measurement, totalY, {
          width: measurementColWidth,
        });
        doc.text(
          `${totalQuantity.toFixed(3)} ${item.unitShortName}`,
          colX.qty,
          totalY,
          { width: measurementQtyWidth, align: "right" },
        );
        doc.moveDown(1.2);
      });
    });

    await applyReportClose(doc, req.query.userId);
    doc.end();
  } catch (err) {
    console.error(err);
    if (!res.headersSent) {
      res.status(500).json({ message: err.message });
    }
  }
});

app.get("/api/generate-item-catalog-report", async (req, res) => {
  const { ssrYearId, regionId, categoryId, subCategoryId } = req.query;
  const organizationId =
    req.query.organizationId !== undefined &&
    req.query.organizationId !== null &&
    String(req.query.organizationId).trim() !== ""
      ? Number(req.query.organizationId)
      : null;

  if (!ssrYearId || !regionId) {
    return res
      .status(400)
      .json({ message: "ssrYearId and regionId are required." });
  }
  if (Number(regionId) === 3 && !organizationId) {
    return res.status(400).json({
      message: "Organisation is required for this SSR Region.",
    });
  }

  try {
    let organisationName = "";
    if (Number(regionId) === 3 && organizationId) {
      const orgResult = await pool.query(
        `SELECT "OrgName", "OrgCode"
         FROM "MasterOrganization"
         WHERE "OrganizationId" = $1`,
        [organizationId],
      );
      if (!orgResult.rows.length) {
        return res.status(404).json({ message: "Organisation not found." });
      }
      organisationName = String(
        orgResult.rows[0].OrgName || orgResult.rows[0].OrgCode || "",
      ).trim();
    }

    const params = [ssrYearId, regionId];
    let extraFilters = "";
    if (Number(regionId) === 3 && organizationId) {
      params.push(organizationId);
      extraFilters += `
          AND EXISTS (
            SELECT 1
            FROM "MasterUser" creator
            WHERE creator."UserId" = i."UserId"
              AND creator."OrganizationId" = $${params.length}
          )`;
    }
    if (categoryId) {
      params.push(categoryId);
      extraFilters += ` AND i."CategoryId" = $${params.length}`;
    }
    if (subCategoryId) {
      params.push(subCategoryId);
      extraFilters += ` AND i."SubCategoryId" = $${params.length}`;
    }

    const query = `
        SELECT
          i."ItemId",
          i."ItemNumber",
          i."ItemDescription",
          i."ItemShortDescription",
          i."CompletedRate",
          i."LabourRate",
          i."CategoryId",
          cat."SSRCategoryName",
          u."UnitShortName"
        FROM "MasterItem" i
        LEFT JOIN "MasterSSRCategory" cat ON cat."SSRCategoryId" = i."CategoryId"
        LEFT JOIN "MasterUnit" u ON u."UnitId" = i."UnitId"
        WHERE i."SSRYearId" = $1
          AND i."RegionId" = $2
          AND COALESCE(i."MarkForDeletion", false) = false
          ${extraFilters}
        ORDER BY i."CategoryId", i."ItemNumber" ASC NULLS LAST, i."ItemId" ASC
      `;

    const { rows } = await pool.query(query, params);

    if (rows.length === 0) {
      return res
        .status(404)
        .json({ message: "No items found for this selection." });
    }

    // ── Group into categories (first-seen order) ──
    const categories = [];
    const categoryIndexById = new Map();

    for (const row of rows) {
      const catKey = row.CategoryId ?? "uncategorized";
      if (!categoryIndexById.has(catKey)) {
        categoryIndexById.set(catKey, categories.length);
        categories.push({
          categoryName: row.SSRCategoryName || "Uncategorized",
          itemsByNumber: new Map(),
          rootNumbers: [],
        });
      }
      const cat = categories[categoryIndexById.get(catKey)];
      // Rows are pre-sorted by ItemNumber, so insertion order already
      // reflects display order.
      const key = row.ItemNumber || `__no_number_${row.ItemId}`;
      cat.itemsByNumber.set(key, { ...row, children: [] });
    }

    // ── Build parent/child links from ItemNumber's dot-notation.
    //    "4.1.10"  -> parent "4.1"
    //    "4.1.10A" -> parent "4.1"  (letter suffix stays on the last
    //                                segment, so it's a SIBLING of 4.1.10,
    //                                not its child) ──
    categories.forEach((cat) => {
      for (const [itemNumber, item] of cat.itemsByNumber) {
        const segments = String(itemNumber).split(".");
        const parentNumber = segments.slice(0, -1).join(".");
        if (parentNumber && cat.itemsByNumber.has(parentNumber)) {
          cat.itemsByNumber.get(parentNumber).children.push(item);
        } else {
          cat.rootNumbers.push(itemNumber);
        }
      }
    });

    const isPricedItem = (item) =>
      item.CompletedRate !== null &&
      item.CompletedRate !== undefined &&
      Number.isFinite(Number(item.CompletedRate));

    // ── Heading style / rate columns: IsFinal no longer exists on MasterItem,
    //    so infer from tree + CompletedRate. ──
    const isBoldHeading = (item) =>
      item.children.length > 0 &&
      !isPricedItem(item) &&
      item.children.every((c) => isPricedItem(c) || c.children.length === 0);

    // ── Stream the PDF back as a download ──
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="SSR_Item_Catalog.pdf"`,
    );

    const doc = new PDFDocument({ size: "A4", margin: 40, bufferPages: true });
    doc.pipe(res);

    const money = (n) =>
      Number(n || 0).toLocaleString("en-IN", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      });

    const pageLeft = 40;
    const pageRight = 555;
    const colCode = 40;
    const colCodeWidth = 52;
    const colUnit = 370;
    const colUnitWidth = 42;
    const colCompleted = 415;
    const colLabour = 485;
    const rateColWidth = 65;
    const pageBottom = doc.page.height - doc.page.margins.bottom;
    const indentPerDepth = 12;
    const rowGap = 6;

    const drawPageHeader = () => {
      let y = doc.page.margins.top;
      if (organisationName) {
        doc.font("Helvetica-Bold").fontSize(12);
        doc.text(`Organisation : ${organisationName}`, pageLeft, y, {
          width: pageRight - pageLeft,
          align: "center",
        });
        y = doc.y + 8;
      }
      doc.font("Helvetica-Bold").fontSize(9);
      doc.text("Code No", colCode, y, { width: colCodeWidth, lineBreak: false });
      doc.text("Description", 100, y, {
        width: colUnit - 110,
        lineBreak: false,
      });
      doc.text("Unit", colUnit, y, { width: colUnitWidth, lineBreak: false });
      doc.text("Completed Rate", colCompleted, y, {
        width: rateColWidth,
        align: "right",
        lineBreak: false,
      });
      doc.text("Labour Rate", colLabour, y, {
        width: rateColWidth,
        align: "right",
        lineBreak: false,
      });
      const headerBottom = y + 14;
      doc
        .moveTo(pageLeft, headerBottom)
        .lineTo(pageRight, headerBottom)
        .stroke();
      doc.y = headerBottom + 8;
    };

    const drawCategoryHeading = (categoryName) => {
      const needed = 24;
      if (doc.y + needed > pageBottom) {
        doc.addPage();
        drawPageHeader();
      }
      doc.font("Helvetica-Bold").fontSize(11);
      doc.text(categoryName || "Uncategorized", colCode, doc.y, {
        width: pageRight - colCode,
      });
      doc.moveDown(0.4);
    };

    // Measures + draws a single item row; advances doc.y past full description.
    const drawItemRow = (item, depth) => {
      if (!item) return;

      const descX = 100 + depth * indentPerDepth;
      const descWidth = colUnit - descX - 8;
      const codeX = colCode + depth * indentPerDepth;
      const codeWidth = Math.max(28, descX - codeX - 4);

      const bold = isBoldHeading(item);
      // Show unit/rates on tree leaves (IsFinal column no longer exists).
      const isLeaf = item.children.length === 0;
      const label = String(
        item.ItemDescription || item.ItemShortDescription || "",
      );

      doc.font(bold ? "Helvetica-Bold" : "Helvetica").fontSize(9);
      const descHeight = Math.max(
        12,
        doc.heightOfString(label, {
          width: descWidth,
          align: "justify",
        }),
      );
      const rowHeight = descHeight + rowGap;

      if (doc.y + rowHeight > pageBottom) {
        doc.addPage();
        drawPageHeader();
        doc.font(bold ? "Helvetica-Bold" : "Helvetica").fontSize(9);
      }

      const rowTop = doc.y;

      if (item.ItemNumber) {
        doc.text(String(item.ItemNumber), codeX, rowTop, {
          width: codeWidth,
          lineBreak: false,
        });
      }

      doc.text(label, descX, rowTop, {
        width: descWidth,
        align: "justify",
      });

      // Capture bottom after justified description, then pin unit/rates to row top.
      const afterDescY = doc.y;

      if (isLeaf) {
        doc.font("Helvetica").fontSize(9);
        doc.text(item.UnitShortName || "", colUnit, rowTop, {
          width: colUnitWidth,
          lineBreak: false,
        });
        doc.text(money(item.CompletedRate), colCompleted, rowTop, {
          width: rateColWidth,
          align: "right",
          lineBreak: false,
        });
        doc.text(money(item.LabourRate), colLabour, rowTop, {
          width: rateColWidth,
          align: "right",
          lineBreak: false,
        });
      }

      doc.y = Math.max(afterDescY, rowTop + rowHeight) + 2;

      item.children.forEach((child) => drawItemRow(child, depth + 1));
    };

    categories.forEach((cat, catIdx) => {
      if (catIdx > 0) doc.addPage();
      drawPageHeader();
      drawCategoryHeading(cat.categoryName);

      cat.rootNumbers.forEach((rootNumber) => {
        drawItemRow(cat.itemsByNumber.get(rootNumber), 0);
      });
    });

    await applyReportClose(doc, req.query.userId);
    doc.end();
  } catch (err) {
    console.error(err);
    if (!res.headersSent) {
      res.status(500).json({ message: err.message });
    }
  }
});

/** Ensure WorkStandardAddition labour-cess columns exist. */
async function ensureWorkStandardAdditionSchema() {
  await pool.query(`
    ALTER TABLE "WorkStandardAddition"
      ADD COLUMN IF NOT EXISTS "ApplyLabourCess" boolean NOT NULL DEFAULT false
  `);
  await pool.query(`
    ALTER TABLE "WorkStandardAddition"
      ADD COLUMN IF NOT EXISTS "LabourCess" numeric
  `);
  console.log("WorkStandardAddition schema ensured (ApplyLabourCess, LabourCess).");
}

/** Keep WorkStandardAddition / WorkLead / WorkMaterial serials in sync after bulk imports. */
async function ensureWorkEstimateSequences() {
  for (const [table, column] of [
    ["WorkStandardAddition", "WorkStandardAdditionId"],
    ["WorkLead", "WorkLeadId"],
    ["WorkMaterial", "WorkMaterialId"],
  ]) {
    const seqRes = await pool.query(
      `SELECT pg_get_serial_sequence($1, $2) AS seq`,
      [`"${table}"`, column],
    );
    const seq = seqRes.rows[0]?.seq;
    if (!seq) continue;
    const maxRes = await pool.query(
      `SELECT COALESCE(MAX("${column}"), 0)::bigint AS max FROM "${table}"`,
    );
    await pool.query(
      `SELECT setval($1::regclass, GREATEST($2::bigint, 1), true)`,
      [seq, maxRes.rows[0].max],
    );
  }
}

/** Interpolate CostPerTrip for a kilometer against sorted schedule rows. */
function interpolateCostPerTrip(leadKm, scheduleRows) {
  const km = Number(leadKm);
  if (!Number.isFinite(km) || !Array.isArray(scheduleRows) || !scheduleRows.length) {
    return null;
  }
  const rows = scheduleRows
    .map((r) => ({
      Kilometer: Number(r.Kilometer),
      CostPerTrip: Number(r.CostPerTrip),
    }))
    .filter((r) => Number.isFinite(r.Kilometer) && Number.isFinite(r.CostPerTrip))
    .sort((a, b) => a.Kilometer - b.Kilometer);

  if (!rows.length) return null;

  const exact = rows.find((r) => r.Kilometer === km);
  if (exact) return exact.CostPerTrip;

  let lower = null;
  let upper = null;
  for (const r of rows) {
    if (r.Kilometer <= km) lower = r;
    if (r.Kilometer >= km && !upper) upper = r;
  }

  if (lower && upper && lower.Kilometer !== upper.Kilometer) {
    return (
      lower.CostPerTrip +
      ((upper.CostPerTrip - lower.CostPerTrip) * (km - lower.Kilometer)) /
        (upper.Kilometer - lower.Kilometer)
    );
  }
  if (lower) return lower.CostPerTrip;
  if (upper) return upper.CostPerTrip;
  return null;
}

async function loadEffectiveCostSchedule(isManual, regionId, creationDate) {
  const table = isManual ? "CostPerTripManual" : "CostPerTrip";
  const effResult = await pool.query(
    `
    SELECT MAX("EffectiveDate") AS "EffectiveDate"
    FROM "${table}"
    WHERE "SSRRegionId" = $1
      AND (
        $2::date IS NULL
        OR "EffectiveDate" IS NULL
        OR "EffectiveDate" <= $2::date
      )
    `,
    [Number(regionId), creationDate || null],
  );
  let effectiveDate = effResult.rows[0]?.EffectiveDate || null;

  if (!effectiveDate) {
    const fallback = await pool.query(
      `SELECT MAX("EffectiveDate") AS "EffectiveDate"
       FROM "${table}"
       WHERE "SSRRegionId" = $1`,
      [Number(regionId)],
    );
    effectiveDate = fallback.rows[0]?.EffectiveDate || null;
  }

  if (!effectiveDate) {
    const anyRows = await pool.query(
      `SELECT "Kilometer", "CostPerTrip"
       FROM "${table}"
       WHERE "SSRRegionId" = $1
       ORDER BY "Kilometer" ASC`,
      [Number(regionId)],
    );
    return anyRows.rows;
  }

  const result = await pool.query(
    `SELECT "Kilometer", "CostPerTrip"
     FROM "${table}"
     WHERE "SSRRegionId" = $1
       AND "EffectiveDate" = $2::date
     ORDER BY "Kilometer" ASC`,
    [Number(regionId), effectiveDate],
  );
  return result.rows;
}

async function calculateLeadAmount({
  workId,
  materialId,
  regionId,
  leadDistanceKm,
}) {
  const workResult = await pool.query(
    `SELECT to_char("CreationDate", 'YYYY-MM-DD') AS "CreationDate"
     FROM "MasterWork"
     WHERE "MasterWorkId" = $1`,
    [Number(workId)],
  );
  const creationDate = workResult.rows[0]?.CreationDate || null;

  const materialResult = await pool.query(
    `SELECT m."MaterialId", m."SSRRegionId", m."IsManual",
            m."MaterialLoadFactor", m."MaterialUnitId", m."MaterialLocalUnitId"
     FROM "MasterMaterial" m
     WHERE m."MaterialId" = $1`,
    [Number(materialId)],
  );
  const material = materialResult.rows[0];
  if (!material) {
    return { lead: null, message: "Material not found." };
  }

  const effectiveRegionId = regionId || material.SSRRegionId;
  const isManual = Boolean(material.IsManual);
  const loadFactor = Number(material.MaterialLoadFactor);
  const schedule = await loadEffectiveCostSchedule(
    isManual,
    effectiveRegionId,
    creationDate,
  );
  const costPerTrip = interpolateCostPerTrip(leadDistanceKm, schedule);
  if (costPerTrip === null || !Number.isFinite(costPerTrip)) {
    return { lead: null, message: "No cost schedule found for this lead." };
  }
  const factor = Number.isFinite(loadFactor) ? loadFactor : 0;
  if (!factor) {
    return {
      lead: null,
      message: "Material LoadFactor is missing or zero.",
    };
  }
  const lead = Number((costPerTrip / factor).toFixed(4));
  return {
    lead,
    costPerTrip,
    loadFactor: factor,
    isManual,
    creationDate,
  };
}

app.get("/api/generate-estimate", async (req, res) => {
  const { workId, regionId, ssrYearId } = req.query;
  if (!workId) {
    return res.status(400).json({ message: "workId is required." });
  }

  try {
    await ensureWorkStandardAdditionSchema();
    const workResult = await pool.query(
      `SELECT "MasterWorkId", "WorkName"
       FROM "MasterWork"
       WHERE "MasterWorkId" = $1
         AND COALESCE("MarkForDeletion", false) = false`,
      [Number(workId)],
    );
    const work = workResult.rows[0];
    if (!work) {
      return res.status(404).json({ message: "Work not found." });
    }

    // Drop saved standard additions for regions that no longer have abstract items.
    await pool.query(
      `DELETE FROM "WorkStandardAddition" wsa
       WHERE wsa."MasterWorkId" = $1
         AND NOT EXISTS (
           SELECT 1
           FROM "WorkAbstract" wa
           INNER JOIN "MasterItem" i ON i."ItemId" = wa."ItemId"
           WHERE wa."WorkId" = wsa."MasterWorkId"
             AND i."RegionId" = wsa."SSRRegionId"
         )`,
      [Number(workId)],
    );

    // Distinct SSR regions from WorkAbstract checked items only.
    const regionResult = await pool.query(
      `
      SELECT DISTINCT i."RegionId" AS "SSRRegionId",
             r."SSRRegionName", r."SSRRegionShortName"
      FROM "WorkAbstract" wa
      INNER JOIN "MasterItem" i ON i."ItemId" = wa."ItemId"
      INNER JOIN "MasterSSRRegion" r ON r."SSRRegionId" = i."RegionId"
      WHERE wa."WorkId" = $1
        AND i."RegionId" IS NOT NULL
      ORDER BY r."SSRRegionName" ASC
      `,
      [Number(workId)],
    );

    const regions = [];
    for (const region of regionResult.rows) {
      // Years used by checked items of this Work in this region (via MasterItem.SSRYearId)
      const yearsResult = await pool.query(
        `SELECT DISTINCT y."Year"
         FROM "WorkAbstract" wa
         INNER JOIN "MasterItem" i ON i."ItemId" = wa."ItemId"
         INNER JOIN "MasterYear" y ON y."YearId" = i."SSRYearId"
         WHERE wa."WorkId" = $1
           AND i."RegionId" = $2
           AND y."Year" IS NOT NULL`,
        [Number(workId), region.SSRRegionId],
      );
      const yearLabels = yearsResult.rows
        .map((row) => row.Year)
        .filter((y) => y != null && String(y).trim() !== "");

      const additionParams = [region.SSRRegionId];
      let additionQuery = `
        SELECT msa."MasterStandardAdditionId", msa."SSRRegionId",
               msa."Description", msa."Percentage", msa."Year",
               r."SSRRegionName", r."SSRRegionShortName"
        FROM "MasterStandardAddition" msa
        INNER JOIN "MasterSSRRegion" r ON r."SSRRegionId" = msa."SSRRegionId"
        WHERE msa."SSRRegionId" = $1`;
      if (yearLabels.length > 0) {
        additionParams.push(yearLabels);
        additionQuery += ` AND msa."Year" = ANY($${additionParams.length}::text[])`;
      }
      additionQuery += ` ORDER BY msa."Year" ASC, msa."Description" ASC`;

      const additions = await pool.query(additionQuery, additionParams);

      const existing = await pool.query(
        `SELECT "WorkStandardAdditionId", "Description", "Percentage", "ApplyForLead",
                "ApplyLabourCess", "LabourCess"
         FROM "WorkStandardAddition"
         WHERE "MasterWorkId" = $1 AND "SSRRegionId" = $2
         ORDER BY "WorkStandardAdditionId" ASC
         LIMIT 1`,
        [Number(workId), region.SSRRegionId],
      );

      let selectedAdditionId = "";
      let applyForLead = true;
      let applyLabourCess = false;
      let labourCess = "";
      if (existing.rows[0]) {
        const match = additions.rows.find(
          (a) =>
            String(a.Description) === String(existing.rows[0].Description) &&
            Number(a.Percentage) === Number(existing.rows[0].Percentage),
        );
        selectedAdditionId = match
          ? String(match.MasterStandardAdditionId)
          : "";
        applyForLead = existing.rows[0].ApplyForLead !== false;
        if (selectedAdditionId) {
          applyLabourCess = existing.rows[0].ApplyLabourCess === true;
          labourCess =
            existing.rows[0].LabourCess === null ||
            existing.rows[0].LabourCess === undefined
              ? ""
              : String(existing.rows[0].LabourCess);
        } else {
          // Description + Percentage not matched/selected → clear labour cess in DB
          applyLabourCess = false;
          labourCess = "";
          if (
            existing.rows[0].ApplyLabourCess === true ||
            existing.rows[0].LabourCess !== null
          ) {
            await pool.query(
              `UPDATE "WorkStandardAddition"
               SET "ApplyLabourCess" = false,
                   "LabourCess" = NULL
               WHERE "WorkStandardAdditionId" = $1`,
              [existing.rows[0].WorkStandardAdditionId],
            );
          }
        }
      }

      // Always show the region row: pre-filled if previously saved, otherwise blank
      regions.push({
        SSRRegionId: region.SSRRegionId,
        SSRRegionName: region.SSRRegionName,
        SSRRegionShortName: region.SSRRegionShortName,
        selectedAdditionId,
        ApplyForLead: applyForLead,
        ApplyLabourCess: applyLabourCess,
        LabourCess: labourCess,
        options: additions.rows,
      });
    }

    const workMeta = await pool.query(
      `SELECT "MasterWorkId", "WorkName",
              to_char("CreationDate", 'YYYY-MM-DD') AS "CreationDate"
       FROM "MasterWork"
       WHERE "MasterWorkId" = $1`,
      [Number(workId)],
    );
    const workInfo = workMeta.rows[0] || work;

    const leadRegionResult = await pool.query(
      `SELECT DISTINCT i."RegionId" AS "SSRRegionId",
              r."SSRRegionName", r."SSRRegionShortName"
       FROM "WorkAbstract" wa
       INNER JOIN "MasterItem" i ON i."ItemId" = wa."ItemId"
       INNER JOIN "MasterSSRRegion" r ON r."SSRRegionId" = i."RegionId"
       WHERE wa."WorkId" = $1
         AND i."RegionId" IS NOT NULL
       ORDER BY r."SSRRegionName" ASC`,
      [Number(workId)],
    );

    const leadGroups = [];
    for (const region of leadRegionResult.rows) {
      const materialsResult = await pool.query(
        `
        SELECT DISTINCT ON (ra."ComponentId")
          ra."ComponentId" AS "MaterialId",
          m."MaterialShortDescription",
          m."MaterialUnitId",
          m."MaterialLocalUnitId",
          m."IsManual",
          m."MaterialLoadFactor",
          u."UnitShortName",
          wl."WorkLeadId",
          wl."QuaryName",
          wl."LeadDistanceKm",
          wl."Remarks",
          wl."Lead"
        FROM "WorkAbstract" wa
        INNER JOIN "MasterItem" i ON i."ItemId" = wa."ItemId"
        INNER JOIN "MasterRAComponent" ra
          ON ra."ItemId" = i."ItemId"
         AND ra."ComponentType" = $3
        INNER JOIN "MasterMaterial" m
          ON m."MaterialId" = ra."ComponentId"
         AND m."MaterialLoadFactor" > 0
        LEFT JOIN "MasterUnit" u ON u."UnitId" = m."MaterialUnitId"
        LEFT JOIN "WorkLead" wl
          ON wl."MasterWorkId" = $1
         AND wl."MaterialId" = ra."ComponentId"
        WHERE wa."WorkId" = $1
          AND i."RegionId" = $2
        ORDER BY ra."ComponentId", m."MaterialShortDescription" ASC NULLS LAST
        `,
        [Number(workId), region.SSRRegionId, RA_COMPONENT_TYPE_MATERIAL],
      );

      if (!materialsResult.rows.length) continue;

      const sortedMaterials = [...materialsResult.rows].sort((a, b) =>
        String(a.MaterialShortDescription || "").localeCompare(
          String(b.MaterialShortDescription || ""),
        ),
      );

      const rows = [];
      for (const mat of sortedMaterials) {
        let leadValue =
          mat.Lead === null || mat.Lead === undefined ? null : Number(mat.Lead);
        const distance =
          mat.LeadDistanceKm === null || mat.LeadDistanceKm === undefined
            ? null
            : Number(mat.LeadDistanceKm);

        if (distance !== null && Number.isFinite(distance)) {
          const calc = await calculateLeadAmount({
            workId,
            materialId: mat.MaterialId,
            regionId: region.SSRRegionId,
            leadDistanceKm: distance,
          });
          if (calc.lead !== null) leadValue = calc.lead;
        }

        rows.push({
          MaterialId: mat.MaterialId,
          MaterialShortDescription: mat.MaterialShortDescription,
          MaterialUnitId: mat.MaterialUnitId,
          UnitShortName: mat.UnitShortName || "",
          IsManual: Boolean(mat.IsManual),
          MaterialLoadFactor: mat.MaterialLoadFactor,
          WorkLeadId: mat.WorkLeadId || null,
          QuaryName: mat.QuaryName || "",
          LeadDistanceKm:
            distance === null || !Number.isFinite(distance) ? "" : String(distance),
          Remarks: mat.Remarks || "",
          Lead: leadValue,
        });
      }

      leadGroups.push({
        SSRRegionId: region.SSRRegionId,
        SSRRegionName: region.SSRRegionName,
        SSRRegionShortName: region.SSRRegionShortName,
        rows,
      });
    }

    return res.json({
      work: {
        MasterWorkId: workInfo.MasterWorkId,
        WorkName: workInfo.WorkName,
        CreationDate: workInfo.CreationDate || null,
      },
      regions,
      leadGroups,
    });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ message: error.message });
  }
});

app.post("/api/calculate-lead", async (req, res) => {
  const { workId, materialId, regionId, leadDistanceKm } = req.body || {};
  if (!workId) {
    return res.status(400).json({ message: "workId is required." });
  }
  if (!materialId) {
    return res.status(400).json({ message: "materialId is required." });
  }
  if (
    leadDistanceKm === "" ||
    leadDistanceKm === null ||
    leadDistanceKm === undefined ||
    Number.isNaN(Number(leadDistanceKm))
  ) {
    return res.status(400).json({ message: "leadDistanceKm is required." });
  }

  try {
    const result = await calculateLeadAmount({
      workId,
      materialId,
      regionId,
      leadDistanceKm: Number(leadDistanceKm),
    });
    if (result.lead === null) {
      return res.status(400).json({
        message: result.message || "Unable to calculate lead.",
      });
    }
    return res.json(result);
  } catch (error) {
    console.error(error);
    return res.status(500).json({ message: error.message });
  }
});

app.post("/api/work-leads", async (req, res) => {
  const { workId, rows } = req.body || {};
  if (!workId) {
    return res.status(400).json({ message: "workId is required." });
  }
  if (!Array.isArray(rows) || rows.length === 0) {
    return res.status(400).json({ message: "rows array is required." });
  }

  const client = await pool.connect();
  try {
    await ensureWorkEstimateSequences();
    await client.query("BEGIN");
    await client.query(`DELETE FROM "WorkLead" WHERE "MasterWorkId" = $1`, [
      Number(workId),
    ]);

    const inserted = [];
    for (let i = 0; i < rows.length; i += 1) {
      const row = rows[i] || {};
      if (!row.MaterialId) {
        throw Object.assign(
          new Error(`Row ${i + 1}: MaterialId is required.`),
          { status: 400 },
        );
      }
      if (
        row.LeadDistanceKm === "" ||
        row.LeadDistanceKm === null ||
        row.LeadDistanceKm === undefined ||
        Number.isNaN(Number(row.LeadDistanceKm))
      ) {
        throw Object.assign(
          new Error(`Row ${i + 1}: Lead in Km is required.`),
          { status: 400 },
        );
      }

      const materialMeta = await client.query(
        `SELECT "MaterialUnitId"
         FROM "MasterMaterial"
         WHERE "MaterialId" = $1`,
        [Number(row.MaterialId)],
      );
      const materialUnitId = Number(materialMeta.rows[0]?.MaterialUnitId);
      if (!materialUnitId) {
        throw Object.assign(
          new Error(
            `Row ${i + 1}: MaterialUnitId not found on MasterMaterial.`,
          ),
          { status: 400 },
        );
      }

      let leadValue =
        row.Lead === "" || row.Lead === null || row.Lead === undefined
          ? null
          : Number(row.Lead);
      if (leadValue === null || Number.isNaN(leadValue)) {
        const calc = await calculateLeadAmount({
          workId,
          materialId: row.MaterialId,
          regionId: row.SSRRegionId,
          leadDistanceKm: Number(row.LeadDistanceKm),
        });
        leadValue = calc.lead;
      }
      if (leadValue === null || Number.isNaN(Number(leadValue))) {
        throw Object.assign(
          new Error(`Row ${i + 1}: Unable to calculate Lead.`),
          { status: 400 },
        );
      }

      const result = await client.query(
        `INSERT INTO "WorkLead"
         ("MasterWorkId", "MaterialId", "Lead", "MaterialUnitId",
          "QuaryName", "Remarks", "LeadDistanceKm")
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         RETURNING "WorkLeadId", "MasterWorkId", "MaterialId", "Lead",
                   "MaterialUnitId", "QuaryName", "Remarks", "LeadDistanceKm"`,
        [
          Number(workId),
          Number(row.MaterialId),
          Number(leadValue),
          materialUnitId,
          row.QuaryName ? String(row.QuaryName).trim() : null,
          row.Remarks ? String(row.Remarks).trim() : null,
          Number(row.LeadDistanceKm),
        ],
      );
      inserted.push(result.rows[0]);
    }

    await client.query("COMMIT");
    return res.status(201).json({ data: inserted, count: inserted.length });
  } catch (error) {
    try {
      await client.query("ROLLBACK");
    } catch (_) {
      /* ignore */
    }
    console.error(error);
    return res
      .status(error.status || 500)
      .json({ message: error.message });
  } finally {
    client.release();
  }
});

app.post("/api/work-standard-additions", async (req, res) => {
  const { workId, rows } = req.body || {};
  if (!workId) {
    return res.status(400).json({ message: "workId is required." });
  }
  if (!Array.isArray(rows)) {
    return res.status(400).json({
      message: "rows must be an array (blank regions are omitted).",
    });
  }

  const client = await pool.connect();
  try {
    await ensureWorkStandardAdditionSchema();
    await ensureWorkEstimateSequences();
    await client.query("BEGIN");

    await client.query(
      `DELETE FROM "WorkStandardAddition" WHERE "MasterWorkId" = $1`,
      [Number(workId)],
    );

    const inserted = [];
    for (const row of rows) {
      const regionId = row.SSRRegionId || row.regionId;
      const description = row.Description;
      const percentage = row.Percentage;
      if (!regionId || description === undefined || description === null) {
        throw Object.assign(
          new Error("Each row needs SSRRegionId, Description, and Percentage."),
          { status: 400 },
        );
      }
      const applyForLead =
        row.ApplyForLead === false ||
        row.ApplyForLead === "false" ||
        row.ApplyForLead === 0 ||
        row.ApplyForLead === "0"
          ? false
          : true;
      const hasDescription = String(description).trim() !== "";
      const applyLabourCess =
        hasDescription &&
        (row.ApplyLabourCess === true ||
          row.ApplyLabourCess === "true" ||
          row.ApplyLabourCess === 1 ||
          row.ApplyLabourCess === "1");
      let labourCess = null;
      if (applyLabourCess) {
        if (
          row.LabourCess === "" ||
          row.LabourCess === null ||
          row.LabourCess === undefined ||
          Number.isNaN(Number(row.LabourCess))
        ) {
          throw Object.assign(
            new Error(
              "Labour Cess (%) is required when Apply Labour Cess is Yes.",
            ),
            { status: 400 },
          );
        }
        labourCess = Number(row.LabourCess);
      }
      const result = await client.query(
        `INSERT INTO "WorkStandardAddition"
         ("MasterWorkId", "SSRRegionId", "Description", "Percentage",
          "ApplyForLead", "ApplyLabourCess", "LabourCess")
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         RETURNING "WorkStandardAdditionId", "MasterWorkId", "SSRRegionId",
                   "Description", "Percentage", "ApplyForLead",
                   "ApplyLabourCess", "LabourCess"`,
        [
          Number(workId),
          Number(regionId),
          String(description).trim(),
          Number(percentage),
          applyForLead,
          applyLabourCess,
          labourCess,
        ],
      );
      inserted.push(result.rows[0]);
    }

    await client.query("COMMIT");
    return res.status(201).json({ data: inserted, count: inserted.length });
  } catch (error) {
    try {
      await client.query("ROLLBACK");
    } catch (_) {
      /* ignore */
    }
    console.error(error);
    return res
      .status(error.status || 500)
      .json({ message: error.message });
  } finally {
    client.release();
  }
});

/**
 * Populate / update WorkMaterial and WorkAbstract rates for a Work.
 * WorkStandardAddition is optional per region (blank regions use % = 0).
 */
app.post("/api/populate-work-materials", async (req, res) => {
  const { workId } = req.body || {};
  const resolvedWorkId = Number(workId);
  if (!resolvedWorkId) {
    return res.status(400).json({ message: "workId is required." });
  }

  const client = await pool.connect();
  try {
    await ensureWorkEstimateSequences();
    await client.query("BEGIN");

    const workRow = await client.query(
      `SELECT "MasterWorkId", "WorkName" FROM "MasterWork" WHERE "MasterWorkId" = $1`,
      [resolvedWorkId],
    );
    if (!workRow.rows[0]) {
      await client.query("ROLLBACK");
      return res.status(404).json({ message: "Selected Work was not found." });
    }

    const additionsResult = await client.query(
      `SELECT "WorkStandardAdditionId", "SSRRegionId", "Description", "Percentage",
              "ApplyForLead", "ApplyLabourCess", "LabourCess"
       FROM "WorkStandardAddition"
       WHERE "MasterWorkId" = $1`,
      [resolvedWorkId],
    );
    const additionByRegion = new Map(
      additionsResult.rows.map((row) => [
        Number(row.SSRRegionId),
        {
          WorkStandardAdditionId: Number(row.WorkStandardAdditionId),
          Description: row.Description || "",
          Percentage: Number(row.Percentage) || 0,
          ApplyForLead: row.ApplyForLead !== false,
          ApplyLabourCess: row.ApplyLabourCess === true,
          LabourCess:
            row.LabourCess === null || row.LabourCess === undefined
              ? 0
              : Number(row.LabourCess) || 0,
        },
      ]),
    );

    const leadsResult = await client.query(
      `SELECT "MaterialId", "LeadDistanceKm", "Lead"
       FROM "WorkLead"
       WHERE "MasterWorkId" = $1`,
      [resolvedWorkId],
    );
    const leadByMaterial = new Map(
      leadsResult.rows.map((row) => [
        Number(row.MaterialId),
        {
          LeadDistanceKm:
            row.LeadDistanceKm === null || row.LeadDistanceKm === undefined
              ? null
              : Number(row.LeadDistanceKm),
          Lead:
            row.Lead === null || row.Lead === undefined
              ? 0
              : Number(row.Lead) || 0,
        },
      ]),
    );

    await client.query(`DELETE FROM "WorkMaterial" WHERE "WorkId" = $1`, [
      resolvedWorkId,
    ]);

    const abstracts = await client.query(
      `SELECT wa."WorkAbstractId", wa."WorkId", wa."SubWorkId", wa."ItemId",
              wa."Sequence", wa."ProjectId", wa."GroupId",
              i."RegionId", i."CompletedRate"
       FROM "WorkAbstract" wa
       INNER JOIN "MasterItem" i ON i."ItemId" = wa."ItemId"
       WHERE wa."WorkId" = $1
       ORDER BY wa."WorkId" ASC, wa."SubWorkId" ASC, wa."Sequence" ASC,
                wa."WorkAbstractId" ASC`,
      [resolvedWorkId],
    );

    const groupsResult = await client.query(
      `SELECT "SubWorkId", "GroupId", "Sequence", "WorkGroupId", "Percentage"
       FROM "WorkMeasurementGroup"
       WHERE "WorkId" = $1
       ORDER BY "SubWorkId" ASC, COALESCE("Sequence", 999999) ASC, "WorkGroupId" ASC`,
      [resolvedWorkId],
    );
    const groupsBySubWork = new Map();
    for (const group of groupsResult.rows) {
      const key = Number(group.SubWorkId);
      if (!groupsBySubWork.has(key)) groupsBySubWork.set(key, []);
      groupsBySubWork.get(key).push(group);
    }

    const qtyResult = await client.query(
      `SELECT wa."SubWorkId", wa."ItemId", wm."GroupId",
              COALESCE(SUM(wm."Quantity"), 0) AS "Quantity",
              COUNT(*)::int AS "MeasurementCount"
       FROM "WorkMeasurement" wm
       INNER JOIN "WorkAbstract" wa ON wa."WorkAbstractId" = wm."WorkAbstractId"
       WHERE wa."WorkId" = $1
       GROUP BY wa."SubWorkId", wa."ItemId", wm."GroupId"`,
      [resolvedWorkId],
    );
    const qtyMap = new Map();
    for (const row of qtyResult.rows) {
      const groupKey = row.GroupId == null ? "null" : String(row.GroupId);
      qtyMap.set(`${row.SubWorkId}:${row.ItemId}:${groupKey}`, {
        quantity: Number(row.Quantity) || 0,
        count: Number(row.MeasurementCount) || 0,
      });
    }
    const quantityEntry = (subWorkId, itemId, groupId) => {
      const groupKey = groupId == null ? "null" : String(groupId);
      return qtyMap.get(`${subWorkId}:${itemId}:${groupKey}`) || null;
    };
    const quantityFor = (subWorkId, itemId, groupId) =>
      quantityEntry(subWorkId, itemId, groupId)?.quantity || 0;
    const totalQuantityFor = (subWorkId, itemId) => {
      const prefix = `${subWorkId}:${itemId}:`;
      let sum = 0;
      for (const [key, value] of qtyMap) {
        if (key.startsWith(prefix)) sum += value.quantity;
      }
      return sum;
    };

    const siblingsByItem = new Map();
    for (const row of abstracts.rows) {
      const key = `${row.SubWorkId}:${row.ItemId}`;
      if (!siblingsByItem.has(key)) siblingsByItem.set(key, []);
      siblingsByItem.get(key).push(row);
    }
    const uniqueItems = [];
    for (const rows of siblingsByItem.values()) {
      const canonical =
        rows.find((row) => row.GroupId == null) ||
        [...rows].sort(
          (a, b) => Number(a.WorkAbstractId) - Number(b.WorkAbstractId),
        )[0];
      uniqueItems.push({ canonical, rows });
    }
    uniqueItems.sort((a, b) => {
      const sub =
        Number(a.canonical.SubWorkId) - Number(b.canonical.SubWorkId);
      if (sub) return sub;
      const seq =
        Number(a.canonical.Sequence ?? 999999) -
        Number(b.canonical.Sequence ?? 999999);
      if (seq) return seq;
      return (
        Number(a.canonical.WorkAbstractId) - Number(b.canonical.WorkAbstractId)
      );
    });

    let rateAnalysisNo = 0;
    let materialsInserted = 0;
    let abstractsUpdated = 0;

    const formatNum = (value) => {
      const n = Number(value);
      if (!Number.isFinite(n)) return "0";
      return String(Number(n.toFixed(4)));
    };

    const sequencePlan = [];

    for (let itemIndex = 0; itemIndex < uniqueItems.length; itemIndex += 1) {
      const abstract = uniqueItems[itemIndex].canonical;
      const siblingRows = uniqueItems[itemIndex].rows;
      const itemId = Number(abstract.ItemId);
      const subWorkId = Number(abstract.SubWorkId) || null;
      const regionId = Number(abstract.RegionId);
      const completedRate = Number(abstract.CompletedRate) || 0;
      // Optional: if no WorkStandardAddition for this region, use 0% / no lead / no labour cess
      const addition = additionByRegion.get(regionId) || {
        Percentage: 0,
        ApplyForLead: false,
        ApplyLabourCess: false,
        LabourCess: 0,
      };

      const percentage = Number(addition.Percentage) || 0;
      const applyForLead = addition.ApplyForLead === true;
      const applyLabourCess = addition.ApplyLabourCess === true;
      const labourCess = Number(addition.LabourCess) || 0;

      const components = await client.query(
        `SELECT ra."ComponentId" AS "MaterialId",
                ra."Component" AS "MaterialComponent",
                m."ConversionFactor",
                m."MaterialUnitId"
         FROM "MasterRAComponent" ra
         INNER JOIN "MasterMaterial" m ON m."MaterialId" = ra."ComponentId"
         WHERE ra."ItemId" = $1
           AND ra."ComponentType" = $2
           AND m."MaterialLoadFactor" > 0
         ORDER BY ra."RAComponentId" ASC`,
        [itemId, RA_COMPONENT_TYPE_MATERIAL],
      );

      const withCondition = (code, text) => `${code}: ${text}`;

      let isRA = false;
      let sumAmount = 0;

      if (components.rows.length) {
        isRA = true;
        rateAnalysisNo += 1;

        let materialSequence = 0;
        for (const comp of components.rows) {
          materialSequence += 1;
          const materialId = Number(comp.MaterialId);
          const rawComponent = Number(comp.MaterialComponent) || 0;
          const conversionFactor = Number(comp.ConversionFactor) || 0;
          const componentValue = Number(
            (rawComponent * conversionFactor).toFixed(4),
          );
          const unitId = Number(comp.MaterialUnitId) || null;
          const leadRow = leadByMaterial.get(materialId);
          const leadDistanceKmRaw = leadRow ? leadRow.LeadDistanceKm : null;
          const leadRaw = leadRow ? Number(leadRow.Lead) || 0 : 0;
          const leadDistanceKm =
            leadDistanceKmRaw === null ||
            leadDistanceKmRaw === undefined ||
            !Number.isFinite(Number(leadDistanceKmRaw))
              ? null
              : Number(Number(leadDistanceKmRaw).toFixed(2));
          const lead = Number(Number(leadRaw).toFixed(2));
          const amount = Number((componentValue * lead).toFixed(2));
          sumAmount += amount;

          await client.query(
            `INSERT INTO "WorkMaterial"
             ("WorkId", "SubWorkId", "ItemId", "Sequence", "MaterialId",
              "Component", "UnitId", "LeadDistanceKm", "Lead", "Amount", "Remarks")
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
            [
              resolvedWorkId,
              subWorkId,
              itemId,
              materialSequence,
              materialId,
              componentValue,
              unitId,
              leadDistanceKm,
              lead,
              amount,
              null,
            ],
          );
          materialsInserted += 1;
        }
      }

      const rateFor = (baseCompletedRate) => {
        let finalRate = baseCompletedRate;
        let rateString = "";
        if (!isRA) {
          if (regionId === 1) {
            if (!applyLabourCess) {
              finalRate =
                baseCompletedRate + baseCompletedRate * (percentage / 100);
              rateString = withCondition(
                "C1",
                `Final Rate = (${formatNum(baseCompletedRate)} + (${formatNum(baseCompletedRate)} * ${formatNum(percentage)}/100))`,
              );
            } else {
              const rateAfterCess =
                baseCompletedRate - baseCompletedRate * (labourCess / 100);
              finalRate =
                baseCompletedRate + rateAfterCess * (percentage / 100);
              const money2 = (n) =>
                Number(n || 0).toLocaleString("en-IN", {
                  minimumFractionDigits: 2,
                  maximumFractionDigits: 2,
                });
              const cessAmount = Number(
                (baseCompletedRate * (labourCess / 100)).toFixed(2),
              );
              const subTotalAfterCess = Number(
                (baseCompletedRate - cessAmount).toFixed(2),
              );
              const additionAmount = Number(
                (subTotalAfterCess * (percentage / 100)).toFixed(2),
              );
              const additionName =
                String(addition.Description || "").trim() ||
                "Standard Addition";
              rateString = [
                "C2: Final Rate Calculation",
                `Basic Rate = ${money2(baseCompletedRate)}`,
                `Deduct Labour Cess @ ${formatNum(labourCess)}% = (-) ${money2(cessAmount)}`,
                `Sub Total = ${money2(subTotalAfterCess)}`,
                `Add ${additionName} @${money2(percentage)}% = ${money2(additionAmount)}`,
                `Add Back Labour Cess @ ${formatNum(labourCess)}% = ${money2(cessAmount)}`,
                `Final Rate = ${money2(finalRate)}`,
              ].join("\n");
            }
          } else if (regionId === 2) {
            if (!applyLabourCess) {
              finalRate = baseCompletedRate * percentage;
              const money2 = (n) =>
                Number(n || 0).toLocaleString("en-IN", {
                  minimumFractionDigits: 2,
                  maximumFractionDigits: 2,
                });
              const factorName =
                String(addition.Description || "")
                  .replace(/\s+/g, " ")
                  .trim() || "Multiplying Factor";
              rateString = [
                "C3: Final Rate Calculation",
                `Basic Rate = ${money2(baseCompletedRate)}`,
                `${factorName} = ${formatNum(percentage)}`,
                `Final Rate = ${money2(baseCompletedRate)} * ${formatNum(percentage)} = ${money2(finalRate)}`,
              ].join("\n");
            } else {
              finalRate =
                (baseCompletedRate - baseCompletedRate * (labourCess / 100)) *
                percentage;
              rateString = withCondition(
                "C4",
                `Final Rate = ((${formatNum(baseCompletedRate)} - (${formatNum(baseCompletedRate)} * ${formatNum(labourCess)}/100)) * ${formatNum(percentage)})`,
              );
            }
          } else {
            finalRate = baseCompletedRate;
            rateString = withCondition(
              "C5",
              `Final Rate = (${formatNum(baseCompletedRate)})`,
            );
          }
          return { finalRate, rateString };
        }

        let rateCondition = "C6";
        if (!applyLabourCess) {
          if (applyForLead) {
            rateCondition = "C6";
            finalRate =
              (baseCompletedRate + sumAmount) * (1 + percentage / 100);
          } else {
            rateCondition = "C7";
            finalRate =
              baseCompletedRate +
              sumAmount +
              baseCompletedRate * (percentage / 100);
          }
        } else {
          const rateAfterCess =
            baseCompletedRate - baseCompletedRate * (labourCess / 100);
          if (applyForLead) {
            rateCondition = "C8";
            finalRate =
              baseCompletedRate +
              sumAmount +
              (rateAfterCess + sumAmount) * (percentage / 100);
          } else {
            rateCondition = "C9";
            finalRate =
              baseCompletedRate +
              sumAmount +
              rateAfterCess * (percentage / 100);
          }
        }
        rateString = withCondition(
          rateCondition,
          `Rate Analysis No ${rateAnalysisNo}`,
        );
        return { finalRate, rateString };
      };

      const workGroups =
        groupsBySubWork.get(Number(abstract.SubWorkId)) || [];
      const measuredGroupIds = new Set();
      const prefix = `${abstract.SubWorkId}:${itemId}:`;
      for (const [key, value] of qtyMap) {
        if (!key.startsWith(prefix) || !value.count) continue;
        const groupKey = key.slice(prefix.length);
        if (groupKey === "null") continue;
        measuredGroupIds.add(Number(groupKey));
      }
      const groupsForItem = [];
      const seenGroups = new Set();
      for (const group of workGroups) {
        const groupId = Number(group.GroupId);
        if (!measuredGroupIds.has(groupId) || seenGroups.has(groupId)) continue;
        groupsForItem.push(groupId);
        seenGroups.add(groupId);
      }
      for (const groupId of measuredGroupIds) {
        if (seenGroups.has(groupId)) continue;
        groupsForItem.push(groupId);
        seenGroups.add(groupId);
      }
      const entries = !groupsForItem.length
        ? [
            {
              groupId: null,
              quantity: totalQuantityFor(abstract.SubWorkId, itemId),
            },
          ]
        : [
            {
              groupId: null,
              quantity: quantityFor(abstract.SubWorkId, itemId, null),
            },
            ...groupsForItem.map((groupId) => ({
              groupId,
              quantity: quantityFor(abstract.SubWorkId, itemId, groupId),
            })),
          ];

      const keptIds = new Set();
      for (let groupIndex = 0; groupIndex < entries.length; groupIndex += 1) {
        const entry = entries[groupIndex];
        const match = siblingRows.find((row) =>
          entry.groupId == null
            ? row.GroupId == null
            : Number(row.GroupId) === entry.groupId,
        );
        let workAbstractId;
        const groupPercentage =
          entry.groupId == null
            ? 0
            : (() => {
                const found = workGroups.find(
                  (group) => Number(group.GroupId) === entry.groupId,
                );
                const pct = found ? Number(found.Percentage) : 0;
                return Number.isFinite(pct) ? pct : 0;
              })();
        const baseCompletedRate =
          entry.groupId == null
            ? completedRate
            : completedRate * (1 + groupPercentage / 100);
        const rated = rateFor(baseCompletedRate);
        const entryRateString =
          entry.groupId == null || !groupPercentage
            ? rated.rateString
            : `${rated.rateString} (Completed Rate + ${formatNum(groupPercentage)}%)`;
        if (match) {
          workAbstractId = Number(match.WorkAbstractId);
          await client.query(
            `UPDATE "WorkAbstract"
             SET "IsRA" = $1,
                 "RateString" = $2,
                 "FinalRate" = $3,
                 "GroupId" = $4,
                 "Quantity" = $5
             WHERE "WorkAbstractId" = $6`,
            [
              isRA,
              entryRateString,
              rated.finalRate,
              entry.groupId,
              entry.quantity,
              workAbstractId,
            ],
          );
        } else {
          const inserted = await client.query(
            `INSERT INTO "WorkAbstract"
              ("ProjectId", "WorkId", "SubWorkId", "ItemId", "Sequence",
               "IsRA", "RateString", "FinalRate", "GroupId", "Quantity")
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
             RETURNING "WorkAbstractId"`,
            [
              abstract.ProjectId ?? null,
              resolvedWorkId,
              subWorkId,
              itemId,
              Number(abstract.Sequence) || 0,
              isRA,
              entryRateString,
              rated.finalRate,
              entry.groupId,
              entry.quantity,
            ],
          );
          workAbstractId = Number(inserted.rows[0].WorkAbstractId);
        }
        keptIds.add(workAbstractId);
        sequencePlan.push({
          workAbstractId,
          subWorkId: Number(abstract.SubWorkId),
          itemIndex,
          groupIndex,
        });
        abstractsUpdated += 1;
      }

      const canonicalId = sequencePlan.find(
        (row) => row.itemIndex === itemIndex && row.groupIndex === 0,
      ).workAbstractId;
      for (const row of siblingRows) {
        const rowId = Number(row.WorkAbstractId);
        if (keptIds.has(rowId)) continue;
        await client.query(
          `UPDATE "WorkMeasurement"
           SET "WorkAbstractId" = $1
           WHERE "WorkAbstractId" = $2`,
          [canonicalId, rowId],
        );
        await client.query(
          `DELETE FROM "WorkAbstract" WHERE "WorkAbstractId" = $1`,
          [rowId],
        );
      }
    }

    const bySubWork = new Map();
    for (const row of sequencePlan) {
      if (!bySubWork.has(row.subWorkId)) bySubWork.set(row.subWorkId, []);
      bySubWork.get(row.subWorkId).push(row);
    }
    for (const rows of bySubWork.values()) {
      rows.sort(
        (a, b) => a.itemIndex - b.itemIndex || a.groupIndex - b.groupIndex,
      );
      for (let i = 0; i < rows.length; i += 1) {
        await client.query(
          `UPDATE "WorkAbstract" SET "Sequence" = $1 WHERE "WorkAbstractId" = $2`,
          [i + 1, rows[i].workAbstractId],
        );
      }
    }

    await client.query("COMMIT");
    return res.status(200).json({
      message: `Updated ${abstractsUpdated} WorkAbstract row(s); inserted ${materialsInserted} WorkMaterial row(s).`,
      abstractsUpdated,
      materialsInserted,
      rateAnalysisCount: rateAnalysisNo,
    });
  } catch (error) {
    try {
      await client.query("ROLLBACK");
    } catch (_) {
      /* ignore */
    }
    console.error(error);
    return res
      .status(error.status || 500)
      .json({ message: error.message });
  } finally {
    client.release();
  }
});

/** Resolve acting user for R.A. Component edits. */
async function requireSuperOrOrgAdmin(userId, itemId) {
  const auth = await resolveRaComponentAccess(userId);
  if (auth.error) return auth;
  if (itemId != null && String(itemId).trim() !== "") {
    const itemAccess = await assertRaComponentItemAccess(auth, itemId);
    if (itemAccess) return { error: itemAccess };
  }
  return auth;
}

async function deleteRaComponentRow(req, res, componentType, label) {
  const id = Number(req.params.id);
  const userId = req.query.userId || req.body?.userId;
  if (!id) {
    return res.status(400).json({ message: `${label} id is required.` });
  }
  try {
    const existing = await pool.query(
      `SELECT "ItemId"
       FROM "MasterRAComponent"
       WHERE "RAComponentId" = $1
         AND "ComponentType" = $2`,
      [id, componentType],
    );
    const row = existing.rows[0];
    if (!row) {
      return res.status(404).json({ message: `${label} not found.` });
    }
    const auth = await requireSuperOrOrgAdmin(userId, row.ItemId);
    if (auth.error) {
      return res.status(auth.error.status).json({ message: auth.error.message });
    }
    await pool.query(
      `DELETE FROM "MasterRADetail" WHERE "RAComponentId" = $1`,
      [id],
    );
    const deleted = await pool.query(
      `DELETE FROM "MasterRAComponent"
       WHERE "RAComponentId" = $1
         AND "ComponentType" = $2`,
      [id, componentType],
    );
    if (!deleted.rowCount) {
      return res.status(404).json({ message: `${label} not found.` });
    }
    return res.json({ message: `${label} removed.` });
  } catch (error) {
    console.error(error);
    return res.status(error.status || 500).json({ message: error.message });
  }
}

app.delete("/api/material-components/:id", (req, res) =>
  deleteRaComponentRow(req, res, RA_COMPONENT_TYPE_MATERIAL, "Material component"),
);
app.delete("/api/item-components/:id", (req, res) =>
  deleteRaComponentRow(req, res, RA_COMPONENT_TYPE_ITEM, "Item component"),
);
app.delete("/api/labour-components/:id", (req, res) =>
  deleteRaComponentRow(req, res, RA_COMPONENT_TYPE_LABOUR, "Labour component"),
);
app.delete("/api/machinery-components/:id", (req, res) =>
  deleteRaComponentRow(
    req,
    res,
    RA_COMPONENT_TYPE_MACHINERY,
    "Machinery component",
  ),
);

/** OrgAdmin may only manage RA for org NON SSR items (region 3); SSR regions are shared. */
async function assertOrgAdminMaterialItemAccess(auth, itemId) {
  if (!auth?.isOrgAdmin) return null;
  const itemResult = await pool.query(
    `SELECT i."UserId", i."RegionId" FROM "MasterItem" i WHERE i."ItemId" = $1`,
    [Number(itemId)],
  );
  if (!itemResult.rows[0]) {
    return { status: 404, message: "Item not found." };
  }
  const regionId = Number(itemResult.rows[0].RegionId);
  if (regionId === ITEM_MASTER_ORG_ADMIN_REGION_ID) {
    return assertOrgAdminItemOwnership(auth, itemResult.rows[0].UserId);
  }
  if (regionId === ITEM_MASTER_INDV_USER_REGION_ID) {
    if (Number(itemResult.rows[0].UserId) !== Number(auth.actor.UserId)) {
      return {
        status: 403,
        message: "You can only manage Rate Analysis for your own NON SSR items.",
      };
    }
  }
  return null;
}

function parseRegionIds(query) {
  const raw = query?.regionIds ?? query?.regionId;
  if (raw === undefined || raw === null || String(raw).trim() === "") {
    return [];
  }
  return String(raw)
    .split(",")
    .map((value) => Number(String(value).trim()))
    .filter((value) => Number.isFinite(value) && value > 0);
}

/** Same owner rules as item listing: org-scope region 3, user-scope region 4. */
async function catalogOwnerFilterSql(userId, alias, params) {
  if (!userId) return "";
  const auth = await requireItemMasterAccess(userId);
  if (auth.error || !auth.isOrgAdmin) return "";
  const orgId = Number(auth.actor.OrganizationId);
  if (!Number.isFinite(orgId) || orgId <= 0) return "";
  params.push(orgId);
  const orgParam = params.length;
  params.push(Number(auth.actor.UserId));
  const userParam = params.length;
  return `
    AND (
      ${alias}."SSRRegionId" NOT IN (${ITEM_MASTER_ORG_ADMIN_REGION_ID}, ${ITEM_MASTER_INDV_USER_REGION_ID})
      OR (
        ${alias}."SSRRegionId" = ${ITEM_MASTER_ORG_ADMIN_REGION_ID}
        AND ${alias}."UserId" IN (
          SELECT mu."UserId" FROM "MasterUser" mu WHERE mu."OrganizationId" = $${orgParam}
        )
      )
      OR (
        ${alias}."SSRRegionId" = ${ITEM_MASTER_INDV_USER_REGION_ID}
        AND ${alias}."UserId" = $${userParam}
      )
    )`;
}

app.get("/api/master-materials", async (req, res) => {
  const regionIds = parseRegionIds(req.query);
  if (!regionIds.length) {
    return res.status(400).json({
      message: "SSR Region is required to list materials.",
    });
  }
  try {
    const params = [regionIds];
    const ownerSql = await catalogOwnerFilterSql(req.query.userId, "m", params);
    const result = await pool.query(
      `SELECT m."MaterialId", m."SSRRegionId", m."ItemCode",
              m."MaterialDescription",
              m."MaterialShortDescription" AS "MaterialShortName",
              m."MaterialRate",
              m."MaterialUnitId", m."MaterialLocalUnitId",
              u."UnitShortName" AS "MaterialUnitShortName",
              lu."UnitShortName" AS "MaterialLocalUnitShortName"
       FROM "MasterMaterial" m
       LEFT JOIN "MasterUnit" u ON u."UnitId" = m."MaterialUnitId"
       LEFT JOIN "MasterUnit" lu ON lu."UnitId" = m."MaterialLocalUnitId"
       WHERE m."SSRRegionId" = ANY($1::int[])
       ${ownerSql}
       ORDER BY m."ItemCode" ASC NULLS LAST, m."MaterialDescription" ASC`,
      params,
    );
    return res.json(result.rows);
  } catch (error) {
    console.error(error);
    return res.status(500).json({ message: error.message });
  }
});

app.get("/api/material-components", async (req, res) => {
  const { itemId } = req.query;
  if (!itemId) {
    return res.status(400).json({ message: "itemId is required." });
  }
  try {
    const result = await pool.query(
      `SELECT ra."RAComponentId" AS "MaterialComponentId",
              ra."ItemId",
              ra."ComponentId" AS "MaterialId",
              m."ItemCode",
              m."MaterialShortDescription" AS "MaterialShortName",
              m."MaterialDescription",
              m."MaterialRate",
              ra."Description",
              ra."Component" AS "MaterialComponent",
              ra."UnitId" AS "MaterialUnitId",
              u."UnitShortName" AS "MaterialUnitShortName"
       FROM "MasterRAComponent" ra
       INNER JOIN "MasterMaterial" m ON m."MaterialId" = ra."ComponentId"
       LEFT JOIN "MasterUnit" u ON u."UnitId" = ra."UnitId"
       WHERE ra."ItemId" = $1
         AND ra."ComponentType" = $2
       ORDER BY ra."RAComponentId" ASC`,
      [Number(itemId), RA_COMPONENT_TYPE_MATERIAL],
    );
    return res.json({ data: result.rows });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ message: error.message });
  }
});

app.post("/api/material-components", async (req, res) => {
  const {
    userId,
    ItemId,
    MaterialId,
    MaterialComponent,
    Description,
    PageNumber,
    Number: CompNumber,
    SubNumber,
  } = req.body || {};

  const auth = await requireSuperOrOrgAdmin(userId, ItemId);
  if (auth.error) {
    return res.status(auth.error.status).json({ message: auth.error.message });
  }

  if (!ItemId) {
    return res.status(400).json({ message: "ItemId is required." });
  }
  if (!MaterialId) {
    return res.status(400).json({ message: "MaterialId is required." });
  }
  if (
    MaterialComponent === "" ||
    MaterialComponent === null ||
    MaterialComponent === undefined ||
    Number.isNaN(Number(MaterialComponent))
  ) {
    return res.status(400).json({ message: "MaterialComponent is required." });
  }

  const descriptionText = String(Description || "").trim();
  if (descriptionText.length > RA_COMPONENT_DESC_MAX) {
    return res.status(400).json({
      message: `Description must be at most ${RA_COMPONENT_DESC_MAX} characters.`,
    });
  }

  try {
    const materialResult = await pool.query(
      `SELECT "MaterialLocalUnitId"
       FROM "MasterMaterial"
       WHERE "MaterialId" = $1`,
      [Number(MaterialId)],
    );
    const materialLocalUnitId = materialResult.rows[0]?.MaterialLocalUnitId;
    if (!materialLocalUnitId) {
      return res.status(400).json({
        message:
          "Selected material has no MaterialLocalUnitId. Cannot save component.",
      });
    }

    await ensureRAComponentIdSequence();

    const result = await pool.query(
      `INSERT INTO "MasterRAComponent"
       ("ItemId", "ComponentType", "ComponentId", "UnitId",
        "Component", "Description")
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING "RAComponentId" AS "MaterialComponentId",
                 "ItemId",
                 "ComponentId" AS "MaterialId",
                 "Component" AS "MaterialComponent",
                 "UnitId" AS "MaterialUnitId",
                 "Description"`,
      [
        Number(ItemId),
        RA_COMPONENT_TYPE_MATERIAL,
        Number(MaterialId),
        Number(materialLocalUnitId),
        Number(MaterialComponent),
        descriptionText || null,
      ],
    );
    return res.status(201).json(result.rows[0]);
  } catch (error) {
    console.error(error);
    return res
      .status(error.status || 500)
      .json({ message: error.message });
  }
});

app.post("/api/material-components/batch", async (req, res) => {
  const { userId, ItemId, rows } = req.body || {};

  const auth = await requireSuperOrOrgAdmin(userId, ItemId);
  if (auth.error) {
    return res.status(auth.error.status).json({ message: auth.error.message });
  }

  if (!ItemId) {
    return res.status(400).json({ message: "ItemId is required." });
  }
  if (!Array.isArray(rows) || rows.length === 0) {
    return res.status(400).json({ message: "rows array is required." });
  }

  const client = await pool.connect();
  try {
    await ensureRAComponentIdSequence();
    await client.query("BEGIN");

    const inserted = [];
    for (let i = 0; i < rows.length; i += 1) {
      const row = rows[i] || {};
      const { MaterialId, MaterialComponent, Description } = row;
      const descriptionText = String(Description || "").trim();
      if (descriptionText.length > RA_COMPONENT_DESC_MAX) {
        throw Object.assign(
          new Error(
            `Row ${i + 1}: Description must be at most ${RA_COMPONENT_DESC_MAX} characters.`,
          ),
          { status: 400 },
        );
      }

      if (!MaterialId) {
        throw Object.assign(new Error(`Row ${i + 1}: MaterialId is required.`), {
          status: 400,
        });
      }
      if (
        MaterialComponent === "" ||
        MaterialComponent === null ||
        MaterialComponent === undefined ||
        Number.isNaN(Number(MaterialComponent))
      ) {
        throw Object.assign(
          new Error(`Row ${i + 1}: MaterialComponent is required.`),
          { status: 400 },
        );
      }

      const materialResult = await client.query(
        `SELECT "MaterialLocalUnitId"
         FROM "MasterMaterial"
         WHERE "MaterialId" = $1`,
        [Number(MaterialId)],
      );
      const materialLocalUnitId = materialResult.rows[0]?.MaterialLocalUnitId;
      if (!materialLocalUnitId) {
        throw Object.assign(
          new Error(
            `Row ${i + 1}: material has no MaterialLocalUnitId.`,
          ),
          { status: 400 },
        );
      }

      const result = await client.query(
        `INSERT INTO "MasterRAComponent"
         ("ItemId", "ComponentType", "ComponentId", "UnitId",
          "Component", "Description")
         VALUES ($1, $2, $3, $4, $5, $6)
         RETURNING "RAComponentId" AS "MaterialComponentId",
                   "ItemId",
                   "ComponentId" AS "MaterialId",
                   "Component" AS "MaterialComponent",
                   "UnitId" AS "MaterialUnitId",
                   "Description"`,
        [
          Number(ItemId),
          RA_COMPONENT_TYPE_MATERIAL,
          Number(MaterialId),
          Number(materialLocalUnitId),
          Number(MaterialComponent),
          descriptionText || null,
        ],
      );
      inserted.push(result.rows[0]);
    }

    await client.query("COMMIT");
    return res.status(201).json({ data: inserted, count: inserted.length });
  } catch (error) {
    try {
      await client.query("ROLLBACK");
    } catch (_) {
      /* ignore */
    }
    console.error(error);
    return res
      .status(error.status || 500)
      .json({ message: error.message });
  } finally {
    client.release();
  }
});

app.put("/api/material-components/:id", async (req, res) => {
  const { id } = req.params;
  const {
    userId,
    ItemId,
    MaterialId,
    MaterialComponent,
    Description,
    PageNumber,
    Number: CompNumber,
    SubNumber,
  } = req.body || {};

  const auth = await requireSuperOrOrgAdmin(userId, ItemId);
  if (auth.error) {
    return res.status(auth.error.status).json({ message: auth.error.message });
  }

  if (!ItemId) {
    return res.status(400).json({ message: "ItemId is required." });
  }
  if (!MaterialId) {
    return res.status(400).json({ message: "MaterialId is required." });
  }
  if (
    MaterialComponent === "" ||
    MaterialComponent === null ||
    MaterialComponent === undefined ||
    Number.isNaN(Number(MaterialComponent))
  ) {
    return res.status(400).json({ message: "MaterialComponent is required." });
  }

  const descriptionText = String(Description || "").trim();
  if (descriptionText.length > RA_COMPONENT_DESC_MAX) {
    return res.status(400).json({
      message: `Description must be at most ${RA_COMPONENT_DESC_MAX} characters.`,
    });
  }

  try {
    await ensureRAComponentIdSequence();
    const materialResult = await pool.query(
      `SELECT "MaterialLocalUnitId"
       FROM "MasterMaterial"
       WHERE "MaterialId" = $1`,
      [Number(MaterialId)],
    );
    const materialLocalUnitId = materialResult.rows[0]?.MaterialLocalUnitId;
    if (!materialLocalUnitId) {
      return res.status(400).json({
        message:
          "Selected material has no MaterialLocalUnitId. Cannot update component.",
      });
    }

    const result = await pool.query(
      `UPDATE "MasterRAComponent"
       SET "ItemId" = $1,
           "ComponentType" = $2,
           "ComponentId" = $3,
           "Component" = $4,
           "UnitId" = $5,
           "Description" = $6
       WHERE "RAComponentId" = $7
         AND "ComponentType" = $2
       RETURNING "RAComponentId" AS "MaterialComponentId",
                 "ItemId",
                 "ComponentId" AS "MaterialId",
                 "Component" AS "MaterialComponent",
                 "UnitId" AS "MaterialUnitId",
                 "Description"`,
      [
        Number(ItemId),
        RA_COMPONENT_TYPE_MATERIAL,
        Number(MaterialId),
        Number(MaterialComponent),
        Number(materialLocalUnitId),
        descriptionText || null,
        Number(id),
      ],
    );

    if (!result.rows[0]) {
      return res.status(404).json({ message: "Material component not found." });
    }

    return res.json(result.rows[0]);
  } catch (error) {
    console.error(error);
    return res
      .status(error.status || 500)
      .json({ message: error.message });
  }
});

/** MasterItem uses RegionId; material/labour/machinery catalogs use SSRRegionId. */
async function itemCatalogOwnerFilterSql(userId, alias, params) {
  if (!userId) return "";
  const auth = await requireItemMasterAccess(userId);
  if (auth.error || !auth.isOrgAdmin) return "";
  const orgId = Number(auth.actor.OrganizationId);
  if (!Number.isFinite(orgId) || orgId <= 0) return "";
  params.push(orgId);
  const orgParam = params.length;
  params.push(Number(auth.actor.UserId));
  const userParam = params.length;
  return `
    AND (
      ${alias}."RegionId" NOT IN (${ITEM_MASTER_ORG_ADMIN_REGION_ID}, ${ITEM_MASTER_INDV_USER_REGION_ID})
      OR (
        ${alias}."RegionId" = ${ITEM_MASTER_ORG_ADMIN_REGION_ID}
        AND ${alias}."UserId" IN (
          SELECT mu."UserId" FROM "MasterUser" mu WHERE mu."OrganizationId" = $${orgParam}
        )
      )
      OR (
        ${alias}."RegionId" = ${ITEM_MASTER_INDV_USER_REGION_ID}
        AND ${alias}."UserId" = $${userParam}
      )
    )`;
}

app.get("/api/ra-component-items", async (req, res) => {
  const regionIds = parseRegionIds(req.query);
  if (!regionIds.length) {
    return res.status(400).json({
      message: "SSR Region is required to list items.",
    });
  }
  try {
    const params = [regionIds];
    const ownerSql = await itemCatalogOwnerFilterSql(req.query.userId, "i", params);
    const result = await pool.query(
      `SELECT i."ItemId", i."RegionId", i."ItemCode", i."ItemNumber",
              i."ItemDescription", i."ItemShortDescription",
              i."CompletedRate", i."UnitId",
              u."UnitShortName"
       FROM "MasterItem" i
       LEFT JOIN "MasterUnit" u ON u."UnitId" = i."UnitId"
       WHERE i."RegionId" = ANY($1::int[])
         AND COALESCE(i."MarkForDeletion", false) = false
       ${ownerSql}
       ORDER BY
         CASE
           WHEN COALESCE(NULLIF(BTRIM(i."ItemCode"), ''), NULLIF(BTRIM(i."ItemNumber"), '')) IS NULL
           THEN 1 ELSE 0
         END,
         (
           SELECT COALESCE(array_agg((match)[1]::bigint ORDER BY ord), ARRAY[]::bigint[])
           FROM regexp_matches(
             COALESCE(NULLIF(BTRIM(i."ItemCode"), ''), NULLIF(BTRIM(i."ItemNumber"), ''), ''),
             '[0-9]+',
             'g'
           ) WITH ORDINALITY AS parts(match, ord)
         ),
         COALESCE(NULLIF(BTRIM(i."ItemCode"), ''), i."ItemNumber") ASC NULLS LAST,
         i."ItemId" ASC`,
      params,
    );
    return res.json(result.rows);
  } catch (error) {
    console.error(error);
    return res.status(500).json({ message: error.message });
  }
});

function roundQty3(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return 0;
  return Number(n.toFixed(3));
}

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

function parseExtraItemDetailLines(lines) {
  if (!Array.isArray(lines) || lines.length === 0) {
    return { error: "Add at least one quantity line." };
  }
  const parsed = [];
  let total = 0;
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i] || {};
    const mathString = String(line.MathString ?? "").trim();
    const description = String(line.Description ?? "").trim();
    const calculated = evaluateMathExpression(mathString);
    if (calculated.error) {
      return {
        error: `Line ${i + 1}: Math String must contain only a mathematical expression.`,
      };
    }
    total += calculated.quantity;
    parsed.push({
      description: description || null,
      mathString,
      quantity: calculated.quantity,
    });
  }
  return { lines: parsed, total: roundQty3(total) };
}

async function writeExtraItemRaDetails(client, raComponentId, lines) {
  await client.query(
    `DELETE FROM "MasterRADetail" WHERE "RAComponentId" = $1`,
    [raComponentId],
  );
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    await client.query(
      `INSERT INTO "MasterRADetail"
        ("RAComponentId", "Description", "MathString", "Quantity", "Remarks", "Sequence")
       VALUES ($1, $2, $3, ROUND($4::numeric, 3), NULL, $5)`,
      [raComponentId, line.description, line.mathString, line.quantity, i + 1],
    );
  }
}

app.get("/api/item-components/:id/details", async (req, res) => {
  const id = Number(req.params.id);
  const userId = req.query.userId;
  if (!id) {
    return res.status(400).json({ message: "Item component id is required." });
  }
  try {
    const existing = await pool.query(
      `SELECT "RAComponentId", "ItemId", "ComponentId"
       FROM "MasterRAComponent"
       WHERE "RAComponentId" = $1
         AND "ComponentType" = $2`,
      [id, RA_COMPONENT_TYPE_ITEM],
    );
    const row = existing.rows[0];
    if (!row) {
      return res.status(404).json({ message: "Item component not found." });
    }
    const auth = await requireSuperOrOrgAdmin(userId, row.ItemId);
    if (auth.error) {
      return res.status(auth.error.status).json({ message: auth.error.message });
    }
    const details = await pool.query(
      `SELECT "RADetailId", "Description", "MathString", "Quantity", "Sequence"
       FROM "MasterRADetail"
       WHERE "RAComponentId" = $1
       ORDER BY "Sequence" ASC, "RADetailId" ASC`,
      [id],
    );
    return res.json({
      ItemComponentId: row.RAComponentId,
      ComponentItemId: row.ComponentId,
      lines: details.rows,
    });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ message: error.message });
  }
});

app.post("/api/extra-item-ra/item-components", async (req, res) => {
  const { userId, ItemId, ComponentItemId, lines } = req.body || {};
  const auth = await requireSuperOrOrgAdmin(userId, ItemId);
  if (auth.error) {
    return res.status(auth.error.status).json({ message: auth.error.message });
  }
  if (!ItemId) {
    return res.status(400).json({ message: "ItemId is required." });
  }
  if (!ComponentItemId) {
    return res.status(400).json({ message: "Item is required." });
  }
  if (Number(ComponentItemId) === Number(ItemId)) {
    return res.status(400).json({
      message: "An item cannot be a component of itself.",
    });
  }
  const parsed = parseExtraItemDetailLines(lines);
  if (parsed.error) {
    return res.status(400).json({ message: parsed.error });
  }

  const client = await pool.connect();
  try {
    await ensureRAComponentIdSequence();
    const itemResult = await client.query(
      `SELECT "UnitId" FROM "MasterItem" WHERE "ItemId" = $1`,
      [Number(ComponentItemId)],
    );
    const unitId = itemResult.rows[0]?.UnitId;
    if (!unitId) {
      return res.status(400).json({
        message: "Selected item has no Unit. Cannot save component.",
      });
    }
    await client.query("BEGIN");
    const inserted = await client.query(
      `INSERT INTO "MasterRAComponent"
        ("ItemId", "ComponentType", "ComponentId", "UnitId",
         "Component", "Description", "Remarks")
       VALUES ($1, $2, $3, $4, ROUND($5::numeric, 3), NULL, NULL)
       RETURNING "RAComponentId"`,
      [
        Number(ItemId),
        RA_COMPONENT_TYPE_ITEM,
        Number(ComponentItemId),
        Number(unitId),
        parsed.total,
      ],
    );
    const raComponentId = inserted.rows[0].RAComponentId;
    await writeExtraItemRaDetails(client, raComponentId, parsed.lines);
    await client.query("COMMIT");
    return res.status(201).json({
      ItemComponentId: raComponentId,
      Component: parsed.total,
    });
  } catch (error) {
    try {
      await client.query("ROLLBACK");
    } catch (_) {
      /* ignore */
    }
    console.error(error);
    return res.status(error.status || 500).json({ message: error.message });
  } finally {
    client.release();
  }
});

app.put("/api/extra-item-ra/item-components/:id", async (req, res) => {
  const id = Number(req.params.id);
  const { userId, ItemId, ComponentItemId, lines } = req.body || {};
  if (!id) {
    return res.status(400).json({ message: "Item component id is required." });
  }
  const auth = await requireSuperOrOrgAdmin(userId, ItemId);
  if (auth.error) {
    return res.status(auth.error.status).json({ message: auth.error.message });
  }
  if (!ItemId) {
    return res.status(400).json({ message: "ItemId is required." });
  }
  if (!ComponentItemId) {
    return res.status(400).json({ message: "Item is required." });
  }
  if (Number(ComponentItemId) === Number(ItemId)) {
    return res.status(400).json({
      message: "An item cannot be a component of itself.",
    });
  }
  const parsed = parseExtraItemDetailLines(lines);
  if (parsed.error) {
    return res.status(400).json({ message: parsed.error });
  }

  const client = await pool.connect();
  try {
    const existing = await client.query(
      `SELECT "RAComponentId"
       FROM "MasterRAComponent"
       WHERE "RAComponentId" = $1
         AND "ItemId" = $2
         AND "ComponentType" = $3`,
      [id, Number(ItemId), RA_COMPONENT_TYPE_ITEM],
    );
    if (!existing.rows[0]) {
      return res.status(404).json({ message: "Item component not found." });
    }
    const itemResult = await client.query(
      `SELECT "UnitId" FROM "MasterItem" WHERE "ItemId" = $1`,
      [Number(ComponentItemId)],
    );
    const unitId = itemResult.rows[0]?.UnitId;
    if (!unitId) {
      return res.status(400).json({
        message: "Selected item has no Unit. Cannot save component.",
      });
    }
    await client.query("BEGIN");
    await client.query(
      `UPDATE "MasterRAComponent"
       SET "ComponentId" = $1,
           "UnitId" = $2,
           "Component" = ROUND($3::numeric, 3),
           "Description" = NULL,
           "Remarks" = NULL
       WHERE "RAComponentId" = $4
         AND "ComponentType" = $5`,
      [Number(ComponentItemId), Number(unitId), parsed.total, id, RA_COMPONENT_TYPE_ITEM],
    );
    await writeExtraItemRaDetails(client, id, parsed.lines);
    await client.query("COMMIT");
    return res.json({ ItemComponentId: id, Component: parsed.total });
  } catch (error) {
    try {
      await client.query("ROLLBACK");
    } catch (_) {
      /* ignore */
    }
    console.error(error);
    return res.status(error.status || 500).json({ message: error.message });
  } finally {
    client.release();
  }
});

function registerExtraItemRaDetailRoutes(spec) {
  app.get(spec.detailsPath, async (req, res) => {
    const id = Number(req.params.id);
    const userId = req.query.userId;
    if (!id) {
      return res.status(400).json({ message: `${spec.label} id is required.` });
    }
    try {
      const existing = await pool.query(
        `SELECT "RAComponentId", "ItemId", "ComponentId"
         FROM "MasterRAComponent"
         WHERE "RAComponentId" = $1
           AND "ComponentType" = $2`,
        [id, spec.componentType],
      );
      const row = existing.rows[0];
      if (!row) {
        return res.status(404).json({ message: `${spec.label} not found.` });
      }
      const auth = await requireSuperOrOrgAdmin(userId, row.ItemId);
      if (auth.error) {
        return res.status(auth.error.status).json({ message: auth.error.message });
      }
      const details = await pool.query(
        `SELECT "RADetailId", "Description", "MathString", "Quantity", "Sequence"
         FROM "MasterRADetail"
         WHERE "RAComponentId" = $1
         ORDER BY "Sequence" ASC, "RADetailId" ASC`,
        [id],
      );
      return res.json({
        [spec.idKey]: row.RAComponentId,
        [spec.componentKey]: row.ComponentId,
        lines: details.rows,
      });
    } catch (error) {
      console.error(error);
      return res.status(500).json({ message: error.message });
    }
  });

  app.post(spec.createPath, async (req, res) => {
    const body = req.body || {};
    const componentId = body[spec.componentKey];
    const { userId, ItemId, lines } = body;
    const auth = await requireSuperOrOrgAdmin(userId, ItemId);
    if (auth.error) {
      return res.status(auth.error.status).json({ message: auth.error.message });
    }
    if (!ItemId) {
      return res.status(400).json({ message: "ItemId is required." });
    }
    if (!componentId) {
      return res.status(400).json({ message: spec.missingComponent });
    }
    const parsed = parseExtraItemDetailLines(lines);
    if (parsed.error) {
      return res.status(400).json({ message: parsed.error });
    }

    const client = await pool.connect();
    try {
      await ensureRAComponentIdSequence();
      const unitResult = await client.query(spec.unitSql, [Number(componentId)]);
      const unitId = unitResult.rows[0]?.UnitId;
      if (!unitId) {
        return res.status(400).json({ message: spec.missingUnit });
      }
      await client.query("BEGIN");
      const inserted = await client.query(
        `INSERT INTO "MasterRAComponent"
          ("ItemId", "ComponentType", "ComponentId", "UnitId",
           "Component", "Description", "Remarks")
         VALUES ($1, $2, $3, $4, ROUND($5::numeric, 3), NULL, NULL)
         RETURNING "RAComponentId"`,
        [
          Number(ItemId),
          spec.componentType,
          Number(componentId),
          Number(unitId),
          parsed.total,
        ],
      );
      const raComponentId = inserted.rows[0].RAComponentId;
      await writeExtraItemRaDetails(client, raComponentId, parsed.lines);
      await client.query("COMMIT");
      return res.status(201).json({
        [spec.idKey]: raComponentId,
        Component: parsed.total,
      });
    } catch (error) {
      try {
        await client.query("ROLLBACK");
      } catch (_) {
        /* ignore */
      }
      console.error(error);
      return res.status(error.status || 500).json({ message: error.message });
    } finally {
      client.release();
    }
  });

  app.put(`${spec.createPath}/:id`, async (req, res) => {
    const id = Number(req.params.id);
    const body = req.body || {};
    const componentId = body[spec.componentKey];
    const { userId, ItemId, lines } = body;
    if (!id) {
      return res.status(400).json({ message: `${spec.label} id is required.` });
    }
    const auth = await requireSuperOrOrgAdmin(userId, ItemId);
    if (auth.error) {
      return res.status(auth.error.status).json({ message: auth.error.message });
    }
    if (!ItemId) {
      return res.status(400).json({ message: "ItemId is required." });
    }
    if (!componentId) {
      return res.status(400).json({ message: spec.missingComponent });
    }
    const parsed = parseExtraItemDetailLines(lines);
    if (parsed.error) {
      return res.status(400).json({ message: parsed.error });
    }

    const client = await pool.connect();
    try {
      const existing = await client.query(
        `SELECT "RAComponentId"
         FROM "MasterRAComponent"
         WHERE "RAComponentId" = $1
           AND "ItemId" = $2
           AND "ComponentType" = $3`,
        [id, Number(ItemId), spec.componentType],
      );
      if (!existing.rows[0]) {
        return res.status(404).json({ message: `${spec.label} not found.` });
      }
      const unitResult = await client.query(spec.unitSql, [Number(componentId)]);
      const unitId = unitResult.rows[0]?.UnitId;
      if (!unitId) {
        return res.status(400).json({ message: spec.missingUnit });
      }
      await client.query("BEGIN");
      await client.query(
        `UPDATE "MasterRAComponent"
         SET "ComponentId" = $1,
             "UnitId" = $2,
             "Component" = ROUND($3::numeric, 3),
             "Description" = NULL,
             "Remarks" = NULL
         WHERE "RAComponentId" = $4
           AND "ComponentType" = $5`,
        [
          Number(componentId),
          Number(unitId),
          parsed.total,
          id,
          spec.componentType,
        ],
      );
      await writeExtraItemRaDetails(client, id, parsed.lines);
      await client.query("COMMIT");
      return res.json({ [spec.idKey]: id, Component: parsed.total });
    } catch (error) {
      try {
        await client.query("ROLLBACK");
      } catch (_) {
        /* ignore */
      }
      console.error(error);
      return res.status(error.status || 500).json({ message: error.message });
    } finally {
      client.release();
    }
  });
}

registerExtraItemRaDetailRoutes({
  label: "Material component",
  componentType: RA_COMPONENT_TYPE_MATERIAL,
  idKey: "MaterialComponentId",
  componentKey: "MaterialId",
  detailsPath: "/api/material-components/:id/details",
  createPath: "/api/extra-item-ra/material-components",
  missingComponent: "Material is required.",
  missingUnit: "Selected material has no Unit. Cannot save component.",
  unitSql: `SELECT "MaterialLocalUnitId" AS "UnitId" FROM "MasterMaterial" WHERE "MaterialId" = $1`,
});

registerExtraItemRaDetailRoutes({
  label: "Labour component",
  componentType: RA_COMPONENT_TYPE_LABOUR,
  idKey: "LabourComponentId",
  componentKey: "LabourId",
  detailsPath: "/api/labour-components/:id/details",
  createPath: "/api/extra-item-ra/labour-components",
  missingComponent: "Labour is required.",
  missingUnit: "Selected labour has no Unit. Cannot save component.",
  unitSql: `SELECT "UnitId" FROM "MasterLabour" WHERE "LabourId" = $1`,
});

registerExtraItemRaDetailRoutes({
  label: "Machinery component",
  componentType: RA_COMPONENT_TYPE_MACHINERY,
  idKey: "MachineryComponentId",
  componentKey: "MachineryId",
  detailsPath: "/api/machinery-components/:id/details",
  createPath: "/api/extra-item-ra/machinery-components",
  missingComponent: "Machinery is required.",
  missingUnit: "Selected machinery has no Unit. Cannot save component.",
  unitSql: `SELECT "UnitId" FROM "MasterMachinery" WHERE "MachineryId" = $1`,
});

app.get("/api/item-components", async (req, res) => {
  const { itemId } = req.query;
  if (!itemId) {
    return res.status(400).json({ message: "itemId is required." });
  }
  try {
    const result = await pool.query(
      `SELECT ra."RAComponentId" AS "ItemComponentId",
              ra."ItemId",
              ra."ComponentId" AS "ComponentItemId",
              src."ItemCode",
              src."ItemNumber",
              src."ItemDescription",
              src."CompletedRate",
              ra."Description",
              ra."Component" AS "ItemComponent",
              ra."UnitId",
              u."UnitShortName"
       FROM "MasterRAComponent" ra
       INNER JOIN "MasterItem" src ON src."ItemId" = ra."ComponentId"
       LEFT JOIN "MasterUnit" u ON u."UnitId" = ra."UnitId"
       WHERE ra."ItemId" = $1
         AND ra."ComponentType" = $2
       ORDER BY ra."RAComponentId" ASC`,
      [Number(itemId), RA_COMPONENT_TYPE_ITEM],
    );
    return res.json({ data: result.rows });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ message: error.message });
  }
});

app.post("/api/item-components/batch", async (req, res) => {
  const { userId, ItemId, rows } = req.body || {};

  const auth = await requireSuperOrOrgAdmin(userId, ItemId);
  if (auth.error) {
    return res.status(auth.error.status).json({ message: auth.error.message });
  }

  if (!ItemId) {
    return res.status(400).json({ message: "ItemId is required." });
  }
  if (!Array.isArray(rows) || rows.length === 0) {
    return res.status(400).json({ message: "rows array is required." });
  }

  const client = await pool.connect();
  try {
    await ensureRAComponentIdSequence();
    await client.query("BEGIN");

    const inserted = [];
    for (let i = 0; i < rows.length; i += 1) {
      const row = rows[i] || {};
      const { ComponentItemId, ItemComponent, Description } = row;
      const descriptionText = String(Description || "").trim();
      if (descriptionText.length > RA_COMPONENT_DESC_MAX) {
        throw Object.assign(
          new Error(
            `Row ${i + 1}: Description must be at most ${RA_COMPONENT_DESC_MAX} characters.`,
          ),
          { status: 400 },
        );
      }
      if (!ComponentItemId) {
        throw Object.assign(new Error(`Row ${i + 1}: Item is required.`), {
          status: 400,
        });
      }
      if (Number(ComponentItemId) === Number(ItemId)) {
        throw Object.assign(
          new Error(`Row ${i + 1}: an item cannot be a component of itself.`),
          { status: 400 },
        );
      }
      if (
        ItemComponent === "" ||
        ItemComponent === null ||
        ItemComponent === undefined ||
        Number.isNaN(Number(ItemComponent))
      ) {
        throw Object.assign(
          new Error(`Row ${i + 1}: Item Component is required.`),
          { status: 400 },
        );
      }

      const itemResult = await client.query(
        `SELECT "UnitId" FROM "MasterItem" WHERE "ItemId" = $1`,
        [Number(ComponentItemId)],
      );
      const unitId = itemResult.rows[0]?.UnitId;
      if (!unitId) {
        throw Object.assign(
          new Error(`Row ${i + 1}: selected item has no Unit.`),
          { status: 400 },
        );
      }

      const result = await client.query(
        `INSERT INTO "MasterRAComponent"
         ("ItemId", "ComponentType", "ComponentId", "UnitId",
          "Component", "Description")
         VALUES ($1, $2, $3, $4, $5, $6)
         RETURNING "RAComponentId" AS "ItemComponentId",
                   "ItemId",
                   "ComponentId" AS "ComponentItemId",
                   "Component" AS "ItemComponent",
                   "UnitId",
                   "Description"`,
        [
          Number(ItemId),
          RA_COMPONENT_TYPE_ITEM,
          Number(ComponentItemId),
          Number(unitId),
          Number(ItemComponent),
          descriptionText || null,
        ],
      );
      inserted.push(result.rows[0]);
    }

    await client.query("COMMIT");
    return res.status(201).json({ data: inserted, count: inserted.length });
  } catch (error) {
    try {
      await client.query("ROLLBACK");
    } catch (_) {
      /* ignore */
    }
    console.error(error);
    return res
      .status(error.status || 500)
      .json({ message: error.message });
  } finally {
    client.release();
  }
});

app.put("/api/item-components/:id", async (req, res) => {
  const { id } = req.params;
  const { userId, ItemId, ComponentItemId, ItemComponent, Description } =
    req.body || {};

  const auth = await requireSuperOrOrgAdmin(userId, ItemId);
  if (auth.error) {
    return res.status(auth.error.status).json({ message: auth.error.message });
  }

  if (!ItemId) {
    return res.status(400).json({ message: "ItemId is required." });
  }
  if (!ComponentItemId) {
    return res.status(400).json({ message: "Item is required." });
  }
  if (Number(ComponentItemId) === Number(ItemId)) {
    return res.status(400).json({
      message: "An item cannot be a component of itself.",
    });
  }
  if (
    ItemComponent === "" ||
    ItemComponent === null ||
    ItemComponent === undefined ||
    Number.isNaN(Number(ItemComponent))
  ) {
    return res.status(400).json({ message: "Item Component is required." });
  }

  const descriptionText = String(Description || "").trim();
  if (descriptionText.length > RA_COMPONENT_DESC_MAX) {
    return res.status(400).json({
      message: `Description must be at most ${RA_COMPONENT_DESC_MAX} characters.`,
    });
  }

  try {
    await ensureRAComponentIdSequence();
    const itemResult = await pool.query(
      `SELECT "UnitId" FROM "MasterItem" WHERE "ItemId" = $1`,
      [Number(ComponentItemId)],
    );
    const unitId = itemResult.rows[0]?.UnitId;
    if (!unitId) {
      return res.status(400).json({
        message: "Selected item has no Unit. Cannot update component.",
      });
    }

    const result = await pool.query(
      `UPDATE "MasterRAComponent"
       SET "ItemId" = $1,
           "ComponentType" = $2,
           "ComponentId" = $3,
           "Component" = $4,
           "UnitId" = $5,
           "Description" = $6
       WHERE "RAComponentId" = $7
         AND "ComponentType" = $2
       RETURNING "RAComponentId" AS "ItemComponentId",
                 "ItemId",
                 "ComponentId" AS "ComponentItemId",
                 "Component" AS "ItemComponent",
                 "UnitId",
                 "Description"`,
      [
        Number(ItemId),
        RA_COMPONENT_TYPE_ITEM,
        Number(ComponentItemId),
        Number(ItemComponent),
        Number(unitId),
        descriptionText || null,
        Number(id),
      ],
    );

    if (!result.rows[0]) {
      return res.status(404).json({ message: "Item component not found." });
    }

    return res.json(result.rows[0]);
  } catch (error) {
    console.error(error);
    return res
      .status(error.status || 500)
      .json({ message: error.message });
  }
});

app.get("/api/master-labours", async (req, res) => {
  const regionIds = parseRegionIds(req.query);
  if (!regionIds.length) {
    return res.status(400).json({
      message: "SSR Region is required to list labour.",
    });
  }
  try {
    const params = [regionIds];
    const ownerSql = await catalogOwnerFilterSql(req.query.userId, "l", params);
    const result = await pool.query(
      `SELECT l."LabourId", l."SSRRegionId", l."ItemCode",
              l."LabourDescription", l."LabourRate", l."UnitId",
              u."UnitShortName"
       FROM "MasterLabour" l
       LEFT JOIN "MasterUnit" u ON u."UnitId" = l."UnitId"
       WHERE l."SSRRegionId" = ANY($1::int[])
       ${ownerSql}
       ORDER BY l."ItemCode" ASC NULLS LAST, l."LabourDescription" ASC`,
      params,
    );
    return res.json(result.rows);
  } catch (error) {
    console.error(error);
    return res.status(500).json({ message: error.message });
  }
});

app.get("/api/labour-components", async (req, res) => {
  const { itemId } = req.query;
  if (!itemId) {
    return res.status(400).json({ message: "itemId is required." });
  }
  try {
    const result = await pool.query(
      `SELECT ra."RAComponentId" AS "LabourComponentId",
              ra."ItemId",
              ra."ComponentId" AS "LabourId",
              l."ItemCode",
              l."LabourDescription",
              l."LabourRate",
              ra."Description",
              ra."Component" AS "LabourComponent",
              ra."UnitId",
              u."UnitShortName"
       FROM "MasterRAComponent" ra
       INNER JOIN "MasterLabour" l ON l."LabourId" = ra."ComponentId"
       LEFT JOIN "MasterUnit" u ON u."UnitId" = ra."UnitId"
       WHERE ra."ItemId" = $1
         AND ra."ComponentType" = $2
       ORDER BY ra."RAComponentId" ASC`,
      [Number(itemId), RA_COMPONENT_TYPE_LABOUR],
    );
    return res.json({ data: result.rows });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ message: error.message });
  }
});

app.post("/api/labour-components/batch", async (req, res) => {
  const { userId, ItemId, rows } = req.body || {};

  const auth = await requireSuperOrOrgAdmin(userId, ItemId);
  if (auth.error) {
    return res.status(auth.error.status).json({ message: auth.error.message });
  }

  if (!ItemId) {
    return res.status(400).json({ message: "ItemId is required." });
  }
  if (!Array.isArray(rows) || rows.length === 0) {
    return res.status(400).json({ message: "rows array is required." });
  }

  const client = await pool.connect();
  try {
    await ensureRAComponentIdSequence();
    await client.query("BEGIN");

    const inserted = [];
    for (let i = 0; i < rows.length; i += 1) {
      const row = rows[i] || {};
      const { LabourId, LabourComponent, Description } = row;
      const descriptionText = String(Description || "").trim();
      if (descriptionText.length > RA_COMPONENT_DESC_MAX) {
        throw Object.assign(
          new Error(
            `Row ${i + 1}: Description must be at most ${RA_COMPONENT_DESC_MAX} characters.`,
          ),
          { status: 400 },
        );
      }
      if (!LabourId) {
        throw Object.assign(new Error(`Row ${i + 1}: Labour is required.`), {
          status: 400,
        });
      }
      if (
        LabourComponent === "" ||
        LabourComponent === null ||
        LabourComponent === undefined ||
        Number.isNaN(Number(LabourComponent))
      ) {
        throw Object.assign(
          new Error(`Row ${i + 1}: Labour Component is required.`),
          { status: 400 },
        );
      }

      const labourResult = await client.query(
        `SELECT "UnitId"
         FROM "MasterLabour"
         WHERE "LabourId" = $1`,
        [Number(LabourId)],
      );
      const unitId = labourResult.rows[0]?.UnitId;
      if (!unitId) {
        throw Object.assign(
          new Error(`Row ${i + 1}: selected labour has no Unit.`),
          { status: 400 },
        );
      }

      const result = await client.query(
        `INSERT INTO "MasterRAComponent"
         ("ItemId", "ComponentType", "ComponentId", "UnitId",
          "Component", "Description")
         VALUES ($1, $2, $3, $4, $5, $6)
         RETURNING "RAComponentId" AS "LabourComponentId",
                   "ItemId",
                   "ComponentId" AS "LabourId",
                   "Component" AS "LabourComponent",
                   "UnitId",
                   "Description"`,
        [
          Number(ItemId),
          RA_COMPONENT_TYPE_LABOUR,
          Number(LabourId),
          Number(unitId),
          Number(LabourComponent),
          descriptionText || null,
        ],
      );
      inserted.push(result.rows[0]);
    }

    await client.query("COMMIT");
    return res.status(201).json({ data: inserted, count: inserted.length });
  } catch (error) {
    try {
      await client.query("ROLLBACK");
    } catch (_) {
      /* ignore */
    }
    console.error(error);
    return res
      .status(error.status || 500)
      .json({ message: error.message });
  } finally {
    client.release();
  }
});

app.put("/api/labour-components/:id", async (req, res) => {
  const { id } = req.params;
  const { userId, ItemId, LabourId, LabourComponent, Description } =
    req.body || {};

  const auth = await requireSuperOrOrgAdmin(userId, ItemId);
  if (auth.error) {
    return res.status(auth.error.status).json({ message: auth.error.message });
  }

  if (!ItemId) {
    return res.status(400).json({ message: "ItemId is required." });
  }
  if (!LabourId) {
    return res.status(400).json({ message: "Labour is required." });
  }
  if (
    LabourComponent === "" ||
    LabourComponent === null ||
    LabourComponent === undefined ||
    Number.isNaN(Number(LabourComponent))
  ) {
    return res.status(400).json({ message: "Labour Component is required." });
  }

  const descriptionText = String(Description || "").trim();
  if (descriptionText.length > RA_COMPONENT_DESC_MAX) {
    return res.status(400).json({
      message: `Description must be at most ${RA_COMPONENT_DESC_MAX} characters.`,
    });
  }

  try {
    await ensureRAComponentIdSequence();
    const labourResult = await pool.query(
      `SELECT "UnitId"
       FROM "MasterLabour"
       WHERE "LabourId" = $1`,
      [Number(LabourId)],
    );
    const unitId = labourResult.rows[0]?.UnitId;
    if (!unitId) {
      return res.status(400).json({
        message: "Selected labour has no Unit. Cannot update component.",
      });
    }

    const result = await pool.query(
      `UPDATE "MasterRAComponent"
       SET "ItemId" = $1,
           "ComponentType" = $2,
           "ComponentId" = $3,
           "Component" = $4,
           "UnitId" = $5,
           "Description" = $6
       WHERE "RAComponentId" = $7
         AND "ComponentType" = $2
       RETURNING "RAComponentId" AS "LabourComponentId",
                 "ItemId",
                 "ComponentId" AS "LabourId",
                 "Component" AS "LabourComponent",
                 "UnitId",
                 "Description"`,
      [
        Number(ItemId),
        RA_COMPONENT_TYPE_LABOUR,
        Number(LabourId),
        Number(LabourComponent),
        Number(unitId),
        descriptionText || null,
        Number(id),
      ],
    );

    if (!result.rows[0]) {
      return res.status(404).json({ message: "Labour component not found." });
    }

    return res.json(result.rows[0]);
  } catch (error) {
    console.error(error);
    return res
      .status(error.status || 500)
      .json({ message: error.message });
  }
});

app.get("/api/master-machineries", async (req, res) => {
  const regionIds = parseRegionIds(req.query);
  if (!regionIds.length) {
    return res.status(400).json({
      message: "SSR Region is required to list machinery.",
    });
  }
  try {
    const params = [regionIds];
    const ownerSql = await catalogOwnerFilterSql(req.query.userId, "m", params);
    const result = await pool.query(
      `SELECT m."MachineryId", m."SSRRegionId", m."ItemCode",
              m."MachineryDescription", m."MachineryRate", m."UnitId",
              u."UnitShortName"
       FROM "MasterMachinery" m
       LEFT JOIN "MasterUnit" u ON u."UnitId" = m."UnitId"
       WHERE m."SSRRegionId" = ANY($1::int[])
       ${ownerSql}
       ORDER BY m."ItemCode" ASC NULLS LAST, m."MachineryDescription" ASC`,
      params,
    );
    return res.json(result.rows);
  } catch (error) {
    console.error(error);
    return res.status(500).json({ message: error.message });
  }
});

app.get("/api/machinery-components", async (req, res) => {
  const { itemId } = req.query;
  if (!itemId) {
    return res.status(400).json({ message: "itemId is required." });
  }
  try {
    const result = await pool.query(
      `SELECT ra."RAComponentId" AS "MachineryComponentId",
              ra."ItemId",
              ra."ComponentId" AS "MachineryId",
              m."ItemCode",
              m."MachineryDescription",
              m."MachineryRate",
              ra."Description",
              ra."Component" AS "MachineryComponent",
              ra."UnitId",
              u."UnitShortName"
       FROM "MasterRAComponent" ra
       INNER JOIN "MasterMachinery" m ON m."MachineryId" = ra."ComponentId"
       LEFT JOIN "MasterUnit" u ON u."UnitId" = ra."UnitId"
       WHERE ra."ItemId" = $1
         AND ra."ComponentType" = $2
       ORDER BY ra."RAComponentId" ASC`,
      [Number(itemId), RA_COMPONENT_TYPE_MACHINERY],
    );
    return res.json({ data: result.rows });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ message: error.message });
  }
});

app.post("/api/machinery-components/batch", async (req, res) => {
  const { userId, ItemId, rows } = req.body || {};

  const auth = await requireSuperOrOrgAdmin(userId, ItemId);
  if (auth.error) {
    return res.status(auth.error.status).json({ message: auth.error.message });
  }

  if (!ItemId) {
    return res.status(400).json({ message: "ItemId is required." });
  }
  if (!Array.isArray(rows) || rows.length === 0) {
    return res.status(400).json({ message: "rows array is required." });
  }

  const client = await pool.connect();
  try {
    await ensureRAComponentIdSequence();
    await client.query("BEGIN");

    const inserted = [];
    for (let i = 0; i < rows.length; i += 1) {
      const row = rows[i] || {};
      const { MachineryId, MachineryComponent, Description } = row;
      const descriptionText = String(Description || "").trim();
      if (descriptionText.length > RA_COMPONENT_DESC_MAX) {
        throw Object.assign(
          new Error(
            `Row ${i + 1}: Description must be at most ${RA_COMPONENT_DESC_MAX} characters.`,
          ),
          { status: 400 },
        );
      }
      if (!MachineryId) {
        throw Object.assign(new Error(`Row ${i + 1}: Machinery is required.`), {
          status: 400,
        });
      }
      if (
        MachineryComponent === "" ||
        MachineryComponent === null ||
        MachineryComponent === undefined ||
        Number.isNaN(Number(MachineryComponent))
      ) {
        throw Object.assign(
          new Error(`Row ${i + 1}: Machinery Component is required.`),
          { status: 400 },
        );
      }

      const machineryResult = await client.query(
        `SELECT "UnitId"
         FROM "MasterMachinery"
         WHERE "MachineryId" = $1`,
        [Number(MachineryId)],
      );
      const unitId = machineryResult.rows[0]?.UnitId;
      if (!unitId) {
        throw Object.assign(
          new Error(`Row ${i + 1}: selected machinery has no Unit.`),
          { status: 400 },
        );
      }

      const result = await client.query(
        `INSERT INTO "MasterRAComponent"
         ("ItemId", "ComponentType", "ComponentId", "UnitId",
          "Component", "Description")
         VALUES ($1, $2, $3, $4, $5, $6)
         RETURNING "RAComponentId" AS "MachineryComponentId",
                   "ItemId",
                   "ComponentId" AS "MachineryId",
                   "Component" AS "MachineryComponent",
                   "UnitId",
                   "Description"`,
        [
          Number(ItemId),
          RA_COMPONENT_TYPE_MACHINERY,
          Number(MachineryId),
          Number(unitId),
          Number(MachineryComponent),
          descriptionText || null,
        ],
      );
      inserted.push(result.rows[0]);
    }

    await client.query("COMMIT");
    return res.status(201).json({ data: inserted, count: inserted.length });
  } catch (error) {
    try {
      await client.query("ROLLBACK");
    } catch (_) {
      /* ignore */
    }
    console.error(error);
    return res
      .status(error.status || 500)
      .json({ message: error.message });
  } finally {
    client.release();
  }
});

app.put("/api/machinery-components/:id", async (req, res) => {
  const { id } = req.params;
  const { userId, ItemId, MachineryId, MachineryComponent, Description } =
    req.body || {};

  const auth = await requireSuperOrOrgAdmin(userId, ItemId);
  if (auth.error) {
    return res.status(auth.error.status).json({ message: auth.error.message });
  }

  if (!ItemId) {
    return res.status(400).json({ message: "ItemId is required." });
  }
  if (!MachineryId) {
    return res.status(400).json({ message: "Machinery is required." });
  }
  if (
    MachineryComponent === "" ||
    MachineryComponent === null ||
    MachineryComponent === undefined ||
    Number.isNaN(Number(MachineryComponent))
  ) {
    return res.status(400).json({ message: "Machinery Component is required." });
  }

  const descriptionText = String(Description || "").trim();
  if (descriptionText.length > RA_COMPONENT_DESC_MAX) {
    return res.status(400).json({
      message: `Description must be at most ${RA_COMPONENT_DESC_MAX} characters.`,
    });
  }

  try {
    await ensureRAComponentIdSequence();
    const machineryResult = await pool.query(
      `SELECT "UnitId"
       FROM "MasterMachinery"
       WHERE "MachineryId" = $1`,
      [Number(MachineryId)],
    );
    const unitId = machineryResult.rows[0]?.UnitId;
    if (!unitId) {
      return res.status(400).json({
        message: "Selected machinery has no Unit. Cannot update component.",
      });
    }

    const result = await pool.query(
      `UPDATE "MasterRAComponent"
       SET "ItemId" = $1,
           "ComponentType" = $2,
           "ComponentId" = $3,
           "Component" = $4,
           "UnitId" = $5,
           "Description" = $6
       WHERE "RAComponentId" = $7
         AND "ComponentType" = $2
       RETURNING "RAComponentId" AS "MachineryComponentId",
                 "ItemId",
                 "ComponentId" AS "MachineryId",
                 "Component" AS "MachineryComponent",
                 "UnitId",
                 "Description"`,
      [
        Number(ItemId),
        RA_COMPONENT_TYPE_MACHINERY,
        Number(MachineryId),
        Number(MachineryComponent),
        Number(unitId),
        descriptionText || null,
        Number(id),
      ],
    );

    if (!result.rows[0]) {
      return res.status(404).json({ message: "Machinery component not found." });
    }

    return res.json(result.rows[0]);
  } catch (error) {
    console.error(error);
    return res
      .status(error.status || 500)
      .json({ message: error.message });
  }
});

const RA_PARAMETER_FIELDS = [
  { key: "RAQuantity", label: "R A Quantity", defaultValue: 0 },
  { key: "Scaffolding", label: "Scaffolding", defaultValue: 0 },
  { key: "Sundries", label: "Sundries", defaultValue: 0 },
  { key: "WaterCharges", label: "Water Charges", defaultValue: 0 },
  { key: "QCCharges", label: "Q C Charges", defaultValue: 0 },
  { key: "Formwork", label: "Formwork", defaultValue: 0 },
  { key: "LabourAmenities", label: "Labour Amenities", defaultValue: 0 },
  { key: "LabourCess", label: "Labour Cess", defaultValue: 1 },
  { key: "CPOHCharges", label: "CP & OH Charges", defaultValue: 15 },
  { key: "WCharges", label: "W Charges", defaultValue: 1 },
  { key: "GSTCharges", label: "GST Charges", defaultValue: 18 },
];

function defaultRAParameterRow() {
  const row = {};
  for (const field of RA_PARAMETER_FIELDS) {
    row[field.key] = field.defaultValue;
  }
  return row;
}

function mapRAParameterRow(row) {
  const mapped = defaultRAParameterRow();
  mapped.Reference = "";
  mapped.UnitName = "";
  if (!row) return mapped;
  mapped.RAParameterId = row.RAParameterId;
  mapped.ItemId = row.ItemId;
  mapped.Reference = row.Reference == null ? "" : String(row.Reference);
  mapped.UnitName = row.UnitName == null ? "" : String(row.UnitName);
  for (const field of RA_PARAMETER_FIELDS) {
    const value = row[field.key];
    mapped[field.key] =
      value === null || value === undefined
        ? field.defaultValue
        : Number(value);
  }
  return mapped;
}

function parseRAParameterBody(body) {
  const parsed = {};
  for (const field of RA_PARAMETER_FIELDS) {
    const raw = body?.[field.key];
    if (raw === "" || raw === null || raw === undefined) {
      parsed[field.key] = field.defaultValue;
      continue;
    }
    const n = Number(raw);
    if (Number.isNaN(n)) {
      throw Object.assign(new Error(`${field.label} must be a number.`), {
        status: 400,
      });
    }
    parsed[field.key] = n;
  }
  return parsed;
}

function raLogicFromRegionId(regionId, requestedLogic) {
  const id = Number(regionId);
  if (id === 1) return "PWD";
  if (id === 2) return "CPWD";
  const requested = String(requestedLogic || "").trim().toUpperCase();
  if (requested === "PWD" || requested === "CPWD") return requested;
  return "OTHER";
}

async function ensureRAParameterSchema() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS public."RAParameter" (
      "RAParameterId" integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      "ItemId" integer,
      "RAQuantity" double precision,
      "Scaffolding" double precision DEFAULT 0,
      "Sundries" double precision DEFAULT 0,
      "WaterCharges" double precision DEFAULT 0,
      "QCCharges" double precision DEFAULT 0,
      "Formwork" double precision DEFAULT 0,
      "LabourAmenities" double precision DEFAULT 1,
      "LabourCess" double precision DEFAULT 1,
      "CPOHCharges" double precision DEFAULT 15,
      "WCharges" double precision DEFAULT 1,
      "GSTCharges" double precision DEFAULT 18,
      "Reference" varchar,
      "RALogic" varchar
    )
  `);
  const addColumns = [
    `ALTER TABLE public."RAParameter" ADD COLUMN IF NOT EXISTS "ItemId" integer`,
    `ALTER TABLE public."RAParameter" ADD COLUMN IF NOT EXISTS "RAQuantity" double precision`,
    `ALTER TABLE public."RAParameter" ADD COLUMN IF NOT EXISTS "Scaffolding" double precision DEFAULT 0`,
    `ALTER TABLE public."RAParameter" ADD COLUMN IF NOT EXISTS "Sundries" double precision DEFAULT 0`,
    `ALTER TABLE public."RAParameter" ADD COLUMN IF NOT EXISTS "WaterCharges" double precision DEFAULT 0`,
    `ALTER TABLE public."RAParameter" ADD COLUMN IF NOT EXISTS "QCCharges" double precision DEFAULT 0`,
    `ALTER TABLE public."RAParameter" ADD COLUMN IF NOT EXISTS "Formwork" double precision DEFAULT 0`,
    `ALTER TABLE public."RAParameter" ADD COLUMN IF NOT EXISTS "LabourAmenities" double precision DEFAULT 1`,
    `ALTER TABLE public."RAParameter" ADD COLUMN IF NOT EXISTS "LabourCess" double precision DEFAULT 1`,
    `ALTER TABLE public."RAParameter" ADD COLUMN IF NOT EXISTS "CPOHCharges" double precision DEFAULT 15`,
    `ALTER TABLE public."RAParameter" ADD COLUMN IF NOT EXISTS "WCharges" double precision DEFAULT 1`,
    `ALTER TABLE public."RAParameter" ADD COLUMN IF NOT EXISTS "GSTCharges" double precision DEFAULT 18`,
    `ALTER TABLE public."RAParameter" ADD COLUMN IF NOT EXISTS "Reference" varchar`,
    `ALTER TABLE public."RAParameter" ADD COLUMN IF NOT EXISTS "RALogic" varchar`,
  ];
  for (const sql of addColumns) {
    try {
      await pool.query(sql);
    } catch (error) {
      console.warn("RAParameter column ensure:", error.message);
    }
  }
  await pool.query(`
    CREATE UNIQUE INDEX IF NOT EXISTS "UX_RAParameter_ItemId"
      ON public."RAParameter" ("ItemId")
      WHERE "ItemId" IS NOT NULL
  `);
  console.log("RAParameter schema ensured.");
}

async function ensureRAParameterIdSequence() {
  const seqRes = await pool.query(`
    SELECT pg_get_serial_sequence('"RAParameter"', 'RAParameterId') AS seq
  `);
  const seq = seqRes.rows[0]?.seq;
  if (!seq) return;
  const maxRes = await pool.query(
    `SELECT COALESCE(MAX("RAParameterId"), 0)::bigint AS max
     FROM "RAParameter"`,
  );
  await pool.query(
    `SELECT setval($1::regclass, GREATEST($2::bigint, 1), true)`,
    [seq, maxRes.rows[0].max],
  );
}

app.get("/api/ra-parameters", async (req, res) => {
  const { itemId } = req.query;
  if (!itemId) {
    return res.status(400).json({ message: "itemId is required." });
  }
  try {
    const itemResult = await pool.query(
      `SELECT i."ItemId", u."UnitName"
       FROM "MasterItem" i
       LEFT JOIN "MasterUnit" u ON u."UnitId" = i."UnitId"
       WHERE i."ItemId" = $1`,
      [Number(itemId)],
    );
    if (!itemResult.rows[0]) {
      return res.status(404).json({ message: "Item not found." });
    }

    const result = await pool.query(
      `SELECT "RAParameterId", "ItemId",
              "RAQuantity", "Scaffolding", "Sundries", "WaterCharges",
              "QCCharges", "Formwork", "LabourAmenities", "LabourCess",
              "CPOHCharges", "WCharges", "GSTCharges", "Reference"
       FROM "RAParameter"
       WHERE "ItemId" = $1
       ORDER BY "RAParameterId" ASC
       LIMIT 1`,
      [Number(itemId)],
    );
    const row = result.rows[0];
    const data = mapRAParameterRow(row);
    data.ItemId = Number(itemId);
    data.UnitName = itemResult.rows[0].UnitName || "";
    return res.json({
      data,
      exists: Boolean(row),
    });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ message: error.message });
  }
});

app.put("/api/ra-parameters", async (req, res) => {
  const { userId, ItemId } = req.body || {};

  const auth = await requireSuperOrOrgAdmin(userId, ItemId);
  if (auth.error) {
    return res.status(auth.error.status).json({ message: auth.error.message });
  }

  if (!ItemId) {
    return res.status(400).json({ message: "ItemId is required." });
  }

  try {
    const parsed = parseRAParameterBody(req.body || {});
    const referenceText = String((req.body || {}).Reference || "").trim();
    const itemResult = await pool.query(
      `SELECT i."ItemId", i."RegionId", u."UnitName"
       FROM "MasterItem" i
       LEFT JOIN "MasterUnit" u ON u."UnitId" = i."UnitId"
       WHERE i."ItemId" = $1`,
      [Number(ItemId)],
    );
    if (!itemResult.rows[0]) {
      return res.status(404).json({ message: "Item not found." });
    }
    const raLogic = raLogicFromRegionId(
      itemResult.rows[0].RegionId,
      (req.body || {}).RALogic,
    );

    const existing = await pool.query(
      `SELECT "RAParameterId"
       FROM "RAParameter"
       WHERE "ItemId" = $1
       ORDER BY "RAParameterId" ASC
       LIMIT 1`,
      [Number(ItemId)],
    );

    const columns = RA_PARAMETER_FIELDS.map((field) => `"${field.key}"`).join(
      ", ",
    );
    const values = RA_PARAMETER_FIELDS.map((field) => parsed[field.key]);

    let result;
    if (existing.rows[0]) {
      const assignments = RA_PARAMETER_FIELDS.map(
        (field, index) => `"${field.key}" = $${index + 1}`,
      ).join(", ");
      const referenceIndex = RA_PARAMETER_FIELDS.length + 1;
      const logicIndex = RA_PARAMETER_FIELDS.length + 2;
      const idIndex = RA_PARAMETER_FIELDS.length + 3;
      result = await pool.query(
        `UPDATE "RAParameter"
         SET ${assignments},
             "Reference" = $${referenceIndex},
             "RALogic" = $${logicIndex}
         WHERE "RAParameterId" = $${idIndex}
         RETURNING "RAParameterId", "ItemId", ${columns}, "Reference", "RALogic"`,
        [
          ...values,
          referenceText || null,
          raLogic,
          existing.rows[0].RAParameterId,
        ],
      );
    } else {
      await ensureRAParameterIdSequence();
      const placeholders = RA_PARAMETER_FIELDS.map(
        (_field, index) => `$${index + 2}`,
      ).join(", ");
      const referencePlaceholder = `$${RA_PARAMETER_FIELDS.length + 2}`;
      const logicPlaceholder = `$${RA_PARAMETER_FIELDS.length + 3}`;
      result = await pool.query(
        `INSERT INTO "RAParameter"
         ("ItemId", ${columns}, "Reference", "RALogic")
         VALUES ($1, ${placeholders}, ${referencePlaceholder}, ${logicPlaceholder})
         RETURNING "RAParameterId", "ItemId", ${columns}, "Reference", "RALogic"`,
        [Number(ItemId), ...values, referenceText || null, raLogic],
      );
    }

    const data = mapRAParameterRow(result.rows[0]);
    data.UnitName = itemResult.rows[0]?.UnitName || "";
    data.RALogic = result.rows[0]?.RALogic || raLogic;
    const completedRate = await calculateItemFinalRate(Number(ItemId));
    if (completedRate !== null) {
      await pool.query(
        `UPDATE "MasterItem"
         SET "CompletedRate" = $1
         WHERE "ItemId" = $2`,
        [completedRate, Number(ItemId)],
      );
    }
    return res.json({
      data,
      exists: true,
      completedRate,
    });
  } catch (error) {
    console.error(error);
    return res
      .status(error.status || 500)
      .json({ message: error.message });
  }
});

app.put("/api/ra-parameters/logic", async (req, res) => {
  const { userId, ItemId, RALogic } = req.body || {};
  const auth = await requireSuperOrOrgAdmin(userId, ItemId);
  if (auth.error) {
    return res.status(auth.error.status).json({ message: auth.error.message });
  }
  if (!ItemId) {
    return res.status(400).json({ message: "ItemId is required." });
  }
  const logic = String(RALogic || "").trim().toUpperCase();
  if (logic !== "PWD" && logic !== "CPWD") {
    return res.status(400).json({ message: "RALogic must be PWD or CPWD." });
  }

  try {
    const itemResult = await pool.query(
      `SELECT "ItemId" FROM "MasterItem" WHERE "ItemId" = $1`,
      [Number(ItemId)],
    );
    if (!itemResult.rows[0]) {
      return res.status(404).json({ message: "Item not found." });
    }

    const existing = await pool.query(
      `SELECT "RAParameterId"
       FROM "RAParameter"
       WHERE "ItemId" = $1
       ORDER BY "RAParameterId" ASC
       LIMIT 1`,
      [Number(ItemId)],
    );

    let result;
    if (existing.rows[0]) {
      result = await pool.query(
        `UPDATE "RAParameter"
         SET "RALogic" = $1
         WHERE "RAParameterId" = $2
         RETURNING "RAParameterId", "ItemId", "RALogic"`,
        [logic, existing.rows[0].RAParameterId],
      );
    } else {
      await ensureRAParameterIdSequence();
      const defaults = defaultRAParameterRow();
      const columns = RA_PARAMETER_FIELDS.map((field) => `"${field.key}"`).join(
        ", ",
      );
      const placeholders = RA_PARAMETER_FIELDS.map(
        (_field, index) => `$${index + 2}`,
      ).join(", ");
      result = await pool.query(
        `INSERT INTO "RAParameter"
         ("ItemId", ${columns}, "RALogic")
         VALUES ($1, ${placeholders}, $${RA_PARAMETER_FIELDS.length + 2})
         RETURNING "RAParameterId", "ItemId", "RALogic"`,
        [
          Number(ItemId),
          ...RA_PARAMETER_FIELDS.map((field) => defaults[field.key]),
          logic,
        ],
      );
    }

    return res.json({ data: result.rows[0], exists: true });
  } catch (error) {
    console.error(error);
    return res
      .status(error.status || 500)
      .json({ message: error.message });
  }
});

function roundMoney(n) {
  return Math.round((Number(n) || 0) * 100) / 100;
}

function roundToFivePaise(n) {
  return Math.round((Number(n) || 0) * 20) / 20;
}

function sumRateAnalysisAmounts(rows) {
  return roundMoney(
    (rows || []).reduce(
      (sum, row) =>
        sum +
        roundMoney((Number(row.Quantity) || 0) * (Number(row.Rate) || 0)),
      0,
    ),
  );
}

/** Same final rate the item rate-analysis PDF prints as Say. */
async function calculateItemFinalRate(itemId) {
  const itemResult = await pool.query(
    `SELECT "RegionId" FROM "MasterItem" WHERE "ItemId" = $1`,
    [Number(itemId)],
  );
  const item = itemResult.rows[0];
  if (!item) return null;

  const paramResult = await pool.query(
    `SELECT *
     FROM "RAParameter"
     WHERE "ItemId" = $1
     ORDER BY "RAParameterId" ASC
     LIMIT 1`,
    [Number(itemId)],
  );
  if (!paramResult.rows[0]) return null;
  const params = mapRAParameterRow(paramResult.rows[0]);
  const cpwdAnalysis =
    Number(item.RegionId) === 2 ||
    String(paramResult.rows[0].RALogic || "").trim().toUpperCase() === "CPWD";

  const materials = await pool.query(
    `SELECT ra."Component" AS "Quantity",
            (m."MaterialRate" * COALESCE(m."ConversionFactor", 1)) AS "Rate"
     FROM "MasterRAComponent" ra
     INNER JOIN "MasterMaterial" m ON m."MaterialId" = ra."ComponentId"
     WHERE ra."ItemId" = $1
       AND ra."ComponentType" = $2`,
    [Number(itemId), RA_COMPONENT_TYPE_MATERIAL],
  );
  const labours = await pool.query(
    `SELECT ra."Component" AS "Quantity", l."LabourRate" AS "Rate"
     FROM "MasterRAComponent" ra
     INNER JOIN "MasterLabour" l ON l."LabourId" = ra."ComponentId"
     WHERE ra."ItemId" = $1
       AND ra."ComponentType" = $2`,
    [Number(itemId), RA_COMPONENT_TYPE_LABOUR],
  );
  const machineries = await pool.query(
    `SELECT ra."Component" AS "Quantity", m."MachineryRate" AS "Rate"
     FROM "MasterRAComponent" ra
     INNER JOIN "MasterMachinery" m ON m."MachineryId" = ra."ComponentId"
     WHERE ra."ItemId" = $1
       AND ra."ComponentType" = $2`,
    [Number(itemId), RA_COMPONENT_TYPE_MACHINERY],
  );
  const itemComponents = await pool.query(
    `SELECT ra."Component" AS "Quantity", src."CompletedRate" AS "Rate"
     FROM "MasterRAComponent" ra
     INNER JOIN "MasterItem" src ON src."ItemId" = ra."ComponentId"
     WHERE ra."ItemId" = $1
       AND ra."ComponentType" = $2`,
    [Number(itemId), RA_COMPONENT_TYPE_ITEM],
  );

  const totalItem = itemComponents.rows.length
    ? sumRateAnalysisAmounts(itemComponents.rows)
    : 0;
  let additions = roundMoney(
    sumRateAnalysisAmounts(materials.rows) +
      sumRateAnalysisAmounts(labours.rows) +
      sumRateAnalysisAmounts(machineries.rows),
  );
  const addPercentage = (pct) => {
    const extra = roundMoney(additions * (Number(pct) / 100));
    additions = roundMoney(additions + extra);
  };
  if (!cpwdAnalysis) {
    for (const key of [
      "Scaffolding",
      "Sundries",
      "WaterCharges",
      "QCCharges",
      "Formwork",
      "LabourAmenities",
    ]) {
      const pct = Number(params[key]) || 0;
      if (!pct) continue;
      addPercentage(pct);
    }
  }
  addPercentage(Number(params.WCharges) || 0);
  addPercentage(Number(params.CPOHCharges) || 0);
  addPercentage(Number(params.LabourCess) || 0);
  addPercentage(Number(params.GSTCharges) || 0);
  const running = roundMoney(totalItem + additions);
  const raQty = Number(params.RAQuantity) || 0;
  const perUnit = raQty ? roundMoney(running / raQty) : 0;
  return roundToFivePaise(perUnit);
}

function formatQty(n) {
  const value = Number(n) || 0;
  if (Number.isInteger(value)) return String(value);
  return value.toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 4,
  });
}

app.get("/api/generate-item-rate-analysis-report", async (req, res) => {
  const { itemId, userId } = req.query;
  const auth = await requireSuperOrOrgAdmin(userId, itemId);
  if (auth.error) {
    return res.status(auth.error.status).json({ message: auth.error.message });
  }
  if (!itemId) {
    return res.status(400).json({ message: "itemId is required." });
  }

  try {
    const itemResult = await pool.query(
      `SELECT i."ItemId", i."ItemNumber", i."ItemCode",
              i."ItemDescription", i."ItemShortDescription",
              i."RegionId", i."SSRYearId",
              u."UnitName", u."UnitShortName",
              r."SSRRegionShortName", r."SSRRegionName",
              y."Year" AS "SSRYear"
       FROM "MasterItem" i
       LEFT JOIN "MasterUnit" u ON u."UnitId" = i."UnitId"
       LEFT JOIN "MasterSSRRegion" r ON r."SSRRegionId" = i."RegionId"
       LEFT JOIN "MasterYear" y ON y."YearId" = i."SSRYearId"
       WHERE i."ItemId" = $1`,
      [Number(itemId)],
    );
    const item = itemResult.rows[0];
    if (!item) {
      return res.status(404).json({ message: "Item not found." });
    }

    const paramResult = await pool.query(
      `SELECT *
       FROM "RAParameter"
       WHERE "ItemId" = $1
       ORDER BY "RAParameterId" ASC
       LIMIT 1`,
      [Number(itemId)],
    );
    if (!paramResult.rows[0]) {
      return res.status(400).json({
        message: "Please save Rate Analysis Parameters first.",
      });
    }
    const params = mapRAParameterRow(paramResult.rows[0]);
    const cpwdAnalysis =
      Number(item.RegionId) === 2 ||
      String(paramResult.rows[0].RALogic || "")
        .trim()
        .toUpperCase() === "CPWD";

    const materials = await pool.query(
      `SELECT ra."RAComponentId",
              m."ItemCode",
              COALESCE(
                NULLIF(BTRIM(m."MaterialShortDescription"), ''),
                NULLIF(BTRIM(m."MaterialDescription"), '')
              ) AS "ComponentName",
              NULLIF(BTRIM(ra."Description"), '') AS "Description",
              u."UnitShortName",
              ra."Component" AS "Quantity",
              (m."MaterialRate" * COALESCE(m."ConversionFactor", 1)) AS "Rate"
       FROM "MasterRAComponent" ra
       INNER JOIN "MasterMaterial" m ON m."MaterialId" = ra."ComponentId"
       LEFT JOIN "MasterUnit" u
         ON u."UnitId" = COALESCE(m."MaterialLocalUnitId", m."MaterialUnitId")
       WHERE ra."ItemId" = $1
         AND ra."ComponentType" = $2
       ORDER BY ra."RAComponentId" ASC`,
      [Number(itemId), RA_COMPONENT_TYPE_MATERIAL],
    );
    const labours = await pool.query(
      `SELECT ra."RAComponentId",
              l."ItemCode",
              NULLIF(BTRIM(l."LabourDescription"), '') AS "ComponentName",
              NULLIF(BTRIM(ra."Description"), '') AS "Description",
              u."UnitShortName",
              ra."Component" AS "Quantity",
              l."LabourRate" AS "Rate"
       FROM "MasterRAComponent" ra
       INNER JOIN "MasterLabour" l ON l."LabourId" = ra."ComponentId"
       LEFT JOIN "MasterUnit" u ON u."UnitId" = l."UnitId"
       WHERE ra."ItemId" = $1
         AND ra."ComponentType" = $2
       ORDER BY ra."RAComponentId" ASC`,
      [Number(itemId), RA_COMPONENT_TYPE_LABOUR],
    );
    const machineries = await pool.query(
      `SELECT ra."RAComponentId",
              m."ItemCode",
              NULLIF(BTRIM(m."MachineryDescription"), '') AS "ComponentName",
              NULLIF(BTRIM(ra."Description"), '') AS "Description",
              u."UnitShortName",
              ra."Component" AS "Quantity",
              m."MachineryRate" AS "Rate"
       FROM "MasterRAComponent" ra
       INNER JOIN "MasterMachinery" m ON m."MachineryId" = ra."ComponentId"
       LEFT JOIN "MasterUnit" u ON u."UnitId" = m."UnitId"
       WHERE ra."ItemId" = $1
         AND ra."ComponentType" = $2
       ORDER BY ra."RAComponentId" ASC`,
      [Number(itemId), RA_COMPONENT_TYPE_MACHINERY],
    );
    const itemComponents = await pool.query(
      `SELECT ra."RAComponentId",
              COALESCE(
                NULLIF(BTRIM(src."ItemNumber"), ''),
                NULLIF(BTRIM(src."ItemCode"), '')
              ) AS "ItemCode",
              src."ItemNumber",
              src."RegionId",
              src."CategoryId",
              NULLIF(BTRIM(src."ItemDescription"), '') AS "ComponentName",
              NULLIF(BTRIM(ra."Description"), '') AS "Description",
              u."UnitShortName",
              ra."Component" AS "Quantity",
              src."CompletedRate" AS "Rate"
       FROM "MasterRAComponent" ra
       INNER JOIN "MasterItem" src ON src."ItemId" = ra."ComponentId"
       LEFT JOIN "MasterUnit" u
         ON u."UnitId" = COALESCE(ra."UnitId", src."UnitId")
       WHERE ra."ItemId" = $1
         AND ra."ComponentType" = $2
       ORDER BY ra."RAComponentId" ASC`,
      [Number(itemId), RA_COMPONENT_TYPE_ITEM],
    );

    const detailComponentIds = [
      ...materials.rows,
      ...labours.rows,
      ...machineries.rows,
      ...itemComponents.rows,
    ]
      .map((row) => Number(row.RAComponentId))
      .filter((id) => id > 0);
    const detailsByComponent = new Map();
    if (detailComponentIds.length) {
      const detailResult = await pool.query(
        `SELECT "RAComponentId", "Description", "MathString", "Quantity"
         FROM "MasterRADetail"
         WHERE "RAComponentId" = ANY($1::int[])
         ORDER BY "RAComponentId" ASC, "Sequence" ASC, "RADetailId" ASC`,
        [detailComponentIds],
      );
      for (const line of detailResult.rows) {
        const key = Number(line.RAComponentId);
        if (!detailsByComponent.has(key)) detailsByComponent.set(key, []);
        detailsByComponent.get(key).push(line);
      }
    }

    const unitLabel = item.UnitName || item.UnitShortName || "";
    const itemCode = String(item.ItemCode || "").trim();
    const itemNumber = String(item.ItemNumber || "").trim();
    const itemCodeDisplay =
      itemCode && itemNumber
        ? `${itemCode} - Item No: ${itemNumber}`
        : itemCode || (itemNumber ? `Item No: ${itemNumber}` : "—");
    const fullDescription = String(item.ItemDescription || "")
      .replace(/\r\n/g, "\n")
      .replace(/\r/g, "\n")
      .split("\n")
      .map((line) => line.replace(/[ \t]+/g, " ").trim())
      .join("\n")
      .trim();
    const regionLabel =
      String(item.SSRRegionShortName || item.SSRRegionName || "").trim();
    const dsrYear =
      item.SSRYear != null && String(item.SSRYear).trim() !== ""
        ? String(item.SSRYear).trim()
        : item.SSRYearId != null
          ? String(item.SSRYearId)
          : "—";
    const raQty = Number(params.RAQuantity) || 0;
    const safeFileItem = (itemNumber || String(itemId)).replace(
      /[^\w.-]+/g,
      "_",
    );

    res.setHeader("Content-Type", "application/pdf");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="Item-${safeFileItem}-RateAnalysis.pdf"`,
    );

    const doc = new PDFDocument({ size: "A4", margin: 40, bufferPages: true });
    const fonts = registerRupeeFonts(doc);
    doc.pipe(res);

    const left = Math.round(40 * 1.05 * 1.1 * 1.15);
    const right = 555;
    const width = right - left;
    const colCodeW = 48;
    // Quantity sits left of Rate, with a gap so the component quantity
    // lines up with the detail quantity and the rate stays clear of it.
    // Footer cost lines measure their own amount width.
    const colAmtW = 62;
    const colRateW = 64;
    const colQtyW = 46;
    const qtyRateGap = 14;
    const colAmt = right - colAmtW;
    const colRate = colAmt - colRateW;
    const colQty = colRate - qtyRateGap - colQtyW;
    const colUnit = colQty - 36;
    const colUnitW = colQty - colUnit;
    const colCode = left;
    const colDesc = left + colCodeW;
    const colDescW = Math.max(120, colUnit - colDesc - 4);
    // Parent and detail-heading text has no unit on that line, so it can
    // use the blank space up to the Quantity column.
    const colDescToQtyW = Math.max(colDescW, colQty - colDesc - 6);
    const pageBottom = doc.page.height - doc.page.margins.bottom;

    const rs = (n) => formatInrAmount(roundMoney(n));

    const ensureSpace = (needed) => {
      if (doc.y + needed > pageBottom - 28) {
        doc.addPage();
        return true;
      }
      return false;
    };

    const drawLine = () => {
      doc
        .moveTo(left, doc.y)
        .lineTo(right, doc.y)
        .strokeColor("#333333")
        .lineWidth(0.6)
        .stroke();
      doc.moveDown(0.25);
    };

    const drawAmount = (value, x, y, w) => {
      doc.font(fonts.regular).fontSize(9).text(rs(value), x, y, {
        width: w,
        align: "right",
        lineBreak: false,
      });
    };

    const drawTableHeader = () => {
      ensureSpace(28);
      const y = doc.y;
      doc.font("Helvetica-Bold").fontSize(8);
      doc.text("DSR Code", colCode, y, { width: colCodeW });
      doc.text("Component & Description", colDesc, y, { width: colDescW });
      doc.text("Unit", colUnit, y, { width: colUnitW });
      doc.text("Quantity", colQty, y, { width: colQtyW, align: "right" });
      doc.text("Rate", colRate, y, { width: colRateW, align: "right" });
      doc.text("Amount", colAmt, y, { width: colAmtW, align: "right" });
      doc.y = y + 14;
      drawLine();
    };

    const formatDetailQty = (n) =>
      Number(n || 0).toLocaleString("en-IN", {
        minimumFractionDigits: 3,
        maximumFractionDigits: 3,
      });

    const drawDetailLine = (detail) => {
      const desc = String(detail.Description || "").trim();
      const math = String(detail.MathString || "").trim();
      const qty = Number(detail.Quantity) || 0;
      const indent = 10;
      const descW = 108;
      const mathX = colDesc + indent + descW + 6;
      const mathW = Math.max(80, colQty - 4 - mathX);
      doc.font("Helvetica").fontSize(8);
      const descHeight = Math.max(
        11,
        doc.heightOfString(desc || " ", { width: descW }),
        math
          ? doc.heightOfString(math, { width: mathW })
          : 0,
      );
      ensureSpace(descHeight + 3);
      const y = doc.y;
      doc.text(desc, colDesc + indent, y, { width: descW });
      if (math) {
        doc.text(math, mathX, y, {
          width: mathW,
          align: "left",
        });
      }
      doc.text(formatDetailQty(qty), colQty, y, {
        width: colQtyW,
        align: "right",
        lineBreak: false,
      });
      doc.y = Math.max(doc.y, y + descHeight + 2);
    };

    const drawComponentRow = (row) => {
      const code = String(row.ItemCode || "");
      const componentName = String(row.ComponentName || "").trim();
      const extraDesc = String(row.Description || "").trim();
      const combinedText = extraDesc
        ? `${componentName} -- ${extraDesc}`
        : componentName;
      const unit = String(row.UnitShortName || "");
      const qty = Number(row.Quantity) || 0;
      const rate = Number(row.Rate) || 0;
      const amount = roundMoney(qty * rate);
      const details = detailsByComponent.get(Number(row.RAComponentId)) || [];
      const descWidth = details.length ? colDescToQtyW : colDescW;
      doc.font("Helvetica-Bold").fontSize(9);
      const descHeight = Math.max(
        12,
        doc.heightOfString(combinedText || " ", {
          width: descWidth,
          align: "justify",
        }),
      );
      const drawCodeAndDescription = (y) => {
        doc.font("Helvetica").fontSize(9);
        doc.text(code, colCode, y, { width: colCodeW });
        if (componentName && extraDesc) {
          doc.font("Helvetica-Bold").fontSize(9);
          doc.text(componentName, colDesc, y, {
            width: descWidth,
            align: "justify",
            continued: true,
          });
          doc.font("Helvetica").fontSize(9);
          doc.text(` -- ${extraDesc}`, { width: descWidth, align: "justify" });
        } else {
          doc.font(componentName ? "Helvetica-Bold" : "Helvetica").fontSize(9);
          doc.text(combinedText, colDesc, y, {
            width: descWidth,
            align: "justify",
          });
        }
      };
      const drawFigures = (y) => {
        doc.font("Helvetica").fontSize(9);
        doc.text(unit, colUnit, y, { width: colUnitW, lineBreak: false });
        doc.text(formatQty(qty), colQty, y, {
          width: colQtyW,
          align: "right",
          lineBreak: false,
        });
        drawAmount(rate, colRate, y, colRateW);
        drawAmount(amount, colAmt, y, colAmtW);
      };
      ensureSpace(descHeight + 8);
      const y = doc.y;
      drawCodeAndDescription(y);
      if (!details.length) {
        drawFigures(y);
        doc.y = y + descHeight + 4;
        return amount;
      }
      doc.y = y + descHeight + 2;
      for (const detail of details) drawDetailLine(detail);
      ensureSpace(28);
      doc.y += 2;
      doc
        .moveTo(left, doc.y)
        .lineTo(colQty + colQtyW, doc.y)
        .strokeColor("#333333")
        .lineWidth(0.6)
        .stroke();
      doc.moveDown(0.25);
      const figuresY = doc.y;
      doc.font("Helvetica-Bold").fontSize(9);
      const totalText = unit ? `TOTAL  ${unit}` : "TOTAL";
      const totalTextW = doc.widthOfString(totalText);
      doc.text(totalText, colQty - 8 - totalTextW, figuresY, {
        lineBreak: false,
      });
      doc.text(formatQty(qty), colQty, figuresY, {
        width: colQtyW,
        align: "right",
        lineBreak: false,
      });
      doc.font(fonts.bold).fontSize(9);
      doc.text(rs(rate), colRate, figuresY, {
        width: colRateW,
        align: "right",
        lineBreak: false,
      });
      doc.text(rs(amount), colAmt, figuresY, {
        width: colAmtW,
        align: "right",
        lineBreak: false,
      });
      doc.y = figuresY + 14;
      return amount;
    };

    const drawLabelAmount = (label, amount, bold = false) => {
      ensureSpace(18);
      const y = doc.y;
      doc.font(bold ? "Helvetica-Bold" : "Helvetica").fontSize(9);
      doc.text(label, left, y, { width: colAmt - left - 8 });
      drawAmount(amount, colAmt, y, colAmtW);
      doc.y = y + 14;
    };

    const drawSection = (title, rows, totalLabel) => {
      ensureSpace(22);
      doc.font("Helvetica-Bold").fontSize(10);
      doc.text(title, left, doc.y, { width });
      doc.moveDown(0.2);
      let total = 0;
      if (!rows.length) {
        doc.font("Helvetica").fontSize(9).text("—", left, doc.y);
        doc.moveDown(0.3);
      } else {
        for (const row of rows) {
          total += drawComponentRow(row);
        }
      }
      drawLine();
      drawLabelAmount(totalLabel || `Total ${title.charAt(0)}`, total, true);
      drawLine();
      return roundMoney(total);
    };

    const ancestorItemNumbers = (value) => {
      const segments = String(value || "")
        .trim()
        .split(".")
        .filter(Boolean);
      const ancestors = [];
      for (let i = segments.length - 1; i >= 2; i -= 1) {
        ancestors.push(segments.slice(0, i).join("."));
      }
      return ancestors.reverse();
    };

    const drawParentItemRow = (code, description) => {
      const text = String(description || "").trim();
      doc.font("Helvetica-Bold").fontSize(9);
      const descHeight = Math.max(
        12,
        doc.heightOfString(text || " ", {
          width: colDescToQtyW,
          align: "justify",
        }),
      );
      ensureSpace(descHeight + 8);
      const y = doc.y;
      doc.text(String(code || ""), colCode, y, { width: colCodeW });
      doc.text(text, colDesc, y, {
        width: colDescToQtyW,
        align: "justify",
      });
      doc.y = y + descHeight + 4;
    };

    const drawItemComponentSection = async () => {
      const rows = itemComponents.rows;
      const neededParents = new Set();
      for (const row of rows) {
        for (const ancestor of ancestorItemNumbers(row.ItemNumber || row.ItemCode)) {
          neededParents.add(ancestor);
        }
      }
      const parentByKey = new Map();
      if (neededParents.size) {
        const parentResult = await pool.query(
          `SELECT "ItemNumber", "ItemDescription", "RegionId", "CategoryId"
           FROM "MasterItem"
           WHERE "ItemNumber" = ANY($1::text[])`,
          [Array.from(neededParents)],
        );
        for (const parent of parentResult.rows) {
          const scoped = `${parent.RegionId}|${parent.CategoryId}|${parent.ItemNumber}`;
          if (!parentByKey.has(scoped)) {
            parentByKey.set(scoped, parent.ItemDescription || "");
          }
          if (!parentByKey.has(parent.ItemNumber)) {
            parentByKey.set(parent.ItemNumber, parent.ItemDescription || "");
          }
        }
      }
      const parentDescription = (row, ancestorNumber) => {
        const scoped = parentByKey.get(
          `${row.RegionId}|${row.CategoryId}|${ancestorNumber}`,
        );
        if (scoped !== undefined) return scoped;
        return parentByKey.get(ancestorNumber) || "";
      };

      ensureSpace(22);
      doc.font("Helvetica-Bold").fontSize(10);
      doc.text("ITEM COMPONENT", left, doc.y, { width });
      doc.moveDown(0.2);
      let total = 0;
      const printedParents = new Set();
      for (const row of rows) {
        const itemNo = String(row.ItemNumber || row.ItemCode || "").trim();
        for (const ancestor of ancestorItemNumbers(itemNo)) {
          if (printedParents.has(ancestor)) continue;
          printedParents.add(ancestor);
          drawParentItemRow(ancestor, parentDescription(row, ancestor));
        }
        total += drawComponentRow(row);
      }
      drawLine();
      drawLabelAmount("Total Item", total, true);
      drawLine();
      return roundMoney(total);
    };

    // Header
    doc.font("Helvetica-Bold").fontSize(16);
    doc.text("RATE ANALYSIS", left, doc.y, {
      width,
      align: "center",
    });
    doc.moveDown(0.55);
    doc.font("Helvetica-Bold").fontSize(11);
    const headerY = doc.y;
    doc.text(
      `DSR REGION${regionLabel ? `  ${regionLabel}` : ""}`,
      left,
      headerY,
      { width: width * 0.58 },
    );
    doc.text(`DSR Year ${dsrYear}`, left + width * 0.58, headerY, {
      width: width * 0.42,
      align: "right",
    });
    doc.y = headerY + 18;
    doc.font("Helvetica-Bold").fontSize(11);
    doc.text(`Item Code  ${itemCodeDisplay}`, left, doc.y, { width });
    doc.moveDown(0.25);
    if (fullDescription) {
      doc.font("Helvetica").fontSize(10);
      doc.text(fullDescription, left, doc.y, {
        width,
        align: "justify",
      });
      doc.moveDown(0.35);
    }
    doc.font("Helvetica-Bold").fontSize(10);
    doc.text(
      `Rate Analysis for    ${formatQty(raQty)}    ${unitLabel}`.trim(),
      left,
      doc.y,
      { width },
    );
    doc.moveDown(0.35);
    doc.font("Helvetica").fontSize(9);
    doc.text(`Reference: ${params.Reference || ""}`, left, doc.y, { width });
    doc.moveDown(0.45);
    drawTableHeader();

    const hasItemComponents = itemComponents.rows.length > 0;
    const totalItem = hasItemComponents ? await drawItemComponentSection() : 0;
    const totalA = drawSection("A: MATERIAL", materials.rows);
    const totalB = drawSection("B: LABOUR", labours.rows);
    const totalC = drawSection("C: MACHINERY", machineries.rows);
    // Percentages apply to A+B+C only. ITEM COMPONENT is kept in the total.
    let additions = roundMoney(totalA + totalB + totalC);
    let running = roundMoney(totalItem + additions);
    drawLabelAmount(
      hasItemComponents ? "Total Item+A+B+C" : "Total A+B+C",
      running,
      true,
    );
    drawLine();

    const addPercentage = (label, pct) => {
      const extra = roundMoney(additions * (Number(pct) / 100));
      drawLabelAmount(label, extra);
      additions = roundMoney(additions + extra);
      running = roundMoney(totalItem + additions);
      drawLabelAmount("Total", running, true);
      drawLine();
      return extra;
    };

    const optionalAdds = [
      { key: "Scaffolding", label: "Scaffolding" },
      { key: "Sundries", label: "Sundries" },
      { key: "WaterCharges", label: "Water Charges" },
      { key: "QCCharges", label: "Q.C. Charges" },
      { key: "Formwork", label: "Formwork" },
      { key: "LabourAmenities", label: "Labour Amenities" },
    ];
    if (!cpwdAnalysis) {
      for (const add of optionalAdds) {
        const pct = Number(params[add.key]) || 0;
        if (!pct) continue;
        addPercentage(`Add ${formatQty(pct)}% ${add.label}`, pct);
      }
    }

    const wcPct = Number(params.WCharges) || 0;
    addPercentage(`Add ${formatQty(wcPct)}% W.C.`, wcPct);

    const cpohPct = Number(params.CPOHCharges) || 0;
    addPercentage(`Add ${formatQty(cpohPct)}% for C.P. & O.H.`, cpohPct);

    const cessPct = Number(params.LabourCess) || 0;
    addPercentage(`Add labour cess ${formatQty(cessPct)}%`, cessPct);

    const gstPct = Number(params.GSTCharges) || 0;
    const gstAmt = roundMoney(additions * (gstPct / 100));
    drawLabelAmount(`Add ${formatQty(gstPct)}% GST`, gstAmt);
    additions = roundMoney(additions + gstAmt);
    running = roundMoney(totalItem + additions);
    drawLine();
    drawLabelAmount("", running, true);

    const perUnit = raQty ? roundMoney(running / raQty) : 0;
    const sayRate = roundToFivePaise(perUnit);

    doc.moveDown(0.55);
    ensureSpace(56);
    const drawRightCostLine = (label, amount) => {
      const y = doc.y;
      const amtText = rs(amount);
      doc.font(fonts.regular).fontSize(10);
      const amtWidth = Math.max(colAmtW, doc.widthOfString(amtText) + 10);
      doc.font("Helvetica-Bold").fontSize(10);
      const labelText = `${label}   `;
      doc.text(labelText, left, y, {
        width: right - amtWidth - left,
        align: "right",
        lineBreak: false,
      });
      doc.font(fonts.regular).fontSize(10);
      doc.text(amtText, right - amtWidth, y, {
        width: amtWidth,
        align: "right",
        lineBreak: false,
      });
      doc.y = y + 16;
    };
    drawRightCostLine(
      `Cost of ${formatQty(raQty)} ${unitLabel}`.trim(),
      running,
    );
    drawRightCostLine(
      `Cost of 1 ${unitLabel || "Unit"}`.trim(),
      perUnit,
    );
    drawRightCostLine("Say", sayRate);

    await applyReportClose(doc, req.query.userId, {
      pageNumberText: (i, count) => `-- ${i + 1} of ${count} --`,
    });
    doc.end();
  } catch (error) {
    console.error(error);
    if (!res.headersSent) {
      return res.status(500).json({ message: error.message });
    }
  }
});

/** Keep MasterUser.UserId serial in sync (avoids MasterUser_pkey duplicates). */
async function ensureMasterUserIdSequence() {
  const seqRes = await pool.query(`
    SELECT pg_get_serial_sequence('"MasterUser"', 'UserId') AS seq
  `);
  let seq = seqRes.rows[0]?.seq;
  if (!seq) {
    // Some DBs use a custom sequence name
    const alt = await pool.query(`
      SELECT c.relname AS seq
      FROM pg_class c
      JOIN pg_depend d ON d.objid = c.oid
      JOIN pg_attribute a ON a.attrelid = d.refobjid AND a.attnum = d.refobjsubid
      JOIN pg_class t ON t.oid = d.refobjid
      WHERE c.relkind = 'S'
        AND t.relname = 'MasterUser'
        AND a.attname = 'UserId'
      LIMIT 1
    `);
    seq = alt.rows[0]?.seq ? `public."${alt.rows[0].seq}"` : null;
  }
  if (!seq) {
    console.warn("MasterUser UserId sequence not found — skip sync.");
    return;
  }
  const maxRes = await pool.query(
    `SELECT COALESCE(MAX("UserId"), 0)::bigint AS max FROM "MasterUser"`,
  );
  await pool.query(
    `SELECT setval($1::regclass, GREATEST($2::bigint, 1), true)`,
    [seq, maxRes.rows[0].max],
  );
  console.log("MasterUser Id sequence ensured.");
}

/** Keep MasterOrganization.OrganizationId serial in sync. */
async function ensureMasterOrganizationIdSequence() {
  const seqRes = await pool.query(`
    SELECT pg_get_serial_sequence('"MasterOrganization"', 'OrganizationId') AS seq
  `);
  const seq = seqRes.rows[0]?.seq;
  if (!seq) return;
  const maxRes = await pool.query(
    `SELECT COALESCE(MAX("OrganizationId"), 0)::bigint AS max
     FROM "MasterOrganization"`,
  );
  await pool.query(
    `SELECT setval($1::regclass, GREATEST($2::bigint, 1), true)`,
    [seq, maxRes.rows[0].max],
  );
  console.log("MasterOrganization Id sequence ensured.");
}

/** Ensure signup-related columns and Individual Users holding org. */
async function ensureSignupSchema() {
  await pool.query(`
    ALTER TABLE "MasterOrganization"
      ADD COLUMN IF NOT EXISTS "IsActive" boolean DEFAULT true
  `);
  // Migrate soft-deleted orgs to IsActive=false before dropping MarkForDeletion.
  await pool.query(`
    DO $$
    BEGIN
      IF EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_name = 'MasterOrganization' AND column_name = 'MarkForDeletion'
      ) THEN
        UPDATE "MasterOrganization"
        SET "IsActive" = false
        WHERE COALESCE("MarkForDeletion", false) = true;
      END IF;
    END $$;
  `);
  // Prefer IsActive over soft-delete / unused columns.
  await pool.query(`
    ALTER TABLE "MasterOrganization"
      DROP COLUMN IF EXISTS "DOrder1"
  `);
  await pool.query(`
    ALTER TABLE "MasterOrganization"
      DROP COLUMN IF EXISTS "Remarks"
  `);
  await pool.query(`
    ALTER TABLE "MasterOrganization"
      DROP COLUMN IF EXISTS "MarkForDeletion"
  `);
  await pool.query(`
    UPDATE "MasterOrganization"
    SET "IsActive" = true
    WHERE "IsActive" IS NULL
  `);
  await pool.query(`
    ALTER TABLE "MasterUser"
      ADD COLUMN IF NOT EXISTS "TermsAcceptedAt" timestamptz
  `);
  await pool.query(`
    ALTER TABLE "MasterUser"
      ADD COLUMN IF NOT EXISTS "TermsVersion" text
  `);
  await pool.query(`
    ALTER TABLE "MasterOrganization"
      ADD COLUMN IF NOT EXISTS "TermsAcceptedAt" timestamptz
  `);
  await pool.query(`
    ALTER TABLE "MasterOrganization"
      ADD COLUMN IF NOT EXISTS "TermsVersion" text
  `);

  await ensureMasterUserIdSequence();
  await ensureMasterOrganizationIdSequence();

  // Individual signups must use OrganizationId 3 (not a later INDV/INDIV row).
  const individualOrgId = Number(
    process.env.SIGNUP_INDIVIDUAL_ORG_ID || 3,
  );
  const existing = await pool.query(
    `SELECT "OrganizationId", "OrgCode", "OrgName"
     FROM "MasterOrganization"
     WHERE "OrganizationId" = $1`,
    [individualOrgId],
  );
  if (!existing.rows[0]) {
    console.warn(
      `WARNING: Individual signup org OrganizationId=${individualOrgId} not found in MasterOrganization.`,
    );
  } else {
    console.log(
      `Signup individual org: ${existing.rows[0].OrgCode} (OrganizationId=${individualOrgId})`,
    );
  }
  console.log("Signup schema ensured.");
}

function getSuperAdminNotifyEmail() {
  return (
    process.env.SUPERADMIN_NOTIFY_EMAIL ||
    process.env.SIGNUP_NOTIFY_EMAIL ||
    "signup@softchariot.com"
  );
}

function getEmailFromAddress() {
  return process.env.EMAIL_FROM || "noreply@softchariot.com";
}

function getApprovalCopyEmail() {
  return (
    process.env.APPROVAL_COPY_EMAIL ||
    "softchariot@gmail.com"
  );
}

/**
 * Send transactional email. Uses Resend if RESEND_API_KEY is set;
 * otherwise logs (signup still succeeds).
 */
async function sendAppEmail({ to, cc, subject, text, html }) {
  const recipients = Array.isArray(to) ? to : [to];
  const filtered = recipients.map((t) => String(t || "").trim()).filter(Boolean);
  if (!filtered.length) {
    return { sent: false, reason: "no_recipient" };
  }
  const toLower = new Set(filtered.map((t) => t.toLowerCase()));
  const ccList = (Array.isArray(cc) ? cc : cc ? [cc] : [])
    .map((t) => String(t || "").trim())
    .filter((t) => t && !toLower.has(t.toLowerCase()));

  const resendKey = process.env.RESEND_API_KEY;
  if (resendKey) {
    const payload = {
      from: getEmailFromAddress(),
      to: filtered,
      subject,
      text,
      html: html || undefined,
    };
    if (ccList.length) payload.cc = ccList;
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${resendKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
    });
    if (!response.ok) {
      const body = await response.text();
      console.error("Resend email failed:", response.status, body);
      return { sent: false, reason: "provider_error", detail: body };
    }
    return { sent: true, provider: "resend" };
  }

  console.log("[email not configured — logged only]", {
    to: filtered,
    cc: ccList,
    subject,
    text,
  });
  return { sent: false, reason: "not_configured" };
}

async function resolveIndividualSignupDefaults() {
  // Fixed holding org for individual self-signup (OrganizationId = 3).
  const organizationId = Number(
    process.env.SIGNUP_INDIVIDUAL_ORG_ID || 3,
  );
  const org = await pool.query(
    `SELECT "OrganizationId", "OrgCode", "OrgName"
     FROM "MasterOrganization"
     WHERE "OrganizationId" = $1`,
    [organizationId],
  );
  if (!org.rows[0]) {
    throw new Error(
      `Individual signup organization (OrganizationId=${organizationId}) not found.`,
    );
  }
  const orgCode = org.rows[0].OrgCode;

  const category = await pool.query(
    `SELECT "UserCategoryId", "UserCategoryName"
     FROM "MasterUserCategory"
     WHERE LOWER(REPLACE("UserCategoryName", ' ', '')) IN ('indvuser', 'individualuser', 'individual')
     ORDER BY "UserCategoryId"
     LIMIT 1`,
  );
  if (!category.rows[0]) {
    throw new Error(
      'User category "IndvUser" not found. Create it in User Category Master first.',
    );
  }

  // Fixed designation for individual self-signup (DesignationId = 4).
  const designationId = Number(
    process.env.SIGNUP_INDIVIDUAL_DESIGNATION_ID || 4,
  );
  const designation = await pool.query(
    `SELECT "DesignationId", "DesignationName"
     FROM "MasterDesignation"
     WHERE "DesignationId" = $1
       AND COALESCE("MarkForDeletion", false) = false`,
    [designationId],
  );
  if (!designation.rows[0]) {
    throw new Error(
      `Individual signup designation (DesignationId=${designationId}) not found.`,
    );
  }

  return {
    organizationId,
    orgCode,
    userCategoryId: Number(category.rows[0].UserCategoryId),
    designationId,
  };
}

app.get("/api/signup/terms", (_req, res) => {
  return res.json({
    version: TERMS_VERSION,
    declaration: TERMS_DECLARATION,
    text: TERMS_OF_USE_TEXT,
  });
});

app.get("/api/signup/check-login-name", async (req, res) => {
  const name = String(req.query.name || "");
  if (!name.trim()) {
    return res.status(400).json({ message: "User name is required.", available: false });
  }
  if (/\s/.test(name) || name.length > 20) {
    return res.status(400).json({
      available: false,
      message: "User Name must be at most 20 characters and cannot contain spaces.",
    });
  }
  try {
    const result = await pool.query(
      `SELECT 1 FROM "MasterUser"
       WHERE UPPER("UserLoginName") = UPPER($1)
       LIMIT 1`,
      [name],
    );
    return res.json({
      available: result.rows.length === 0,
      message:
        result.rows.length === 0
          ? "User name is available."
          : "User name is already taken.",
    });
  } catch (error) {
    return res.status(500).json({ message: error.message, available: false });
  }
});

app.get("/api/signup/check-org-code", async (req, res) => {
  const code = String(req.query.code || "").trim();
  if (!code) {
    return res.status(400).json({ message: "Organization code is required.", available: false });
  }
  if (!/^[A-Za-z0-9]{4,10}$/.test(code)) {
    return res.status(400).json({
      available: false,
      message: "Code must be 4–10 characters with no spaces (letters/numbers only).",
    });
  }
  try {
    const result = await pool.query(
      `SELECT 1 FROM "MasterOrganization"
       WHERE UPPER("OrgCode") = UPPER($1)
       LIMIT 1`,
      [code],
    );
    return res.json({
      available: result.rows.length === 0,
      message:
        result.rows.length === 0
          ? "Organization code is available."
          : "Organization code is already taken.",
    });
  } catch (error) {
    return res.status(500).json({ message: error.message, available: false });
  }
});

app.post("/api/signup/individual", async (req, res) => {
  const {
    userLoginName,
    userPWD,
    userName,
    userAddress,
    userContact,
    userEmail,
    remarks,
    acceptedTerms,
  } = req.body || {};

  if (!userLoginName || !String(userLoginName).trim()) {
    return res.status(400).json({ message: "User Name is required." });
  }
  const loginName = String(userLoginName);
  if (/\s/.test(loginName) || loginName.length > 20) {
    return res.status(400).json({
      message: "User Name must be at most 20 characters and cannot contain spaces.",
    });
  }
  if (!userPWD || !String(userPWD).trim()) {
    return res.status(400).json({ message: "Password is required." });
  }
  if (!userName || !String(userName).trim()) {
    return res.status(400).json({ message: "Full Name is required." });
  }
  if (!userAddress || !String(userAddress).trim()) {
    return res.status(400).json({ message: "Residential Address is required." });
  }
  if (String(userAddress).trim().length > 100) {
    return res.status(400).json({
      message: "Residential Address must be at most 100 characters.",
    });
  }
  const mobileContact = String(userContact ?? "").trim();
  if (!/^[6-9]\d{9}$/.test(mobileContact)) {
    return res.status(400).json({
      message: "Please enter a valid 10-digit mobile number.",
    });
  }
  if (!userEmail || !String(userEmail).trim()) {
    return res.status(400).json({ message: "Email is required." });
  }
  if (acceptedTerms !== true) {
    return res.status(400).json({
      message: "You must accept the Terms of Use & User Declaration to continue.",
    });
  }
  const remarksText = remarks ? String(remarks).trim() : "";
  if (remarksText.length > 200) {
    return res
      .status(400)
      .json({ message: "Remarks must be at most 200 characters." });
  }

  try {
    const taken = await pool.query(
      `SELECT 1 FROM "MasterUser"
       WHERE UPPER("UserLoginName") = UPPER($1)
       LIMIT 1`,
      [String(userLoginName).trim()],
    );
    if (taken.rows[0]) {
      return res.status(409).json({ message: "User Name is already taken." });
    }

    const defaults = await resolveIndividualSignupDefaults();
    await ensureMasterUserIdSequence();

    const result = await pool.query(
      `INSERT INTO "MasterUser"
        ("UserCategoryId", "OrganizationId", "DesignationId", "UserLoginName",
         "UserName", "UserAddress", "UserContact", "UserEmail",
         "MarkForDeletion", "UserPWD", "IsActive", "Remarks",
         "TermsAcceptedAt", "TermsVersion")
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,false,$9,false,$10,NOW(),$11)
       RETURNING "UserId", "UserLoginName", "UserName", "UserEmail", "IsActive",
                 "OrganizationId", "Remarks", "TermsAcceptedAt", "TermsVersion"`,
      [
        defaults.userCategoryId,
        defaults.organizationId,
        defaults.designationId,
        String(userLoginName).trim(),
        String(userName).trim(),
        String(userAddress).trim(),
        String(userContact).trim(),
        String(userEmail).trim(),
        String(userPWD),
        remarksText || null,
        TERMS_VERSION,
      ],
    );

    const row = result.rows[0];
    const notifyTo = getSuperAdminNotifyEmail();
    const mail = await sendAppEmail({
      to: notifyTo,
      subject: `New individual signup: ${row.UserLoginName}`,
      text: [
        "A new individual user has signed up and awaits approval.",
        "",
        `User Name (login): ${row.UserLoginName}`,
        `Full Name: ${row.UserName}`,
        `Email: ${row.UserEmail}`,
        `Mobile: ${String(userContact).trim()}`,
        `Address: ${String(userAddress).trim()}`,
        `Remarks: ${remarksText || "(none)"}`,
        `Org for login: ${defaults.orgCode}`,
        `UserId: ${row.UserId}`,
        "",
        "Set IsActive = TRUE in User Master to approve.",
      ].join("\n"),
    });

    return res.status(201).json({
      message:
        "Signup submitted. SuperAdmin will review your request. You cannot log in until approved.",
      data: {
        UserId: row.UserId,
        UserLoginName: row.UserLoginName,
        OrgCode: defaults.orgCode,
        IsActive: false,
      },
      notify: mail,
    });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ message: error.message });
  }
});

app.post("/api/signup/organization", async (req, res) => {
  const {
    orgName,
    orgAddress,
    orgCode,
    orgContact,
    orgEmail,
    remarks,
    acceptedTerms,
  } = req.body || {};

  if (!orgName || !String(orgName).trim()) {
    return res.status(400).json({ message: "Organization Name is required." });
  }
  if (!orgAddress || !String(orgAddress).trim()) {
    return res.status(400).json({ message: "Address is required." });
  }
  const code = String(orgCode || "").trim();
  if (!/^[A-Za-z0-9]{4,10}$/.test(code)) {
    return res.status(400).json({
      message:
        "Code must be 4–10 characters with no spaces (letters and numbers only).",
    });
  }
  if (!orgContact || !String(orgContact).trim()) {
    return res.status(400).json({ message: "Mobile Contact is required." });
  }
  if (!orgEmail || !String(orgEmail).trim()) {
    return res.status(400).json({ message: "Email is required." });
  }
  if (acceptedTerms !== true) {
    return res.status(400).json({
      message: "You must accept the Terms of Use & User Declaration to continue.",
    });
  }
  const remarksText = remarks ? String(remarks).trim() : "";
  if (remarksText.length > 200) {
    return res
      .status(400)
      .json({ message: "Brief information must be at most 200 characters." });
  }

  try {
    const taken = await pool.query(
      `SELECT 1 FROM "MasterOrganization"
       WHERE UPPER("OrgCode") = UPPER($1)
       LIMIT 1`,
      [code],
    );
    if (taken.rows[0]) {
      return res
        .status(409)
        .json({ message: "Organization code is already taken." });
    }

    await ensureMasterOrganizationIdSequence();

    const result = await pool.query(
      `INSERT INTO "MasterOrganization"
        ("OrgCode", "OrgName", "OrgAddress", "OrgEmail", "OrgContact",
         "IsActive", "TermsAcceptedAt", "TermsVersion")
       VALUES ($1,$2,$3,$4,$5,false,NOW(),$6)
       RETURNING "OrganizationId", "OrgCode", "OrgName", "OrgEmail",
                 "OrgContact", "IsActive", "TermsAcceptedAt", "TermsVersion"`,
      [
        code,
        String(orgName).trim(),
        String(orgAddress).trim(),
        String(orgEmail).trim(),
        String(orgContact).trim(),
        TERMS_VERSION,
      ],
    );

    const row = result.rows[0];
    const mail = await sendAppEmail({
      to: getSuperAdminNotifyEmail(),
      subject: `New organization signup: ${row.OrgCode}`,
      text: [
        "A new organization has signed up and awaits approval.",
        "",
        `Organization: ${row.OrgName}`,
        `Code: ${row.OrgCode}`,
        `Email: ${row.OrgEmail}`,
        `Mobile: ${row.OrgContact}`,
        `Address: ${String(orgAddress).trim()}`,
        `Brief info: ${remarksText || "(none)"}`,
        `OrganizationId: ${row.OrganizationId}`,
        "",
        "Set Organization IsActive = TRUE after review, then create OrgAdmin users.",
      ].join("\n"),
    });

    return res.status(201).json({
      message:
        "Organization signup submitted. SuperAdmin will review your request.",
      data: {
        OrganizationId: row.OrganizationId,
        OrgCode: row.OrgCode,
        OrgName: row.OrgName,
        IsActive: false,
      },
      notify: mail,
    });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ message: error.message });
  }
});

/** SuperAdmin: activate a pending individual user and email them. */
app.post("/api/signup/approve-user/:userId", async (req, res) => {
  const userId = Number(req.params.userId);
  const actorUserId = Number(req.body?.actorUserId);
  if (!userId) {
    return res.status(400).json({ message: "Valid user id is required." });
  }
  if (!actorUserId) {
    return res.status(400).json({ message: "actorUserId is required." });
  }

  try {
    const actor = await pool.query(
      `SELECT uc."UserCategoryName"
       FROM "MasterUser" u
       INNER JOIN "MasterUserCategory" uc ON uc."UserCategoryId" = u."UserCategoryId"
       WHERE u."UserId" = $1`,
      [actorUserId],
    );
    const cat = String(actor.rows[0]?.UserCategoryName || "")
      .trim()
      .toLowerCase();
    if (cat !== "superadmin" && cat !== "super admin") {
      return res.status(403).json({ message: "Only SuperAdmin can approve users." });
    }

    const result = await pool.query(
      `UPDATE "MasterUser"
       SET "IsActive" = true
       WHERE "UserId" = $1
       RETURNING "UserId", "UserLoginName", "UserName", "UserEmail", "IsActive",
                 "OrganizationId"`,
      [userId],
    );
    if (!result.rows[0]) {
      return res.status(404).json({ message: "User not found." });
    }

    const row = result.rows[0];
    const org = await pool.query(
      `SELECT "OrgCode" FROM "MasterOrganization" WHERE "OrganizationId" = $1`,
      [row.OrganizationId],
    );
    if (row.UserEmail) {
      const mail = buildUserApprovalEmail({
        userName: row.UserName,
        loginName: row.UserLoginName,
        orgCode: org.rows[0]?.OrgCode,
      });
      await sendAppEmail({
        to: row.UserEmail,
        cc: getApprovalCopyEmail(),
        subject: mail.subject,
        text: mail.text,
        html: mail.html,
      });
    }

    return res.json({
      message: "User approved and notification attempted.",
      data: row,
    });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ message: error.message });
  }
});

/** SuperAdmin: activate a pending organization. */
app.post("/api/signup/approve-organization/:organizationId", async (req, res) => {
  const organizationId = Number(req.params.organizationId);
  const actorUserId = Number(req.body?.actorUserId);
  if (!organizationId) {
    return res.status(400).json({ message: "Valid organization id is required." });
  }
  if (!actorUserId) {
    return res.status(400).json({ message: "actorUserId is required." });
  }

  try {
    const actor = await pool.query(
      `SELECT uc."UserCategoryName"
       FROM "MasterUser" u
       INNER JOIN "MasterUserCategory" uc ON uc."UserCategoryId" = u."UserCategoryId"
       WHERE u."UserId" = $1`,
      [actorUserId],
    );
    const cat = String(actor.rows[0]?.UserCategoryName || "")
      .trim()
      .toLowerCase();
    if (cat !== "superadmin" && cat !== "super admin") {
      return res
        .status(403)
        .json({ message: "Only SuperAdmin can approve organizations." });
    }

    const result = await pool.query(
      `UPDATE "MasterOrganization"
       SET "IsActive" = true
       WHERE "OrganizationId" = $1
       RETURNING "OrganizationId", "OrgCode", "OrgName", "OrgEmail", "IsActive"`,
      [organizationId],
    );
    if (!result.rows[0]) {
      return res.status(404).json({ message: "Organization not found." });
    }

    const row = result.rows[0];
    if (row.OrgEmail) {
      const mail = buildOrganizationApprovalEmail({
        orgName: row.OrgName,
        orgCode: row.OrgCode,
      });
      await sendAppEmail({
        to: row.OrgEmail,
        subject: mail.subject,
        text: mail.text,
        html: mail.html,
      });
    }

    return res.json({
      message: "Organization approved and notification attempted.",
      data: row,
    });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ message: error.message });
  }
});

app.get("/test", async (req, res) => {
  console.log("Origin:", req.headers.origin);
  res.json({ success: true });
});

app.listen(port, async () => {
  try {
    await ensureWorkAbstractSchema();
    await ensureMasterWorkCreationDate();
    await ensureWorkAbstractSequence();
    await ensureWorkMeasurementSequence();
    await ensureWorkMeasurementNullableQuantity();
    await ensureWorkMeasurementGroupId();
    await ensureQuantityColumnScale3("MasterRAComponent", "Component");
    await ensureQuantityColumnScale3("MasterRADetail", "Quantity");
    await ensureRAComponentIdSequence();
    await ensureRAComponentYearIdNullable();
    await ensureRAComponentTypeItem();
    await ensureWorkStandardAdditionSchema();
    await ensureMasterItemUserId();
    await ensureMasterItemIdSequence();
    await ensureWorkEstimateSequences();
    await ensureSignupSchema();
    await ensureUserLogTrackSchema(pool);
    await ensureMasterMeasurementGroupSchema(pool);
    await ensureWorkMeasurementGroupSchema(pool);
    await ensureRAParameterSchema();
  } catch (err) {
    console.error("Failed to ensure schema:", err);
  }
  console.log(`Backend running on http://localhost:${port}`);
});
