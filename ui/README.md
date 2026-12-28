# RoadTrip Sync — Mobile

React Native + TypeScript app built with **Expo Router**. Frontend for the RoadTrip Sync backend (`../server`).

## Tech Stack

- React Native + TypeScript (strict mode)
- Expo Router (file-based routing, tabs + stack)
- Expo Secure Store (auth token), expo-image, @expo/vector-icons
- socket.io (server) + socket.io-client (UI) — live locations
- Mappls SDK (maps — needs a development build, not Expo Go)

## Current State

- **Auth is real end to end**: register/login against `/api/auth/*`, JWT stored via `services/token.ts` (SecureStore on native, localStorage on web), `apiFetch` auto-attaches `Authorization: Bearer <token>`, boot gate + route guard in the root layout, Log Out clears token + socket. Failed sign-ins show the server's message in an in-screen banner; usernames accept letters and single spaces (auto-normalized server-side, e.g. "Tony Stark"), enforced the same way on client and server.
- **AuthContext** (`contexts/AuthContext.tsx`): the logged-in user is fetched once per session and shared — Home greeting, Profile identity, and the avatar in every header read from context. The avatar taps through to Profile.
- **Trips are dynamic**: Home (active trips) and Trips (searchable library) fetch `GET /api/trips` on focus; trip cards show the **host name** so the start location is never mistaken for a person; Create Trip has Google-Maps-style location entry — **"Use my current location"** reverse-geocodes your GPS into a real address, and both location fields get **live autocomplete suggestions** (Ola Places API); Create Trip POSTs for real and reveals the server-generated join code; Join Trip POSTs `/api/trips/join`; the server verifies the code and creates the vehicle row, and errors ("Invalid join code", "already joined") show in an in-screen banner. There is no trip preview before joining. After a successful join, a green "Joined <trip name>" message shows for a moment before the lobby opens.
- **Profile is real data only**: identity card, Trip Stats (Joined since / Trips Hosted / Trips Completed — `createdAt` rides on `/me` and auth responses), a Planned Trips row that opens the Trips tab pre-filtered (`?status=planned`), an Invite Friends row (share sheet on native, clipboard on web) and Log Out. The old fake stats (Convoy Days, Miles Synced), Travel Mode and Location & Privacy rows are gone. The avatar's pencil opens the **Edit Profile** screen (`PATCH /api/users/me`), which updates name/email everywhere instantly via the auth context.
- **Convoy Lobby** (`/trip/details`): fetches the real trip + vehicle roster on mount (driver usernames, HOST pill), and enforces the trip lifecycle: **Start Trip** (creator, planned only — blocked while the creator *or any member* has another active trip, with the busy member named), **Complete Trip** (any member, active only — arrival is an observation, not a privilege), **Leave Trip** (members, planned/completed only), **Delete Trip** (creator, planned only). Failures — REST or socket — show in an in-screen banner instead of a stuck loading state, and a successful start shows "Trip started".
- **Realtime**: Socket.IO attached to the Express HTTP server, JWT handshake auth, per-trip rooms named by one helper (`tripRoom()`), `member:joined` broadcast verified across two users. The server verifies trip membership in `trip:join` before joining the room and rejects non-members with `trip:error`. The Lobby joins its room on mount, re-joins on every reconnect (rooms die with the server's memory), and refetches trip + roster to catch up on missed events. `socket.auth` is a callback, so reconnects always send the current token.
- **Live tracking works**: the Lobby streams the driver's GPS (`expo-location` foreground watcher, ~4s / 10m, **active trips only**) as `location:update` over the socket; the server gates on membership and echoes to the whole room (sender included), carrying the `tripId`. The **Live Map** (`/trip/live-map`) renders **Ola Maps** (Web SDK in a WebView): opens centered on the viewer's own GPS, one **color-coded, name-labeled dot per member**, positions forwarded into the page via `injectJavaScript`, buffered until the page finishes loading, camera jumps to a single dot / fit-bounds to many. Requires location permission ("While Using"); rooms and echoes are trip-scoped. It also draws the **road route** between the trip's start and destination (Directions API polyline decoded in-page, orange line over a white casing) with **START and END markers**, and offers a re-center button that re-frames the route. It also draws the **real road route** between start and destination (Ola Directions API, decoded polyline over a white casing) and has a recenter button that re-frames the convoy.
- **Session expiry**: socket `connect_error` "Unauthorized" marks the session expired in context, signs out and lands on `/auth` with a "Session expired" banner. Any other connect failure only logs — a dead server never logs you out. Cross-screen messages ride context state, not URL params (the route guard races query strings).
- Shared components: `PrimaryButton`, `TripCard` (tap → lobby), `FilterChips`, `AppHeader` (logo + title + avatar), `UserAvatar` (context-driven, shared by the tab headers and `AppHeader`), `Banner` (inline error and success messages on Auth, Join and the Lobby).
- Layout convention: tab screens use the native header; custom screens use `SafeAreaView` → `KeyboardAvoidingView` → `ScrollView`.

## What's Left

- Forgot Password screen: static UI only (the real reset flow needs an email service)
- Offline: with no connection at startup the token is kept, but the app still sends you to the auth screen (no cached profile yet)
- Persist `location:update` coordinates via the locations service (the socket currently broadcasts without saving; now testable — real GPS ticks exist)
- Backend deployed on Render ✓ (`roadtrip-sync-api.onrender.com`, health verified) — remaining: Android APK rebuild (keyboard + tab-bar fixes included), notifications, CORS lockdown + rate-limiter wait-time message

- Android 15 edge-to-edge: keyboards resize windows via `softwareKeyboardLayoutMode: "resize"` (app.json) and the tab bar lifts above the 3-button system nav with safe-area bottom insets (`useSafeAreaInsets` + `SafeAreaProvider` at root). Manifest changes require an APK rebuild.

## Notes

- `app/` is routes only; everything else lives in `src/`. Layouts: root (fonts + AuthProvider + guard), `(tabs)/_layout.tsx` (tab bar + headers), `trip/` screens rely on the root stack.
- Auth is a single route (`/auth`); mode switching is component state. Validation is real (server Zod + case-insensitive email lookup; frontend pre-checks mirror the schema).
- Home shows active trips only; Trips is the full searchable library. Filters/search are derived from state, never stored.
- `.env` convention: **origin only** (`http://<LAN-IP>:8080`); paths carry their own prefixes (`/health` at root, `/api/...` under the router). The LAN IP changes with DHCP — run `ipconfig` first whenever phone testing breaks.
- `apiFetch` gives up after 10 seconds and turns an unreachable server into a readable message. HTTP errors are thrown as `ApiError` with a `status`; only a 401 deletes the saved token, so a server outage at startup no longer logs you out.
- **Android 15 edge-to-edge**: keyboards resize windows via `softwareKeyboardLayoutMode: "resize"` (app.json) and the tab bar lifts above the 3-button system nav with safe-area bottom insets (`useSafeAreaInsets` + `SafeAreaProvider` at root). Manifest changes require an APK rebuild.
- `app.json`: `icon` points to `assets/images/icon.png` (1024x1024, solid background, no transparency). It was made from `Original Logo.png`, which carries a generator watermark in its bottom-right corner and is gitignored. Use `icon.png`, never the raw file. In-app, the headers, Welcome and Auth screens use `assets/images/logo.png` (256px, transparent background, same mark cropped closer); Welcome and Auth show it through the `LogoTile` component. Splash: the same `logo.png` mark at 200dp centered on the screen background (`#F8FAFC`) via the `expo-splash-screen` plugin. Web favicon: `assets/images/favicon.png` (48x48, derived from `icon.png`).
- Deep-link scheme: `roadtripsync://`.
- Backend has CORS enabled (dev-wide). Setup and API docs: [`../server/README.md`](../server/README.md) and [`../test-data.md`](../test-data.md).
