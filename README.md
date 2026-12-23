# Daily Entry Report (v117)

A modern React frontend for the Advpro **Faculty Daily Activity** application. It keeps the
existing workflow (menu structure, the Faculty Daily Activity Entry screen with its nine
activity tabs, and the Save / Clear / Edit / Delete / Exit buttons) and gives it a cleaner,
responsive interface.

All data lives in **MongoDB**, served by the **FastAPI backend** in `backend/`. The frontend has
no built-in or sample data: every screen reads and writes through the API.

## Quick start

Requires Node.js 20.19+, Python 3.11+ and a running MongoDB (local or Atlas).

**1. Backend**

```bash
cd backend
python -m venv .venv && source .venv/bin/activate   # Windows: .venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env        # Windows: copy .env.example .env
# edit .env: MONGODB_URI, JWT_SECRET and the SMTP_* email settings
uvicorn app.main:app --reload --port 8000
```

Run uvicorn from the `backend` folder and use `app.main:app` (the app is in `backend/app/main.py`).
`uvicorn main:app` fails with *Could not import module "main"*. To open it to other computers on
the network add `--host 0.0.0.0`.

**2. Frontend** (project root, a second terminal)

```bash
cp .env.example .env
npm install
npm run dev
```

Open http://localhost:5173.

**3. First use**

1. On the sign-in page click **Create the manager account**. The 6-digit code is emailed to the
   address you enter (real email through your SMTP server; nothing is shown on screen). The code
   expires after 10 minutes and allows 5 tries.
2. Sign in as the manager and add everything from the app: employees and faculty (**Employee**),
   courses and chapters (**Master › Course**), batches, registrations (students), assets, vendors
   and the other **Master** screens.
3. Employees sign in with the User ID and password the manager gave them.

On first start the backend only writes the dropdown option lists (`backend/app/seed_data.json`,
for example Class in, Session types, Colleges) and the default HR policy into MongoDB. Batch,
Advpro No and Register No dropdowns come from the Master screens, and the student list on
Students Mark Entry lists the students whose marks were saved earlier (Master › Registration was removed in v46).

Upgrading from an earlier version that created demo users and sample records? Start with an
empty database: `mongosh daily_entry_report --eval "db.dropDatabase()"`.

Other scripts:

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start the dev server with hot reload |
| `npm run build` | Production build into `dist/` |
| `npm run preview` | Serve the production build locally |

## Current configuration and rules (v74)

This section is the up-to-date summary. The version notes further down (v46 to v69) are the history of
how each rule came about; where they differ from this section, this section wins.

### How the application is put together

| Part | Where | Notes |
| --- | --- | --- |
| Frontend | project root (`src/`), React + Vite | All data goes through `src/services/api.js`; build with `npm run build` (output `dist/`) |
| Backend | `backend/app/` (FastAPI + PyMongo) | Start from `backend/`: `uvicorn app.main:app`; docs at `/docs` |
| Database | MongoDB (`MONGODB_URI`, `MONGODB_DB`) | Collections are created on first use; `db/create_database.mongodb.js` creates them with indexes |
| Hosting | Vercel (`vercel.json`) | One project, two services: `frontend` (Vite) and `backend` (`backend/`, entrypoint `app.main:app`); `/api/*` goes to the backend |
| Master lists | `backend/app/masters.json` and `src/config/masters.json` | The two files must stay identical (fields and validation of External Faculty, Vendors and the other master screens) |
| Dropdown lists | `backend/app/seed_data.json` and Master > Dropdown Values | Written to MongoDB on first start, then edited in the app |

Backend settings (`backend/.env`, see `backend/.env.example` for every line):

* `MONGODB_URI`, `MONGODB_DB`, `JWT_SECRET`, `JWT_EXPIRE_MINUTES`, `CORS_ORIGINS`.
* Email: `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_FROM`, `SMTP_STARTTLS`, `OTP_EXPIRE_MINUTES`, `UTC_OFFSET_MINUTES` (330 for India).
* `COURSE_REQUEST_EMAILS`, and `INCENTIVE_NOTIFY_EMAILS` (the two people who get an email when a faculty claims an incentive).
* WhatsApp (Pinbot): `WA_API_BASE`, `WA_API_KEY`, `WA_PHONE_NUMBER_ID`, `WA_NOTIFY_NUMBERS`, and one `WA_*_TEMPLATE_NAME` / `_LANG` / `_PARAMS` trio for each message: course request, issue alert, missing entries (inactive), birthday and anniversary. `WA_*_TEMPLATE_NAME` must be the template **name** (for example `birthday_wish`), never its numeric ID. `PARAMS` lists what goes into `{{1}}`, `{{2}}` ... in order; a template with no variables needs none. If WhatsApp reports "(#132000) number of params", the code sends again with the number of variables the template expects. Leave a name empty to turn that message off.
* Automatic jobs: `AUTO_INACTIVE_ENABLED`, `AUTO_INACTIVE_TIME`, `AUTO_INACTIVE_DAYS`, `AUTO_INACTIVE_WEEKLY_OFF` (6 = Sunday), `AUTO_INACTIVE_HOLIDAYS`, `AUTO_INACTIVE_START_DATE`, `CERT_FOLLOWUP_ENABLED`, `CERT_FOLLOWUP_TIME`, `CELEBRATION_REMINDER_DAYS`.

Frontend `.env`: `VITE_API_BASE_URL=/api`, `VITE_API_PROXY_TARGET=http://localhost:8000`.

Tests: the backend tests run on `mongomock`, for example
`CERT_FOLLOWUP_ENABLED=false python test_v66.py backend`.

### Roles and menus

Roles: Faculty, Lab Support, MIS, Digital Marketing, Admin, Marketing, HR and the Super Admin (key `MANAGER`).
Menus on the left follow that order. Roles and their menu access are edited in Master > Roles & Access (Super Admin).

* **MIS menu**: HR Policy, Employees, External Faculty (Add, Monthly Report, External Certifications), Course and
  Incentive (Incentive Amount, Faculty Referrals). Inactive Employees, Biometric, Dropdown Values and Attendance are
  not in the MIS menu (Admin and HR keep them).
* Only the Super Admin deletes records such as courses, batches, dropdown values and employees. MIS may also delete
  incentive rows and external certifications; HR cannot delete incentive rows.

### Daily Entry Submission (Attendance > Staff)

* The sheet is filled automatically from the daily entries only; biometric files are not used here, except for `A`.
  A day with an entry is **S**; a past working day without an entry is **#**.
* An entry made on a Sunday or an official holiday counts as **S** (the entry wins over **H**). **H** shows only on a
  holiday with no entry.
* **A** comes from the biometric file (an `A` on a day with no entry). A day with only times in the biometric file
  and no entry stays **#**.
* Codes: S, #, P (permission), X (declared Leave), W (declared Week off), H (holiday), C (casual leave), E (earned
  leave), A (absent), O (on duty at a college). S(L) was removed. `Add H` no longer asks for a confirmation.
* **Print** page: choose the month and the **Roles**, then Print, **Excel** or **PDF**. Excel and PDF are landscape A4,
  one page wide, as many pages down as needed ("Page 1 of N" in the footer; the code legend is in the footer).

### Time Sheet (Attendance > Staff)

* Only biometric data is used: letters A, O, H, C, E and # and the times. Each employee has four labelled rows
  (Bio In, Entry In, Entry Out, Bio Out) before day 1.
* A biometric `A` is also written to the Daily Entry Submission sheet. No biometric time and no letter: the cell stays
  empty (a day with an entry shows S there, otherwise #).
* A day **declared** by the employee on the entry form shows **W** (Week off) or **A** (Leave) in that date's cell when
  there is no entry and no biometric letter.
* Filter by **Roles** instead of employee name; Excel and PDF downloads follow the filter.

### Declaring Leave or Week off (entry form)

The Declare dropdown on the entry header saves **Leave** or **Week off** at once for that person and day (old
"Absent" values are read as Leave). Declared days are skipped by the missing-entry check.

### Week off balance (faculty dashboard and database)

* Sunday is the default holiday; Monday to Saturday are working days.
* **Every Sunday on which a faculty has an entry adds 1 week off** (even if that Sunday was declared H). A weekday declared H for all or Leave neither adds nor removes a week off. (v72: the earlier rule that needed a full
  Monday to Saturday week was removed.)
* **Every day declared as Week off subtracts 1.** Available = Sundays worked - Week offs declared.
  The figure is calculated in `backend/app/perks.py` (`week_off`) and shown as "Week off available" on the dashboard.
* The big Week off card was removed from the dashboard; only the stat card remains. Week off is never reset.

### Entry deadline and missing dates (v74)

* (v85) Auto inactive rule: a working day with no entry makes the login **Inactive after 72 hours**: a missed Dec 3 means
  inactive from the morning of **Dec 7** (the night of Dec 6). `backend/app/auto_inactive.py`, `GRACE_DAYS = 4`,
  `AUTO_INACTIVE_DAYS=1`. WhatsApp / email notices are sent as before.
* (v85) HR dashboard "Entry not completed" lists people whose missed day ended 38 hours ago (`PENDING_REMINDER_HOURS`,
  default 38) with a Send button for the WhatsApp reminder, or any date you pick.
* Sundays, holidays (Yearly Holidays / Add H) and days declared Leave / Week off are never counted as missing, on the
  dashboard, in the Monthly Report or by the inactive job.
* Faculty dashboard and **Monthly Report** show a notice listing the dates without an entry: "Not entered (deadline
  passed)" and "Incomplete, enter by 12 midnight of ..." (`missing_days()` in `routers/reports.py`; fields
  `missingInfo` of `/api/dashboard` and `/api/reports/monthly`). Today is never listed; yesterday is listed from the
  next morning.

### Screen sizes (v74)

Phones (360px) to 4K / theatre screens. Tailwind breakpoints `3xl` (1920px) and `4xl` (2560px) were added in
`src/index.css`; the root font size grows at 1920px (17.5px), 2560px (21px) and 3200px (26px), so every rem-based size
scales up on big monitors and projectors, and the page width limit in `AppLayout.jsx` grows to 1900 / 2200px.

### Mail, passwords and Super Admin (v75)

* **Incentive claim mail**: when a faculty clicks Claim, a short mail goes to every active Super Admin and MIS person
  (official email, else personal email in Employees), plus any `INCENTIVE_NOTIFY_EMAILS`.
* **Passwords**: every password box (login, change password, Super Admin setting an employee's password, reset) has an
  eye button: click to show, click again to hide (`components/ui/Input.jsx`).
* **Super Admin** does not enter reports: not listed in the employee / faculty pickers, the Working Hrs report or the
  Time Sheet, and has no entry menu.
* The Activity mix card was removed from the faculty dashboard.

### Students Mark Entry, course edit, table actions (v78)

* **Students Mark Entry** (Faculty menu): choose **Add by batch** (only the batches assigned to that faculty; the course
  fills from the batch) or **Add by student name** (choose the course), then exam type, **Total marks assigned** and one
  row for each student with **Marks gained** (or AB). Each saved record keeps student name, batch, course, exam, marks
  gained, total marks, percentage and who entered it (`student_marks_records`). Faculty see their own records; HR, MIS,
  Admin and Super Admin see all. The saved list can be filtered and downloaded as **Excel** or **PDF**.
* **Batch lists**: a faculty's Class entry and Mark entry offer only the batches assigned to that faculty (Master > Batch
  or Batch Import). Batches with no faculty are no longer offered to everyone.
* **Course edit**: Course ID and Course Name can both be changed. A new ID is applied to the chapters, batches, entries,
  mark records and Halfyearly targets of that course; an ID that already exists is refused.
* **Master tables**: Edit / Delete and the tick box are the last columns of each row, not the first.

### HR menu and Exam Types (v79)

* The **HR menu** now has every Admin page: Data Upload, Employees, Inactive Employees, Batch, Batch Import, External
  Faculty, Course, Biometric, Dropdown Values and Attendance. HR can use Data Upload, Batch (add / edit) and Batch Import
  like Admin (delete stays Super Admin only; MIS does not get these three).
* **Exam Type** of Students Mark Entry is a dropdown list in Dropdown Values ("Exam Type (Students Mark Entry)"). Admin,
  HR and the Super Admin add, rename and remove its values; other lists can still be removed only by the Super Admin.

### Faculty dashboard

* Cards: Total batches taken, Students trained, Self learning, Faculty development, Week off available, My batches,
  Incentive card (Earned, Claimed, Waiting, claim box) and "Students referred by you".
* **Performance time** is not on the dashboard any more; it is only in the Monthly Report.
  Performance = class + self learning + course preparation + faculty development (seminar, marketing and travelling
  are not counted).
* **Students referred by you**: the faculty enters name and phone. MIS verifies each one with the green tick; a
  verified student is shown to the faculty for 1 hour and then disappears. HR, Admin and the Super Admin can
  **Reset counts** (referred students, students trained, batches) from zero; a baseline is stored in
  `counter_baselines`.
* A birthday / wedding anniversary pop-up shows anywhere in the app for HR, Admin and the Super Admin
  `CELEBRATION_REMINDER_DAYS` days ahead.

### Incentive (MIS > Incentive)

* **Incentive Amount** (MIS, HR, Admin, Super Admin): one row for each faculty / lab support person and month.
  Fields: Faculty name, Month, **Total students**, **Total WoW Feedbacks**, No of referrals,
  **Students Upgrade to Next certifications**, **Exam completion (within 45 days)**, and **Green Batch**.
* Each counted field is `count x Amount each`; for WoW the row reads
  `Total WoW Feedbacks x Amount each + Extra amount = amount`. The old single "Amount" field was folded into
  the WoW extra amount (the stored legacy `amount` still counts in the total).
* **Fixed values** (MIS / Admin / Super Admin, on the Incentive Amount page): WoW each, WoW extra, Referral each, Next certification each, Exam each and Green Batch. A new incentive row starts from these values; every value can still be changed on the row. Green Batch stays as before.
* **Green Batch** opens only when Total students = Exam completion (and is not 0); it then starts at the fixed Green
  Batch value (set by MIS / Admin on the page, `settings` document `incentive`). Exam completion cannot be more than
  Total students.
* The form shows only **Total amount : value**. Main / Support faculty is no longer asked (old rows keep their value);
  both get their own amounts from MIS.
* **Total** = WoW lines + referrals x rate + next certifications x rate + exams x rate + legacy amount + Green Batch.
  Saved totals are the faculty's **Earned** figure.
* **Claims**: a faculty claims from the dashboard; MIS / Super Admin Approve or Reject (`incentive_claims`).
  Available = Earned - approved - waiting. The claim history table was removed from the dashboard.
* **Faculty Referrals** (MIS): lists the students referred; Verify (green tick) and Delete.

### Monthly Report (Faculty > Monthly Report)

Headline figures, day-by-day, by type, week and topic charts, daily and weekly summaries, calendar and activity
log, with **Excel**, **PDF** and **Print**. The report has Performance time and its parts. The "Sessions" table
(sessions per day) was removed in v71.

### External Faculty (MIS, HR, Admin, Super Admin)

* **Add External Faculty**: the fields in `masters.json`. Certification ID and Course name are no longer fields here.
  Birthday / anniversary WhatsApp wishes are sent with "Send wishes" using their own templates.
* **External Certifications** (collection `external_certifications`):
  * Add: choose the faculty and enter **how many certifications** (1 to 20). That many boxes appear, each with
    Certification ID, Certification Name, Certificate completed date and Expiry date (+ Status).
  * Status logic: empty = Current until the expiry date passes, then Non-current; or set it by hand. Provider and
    Notes were removed.
  * The list is grouped by **faculty name** with an **Open** button that lists that faculty's certifications, each with
    Edit and Delete (HR, MIS, Admin and Super Admin edit; MIS, Admin and Super Admin delete).
* **External Faculty Monthly Report** shows the classes taken, with the faculty status; no Certification ID / Course.

### Exports

Excel (ExcelJS) and PDF (jsPDF + AutoTable) downloads share `src/utils/export.js` and `src/components/ui/ExportMenu.jsx`
(Reports, Entry History, Master lists, Halfyearly, Monthly Report, Time Sheet). The Daily Entry Submission Print page
has its own one-page-wide builder in `AttendancePrint.jsx`.

### New collections since v59

`external_certifications`, `incentives` (rows per month), `incentive_claims`, `referrals`, `counter_baselines`,
`day_declarations` (Leave / Week off by date), `staff_attendance` (saved Daily Entry Submission marks), `holidays` (yearly holidays),
`biometric_days` and `biometric_months` (uploaded biometric data), `external_faculty_bank` and `settings` documents (`incentive`, biometric and batch import maps).

## Screens

| Legacy menu path | Route | What it does |
| --- | --- | --- |
| Login | `/login` | User ID + Password, validation and error states |
| (new) Dashboard | `/` | Today's entries, hours, month totals, pending/completed, days with no entry, last 7 days chart, activity mix, recent entries, quick actions |
| Faculty › Daily Activity › Entry | `/faculty/daily-activity/entry` | The main entry form (see below) |
| Faculty › Daily Activity › My Entries | `/faculty/daily-activity/history` | Search, date/activity/faculty/Center-Outstation filters, sorting, pagination, view/edit/delete, CSV export |
| Entry details | `/entries/:id` | Full entry, employee info, created/updated info; Back, Print, Edit, Delete |
| Faculty › Daily Activity › Print | `/faculty/daily-activity/print` | Daily Activity Report for a faculty and date range, A4 landscape, with **Download PDF** and **Download Excel**. Faculty and staff can print only their own report |
| Faculty › Students Mark Entry | `/faculty/students-mark-entry` | Load a batch and enter marks / absent, with Save, Clear, Exit |
| Faculty › Monthly Report | `/faculty/reports/monthly` | Activity report laid out like the September 2026 sample: headline figures, day-by-day, type, week and topic charts, daily and weekly summaries (Others in its own column), calendar view and activity log. **Download PDF** (print dialog, A4 landscape) and **Download Excel** (one sheet per section) |
| Master (Admin, Manager) | `/master`, `/master/<key>` | Batch, Batch Import, Employees, Course, MontlyStaffReport, Deleted Employees, Role Access (Manager), Biometric |
| Master › Employees | `/master/employees` | Admin and Manager add, edit, disable and delete employees (the manager account itself can only be changed by the manager) |
| HR_Report › HR Policy | `/hr-report/policy` | Policy text (HR edits) |
| Faculty › Monthly Working Hrs Report | `/faculty/reports/working-hours` | Hours per employee and faculty (HR, Admin, Manager): class, center, outstation, performance, Others, total |
| Employee (HR read-only) | `/master/employees` | HR sees every employee with hours and days this month and opens anyone's dashboard; only Admin and Manager can add, edit or delete |
| Dashboard person picker | `/?code=SAN` | HR, Admin and Manager pick a faculty member or employee and the dashboard shows that person's entries, hours and missing days, with a link to their monthly report. Faculty and staff only ever see their own figures (also enforced by the API) |
| Admin › Data Upload (Admin, Manager) | `/admin/data-upload` | Pick **Batch Master** or **Biometric** and upload the Excel file (.xlsx, .xls or .csv, any column order). Shows the last upload of each and a month-end reminder |
| Settings | `/settings` | Profile and entry defaults (saved on your user record). **Change password** shows only for Admin and Manager; everyone else sees "Passwords are changed by Admin only" |

On desktop, **Master, Faculty** and **HR_Report** open as a flyout menu to the right of the
sidebar, like the legacy menu (nested items such as Faculty › Daily Activity cascade further
right). On mobile they expand inline in the drawer. **Employee** opens Master › Employees.
The app uses a light palette: white sidebar and header on a light blue background.

The remaining legacy menu items keep their place in the sidebar. **Reports,
Marketing** and **Support Team** were greyed out for the FACULTY role in the old
application, so they appear locked. **Admin** now holds Data Upload (Admin and Manager only). **Master** (manager and admin) maintains courses and their chapter / session details. 
**Faculty › Others** opens the entry form on the Others tab. Others entries are not part of
activity performance, so every report and the print sheet list them in a separate section
with their own time total. **Exit** logs out
after a confirmation.

### Faculty Daily Activity Entry

* Header: **Faculty Name** (type to search) and **Activity Date**. Directly above the tabs, on one
  line: **Time From**, **Time To**, **Faculty in** (Center / College / OD) and **Worked Hours**.
* Before saving, an entry longer than **2 hours** asks "More than 2 hours … Are you sure?", and an
  **Others** entry longer than **1 hour** asks "Others more than 1 hour … Are you sure?". Yes saves it.
* **Time From / Time To** are typed by hand in 24-hour (railway) time, HH:MM: type `0930` or
  `1345` and the colon is added (a first digit above 2, like `9`, becomes `09`). No picker and no
  AM / PM. The first entry of a day starts at **09:00**; the next one starts at the Time To of the
  day's last entry (after a save, after Clear, and when the faculty or date changes).
  As soon as a full Time To at or before Time From is typed (or Time From is changed past Time
  To), a red warning shows under Time To and on Worked Hours, before Save. A time such as 25:70
  shows "Enter a 24-hour time, 00:00 to 23:59".
* Eight tabs: **Class, Seminar / Work Shop, Marketing Support, Course Preparation,
  Self Learning / Knowledge Sharing, Faculty Development, Travelling Time, Others**. DataBase
  Creation/Download is now a type inside Marketing Support (old DataBase entries still show).
  Each tab shows a badge with that day's entry count. The tabs share the full row: one row on
  laptops and larger screens, two rows on tablets, two per row on phones. The Software and System Fault sections
  were removed: new ones cannot be saved, but old ones still show in My Entries, reports and print.
* **Class**: **Course ID** first (left), then **Batch No** (Center) or **Class in** (College / OD,
  options include **Advantage Pro**), Chapter / Session No,
  **Day Order (1 to 20)**, **No of Students**, Today's Session Type (includes **LAB Creation** and **Coding**),
  **Daily test** and **Daily activity post** (Yes / No, for Center and College / OD), and Detail.
  With **College / OD** the College / OD block appears: College Name, Dept, Sec, Total Absent,
  **Total Present**, Total Absent (Present + Absent cannot be more than No of Students), YOP, **Faculty role** (Main Faculty / Assistance Faculty; Assistance asks for the **Main faculty name**) and four optional Yes / No questions: Videos shown, Guided exercise
  PPT shown, Menti quiz conducted, Task given. (The stored value is still `Outstation`, so older
  entries keep working; their Total Student and Daily test are shown in the new fields.)
* **Class › Batch No** lists only the batches assigned to the selected faculty (see Batch import
  below): open batches first, then batches completed in the last 12 months. Picking a batch fills
  Course ID when that course is in the course list. **Request new course** emails the Manager /
  Admin (`COURSE_REQUEST_EMAILS`) to add a missing course and, when WhatsApp is set up (see
  **WhatsApp course request message** below), sends them a WhatsApp template message at the same
  time. Both the mail and the message name the employee who sent the request.
* **YOP** (Seminar, Marketing, College / OD) is a dropdown of the current year and the next five
  (2026 to 2031 in 2026). A year saved earlier outside that range still shows on old entries.
* **Daily Activity Print** uses the same layout as the old software: ADVANTAGE PRO, "NAME (CODE)
  Daily Activity Report", Date, and the columns JobDate (01/Sep/26), Time From, Time To, Batch No,
  Paper Name (course name), S.No (chapter), S.Type (L / T), College Name, Dept, YOP, Topic and
  C.Type, with the code legend below (CL Class, GL Seminar Guest, IV Seminar Industrial Visit,
  CO Counseling, MK Marketing Support, CP Learn Preparation, SL Learn Self Preparation, DB DataBase,
  TR Travelling, OT Others, IN Internship, KS Knowledge Sharing, CA Class Attended, FD Faculty Development;
  SW Software and SF System Fault for old entries), plus a **Faculty Role** column (Main / Assistance and the main
  faculty name). Times are in 24-hour format. **Download PDF** (jsPDF, A4 landscape) and **Download Excel**
  (A4 landscape, fit to width) save the same sheet.
* **Course Preparation**: Course ID (+ **Request new course**, the same mail and WhatsApp request as
  Class), Material Type, Chapter / Session No, **Activity Quantity** (numbers only; was No of Pages), Details.
* **Self Learning / Knowledge Sharing**: Type (**Self Learning, Knowledge Sharing, Class Attended**;
  Class Attended also asks **Class taken by** (faculty) and **Online / Offline**), Course ID (no Add
  course here), Chapter / Session No, **Chap / Session Type**, **Material Type**, Details.
  * Self Learning and Class Attended: Chap / Session Type is **Theory** or **Lab**. Material Type
    then lists, for Theory: PPT, Book, PDF, Online Book, Google, AI; for Lab: Guided Exercise,
    Practical Exercise, Coding in VS Code, Cloud Lab. **Ctrl + A** adds a new material type to the
    chosen list.
  * Knowledge Sharing: Chap / Session Type uses the same list as Class › Today's Session Type
    (Ctrl + A adds to it), and **Trainee (who learned from me)** picks an employee.
* **Seminar / Work Shop**: Type (**Guest Lecture, IV / Work Shop, Internship**) and **Faculty role**
  (Main / Assistance, with the main faculty name). Internship asks the same course questions as
  Knowledge Sharing; the other types ask the college details. Remarks for all except Internship.
* **Marketing Support** types: TC calls, Mailers, SMS (**Total Msg**), **Lab Creation - Check**
  (was Label Printout: **College Name**, **Course ID**, **No of Students** (numbers only),
  **Utilization Check** Yes / No and **Fresh Lab / Repeat Lab Creation**, all required, plus Remarks), **DataBase Creation/Download** (College / Database Name, File Name, Total Records,
  Stored Place, Remarks; print code DB), Councelling (**Enq Form No** typed by hand, **Course Name**
  from the course list, Remarks) and Registration (**Register No** typed by hand, Remarks).
* **Travelling Time**: **From Place** and **To Place** are each a Home / Office / College toggle;
  College opens the college list (Ctrl + A adds a college). Then Mode of Travel, Purpose, Remarks.
* **Request new course** shows **Send mail & WhatsApp**: one click sends both.
* **Faculty Development**: Type (Meeting with HR, Meeting with Ranjit sir, Staff Meeting) and
  Remarks (required). Meetings count in worked hours and in activity performance.
* **Others**: headings include **Lunch Break** and **Tea Break**. Others (breaks included) count
  in worked hours but **not in activity performance**; reports show them in a separate Others
  column. Training Attended and Staff Meeting are not Others headings (meetings should be entered
  in Faculty Development). Break entries saved earlier under Faculty Development are moved to
  Others at the next backend start. There is no daily limit; over 1 hour asks to confirm. Old "Learning / Preparation" entries are moved to the right tab on the
  first start (see `backend/app/seed.py`, `migrate()`).
* **[CTRL + A]** on College Name / Dept / Course ID / **Mode of Travel** / Knowledge Sharing session type / Material Type opens "Add new"; any user can add a new value (it is saved to the shared list).
* Every dropdown is sorted A to Z. Search boxes (faculty, employees, courses, colleges...)
  list only the values that **start with** the typed letters.
* Buttons: **Save** (Ctrl + S), **Clear**, **Delete**, **Exit**. **Edit** is above the
  "Entries for the day" grid: select a row there, then click Edit. While editing, the form shows
  **Update** and **Cancel edit**; Clear is hidden (it only shows in entry mode).
* Validation: required fields, Time To after Time From, no future dates, numbers only where
  expected, Total Absent not above No of Students, and no overlapping time slots.

* "Advantage Pro" (Class in) and "LAB Creation" (Today's Session Type) are added to an existing
  database automatically at the next backend start.
* On phones, short fields sit two per row (Time From / Time To, Chapter / Chap Type, Day Order /
  No of Students, Daily test / Daily activity post...), with shorter labels so the boxes stay level.
* Screens fit phones (iPhone 375 to 430 px wide), tablets, laptops, desktops and large monitors
  (content widens to 1680 px on 2K / 4K screens). Date boxes no longer overflow on iPhone Safari.

* **Dashboard** no longer shows the "This month" performance card, "Worked hours, last 7 days" or "Today's activity". Performance time (all
  activities except Others) is in **Monthly Report** (Generate Report: KPI card and Excel) and in
  the Monthly Working Hrs Report.

### HR › Halfyearly Program Report

Page `/hr-report/halfyearly`, under the heading **HALFYEARLY PROGRAM REPORT**.

* **HR, Manager and Admin** pick the employee or faculty, the **Quarter** (H1 to H6), the **Starting
  Month** and **Ending Month** (start and end dates show under the fields), then:
  * **No of Target Certifications** (1, 2 or 3): that many name fields, each picked from the course list;
  * **No of Delivery Ready Courses** (1, 2 or 3): that many name fields from the course list.
  **Request new course** (the same mail and WhatsApp request as the entry form) is next to the first name field.
  (The Period field, 6 Months / Quarter, was removed in v41, also from saved rows.)
* **Only HR, Manager and Admin record the status**, on each line of the report: Achieved? (Yes asks the
  date of completion and the certification code) for every target, and Delivery Ready? for every
  delivery ready course, then Save. Edit keeps the status of certifications that stay in the list.
* **Faculty and staff see their own rows read-only** (no Save). Export downloads a CSV with one line per certification.
* **Dashboard**: at the top, **Assigned certifications, current quarter** shows only the rows whose
  months include today. Each target certification and each delivery ready course is its own box, all
  in one row the same size as the stat cards below (4 per row on wide screens, 2 on tablets, 1 on
  phones): green when finished (achieved / delivery ready), amber while not finished, with
  "1 of 2 finished" counts above the row.
* Rows saved before v40 (one certification) are shown as one target certification.
* For an HR login, create the user in Master › Employees with role **HR** (8+ character password).

### Roles

| | Manager | Admin | HR | Faculty / Staff |
|---|---|---|---|---|
| Batches, Batch Import, Biometric, masters, courses | yes | yes (while access is given) | no | no |
| Employees: add, edit, disable, delete | yes | yes (while access is given) | view | no |
| Assign certifications and record their status | yes | yes | yes | read own |
| All faculty entries, Monthly Report, Monthly Working Hrs (consolidated) Report | yes | yes | yes, read-only | own |
| Add / change daily entries | anyone's | anyone's | own only | own only |

**Admin access**: in Master › Employees the Manager has a shield button on each Admin row to
**Remove Admin access** (confirm "OK, remove") or **Give Admin access** back. Without it the Admin
works like a normal employee (own entries and reports) and sees a note on the dashboard; their next
request already uses the new access. Only the Manager can change it (`PUT /api/users/{userId}/admin-access`).

### WhatsApp course request message

When a course request is sent, the backend also sends a WhatsApp **template** message through
Pinbot (`backend/app/whatsapp.py`). Set in `backend/.env` (and in Vercel / the server environment):

```
WA_API_BASE=https://partnersv1.pinbot.ai/v3
WA_API_KEY=...            # Pinbot API key
WA_PHONE_NUMBER_ID=...    # your WhatsApp business phone number id in Pinbot
WA_TEMPLATE_ID=...        # id of the approved template
WA_TEMPLATE_NAME=course_request
WA_TEMPLATE_LANG=en
WA_NOTIFY_NUMBERS=919876543210,9812345678   # Manager and Admin; a 10-digit number gets 91 added
WA_TEMPLATE_PARAMS=employee,code,course,courseId,remarks   # what fills {{1}}, {{2}} ... in order
```

The default `WA_TEMPLATE_PARAMS` fills a **Utility** template with five body variables, for example:

```
New course request from {{1}} ({{2}}).
Course: {{3}}
Suggested Course ID: {{4}}
Remarks: {{5}}
Please add it to the course list.
```

`WA_TEMPLATE_PARAMS` must list exactly as many values as the approved template has variables, in
the template's order, or WhatsApp refuses the message with error #132000 ("Number of parameters does
not match"). Names you can use: `employee` (name), `code` (employee code), `employeeCode` (name and
code together), `course`, `courseId`, `remarks`, `date` and `email`. An empty value is sent as "-". If WhatsApp is not set up, or Pinbot refuses the message, the
mail is still sent and the error is saved on the request (`whatsapp.errors`). The request body
follows the Meta Cloud API template format; check it against your Pinbot account before going live.

### Batches (Master › Batches)

Adding or editing a batch by hand asks **Mode** (Center / At College) and **Online / Offline**.
Existing batches are converted at the next backend start: Online becomes Center + Online,
Outstation becomes At College + Offline. Batches from the Batch Master upload are Center + Offline.

### Passwords

Only **Admin** (and the Manager account) can change passwords: their own under Settings, and any
employee's under Master › Employees (Edit › New password). Faculty, staff and HR cannot change a
password; `POST /api/auth/change-password` returns 403 for them.

### Admin › Data Upload

Admin and Manager choose **Batch Master** or **Biometric** in the dropdown and upload the Excel
file (`.xlsx`, `.xls` or `.csv`; the columns can be in any order). Batch Master saves each batch
for its employee (matched by name and short name); Biometric saves Time In / Time Out per employee
per day, which the monthly report compares with the entries. Uploading a month again replaces those
days. Choose the file, then click **Save**: the backend reads it and updates the database. The same Choose file / Save is on Master › Batch Import and Master › Biometric.
From the day before the last day of the month (and in the first 5 days of the next month if it was
missed), the Dashboard and this page remind Admin / Manager until each file is uploaded.
`.xls` files need `xlrd` (in `backend/requirements.txt`).

### Biometric time in / out (Master › Biometric)

* Admin / Manager click **Choose file**, pick the device export from this computer (`.xlsx`,
  `.xls` or `.csv`; `.txt` / `.tsv` / `.dat` logs also work), and click **Save records**. The
  backend reads it and saves the records. There is no folder path.
  Accepted layouts, columns in any order: one row per punch (Emp Code / Name / Date + Time, or
  one Date Time column), one row per day with In Time / Out Time columns, or a headerless
  ZKTeco attendance log. The first punch of a day is Time In, the last is Time Out. Results are
  stored in `biometric_days`; saving a day again replaces it.
* People are matched by employee code, login ID or name. Anyone not matched is listed with a
  picker to link the device user to an employee; their saved days move to that employee and the
  link is reused for every later upload.
* The **Monthly Report** has a "Biometric time in / out vs entries" section (and a
  Biometric sheet in the Excel download): Bio In vs first entry start, Bio Out vs last entry
  end, biometric hours vs entered hours, and a status per day (Present, Missing out punch,
  No entries, No biometric). There is no tolerance (removed in v52): the differences are shown
  as they are. See v52 below for the month and year chosen on upload.

### Batch import (Master › Batch Import)

* Admin / Manager click **Choose file**, pick the **BatchMaster** Excel file from this computer
  (`.xlsx`, `.xls` or `.csv`; in Access, export the BatchMaster table to Excel first), and click
  **Save batches**. The backend reads it and saves the batches in one bulk write, so even a few
  thousand batches save in seconds. There is no folder path, `.env` path or automatic monthly import.
* Columns used (any order): BatchNo, FacultyAlloted (faculty short name), Course,
  BatchStartDate, BatchEndDate, ActualEndDate, BatchTimeIn, BatchTimeOut, ClassType, TotalHrs,
  CourseType, Status.
* **Assigning to faculty**: each FacultyAlloted short name is matched to the employee **code**
  (BAL → BALA SHANMUGAM.M (BAL), ARI → ARISH.P (ARI)), then login ID, then name. Give every
  faculty in **Employee** the same code as their short name and the batches are assigned
  automatically. Short names that match nobody are listed on the page; link each once to an
  employee: that short name's batches are assigned at once and the link is remembered for every
  later upload. A batch taught by two faculty (same batch number, course and start date) is
  assigned to both (Faculty + Other Faculty).
* Batches are saved in **Master › Batch** (`master_batches`), showing Faculty and Short Name, and
  each faculty sees their batches in the Class tab. Saving a new file updates the same batches;
  nothing is deleted. Status: `C`, an ActualEndDate, or an end date older than 60 days →
  Completed; `B` → Break; a future start → Planned; otherwise Running. A batch number reused for a
  different batch is saved with `-2`.
* The page shows the last upload (file, who, rows, batches, assigned, status counts), short
  names not matched, and course codes not yet in **Master › Course**.

### Course (Master › Course and "Add course" on the Learning tab)

* A course saves only **Course ID** and **Course Name**; each chapter saves only **Chapter No** and
  **Chapter Name** (no type, details or remarks). Older price fields and chapter type / details are
  removed from a course or chapter the next time it is saved; an old chapter's details show as its name.
* Course ID can be any letters, digits or symbols (for example `ADCH&N`, `C/C++`), up to 40 characters,
  saved in capitals. The chapter lists in the entry form show "1 · Chapter Name".

### Request Batch No (Class tab)

* Next to **Batch No** in the Class entry, **Request Batch No** opens a short form: Course ID
  (filled from the entry), batch start date, batch time, number of students and remarks (all but the
  course optional). Sending it emails the same addresses as course requests (`COURSE_REQUEST_EMAILS`,
  otherwise every active Manager / Admin) and sends the same WhatsApp template, with the sender's name.
* Manager / Admin see pending requests at the top of **Master › Course** and mark them **Done** after
  creating the batch (Master › Batch or Batch Import) or **Dismiss** them. Saved in `batch_requests`;
  `POST/GET /api/batch-requests`, `PATCH /api/batch-requests/{id}`.

### v63: HR Policy PDF

* **HR › HR Policy**: HR, Admin and the Super Admin click **Upload policy PDF**. The PDF is saved in the database
  (`hr_policy_files`, in 2 MB parts because Vercel takes about 4.5 MB per request) and every signed-in user sees it
  page by page, top to bottom, exactly as in the file (drawn with pdf.js; nothing retyped). **Upload new PDF**
  replaces it, **Remove PDF** brings back the typed policy text, **Download PDF** saves the file.
* New npm package `pdfjs-dist` (run `npm install`). `POST /api/hr/policy/pdf`, `PUT /api/hr/policy/pdf/{id}/{n}`,
  `POST /api/hr/policy/pdf/{id}/finish`, `GET /api/hr/policy/pdf/{id}/{n}`, `DELETE /api/hr/policy/pdf`.

### v62: Incentive Amount (MIS), Certification Name, delete tick boxes

* **MIS › Incentive › Incentive Amount** (MIS, HR, Admin, Super Admin): for a month, one row per faculty or lab
  support person: No of students, No of referrals, No of goto next certifications, Exam completed before 45 days,
  Amount and **Green Batch**. Green Batch opens only when No of students = Exam completed before 45 days (at least
  1); it starts at the **Green Batch fixed value** set at the top of the page (MIS / Admin / Super Admin).
  Otherwise only the Amount can be changed (the server checks it too). Total = Amount + Green Batch. Delete: MIS,
  Admin, Super Admin. Saved in `incentives`; `GET/POST /api/incentives`, `PUT/DELETE /api/incentives/{id}`,
  `GET/PUT /api/incentives/settings`.
* External Faculty: **Course Name** is shown as **Certification Name** (stored field `courseName` unchanged).
* The tick boxes (Select all / Delete selected) are only on Batch (records from the batch Excel file).
* The MIS menu no longer shows Data Upload, Batch and Batch Import.

### v61: Yearly holidays in Attendance, Admin-only batch pages, Week off / Incentive cards

* **Yearly holidays** moved into Attendance › Daily Entry Submission: the green "Yearly holidays" box on the right
  of Add H opens the Excel import (Date DD/MM/YYYY, Festival name) and the year's list with Revoke. The old
  Admin › Yearly Holidays address opens Daily Entry Submission.
* **Data Upload, Batch and Batch Import** are for Admin and the Super Admin only (menus and server). HR / MIS can
  still view the batch list read-only.
* **Faculty dashboard**: Week off card (taken and absent this month from the Declare dropdown; remaining "–"
  until the week off rule is added) and Incentive card (Claim incentive form and claims with Pending / Approved /
  Rejected / Paid). Screen only: the claim Submit opens when the incentive rules are added.

### v60: employees, inactive login, MIS role, Halfyearly, External Faculty, daily entry

* **Add Employee.** No User ID or password on the form: the Super Admin gives the login with the key button
  (Login) in Master › Employees; until then the employee cannot sign in. The old letter code is now
  **Short Name** (2 to 5 letters); **Employee ID** is a new number field. Phone (WhatsApp), Personal email
  (required) and Official email (optional). Branch takes any place name. Grade, Department and Designation are
  removed from the form and the database (migration on start). Every name dropdown shows
  `NAME (SHORT NAME · EMPLOYEE ID)` and searches by name, short name or employee ID.
* **Inactive instead of delete.** Delete makes the employee Inactive (cannot sign in; names still show in every
  report). Admin › Inactive Employees lists them with Make active. Employees deleted before v60 stay under
  "Deleted before v60" for the Super Admin.
* **Automatic Inactive (Python, no cron needed).** Roles are ticked by the Super Admin (Master › Employees ›
  Missing entries; never Super Admin, Admin, HR or MIS). No entry on the last 3 working days: on the 4th morning
  (after `AUTO_INACTIVE_TIME`) the first request to the API starts the check; the employee gets the WhatsApp
  template `WA_INACTIVE_TEMPLATE_NAME` and an email to the personal and official mail, then is made Inactive.
  Days declared Absent / Week off, holidays and weekly offs do not count.
  * Sample WhatsApp template (variables name, days):
    `Dear {{1}}, no daily entry was submitted in the Daily Entry Report on {{2}}. As per the office rule your login is made inactive today. Please contact HR to make it active again. - Advantage Pro`
  * Email (subject "Daily entry not submitted: your login is made inactive"):
    ```
    Dear {name},

    Our records show that no daily entry was submitted in the Daily Entry Report for {count} working days in a row: {days}.

    As per the office rule, your login is made inactive from today ({date}). Your entries and records are kept.

    Please contact HR or your Admin to make your login active again, and submit the pending daily entries.

    Regards,
    HR Team
    Vectra Technosoft Pvt. Ltd. - Advantage Pro
    ```
* **MIS role.** Everything HR has except the Halfyearly Program Report (and its mails). Attendance (Daily Entry
  Submission, Print, Time Sheet) is now inside the Admin and HR menus, not its own menu.
* **Halfyearly Program Report.** Joining Date (also saved on the employee); **Half-yearly** (was Quarter);
  **Commitment period** Start / End (End fills 6 months later). Certification search matches any part of the
  name. The certification status is recorded in the saved rows (pick the faculty, then Completed / Date /
  **Certification ID** / **Expiry Date**, Save; Edit and Delete in the row). Completed values: Yes / No / Fail /
  No-Deferred, changeable in Dropdown Values › certificationResults (Yes is fixed). The Required column is
  removed. **Mail to faculty** opens the mails page: Deferred Report, Certification Completed (Check
  completed / not completed) and HR's own **Performance mail** (HR and Super Admin only; each HR keeps their own
  template; sent to the official and personal email).
* **External Faculty** (HR, MIS, Admin, Super Admin) has three pages: Add External Faculty, External Faculty
  Monthly Report and External Certifications.
  * The list shows the name with **Open** (all details, certifications, Send wishes, **Bank details**). Edit /
    Delete are in the last column; Delete is for the Super Admin and Admin.
  * New optional fields: Certification ID, Course Name, Address, Pincode (6 digits), Landmark.
  * Bank details (bank name, account no, holder name, branch, IFSC, PAN, Aadhaar; all optional) are kept in
    `external_faculty_bank`, apart from the faculty record; HR, Admin and Super Admin only (not MIS).
  * External certifications (`external_certifications`): Current / Non-current (empty = Current until the expiry).
  * Monthly report: Name filter, Year, Q1 (Jan–Mar) to Q4 (Oct–Dec) toggles (none = whole year), Batches only or
    Whole record (with certifications). Columns: name, batch name, start, end, course name, course ID. CSV / Print.
* **Daily entry.** Optional **Declare** (Absent / Week off) next to the date: Daily Entry Submission shows A / W.
  **Faculty in**: Center / College (was College / OD) / Corporate / Work from home; the working hours report has a
  column for each. Course Preparation has **Stored location** (starts with `\\192.168.0.129\`, add the folder or
  type any path), shown in the reports; the Chapter / Session details box is half width. Material Type has
  "Technical write off".
* **Database.** `db/create_database.mongodb.js` creates every collection and index the app uses
  (`mongosh "<MONGODB_URI>" db/create_database.mongodb.js`). `cd backend && python -m app.cleanup_removed` lists
  the unused collections (leave_requests, master_assets, master_attendance, master_oldRegistrations, ...) and
  old fields; add `--yes` to delete them (take a mongodump first).

### Birthdays, Yearly Holidays, Daily Entry Submission, Certification Status (v59)

* **External faculty birthdays and anniversaries.**
  * Master › External Faculty has two optional dates: Date of Birth (`dob`) and Anniversary Date (`anniversary`).
  * HR, Admin and Super Admin see a pop-up on the dashboard from 10 days before (`CELEBRATION_REMINDER_DAYS`).
  * Snooze brings it back in the next session (09:00 or 16:00, local time), every day up to the date. Dismiss
    hides it for that faculty and year. This is per user, stored in `celebration_seen`.
  * On the day itself the External Faculty list shows "Send birthday wishes" / "Send anniversary wishes". It
    sends the WhatsApp template `WA_BIRTHDAY_TEMPLATE_*` / `WA_ANNIVERSARY_TEMPLATE_*` to the faculty's phone,
    once per year (`celebration_sent`). Params: name, date, years, phone.
  * API: `GET /api/celebrations/reminders`, `POST /api/celebrations/reminders/{snooze|dismiss}`,
    `GET /api/celebrations/today`, `POST /api/celebrations/send`.
* **Admin › Yearly Holidays.**
  * Import an Excel / CSV file with Date (DD/MM/YYYY) and Festival name (headings found anywhere in the first
    20 rows, else the first two columns): `POST /api/attendance/holidays/import?name=`.
  * The dates go into `holidays`, so they show as H for everyone in Daily Entry Submission, its Print, the Time
    Sheet and the monthly report. A file on Vercel can be up to about 4 MB.
* **Daily Entry Submission.**
  * Biometric letters C, E and A show as X, H as H and W as W. The monthly comparison shows E / A / "Week off (W)".
  * A past working day (not Sunday, from the day the employee was added) with no daily entry shows #.
  * Excel download of the sheet. The Undo button is gone.
  * Holiday columns are green. HR / Admin can revoke a holiday with its close button (was Super Admin only).
  * Adding H on a date when someone has daily entries is refused with 409 and their names, then the page
    asks and sends `force: true`.
  * A Roles filter shows only the users of the chosen role (`roles` in `GET /api/attendance/staff`).
* **HR › Certification Status** lists each employee once with an Open button. Open shows only that person's
  certifications in a pop-up, to save the status, edit or delete.

### Halfyearly: HR delete and edit, Carried forward fixed (v58)

* HR and Admin can now delete halfyearly rows (before, only the Super Admin could), on Halfyearly Program Report
  and on Certification Status. Certification Status also has an Edit button, which opens the row in Halfyearly
  Program Report.
* "Carried forward" under the quarter now shows only while the row really holds a carried certification.
  Before, a row made by the carry over kept the label even after HR changed its certifications.
* A certification marked Completed Yes in its own quarter after it was carried forward stops being carried.
  Its untouched copy is removed from the next quarter(s), and a next-quarter row that only held carried copies
  is deleted. This also cleans up rows saved earlier, the next time the list is opened.
* Carry over bug fixed: when two ended quarters of the same employee were carried in one run, the second one
  overwrote the certifications the first one had just carried into it.

### Batch auto Completed at the end date and end time (v57)

* A batch now becomes Completed only once its **end date and its class end time** have passed (local time).
  For example, a batch with end date 21/11/2026 and Timing 10:00 to 12:00 turns Completed at 12:00 on 21/11/2026.
* A batch with no readable Timing turns Completed when its end date is over, from the next day.
* As before, this happens once per batch (`autoCompletedAt`), Admin can still change the status, and changing
  the end date lets it complete again. `updatedBy` reads "System (end date and time reached)".
* This release also includes the v56 change (Staff role removed).

### Staff role removed (v56)

* The Staff role is gone from Roles & Access, the Employees Role list and the backend. The built-in roles are now
  Admin, HR and Faculty.
* On the next backend start, a one-time migration (`2026-11-remove-staff-role`) changes every employee with role
  Staff to Faculty (deleted employees too) and deletes the Staff document from `roles`.
* Former Staff employees now follow the Faculty rules, including being made Inactive automatically when they
  miss daily entries.
* A new role starts with Faculty's menus. An Admin whose access was removed works with the Faculty column.

### Dates, times, dropdowns, batch status, one login per user (v55)

* **Dates are DD/MM/YYYY everywhere** (screens, prints, Excel exports, emails, WhatsApp). The date box
  (`DatePicker`) shows DD/MM/YYYY on every computer: type the digits (20112026 or 20/11/2026) or pick a
  date with the calendar button. The value sent to the API and saved in MongoDB stays `YYYY-MM-DD`.
  Note: the issue WhatsApp `{{4}}` (date) is now sent as e.g. `20/11/2026`.
* **Times are 24-hour (HH:MM)** when typed (`TimeField` / `TimePicker`), shown and saved.
* **Dropdowns:** "Select …" is shown only as the empty first text and can no longer be picked as a value.
  Placeholders that mean something ("All employees", "All statuses") still can be picked.
* **Batch Mode and Status are editable lists** in Dropdown Values: `batchModes` (Center, At College,
  At Home) and `batchStatuses` (Planned, Running, Break, Completed). Both are added automatically on
  startup. Admin and Super Admin can add values. The four core statuses cannot be removed.
* **Batches complete themselves:** when a batch's end date is today or earlier, its status becomes
  Completed (`autoCompletedAt` is set, `updatedBy` = "System (end date reached)"). This happens only once, so
  Admin can still change the status afterwards. If the end date is changed, the batch can complete again.
* **External faculty** are shown by name only (no phone) in the batch form.
* **Time Sheet:** each day cell shows 4 times one below another: Bio In, Entry Start, Entry End, Bio Out.
* **External Faculty › Generate report:** `GET /api/masters/externalFaculty/report?month=YYYY-MM&status=`.
  It lists the batches of each external faculty that run in that month, filtered by batch status, with
  Excel export and Print.
* **Halfyearly:** new "Required" column (Cleared / Not cleared, saved as `cleared` on each target).
  Delivery Ready courses are now optional.
* **One login per user:** each sign-in saves a new `users.sessionId`, and the token carries it as `sid`.
  A request with an older token gets 401 "signed in on another device", so the first device is signed
  out (it checks every minute and on its next request). Tokens issued before v55 have no `sid`, so
  everyone must sign in again once after this is deployed.

### Issue alert: its own WhatsApp template and a cleaner email (v54)

The issue alert (entry saved with "Issue faced? Yes") was sent on WhatsApp with the course request template,
whose text is fixed by WhatsApp, so it read "New course request from …". Now:

* **Email**: subject "Issue faced by NAME at PLACE: ISSUE (N min)", and a plain "Label: value" body
  (faculty, place, activity and date, course / batch, issue, time lost, details, entry no, managing person).
* **WhatsApp**: its own approved template. Create a **Utility** template in Pinbot, for example `issue_alert`:

  ```
  Dear Sir / Madam,

  An issue was reported in the Daily Entry Report.

  Faculty name: {{1}}
  Employee code: {{2}}
  Place of the class: {{3}}
  Date of the entry: {{4}}
  Type of issue: {{5}}
  Time lost in minutes: {{6}}
  Details given by the faculty: {{7}}

  Please check and take the necessary action.

  Regards,
  Advantage Pro
  ```

  (Meta refuses a short text with many variables: "too many variables for its length".)
  Samples for approval: SANJAY, JAY, Loyola College, 20 Nov 2026, Internet / network problem, 60,
  Projector not working during class.

  then in backend/.env (Vercel: Environment Variables):

  ```
  WA_ISSUE_TEMPLATE_NAME=issue_alert
  WA_ISSUE_TEMPLATE_LANG=en
  WA_ISSUE_TEMPLATE_PARAMS=faculty,code,place,date,issueType,minutes,details
  ```

  Names for the params: faculty, code, place, activity, date, time, course, issueType, minutes, details,
  entryId; as many as the template has variables. Until `WA_ISSUE_TEMPLATE_NAME` is set, no WhatsApp is sent
  for issues (the email still goes; the entry's issueAlert notes why). Course requests keep `WA_TEMPLATE_NAME`.

### Daily Entry Submission: automatic marks, H / C from the biometric file, Add H (v54)

* **Attendance Entry is renamed Daily Entry Submission** (menu, page, sheet title "DAILY ENTRY SUBMISSION -
  month", print title "DAILY ENTRY SUBMISSION REPORT STATUS - month").
* **The sheet fills itself.** For each employee and day, unless HR / Admin saved a mark by hand (that always
  wins), in this order:
  1. **H** on a date added with **Add H for all** (every employee),
  2. **H** or **C** written in that day's cell of the biometric time in / time out file,
  3. **S** when the employee has daily entries that day, **S(L)** when the biometric Time In is later than
     the start time of the first entry (late),
  4. **#** when the biometric file has a Time In that day but there is no daily entry.

  Automatic marks show light and italic; pressing a key saves your own mark, Backspace takes your mark back
  (the automatic one shows again). Print counts the marks as shown (S, S(L), #, P, X, H, C).
* **Biometric file**: a day cell with only `H` or `C` (any case) is saved for that employee and day
  (`biometric_days.mark`, no times).
* **Add H for all** (above the sheet): choose a date (and an optional name); it becomes H for everyone in
  Daily Entry Submission, its Print and the Monthly Report. The month's holidays are listed; only the Super
  Admin can remove one. Stored in `holidays` (`_id` = date). API: `GET /api/attendance/holidays?month=`,
  `POST /api/attendance/holidays {date, name}`, `DELETE /api/attendance/holidays/{date}` (Super Admin).
* **Monthly Report** (biometric section): days with H (holiday or file) show "Holiday (H)", days with C show
  "C"; a new card counts them.
* **Time Sheet**: next to the entry times of each day (first start / last end), the biometric **Punch** Time In
  / Time Out (or H / C) in blue, in the same cell; totals: days, entry hours, punch hours.

### Attendance › Staff: Attendance Entry, Print and Time Sheet (v53)

A new **Attendance** menu (HR, Admin and Super Admin) with **Staff** › Attendance Entry, Print and Time Sheet,
opened by hover like the other menus.

* **Attendance Entry** (`/attendance/staff/entry`): choose the month; the sheet has EMPLOYEE NAME and the days
  1 … 28/29/30/31 of that month as headings (Sundays shaded), a row per active employee (not the Super Admin).
  Click a day and press one key, or pick from the cell's dropdown:

  | Key | Code | Meaning |
  |---|---|---|
  | S | S | Report Submitted |
  | L | S(L) | Report Submitted, Late to office |
  | N or # | # | Report Not Submitted |
  | P | P | Permission Taken |
  | X | X | Leave |
  | W | W | Week off |
  | H | H | Official Holiday |

  The cursor moves to the next day after a key; arrow keys move, Enter goes down, Backspace / Delete / Space
  clears. **Save** stores only the changed cells (the button shows how many); **Undo changes** goes back.
  Stored in `staff_attendance`, one document per employee per month: `{_id: "CODE|YYYY-MM", code, name,
  month, days: {"1": "S", ...}, updatedBy, updatedAt}`.
* **Print** (`/attendance/staff/print`): the same sheet read-only with the legend and a count of S, S(L), #, P,
  X and H per employee; **Print** prints it A4 landscape.
* **Time Sheet** (`/attendance/staff/time-sheet`): built from the daily entries. For each employee and day, the
  start time of the first entry of the day (top) and the end time of the last entry (bottom), with the days
  worked and total hours. Search by name, view and **Print**.
* API (HR, Admin, Super Admin): `GET /api/attendance/staff?month=YYYY-MM`,
  `PUT /api/attendance/staff/{month}` `{marks: [{code, day, mark}]}` (empty mark clears),
  `GET /api/attendance/timesheet?month=YYYY-MM`.

### Batch, sidebar, biometric month, HR mails and halfyearly dates (v52)

* **Batch create**: the Class Type, Total Hours and Course Type fields are removed (form, table and Batch
  Import). Old batches keep the values in the database, they are just not shown or asked.
* **Not matched lists** (Master › Biometric "Device users not matched" and Master › Batch Import "Faculty
  short names not matched"): each row has a **Remove** button. Removed names are saved
  (`settings.biometric.ignored` / `settings.batchImport.dismissed`) and not listed again on later uploads;
  a removed device user's unmatched days are deleted. After linking a name to an employee, it shows under
  "Linked to an employee" with a **Dismiss** button. API: `POST /api/biometric/dismiss {deviceKey}`,
  `POST /api/batch-import/dismiss {shortName}`.
* **Deleted Employees** is no longer in the HR menu at all; it is only in the Admin and Master menus for the
  Super Admin (the page and API were already Super Admin only).
* **Sidebar**: hovering a section (Master, Faculty, Admin, HR ...) opens its options, the same for every
  section; it closes shortly after the pointer leaves. Only one section is blue: the open one while a menu
  is open, otherwise the section the page was picked from. Pages that are in several menus (Employees,
  Batch, Course ...) no longer turn Master, Admin and HR blue together.
* **Biometric file** (Master › Biometric and Admin › Data Upload): first row `Employee Name` and the days
  `1 2 3 … 31`, the time in / time out under each day, last rows `No.of Records 20` and
  `No of Holidays : 6`. The file has no month, so after **Choose file** the Admin picks the **Month** and
  **Year** (required), then **Save**. Day numbers use that month; dates of another month are skipped.
  Time In / Time Out per employee per day go to `biometric_days` (for the monthly report); the no of
  records and no of holidays go to `biometric_months` (`_id` = `YYYY-MM`, with file, people, days, who
  and when). `GET /api/biometric/months` lists them. The tolerance field, `PUT /api/biometric/settings`
  and the Matched / Difference logic are removed.
* **HR › Certification Status emails**: no mail id inputs any more. The **HR mail** is the email of the HR
  user in Employees (the HR who clicks Send; if the sender is not HR, the first active HR user with an
  email). The **Super Admin mail** (CC) is the email of the Super Admin's record. Emails are sent from the
  HR mail (From and Reply-To) with the Super Admin in CC, using the same editable templates. Without an
  HR email, Send stops with "No HR mail". `PUT /api/hr/halfyearly/followup` is removed.
  Note: the SMTP account still signs in as `SMTP_FROM`. Gmail / Outlook show the HR address as From only
  when it is a verified "Send mail as" alias of that account; otherwise they show `SMTP_FROM` and replies
  still go to HR (Reply-To).
* **HR › Halfyearly Program Report**:
  * Starting Date and Ending Date are full date pickers (day, month, year). Picking the starting date
    fills the ending date 6 months later (1 Jan → 30 Jun, 15 Jan → 14 Jul); it can be changed. The dates
    are saved as `startDate` / `endDate`; `startMonth` / `endMonth` are still saved from them for the
    quarter logic (carry over, running quarter). Rows saved before v52 show their whole months.
  * While HR fills the form, the row shows live at the top of the list below ("Not saved yet"), above the
    saved rows of the employee picked. When editing, the row being edited shows the changes live.
  * The employee filter dropdown above the list is removed; the list follows the employee in the form
    (all rows when none is picked).

### Super Admin, HR menu, certification status and dashboards (v50)

- **Super Admin:** the Manager role is shown as *Super Admin* everywhere. The stored role key stays `MANAGER`, so
  existing logins and data need no change. There is still only one Super Admin account.
- **Delete is for the Super Admin only.** Admin and HR can view, add and edit, but cannot delete courses, chapters,
  batches, master records, halfyearly rows or employees, and cannot remove dropdown values (they may add and
  rename them). The server refuses with "Only the Super Admin can delete records." The Delete buttons are hidden for them.
- **Employees:** HR and Admin view, add and edit employees (no Delete). **Deleted Employees** (view and Restore)
  is for the Super Admin only.
- **HR menu** also has the Admin pages for the HR and Admin roles: Data Upload, Employees, Batch, Batch Import,
  Course, Biometric and Dropdown Values (Deleted Employees for the Super Admin only), plus **Certification Status**.
- **Course page:** *View all courses* lists every course with Chapters and Edit (Delete for the Super Admin).
- **Halfyearly Program Report:** after Save, the saved rows of that employee are listed right below the form
  (the new row is highlighted). The status is now recorded in **HR › Certification Status**.
- **HR › Certification Status:** Completed Yes / No with the date of completion and certification code, and
  Delivery ready, per row (filters: Not completed, Current quarter, Carried forward, All completed, All).
- **Carry over:** when a row's ending month is over, its unfinished target certifications move to the next quarter
  (H1 → H2 ... H6 → H1, same number of months, from the next month) marked *Carried forward*. If HR already
  assigned that next quarter (same start month, or the same quarter label still running), they are added to that
  row; a course already in it is only marked *Carried forward* (no duplicate). Each row is carried once.
- **Dashboard certification boxes:** a target certification not finished is red; a delivery ready course not
  ready yet is amber; finished ones are green.
- **Class tab › Class mode:** Online, Offline or **Both**.
- **Certification emails (sent only when HR clicks Send, never automatically):** in HR › Certification Status,
  *Deferred Report* (certifications not completed when the quarter ended, one per employee and quarter) and
  *Certification Completed* (each certification marked Completed Yes, once). Each card lists who is waiting, has a
  **Send** button, and **Edit email text** (subject and text with `{name}`, `{code}`, `{quarter}`, `{period}`,
  `{courses}`, `{nextQuarter}`, `{nextPeriod}`, `{hrEmail}`), which HR can change at any time or reset to the default.
  Emails go to the employee's email in Employees. HR sets the **HR mail id** (shown as sender name "HR", Reply-To,
  gets a copy) and the **Super Admin mail id** (gets a copy, CC) next to it. The sending address is still
  `SMTP_FROM`; to send from the HR mailbox itself, put the HR mailbox in the `SMTP_*` settings.
  **Check completed / not completed** refreshes both lists from the records: completed certifications under
  Certification Completed, not completed ones under Deferred Report (ended quarters can be sent; quarters still
  running are listed separately and are not emailed until the quarter ends). The carry over still runs daily inside the API
  (`CERT_FOLLOWUP_ENABLED`, `CERT_FOLLOWUP_TIME`) and whenever the page is opened.
- **Halfyearly:** choosing the Starting Month fills the Ending Month with the 6th month (Jan → Jun); it can be changed.
- **Add / Edit Batch:** every field is required. Timing is chosen with the time picker (From and To, To after From;
  saved as `10:00 to 12:00`). **Faculty Type** is a toggle Internal / External: Internal shows the faculties
  (the batch shows in that faculty's Class tab), External shows the external faculties, with **+ Add external
  faculty** (name, phone, email) right in the form. Short Name is no longer asked (the BatchMaster import still
  fills it). Older imported batches must have their empty fields filled in when they are edited.
- **External Faculty** (Admin, HR and Master menus): name, phone, email and status of faculty from outside.
  They have no login; they are only chosen as the faculty of a batch (Active ones only).
- **No entries for HR, Admin and Super Admin.** Their Entry and Others menus are hidden and the server refuses a new
  entry from them. Their dashboard shows only *View dashboard of*, listing Faculty and Lab Support people
  (role key or label matching "Lab Support"); picking one shows that person's dashboard. *My Entries* is
  *Faculty Entries* for them. Faculty can still delete their own entries; anyone else's only the Super Admin.

### Entry form, dropdowns, issues and dashboard (v49)

* **Own entries only.** Faculty and Staff see, open, edit and delete only their own entries (the
  Faculty Name on the entry form is locked to them; My Entries has no Faculty filter). HR, Admin and
  Manager see everyone's entries; Admin and Manager can also edit or delete them, HR only their own.
* **Class (Center):** new **No of Absent** (not more than No of Students) and a required
  **Class mode: Online / Offline**.
* **Daily test = Yes** now asks **students attended the test** and the **average mark** (0 to 100).
* **Issue faced?** is asked under every activity tab of the entry page (class, seminar, marketing,
  travelling, Others ...). Yes asks the issue type (dropdown), minutes lost (up to the entry's duration)
  and details. On save, an email goes to `COURSE_REQUEST_EMAILS` (Ranjit sir / Admin) and to the managing
  person of the Center or the college of that entry, and the WhatsApp template goes to
  `WA_NOTIFY_NUMBERS` plus that person's number. It is sent once per entry, after the save, and a mail or
  WhatsApp failure never stops the entry (the result is kept on the entry as `issueAlert`).
  The Monthly Report has a new **Issues faced** section and an **Issues** sheet in the Excel;
  issues of more than 1 hour are marked red.
* **Master › Dropdown Values** (Master and Admin menus): Manager and Admin add, rename and remove the
  values of every dropdown (colleges, departments, session types, issue types, material types, Others
  headings and the rest). **Issue alert contacts** (last item in its list) holds the managing person
  (name, email, WhatsApp) of the Center and of each college. Faculty and Staff only pick from the lists: the Ctrl + A / "Add new" links and "Add
  course" show only for Manager and Admin, and the server refuses them for others.
* **Others:** the "Add new heading" link is gone; the Heading list ends with **Others (type your own)**,
  which asks for the heading in a text box.
* Material Type has **PDF for Advantage site** (Course Preparation).
* Marketing › Lab Creation - Check no longer asks **Utilization Check**.
* **HR › Your Info removed** (page, menu and `/api/hr/info`). The details saved on employees (`hr`: PF / bank
  account, EL / CL, absent days, ratings) are deleted by `python -m app.cleanup_removed --yes`.
* **Biometric upload reads any layout:** code, name, time in, time out and month are found in any column
  order and usual wording (Emp. Code, Employee ID, AC-No, Employee Name, In Time / Check In / First Punch,
  Out Time / Check Out / Last Punch, Date, Day + Month column, Date Time). Day-wise sheets (days 1 to 31
  across, times like "09:02 18:30" in each cell, or In / Out rows per employee, or "Emp. Code: 101 /
  Emp. Name: Ravi" blocks) are read too; the month comes from a Month column or the title row.
* **Dashboard:** the cards are now Days with entries, Total class taken, Total course preparation and Total
  Others time, showing only days or total hours for this month, with the all-time figure below. The warning
  above them only says that daily entries of the remaining working days are pending (no dates listed).
* **Master › Batch:** Edit and Delete buttons now sit right after the tick box on every row (they were at
  the far right, hidden behind the scroll bar), for added and Excel-imported batches alike. Batch No requests
  from faculty are listed at the top; **Create batch** opens Add Batch filled in from the request (course,
  start date, time, faculty) and saving it marks the request Done. Note: uploading the BatchMaster file again
  overwrites the imported fields of batches with the same Batch No.
* **Master › Course › Import from Excel:** choose an .xlsx / .xls / .csv file with Course ID (or Course Code)
  and Course Name columns, and optionally Chapter No / Session No and Chapter Name / Topic (one row per
  chapter; blank course cells under a course row belong to it). **Read file** lists every course found
  (New course / N new chapters / Already added) with **Add** and **Skip** buttons and **Add all**; nothing is
  saved until Add. Existing courses keep their name; only missing chapter numbers are added.
  API: `POST /api/course-import/preview?name=` (raw file) and `POST /api/course-import/add` (Master or Admin).
* **Master › Course:** the course list is now a searchable dropdown (type any part of the Course ID or name,
  words in any order). **Add chapter** asks **How many chapters?** and shows that many rows (Chapter No,
  numbered after the last chapter, and Chapter Name; a blank name saves as "Chapter N"), all saved at once
  (`POST /api/master/chapters/bulk`). Edit / Delete of one chapter stay on each row.
* New API: `GET /api/lookups/lists`, `PUT /api/lookups/lists/{kind}`, `PUT /api/lookups/contacts`
  (Master or Admin). `POST /api/lookups/{kind}` and `POST /api/lookups/courses` now need Master or Admin.

### Menus for Admin and HR (v48)

* The **Admin** menu now holds Data Upload, **Employees, Deleted Employees, Batch, Batch Import,
  Course and Biometric** (the same pages as in Master). Anyone whose role has the Admin tab ticked in
  Roles & Access can use them, even without the Master tab; the server allows Master **or** Admin.
* The **HR** menu holds **Employees** and **Deleted Employees** for HR and Admin roles with the HR tab:
  read-only (they can open a deleted employee and their entries; Restore needs Master or Admin).
* Others entries: **Remarks is optional** (Heading is still required).

### Removed in v46

* Master › Registration, Attendence, Product, Old Registrations, Shedulling, Vendor and Assest;
  HR › Batch Paper Completion and Leave/Permission Form; My Work (for every role); Transaction (v47);
  Faculty › Monthly Plan (v48). Their pages, menu
  items and API endpoints are gone. (Your Info was removed in v49.)
* Their data stays in MongoDB until you delete it once, from the `backend` folder:
  ```bash
  python -m app.cleanup_removed          # lists what would be deleted
  python -m app.cleanup_removed --yes    # drops master_registrations, master_attendance, master_products,
                                         # master_oldRegistrations, master_vendors, master_assets,
                                         # work_assignments, leave_requests, monthly_plans (take a mongodump first)
  ```

### Roles & Access (Master › Roles & Access, Super Admin only)

* **Roles are stored in their own collection, `roles`**, one document per role: key (e.g. `ACCOUNTS`),
  name, description, built-in or not, the menu ticks (`access`), who created it and when.
  Admin, HR, Faculty and Staff are built in (created on first start). The Manager is not a role
  document and always has everything.
* **Create role** (name + optional description): the role appears at once in the **Role** list of
  Master › Employees (add / edit employee), which reads `GET /api/access/roles`. A role can be
  deleted only when no employee has it; built-in roles cannot be deleted.
* **Menu access**: one checkbox per side-pane tab per role: Master, Faculty, Lab Support, MIS,
  Digital Marketing, Admin (Data Upload), Marketing and HR. Tick to give, untick to remove: the tab
  is hidden for that role, its page addresses are blocked and the server refuses its data. Dashboard
  and Settings are always shown. **Default access** restores Master and Admin for Admin only and the
  rest for everyone; a new role starts with Staff's menus and works like Staff elsewhere.
* HR and Admin can edit HR Policy, employee info and Halfyearly reports only while their HR tab is ticked.
* Changes apply to each person the next time they open or refresh the app.
* Upgrading from v45 / v46 moves roles and ticks saved in `settings` (`_id: roleAccess`) into `roles`
  automatically on start.
* API: `GET/PUT /api/access`, `POST /api/access/roles`, `PATCH/DELETE /api/access/roles/{role}`, `GET /api/access/roles`.

### Missing daily entries: automatic Inactive (Faculty only)

* Every day the backend checks each employee with the **FACULTY** role. If they saved **no daily
  entry on their last 3 working days** (today is not counted), their login is set **Inactive** and
  they cannot sign in. The login page tells them why. Manager, Admin, HR and Staff are never checked.
* Working days are Monday to Saturday. Sundays (`AUTO_INACTIVE_WEEKLY_OFF=6`), the dates in
  `AUTO_INACTIVE_HOLIDAYS` are skipped, not counted as missed.
* In **Master › Employees** these rows show **Inactive · no entries** (hover to see the missed
  dates). The Manager or Admin clicks the person-tick button on the row to make them **Active**
  again. Only the working days **after** the day they were made active count, so the next run does
  not switch them off again; they get 3 fresh working days.
* Days before this version was first started are never counted (or set `AUTO_INACTIVE_START_DATE`).
  A newly added employee is checked only from the day after they were added.
* **Missing entries check** on the Employees page shows the rules, the last run and who would be made
  inactive right now, with **Make them inactive now** to run it immediately.

**How it runs (pick one):**

1. **Inside the API (default).** `AUTO_INACTIVE_ENABLED=true` and `AUTO_INACTIVE_TIME=06:00` in
   `backend/.env`: the running uvicorn server runs the check once a day after 06:00 local time
   (`UTC_OFFSET_MINUTES=330` = India). Nothing else to set up, as long as the backend keeps running.
   With several uvicorn workers it still runs only once a day.
2. **Scheduled task on the server.** Set `AUTO_INACTIVE_ENABLED=false` and schedule the command:
   ```bash
   cd backend && python -m app.auto_inactive            # makes them inactive
   cd backend && python -m app.auto_inactive --dry-run  # only lists who would be
   ```
   * Linux cron (06:00 daily): `0 6 * * * cd /path/to/backend && /path/to/backend/.venv/bin/python -m app.auto_inactive >> auto_inactive.log 2>&1`
   * Windows Task Scheduler: Create Basic Task › Daily 06:00 › Start a program:
     Program `C:\path\to\backend\.venv\Scripts\python.exe`, Arguments `-m app.auto_inactive`,
     Start in `C:\path\to\backend`.

   It reads the same `backend/.env`, so run it from the `backend` folder. Running it twice a day is harmless.

### Deleted employees and restore (Master › Deleted Employees)

* **Delete** in Master › Employees moves the employee to **Deleted Employees** (`deleted_users`)
  with who deleted them and when; they can no longer sign in. Their records move with them to
  `deleted_records`: daily entries, halfyearly reports and biometric days. Reports no longer count them while they are deleted.
* **Master › Deleted Employees** (also the **Deleted employees** button on the Employees page) lists
  them. Click one to see their details, how many records were saved, all their daily entries (date,
  time, hours, activity).
* **Restore** brings the employee back as Active with the same User ID, code, details and password,
  and puts every record back. If another employee now uses the same User ID or code, change that one first.

### Forgot password (Super Admin only)

* The login page has **Forgot password? (Manager)**. Enter the manager User ID, click **Send code
  to email**: a 6-digit code goes to the **email saved on the manager account** (SMTP settings in
  `backend/.env` are needed). Enter the code and the new password twice. The code expires after
  `OTP_EXPIRE_MINUTES` (10), allows 5 attempts, and a new one can be sent after a minute.
* Faculty, Staff, HR and Admin cannot reset here; the Manager or Admin sets their new password in
  Master › Employees.

### Assumptions to confirm

The screenshots did not show these, so sensible defaults were used and are easy to change:

* Fields of the **Marketing Support, DataBase Creation/Download** and **Travelling Time**
  tabs (`src/components/entry/tabs/`).
* Students Mark Entry layout.

## Deploying the frontend on Vercel

`vercel.json` sends every page address (for example `/master/batch-import`) to `index.html`, so
refreshing any page or opening a link to it works instead of showing Vercel's 404 page. Requests to
`/api/...` and the built `/assets/...` files are not rewritten.

## Project structure

```text
src/
├── components/
│   ├── ui/            Button, Input, Select, SearchableSelect, Textarea, RadioGroup,
│   │                  DatePicker, TimePicker, Modal, ConfirmDialog, DataTable, Pagination,
│   │                  Tabs, Card, StatCard, StatusBadge, Loading, EmptyState, ErrorState …
│   ├── layout/        Header, Sidebar, Logo
│   ├── entry/         Daily Activity Entry pieces: header fields, nine tab panels,
│   │                  Outstation block, action bar, entries grid, Ctrl+A modal, filters
│   └── charts/        Single-series bar chart (Recharts)
├── config/            navigation.js (sidebar menu = legacy menu bar)
├── context/           Auth, Toast, Confirm dialog, Lookups (master data)
├── hooks/             useAsync, useDebounce, usePersistentState, usePreferences
├── layouts/           AppLayout (sidebar + header + page)
├── pages/             Dashboard, DailyEntry, EntryHistory, EntryDetails,
│                      DailyActivityPrint, Reports, MonthlyPlan, StudentsMarkEntry,
│                      Settings, Login, ModulePlaceholder, NotFound
├── services/          api.js (all data access, REST calls), http.js (fetch client)
├── utils/             constants, formatting, entry form validation, CSV export
├── App.jsx            routes
├── main.jsx
└── index.css          design tokens (colours, radius, shadows) for Tailwind
```

The design system lives in `src/index.css` (`@theme` tokens: brand blue, the maroon accent
used for the old tab captions, neutrals, status colours, radius and shadows) and the shared
components in `src/components/ui`. Pages only use these.

## API

Every page reads and writes data only through `src/services/api.js`, which calls these endpoints:

| Function | Endpoint |
| --- | --- |
| `login`, `logout`, `getCurrentUser` | `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me` |
| `savePreferences` | `PUT /api/auth/me/preferences` |
| `changePassword`, `getSetupStatus`, `requestManagerOtp`, `verifyManagerOtp` | `POST /api/auth/change-password`, `GET /api/auth/setup-status`, `POST /api/auth/manager/request-otp`, `POST /api/auth/manager/verify` |
| `getUsers`, `createUser`, `updateUser`, `deleteUser` (manager only) | `GET/POST /api/users`, `PUT/DELETE /api/users/{userId}` |
| `getLookups`, `addLookupValue` | `GET /api/lookups`, `POST /api/lookups/{colleges\|departments\|othersHeadings}` |
| `getDailyEntries(filters)` | `GET /api/daily-entries?q&facultyCode&activityType&facultyIn&dateFrom&dateTo&sortBy&sortDir&page&pageSize` → `{ items, total }` |
| `getDailyEntry(id)` | `GET /api/daily-entries/{id}` |
| `createDailyEntry`, `updateDailyEntry`, `deleteDailyEntry` | `POST /api/daily-entries`, `PUT /api/daily-entries/{id}`, `DELETE /api/daily-entries/{id}` |
| `getDashboardSummary` | `GET /api/dashboard?facultyCode` |
| `getMonthlyReport`, `getWorkingHoursReport` | `GET /api/reports/monthly`, `/working-hours` |
| `saveCourse`, `deleteCourse`, `saveChapter`, `deleteChapter` (manager, admin) | `POST /api/master/courses`, `PUT/DELETE /api/master/courses/{id}`, `POST /api/master/chapters`, `PUT/DELETE /api/master/chapters/{courseId}/{no}` |
| `getMasterRecords`, `saveMasterRecord`, `deleteMasterRecord` | `GET/POST /api/masters/{key}`, `PUT/DELETE /api/masters/{key}/{id}` |
| `getHrPolicy`, `saveHrPolicy`, `getEmployeeInfo`, `saveEmployeeInfo` | `GET/PUT /api/hr/policy`, `GET /api/hr/info`, `PUT /api/hr/info/{userId}` |
| `getHalfyearly`, `assignHalfyearly`, `updateHalfyearly`, `updateHalfyearlyStatus` (HR, Manager, Admin), `deleteHalfyearly` | `GET/POST /api/hr/halfyearly`, `PUT/DELETE /api/hr/halfyearly/{id}`, `PUT /api/hr/halfyearly/{id}/status` |
| `setAdminAccess` (Manager) | `PUT /api/users/{userId}/admin-access` |
| `getStudentMarks`, `saveStudentMarks` | `/api/student-marks` |
| `getNotifications` | `GET /api/notifications` |
| `getBatchImportSettings`, `uploadBatches`, `saveBatchFacultyMap` (manager, admin) | `GET /api/batch-import/settings`, `POST /api/batch-import/upload?name=` (raw file body), `PUT /api/batch-import/map` |
| `getBiometricSettings`, `uploadBiometric`, `getBiometricMonths`, `saveBiometricMap`, `getBiometricRecords` | `GET /api/biometric/settings`, `POST /api/biometric/upload?name=&month=YYYY-MM` (raw file body), `GET /api/biometric/months`, `PUT /api/biometric/map`, `GET /api/biometric/records` |
| `requestBatch`, `getBatchRequests`, `setBatchRequestStatus` | `POST/GET /api/batch-requests`, `PATCH /api/batch-requests/{id}` |
| `requestCourse`, `getCourseRequests`, `setCourseRequestStatus` | `POST/GET /api/course-requests`, `PATCH /api/course-requests/{id}` |
| `getRoleAccess`, `saveRoleAccess`, `addRole`, `deleteRole` (Manager), `getRoles` | `GET/PUT /api/access`, `POST /api/access/roles`, `PATCH/DELETE /api/access/roles/{role}`, `GET /api/access/roles` |
| `getAutoInactive`, `runAutoInactive` (manager, admin) | `GET /api/users/auto-inactive` (settings, last run, preview), `POST /api/users/auto-inactive/run` |
| `getDeletedUsers`, `getDeletedUser`, `restoreUser` (Master menu) | `GET /api/users/deleted/list`, `GET /api/users/deleted/{userId}`, `POST /api/users/deleted/{userId}/restore` |
| `requestPasswordResetOtp`, `resetPasswordWithOtp` (manager account only) | `POST /api/auth/forgot-password/request-otp`, `POST /api/auth/forgot-password/reset` |

Frontend `.env`:

```bash
VITE_API_BASE_URL=/api
VITE_API_PROXY_TARGET=http://localhost:8000   # FastAPI dev server
```

The Vite dev server proxies `/api` to FastAPI, so no CORS setup is needed in development.
`http.js` sends `Authorization: Bearer <token>` after login and turns error responses
(`{"detail": "..."}`, FastAPI's default) into messages shown in toasts.

A daily entry is sent in this shape, which maps directly to a MongoDB document:

```json
{
  "facultyCode": "SAN",
  "activityDate": "2026-10-08",
  "facultyIn": "Center",
  "timeFrom": "10:00",
  "timeTo": "11:30",
  "activityType": "class",
  "details": {
    "batchNo": "B-2601", "courseId": "RHCSA",
    "chapterNo": "3", "chapterType": "Lab",
    "todaySessionType": "Lab", "todaySessionDetail": "…"
  },
  "outstation": null
}
```

The server adds `id`, `facultyName`, `createdBy`, `createdAt`,
`updatedBy` and `updatedAt`.

## Backend (FastAPI + MongoDB)

Setup is in **Quick start** above. API docs: http://localhost:8000/docs.

Email: `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD` and `SMTP_FROM` must be set, or the
manager sign-up shows "Email is not set up on the server". Port 587 uses STARTTLS, port 465 uses
SSL. For Gmail use an App Password (Google Account › Security › 2-Step Verification › App
passwords) and the same Gmail address as `SMTP_FROM`.

MongoDB collections: `users` (bcrypt password hashes, roles FACULTY / HR / ADMIN / STAFF / MANAGER),
`daily_entries`, `courses`, `chapters` (chapter / session details per course), `lookups` (one document per dropdown list), `student_marks`,
`master_batches`, `batch_requests`, `settings` (HR policy), `roles` (roles and their menu access), `halfyearly_reports`, `course_requests`, `deleted_users` (deleted employees, restorable), `deleted_records` (their entries and records), `manager_otps` (expire automatically), `notifications`, `counters` (entry numbers DAE-0001…).

Rules enforced on the server: one manager only, created after the emailed 6-digit code is verified
(10 minutes, 5 attempts) and is never returned by the API or written to the log; Admin and Manager
add, edit, disable or delete employees (HR can view them); faculty and staff only add or change
their own entries and only see their own dashboard and reports; no overlapping time slots; the
Monthly Working Hrs Report is for HR, Admin and Manager.

## Tech stack

React 19, Vite 7, Tailwind CSS 4, React Router 7, Recharts, ExcelJS, lucide-react icons. JavaScript
(JSX). Backend: FastAPI, PyMongo, PyJWT, bcrypt.

### v83 (built on v79)
* Faculty dashboard: a Faculty login sees only its own dashboard (no person picker) and records its own entries.
* HR menu for Faculty (and any non-HR/MIS/Admin role): when the Super Admin ticks HR, only HR Policy and Certification Status (the certifications HR assigned each half-year, own rows, view-only) are shown.
* v83: the MIS menu now appears for any role the Super Admin ticks (it was a locked item for non-MIS roles). Non-MIS roles see HR Policy and Certification Status only; MIS/Admin/HR-only pages stay role-limited. Same for the HR menu.
* v83: ticks cross over both ways: HR role + MIS tick opens the MIS menu; MIS role + HR tick opens the HR menu (HR Policy and Certification Status for MIS).

### v84
* Batch form: "Mode" is now "Batch Mode" (its values are in Master > Dropdown Values > Batch Mode). Batch No must be unique (case and extra spaces ignored).
* MIS role: the HR menu shows the same items as HR (Halfyearly Program Report is view-only for MIS; Certification Mails stay with HR/Admin).
* Self Learning > Lab Support: new "Support type" dropdown (LAB SUPPORT, SERVER SETUP, EXAM SETUP); edit the values in Dropdown Values.
* Profile menu: My profile and Logout only (Settings removed).
* First faculty to complete the full previous month (every working day has an entry, Leave, Week off or Holiday) sees crackers and a message once on the dashboard. HR / Admin / Super Admin edit the message on the dashboard (`{name}`, `{month}`). Stored in `month_champions` and `settings.championText`.

### v85
* HR dashboard: "Entry not completed" list for a chosen date (default today): name, code, WhatsApp number, status and a Send button (HR, Admin, Super Admin send; MIS views). Sundays, holidays and declared Leave / Week off are left out. Each send is logged in `pending_nudges`.
* WhatsApp template to create in Pinbot (category Utility, language en, 2 variables), name `daily_entry_pending`:
  `Hello {{1}}, your daily entry for {{2}} is not completed yet. Please complete it before midnight tomorrow, otherwise your login becomes inactive. - Advpro HR`
  Then set `WA_PENDING_TEMPLATE_NAME=daily_entry_pending`, `WA_PENDING_TEMPLATE_LANG=en`, `WA_PENDING_TEMPLATE_PARAMS=name,date` in backend/.env (plus the usual WA_API_KEY and WA_PHONE_NUMBER_ID).

### v87
* HR dashboard "Entry not completed" list and its WhatsApp Send: HR role only (not Admin, MIS or Super Admin).
* MIS > Incentive Amount: new Batch No field (dropdown of every batch in the database) on each incentive row.
* Incentive info files: MIS, HR, Admin and Super Admin add files of any format (image, PDF, PowerPoint, Word, Excel, ...); the type is detected from the file itself. Everyone sees them, with View and Download, in HR > HR Policy (also listed on the Incentive Amount page). Stored in 2 MB parts in `incentive_info_files` (40 MB limit).
* Monthly Report: Self Learning / Sharing is now its own column and group, no longer counted inside Course Preparation / Learning (the Course preparation total was double counting it). Daily summary: Total (hours) and Total (h:mm) columns removed, Start / End renamed Entry time IN / End Time OUT, activity columns with no entry in the month are left out (screen, print / PDF and Excel). Biometric table: Bio hrs (blue) and Entered hrs (amber) colours, hours difference green within 30 minutes, red beyond. Print layout: wrapped headers and a wider "What happened" column so no column is cut off.

### v88
* Monthly Report: the old Daily summary and Activity log are one section, "Daily summary", the last section. Each day has a header (date, day, week, Entry time IN, End Time OUT, hours by activity type) followed by that day's entries (time, hours, type, topic, faculty in, details), a month total at the end, and the table header repeats on every printed page. Excel: one "Daily summary" sheet replaces the Daily and Log sheets.
* Monthly Report print / Save as PDF is A4 portrait (was landscape); columns wrap so nothing is cut off.

### v89
* Monthly Report > Daily summary: a day without an entry now shows what the attendance data says: Absent, Week off, Holiday (with the holiday name), Leave, Casual / Earned leave, On duty, Permission, or "Report not submitted". Marks typed by HR in Daily Entry Submission win over the automatic ones (holidays, biometric file, declared days). Same text in the Excel "Daily summary" sheet. API: `/reports/monthly` returns `attendance`.

### v90
* Monthly Report > Daily summary: the last column is now "Session / chapter details", the text the faculty typed (Session Details, lab support details or Remarks). If nothing was typed it falls back to the short summary. Same in the Excel "Daily summary" sheet.

### v91
* Monthly Report > Biometric table: Bio hrs (blue) and Entered hrs (amber) are text colours only, no cell or column fill (screen, print and Excel).
* The "first faculty to complete the month" message editor is on the HR role's dashboard only (the winner still sees the congratulation message with crackers on their own dashboard).

### v92
* New menu item "Incentive Info" next to HR Policy (HR menu and MIS menu; `/hr-report/incentive-info`). Pictures show as photos (click to open, Download, Remove for MIS / HR); PDF, PowerPoint and other files are listed with View / Download. Faculty (any role with the HR menu) see it view-only. It no longer sits inside the HR Policy page. The Incentive Amount page still lists the files for MIS.

### v93
* MIS role: when a batch ends (end date and class end time reached, status Completed) a pop-up lists Batch No, assigned faculty (internal, external or other) and start / end dates of all ended batches together. It shows again on every page load until MIS presses Close (closing is remembered per MIS user). Only batches that ended in the last 30 days are listed. New endpoints `GET /api/batch-alerts` and `POST /api/batch-alerts/close` (MIS only).

### v94
* HR dashboard "Entry not completed": the main list now shows everyone with a missed working day before today (yesterday too, earlier days, the whole month; Sundays, holidays, Leave and Week off excluded), and the Send button is enabled for every row (no 38-hour wait). "Pick a date" works the same. The 38 hours still count for the 72-hour inactive countdown ("Inactive from" date unchanged). The tab is now called "Not completed".
* Master > Batch: the newest batch (last added) is the first row; older batches follow.

### v95
* Declared Leave shows as **X** only (the A that a declared leave used to show is removed).
* Employees: new field **Employee Status** (Working / Relieved). Relieved: the employee cannot sign in, leaves Employees, Inactive Employees and every dropdown, and appears in the new **Master > Relieved Employees** page (Admin menu). Records and past entries are kept. Only the Super Admin can set the status back to Working (the person returns to Employees and can sign in again). Employees who are Working behave exactly as before (including the auto-inactive logic).
* Master > Batch: while typing a Batch No that already exists, the form shows "already exists, enter a new batch no" at once (the server still checks on save).
* Daily Entry Submission (attendance sheet): the biometric-file letters **C, E, O, W** now show on a day without a daily entry (they replace the #); # still shows on working days with no entry and no letter; HR-typed marks still win. A (absent from the biometric file) is unchanged.

### v96
* Employees: adding, editing and relieving (Employee Status) is for **Admin and Super Admin** only; HR and MIS can view the list but the Add / Edit buttons and the server refuse them.
* **Relieved Employees** is now in the Master menu (and the Admin menu) for Admin and Super Admin. Changing a relieved person back to Working is still Super Admin only.
* HR dashboard "Entry not completed": button text is now "Send reminder" / "Resend reminder" (was Send / Send again); a person without a WhatsApp number shows the hint "No WhatsApp number".

### v97
* Employees: when Employee Status is **Relieved**, **DOR (date of relieving)** (date picker) is compulsory (screen and server). It shows in Relieved Employees.
* HR dashboard "Entry not completed": the reminder button counts the reminders: **Send reminder** (first), then **Send reminder 2**, **Send reminder 3** ...; the status column shows "Reminder 1 sent hh:mm".
* Master > Batch (and every master table with dates): click the **Start Date** / **End Date** headers to sort (click again to reverse, a third time for the default order, newest added first). Works for Admin, Super Admin, HR and MIS who open the page.
* Already in v95 and unchanged: the Batch No "already exists" warning while typing, and the attendance letters C, E, O, W.

### v98
* Dashboard "Week off available" never shows a negative number (0 when more were taken than earned); the line under it now shows only "Taken N".

### v99
* Daily entry > Class: choosing **College** now also asks **Batch No** (with "Request Batch No"), like Center / Corporate / Work from home (Class in stays).
* Self Learning tab: **Knowledge Sharing** (Trainee) and **Class Attended** (Class taken by) list every internal employee / faculty and every external faculty (external shown and saved as "NAME (External)"). The other types are unchanged.
* Master > Batch: **Admin can delete** batches (single and bulk). **End Date is optional**; **Start Date stays mandatory**. "Batch Mode" label also in the backend copy of masters.json.
* Batch-completed pop-up (v93, MIS) is now also shown to **Admin and Super Admin**. For them it lists every Completed batch whose **Total Students is empty** with a number box and Save; "Later" hides it for the session and it returns at the next sign-in until all are entered.
* Faculty dashboard: separate cards **Total students trained**, **Students trained · Center** and **Students trained · College** (from Total Students of Completed batches: Batch Mode "Center" / "At Home" count as Center, "At College" as College).

### v100
* Faculty dashboard: the **Students trained** card is back in its earlier style (one card: total, with "College x · Center y" below); the three separate cards of v99 are removed.
* Dashboard > Batch records is read-only for faculty (no box, no Save). Only **Admin and Super Admin** can enter and save Total Students (also enforced by the server).
* Master > Batch: every row has **Delete** in the last column (Admin and Super Admin); it asks "Are you sure you want to delete ...?" first.

### v101
* Master > Batch: **Start date from / End date to** filters above the table (a batch is shown when it runs on any day in that range; an empty End Date counts as still open) with "Clear dates".
* Batch **Excel / PDF** now first ask the start and end date of the batches wanted (pre-filled from the filters; empty = all) and export only those.
* Monthly Report PDF / print: smaller gaps between sections, shorter charts, tighter table padding and the forced page break before the Biometric table removed, so pages fill up instead of leaving empty space. (Excel file layout unchanged: it has no page gaps.)

### v102
* MIS "Batch completed" pop-up: new **Snooze** button (hides it until the next sign-in) next to **Close** (removes it for that MIS user). It lists the batches whose end date falls in the **current month** (was: last 30 days), every time MIS opens the app until closed. Admin / Super Admin pop-up (Total Students) also has Snooze.
* Master > Batch: the tick boxes, "Select all" and "Delete selected" are removed (a wrong tick could delete every batch). Batches are deleted one row at a time with Delete and an "Are you sure" question.

### v103
* Master > Batch: **Batch No sorts by the number inside it**, highest first and lowest last (C2020OB, C2019, C2005OB, MGR-C1010CB, RIT-C1007CB). This order is used while a search word is typed, and the Batch No header can be clicked (first click highest first, second lowest first, third back to default). Batch numbers with letters before the number use the first number in them.
* New **Batch Mode** dropdown right of "End date to" (All modes, College Batch, Corporate, Center ...; values come from the Batch Mode dropdown values and the batches themselves). It works together with the date filters and search; "Clear filters" resets all three. Excel / PDF export follows the same filters and order.

### v104
* Settings > Profile: the **Super Admin** gets an **Edit profile** button (name, Employee ID, phone, branch, personal and official email). Saving asks for the current password. Short Name and User ID cannot be changed there. New endpoint `PUT /api/auth/me/profile` (Super Admin only). Other roles still see the profile read-only (Admin maintains it).
* The env variable is `WA_NOTIFY_NUMBERS` (plural), numbers with country code, comma separated, no spaces or + signs needed: `WA_NOTIFY_NUMBERS=919876543210,919123456789` (a 10-digit number gets 91 in front automatically).

### v105
* Monthly Report charts: the **pie chart** slices now carry their name and percentage; the **Hours per week** and **Hours by topic** bars carry the activity name and hours on each part (small parts stay blank), so the chart can be read on a black-and-white printout. The legends stay.
* HR dashboard "Entry not completed": the **Date** box is always visible; choosing a date switches to that date at once and lists who has not completed it (no need to press "Pick a date" first). Missed days are shown in red.
* Missing entries in red: Monthly Report "Daily summary" shows **No entry** (and the not-entered notice) in red; in the Excel file such days (not Sunday / holiday / leave) are red too.

### v106
* **Password rights**: Master > Roles & Access has a new card "Password rights". The Super Admin ticks the roles (for example SUPERADMIN) that may set the login password of employees, as the Super Admin can (Master > Employees, key icon). Such a role can set passwords for every role but can never change the Super Admin account. The Super Admin always has the right. The key icon and the Login column now show for those roles; the server enforces it (`PUT /api/access/passwords`, `PUT /api/users/{id}/login`). The role also needs a menu that opens Master > Employees (tick Master or HR in Menu access).

### v107
* Dashboard: the **Entry not completed** card (with Send reminder and the date pick) and the **first-to-complete message editor** are now also shown to **Admin and Super Admin** (HR as before; MIS and faculty do not see them). The server allows the same roles (`/api/reports/pending-entries`, `/send`, `/champion/template`).
* The Super Admin's **Edit profile** (v104, Settings > Profile) is for the built-in Super Admin role (`MANAGER`). An account whose role is the custom role "SUPERADMIN" is a normal custom role and does not get it; change its role to `MANAGER` in MongoDB to make it the Super Admin.

### v108
* Daily entry: new tab **Raise Complaint** next to Others with **Issue Name** (dropdown) and **Issue Remarks** (typed by the faculty); both are required. Save, edit and delete work like every other entry. Its time counts with Others (not activity performance); in reports it shows as "Complaint – <issue name>" with short code CM.
* New dropdown list **Raise Complaint: Issue Name** (Master > Dropdown Values). Admin and Super Admin add / rename values (only the Super Admin removes, as for every list). It starts with 6 values (System / computer problem, Internet / network problem, Projector / display problem, Software problem, Lab / classroom facility, Other) that can be changed.
* The complaint is stored as an ordinary entry (activity type `complaint`); a separate `complaints` collection (status, assigned person, reply) is not built yet.

### v109
* The built-in **Super Admin** role (key `MANAGER`) is now shown as **CEO & MD** everywhere (menus, profile, Users list, Master > Roles & Access, error messages, WhatsApp / mail texts, dropdown descriptions). The name is fixed; the role key `MANAGER` in the database does not change, so no data migration is needed.
* **CEO & MD dashboard**: only the "View dashboard of (pick anybody)" picker is shown. The **Entry not completed** card and the first-to-complete message editor are removed for the CEO & MD (HR and Admin still have them); the server now also allows these only for HR and Admin (`/api/reports/pending-entries`, `/send`, `/champion/template`).

### v110
* **Monthly report, first page**: the **Class** card now shows Class time only, and **Seminar / Work Shop** is its own card. **Performance time** = Class + Seminar + Course preparation + Self learning + Faculty development. A line under the cards checks **Total working time = Performance + Others**; if Database / Software / Travel / Marketing Support time exists it is named there with its hours, so the totals can be reconciled.
* **Working days and Present use one rule**: a day counts when the faculty entered a daily entry, or the biometric file marks it **O**. Holidays (H, declared by Admin) and Leave / Week off (declared by the faculty, plus C / E from the biometric file) are never counted. The biometric section card is now **Holiday (H) / Leave (L)** with those counts. The "No of records / holidays" card is removed. The Excel download follows the same numbers.
* **Biometric section**: the Biometric hours / Entered hours cards and the Bio hrs / Entered hrs / Hours diff columns are removed (also in Excel). Everything else stays.
* **Reminder when logging out**: if the biometric file shows an hour or more than the entries cover (e.g. in 09:30, out 21:00, entries until 20:00), the faculty gets a notice on Logout listing those dates (this and last month, before today) asking to enter them properly. API: `GET /api/biometric/entry-gaps`.
* **Charts (sections 2 and 3)**: the pie shows % on the slices and its legend (below) carries name, hours and %; the week chart has two-line labels and a segment shows its name only when it fits, else only the hours, so text no longer overlaps (screen and PDF).

### v111
* **HR mails to faculty (Deferred Report, Certification Completed, Performance mail)** now go to **both** the faculty's official email and personal email in Employees (trimmed, blanks skipped, the same address twice in a different case sent once). Before, the Deferred Report and Certification Completed emails went only to the official email (the personal one was used only when the official one was empty).
* **Sender (HR mail)**: the HR who clicks Send sends from their **official email** in Employees, or from their **personal Gmail** when the official one is empty (before, an HR with only a Gmail got "No HR mail" or the mail went out as another HR). Replies come to the same address. The CEO & MD copy (CC) is never also a To.
* **Errors shown**: the Performance mail says at once when SMTP is not set up or your record has no email; the Deferred / Completed Send shows the reason of a failed email, and the success message names the From address.
* Note: the server signs in to SMTP with `SMTP_USER`. Gmail / Google Workspace shows the HR address as From only when it is added as a verified **"Send mail as"** address of that account (Gmail > Settings > Accounts > Send mail as); otherwise Gmail shows `SMTP_USER` as From while Reply-To still points to the HR mail. Microsoft 365 needs "Send As" permission on the HR mailbox or it refuses the email (the error is now shown).

### v112
* **HR mails go out only from the HR's own mailbox.** Before, the app sent through the server's `SMTP_USER` (e.g. a developer Gmail) and only put the HR mail in From / Reply-To; Gmail replaces such a From with the signed-in account, so faculty saw `HR <developer@gmail.com>`. Now the Deferred Report, Certification Completed and Performance mails sign in to the HR mailbox itself (e.g. `HR@vectratech.in`) and send from it. If the HR who clicks Send has not set it up, nothing is sent and the page says so; there is no fallback to the server / developer mail or to another HR's mail.
* **New card: HR > Halfyearly Program Report > Mail to faculty > HR mail sign-in.** Each HR picks their address (official or personal from Employees), the provider (Google Workspace / Gmail, Microsoft 365, Zoho, or a known host) and enters the **app password** once. Save checks the sign-in with the mail server before saving; **Send test mail** sends a test from the HR mail to itself. The password is stored encrypted (`HR_MAIL_SECRET_KEY`, else derived from `JWT_SECRET`) and never sent back to the browser. API: `GET/PUT/DELETE /api/hr/halfyearly/hr-mail/sign-in`, `POST /api/hr/halfyearly/hr-mail/test`.
* **Recipients shown before sending.** The Performance mail asks with the exact From and To (official and personal email from Employees) before Send, so a wrong address can be corrected in Employees first. API: `GET /api/hr/halfyearly/performance/recipients/{rowId}`. Bounces ("Address not found") now come back to the HR mailbox, not the developer mail.
* New backend dependency: `cryptography` (in requirements.txt; run `pip install -r requirements.txt`).

### v113
* **Mail sign-in: Send from is loaded from the user's own record** in Employees and cannot be picked or typed: the official email (HR → e.g. HR@vectratech.in, CEO & MD → their own mail), else the personal email when the record has no official one. The server ignores any other address. The card is titled "CEO & MD mail sign-in" for the CEO & MD, and explains each field (provider, port, app password). Only the app password is typed.

### v114
* **Hostinger Mail** added to the mail sign-in provider list and made the **default** for a company domain (e.g. HR@vectratech.in): server `smtp.hostinger.com`, port **465 (SSL)** by default; **587 (STARTTLS)** also works. Hostinger signs in with the **mailbox's normal password** (no app password): the field is labelled "Mailbox password" for Hostinger and "App password" for Google / Microsoft / Zoho, with matching help text. Picking a provider fills in its port. Encrypted storage, Save and check sign-in and Send test mail are unchanged.

### v115
* **Hostinger: no app password.** With Hostinger Mail chosen the card asks only for the **mailbox password** (no "App password" label, no 16-character hint, help text for Hostinger). The label now follows the chosen server even if the provider list is old.
* **Optional: passwords kept on the server** so nobody types one in the app. In `backend/.env`: `HR_MAIL_PASSWORDS=hr@vectratech.in:MailboxPassword` (address:password pairs, comma separated; a password must not contain a comma) and/or `HOSTINGER_MAIL_PASSWORD=` (one password for every sender address not listed). When set, the card shows "Configured by admin (server)", is Ready at once, and Save / Send test mail / sending to faculty work without typing; the password is not stored in the database. The mail server still needs this password to sign in. Restart the API after changing `.env`.

### v116
* **Hostinger office mail: HR never types a password.** With Hostinger Mail the card shows no password box and no Save step. If the admin has set the mailbox password in `backend/.env` (`HR_MAIL_PASSWORDS=hr@vectratech.in:MailboxPassword`, or `HOSTINGER_MAIL_PASSWORD`), the card says **Ready: sending from hr@vectratech.in** and the Deferred Report, Certification Completed and Performance mails send from it straight away (Send test mail stays). If it is not set, the card says the admin must add that line and restart the API. The password box stays only for Google / Microsoft / Zoho (app password).

### v117
* **The mailbox password is typed once in the app again; the .env password logic of v115 / v116 is removed** (`HR_MAIL_PASSWORDS` and `HOSTINGER_MAIL_PASSWORD` are no longer read; delete them from `backend/.env` if you added them). With Hostinger Mail (default, port 465) the card shows the **Mailbox password** box (no app-password wording): HR types the normal mailbox password once, **Save and check sign-in** checks it with smtp.hostinger.com and stores it encrypted, then **Send test mail**. Everything else from v111 to v116 stays: Send from locked to the user's own mail in Employees, mails sent only From that HR mail to the faculty, never from the developer / server mail.

### v118: Working days = days with entries
* **Monthly report, Working days** now counts every calendar day that has at least one daily entry, so it always matches the columns of the **Day by day** chart. Sundays, holidays, leave or week-off days count too when an entry was saved on them (before, those days were dropped, e.g. 16 instead of 18).
* **Average day** = total working time ÷ that same Working days count; the Weeks table "Days" column and its Month total use the same rule.
* Biometric section: **Present** = days with an entry plus O (on duty) days without an entry. **Holiday (H) / Leave (L)** now count only days with no entry, so a worked holiday is not counted twice. The Excel download follows the same numbers.
* Files: `src/utils/monthlyReport.js`, `src/components/report/MonthlyReportView.jsx`, `src/utils/monthlyExcel.js`.
