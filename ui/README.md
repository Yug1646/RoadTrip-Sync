# RoadTrip Sync — Mobile

React Native + TypeScript app built with **Expo Router**. Frontend for the RoadTrip Sync backend (`../server`).

## Tech Stack

- React Native + TypeScript (strict mode)
- Expo Router (file-based routing, tabs + stack)
- Expo Secure Store (auth token), expo-image, @expo/vector-icons
- socket.io (server) + socket.io-client (UI) — live locations
- Mappls SDK (maps — needs a development build, not Expo Go)

## Current State

- **Auth is real end to end**: register/login against `/api/auth/*`, JWT stored via `services/token.ts` (SecureStore on native, localStorage on web), `apiFetch` auto-attaches `Authorization: Bearer <token>`, boot gate + route guard in the root layout, Log Out clears token + socket.
- **AuthContext** (`contexts/AuthContext.tsx`): the logged-in user is fetched once per session and shared — Home greeting, Profile identity, and the tab header avatar all read from context.
- **Trips are dynamic**: Home (active trips) and Trips (searchable library) fetch `GET /api/trips` on focus; Create Trip POSTs for real and reveals the server-generated join code; Join Trip POSTs `/api/trips/join` (vehicle row created server-side, errors surfaced in-screen).
- **Convoy Lobby** (`/trip/details`): real trip data + vehicle roster (with driver usernames), creator-only Start Trip (`PATCH status: active`) and Delete Trip, hidden on active trips by design.
- **Realtime**: Socket.IO attached to the Express HTTP server, JWT handshake auth, per-trip rooms (`trip:<id>`), `member:joined` broadcast verified across two users; `location:update` handler ready for real coordinates.
- Shared components: `PrimaryButton`, `TripCard` (tap → lobby), `FilterChips`, `AppHeader` (logo + title + avatar), `UserAvatar` (context-driven).
- Layout convention: tab screens use the native header; custom screens use `SafeAreaView` → `KeyboardAvoidingView` → `ScrollView`.

## What's Left

- UX polish: auth error display (in-screen), join success banner, `//?` file headers
- Details screen: re-add socket room join on mount (`trip:join` + `member:joined` listener)
- Security: membership check in the socket `trip:join` handler
- Phase 6: EAS development build (needs 1024px app icon) + Mappls keys + real GPS tracking + notifications + vehicle rename/delete + profile edit UI

## Notes

- `app/` is routes only; everything else lives in `src/`. Layouts: root (fonts + AuthProvider + guard), `(tabs)/_layout.tsx` (tab bar + headers), `trip/` screens rely on the root stack.
- Auth is a single route (`/auth`); mode switching is component state. Validation is real (server Zod + case-insensitive email lookup; frontend pre-checks mirror the schema).
- Home shows active trips only; Trips is the full searchable library. Filters/search are derived from state, never stored.
- `.env` convention: **origin only** (`http://<LAN-IP>:8080`); paths carry their own prefixes (`/health` at root, `/api/...` under the router). The LAN IP changes with DHCP — run `ipconfig` first whenever phone testing breaks.
- `app.json`: icon/splash/favicon entries pending a 1024×1024 export — required before the first EAS build. Splash is solid navy until then.
- Deep-link scheme: `roadtripsync://`.
- Backend has CORS enabled (dev-wide). Setup and API docs: [`../server/README.md`](../server/README.md) and [`../test-data.md`](../test-data.md).
