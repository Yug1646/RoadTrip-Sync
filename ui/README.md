# RoadTrip Sync — Mobile

React Native + TypeScript app built with **Expo Router**. Frontend for the RoadTrip Sync backend (`../server`).

## Tech Stack

- React Native + TypeScript (strict mode)
- Expo Router (file-based routing, tabs + stack)
- Expo Secure Store (auth token), expo-image, @expo/vector-icons
- socket.io (server) + socket.io-client (UI) — live locations
- Mappls SDK (maps — needs a development build, not Expo Go)

## Current State

- **Auth is real end to end**: register/login against `/api/auth/*`, JWT stored via `services/token.ts` (SecureStore on native, localStorage on web), `apiFetch` auto-attaches `Authorization: Bearer <token>`, boot gate + route guard in the root layout, Log Out clears token + socket. Failed sign-ins show the server's message in an in-screen banner; usernames accept letters only, enforced the same way on client and server.
- **AuthContext** (`contexts/AuthContext.tsx`): the logged-in user is fetched once per session and shared — Home greeting, Profile identity, and the avatar in every header read from context. The avatar taps through to Profile.
- **Trips are dynamic**: Home (active trips) and Trips (searchable library) fetch `GET /api/trips` on focus; Create Trip POSTs for real and reveals the server-generated join code; Join Trip POSTs `/api/trips/join`; the server verifies the code and creates the vehicle row, and errors ("Invalid join code", "already joined") show in an in-screen banner. There is no trip preview before joining. After a successful join, a green "Joined <trip name>" message shows for a moment before the lobby opens.
- **Convoy Lobby** (`/trip/details`): fetches the real trip + vehicle roster on mount (driver usernames, HOST pill), creator-only Start Trip (`PATCH status: active`) and Delete Trip, hidden on active trips by design. Failures — REST or socket — show in an in-screen banner instead of a stuck loading state, and a successful start shows "Trip started".
- **Realtime**: Socket.IO attached to the Express HTTP server, JWT handshake auth, per-trip rooms named by one helper (`tripRoom()`), `member:joined` broadcast verified across two users. The server verifies trip membership in `trip:join` before joining the room and rejects non-members with `trip:error`. The Lobby joins its room on mount, re-joins on every reconnect (rooms die with the server's memory), and refetches trip + roster to catch up on missed events. `socket.auth` is a callback, so reconnects always send the current token. `location:update` still carries no real coordinates until Phase 6.
- **Session expiry**: socket `connect_error` "Unauthorized" marks the session expired in context, signs out and lands on `/auth` with a "Session expired" banner. Any other connect failure only logs — a dead server never logs you out. Cross-screen messages ride context state, not URL params (the route guard races query strings).
- Shared components: `PrimaryButton`, `TripCard` (tap → lobby), `FilterChips`, `AppHeader` (logo + title + avatar), `UserAvatar` (context-driven, shared by the tab headers and `AppHeader`), `Banner` (inline error and success messages on Auth, Join and the Lobby).
- Layout convention: tab screens use the native header; custom screens use `SafeAreaView` → `KeyboardAvoidingView` → `ScrollView`.

## What's Left

- Forgot Password screen: static UI only (the real reset flow needs an email service)
- UX polish: `//?` file headers
- Offline: with no connection at startup the token is kept, but the app still sends you to the auth screen (no cached profile yet)
- Persist `location:update` coordinates via the locations service (the socket currently broadcasts without saving)
- Phase 6: EAS development build (app icon is ready; splash image and favicon still to export) + Mappls keys + real GPS tracking + notifications + vehicle rename/delete + profile edit UI

## Notes

- `app/` is routes only; everything else lives in `src/`. Layouts: root (fonts + AuthProvider + guard), `(tabs)/_layout.tsx` (tab bar + headers), `trip/` screens rely on the root stack.
- Auth is a single route (`/auth`); mode switching is component state. Validation is real (server Zod + case-insensitive email lookup; frontend pre-checks mirror the schema).
- Home shows active trips only; Trips is the full searchable library. Filters/search are derived from state, never stored.
- `.env` convention: **origin only** (`http://<LAN-IP>:8080`); paths carry their own prefixes (`/health` at root, `/api/...` under the router). The LAN IP changes with DHCP — run `ipconfig` first whenever phone testing breaks.
- `apiFetch` gives up after 10 seconds and turns an unreachable server into a readable message. HTTP errors are thrown as `ApiError` with a `status`; only a 401 deletes the saved token, so a server outage at startup no longer logs you out.
- `app.json`: `icon` points to `assets/images/icon.png` (1024x1024, solid background, no transparency). It was made from `Original Logo.png`, which carries a generator watermark in its bottom-right corner and is gitignored. Use `icon.png`, never the raw file. In-app, the headers, Welcome and Auth screens use `assets/images/logo.png` (256px, transparent background, same mark cropped closer); Welcome and Auth show it through the `LogoTile` component. Splash: the same `logo.png` mark at 200dp centered on the screen background (`#F8FAFC`) via the `expo-splash-screen` plugin. Web favicon: `assets/images/favicon.png` (48x48, derived from `icon.png`).
- Deep-link scheme: `roadtripsync://`.
- Backend has CORS enabled (dev-wide). Setup and API docs: [`../server/README.md`](../server/README.md) and [`../test-data.md`](../test-data.md).
