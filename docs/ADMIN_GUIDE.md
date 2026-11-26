# Davao Bank staff console — admin guide

**Academic capstone project.** The staff console is an administrative web app for a simulated bank using play money (₱). It is not a real bank’s production system.

---

## How to sign in (admin web app)

The admin app is at the **Staff console** (web). On the sign-in page you enter your **staff email address** and **security password**, then choose **Sign in to Staff Console**.

After you sign in, the system checks your profile role. Only users with the **admin** role may use this console. If your account is not an admin, you are signed out and see an access-denied message.

If your account has two-factor authentication set up, you are guided through **MFA verification** (`/mfa/verify`) when required; otherwise you may be prompted to complete **MFA setup** (`/mfa/setup`) according to the app’s flow.

Use a secure, private computer and sign out when finished.

---

## What you see on the dashboard

After signing in you land on the **Staff console dashboard**. The header shows live operations across accounts, transactions, security, and staff activity (as described on screen). From the dashboard you can use quick actions such as:

- **Export CSV** — download transaction data via the export link.
- **Balance adjustments** — go to the accounts area to review accounts and make adjustments as allowed.
- **Security cases** — go to the security cases list.

The console also provides navigation to areas listed below (names may appear slightly differently in the UI, but the functions match these topics).

---

## Users and customers

**Users & customer directory** lets staff review customer profiles, enforcement status (for example suspensions), and related account information shown in the console. Typical tasks include:

- Finding a customer and reviewing their profile details shown on screen.
- Seeing which accounts belong to a customer (as listed in the directory view).
- Understanding whether multi-factor authentication is reported as set up for customers in the directory view (when shown).

Changes that affect money or account state should follow your team’s procedures and any in-app warnings.

---

## Accounts and balance adjustments

From the dashboard or navigation you can open the **accounts** area to review accounts and perform **balance adjustments** where the product allows (for example correcting records in this simulated environment). Always confirm the customer and account before saving changes.

---

## Transactions and statements

- **Transactions** pages let staff review transaction history and search or filter as provided.
- **Export** (CSV) from the dashboard downloads transaction data for reporting or review in this prototype context.

---

## Security cases (Bantay alerts)

Open **Security cases** from the dashboard or navigation. This area lists cases tied to **Bantay** security alerts. You can filter by status when that option is shown.

On a case you can review details, verify information with the customer through your normal support process, and **resolve** or take the actions the console provides (for example recording outcomes). Follow the on-screen steps and any internal policy your course or team requires.

---

## Unlocking accounts (staff-assisted unlock)

When a customer is locked out in ways that require staff help (for example after certain security events), the console may provide tools to review the situation and perform an **unlock** action if you are authorized. Only take unlock actions after you have verified the customer’s identity using your approved process.

---

## Incident switch (bank-wide pause)

If the product includes a **bank-wide pause / incident switch** in the admin tools, use it only when directed by your instructor or project lead. Turning protections or pauses on or off can affect all customers’ ability to use money features. Document actions in your team notes as required.

---

## Service requests

**Service requests** lets staff view and work on customer requests submitted in the mobile app (such as statements, certificates, card replacement, account updates, or remit status checks, depending on what is enabled). Update statuses and add notes only as the workflow allows.

---

## Branch appointments

**Branch appointments** lets staff view and manage appointment bookings (branch, date, time, purpose) created by customers.

---

## Billers and schedules

- **Billers** pages let staff manage biller records used in the app (names, categories, reference labels, and related settings shown in the console).
- **Schedules** pages show scheduled or recurring payment–related items that staff can review (subject to what the console exposes).

---

## Audit trail

The **Audit trail** (compliance/audit section) shows an **append-only** record of significant administrative and system actions in this prototype (such as admin actions, money-related events, and profile changes, as recorded). Use it to review who did what and when. Do not rely on it as a legal system of record outside this academic project.

---

## Tips for safe use

- Only perform actions you are authorized to do.
- Verify customer identity through your approved channels before unlocking accounts or making sensitive changes.
- Remember this is **simulated money**; balances and outcomes are for learning and testing.
- Sign out when you leave the console.
