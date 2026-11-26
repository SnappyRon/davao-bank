# Davao Bank — security overview (plain language)

**Academic capstone project.** This document describes security ideas in the product at a high level. It does **not** list secrets, passwords, API keys, or internal detection thresholds.

---

## What this system is

Davao Bank is a **simulated mobile banking prototype** with play money (₱). It uses a web admin console and a mobile app backed by a hosted database and authentication service. The goal is to demonstrate banking-style flows and safeguards in a learning environment, not to operate real financial services.

---

## Access control (who can see what)

- **Row-level security (RLS)** is used on the database so that, in normal operation, customers can only access their own data (such as their accounts, transactions, and related records) according to the rules defined for the product.
- **Admin access** to the staff console requires an account with the **admin** role. The web app checks role after sign-in and will sign out users who are not admins.
- **Service-role or privileged operations** exist for controlled server-side tasks (for example certain background or administrative jobs). These are not available to normal app users through the client.

---

## Sign-in and step-up confirmation

- Users sign in with **email and password** through the authentication service.
- **Email confirmation** may be required before full use of the app.
- **Two-step verification (TOTP)** can be enabled using an authenticator app. When enabled, the product is designed so that sensitive actions (such as sending money, cashing out, or paying bills) require an additional confirmation step using a code from the authenticator app.
- The mobile app may also use **device biometrics** (Face ID or fingerprint) and/or app-level lock behavior depending on user settings and the action being taken. These are convenience and protection layers on the device; they work together with server-side rules.
- **App lock** can require re-authentication after the app is in the background for a period (as shown in settings).

---

## Bantay (AI security assistant)

- **Bantay** is an in-app assistant that explains security and account protection topics. It is meant to help customers understand alerts and options.
- The app states that **Bantay AI can make mistakes** and **cannot move money**.
- Bantay-related features include surfaces such as the **security center**, **security activity timeline**, and **chat**. Staff may review related **security cases** in the admin console.

---

## Protective freeze (customer account protection)

If the system applies a **protective freeze** to a customer account (for example after concerning activity is detected by product logic), the app may show that money is frozen for protection and guide the customer through steps such as confirming identity in the security center when available. Staff can assist through support channels and, where tools exist, through admin workflows.

---

## Bank-wide pause / incident mode (operational)

The product may include an **incident or pause mechanism** controlled by administrators (for example a bank-wide pause). When enabled, it can limit certain money-moving actions to reduce risk during an incident. This is an operational control, not something customers turn on themselves.

---

## Audit and accountability

- The system records **audit/log entries** for important actions (administrative changes, money-related events, and other tracked activities, as implemented). Admins can review an **audit trail** in the staff console.
- Logs are intended to be **append-oriented** in design for review purposes in this prototype; treat them as a learning tool, not a legal compliance system for real banking.

---

## Backups and data handling (high level)

- Production-like data is stored in a hosted database service. **Backups and recovery** depend on that platform’s capabilities and project configuration; this document does not publish backup schedules or credentials.
- Customers should not share passwords, one-time codes, or authenticator secrets with anyone. Staff should verify identity through approved channels before taking sensitive account actions.

---

## AI and chat limits

- AI features (including Bantay chat) are for **guidance only**. They may be incorrect or incomplete.
- AI features **do not transfer money** on the customer’s behalf in the intended design; money moves only through the app’s defined flows and server-enforced rules.
- Do not paste sensitive secrets into chat. Assume this is a demo environment and avoid sharing real banking credentials from other institutions.

---

## What this overview does not cover

- No secrets, tokens, private keys, or passwords.
- No step-by-step exploit instructions.
- No internal scoring formulas or exact fraud-detection thresholds.

If you need deeper technical detail, refer to the project’s internal security review documents stored in the repository (for maintainers), not this user-facing overview.
