# FixFlow --- Product Requirements Document (PRD)

**Product name:** FixFlow\
**Product type:** AI-assisted maintenance, asset intelligence, and
operations platform\
**Version:** 1.0\
**Status:** Hackathon MVP specification\
**Target users:** Colleges/campuses, factories, offices, and other
organizations

------------------------------------------------------------------------

## 1. Product Overview

FixFlow is a centralized platform that helps organizations report,
assign, track, resolve, and analyze maintenance problems. It connects
people who report faults with administrators and technicians who resolve
them.

Beyond complaint tracking, FixFlow builds a maintenance history for
every asset. It uses that history to highlight recurring failures,
suggest possible root causes, identify assets that may need attention,
and help management understand downtime and maintenance spending.

**Core promise:** Move maintenance from scattered messages and reactive
repairs to a traceable, data-informed workflow.

## 2. Problem Statement

Many organizations manage maintenance through phone calls, paper
registers, spreadsheets, or messaging apps. This creates common
problems:

-   Complaints are missed, duplicated, or difficult to track.
-   Administrators cannot easily see who is handling each issue.
-   Technicians may receive incomplete information or unclear
    priorities.
-   Reporters do not know when an issue will be fixed.
-   Equipment repair histories are fragmented or unavailable.
-   The same fault may happen repeatedly without being recognized.
-   Management lacks a clear view of downtime, repair performance, and
    costs.

FixFlow addresses these problems through one role-based maintenance
system.

## 3. Goals and Success Criteria

### Product goals

1.  Make it simple to report a maintenance issue.
2.  Give administrators a clear workflow for prioritizing and assigning
    work.
3.  Help technicians manage and update assigned jobs.
4.  Give reporters visibility into complaint progress.
5.  Maintain a searchable history for each asset.
6.  Highlight repeat faults and useful maintenance patterns.
7.  Provide management with understandable operational metrics.

### MVP success criteria

-   A reporter can submit a fault with a category, location,
    description, and optional photo.
-   An administrator can review, prioritize, assign, and monitor a
    fault.
-   A technician can update a job through resolution.
-   A reporter or administrator can confirm that the repair is complete.
-   Each issue is stored in the relevant asset's maintenance history
    when an asset is selected.
-   The system can identify repeated issues using transparent
    history-based rules.
-   Dashboards show accurate counts and status summaries based on stored
    records.

## 4. Users and Roles

### 4.1 Reporter

A student, faculty member, employee, or other organization member who
notices a problem.

**Can:** - Submit a maintenance report. - Add a description, location,
category, and photo. - Select an asset or scan its QR code. - View their
submitted reports and status. - Confirm whether a completed repair
appears resolved.

### 4.2 Administrator

The person responsible for coordinating maintenance.

**Can:** - View all reports in their organization. - Review and edit
categories and priority. - Assign technicians. - Manage assets, users,
and locations. - Monitor overdue work and recurring faults. - View
organization-level analytics.

### 4.3 Technician

The person assigned to inspect or repair an issue.

**Can:** - View assigned jobs. - View issue details and asset history. -
Update job status. - Add diagnosis, work performed, parts used, notes,
and evidence. - Mark work as ready for verification.

### 4.4 Management

A decision-maker who needs a high-level view of maintenance operations.

**Can:** - View dashboards and reports. - Review downtime, recurring
issues, asset health indicators, and recorded costs. - Identify assets
or locations that may need attention.

Management access is read-only in the MVP.

## 5. Main Workflow

1.  **Report:** A reporter submits a fault and selects the location or
    asset.
2.  **Classify:** FixFlow suggests a category and priority. The
    administrator can change them.
3.  **Review:** The administrator checks the report and confirms its
    priority.
4.  **Assign:** The administrator assigns an available, suitably skilled
    technician.
5.  **Work:** The technician inspects the issue and updates progress.
6.  **Resolve:** The technician records the work performed and marks the
    job as resolved, pending verification.
7.  **Verify:** The reporter or administrator confirms the repair. If it
    is not fixed, the issue is reopened.
8.  **Learn:** FixFlow updates the asset's maintenance history and
    checks for recurring faults.
9.  **Analyze:** Dashboards summarize workload, resolution time,
    downtime, repeat issues, and recorded costs.

## 6. Functional Requirements

### P0 --- Must Have for the Hackathon MVP

#### FR-01: Authentication and organization

-   Provide sign-in and role-based access.
-   Users belong to an organization.
-   Users must only access data belonging to their organization.
-   Provide demo accounts or a simple demo login for judging.

#### FR-02: Smart fault reporting

-   Submit a title, description, category, location, and optional image.
-   Allow an optional asset selection.
-   Generate a unique complaint/ticket ID.
-   Record the reporter and submission time.
-   Validate required fields and show clear success/error feedback.

#### FR-03: Complaint management

-   Admin can view, search, filter, and open complaints.
-   Filters include status, priority, category, location, and date.
-   Admin can update priority and assign a technician.
-   Every status or assignment change is recorded in an activity
    history.

#### FR-04: Technician task management

-   Technician sees assigned tasks.
-   Technician can update status: Assigned, In Progress, Pending Parts,
    or Resolved --- Awaiting Verification.
-   Technician can add diagnosis, repair notes, parts used, and optional
    evidence.
-   Technician cannot access unrelated organizations' tasks.

#### FR-05: Repair verification

-   Reporter or administrator can mark a repair as verified.
-   If the problem remains, they can reopen it with a reason.
-   A verified repair becomes Closed.
-   Record who verified or reopened the issue and when.

#### FR-06: Asset register and QR equipment passport

-   Admin can create and edit assets.
-   Asset fields: asset ID, name, category, location, make/model
    (optional), installation date (optional), and status.
-   Generate a unique QR code for each asset.
-   Scanning a QR code opens that asset's details and maintenance
    history, subject to access permissions.
-   For the MVP, QR codes may link to an asset detail page inside the
    application.

#### FR-07: Recurring fault detection

-   Detect repeated complaints linked to the same asset.
-   Use a clear, explainable rule such as multiple reports for the same
    asset and category within a configurable time window.
-   Show the matching previous complaints and dates.
-   Display a "Recurring issue" warning for admin and technician.
-   Do not claim that the system has identified a definitive root cause.

#### FR-08: Dashboards and analytics

-   Reporter dashboard: submitted complaints and current statuses.
-   Admin dashboard: open complaints, unassigned jobs, overdue jobs,
    priority distribution, and technician workload.
-   Technician dashboard: assigned, in-progress, and completed jobs.
-   Management dashboard: total downtime recorded, average resolution
    time, recurring faults, and recorded maintenance costs.
-   All metrics must be calculated from actual application records. Show
    an empty state when data is unavailable.

#### FR-09: Notifications and activity history

-   Show in-app notifications for assignment, status changes,
    verification, and reopening.
-   Maintain a time-stamped activity timeline for each complaint.
-   Email, SMS, and push notifications are outside the MVP unless time
    permits.

### P1 --- Add if Time Permits

#### FR-10: AI fault classification

-   Suggest a complaint category and priority from the reporter's text.
-   Explain the reason for the suggestion briefly.
-   Allow the administrator to accept or override the suggestion.
-   If AI is unavailable, provide a manual workflow.

#### FR-11: AI technician assistant

-   Provide relevant troubleshooting guidance based on the issue
    description and available historical repair notes.
-   Show the source history used for a suggestion where possible.
-   Label suggestions as guidance, not confirmed diagnoses.
-   A technician remains responsible for inspection and repair
    decisions.

#### FR-12: Downtime and cost tracking

-   Allow technicians/admins to enter downtime duration and repair/parts
    cost.
-   Show totals and trends using recorded values.
-   Clearly distinguish entered values from estimates.

#### FR-13: Preventive maintenance reminders

-   Allow an administrator to set a maintenance interval or next
    inspection date for an asset.
-   Show upcoming and overdue maintenance tasks.

### Future Scope --- Not Required for MVP

-   Predictive failure-risk modelling using a sufficiently large,
    reliable dataset.
-   Advanced root-cause analysis.
-   Maintenance budget optimization.
-   Automated spare-parts inventory and procurement.
-   Advanced technician scheduling and route optimization.
-   Multi-branch benchmarking and enterprise integrations.
-   Automated SLA policies and escalation rules.

## 7. Priority Rules

For the MVP, use an explainable priority suggestion rather than opaque
AI-only decisions.

Suggested levels: - **Critical:** Issue creates an immediate safety
concern or stops a critical operation. Escalate to an authorized
administrator immediately. - **High:** Major disruption affecting an
important facility or many users. - **Medium:** Noticeable disruption
with a reasonable workaround. - **Low:** Minor issue with limited
impact.

The system may suggest a level using impact, urgency, and number of
people affected. An administrator must be able to review and override
it. Safety-related reports should be visibly flagged for prompt human
review; the app must not make safety decisions automatically.

## 8. Complaint Status Model

Use the following statuses:

1.  **Submitted** --- report received.
2.  **Under Review** --- administrator is reviewing it.
3.  **Assigned** --- technician assigned.
4.  **In Progress** --- work has started.
5.  **Pending Parts** --- work is waiting for parts or an external
    dependency.
6.  **Resolved --- Awaiting Verification** --- technician says the work
    is complete.
7.  **Closed** --- repair verified.
8.  **Reopened** --- issue remains or has returned.

Store status history rather than overwriting the previous status without
a record.

## 9. Key Screens

1.  Login / Demo Login
2.  Role-based Dashboard
3.  New Fault Report
4.  My Complaints
5.  Complaint Details and Activity Timeline
6.  Admin Complaint Queue
7.  Technician Task Board
8.  Asset Register
9.  Asset Details / QR Passport
10. Recurring Faults
11. Analytics and Reports
12. User / Organization Settings

## 10. Data Model

Recommended core entities:

### Organization

-   id
-   name
-   organization_type (Campus, Industry, Office, Other)
-   created_at

### User

-   id
-   organization_id
-   name
-   email
-   role (Reporter, Admin, Technician, Management)
-   skills (optional; mainly for technicians)
-   created_at

### Location

-   id
-   organization_id
-   name
-   building
-   floor
-   area

### Asset

-   id
-   organization_id
-   asset_code
-   name
-   category
-   location_id
-   make_model (optional)
-   installation_date (optional)
-   status
-   created_at

### Complaint

-   id
-   organization_id
-   reporter_id
-   asset_id (nullable)
-   location_id
-   title
-   description
-   category
-   priority
-   status
-   image_url (optional)
-   assigned_technician_id (nullable)
-   created_at
-   updated_at
-   resolved_at (nullable)
-   closed_at (nullable)

### WorkLog

-   id
-   complaint_id
-   technician_id
-   diagnosis
-   work_performed
-   parts_used (optional)
-   downtime_minutes (optional)
-   repair_cost (optional)
-   evidence_url (optional)
-   created_at

### StatusHistory

-   id
-   complaint_id
-   changed_by
-   old_status
-   new_status
-   note (optional)
-   created_at

### Verification

-   id
-   complaint_id
-   verified_by
-   result (Verified, Reopened)
-   reason (optional)
-   created_at

### Notification

-   id
-   user_id
-   complaint_id
-   message
-   is_read
-   created_at

## 11. Suggested Technology Stack

Use a simple, hackathon-friendly stack. The team may substitute
equivalent tools if already configured.

-   **Frontend:** React + Vite
-   **Styling:** Tailwind CSS
-   **Backend / Database:** Supabase (PostgreSQL)
-   **Authentication:** Supabase Auth
-   **Image storage:** Supabase Storage
-   **AI:** Google Gemini API, called securely from a server-side
    function
-   **QR codes:** A QR-code generation library
-   **Charts:** Recharts or an equivalent chart library
-   **Version control:** GitHub
-   **Deployment:** Vercel

Do not expose database service-role keys or AI API keys in frontend
code. Configure row-level security so users can only access permitted
organization data.

## 12. UI / UX Requirements

-   Modern, clean, professional operations dashboard.
-   Responsive on desktop, tablet, and mobile.
-   Clear role-specific navigation.
-   Use consistent colors for complaint statuses and priorities.
-   Make the primary action (report issue, assign task, update status)
    easy to find.
-   Use tables for admin queues and cards for summary metrics.
-   Include loading, empty, success, and error states.
-   Use realistic demo data, but label it as demo data.
-   Avoid decorative charts that do not represent real stored values.
-   Maintain readable contrast, clear labels, and accessible form
    controls.

## 13. Security and Reliability

-   Enforce role-based permissions on the server/database, not only by
    hiding frontend buttons.
-   Enforce organization-level data separation.
-   Validate and sanitize user input.
-   Restrict image upload type and size.
-   Keep API keys on the server side.
-   Record important status and assignment changes.
-   Do not allow reporters to edit verified repair records.
-   Do not present AI suggestions as certain facts.
-   Provide useful error messages and prevent duplicate form
    submissions.

## 14. MVP Scope and Build Order

Build in this order:

1.  Project setup, shared layout, and demo authentication.
2.  Database schema and organization/role permissions.
3.  Reporter fault submission.
4.  Admin complaint queue, review, and assignment.
5.  Technician task workflow and work logs.
6.  Repair verification and reopening.
7.  Asset register and QR asset pages.
8.  Recurring fault detection using history-based rules.
9.  Role-specific dashboards and analytics.
10. AI classification or assistant only after the core workflow works.
11. Testing, demo data, and deployment.

**MVP rule:** A complete report-to-repair-to-verification workflow is
more important than implementing every advanced feature.

## 15. Demo Scenario

Use one organization with sample users and assets.

1.  A reporter scans the QR code on a classroom projector.
2.  They submit "Projector is not displaying" with a short description
    and photo.
3.  The admin sees the report, reviews its suggested priority, and
    assigns a technician.
4.  The technician opens the task, checks the asset's previous
    maintenance history, adds a work note, and marks it resolved.
5.  The reporter verifies the repair and the complaint closes.
6.  Later, another similar complaint is submitted for the same
    projector.
7.  FixFlow flags the repeated issue and shows the earlier complaint,
    helping the admin request a deeper inspection.
8.  The dashboard updates the complaint, resolution, recurrence, and
    downtime metrics based on the demo records.

## 16. Acceptance Checklist

The MVP is ready to demonstrate when:

-   [ ] Users can sign in using the demo roles.
-   [ ] A reporter can submit a complaint with required details.
-   [ ] An admin can view, filter, prioritize, and assign complaints.
-   [ ] A technician can update task status and add a work log.
-   [ ] A completed repair can be verified or reopened.
-   [ ] Asset records and QR links work.
-   [ ] Asset maintenance history is visible to permitted users.
-   [ ] Repeated faults are flagged using an explainable rule.
-   [ ] Dashboards show values derived from stored records.
-   [ ] Organization and role permissions are enforced.
-   [ ] The application works on desktop and mobile.
-   [ ] The deployed demo has sample data and no exposed secrets.

## 17. Out of Scope

The hackathon MVP does not need: - Native Android/iOS applications. -
Payment processing. - Full ERP, HR, or procurement integration. -
Guaranteed AI diagnosis or guaranteed failure prediction. - Automatic
control of physical equipment. - Replacement for qualified safety
inspections or professional maintenance decisions.

------------------------------------------------------------------------

**Product principle:** FixFlow should make every maintenance issue
traceable, every repair accountable, and recurring problems visible.
