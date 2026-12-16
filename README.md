# Brothers Cold Traders POS — Installable React PWA

## Included in this build
- Mobile-first React interface
- Dashboard, product/inventory records, billing and stock deduction
- Customer directory and due calculations
- Expense tracking and reports
- Receive partial/full payments against unpaid bills
- Thermal receipt print layout (80mm default; adjust print dialog/paper settings for 58mm)
- JSON backup/restore and sales CSV export
- PWA manifest, app icons, service worker and install button
- Offline app-shell caching; business records are stored in this browser's localStorage

## Run
Requires Node.js 18+.
```bash
npm install
npm run dev
```
For production:
```bash
npm run build
```
Deploy the `dist/` folder to an HTTPS host (for example, your own hosting or a static web host). PWA installation requires HTTPS, except localhost.

## Install on Android
1. Open the deployed HTTPS address in Chrome.
2. Tap **Install App** if Chrome offers the install prompt.
3. If the prompt is not shown, open Chrome's ⋮ menu and choose **Install app** or **Add to Home screen**.
4. The app opens in standalone mode from its home-screen icon.

## Important production requirements / limitations
- Cloud database, real cloud backups, multi-device sync and server-side admin authentication are NOT active in this package. They require a backend project and credentials (for example, Supabase URL + anon key), plus security rules. Do not treat a browser-only PIN as secure authentication.
- Current records are local to this browser/device. Clearing browser storage can delete them; export JSON backups regularly.
- For reliable real shop use, deploy over HTTPS and test the selected thermal printer, paper width, and Android print service before issuing customer invoices.
- This project does not include a signed Android APK. The installable format here is a PWA, installed from its HTTPS website.
