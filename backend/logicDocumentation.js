const path = require("path");

/**
 * Process code -> markdown file in Documentation/Estimation.
 * Add a code and a file here to publish another process. The modal does not change.
 */
const LOGIC_DOCUMENTS = {
  GENERATE_ESTIMATE: {
    file: "GenerateEstimate.md",
    title: "Generate Estimate",
  },
  DELETE_WORK: {
    file: "DeleteWork.md",
    title: "Delete Work",
  },
  COPY_ABSTRACT: {
    file: "CopyAbstract.md",
    title: "Copy Abstract",
  },
  IMPORT: {
    file: "Import.md",
    title: "Import",
  },
  IMPORT_ESTIMATE: {
    file: "ImportEstimate.md",
    title: "Import Estimate",
  },
  EXPORT_EXCEL: {
    file: "ExportToExcel.md",
    title: "Export To Excel",
  },
  USER_TRACK: {
    file: "UserTrackRecord.md",
    title: "User Track Record",
  },
  ARCHITECTURE: {
    file: "Architecture.md",
    title: "Architecture",
  },
  COMMIT_PUSH: {
    file: "CommitAndPush.md",
    title: "Commit & Push",
  },
  EMAIL_LOGIC: {
    file: "EmailLogic.md",
    title: "E-Mail Logic",
  },
  PROCEDURE: {
    file: "Procedure.md",
    title: "Procedure",
  },
};

function resolveLogicDocument(processCode) {
  const code = String(processCode || "").trim();
  const entry = LOGIC_DOCUMENTS[code];
  if (!entry) return null;
  const fileName = path.basename(entry.file);
  if (!fileName || fileName !== entry.file || fileName.includes("..")) {
    return null;
  }
  return {
    process: code,
    title: entry.title,
    absolutePath: path.join(
      __dirname,
      "..",
      "Documentation",
      "Estimation",
      fileName,
    ),
  };
}

module.exports = { LOGIC_DOCUMENTS, resolveLogicDocument };
