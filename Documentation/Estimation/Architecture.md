# Architecture

This is a three-part web application. The browser talks only to an Express API, and the API is the only process that talks to PostgreSQL.

| Part | What it does |
| --- | --- |
| Browser | Next.js pages. Sends JSON over HTTP and receives PDF and Excel files. |
| Express API | Port 4000. The only process that uses the database. |
| PostgreSQL | Neon. Reached through the API connection pool. |

Locally, `npm run dev` at the project root starts both processes together: Next.js on port 3000 and the API on port 4000. Hosting is split the same way: the frontend is meant for Vercel, the API for Render or Railway, and the database is Neon. Each page hardcodes its API address, so the same screens can point at the local API or the hosted one.

## Frontend

The UI is Next.js 14 with React 18 and MUI Joy. There is no separate frontend API layer. Three pages cover the product:

| Page | Role |
| --- | --- |
| `index.js` | Login: organisation code, then user name and password |
| `signup.js` | Individual self-signup |
| `home.js` | The whole application after login |

`home.js` is one large client page. A menu value switches among masters, estimation, reports, and administration. Smaller pieces live beside it: measurement panels, the civil-estimate import dialog, report and profile dialogs, and the Logic–Functionality viewer.

The signed-in user is stored in the browser under `werms_user`. Later requests send that user id. The browser does not hold a database connection. The one file it reads itself is a Civil Estimate `.mdb`, using `mdb-reader`, and it then posts the extracted rows to the API.

## Backend

The API is a single Express application. Most routes are in `backend/server.js`. A few areas are separate modules that register their own routes on the same app and the same database pool:

- login session tracking
- measurement groups
- Civil Estimate import
- Logic–Functionality markdown
- signup terms and approval email text

There is no token middleware on every route. Login checks the organisation and the user, then returns the user record. Privileged actions look that user up again in `MasterUser` and `MasterUserCategory`. The browser’s organisation id is not trusted for those checks. One open login session is recorded per user, with a heartbeat and logout.

Reports are built on the server. PDFKit produces the printed reports, ExcelJS produces Export To Excel, and the response is a file download. Signup mail, when configured, goes out through Resend. The estimate rates, leads, standard additions, and work materials are calculated in the API and written in SQL, not in the browser.

## Data

One PostgreSQL database holds everything. The pool reads `DB_STRING` or `DATABASE_URL` from `backend/.env`, uses SSL for Neon, and sets the session time zone to Asia/Kolkata on each connection. Schema fixes for newer columns run from the API at startup.

The records fall into three groups:

- **People.** Organisations, users, categories, and designations. Organisation 3 is the holding organisation for individual users.
- **Masters.** SSR regions, years, categories, items, units, materials, and rate-analysis components. NON SSR and NON DSR rows belong to a region and to the organisation or user that created them.
- **An estimate.** Project, work, and sub-work, then the abstract lines, measurements, leads, standard additions, and work materials that Generate Estimate fills in.

A work is the unit of an estimate. Its abstract lines point at master items. Measurements supply quantity. Generate Estimate then writes the work’s own rates and material lines without changing the master item rate.
