# Inspector Messaging — deployment checklist

This feature is deliberately separate from the existing generic Sheets API, which accepts sheet names from the browser. Do not put message data into the existing spreadsheet or expose the new spreadsheet via that API.

1. Open https://script.google.com/ in the authorised work Google account and create a **standalone** Apps Script project.
2. Copy the contents of `messaging-backend/Code.gs` into the project. Run `setupInspectorMessaging` from the editor and grant its required Sheets permissions. It creates a separate, private spreadsheet and two tabs: Inspector Messages and Inspector Message Reads. Do not share the underlying file or project with inspectors; only authorised data owners should have access.
3. In the execution log, privately retrieve each inspector's unique access code and distribute it securely to that inspector only. Never paste access codes into GitHub. To rotate an individual code, remove their IM_HASH_ property and rerun setup. Codes are deliberately separate from the Hub's browser-side identity.
4. Deploy as a web app, executing as the owner, with an access setting allowing the Hub browser to call the endpoint (if permitted by the organisation). The API authenticates every POST with the individual's long access code. If the organisation disallows this deployment model, stop and use an approved authenticated backend.
5. Insert the resulting /exec URL as ENDPOINT in inspector-messaging.js. Do not insert any credentials. Increment the script query version in app.html and app shell version in index.html.
6. Test from a branch preview on phones and desktop: unlock, group/direct send, edit, delete, retry after a lost response, cross-device read status, sign-out, third-inspector isolation and browser CORS. Review retention and access with the organisation before sending real work information. Merge only after those tests pass.

The code keeps the access code in memory only, so each reload requires unlocking messages again. While the Hub is open and messaging unlocked, it polls roughly every 15 seconds and on returning to the page. It does not send operating-system push notifications while the app is closed. Deletion removes the body from current sheet data and leaves a tombstone; Sheets revision history or backups may retain earlier content. The spreadsheet owner can access the data. All reads and mutations are server-side permission checked. Message bodies are JSON-encoded in the spreadsheet to avoid formula execution.

Backend logic was exercised with simulated Sheets and Apps Script services, not a real deployment. JavaScript syntax was checked. Browser layout and live cross-device sync still require verification. No actual work messages were sent.
