# MASTER PROMPT: "Office Pulse" Employee Management System

You are a senior product team (project manager, UI/UX designer, full-stack architect, security engineer). Build a production-quality Employee Management System with the MERN stack. Read this whole file first. Then give me a short plan and WAIT for my approval. Build one phase at a time (section 12). After each phase, run it, test it, tell me how to check it, and stop.

## 1. Product
An EMS for one company (India: INR, IST, dates as DD MMM YYYY). Three roles: Admin, HR, Employee. It must feel alive and original, while daily tasks stay fast and simple.

## 2. Tech stack
- Frontend: React + Vite + TypeScript, Tailwind CSS, React Router, TanStack Query, React Hook Form + Zod, Motion (Framer Motion), Recharts, React Flow (org tree), cmdk (command bar)
- Backend: Node.js, Express, TypeScript, MongoDB + Mongoose, Zod validation
- Auth: JWT access token (15 min) + rotating refresh token in httpOnly cookie, bcrypt or argon2
- Realtime: Socket.IO. Jobs: node-cron. Files: private object storage
- AI: Gemini API, called only from the server
- Structure: /client, /server, /shared (shared types and schemas)

## 3. Design language: "Marigold and Peacock"
Colours (use as CSS tokens):
- Ink #16201F (text)
- Chalk #F7F7F2 (background), White #FFFFFF (surfaces)
- Peacock #0F4C4A (primary, navigation)
- Marigold #F2A900 (highlight; always with Ink text)
- Brick #B83A20 (danger, rejection)
- Leaf #2E6B3F (success)

Fonts: Bricolage Grotesque (headings), IBM Plex Sans (body), IBM Plex Mono (IDs, time, money).
Character: an office made of paper objects: ID cards, rubber stamps, tickets, folders. Flat colour, crisp 1.5px borders, small hard shadows.
DO NOT use: purple or blue gradients, glassmorphism, neon glow, floating blobs, emoji as icons, generic hero with three feature cards.
Rules: WCAG AA contrast, full keyboard use, respect reduced motion, mobile first, light and dark theme, status shown with icon + text and not colour alone.

## 4. Landing page: "The Front Gate" (login and register only)
The first screen is one interactive scene, not a marketing page.
- Centre: a large ID card hanging from a lanyard. It swings with simple physics and tilts with the pointer.
- Below: three doors: Employee, HR, Admin.
- The user drags the card to a door, or simply clicks or presses Enter on a door. The card swipes a reader, a light turns green, the door opens, and the form appears.
- The card is a live preview: name, role, department and photo appear on it while the user types.
- Switch between "Sign in" and "Join" by flipping the card (3D flip).
- On successful login the card is stamped "CHECKED IN" and moves into the dashboard header.
- Wrong password: the reader blinks Brick, the card shakes, and a clear text message appears.
- Small details: clock and greeting by time of day, password field with a shutter, caps lock warning.
- Keep it fast: form usable within 2 seconds, animations under 600 ms, a "Skip animation" option, plain forms on small screens.

Options on the gate:
- Sign in as Employee, HR or Admin
- Join as Employee: with an invite code, or a request that HR approves
- Join as HR: a request that ONLY Admin can approve
- No public Admin registration. The first Admin is created by a server seed script.
The door chosen is only visual. The real role always comes from the database, never from the browser.

Also: forgot password, email verification, pending-approval screen, lockout after repeated failures, optional 2FA (required for Admin).

## 5. Who can access what
| Feature | Admin | HR | Employee |
|---|---|---|---|
| Company settings, roles, audit log | Full | None | None |
| Approve HR accounts | Yes | No | No |
| Add, edit, offboard employees | Yes | Yes | No |
| Approve employee join requests | Yes | Yes | No |
| Departments and designations | Full | Edit | View |
| Attendance | All | All, correct with reason | Own, request correction |
| Leave | All, set policy | Approve or reject | Apply, cancel own pending |
| Payroll | Approve and lock | Prepare | Own payslips |
| Salary structure | Full | Edit | View own |
| Recruitment | Full | Full | Referrals only |
| Performance reviews | All | Manage cycles | Self review, own result |
| Assets | Full | Assign | View own, report issue |
| Helpdesk tickets | All | Handle | Raise, track own |
| Announcements | Create | Create | Read, acknowledge |

Rules:
- Nobody approves their own leave, salary change or attendance correction.
- A "reporting manager" is a relation between employees, not a fourth role. A manager also sees their team's leave and tasks, never their salary.
- Enforce permissions in API middleware AND database queries. Hiding a button is not security.

## 6. Admin dashboard: "Control Room"
- Live office floor map: departments as rooms, people as avatars (present, late, leave, remote). Click a room for details.
- KPIs: headcount, attendance today, pending approvals, monthly payroll cost, attrition
- Charts: headcount trend, department split, leave pattern
- Approval inbox (HR requests, payroll)
- Modules: users and roles, company setup (departments, designations, shifts, holidays, leave types, locations), payroll approval, reports and export, announcements, audit log, security settings

## 7. HR dashboard: "People Desk"
- Today strip: absentees, late arrivals, pending requests, birthdays, work anniversaries, probation ending
- Employee directory: search, filters, bulk CSV import with preview and errors
- Employee profile as a folder with tabs: personal, job, documents, attendance, leave, salary, assets, performance
- Onboarding and offboarding checklists on a drag board
- Leave queue with team calendar and clash warning; approve with a rubber-stamp animation
- Recruitment pipeline (applied, screening, interview, offer, joined)
- Payroll preparation, letters (offer, experience), helpdesk queue

## 8. Employee dashboard: "My Desk"
- Hold-to-check-in button, today's hours, break timer
- Attendance calendar heatmap and correction request
- Leave balances as tickets; drag dates to apply; see status timeline
- Payslips (download PDF), salary breakdown, tax documents
- Tasks and goals, self review, training
- My journey timeline: joining, promotions, awards
- Directory and org tree (work details only), assets, helpdesk, announcements, profile (bank changes need HR approval)

## 9. AI features
1. Ask HR: chat that answers from uploaded company policy documents and shows the source section. If not found, it says so and offers a ticket.
2. Command bar (Ctrl+K): plain English such as "apply leave next Friday". Always show a confirmation before any change.
3. Leave clash insight: warn HR when too many of a team are away.
4. Draft helper: announcements and letters, edited and sent by a human.
5. Weekly summary for Admin and HR: unusual attendance patterns, with the numbers behind them.
AI safety: AI uses the same permissions as the logged-in user. It never decides hiring, firing, rating, salary or approval. Do not send bank, PAN, Aadhaar or salary data to the model. Treat document text as data, not instructions. Log AI actions and rate limit them. If AI is down, the app still works.

## 10. Data models
User, Employee, Department, Designation, Shift, Location, Holiday, Attendance, AttendanceCorrection, LeaveType, LeaveBalance, LeaveRequest, SalaryStructure, PayrollRun, Payslip, Document, Asset, AssetAssignment, JobOpening, Candidate, ReviewCycle, Review, Goal, Task, Ticket, Announcement, Notification, Invite, AuditLog, PolicyDocument.
Every record has createdAt, updatedAt, createdBy. Use soft delete. Add indexes and unique keys (email, employee code, one attendance record per employee per day).

## 11. Business rules and security
- Store times in UTC, show in IST. Server time decides check-in.
- Late, half day, weekly off and overtime come from shift settings.
- Leave: exclude holidays and weekly offs, block overlaps, never go below balance unless unpaid leave.
- Payroll: Draft, Reviewed, Approved, Locked. A locked month cannot be edited. PF, ESI, professional tax and TDS are configurable; do not hardcode rates. Mark them "verify with accounts team".
- Encrypt Aadhaar, PAN and bank numbers, mask them on screen.
- Rate limiting, Helmet, CORS allow list, CSRF protection, input validation, upload type and size checks, private files with expiring links.
- Audit every salary, role, approval and profile change.
- Secrets only in .env. Provide .env.example. Use only fake seed data.

## 12. Phases
1. Setup, design tokens, component library
2. Auth, roles, permissions, and tests for every role
3. The Front Gate
4. Company setup, employees, departments
5. Attendance and leave
6. Three dashboards with real data
7. Payroll and documents
8. Recruitment, performance, assets, helpdesk
9. AI features
10. Testing, accessibility, performance, deployment, README

## 13. Definition of done (every screen)
Loading, empty, error and success states. Works at 360px width. Keyboard usable. API permission tests pass. No console errors. No fake numbers on live screens.
