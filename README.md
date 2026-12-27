# MediAssist — React + Express + MongoDB

MediAssist is a medical assistance platform for medicine availability, nearby pharmacies, blood donor search, emergency blood requests, notifications, and user profiles.

## Technology stack
- Frontend: React.js, TypeScript, Vite, Bootstrap 5, Tailwind CSS, Lucide React
- Backend: Node.js, Express.js, REST API, JWT authentication
- Database: MongoDB with Mongoose; MongoDB Compass can be used as the GUI
- Maps: OpenStreetMap JavaScript API (optional API key)
- Notifications: Firebase Cloud Messaging (optional Firebase Web App configuration)
- Testing: Postman can test `/api/*` endpoints
- Deployment: Firebase Hosting for the frontend, or Heroku/AWS for the Node/Express application

## Run locally
1. Install Node.js 18+ and MongoDB Community Server, or use MongoDB Atlas.
2. Open two terminals OR use the combined command below.
3. From this folder run:

```bash
npm install
cd server && npm install && cd ..
npm run seed
npm run dev
```

The frontend runs at `http://localhost:5173` and the Express API at `http://localhost:5000`.

### MongoDB Compass
Connect Compass to `mongodb://127.0.0.1:27017` and open the `mediassist` database.

### Optional OpenStreetMap
Put your OpenStreetMap JavaScript API key in `.env` as `No OpenStreetMap API key=...`.

### Optional FCM
Create a Firebase Web App and fill the `VITE_FIREBASE_*` values plus `VITE_FIREBASE_VAPID_KEY`. The app stores browser FCM tokens in MongoDB. The service worker contains placeholders that should be replaced with the same Firebase config before production use.

### Demo donor accounts
Seeded donor accounts use password `donor12345`, e.g. `donor1@mediassist.app`.

## Postman
Useful endpoints:
- `GET /api/health`
- `POST /api/auth/signup`
- `POST /api/auth/login`
- Authenticated data: `GET /api/data/medicines`, `/api/data/pharmacies`, `/api/data/profiles`, `/api/data/blood_requests`, `/api/data/notifications`

Use `Authorization: Bearer <access_token>` for authenticated endpoints.

## Real-app improvements in this version

- Live backend/database status on the dashboard.
- One-click dashboard refresh.
- Donor availability can be switched directly from the dashboard.
- Browser geolocation can be saved from **My Profile**.
- Pharmacy finder can use current location and sort pharmacies by distance.
- Blood donor search can use current location and sort donors by distance.
- OpenStreetMap links remain available when a Maps API key is not configured.
- Root-level `npm run seed` now works from the `project` directory.

### Recommended local run

1. Start MongoDB (MongoDB Compass can be used to verify the connection).
2. From the folder containing the root `package.json` run:
   - `npm install`
   - `cd server`
   - `npm install`
   - `cd ..`
   - `npm run seed`
   - `npm run dev`
3. Open `http://localhost:5173/`.
4. The API runs on `http://localhost:5000/`.

## Emergency donor response workflow

The emergency blood module now supports an end-to-end donor response flow:

1. A requester creates an open blood request.
2. The backend matches donors using blood group, city, `is_donor=true`, and `is_available=true`.
3. Matching donors receive an in-app notification.
4. If Firebase Admin and browser FCM are configured, matching donors can also receive a push notification.
5. A donor can choose **I'm Available** or **Can't Help** from the Notifications page.
6. The donor response is stored in the `BloodResponse` collection.
7. The requester receives a notification about the donor's response and can see responding donors, their blood group/city/phone, and call them from the Blood Requests page.

### Testing with two accounts

Use two accounts for a reliable demo:

- **Requester account:** create an emergency request, for example B+ in Bengaluru.
- **Donor account:** set the profile to B+, Bengaluru, `I am a donor`, and `Available`.
- Log in as the requester and create the request.
- Log in as the donor and open **Notifications**.
- Select **I'm Available**.
- Return to the requester account and open **Emergency Blood Requests**. The donor should appear under **Donor Responses**.

### Firebase push notifications

Firebase push is optional. In addition to the existing frontend Firebase variables, the server needs `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, and `FIREBASE_PRIVATE_KEY`. The browser also needs `VITE_FIREBASE_VAPID_KEY`. If these values are not configured, the database/in-app notification and donor-response workflow still work normally.


## Advanced feature: Prescription OCR

The updated app includes **Scan Prescription** in the common dashboard. It uses Tesseract.js in the browser to:
- upload/capture a prescription image;
- extract readable text with an OCR confidence score;
- match detected medicine names against the MongoDB medicine catalogue;
- detect common dosage text such as 500mg or 10ml;
- keep a local recent-scan history;
- copy extracted text and download a simple OCR report.

### First-time install

After extracting the project:

```bash
npm install
npm --prefix server install
npm run seed
npm run dev
```

`npm install` installs the added `tesseract.js` dependency. OCR processing happens in the browser; the uploaded image is not sent to the MediAssist server by this feature.

> OCR is an assistance feature. Medicine names, strengths and dosage instructions should always be verified against the original prescription and by a qualified healthcare professional.


## Live Nearby Pharmacies

The **Nearby Pharmacies** page now uses the browser/device's current GPS location and Google Places (Maps JavaScript API) to discover real pharmacies around the user. It does **not** load nearby-pharmacy results from the MongoDB `pharmacies` collection.

To enable it:
1. Set `No OpenStreetMap API key` in your local `.env`.
2. Enable **Maps JavaScript API** and **Places API** for that Google Cloud key.
3. Restrict the browser key to your app's allowed HTTP referrers in production.
4. Serve the app over HTTPS in production (localhost is allowed for local development).

## Current-location medicines, stock and donor matching

- The seed script now creates exactly **50 medicines** and **50 demo blood donors**.
- The medicine search requests the browser's **fresh current GPS location** and searches live nearby pharmacies from OpenStreetMap.
- Each nearby pharmacy shows stock quantities for the seeded medicine catalog. Because OpenStreetMap does not provide real pharmacy inventory, these quantities are clearly marked as **MediAssist demo stock** rather than live pharmacy stock.
- Blood Donor Search requests the user's current GPS location automatically, sorts donors by distance, and defaults to a 25 km matching radius (5/10/25/50 km options).
- To load the 50 medicines and 50 donors into MongoDB, run `npm run seed` from the project root after MongoDB is running.
# MediAssist

This build includes a demo-ready local catalog of 50 medicines and 50 current-location-matched demo donors, plus live nearby pharmacy discovery.

## Run

```bash
npm install
npm run dev
```

Open `http://localhost:5173/` and allow location access.

## Location behavior

- Browser GPS is requested with `enableHighAccuracy: true` and `maximumAge: 0`.
- Pharmacy locations are queried live from OpenStreetMap/Overpass around the current GPS location.
- Donor demo records are generated around the current GPS location and then filtered by radius/blood group/availability.
- Pharmacy stock quantities are deterministic demo values for the 50-medicine catalog; OpenStreetMap does not expose live stock.

## Important

Use `npm run dev` only. It starts both frontend and backend. Do not also run `npm start`, or port 5000 will already be occupied.


ADDED IN THIS VERSION
- Composition-based medicine alternatives appear when a selected medicine is unavailable nearby. The app only matches the same active composition and tells users to verify strength/dosage form with a pharmacist/doctor.
- Blood Donor Search now has Near Me and All Bengaluru views. All Bengaluru shows the 50 synthetic demo donors spread across Bengaluru areas and all blood groups; distances are measured from the user's current GPS location.
