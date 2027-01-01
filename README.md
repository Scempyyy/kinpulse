# KinPulse · Privacy-First Home & Family Mobile App

**KinPulse** (alternatives: *HearthOrbit*, *KinAegis*, *Dwelly*) is a self-hosted, clean, dim-themed mobile application designed to run entirely on your home server (frontend, backend, and SQLite database). It connects family members through private communication, real-time geofenced home perimeters, time-bounded location sharing, and Google Maps journey synchrony.

---

## 🌟 Key Features

1. **Family Group Chat & Direct Messages (DMs)**:
   - Full family group chat for household discussions, geofence logs, and trip updates.
   - 1-on-1 private Direct Messages (DMs) between any family members.
2. **Time-Bounded Location Sharing**:
   - Master toggle: `Location Sharing: ON / OFF`.
   - Preset durations: **1h, 2h, 4h, 8h, 1d, 2d, 3d, 4d, 1w, 2w, or Permanently**.
   - When enabled, family members can access live map coordinates, distance from home, and battery status.
   - When paused, location is hidden across the radar.
3. **Automated Geofence Alerts ("Leave Home" Trigger)**:
   - The family leader defines the home address, GPS center, and perimeter radius (meters).
   - If any member leaves the home perimeter, an automated alert is immediately posted to the Family Chat (e.g. `🚨 Riya Sharma has left Home Sanctuary!`).
   - Automated safe return notifications when arriving back home.
4. **Google Maps Journey Integration**:
   - Members can broadcast active trips with destination, transport medium (Car 🚗, Transit/Bus 🚌, Walk 🚶, Bicycle 🚲), and live ETA.
   - Auto-generates a one-touch Google Maps navigation URL.
5. **Android-First Dim Design**:
   - Sleek OLED dim palette (`#070b0a`, `#0e1614`, `#13201d`) with emerald accents.
   - Material 3 bottom navigation bar: **Radar**, **Chats**, **Journeys**, **Family**, **Settings**.
6. **About App & Settings**:
   - App version (`v1.0.0-alpha`), Author (`Scempyyy`), and GitHub repository (`https://github.com/Scempyyy`).
   - Connected device telemetry (Phone, Main Laptop, Server).

---

## 🚀 Running on Your Home Server

### Prerequisites
- Node.js (v20+)
- pnpm (or npm)

### Quick Start
```bash
cd /home/admin/Desktop/kinpulse

# Build the mobile frontend
pnpm run build

# Start the self-hosted server (port 4000 or custom)
pnpm start
```

Open `http://localhost:4000` (or `http://<your-server-ip>:4000` on your Android phone connected to your home Wi-Fi).
