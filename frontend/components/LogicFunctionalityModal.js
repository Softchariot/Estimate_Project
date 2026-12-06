import { useEffect, useState } from "react";
import { Box, Button, Modal, ModalDialog, Typography } from "@mui/joy";
import axios from "axios";
import renderLogicMarkdown from "../lib/renderLogicMarkdown";

export default function LogicFunctionalityModal({
  open,
  onClose,
  processCode,
  menu,
  onSelect,
  apiBase,
  userId,
  eyebrow = "LOGIC–FUNCTIONALITY",
  requestPath = "/api/logic-documentation",
}) {
  const [title, setTitle] = useState("");
  const [markdown, setMarkdown] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open || !processCode) return undefined;
    let cancelled = false;
    const load = async () => {
      setLoading(true);
      setError("");
      setMarkdown("");
      setTitle("");
      try {
        const res = await axios.get(`${apiBase}${requestPath}`, {
          params:
            requestPath === "/api/logic-documentation"
              ? { process: processCode, userId }
              : undefined,
        });
        if (cancelled) return;
        setTitle(res.data?.title || "Logic–Functionality");
        setMarkdown(res.data?.markdown || "");
      } catch (err) {
        if (cancelled) return;
        setError(
          err.response?.data?.message ||
            "The documentation could not be loaded.",
        );
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    load();
    return () => {
      cancelled = true;
    };
  }, [open, processCode, apiBase, userId, requestPath]);

  return (
    <Modal open={open} onClose={onClose}>
      <ModalDialog
        sx={{
          width: 760,
          maxWidth: "94vw",
          maxHeight: "88vh",
          display: "flex",
          flexDirection: "column",
          p: 0,
          overflow: "hidden",
        }}
      >
        <Box
          sx={{
            px: 2.5,
            pt: 2,
            pb: 1.5,
            borderBottom: "1px solid #E1DCCC",
          }}
        >
          <Typography level="body-xs" sx={{ letterSpacing: "0.08em", fontWeight: 700 }}>
            {eyebrow}
          </Typography>
          <Typography level="title-lg" sx={{ mt: 0.25 }}>
            {processCode ? title || "Documentation" : "Select a process"}
          </Typography>
        </Box>
        <Box sx={{ px: 2.5, py: 2, overflowY: "auto", flex: 1 }}>
          {!processCode && Array.isArray(menu) ? (
            <Box sx={{ display: "grid", gap: 1 }}>
              {menu.map((item, index) => (
                <Button
                  key={item.process}
                  type="button"
                  variant="outlined"
                  onClick={() => onSelect?.(item.process)}
                  sx={{ justifyContent: "flex-start", textTransform: "none" }}
                >
                  {`${index + 1}. ${item.label}`}
                </Button>
              ))}
            </Box>
          ) : loading ? (
            <Typography level="body-sm">Loading documentation…</Typography>
          ) : error ? (
            <Typography level="body-sm" color="danger">
              {error}
            </Typography>
          ) : (
            <div style={{ color: "#132339", fontSize: 14.5 }}>
              {renderLogicMarkdown(markdown)}
            </div>
          )}
        </Box>
        <Box
          sx={{
            px: 2.5,
            py: 1.5,
            borderTop: "1px solid #E1DCCC",
            display: "flex",
            justifyContent: "flex-end",
          }}
        >
          {processCode && Array.isArray(menu) && (
            <Button
              type="button"
              variant="plain"
              onClick={() => onSelect?.("")}
              sx={{ mr: "auto", textTransform: "none" }}
            >
              Back
            </Button>
          )}
          <Button type="button" variant="outlined" onClick={onClose}>
            Close
          </Button>
        </Box>
      </ModalDialog>
    </Modal>
  );
}
