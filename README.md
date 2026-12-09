# Food Donation Connect

A full-stack surplus food redistribution platform connecting restaurants, college canteens, and food donors with verified community organizations to reduce food waste, enforce food safety transparency, and track reservations and pickups end-to-end.

## 1. Project Overview & Goals

Food Donation Connect enables food kitchens to publish surplus meals with preparation timestamps, pickup deadlines, food categories, and allergen disclosures while ensuring only administrator-verified community organizations can reserve portions atomically.

## 2. Architecture & Technology Stack

- **Frontend:** React 19, Vite 8, Tailwind CSS v4, Lucide Icons
- **Backend:** Node.js, Express (`server.ts`), Firebase Admin token verification & Demo Mode HMAC-SHA256 Bearer authentication
- **Database & Auth:** Firebase Authentication (Google Sign-In) & Cloud Firestore (with server-backed Demo Mode fallback when `VITE_FIREBASE_*` is absent)
- **AI Assistant:** Server-side `@google/genai` (`gemini-4-hydrogen`) generating editable description drafts, with automatic **AI Demo – Mock Mode** fallback
- **Testing:** Node built-in `node:test` runner via `tsx` + headless Chromium Playwright CLI checks

## 3. Prerequisites & Installation

```bash
npm install
```

Run in development on port `3000`:

```bash
npm run dev
```

Build and run in production:

```bash
npm run build
npm start
```

## 4. Environment Variable Configuration

Configure environment variables in your host secrets or `.env` (never expose secrets in frontend bundles):

| Variable | Scope | Description |
| :--- | :--- | :--- |
| `GEMINI_API_KEY` | Server | Enables live Gemini AI editable donation drafts via `/api/ai/generate-description`. |
| `SESSION_SECRET` | Server | Signs Demo Mode Bearer tokens (defaults to an ephemeral per-process CSPRNG secret). |
| `PORT` | Server | HTTP port (defaults to `3000`). |
| `VITE_FIREBASE_API_KEY` | Client & `/api/config` | Firebase Web API key. |
| `VITE_FIREBASE_AUTH_DOMAIN` | Client & `/api/config` | Firebase Auth domain. |
| `VITE_FIREBASE_PROJECT_ID` | Client & Server | Firebase project ID (`food-donation-connect`). |
| `VITE_FIREBASE_APP_ID` | Client & `/api/config` | Firebase Web App ID. |
| `VITE_FIREBASE_STORAGE_BUCKET` | Optional | Firebase storage bucket. |
| `VITE_FIREBASE_MESSAGING_SENDER_ID` | Optional | Firebase messaging sender ID. |
| `VITE_FIREBASE_DATABASE_ID` | Optional | Firestore database ID (defaults to `(default)`). |

## 5. Firebase Setup Instructions

1. Enable **Google Sign-In** under **Firebase Authentication -> Sign-in method**.
2. Add your local, preview, and production hostnames under **Authentication -> Settings -> Authorized domains**.
3. Create a Cloud Firestore `(default)` database.
4. Publish `/firestore.rules` under **Firestore Database -> Rules**.
5. Create an `/admins/{uid}` document in Firestore for administrator accounts (server/console managed only).

## 6. Database Schema Overview

Canonical schema is tracked in `/firebase-blueprint.json`:

- **`/admins/{userId}`**: Server-managed admin allowlist (`id`, `email`, `granted_by`, `created_at`). Zero client read/write access.
- **`/users/{userId}`**: User profiles (`id`, `name`, `email`, `role` [`donor` | `organization` | `admin`], `organization_name`, `is_demo`, `created_at`). Self-registration permits `donor` or `organization` only.
- **`/organizations/{orgId}`**: Community organizations (`id`, `name`, `verified`, `user_id`, `contact`, `address`, `registration_number`, `notes`, `verification_status` [`unsubmitted` | `pending` | `verified` | `rejected`], `is_demo`, `created_at`, `updated_at`).
- **`/donations/{donationId}`**: Surplus food listings (`id`, `donor_id`, `donor_name`, `food`, optional `category`, `portions`, `available_portions`, `prepared_at`, `pickup_end`, `allergens`, `description`, `pickup_location`, `image_url`, `status`, `last_reservation_id`, `is_demo`, `created_at`, `updated_at`).
- **`/reservations/{reservationId}`**: Atomic claims (`id`, `donation_id`, `organization_id`, `organization_name`, `organization_user_id`, `donor_id`, `portions`, `status` [`reserved` | `completed` | `cancelled`], `is_demo`, `created_at`, `completed_at`).

## 7. Roles & Permissions

- **Donor:** Publish food donations, generate editable AI description drafts, edit/cancel own donations, view incoming reservations, and track pickup completion.
- **Community Organization:** Submit verification application, browse/filter food (category, deadline, allergen exclusion, search), confirm atomic reservations once verified, track reminders in **My Pickups**, and mark collections **Completed** or **Cancelled**.
- **Admin:** Approve or reject organization applications, oversee/cancel donations, audit reservations, and monitor chronological platform activity.
- **Profile & Account Settings (`/profile`):** Allows users to view assigned role/verification status and update display `name` / `organization_name` without altering protected roles.

## 8. Organization Verification Workflow

1. Organization signs in and completes `/verification` (organization name, contact, registration ID, distribution address, transport capacity).
2. Submission forces `verified: false` and `verification_status: 'pending'` in `firestore.rules` and `server.ts`.
3. Only Admins can set `verified: true` (`verification_status: 'verified'`) or `'rejected'`.
4. Unverified/pending/rejected organizations are blocked in both the UI and Firestore/Express transaction checks (`403 UNVERIFIED_ORG`).

## 9. Admin Authorization Mechanism

- Client Firestore rules enforce `isAdmin()` via `/admins/{request.auth.uid}` or the verified bootstrapped owner email (`satendra839297@gmail.com`).
- Registration UI (`LoginPage.tsx`), `ensureGoogleUserProfileInFirestore`, `POST /api/auth/register`, and `firestore.rules` strictly prohibit users from selecting or escalating themselves to `'admin'`.

## 10. Firestore Security Rules Summary

`/firestore.rules` enforces default deny, verified email sign-in (`isSignedIn()`), strict allowlists (`hasOnly` + `affectedKeys().hasOnly`) on all collections, atomic coupling between `/donations/{id}` and `/reservations/{id}` via `existsAfter()` / `getAfter()`, and strict PII isolation on `/users` and `/organizations`.

## 11. Demo / Seed Scenario Instructions

When `VITE_FIREBASE_*` is absent, the backend seeds simulation data in `.data/fdc-store.json` with accounts (`Campus North Canteen`, `Artisan Hearth Bakery`, `GreenPlate Community Kitchen` [verified], `New Hope Pantry` [pending], `Dr. Priya Nair` [admin]). Click **Reset Demo Data** or `POST /api/demo/reset` to restore the initial scenario.

## 12. Gemini AI Behavior (Real vs Mock Mode)

- **Real Mode (`GEMINI_API_KEY` configured):** `POST /api/ai/generate-description` calls `gemini-4-hydrogen` via `@google/genai` and returns an editable draft labeled `Gemini AI Draft`.
- **Mock Mode (no `GEMINI_API_KEY`):** Returns a deterministic rule-based draft clearly labeled `AI Demo – Mock Mode Draft`. In both modes, drafts are editable suggestions requiring donor review before publishing.

## 13. Verification Results

Run unit tests and typechecks:

```bash
npm test
npm run lint
npm run build
```

Latest verification status:
- Unit tests (`src/shared/domain.test.ts` & `src/lib/firestoreError.test.ts`): **PASS** (17/17 tests)
- TypeScript (`npm run lint`) & Vite build (`npm run build`): **PASS**
- Express reservation, role-isolation, and admin-block HTTP flow: **PASS**
- Playwright headless UI inspection (`1440px`, `768px`, `375px` across `/`, `/donations`, `/login?intent=donor`, `/privacy`): **PASS** (0 console errors, 0 horizontal overflow)
- Live interactive Google Sign-In popup with real Firebase console accounts in headless browser: **NOT TESTED** (requires manual interactive Google OAuth sign-in)

## 14. Deployment Instructions

1. Provision a Node.js host (such as Cloud Run) with `PORT=3000`.
2. Configure environment variables (`GEMINI_API_KEY`, `SESSION_SECRET`, and `VITE_FIREBASE_*` if using Firebase).
3. Deploy `/firestore.rules` to your Firebase project (`firebase deploy --only firestore:rules` or via Firebase Console) and create `/admins/{uid}` for administrator users.
4. Run `npm run build` followed by `npm start`.
