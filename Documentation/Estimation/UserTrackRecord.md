The Estimation screen now has a SuperAdmin-only **Logic–Functionality** button beside **Create Estimate Here**. It opens the Export To Excel documentation and leaves the selected work and the rest of the screen as they are.

**Files created**
- `Documentation/Estimation/ExportToExcel.md`
- `backend/logicDocumentation.js`
- `frontend/components/LogicFunctionalityModal.js`
- `frontend/lib/renderLogicMarkdown.js`

**Files modified**
- `backend/server.js` — read-only documentation route
- `frontend/pages/home.js` — heading button and modal

**How the mapping works.** Each process code points to one Markdown file in `backend/logicDocumentation.js`. `EXPORT_EXCEL` points to `Documentation/Estimation/ExportToExcel.md`. The modal only sends the process code. The server resolves that code to the file and returns the text. Another process is a new code in that map plus a new `.md` file. The modal does not change.

**Who can see it.** The button is rendered only when the signed-in user’s category is SuperAdmin. Other roles do not get the button or the modal. The documentation request is checked again on the server against `MasterUserCategory`. An OrgAdmin receives “Logic–Functionality is available to SuperAdmin only.”

**Dependencies.** None. Markdown is drawn as headings, bold text, paragraphs, lists, and tables. HTML in the file is shown as text, not executed.

**Checks**
- SuperAdmin request for `EXPORT_EXCEL` returned the document.
- An OrgAdmin request was refused.
- An unknown process code was not found.
- Export To Excel itself was not changed.

The requirement text ended with a placeholder instead of a separate pasted document, so `ExportToExcel.md` records the Export To Excel behaviour that is in the application now, including both measurement options. Replacing that file updates the dialog without a code change.
