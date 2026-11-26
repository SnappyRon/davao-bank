# Davao Bank mobile app — user guide

**Academic capstone project.** This app is a simulated mobile bank that uses play money (₱). All transfers happen only between Davao Bank accounts. It is not a real bank.

---

## Getting started

### On first launch

When you open the app, you may see a short welcome tour (shown once). You can skip it at any time. The tour introduces how the app works and reminds you that money shown is simulated.

### Sign in and accounts

- **Sign in** with the email and password you registered.
- **Create an account** if you are new. You will be asked for your name, an optional mobile number, email, and a password (at least 6 characters). You must confirm your password.
- **Confirm your email** before you can use the full app. After signing up, check your email for a confirmation link. In the app you can request another confirmation email (there is a short wait between resends). When you tap **I’ve verified my email**, the app refreshes your session.
- **Forgot your password?** Use the “Forgot your password?” link on the sign-in screen. Enter your email and follow the reset link sent to you, then sign in again.

### Two-step verification (authenticator app)

You can turn on **two-step verification** from **Profile → Security → Two-step verification**. You will scan a QR code (or copy a setup key) into an authenticator app (for example Google Authenticator, 1Password, or iCloud Keychain), then enter a 6-digit code to finish. When it is on, the app tells you a code from your authenticator app is required for sensitive actions such as sending money, cashing out, or paying bills. You can turn it off later by confirming with a fresh code from your app (turning it off blocks sending money until you set it up again).

### Security prompts while using the app

Depending on what you do and your settings, the app may ask you to confirm with **your device biometrics** (Face ID or fingerprint) and/or a **password** or **authenticator code** before allowing certain actions. If something cannot be completed because of a security check, read the message on screen and try again when you are ready.

### If your account is suspended

If your profile is marked as suspended, the app shows a suspended screen and you cannot use the main features until an administrator restores access.

---

## Home and your accounts

- The **Home** tab shows a balance card for your accounts. You can **hide or show balances** (eye control). When hidden, amounts appear masked.
- **My accounts** lists your accounts (for example savings and checking) with labels and balances.
- **Account detail** shows an account’s label, type, number (you can copy it), balance, and recent transaction history. You can also open activity filtered to that account from related actions.

---

## Moving money

### Transfers (between Davao Bank accounts)

Go to **Transfer** from Home or More. The flow is step by step:

1. **Recipient** — choose **Saved** recipients, one of **My accounts** (move money between your own accounts), or enter another **Davao Bank account number** (10 digits). You can save a recipient for next time and give it a nickname.
2. **Amount and timing** — enter an amount (quick chips are available), an optional note (up to 60 characters), and when to send: **now**, **scheduled**, or **recurring** (you choose schedule details when offered).
3. **Review** — check who you are sending to, the account, note, timing, and (when sending now) an estimated balance after. Fees shown in the app are **free** in this prototype. You can change the source account if you have more than one. The app may check the account holder name during review.
4. **Success** — you see confirmation. For immediate transfers you may see “Balance now” and options such as **Send again** or sharing a receipt where available.

You can manage **saved recipients** and **scheduled payments** from Profile → Money.

### Paying bills

Go to **Pay bills** from Home or More:

1. **Choose a biller** — search or pick a category (Electricity, Water, Internet, Mobile). You may see saved billers you can edit or remove.
2. **Reference** — enter the reference shown on your bill (the label and format hint come from the app; the app does not show technical patterns). Some billers let you save details (nickname, due day, reminder preference) after paying.
3. **Review** — confirm the biller, reference, when, and balance after (for now). Fees shown are **free** in this prototype.
4. **Success** — confirmation screen; you can save the biller for next time if offered.

### QR codes

Open **QR** from Home or More (three tabs):

- **My QR** — show a QR code for receiving money into a chosen account. You can add an optional requested amount and note. The QR is meant for **Davao Bank users only** in this app.
- **Scan QR** — use your camera to scan a Davao Bank QR code. If camera access is denied, you can type an account number instead. Align the code inside the frame.
- **Request money** — send a payment request to another Davao Bank customer by entering their account number, amount, and an optional note. The app states that names are not shown in notifications, only account numbers. You can view incoming and outgoing requests under **Payment requests** in Profile → Money.

---

## Cards

Open **Cards** from the app menu (for example under More services or a card entry point). You can:

- View your **digital debit cards**.
- Open **card detail** to **freeze or unfreeze** a card, adjust **spending limits** (where shown), and manage **card secrets** (card number, expiry, security code) which are masked until you choose to reveal them for a short time; you can copy details to the clipboard when allowed.
- Use **Add to Apple Wallet** where the option appears.
- View or pay a **card statement** from the related screen when available.

If a card is frozen, the app will explain that you must unfreeze it before using it for payments where that rule applies.

---

## Foreign exchange (FX)

Open **FX reference rates** from Home or More. This section shows **reference rates** (for example USD/PHP, EUR/PHP, JPY/PHP) with charts over time periods such as 1 week, 1 month, 3 months, or 1 year (there is no 1-day view in the app). You can:

- See recent rates and a simple chart you can scrub.
- Use the **converter** to estimate amounts between Philippine pesos and the selected currency using the displayed reference rate. Rates can be marked **stale** if they are old; conversions are **indicative only** and the app reminds you this is not a live money-exchange service.

Rates come from external reference data shown in the app; treat them as informational for this prototype.

---

## Savings, planning, and calculators

From **More services** you can open:

- **Savings goals** — create and track goals toward an amount (play money context).
- **Time deposit planner** — explore example time deposit amounts and terms (informational tool).
- **Installment calculator** — estimate installments for a given amount and term (informational tool).

These tools help you plan; they do not move real money by themselves except through normal app actions where explicitly stated.

---

## Service requests and appointments

### Service requests

Under **Service requests** you can submit requests (for example statements, certificates, card replacement, account updates, or remit status checks, depending on what is available) and track their status. Open from More services or the Profile/menu paths shown in the app.

### Branch appointments

Under **Branch appointments** you can book a visit by choosing a **branch**, **date**, **time slot**, and **purpose**, then reviewing and confirming. You can also view your appointments.

---

## Security center (Bantay)

**Bantay** is the app’s security assistant. Open **Bantay security center** from **Profile → Security** (also linked from security notices). There you can review security-related settings shown in the app, such as **daily transfer limits** and protections described on screen.

Key points shown in the app:

- If your account is **protectively frozen** by Bantay, you will see messages explaining that money is frozen for your protection. You may be asked to confirm **“It’s me”** in the security center when that flow is available.
- **Security activity** shows a timeline of security events.
- **Bantay chat** lets you talk with the assistant. The app shows a note that **Bantay AI can make mistakes** and **cannot move money**.
- A **monthly summary** screen may be available from the security area.

If you tap a **protective lock** notice in your inbox, the app takes you to the Bantay security center.

---

## Inbox and notifications

The **Inbox** tab lists notifications (money sent/received, bills paid, transfers reversed, account alerts, payment requests, scheduled payment results, and security notices such as a protective freeze). Tap an item to open related details (for example a receipt, a payment request screen, or the Bantay security center for a freeze notice). You can mark items read or **mark all read**.

If a receipt is not available, the app shows a clear message instead.

---

## Profile and settings

From the **Profile** tab you can:

- See your name, email, and verification/admin status badges.
- Open **Saved recipients**, **Scheduled payments**, **Payment requests**, **Statements/export**, and **More services**.
- Open **Bantay security center**, **Two-step verification**, **App lock** (lock after time in background), **biometric confirmation** for supported actions (if set up on your phone), and **Change password**.
- Update **Personal details**, toggle **Hide balances**, read **About**, and **Sign out**.

---

## Help and honesty about this app

- This is a **prototype for learning and demonstration**. Do not treat it as a real bank account.
- If something does not work as expected, try again with a good connection. Errors shown in the app are written to be understandable; if a message mentions trying again later, follow that advice.
- For safety, never share one-time codes or passwords with anyone.
