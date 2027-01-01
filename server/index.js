import express from 'express';
import cors from 'cors';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocketServer, WebSocket } from 'ws';
import db, { generateInviteCode } from './db.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const distPath = path.join(__dirname, '../dist');

const app = express();
const server = http.createServer(app);
const wss = new WebSocketServer({ server });

app.use(cors());
app.use(express.json());

// Distance calculation utility (Haversine formula in meters)
function getDistanceMeters(lat1, lon1, lat2, lon2) {
  const R = 6371e3; // metres
  const φ1 = (lat1 * Math.PI) / 180;
  const φ2 = (lat2 * Math.PI) / 180;
  const Δφ = ((lat2 - lat1) * Math.PI) / 180;
  const Δλ = ((lon2 - lon1) * Math.PI) / 180;

  const a =
    Math.sin(Δφ / 2) * Math.sin(Δφ / 2) +
    Math.cos(φ1) * Math.cos(φ2) * Math.sin(Δλ / 2) * Math.sin(Δλ / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

  return Math.round(R * c);
}

// Broadcast helper for WebSocket
function broadcast(payload) {
  const data = JSON.stringify(payload);
  wss.clients.forEach((client) => {
    if (client.readyState === WebSocket.OPEN) {
      client.send(data);
    }
  });
}

wss.on('connection', (ws) => {
  ws.send(JSON.stringify({ type: 'CONNECTED', message: 'KinPulse WebSocket Connected' }));
});

// App Info / About App
app.get('/api/info', (req, res) => {
  res.json({
    appName: 'KinPulse',
    tagline: 'Quiet, resilient family hearth & radar',
    version: '1.0.0-alpha',
    author: 'Scempyyy',
    githubUrl: 'https://github.com/Scempyyy',
    serverStatus: 'Online',
    connectedDevices: [
      { name: 'Your Phone (Android)', status: 'Connected', ping: '18ms' },
      { name: 'Main Laptop', status: 'Connected', ping: '2ms' },
      { name: 'Home Ubuntu Server', status: 'Host Core', ping: '0ms' }
    ]
  });
});

// Dashboard snapshot
app.get('/api/dashboard', (req, res) => {
  const family = db.prepare('SELECT * FROM families LIMIT 1').get();
  if (!family) {
    return res.json({ setupRequired: true, family: null, members: [], activeJourneys: [] });
  }

  const members = db.prepare('SELECT * FROM members WHERE family_id = ?').all(family.id);

  // Compute distance from home for each member
  const enrichedMembers = members.map((m) => {
    const dist = getDistanceMeters(family.home_lat, family.home_lng, m.current_lat, m.current_lng);
    return {
      ...m,
      distanceFromHomeMeters: dist,
      isSharingActive: Boolean(m.location_sharing && (!m.sharing_until || new Date(m.sharing_until) > new Date()))
    };
  });

  const activeJourneys = db.prepare(`
    SELECT j.*, m.name as member_name, m.avatar_color
    FROM journeys j
    JOIN members m ON j.member_id = m.id
    WHERE j.family_id = ? AND j.status = 'active'
    ORDER BY j.created_at DESC
  `).all(family.id);

  res.json({
    setupRequired: false,
    family,
    members: enrichedMembers,
    activeJourneys
  });
});

// Setup Family from First-Time Onboarding
app.post('/api/family/setup', (req, res) => {
  const { familyName, leaderName, leaderEmail, homeAddress, homeLat, homeLng, homeRadiusMeters } = req.body;
  if (!familyName || !leaderName || homeLat == null || homeLng == null) {
    return res.status(400).json({ error: 'Missing required setup fields' });
  }

  const familyId = 'fam_' + Date.now();
  const leaderId = 'mem_leader_' + Date.now();
  const inviteCode = generateInviteCode();
  const now = new Date().toISOString();

  // Create Family
  db.prepare(`
    INSERT INTO families (id, name, home_address, home_lat, home_lng, home_radius_meters, leader_id, invite_code, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    familyId,
    familyName.trim(),
    homeAddress?.trim() || 'Home Sanctuary',
    parseFloat(homeLat),
    parseFloat(homeLng),
    parseInt(homeRadiusMeters, 10) || 150,
    leaderId,
    inviteCode,
    now
  );

  // Create Leader Member
  db.prepare(`
    INSERT INTO members (
      id, family_id, name, email, avatar_color, role, is_at_home,
      location_sharing, sharing_duration_preset, sharing_until,
      current_lat, current_lng, location_name, battery_level, last_updated
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    leaderId,
    familyId,
    leaderName.trim(),
    leaderEmail?.trim() || `${leaderName.toLowerCase().replace(/\s+/g, '')}@kinpulse.local`,
    '#10b981',
    'leader',
    1,
    1,
    'permanent',
    null,
    parseFloat(homeLat),
    parseFloat(homeLng),
    'At Home',
    100,
    now
  );

  // Initial Welcome Message
  const msgId = 'msg_init_' + Date.now();
  db.prepare(`
    INSERT INTO messages (id, family_id, sender_id, recipient_id, body, msg_type, created_at)
    VALUES (?, ?, ?, NULL, ?, 'text', ?)
  `).run(
    msgId,
    familyId,
    leaderId,
    `🎉 Welcome to ${familyName}! Home perimeter is set at ${homeAddress || 'your chosen coordinates'}.`,
    now
  );

  const family = db.prepare('SELECT * FROM families WHERE id = ?').get(familyId);
  const leader = db.prepare('SELECT * FROM members WHERE id = ?').get(leaderId);

  broadcast({ type: 'FAMILY_SETUP_COMPLETED', family, leader });

  res.json({ success: true, family, leader });
});

// Verify Invite Code Preview
app.get('/api/family/verify-invite', (req, res) => {
  const { code } = req.query;
  if (!code) return res.status(400).json({ error: 'Code is required' });

  const cleanCode = code.trim().toUpperCase();
  const family = db.prepare('SELECT id, name, home_address, invite_code FROM families WHERE UPPER(invite_code) = ?').get(cleanCode);
  if (!family) return res.status(404).json({ error: 'Invite code not found' });

  const count = db.prepare('SELECT COUNT(*) as count FROM members WHERE family_id = ?').get(family.id);
  res.json({ exists: true, familyName: family.name, homeAddress: family.home_address, memberCount: count.count });
});

// Join Family with Invite Code
app.post('/api/family/join', (req, res) => {
  const { inviteCode, name, email, avatarColor } = req.body;
  if (!inviteCode || !name?.trim()) {
    return res.status(400).json({ error: 'Invite code and your name are required' });
  }

  const cleanCode = inviteCode.trim().toUpperCase();
  const family = db.prepare('SELECT * FROM families WHERE UPPER(invite_code) = ?').get(cleanCode);
  if (!family) {
    return res.status(404).json({ error: 'Invalid invite code. Please check with your family leader.' });
  }

  const memberId = 'mem_' + Date.now();
  const now = new Date().toISOString();

  db.prepare(`
    INSERT INTO members (
      id, family_id, name, email, avatar_color, role, is_at_home,
      location_sharing, sharing_duration_preset, sharing_until,
      current_lat, current_lng, location_name, battery_level, last_updated
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    memberId,
    family.id,
    name.trim(),
    email?.trim() || `${name.toLowerCase().replace(/\s+/g, '')}@kinpulse.local`,
    avatarColor || '#06b6d4',
    'member',
    1,
    1,
    'permanent',
    null,
    family.home_lat,
    family.home_lng,
    'At Home',
    95,
    now
  );

  // Post welcome greeting in family group chat
  const msgId = 'msg_join_' + Date.now();
  db.prepare(`
    INSERT INTO messages (id, family_id, sender_id, recipient_id, body, msg_type, created_at)
    VALUES (?, ?, ?, NULL, ?, 'text', ?)
  `).run(
    msgId,
    family.id,
    memberId,
    `🎉 Welcome ${name.trim()} to ${family.name}!`,
    now
  );

  const newMember = db.prepare('SELECT * FROM members WHERE id = ?').get(memberId);
  broadcast({ type: 'MEMBER_ADDED', member: newMember });

  res.json({ success: true, family, member: newMember });
});


// Add Family Member
app.post('/api/family/members', (req, res) => {
  const { familyId, name, email, avatarColor, role } = req.body;
  if (!familyId || !name) return res.status(400).json({ error: 'familyId and name are required' });

  const family = db.prepare('SELECT * FROM families WHERE id = ?').get(familyId);
  if (!family) return res.status(404).json({ error: 'Family not found' });

  const memberId = 'mem_' + Date.now();
  const now = new Date().toISOString();

  db.prepare(`
    INSERT INTO members (
      id, family_id, name, email, avatar_color, role, is_at_home,
      location_sharing, sharing_duration_preset, sharing_until,
      current_lat, current_lng, location_name, battery_level, last_updated
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    memberId,
    familyId,
    name.trim(),
    email?.trim() || `${name.toLowerCase().replace(/\s+/g, '')}@kinpulse.local`,
    avatarColor || '#38bdf8',
    role || 'member',
    1,
    1,
    '24h',
    new Date(Date.now() + 86400000).toISOString(),
    family.home_lat,
    family.home_lng,
    'At Home',
    95,
    now
  );

  const newMember = db.prepare('SELECT * FROM members WHERE id = ?').get(memberId);
  broadcast({ type: 'MEMBER_ADDED', member: newMember });

  res.json({ success: true, member: newMember });
});

// Update Member Battery
app.post('/api/member/battery', (req, res) => {
  const { memberId, batteryLevel } = req.body;
  if (!memberId || batteryLevel == null) return res.status(400).json({ error: 'Missing parameters' });

  const level = Math.max(0, Math.min(100, Math.round(Number(batteryLevel))));
  db.prepare('UPDATE members SET battery_level = ?, last_updated = ? WHERE id = ?')
    .run(level, new Date().toISOString(), memberId);

  broadcast({ type: 'BATTERY_UPDATED', memberId, batteryLevel: level });
  res.json({ success: true, batteryLevel: level });
});


// Reset Family
app.post('/api/family/reset', (req, res) => {
  db.prepare('DELETE FROM messages').run();
  db.prepare('DELETE FROM journeys').run();
  db.prepare('DELETE FROM members').run();
  db.prepare('DELETE FROM families').run();

  broadcast({ type: 'FAMILY_RESET' });
  res.json({ success: true });
});

// Location Sharing Toggle
app.post('/api/location/toggle', (req, res) => {
  const { memberId, sharing, durationPreset } = req.body;
  if (!memberId) return res.status(400).json({ error: 'memberId required' });

  let sharingUntil = null;
  const now = Date.now();

  if (sharing) {
    switch (durationPreset) {
      case '1h': sharingUntil = new Date(now + 1 * 3600000).toISOString(); break;
      case '2h': sharingUntil = new Date(now + 2 * 3600000).toISOString(); break;
      case '4h': sharingUntil = new Date(now + 4 * 3600000).toISOString(); break;
      case '8h': sharingUntil = new Date(now + 8 * 3600000).toISOString(); break;
      case '1d': sharingUntil = new Date(now + 1 * 86400000).toISOString(); break;
      case '2d': sharingUntil = new Date(now + 2 * 86400000).toISOString(); break;
      case '3d': sharingUntil = new Date(now + 3 * 86400000).toISOString(); break;
      case '4d': sharingUntil = new Date(now + 4 * 86400000).toISOString(); break;
      case '1w': sharingUntil = new Date(now + 7 * 86400000).toISOString(); break;
      case '2w': sharingUntil = new Date(now + 14 * 86400000).toISOString(); break;
      case 'permanent': sharingUntil = null; break;
      default: sharingUntil = new Date(now + 24 * 3600000).toISOString();
    }
  }

  db.prepare(`
    UPDATE members 
    SET location_sharing = ?, sharing_duration_preset = ?, sharing_until = ?, last_updated = ?
    WHERE id = ?
  `).run(sharing ? 1 : 0, durationPreset || '24h', sharingUntil, new Date().toISOString(), memberId);

  const updatedMember = db.prepare('SELECT * FROM members WHERE id = ?').get(memberId);
  broadcast({ type: 'MEMBER_LOCATION_TOGGLED', member: updatedMember });

  res.json({ success: true, member: updatedMember });
});

// On-Demand Location Request (Ping: query location only when requested)
app.post('/api/location/request', (req, res) => {
  const { requesterId, targetMemberId } = req.body;
  if (!requesterId || !targetMemberId) {
    return res.status(400).json({ error: 'requesterId and targetMemberId are required' });
  }

  const requester = db.prepare('SELECT id, name, family_id FROM members WHERE id = ?').get(requesterId);
  const target = db.prepare('SELECT id, name, family_id FROM members WHERE id = ?').get(targetMemberId);

  if (!requester || !target) {
    return res.status(404).json({ error: 'Member not found' });
  }

  if (requester.family_id !== target.family_id) {
    return res.status(403).json({ error: 'Members must be in the same family' });
  }

  broadcast({
    type: 'LOCATION_REQUESTED',
    requesterId: requester.id,
    requesterName: requester.name,
    targetMemberId: target.id,
    familyId: requester.family_id,
    timestamp: new Date().toISOString()
  });

  res.json({ success: true, message: `Ping sent to ${target.name}` });
});


// Location GPS Update & Geofencing Trigger
app.post('/api/location/update', (req, res) => {
  const { memberId, lat, lng, locationName } = req.body;
  const member = db.prepare('SELECT * FROM members WHERE id = ?').get(memberId);
  if (!member) return res.status(404).json({ error: 'Member not found' });

  const family = db.prepare('SELECT * FROM families WHERE id = ?').get(member.family_id);
  const distance = getDistanceMeters(family.home_lat, family.home_lng, lat, lng);
  const isNowAtHome = distance <= family.home_radius_meters ? 1 : 0;
  const now = new Date().toISOString();

  // Check geofence status transition
  let alertMessage = null;
  if (member.is_at_home === 1 && isNowAtHome === 0) {
    // Member left home! Generate alert in Family Chat
    const msgId = 'alert_' + Date.now();
    const alertBody = `🚨 ${member.name} has left home (${family.name})!`;
    db.prepare(`
      INSERT INTO messages (id, family_id, sender_id, recipient_id, body, msg_type, metadata, created_at)
      VALUES (?, ?, ?, NULL, ?, 'geofence_alert', ?, ?)
    `).run(
      msgId,
      family.id,
      member.id,
      alertBody,
      JSON.stringify({ event: 'left_home', memberId: member.id, memberName: member.name, distance, timestamp: now }),
      now
    );

    alertMessage = {
      id: msgId,
      family_id: family.id,
      sender_id: member.id,
      sender_name: member.name,
      sender_avatar: member.avatar_color,
      recipient_id: null,
      body: alertBody,
      msg_type: 'geofence_alert',
      created_at: now
    };
  } else if (member.is_at_home === 0 && isNowAtHome === 1) {
    // Member arrived back home!
    const msgId = 'alert_' + Date.now();
    const alertBody = `🏡 ${member.name} arrived back home safe.`;
    db.prepare(`
      INSERT INTO messages (id, family_id, sender_id, recipient_id, body, msg_type, metadata, created_at)
      VALUES (?, ?, ?, NULL, ?, 'geofence_alert', ?, ?)
    `).run(
      msgId,
      family.id,
      member.id,
      alertBody,
      JSON.stringify({ event: 'arrived_home', memberId: member.id, memberName: member.name, timestamp: now }),
      now
    );

    alertMessage = {
      id: msgId,
      family_id: family.id,
      sender_id: member.id,
      sender_name: member.name,
      sender_avatar: member.avatar_color,
      recipient_id: null,
      body: alertBody,
      msg_type: 'geofence_alert',
      created_at: now
    };
  }

  // Update member position
  db.prepare(`
    UPDATE members
    SET current_lat = ?, current_lng = ?, is_at_home = ?, location_name = ?, last_updated = ?
    WHERE id = ?
  `).run(lat, lng, isNowAtHome, locationName || (isNowAtHome ? 'At Home' : 'Away from Home'), now, memberId);

  const updatedMember = db.prepare('SELECT * FROM members WHERE id = ?').get(memberId);

  broadcast({
    type: 'LOCATION_UPDATED',
    member: { ...updatedMember, distanceFromHomeMeters: distance },
    alert: alertMessage
  });

  res.json({ success: true, member: updatedMember, alert: alertMessage });
});

// Update Home Location (Leader feature)
app.post('/api/family/home', (req, res) => {
  const { familyId, address, lat, lng, radiusMeters, leaderId } = req.body;
  const family = db.prepare('SELECT * FROM families WHERE id = ?').get(familyId);
  if (!family) return res.status(404).json({ error: 'Family not found' });

  db.prepare(`
    UPDATE families
    SET home_address = ?, home_lat = ?, home_lng = ?, home_radius_meters = ?
    WHERE id = ?
  `).run(address, lat, lng, radiusMeters || 150, familyId);

  const updated = db.prepare('SELECT * FROM families WHERE id = ?').get(familyId);
  broadcast({ type: 'HOME_LOCATION_UPDATED', family: updated });

  res.json({ success: true, family: updated });
});

// Messages: Family Group and Direct Messages (DMs)
app.get('/api/messages', (req, res) => {
  const { familyId, currentMemberId, peerId } = req.query;
  if (!familyId) return res.status(400).json({ error: 'familyId is required' });

  let messages = [];
  if (peerId) {
    // Direct Message thread between currentMemberId and peerId
    messages = db.prepare(`
      SELECT m.*, s.name as sender_name, s.avatar_color as sender_avatar
      FROM messages m
      JOIN members s ON m.sender_id = s.id
      WHERE m.family_id = ?
        AND ((m.sender_id = ? AND m.recipient_id = ?) OR (m.sender_id = ? AND m.recipient_id = ?))
      ORDER BY m.created_at ASC
    `).all(familyId, currentMemberId, peerId, peerId, currentMemberId);
  } else {
    // Family Group Chat (recipient_id IS NULL)
    messages = db.prepare(`
      SELECT m.*, s.name as sender_name, s.avatar_color as sender_avatar
      FROM messages m
      JOIN members s ON m.sender_id = s.id
      WHERE m.family_id = ? AND m.recipient_id IS NULL
      ORDER BY m.created_at ASC
    `).all(familyId);
  }

  res.json({ messages });
});

app.post('/api/messages', (req, res) => {
  const { familyId, senderId, recipientId, body, msgType, metadata } = req.body;
  if (!familyId || !senderId || !body?.trim()) {
    return res.status(400).json({ error: 'Missing required message parameters' });
  }

  const msgId = 'msg_' + Date.now();
  const now = new Date().toISOString();

  db.prepare(`
    INSERT INTO messages (id, family_id, sender_id, recipient_id, body, msg_type, metadata, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(msgId, familyId, senderId, recipientId || null, body.trim(), msgType || 'text', metadata ? JSON.stringify(metadata) : null, now);

  const sender = db.prepare('SELECT name, avatar_color FROM members WHERE id = ?').get(senderId);

  const message = {
    id: msgId,
    family_id: familyId,
    sender_id: senderId,
    sender_name: sender.name,
    sender_avatar: sender.avatar_color,
    recipient_id: recipientId || null,
    body: body.trim(),
    msg_type: msgType || 'text',
    metadata: metadata || null,
    created_at: now
  };

  broadcast({ type: 'NEW_MESSAGE', message });
  res.json({ success: true, message });
});

// Journeys (Google Maps integration & updates)
app.get('/api/journeys', (req, res) => {
  const { familyId } = req.query;
  const journeys = db.prepare(`
    SELECT j.*, m.name as member_name, m.avatar_color
    FROM journeys j
    JOIN members m ON j.member_id = m.id
    WHERE j.family_id = ?
    ORDER BY j.created_at DESC
  `).all(familyId);

  res.json({ journeys });
});

app.post('/api/journeys', (req, res) => {
  const { familyId, memberId, destinationName, destinationLat, destinationLng, transportMode, etaMinutes } = req.body;
  if (!familyId || !memberId || !destinationName) {
    return res.status(400).json({ error: 'Missing required journey parameters' });
  }

  const journeyId = 'jny_' + Date.now();
  const now = new Date();
  const etaTimestamp = new Date(now.getTime() + (Number(etaMinutes) || 20) * 60000).toISOString();
  
  // Format Google Maps Direction URL
  const modeParam = transportMode === 'transit' ? 'transit' : transportMode === 'walking' ? 'walking' : transportMode === 'cycling' ? 'bicycling' : 'driving';
  const googleMapsUrl = `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(destinationName)}&travelmode=${modeParam}`;

  db.prepare(`
    INSERT INTO journeys (
      id, family_id, member_id, destination_name, destination_lat, destination_lng,
      transport_mode, eta_minutes, eta_timestamp, current_step, google_maps_url, status, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?)
  `).run(
    journeyId,
    familyId,
    memberId,
    destinationName,
    destinationLat || null,
    destinationLng || null,
    transportMode || 'car',
    etaMinutes || 20,
    etaTimestamp,
    `En route via ${transportMode || 'driving'}`,
    googleMapsUrl,
    now.toISOString()
  );

  const member = db.prepare('SELECT name, avatar_color FROM members WHERE id = ?').get(memberId);

  // Announce journey in family group chat
  const msgId = 'jny_msg_' + Date.now();
  const emoji = transportMode === 'transit' ? '🚌' : transportMode === 'walking' ? '🚶' : transportMode === 'cycling' ? '🚲' : '🚗';
  const announcementBody = `${emoji} ${member.name} started a journey to ${destinationName} (ETA ~${etaMinutes || 20}m via ${transportMode || 'car'}).`;

  db.prepare(`
    INSERT INTO messages (id, family_id, sender_id, recipient_id, body, msg_type, metadata, created_at)
    VALUES (?, ?, ?, NULL, ?, 'journey_alert', ?, ?)
  `).run(
    msgId,
    familyId,
    memberId,
    announcementBody,
    JSON.stringify({ journeyId, destinationName, etaMinutes, googleMapsUrl, transportMode }),
    now.toISOString()
  );

  const newJourney = {
    id: journeyId,
    family_id: familyId,
    member_id: memberId,
    member_name: member.name,
    avatar_color: member.avatar_color,
    destination_name: destinationName,
    transport_mode: transportMode || 'car',
    eta_minutes: etaMinutes || 20,
    eta_timestamp: etaTimestamp,
    current_step: `En route via ${transportMode || 'driving'}`,
    google_maps_url: googleMapsUrl,
    status: 'active',
    created_at: now.toISOString()
  };

  broadcast({ type: 'JOURNEY_STARTED', journey: newJourney });

  res.json({ success: true, journey: newJourney });
});

app.post('/api/journeys/:id/complete', (req, res) => {
  const { id } = req.params;
  db.prepare(`UPDATE journeys SET status = 'completed' WHERE id = ?`).run(id);

  const journey = db.prepare('SELECT * FROM journeys WHERE id = ?').get(id);
  const member = db.prepare('SELECT name FROM members WHERE id = ?').get(journey.member_id);

  // Post arrival notification
  const msgId = 'jny_arr_' + Date.now();
  const alertBody = `📍 ${member.name} arrived at ${journey.destination_name}.`;
  db.prepare(`
    INSERT INTO messages (id, family_id, sender_id, recipient_id, body, msg_type, created_at)
    VALUES (?, ?, ?, NULL, ?, 'journey_alert', ?)
  `).run(msgId, journey.family_id, journey.member_id, alertBody, new Date().toISOString());

  broadcast({ type: 'JOURNEY_COMPLETED', journeyId: id });
  res.json({ success: true });
});

// Serve frontend static build if dist exists
app.use(express.static(distPath));
app.use((req, res, next) => {
  if (req.method === 'GET' && !req.path.startsWith('/api') && !req.path.startsWith('/ws')) {
    return res.sendFile(path.join(distPath, 'index.html'));
  }
  next();
});

const PORT = process.env.PORT || 4000;
server.listen(PORT, '0.0.0.0', () => {
  console.log(`KinPulse Server running on http://0.0.0.0:${PORT}`);
});
