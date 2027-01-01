import Database from 'better-sqlite3';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const dbPath = path.join(__dirname, 'kinpulse.db');
const db = new Database(dbPath);

// Enable WAL mode for high concurrency
db.pragma('journal_mode = WAL');

// Initialize schema
db.exec(`
  CREATE TABLE IF NOT EXISTS families (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    home_address TEXT NOT NULL,
    home_lat REAL NOT NULL,
    home_lng REAL NOT NULL,
    home_radius_meters INTEGER NOT NULL DEFAULT 150,
    leader_id TEXT NOT NULL,
    invite_code TEXT,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS members (
    id TEXT PRIMARY KEY,
    family_id TEXT NOT NULL,
    name TEXT NOT NULL,
    email TEXT NOT NULL,
    avatar_color TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'member',
    is_at_home INTEGER NOT NULL DEFAULT 1,
    location_sharing INTEGER NOT NULL DEFAULT 1,
    sharing_duration_preset TEXT DEFAULT '24h',
    sharing_until TEXT,
    current_lat REAL NOT NULL,
    current_lng REAL NOT NULL,
    location_name TEXT NOT NULL DEFAULT 'At Home',
    battery_level INTEGER DEFAULT 88,
    last_updated TEXT NOT NULL,
    FOREIGN KEY(family_id) REFERENCES families(id)
  );

  CREATE TABLE IF NOT EXISTS messages (
    id TEXT PRIMARY KEY,
    family_id TEXT NOT NULL,
    sender_id TEXT NOT NULL,
    recipient_id TEXT, -- NULL for Family Group Chat, member_id for Direct Messages
    body TEXT NOT NULL,
    msg_type TEXT NOT NULL DEFAULT 'text', -- 'text' | 'geofence_alert' | 'journey_alert'
    metadata TEXT, -- JSON for journey or location info
    created_at TEXT NOT NULL,
    FOREIGN KEY(family_id) REFERENCES families(id),
    FOREIGN KEY(sender_id) REFERENCES members(id)
  );

  CREATE TABLE IF NOT EXISTS journeys (
    id TEXT PRIMARY KEY,
    family_id TEXT NOT NULL,
    member_id TEXT NOT NULL,
    destination_name TEXT NOT NULL,
    destination_lat REAL,
    destination_lng REAL,
    transport_mode TEXT NOT NULL DEFAULT 'car', -- 'car' | 'transit' | 'walking' | 'cycling'
    eta_minutes INTEGER NOT NULL DEFAULT 25,
    eta_timestamp TEXT NOT NULL,
    current_step TEXT NOT NULL DEFAULT 'On the way',
    google_maps_url TEXT,
    status TEXT NOT NULL DEFAULT 'active', -- 'active' | 'completed' | 'cancelled'
    created_at TEXT NOT NULL,
    FOREIGN KEY(family_id) REFERENCES families(id),
    FOREIGN KEY(member_id) REFERENCES members(id)
  );
`);

try {
  db.exec("ALTER TABLE families ADD COLUMN invite_code TEXT;");
} catch (e) {}

export function generateInviteCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return code;
}

// Ensure any existing family has an invite code
const famWithoutCode = db.prepare('SELECT id FROM families WHERE invite_code IS NULL').all();
famWithoutCode.forEach((f) => {
  db.prepare('UPDATE families SET invite_code = ? WHERE id = ?').run(generateInviteCode(), f.id);
});

export default db;

