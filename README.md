# Suraksha QR

A mobile-friendly emergency medical ID and SOS web-app prototype. A QR code carries a short-lived profile token, while the emergency profile is fetched from the app server after scanning.

> **Demo only:** Do not use real medical or contact information. This prototype does not provide production-grade authentication, encryption at rest, automatic emergency-contact notifications, or confirmed ambulance dispatch.

## Features

- Create a demo emergency profile and generate its QR token.
- Download or print an emergency QR sticker.
- Scan a QR with a supported browser camera, upload a QR image, or enter a token manually.
- Show the emergency profile after scanning a valid token.
- Request the rescuer's device location and include available coordinates in a manually shared SMS/WhatsApp message.
- Provide 108/112 calling links and nearby hospital map search.
- Trigger an in-app SOS countdown with cancellation and optional foreground shake detection.
- Create basic incident records and append access events to the local JSON store.

The QR contains a URL and opaque token, not medical details or location. Location is requested separately from the scanning device; it is not the victim's live location. The rescuer must manually send any prepared message.

## Requirements

- Node.js 18 or newer
- A modern browser
- Internet access for the CDN-hosted QR libraries and styling

## Run locally

From the project directory:

```powershell
npm start
```

Open <http://localhost:3000>. There are no npm package dependencies to install.

Camera and geolocation permissions work on `localhost`. Deployed sites must use HTTPS for these browser features.

## Try the demo

1. Open **My QR**, enter fictional details, and select **Save profile & generate QR**.
2. Download or display the QR.
3. Open **Scan QR** and use the camera, upload an image, or enter the token URL.
4. Grant location permission to display the scanning device's coordinates.
5. Try **Call 108**, **WhatsApp**, or **SMS**. Message actions open the device's app; a person must confirm and send the message.
6. Open **SOS** to test its countdown, cancellation, and foreground shake feature.

## Deploy for a demo (Render)

1. Push the project to a GitHub repository.
2. In Render, create a **Web Service** connected to that repository.
3. Use the repository root as the root directory, `npm install` as the build command, and `npm start` as the start command.
4. Open the HTTPS URL provided by Render.
5. Create the demo profile and QR on the deployed site. A token created on localhost belongs to the local app data and will not be valid on the deployed server.
6. To demonstrate scanning on a phone, display the deployed QR on another screen and scan it with the phone camera, or use the app's camera scanner and grant permission.

The app listens on `process.env.PORT` when provided and binds to `0.0.0.0` by default.

## API overview

- `POST /api/emergency/qr/generate`
- `GET /api/emergency/qr/validate/:token`
- `GET /api/emergency/profile/:token`
- `POST /api/emergency/scan`
- `POST /api/emergency/incident/create`
- `POST /api/emergency/sos/trigger`
- `GET /api/emergency/nearby-ambulances`
- `GET /api/emergency/nearby-hospitals`
- `POST /api/emergency/notify-contacts`
- `GET /api/emergency/medical-summary/:incidentId`
- `POST /api/emergency/medical-access/grant`
- `GET /api/emergency/incident/:incidentId/status`

The ambulance API returns 108 and 112 calling channels; it does not dispatch an ambulance. Contact notification is an integration placeholder and does not send SMS or push notifications.

## Data and security limitations

- Runtime records are stored in `data/store.json`, which is excluded from Git. The file is local to the server and may be lost on restart or redeployment, depending on the host.
- Anyone with a valid QR token can use the current emergency-profile endpoint. This is a bearer-token demo flow, not authenticated responder access.
- The prototype does not encrypt stored medical information or provide full consent, retention, or access-control workflows.
- The SOS action records a basic event and presents call/share controls; it cannot detect power-button presses, run reliably in the background, or confirm help has been dispatched.
- Do not use this app as a live emergency service.
