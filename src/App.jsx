import React, { useState, useEffect, useRef } from 'react';
import {
  MapPin, MessageSquare, Compass, Users, Settings, Shield,
  Navigation, Car, Bus, Footprints, Bike, BatteryCharging,
  Clock, CheckCircle2, AlertTriangle, ExternalLink, Send,
  ChevronRight, Radio, RefreshCw, UserCheck, Eye, EyeOff,
  Home, Sparkles, Smartphone, Laptop, Server, Info, Globe,
  Bell, Locate, AlertOctagon, Plus, UserPlus, Crosshair, ArrowRight,
  Layers, ChevronUp, ChevronDown, Sliders, Copy, Check, Share2, Key, Loader2
} from 'lucide-react';

const DURATION_OPTIONS = [
  { label: '1 Hour', value: '1h' },
  { label: '2 Hours', value: '2h' },
  { label: '4 Hours', value: '4h' },
  { label: '8 Hours', value: '8h' },
  { label: '1 Day', value: '1d' },
  { label: '2 Days', value: '2d' },
  { label: '3 Days', value: '3d' },
  { label: '4 Days', value: '4d' },
  { label: '1 Week', value: '1w' },
  { label: '2 Weeks', value: '2w' },
  { label: 'Permanently', value: 'permanent' },
];

const MAP_LAYERS = {
  google: {
    name: 'Google Streets',
    url: 'https://mt1.google.com/vt/lyrs=m&x={x}&y={y}&z={z}',
    maxZoom: 20
  },
  satellite: {
    name: 'Google Satellite',
    url: 'https://mt1.google.com/vt/lyrs=y&x={x}&y={y}&z={z}',
    maxZoom: 20
  },
  dark: {
    name: 'Dark Canvas',
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}',
    maxZoom: 16
  }
};

export const DEFAULT_SERVER = 'https://cedar-blocked-officer-database.trycloudflare.com';

export const getServerUrl = () => {
  if (typeof window !== 'undefined') {
    const saved = localStorage.getItem('kinpulse_server_url');
    if (saved) return saved.replace(/\/$/, '');
    if (window.location.protocol.startsWith('http')) {
      return window.location.origin;
    }
  }
  return DEFAULT_SERVER;
};

export const apiFetch = (path, options = {}) => {
  if (path.startsWith('http://') || path.startsWith('https://')) {
    return fetch(path, options);
  }
  const base = getServerUrl();
  const fullPath = path.startsWith('/') ? path : `/${path}`;
  return fetch(`${base}${fullPath}`, options);
};

export default function App() {
  const [dashboard, setDashboard] = useState(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('map'); // 'map' | 'chat' | 'journeys' | 'members' | 'settings'
  const [currentMemberId, setCurrentMemberId] = useState(() => {
    return (typeof window !== 'undefined' && localStorage.getItem('kinpulse_member_id')) || '';
  });
  const [mapLayerType, setMapLayerType] = useState('google'); // 'google' | 'satellite' | 'dark'
  const [drawerExpanded, setDrawerExpanded] = useState(false);
  const [showInviteModal, setShowInviteModal] = useState(false);
  const [copiedInvite, setCopiedInvite] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  // Gateway mode when not logged in: 'join' | 'create'
  const [entryMode, setEntryMode] = useState('join');
  const [joinForm, setJoinForm] = useState({ inviteCode: '', name: '', email: '', avatarColor: '#06b6d4' });
  const [joinError, setJoinError] = useState('');
  const [joinLoading, setJoinLoading] = useState(false);

  // On-demand location ping state (only query when requested)
  const [pingingMemberId, setPingingMemberId] = useState(null);
  const [pingStatusMessage, setPingStatusMessage] = useState('');
  const pingingMemberIdRef = useRef(null);
  const currentMemberIdRef = useRef(currentMemberId);
  useEffect(() => {
    currentMemberIdRef.current = currentMemberId;
  }, [currentMemberId]);

  // Check URL params for invite code on mount
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const invite = params.get('invite');
      if (invite) {
        setJoinForm((prev) => ({ ...prev, inviteCode: invite.toUpperCase().trim() }));
        setEntryMode('join');
      }
    }
  }, []);

  // Onboarding
  const [onboardingStep, setOnboardingStep] = useState(1);
  const [onboardingForm, setOnboardingForm] = useState({
    familyName: '',
    leaderName: '',
    leaderEmail: '',
    homeAddress: '',
    homeLat: 31.4172,
    homeLng: 76.3545,
    homeRadiusMeters: 150,
    gpsAccuracy: null
  });
  const [detectingGps, setDetectingGps] = useState(false);
  const [gpsError, setGpsError] = useState('');

  // Chat
  const [chatType, setChatType] = useState('group');
  const [selectedDmMemberId, setSelectedDmMemberId] = useState('');
  const [messages, setMessages] = useState([]);
  const [messageInput, setMessageInput] = useState('');
  const [showDurationModal, setShowDurationModal] = useState(false);
  const [showAddMemberModal, setShowAddMemberModal] = useState(false);
  const [newMemberForm, setNewMemberForm] = useState({ name: '', email: '', avatarColor: '#06b6d4' });

  // Journeys
  const [showJourneyModal, setShowJourneyModal] = useState(false);
  const [journeyForm, setJourneyForm] = useState({
    destination: '',
    transportMode: 'car',
    etaMinutes: 20
  });

  // Settings
  const [homeForm, setHomeForm] = useState({
    address: '',
    lat: 31.4172,
    lng: 76.3545,
    radius: 150
  });

  // Device GPS
  const [realGpsActive, setRealGpsActive] = useState(false);
  const [currentGpsCoords, setCurrentGpsCoords] = useState(null);
  const [notificationsEnabled, setNotificationsEnabled] = useState(
    typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted'
  );

  const mapRef = useRef(null);
  const leafletMap = useRef(null);
  const tileLayerRef = useRef(null);
  const mapMarkers = useRef([]);
  const homeCircleRef = useRef(null);
  const previewMapRef = useRef(null);
  const previewLeaflet = useRef(null);
  const previewMarker = useRef(null);
  const previewCircle = useRef(null);
  const previewTileRef = useRef(null);
  const wsRef = useRef(null);
  const messagesEndRef = useRef(null);
  const watchIdRef = useRef(null);

  // Fetch Dashboard
  const fetchDashboard = async () => {
    try {
      const res = await apiFetch('/api/dashboard');
      if (res.ok) {
        const data = await res.json();
        setDashboard(data);
        if (!data.setupRequired && data.family) {
          setHomeForm({
            address: data.family.home_address,
            lat: data.family.home_lat,
            lng: data.family.home_lng,
            radius: data.family.home_radius_meters
          });

          // Resolve member identity on this device
          const stored = typeof window !== 'undefined' ? localStorage.getItem('kinpulse_member_id') : null;
          const valid = data.members?.find((m) => m.id === stored);

          if (valid) {
            setCurrentMemberId(valid.id);
          } else if (data.members?.length === 1) {
            setCurrentMemberId(data.members[0].id);
            localStorage.setItem('kinpulse_member_id', data.members[0].id);
          }

          if (data.members?.length > 1 && !selectedDmMemberId) {
            const defaultPeer = data.members.find((m) => m.id !== (valid ? valid.id : data.members[0].id));
            if (defaultPeer) setSelectedDmMemberId(defaultPeer.id);
          }
        }
      }
    } catch (err) {
      console.error('Failed to load dashboard', err);
    } finally {
      setLoading(false);
    }
  };

  // Fetch Messages
  const fetchMessages = async () => {
    if (!dashboard?.family) return;
    try {
      const url = chatType === 'group'
        ? `/api/messages?familyId=${dashboard.family.id}`
        : `/api/messages?familyId=${dashboard.family.id}&currentMemberId=${currentMemberId}&peerId=${selectedDmMemberId}`;
      const res = await fetch(url);
      if (res.ok) {
        const data = await res.json();
        setMessages(data.messages || []);
      }
    } catch (err) {
      console.error('Failed to fetch messages', err);
    }
  };

  useEffect(() => {
    fetchDashboard();
  }, []);

  useEffect(() => {
    if (dashboard?.family) {
      fetchMessages();
    }
  }, [chatType, selectedDmMemberId, currentMemberId, dashboard?.family?.id]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  // WebSocket
  useEffect(() => {
    let ws = null;
    try {
      const base = getServerUrl();
      const wsProto = base.startsWith('https') ? 'wss:' : 'ws:';
      const wsHost = base.replace(/^https?:\/\//, '');
      const wsUrl = `${wsProto}//${wsHost}/ws`;
      ws = new WebSocket(wsUrl);
      wsRef.current = ws;

    ws.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        if (data.type === 'NEW_MESSAGE') {
          const msg = data.message;
          const isGroupChat = !msg.recipient_id && chatType === 'group';
          const isCurrentDm = msg.recipient_id && chatType === 'dm' &&
            ((msg.sender_id === currentMemberId && msg.recipient_id === selectedDmMemberId) ||
             (msg.sender_id === selectedDmMemberId && msg.recipient_id === currentMemberId));

          if (isGroupChat || isCurrentDm) {
            setMessages((prev) => [...prev, msg]);
          }
        } else if (data.type === 'LOCATION_UPDATED' || data.type === 'MEMBER_LOCATION_TOGGLED') {
          fetchDashboard();
          if (data.alert) {
            if (chatType === 'group') {
              setMessages((prev) => [...prev, data.alert]);
            }
            if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
              new Notification('KinPulse Alert', { body: data.alert.body, icon: '/icon-192.png' });
            }
          }
          if (data.member && pingingMemberIdRef.current && data.member.id === pingingMemberIdRef.current) {
            setPingStatusMessage(`📍 Received ${data.member.name}'s real-time location!`);
            if (leafletMap.current && data.member.current_lat && data.member.current_lng) {
              leafletMap.current.flyTo([data.member.current_lat, data.member.current_lng], 17, { duration: 1.2 });
            }
            setTimeout(() => {
              setPingingMemberId(null);
              pingingMemberIdRef.current = null;
              setPingStatusMessage('');
            }, 3500);
          }
        } else if (data.type === 'LOCATION_REQUESTED') {
          const myId = currentMemberIdRef.current;
          if (data.targetMemberId === myId) {
            setPingStatusMessage(`📡 ${data.requesterName || 'Family member'} requested your location...`);
            if ('geolocation' in navigator) {
              navigator.geolocation.getCurrentPosition(
                async (pos) => {
                  const { latitude, longitude, accuracy } = pos.coords;
                  try {
                    await apiFetch('/api/location/update', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({
                        memberId: myId,
                        lat: latitude,
                        lng: longitude,
                        locationName: `Live GPS (±${Math.round(accuracy)}m)`
                      })
                    });
                    setPingStatusMessage('Location sent successfully');
                    setTimeout(() => setPingStatusMessage(''), 2500);
                  } catch (e) {
                    console.error('Failed to post requested location:', e);
                  }
                },
                (err) => console.warn('Geolocation ping error:', err),
                { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
              );
            }
          }
        } else if (data.type === 'JOURNEY_STARTED' || data.type === 'JOURNEY_COMPLETED' || data.type === 'FAMILY_SETUP_COMPLETED' || data.type === 'FAMILY_RESET' || data.type === 'MEMBER_ADDED') {
          fetchDashboard();
          fetchMessages();
        }
      } catch (err) {
        console.error('WS error', err);
      }
    };
    } catch (e) {
      console.warn('WS init error:', e);
    }

    return () => { if (ws) ws.close(); };
  }, [chatType, selectedDmMemberId, currentMemberId]);

  // Report Device Battery Level (Real-time hardware integration)
  useEffect(() => {
    if (!currentMemberId) return;

    const reportBattery = async () => {
      try {
        if (typeof navigator !== 'undefined' && 'getBattery' in navigator) {
          const b = await navigator.getBattery();
          const level = Math.round(b.level * 100);
          apiFetch('/api/member/battery', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ memberId: currentMemberId, batteryLevel: level })
          });
        }
      } catch (e) {}
    };

    reportBattery();
    const interval = setInterval(reportBattery, 60000);
    return () => clearInterval(interval);
  }, [currentMemberId]);

  // Accurate GPS Detection
  const detectAccurateGps = (target = 'onboarding') => {
    if (!('geolocation' in navigator)) {
      setGpsError('Geolocation is not supported on this device.');
      return;
    }

    setDetectingGps(true);
    setGpsError('');

    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const { latitude, longitude, accuracy } = pos.coords;
        setDetectingGps(false);
        setCurrentGpsCoords({ lat: latitude, lng: longitude, accuracy });

        // Reverse geocode via OpenStreetMap Nominatim with safe 4s timeout
        let streetAddress = `${latitude.toFixed(5)}, ${longitude.toFixed(5)}`;
        try {
          const controller = new AbortController();
          const timer = setTimeout(() => controller.abort(), 4000);
          const res = await fetch(
            `https://nominatim.openstreetmap.org/reverse?format=json&lat=${latitude}&lon=${longitude}`,
            { signal: controller.signal }
          );
          clearTimeout(timer);
          if (res.ok) {
            const data = await res.json();
            streetAddress = data.display_name || `${latitude.toFixed(5)}, ${longitude.toFixed(5)}`;
          }
        } catch (e) {
          streetAddress = `${latitude.toFixed(5)}, ${longitude.toFixed(5)}`;
        }

        if (target === 'onboarding') {
          setOnboardingForm((prev) => ({
            ...prev,
            homeLat: latitude,
            homeLng: longitude,
            homeAddress: streetAddress,
            gpsAccuracy: Math.round(accuracy)
          }));

          if (previewLeaflet.current) {
            previewLeaflet.current.setView([latitude, longitude], 16);
            if (previewMarker.current) previewMarker.current.setLatLng([latitude, longitude]);
            if (previewCircle.current) previewCircle.current.setLatLng([latitude, longitude]);
          }
        } else if (target === 'settings') {
          setHomeForm((prev) => ({
            ...prev,
            lat: latitude,
            lng: longitude,
            address: streetAddress
          }));
        }
      },
      (err) => {
        setDetectingGps(false);
        setGpsError(`GPS Error: ${err.message}. Please allow location access.`);
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
    );
  };

  // Preview Map for Onboarding (Google Tiles / Esri - ZERO WATERMARK)
  useEffect(() => {
    if (dashboard?.setupRequired && onboardingStep === 2 && previewMapRef.current && window.L) {
      if (!previewLeaflet.current) {
        const pMap = window.L.map(previewMapRef.current, {
          center: [onboardingForm.homeLat, onboardingForm.homeLng],
          zoom: 16,
          zoomControl: false,
          attributionControl: false
        });

        // Google Maps Street tiles (fast, beautiful, no watermark)
        const tLayer = window.L.tileLayer(MAP_LAYERS.google.url, {
          maxZoom: 20
        }).addTo(pMap);
        previewTileRef.current = tLayer;

        const circle = window.L.circle([onboardingForm.homeLat, onboardingForm.homeLng], {
          color: '#10b981',
          fillColor: '#10b981',
          fillOpacity: 0.25,
          radius: onboardingForm.homeRadiusMeters,
          weight: 2
        }).addTo(pMap);
        previewCircle.current = circle;

        const homeIcon = window.L.divIcon({
          className: 'custom-preview-pin',
          html: `<div style="background:#064e3b; border:2.5px solid #34d399; width:42px; height:42px; border-radius:50%; display:flex; align-items:center; justify-content:center; box-shadow:0 0 20px rgba(52,211,153,0.6);"><span style="font-size:22px;">🏡</span></div>`,
          iconSize: [42, 42],
          iconAnchor: [21, 21]
        });

        const marker = window.L.marker([onboardingForm.homeLat, onboardingForm.homeLng], {
          icon: homeIcon,
          draggable: true
        }).addTo(pMap);
        previewMarker.current = marker;

        marker.on('dragend', async (e) => {
          const latLng = e.target.getLatLng();
          circle.setLatLng(latLng);
          setOnboardingForm((prev) => ({
            ...prev,
            homeLat: latLng.lat,
            homeLng: latLng.lng
          }));
        });

        previewLeaflet.current = pMap;
      }
    }
  }, [dashboard?.setupRequired, onboardingStep]);

  // Main Radar Map (Full screen, multiple tile layers)
  useEffect(() => {
    if (dashboard?.setupRequired || activeTab !== 'map' || !mapRef.current || !dashboard?.family || !window.L) return;

    if (!leafletMap.current) {
      const map = window.L.map(mapRef.current, {
        center: [dashboard.family.home_lat, dashboard.family.home_lng],
        zoom: 16,
        zoomControl: false,
        attributionControl: false
      });

      const tLayer = window.L.tileLayer(MAP_LAYERS[mapLayerType].url, {
        maxZoom: MAP_LAYERS[mapLayerType].maxZoom
      }).addTo(map);
      tileLayerRef.current = tLayer;

      leafletMap.current = map;
    } else {
      // Update tile layer if changed
      if (tileLayerRef.current) {
        leafletMap.current.removeLayer(tileLayerRef.current);
      }
      const tLayer = window.L.tileLayer(MAP_LAYERS[mapLayerType].url, {
        maxZoom: MAP_LAYERS[mapLayerType].maxZoom
      }).addTo(leafletMap.current);
      tileLayerRef.current = tLayer;
    }

    const map = leafletMap.current;

    // Clear old pins & circle
    mapMarkers.current.forEach((m) => map.removeLayer(m));
    mapMarkers.current = [];
    if (homeCircleRef.current) map.removeLayer(homeCircleRef.current);

    // Home Perimeter Safe Zone Circle
    const circle = window.L.circle([dashboard.family.home_lat, dashboard.family.home_lng], {
      color: '#10b981',
      fillColor: '#10b981',
      fillOpacity: 0.18,
      radius: dashboard.family.home_radius_meters,
      weight: 2.5,
      dashArray: '6, 8'
    }).addTo(map);
    homeCircleRef.current = circle;

    // Home Marker
    const homeIcon = window.L.divIcon({
      className: 'custom-home-pin',
      html: `
        <div style="background-color: #064e3b; border: 2.5px solid #34d399; width: 44px; height: 44px; border-radius: 50%; display: flex; align-items: center; justify-content: center; box-shadow: 0 0 25px rgba(52, 211, 153, 0.6);">
          <span style="font-size: 22px;">🏡</span>
        </div>
      `,
      iconSize: [44, 44],
      iconAnchor: [22, 22]
    });
    const homeMarker = window.L.marker([dashboard.family.home_lat, dashboard.family.home_lng], { icon: homeIcon })
      .bindPopup(`<div style="color:#0f1715; font-size:12px; font-weight:600;"><b>${dashboard.family.name}</b><br/>Safe Perimeter: ${dashboard.family.home_radius_meters}m</div>`)
      .addTo(map);
    mapMarkers.current.push(homeMarker);

    // Family Member Location Pins
    dashboard.members.forEach((m) => {
      const isSharing = m.location_sharing && (!m.sharing_until || new Date(m.sharing_until) > new Date());
      const isSelf = m.id === currentMemberId;

      const markerHtml = `
        <div style="position: relative;">
          <div style="
            background: ${isSharing ? m.avatar_color : '#475569'};
            color: #ffffff;
            font-weight: 800;
            font-size: 12px;
            width: 40px;
            height: 40px;
            border-radius: 50%;
            display: flex;
            align-items: center;
            justify-content: center;
            border: 2.5px solid ${isSelf ? '#ffffff' : '#070b0a'};
            box-shadow: 0 6px 18px rgba(0,0,0,0.85);
          ">
            ${m.name.slice(0, 2).toUpperCase()}
          </div>
          ${
            m.is_at_home
              ? '<span style="position: absolute; bottom: -2px; right: -2px; background: #10b981; border: 2.5px solid #070b0a; width: 14px; height: 14px; border-radius: 50%; box-shadow: 0 0 8px #10b981;"></span>'
              : '<span style="position: absolute; bottom: -2px; right: -2px; background: #f59e0b; border: 2.5px solid #070b0a; width: 14px; height: 14px; border-radius: 50%; box-shadow: 0 0 8px #f59e0b;"></span>'
          }
        </div>
      `;

      const memberIcon = window.L.divIcon({
        className: 'custom-member-pin',
        html: markerHtml,
        iconSize: [40, 40],
        iconAnchor: [20, 20]
      });

      const memberMarker = window.L.marker([m.current_lat, m.current_lng], { icon: memberIcon })
        .bindPopup(`
          <div style="color: #070b0a; font-size: 12px; padding: 4px;">
            <b>${m.name}</b> (${m.role})<br/>
            Status: ${m.is_at_home ? '🟢 At Home' : '🟠 Away (' + Math.round(m.distanceFromHomeMeters) + 'm)'}<br/>
            Location: ${isSharing ? m.location_name : '🔒 Hidden'}<br/>
            Battery: ${m.battery_level}%
          </div>
        `)
        .addTo(map);

      mapMarkers.current.push(memberMarker);
    });
  }, [dashboard, activeTab, currentMemberId, mapLayerType]);

  // Complete Setup
  const handleCompleteSetup = async (e) => {
    e.preventDefault();
    if (!onboardingForm.familyName.trim() || !onboardingForm.leaderName.trim()) return;

    try {
      const res = await apiFetch('/api/family/setup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(onboardingForm)
      });
      if (res.ok) {
        const data = await res.json();
        setCurrentMemberId(data.leader.id);
        if (typeof window !== 'undefined') {
          localStorage.setItem('kinpulse_member_id', data.leader.id);
        }
        await fetchDashboard();
        setShowInviteModal(true);
      }
    } catch (err) {
      console.error('Failed to complete setup', err);
    }
  };

  // Join Family with Invite Code
  const handleJoinFamily = async (e) => {
    e.preventDefault();
    if (!joinForm.inviteCode.trim() || !joinForm.name.trim()) return;

    setJoinLoading(true);
    setJoinError('');
    try {
      const res = await apiFetch('/api/family/join', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...joinForm,
          inviteCode: joinForm.inviteCode.trim().toUpperCase()
        })
      });
      const data = await res.json();
      if (!res.ok) {
        setJoinError(data.error || 'Failed to join family');
        return;
      }

      setCurrentMemberId(data.member.id);
      if (typeof window !== 'undefined') {
        localStorage.setItem('kinpulse_member_id', data.member.id);
      }
      fetchDashboard();
    } catch (err) {
      setJoinError('Network error. Ensure server is reachable.');
    } finally {
      setJoinLoading(false);
    }
  };

  const getInviteLink = () => {
    const code = dashboard?.family?.invite_code || '';
    if (typeof window === 'undefined') return '';
    const host = window.location.hostname === 'localhost' ? '192.168.1.12:4000' : window.location.host;
    return `${window.location.protocol}//${host}/?invite=${code}`;
  };

  const handleCopyCode = async () => {
    const code = dashboard?.family?.invite_code;
    if (!code) return;
    try {
      await navigator.clipboard.writeText(code);
      setCopiedInvite(true);
      setTimeout(() => setCopiedInvite(false), 2000);
    } catch (e) {}
  };

  const handleCopyLink = async () => {
    const link = getInviteLink();
    if (!link) return;
    try {
      await navigator.clipboard.writeText(link);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    } catch (e) {}
  };

  const handleShareInvite = async () => {
    const code = dashboard?.family?.invite_code;
    const link = getInviteLink();
    const familyName = dashboard?.family?.name || 'our family';

    if (navigator.share) {
      try {
        await navigator.share({
          title: `Join ${familyName} on KinPulse`,
          text: `Join ${familyName} on KinPulse! Use invite code: ${code}\n${link}`,
          url: link
        });
        return;
      } catch (e) {}
    }
    handleCopyLink();
  };

  // Add Member
  const handleAddMember = async (e) => {
    e.preventDefault();
    if (!newMemberForm.name.trim() || !dashboard?.family) return;

    try {
      const res = await apiFetch('/api/family/members', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          familyId: dashboard.family.id,
          name: newMemberForm.name.trim(),
          email: newMemberForm.email.trim(),
          avatarColor: newMemberForm.avatarColor
        })
      });
      if (res.ok) {
        const data = await res.json();
        setShowAddMemberModal(false);
        setNewMemberForm({ name: '', email: '', avatarColor: '#06b6d4' });
        if (!currentMemberId && data.member) {
          setCurrentMemberId(data.member.id);
          if (typeof window !== 'undefined') {
            localStorage.setItem('kinpulse_member_id', data.member.id);
          }
        }
        fetchDashboard();
      }
    } catch (err) {
      console.error('Failed to add member', err);
    }
  };

  // Reset Family
  const handleResetFamily = async () => {
    if (!confirm('Are you sure you want to reset this family? All history and perimeters will be cleared.')) return;
    await apiFetch('/api/family/reset', { method: 'POST' });
    if (typeof window !== 'undefined') {
      localStorage.removeItem('kinpulse_member_id');
    }
    setCurrentMemberId('');
    setOnboardingStep(1);
    fetchDashboard();
  };

  // On-demand Location Refresh for Self (No 24/7 background drain)
  const refreshMyLocation = () => {
    if (!('geolocation' in navigator)) {
      alert('Geolocation is not supported by your device.');
      return;
    }
    setPingStatusMessage('Acquiring high-accuracy GPS coordinates...');
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const { latitude, longitude, accuracy } = pos.coords;
        setCurrentGpsCoords({ lat: latitude, lng: longitude, accuracy });
        if (leafletMap.current) {
          leafletMap.current.flyTo([latitude, longitude], 17, { duration: 1.2 });
        }
        if (currentMemberId) {
          try {
            await apiFetch('/api/location/update', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                memberId: currentMemberId,
                lat: latitude,
                lng: longitude,
                locationName: `Live GPS (±${Math.round(accuracy)}m)`
              })
            });
            fetchDashboard();
          } catch (e) {
            console.error('Failed to update location:', e);
          }
        }
        setPingStatusMessage('Location updated');
        setTimeout(() => setPingStatusMessage(''), 2500);
      },
      (err) => {
        setPingStatusMessage(`GPS error: ${err.message}`);
        setTimeout(() => setPingStatusMessage(''), 3000);
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
    );
  };

  // On-demand location request ping for another family member
  const handleRequestLocation = async (targetMember) => {
    if (!currentMemberId || !targetMember) return;
    setPingingMemberId(targetMember.id);
    pingingMemberIdRef.current = targetMember.id;
    setPingStatusMessage(`Pinging ${targetMember.name}'s phone for real-time location...`);

    try {
      const res = await apiFetch('/api/location/request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          requesterId: currentMemberId,
          targetMemberId: targetMember.id
        })
      });
      const data = await res.json();
      if (!res.ok) {
        setPingStatusMessage(`Failed to ping: ${data.error || 'Offline'}`);
        setTimeout(() => {
          setPingingMemberId(null);
          pingingMemberIdRef.current = null;
          setPingStatusMessage('');
        }, 3000);
      }
    } catch (err) {
      setPingStatusMessage('Unable to reach server to ping member.');
      setTimeout(() => {
        setPingingMemberId(null);
        pingingMemberIdRef.current = null;
        setPingStatusMessage('');
      }, 3000);
    }
  };

  // Location Sharing Toggle
  const handleToggleSharing = async (turnOn, preset = '24h') => {
    if (!currentMemberId) return;
    try {
      const res = await apiFetch('/api/location/toggle', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          memberId: currentMemberId,
          sharing: turnOn,
          durationPreset: preset
        })
      });
      if (res.ok) {
        setShowDurationModal(false);
        fetchDashboard();
      }
    } catch (err) {
      console.error('Failed to toggle location sharing', err);
    }
  };

  // Simulate Leaving/Returning Home
  const handleSimulateGeofence = async (action) => {
    const member = dashboard?.members?.find((m) => m.id === currentMemberId);
    if (!member || !dashboard?.family) return;

    const isLeaving = action === 'leave';
    const targetLat = isLeaving ? dashboard.family.home_lat + 0.005 : dashboard.family.home_lat;
    const targetLng = isLeaving ? dashboard.family.home_lng + 0.006 : dashboard.family.home_lng;
    const locationName = isLeaving ? 'Outside Home Boundary' : 'Home Sanctuary';

    try {
      await apiFetch('/api/location/update', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          memberId: member.id,
          lat: targetLat,
          lng: targetLng,
          locationName
        })
      });
      fetchDashboard();
      fetchMessages();
    } catch (err) {
      console.error('Geofence test failed', err);
    }
  };

  // Send Message
  const handleSendMessage = async (e) => {
    e.preventDefault();
    if (!messageInput.trim() || !dashboard?.family || !currentMemberId) return;

    try {
      const res = await apiFetch('/api/messages', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          familyId: dashboard.family.id,
          senderId: currentMemberId,
          recipientId: chatType === 'dm' ? selectedDmMemberId : null,
          body: messageInput.trim(),
          msgType: 'text'
        })
      });
      if (res.ok) {
        setMessageInput('');
        fetchMessages();
      }
    } catch (err) {
      console.error('Failed to send message', err);
    }
  };

  // Start Journey
  const handleStartJourney = async (e) => {
    e.preventDefault();
    if (!journeyForm.destination.trim() || !dashboard?.family || !currentMemberId) return;

    try {
      const res = await apiFetch('/api/journeys', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          familyId: dashboard.family.id,
          memberId: currentMemberId,
          destinationName: journeyForm.destination.trim(),
          transportMode: journeyForm.transportMode,
          etaMinutes: journeyForm.etaMinutes
        })
      });
      if (res.ok) {
        setShowJourneyModal(false);
        setJourneyForm({ destination: '', transportMode: 'car', etaMinutes: 20 });
        fetchDashboard();
        fetchMessages();
        setActiveTab('journeys');
      }
    } catch (err) {
      console.error('Failed to start journey', err);
    }
  };

  // Mark Journey Complete
  const handleCompleteJourney = async (journeyId) => {
    try {
      await apiFetch(`/api/journeys/${journeyId}/complete`, { method: 'POST' });
      fetchDashboard();
      fetchMessages();
    } catch (err) {
      console.error('Failed to complete journey', err);
    }
  };

  // Emergency SOS
  const handleSendSos = async () => {
    const member = dashboard?.members?.find((m) => m.id === currentMemberId);
    if (!member || !dashboard?.family) return;
    if (!confirm('Trigger emergency SOS alert to all family members?')) return;

    await apiFetch('/api/messages', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        familyId: dashboard.family.id,
        senderId: member.id,
        recipientId: null,
        body: `🚨 SOS EMERGENCY: ${member.name} triggered an urgent safety alert! Immediate attention requested.`,
        msgType: 'geofence_alert'
      })
    });
    fetchMessages();
    setActiveTab('chat');
  };

  // Save Home Settings
  const handleSaveHome = async (e) => {
    e.preventDefault();
    if (!dashboard?.family) return;

    try {
      await apiFetch('/api/family/home', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          familyId: dashboard.family.id,
          address: homeForm.address,
          lat: parseFloat(homeForm.lat),
          lng: parseFloat(homeForm.lng),
          radiusMeters: parseInt(homeForm.radius, 10),
          leaderId: currentMemberId
        })
      });
      fetchDashboard();
      alert('Home perimeter updated successfully!');
    } catch (err) {
      console.error('Failed to update home', err);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#070b0a] flex items-center justify-center text-emerald-400">
        <div className="flex flex-col items-center gap-3">
          <RefreshCw className="w-8 h-8 animate-spin text-emerald-400" />
          <span className="text-sm font-medium tracking-wide text-slate-400">Loading KinPulse...</span>
        </div>
      </div>
    );
  }

  // ==========================================================
  // GATEWAY: IF DEVICE IS NOT LOGGED IN TO ANY FAMILY MEMBER
  // ==========================================================
  if (!currentMemberId) {
    if (dashboard?.setupRequired || entryMode === 'create') {
      return (
        <div className="min-h-screen bg-[#070b0a] text-slate-100 flex justify-center selection:bg-emerald-500 selection:text-black">
          <div className="w-full max-w-[460px] min-h-screen flex flex-col bg-[#0b1210] border-x border-white/[0.06] shadow-2xl p-5 justify-between">
            <div>
              <div className="text-center pt-4 pb-6">
                <div className="w-14 h-14 mx-auto rounded-3xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center mb-3 shadow-[0_0_24px_rgba(16,185,129,0.3)]">
                  <Home className="w-7 h-7 text-emerald-400" />
                </div>
                <h1 className="text-2xl font-extrabold tracking-tight text-white">Create Family Space</h1>
                <p className="text-xs text-slate-400 mt-1">Set up your private home family radar</p>
              </div>

              <div className="flex items-center justify-between mb-6 px-3">
                <div className="flex items-center gap-2">
                  <span className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold ${onboardingStep === 1 ? 'bg-emerald-500 text-black' : 'bg-emerald-950 text-emerald-400 border border-emerald-700'}`}>
                    1
                  </span>
                  <span className="text-xs font-medium text-slate-200">Family Info</span>
                </div>
                <div className="flex-1 h-0.5 mx-3 bg-white/[0.08]" />
                <div className="flex items-center gap-2">
                  <span className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold ${onboardingStep === 2 ? 'bg-emerald-500 text-black' : 'bg-[#182623] text-slate-400'}`}>
                    2
                  </span>
                  <span className="text-xs font-medium text-slate-400">Home GPS</span>
                </div>
              </div>

              {onboardingStep === 1 && (
                <div className="space-y-4">
                  <div className="space-y-4 bg-[#111c19] border border-white/[0.06] p-5 rounded-3xl shadow-xl">
                    <div>
                      <label className="text-xs font-semibold text-slate-300 block mb-1.5">Family Space Name</label>
                      <input
                        type="text"
                        value={onboardingForm.familyName}
                        onChange={(e) => setOnboardingForm({ ...onboardingForm, familyName: e.target.value })}
                        placeholder="e.g. The Sharma Family"
                        className="w-full bg-[#162521] text-white px-3.5 py-3 rounded-2xl border border-white/[0.08] focus:border-emerald-400 focus:outline-none text-sm font-medium"
                        required
                      />
                      <p className="text-[11px] text-slate-500 mt-1">Visible to all household members</p>
                    </div>

                    <div>
                      <label className="text-xs font-semibold text-slate-300 block mb-1.5">Your Name (Family Leader)</label>
                      <input
                        type="text"
                        value={onboardingForm.leaderName}
                        onChange={(e) => setOnboardingForm({ ...onboardingForm, leaderName: e.target.value })}
                        placeholder="e.g. Pranav Sharma"
                        className="w-full bg-[#162521] text-white px-3.5 py-3 rounded-2xl border border-white/[0.08] focus:border-emerald-400 focus:outline-none text-sm font-medium"
                        required
                      />
                    </div>

                    <div>
                      <label className="text-xs font-semibold text-slate-300 block mb-1.5">Your Email</label>
                      <input
                        type="email"
                        value={onboardingForm.leaderEmail}
                        onChange={(e) => setOnboardingForm({ ...onboardingForm, leaderEmail: e.target.value })}
                        placeholder="e.g. pranav@kinpulse.local"
                        className="w-full bg-[#162521] text-white px-3.5 py-3 rounded-2xl border border-white/[0.08] focus:border-emerald-400 focus:outline-none text-sm font-medium"
                      />
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setOnboardingStep(2);
                      detectAccurateGps('onboarding');
                    }}
                    disabled={!onboardingForm.familyName.trim() || !onboardingForm.leaderName.trim()}
                    className="w-full bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-black py-3.5 rounded-2xl font-bold transition flex items-center justify-center gap-2 shadow-lg"
                  >
                    <span>Continue to Home Location</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>

                  {!dashboard?.setupRequired && (
                    <button
                      type="button"
                      onClick={() => setEntryMode('join')}
                      className="w-full text-slate-400 hover:text-emerald-400 text-xs py-2 font-medium transition"
                    >
                      Have a family invite code? Tap to join
                    </button>
                  )}
                </div>
              )}

              {onboardingStep === 2 && (
                <form onSubmit={handleCompleteSetup} className="space-y-4">
                  <div className="space-y-3">
                    <button
                      type="button"
                      onClick={() => detectAccurateGps('onboarding')}
                      disabled={detectingGps}
                      className="w-full bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 text-emerald-300 p-3.5 rounded-2xl flex items-center justify-between text-xs font-bold transition"
                    >
                      <div className="flex items-center gap-2">
                        <Crosshair className={`w-4 h-4 text-emerald-400 ${detectingGps ? 'animate-spin' : ''}`} />
                        <span>{detectingGps ? 'Detecting Real GPS Location...' : '📍 Tap to Use Current Real GPS Location'}</span>
                      </div>
                      {onboardingForm.gpsAccuracy && (
                        <span className="text-[10px] bg-emerald-950 px-2 py-0.5 rounded-full text-emerald-300 border border-emerald-800">
                          ±{onboardingForm.gpsAccuracy}m
                        </span>
                      )}
                    </button>

                    {gpsError && (
                      <div className="p-2.5 rounded-xl bg-rose-950/40 border border-rose-500/30 text-rose-300 text-xs">
                        {gpsError}
                      </div>
                    )}

                    <div className="h-[200px] w-full rounded-2xl overflow-hidden border border-white/[0.08] relative">
                      <div ref={previewMapRef} className="w-full h-full" />
                      <div className="absolute top-2 left-2 z-[1000] bg-[#070b0a]/90 backdrop-blur-md px-2.5 py-1 rounded-lg text-[10px] text-emerald-300 font-semibold border border-white/[0.1]">
                        Drag pin to fine-tune home
                      </div>
                    </div>

                    <div>
                      <label className="text-[11px] font-semibold text-slate-300 block mb-1">Home Address / Location Name</label>
                      <input
                        type="text"
                        value={onboardingForm.homeAddress}
                        onChange={(e) => setOnboardingForm({ ...onboardingForm, homeAddress: e.target.value })}
                        placeholder="e.g. Mehatpur, Una, Himachal Pradesh"
                        className="w-full bg-[#162521] text-white px-3 py-2 rounded-xl border border-white/[0.08] focus:border-emerald-400 focus:outline-none text-xs font-medium"
                        required
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-2 text-xs">
                      <div className="bg-[#121c19] p-2 rounded-xl border border-white/[0.06]">
                        <span className="text-[10px] text-slate-500 block">Latitude</span>
                        <span className="font-mono text-slate-200">{onboardingForm.homeLat.toFixed(5)}</span>
                      </div>
                      <div className="bg-[#121c19] p-2 rounded-xl border border-white/[0.06]">
                        <span className="text-[10px] text-slate-500 block">Longitude</span>
                        <span className="font-mono text-slate-200">{onboardingForm.homeLng.toFixed(5)}</span>
                      </div>
                    </div>

                    <div>
                      <label className="text-[11px] font-semibold text-slate-300 flex items-center justify-between mb-1">
                        <span>Geofence Safe Zone</span>
                        <span className="text-emerald-400 font-bold">{onboardingForm.homeRadiusMeters} meters</span>
                      </label>
                      <input
                        type="range"
                        min="50"
                        max="500"
                        step="10"
                        value={onboardingForm.homeRadiusMeters}
                        onChange={(e) => {
                          const val = parseInt(e.target.value, 10);
                          setOnboardingForm({ ...onboardingForm, homeRadiusMeters: val });
                          if (previewCircle.current) previewCircle.current.setRadius(val);
                        }}
                        className="w-full accent-emerald-500 cursor-pointer"
                      />
                      <span className="text-[10px] text-slate-500 block mt-0.5">
                        Leaving this perimeter will alert the family group chat automatically.
                      </span>
                    </div>
                  </div>

                  <div className="flex gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setOnboardingStep(1)}
                      className="w-1/3 bg-[#182824] text-slate-300 py-3.5 rounded-2xl font-semibold text-xs"
                    >
                      Back
                    </button>
                    <button
                      type="submit"
                      className="flex-1 bg-emerald-500 hover:bg-emerald-400 text-black py-3.5 rounded-2xl font-bold transition shadow-lg text-sm flex items-center justify-center gap-1.5"
                    >
                      <Sparkles className="w-4 h-4" />
                      <span>Launch Family Radar</span>
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>
        </div>
      );
    }

    // Default: Join Family with Invite Code
    return (
      <div className="min-h-screen bg-[#070b0a] text-slate-100 flex justify-center selection:bg-emerald-500 selection:text-black">
        <div className="w-full max-w-[460px] min-h-screen flex flex-col bg-[#0b1210] border-x border-white/[0.06] shadow-2xl p-6 justify-between">
          <div className="space-y-6 pt-4">
            <div className="text-center">
              <div className="w-16 h-16 mx-auto rounded-3xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center mb-3 shadow-[0_0_24px_rgba(16,185,129,0.3)]">
                <Key className="w-8 h-8 text-emerald-400" />
              </div>
              <h1 className="text-2xl font-black text-white tracking-tight">
                {dashboard?.family ? `Join ${dashboard.family.name}` : 'Join Family Space'}
              </h1>
              <p className="text-xs text-slate-400 mt-1">Enter your family's invite code or link to connect</p>
            </div>

            <form onSubmit={handleJoinFamily} className="space-y-4">
              <div className="bg-[#111c19] border border-white/[0.06] p-5 rounded-3xl shadow-xl space-y-4">
                <div>
                  <label className="text-xs font-semibold text-slate-300 block mb-1.5">Family Invite Code</label>
                  <input
                    type="text"
                    value={joinForm.inviteCode}
                    onChange={(e) => setJoinForm({ ...joinForm, inviteCode: e.target.value.toUpperCase() })}
                    placeholder="e.g. SHAR82"
                    maxLength={10}
                    className="w-full bg-[#162521] text-emerald-300 font-mono text-center tracking-[0.25em] text-lg font-bold px-3 py-3 rounded-2xl border border-emerald-500/30 focus:border-emerald-400 focus:outline-none uppercase placeholder:tracking-normal placeholder:font-sans placeholder:text-sm placeholder:text-slate-600"
                    required
                  />
                  <p className="text-[11px] text-slate-500 mt-1 text-center">Ask your family leader for their 6-character code</p>
                </div>

                <div>
                  <label className="text-xs font-semibold text-slate-300 block mb-1.5">Your Name</label>
                  <input
                    type="text"
                    value={joinForm.name}
                    onChange={(e) => setJoinForm({ ...joinForm, name: e.target.value })}
                    placeholder="e.g. Aarav, Mom, Partner"
                    className="w-full bg-[#162521] text-white px-3.5 py-3 rounded-2xl border border-white/[0.08] focus:border-emerald-400 focus:outline-none text-sm font-medium"
                    required
                  />
                </div>

                <div>
                  <label className="text-xs font-semibold text-slate-300 block mb-1.5">Your Email (Optional)</label>
                  <input
                    type="email"
                    value={joinForm.email}
                    onChange={(e) => setJoinForm({ ...joinForm, email: e.target.value })}
                    placeholder="e.g. aarav@kinpulse.local"
                    className="w-full bg-[#162521] text-white px-3.5 py-3 rounded-2xl border border-white/[0.08] focus:border-emerald-400 focus:outline-none text-sm font-medium"
                  />
                </div>

                <div>
                  <label className="text-xs font-semibold text-slate-300 block mb-1.5">Avatar Color</label>
                  <div className="flex gap-2.5 justify-center py-1">
                    {['#10b981', '#06b6d4', '#f59e0b', '#a855f7', '#ec4899', '#3b82f6'].map((color) => (
                      <button
                        key={color}
                        type="button"
                        onClick={() => setJoinForm({ ...joinForm, avatarColor: color })}
                        className={`w-8 h-8 rounded-full transition ${joinForm.avatarColor === color ? 'ring-2 ring-white scale-110 shadow-lg' : 'opacity-70 hover:opacity-100'}`}
                        style={{ backgroundColor: color }}
                      />
                    ))}
                  </div>
                </div>

                {joinError && (
                  <div className="p-3 rounded-xl bg-rose-950/40 border border-rose-500/30 text-rose-300 text-xs text-center font-medium">
                    {joinError}
                  </div>
                )}
              </div>

              <button
                type="submit"
                disabled={joinLoading || !joinForm.inviteCode.trim() || !joinForm.name.trim()}
                className="w-full bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-black py-3.5 rounded-2xl font-bold transition shadow-lg text-sm flex items-center justify-center gap-2"
              >
                {joinLoading ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                <span>Connect & Enter Family Radar</span>
              </button>
            </form>
          </div>

          <div className="pt-4 pb-2 text-center">
            <button
              type="button"
              onClick={() => setEntryMode('create')}
              className="text-xs text-slate-400 hover:text-emerald-400 transition"
            >
              Want to set up a brand new family? <span className="underline font-semibold text-slate-300">Create Here</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ==========================================
  // VIEW 3: IMMERSIVE FIND MY / LIFE360 GRADE UI
  // ==========================================
  const currentMember = dashboard?.members?.find((m) => m.id === currentMemberId) || dashboard?.members?.[0];
  const isLeader = currentMember?.role === 'leader';
  const isLocationActive = currentMember?.location_sharing && (!currentMember.sharing_until || new Date(currentMember.sharing_until) > new Date());
  const otherMembers = dashboard?.members?.filter((m) => m.id !== currentMemberId) || [];
  const atHomeCount = dashboard?.members?.filter((m) => m.is_at_home).length || 0;

  return (
    <div className="min-h-screen bg-[#070b0a] text-slate-100 flex justify-center selection:bg-emerald-500 selection:text-black">
      <div className="w-full max-w-[460px] h-screen flex flex-col bg-[#0b1210] border-x border-white/[0.06] shadow-2xl relative overflow-hidden">
        
        {/* ================= MAP TAB (FULL-SCREEN IMMERSIVE) ================= */}
        {activeTab === 'map' && (
          <div className="relative w-full h-full flex flex-col">
            
            {/* The Full Screen Map */}
            <div className="absolute inset-0 z-0">
              <div ref={mapRef} className="w-full h-full" />
            </div>

            {/* Floating Top Header (Glassmorphic Pill) */}
            <div className="relative z-20 px-4 pt-4">
              <div className="bg-[#0e1614]/90 backdrop-blur-xl border border-white/[0.1] rounded-3xl p-3 shadow-2xl flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
                    <Home className="w-5 h-5" />
                  </div>
                  <div>
                    <h1 className="text-sm font-extrabold text-white tracking-tight flex items-center gap-1.5">
                      {dashboard?.family?.name || 'My Family'}
                    </h1>
                    <div className="flex items-center gap-1.5 text-[10px] text-slate-400">
                      <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
                      <span>{atHomeCount}/{dashboard?.members?.length || 0} At Home</span>
                    </div>
                  </div>
                </div>

                {/* Right controls: SOS & Profile Switcher */}
                <div className="flex items-center gap-1.5">
                  <button
                    onClick={handleSendSos}
                    className="bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border border-rose-500/30 px-2.5 py-1.5 rounded-xl text-[10px] font-extrabold flex items-center gap-1 shadow-sm transition"
                    title="Emergency SOS"
                  >
                    <AlertOctagon className="w-3.5 h-3.5 text-rose-400" />
                    <span>SOS</span>
                  </button>

                  <button
                    onClick={() => setShowInviteModal(true)}
                    className="flex items-center gap-1.5 bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/30 rounded-xl px-2.5 py-1.5 text-xs font-bold transition shadow-sm"
                    title="Invite family members with code or link"
                  >
                    <Share2 className="w-3.5 h-3.5 text-emerald-400" />
                    <span>Invite</span>
                  </button>
                </div>
              </div>

              {/* Floating Action Pills under Header */}
              <div className="mt-2 flex items-center justify-between px-1">
                {/* Location Sharing status button */}
                <button
                  onClick={() => isLocationActive ? handleToggleSharing(false) : setShowDurationModal(true)}
                  className={`px-3 py-1.5 rounded-full text-xs font-semibold backdrop-blur-md border shadow-lg flex items-center gap-2 transition ${
                    isLocationActive
                      ? 'bg-emerald-950/80 border-emerald-500/40 text-emerald-300'
                      : 'bg-rose-950/80 border-rose-500/40 text-rose-300'
                  }`}
                >
                  <span className={`w-2 h-2 rounded-full ${isLocationActive ? 'bg-emerald-400 animate-pulse' : 'bg-rose-400'}`} />
                  <span>Sharing: {isLocationActive ? (currentMember?.sharing_duration_preset || 'ON') : 'OFF'}</span>
                </button>

                {/* Map Layer Switcher Pill */}
                <div className="flex bg-[#0e1614]/90 backdrop-blur-md rounded-full border border-white/[0.1] p-0.5 shadow-lg">
                  {[
                    { id: 'google', label: 'Streets' },
                    { id: 'satellite', label: 'Sat' },
                    { id: 'dark', label: 'Dark' }
                  ].map((l) => (
                    <button
                      key={l.id}
                      onClick={() => setMapLayerType(l.id)}
                      className={`px-2.5 py-1 rounded-full text-[10px] font-bold transition ${
                        mapLayerType === l.id ? 'bg-emerald-500 text-black' : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      {l.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* On-Demand Ping Status Toast */}
              {pingStatusMessage && (
                <div className="mt-2 mx-1 px-3 py-2 rounded-2xl bg-[#0e1614]/95 backdrop-blur-xl border border-emerald-500/40 text-emerald-200 text-xs font-medium shadow-2xl flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    {pingingMemberId ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-400 shrink-0" />
                    ) : (
                      <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                    )}
                    <span>{pingStatusMessage}</span>
                  </div>
                  <button onClick={() => setPingStatusMessage('')} className="text-slate-400 hover:text-white text-xs px-1">✕</button>
                </div>
              )}
            </div>

            {/* Recenter & On-Demand GPS Floating Controls */}
            <div className="absolute right-4 bottom-32 z-20 flex flex-col gap-2">
              <button
                onClick={refreshMyLocation}
                className="p-3 rounded-2xl bg-[#0e1614]/90 backdrop-blur-xl text-emerald-300 border border-white/[0.1] shadow-xl hover:bg-[#15221f] transition flex items-center justify-center active:scale-95"
                title="Update My Location"
              >
                <Locate className="w-5 h-5 text-emerald-400" />
              </button>

              <button
                onClick={() => {
                  if (leafletMap.current && dashboard?.family) {
                    leafletMap.current.setView([dashboard.family.home_lat, dashboard.family.home_lng], 16);
                  }
                }}
                className="p-3 rounded-2xl bg-[#0e1614]/90 backdrop-blur-xl text-emerald-300 border border-white/[0.1] shadow-xl hover:bg-[#15221f] transition"
                title="Recenter on Home"
              >
                <Compass className="w-5 h-5" />
              </button>
            </div>

            {/* Floating Bottom Drawer (Clean, Modern Card) */}
            <div className="absolute left-3 right-3 bottom-20 z-20">
              <div className="bg-[#0e1614]/95 backdrop-blur-2xl border border-white/[0.1] rounded-3xl p-3.5 shadow-2xl space-y-3">
                <div
                  onClick={() => setDrawerExpanded(!drawerExpanded)}
                  className="flex items-center justify-between cursor-pointer"
                >
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-white uppercase tracking-wider">Family Radar</span>
                    <span className="text-[10px] text-emerald-400 font-semibold bg-emerald-950 px-2 py-0.5 rounded-full border border-emerald-800">
                      Safe Zone: {dashboard?.family?.home_radius_meters}m
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        setShowInviteModal(true);
                      }}
                      className="text-emerald-400 hover:text-emerald-300 text-xs font-bold flex items-center gap-1 bg-emerald-500/10 px-2 py-0.5 rounded-lg border border-emerald-500/30"
                    >
                      <Share2 className="w-3 h-3" /> Invite
                    </button>
                    {drawerExpanded ? <ChevronDown className="w-4 h-4 text-slate-400" /> : <ChevronUp className="w-4 h-4 text-slate-400" />}
                  </div>
                </div>

                {/* Family Members Horizontal / Expandable List */}
                <div className={`space-y-2 ${drawerExpanded ? 'max-h-60 overflow-y-auto' : ''}`}>
                  {dashboard?.members?.map((m) => {
                    const isSharing = m.location_sharing && (!m.sharing_until || new Date(m.sharing_until) > new Date());
                    const isSelf = m.id === currentMemberId;

                    return (
                      <div
                        key={m.id}
                        onClick={() => {
                          if (leafletMap.current && m.current_lat && m.current_lng) {
                            leafletMap.current.flyTo([m.current_lat, m.current_lng], 17, { duration: 1 });
                          }
                        }}
                        className="flex items-center justify-between p-2.5 rounded-2xl bg-[#14201d] hover:bg-[#1a2b27] cursor-pointer transition border border-white/[0.05]"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div
                            className="w-9 h-9 shrink-0 rounded-xl flex items-center justify-center text-xs font-extrabold text-white shadow-md relative"
                            style={{ backgroundColor: m.avatar_color }}
                          >
                            {m.name.slice(0, 2).toUpperCase()}
                            <span
                              className={`absolute -bottom-1 -right-1 w-3 h-3 rounded-full border-2 border-[#14201d] ${
                                m.is_at_home ? 'bg-emerald-400' : 'bg-amber-400'
                              }`}
                            />
                          </div>
                          <div className="truncate">
                            <div className="text-xs font-bold text-white flex items-center gap-1">
                              {m.name} {isSelf && <span className="text-[10px] text-emerald-400 font-normal">(You)</span>}
                            </div>
                            <div className="text-[11px] text-slate-400 truncate">
                              {isSharing ? (
                                <span>{m.is_at_home ? 'At Home' : `${m.location_name} (~${Math.round(m.distanceFromHomeMeters)}m)`}</span>
                              ) : (
                                <span className="text-slate-500 italic">Location hidden</span>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          {!isSelf && (
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                handleRequestLocation(m);
                              }}
                              disabled={pingingMemberId === m.id}
                              className="px-2.5 py-1.5 rounded-xl text-[11px] font-bold bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/30 flex items-center gap-1 transition active:scale-95 disabled:opacity-50"
                              title={`Ping ${m.name} for current location`}
                            >
                              {pingingMemberId === m.id ? (
                                <Loader2 className="w-3 h-3 animate-spin text-emerald-400" />
                              ) : (
                                <Navigation className="w-3 h-3 text-emerald-400" />
                              )}
                              <span>{pingingMemberId === m.id ? 'Pinging...' : 'Ping'}</span>
                            </button>
                          )}
                          <div className="text-right">
                            <div className="flex items-center gap-1 text-[11px] text-slate-300 justify-end">
                              <BatteryCharging className="w-3 h-3 text-emerald-400" />
                              <span>{m.battery_level}%</span>
                            </div>
                            <span className="text-[10px] text-slate-500 block">
                              {m.is_at_home ? 'Safe' : 'Away'}
                            </span>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

          </div>
        )}

        {/* ================= TAB 2: CHATS & DMs ================= */}
        {activeTab === 'chat' && (
          <div className="flex-1 flex flex-col h-[calc(100vh-80px)]">
            <div className="p-3 bg-[#101917] border-b border-white/[0.07] flex gap-2">
              <button
                onClick={() => setChatType('group')}
                className={`flex-1 py-2 px-3 rounded-xl text-xs font-bold transition flex items-center justify-center gap-1.5 ${
                  chatType === 'group' ? 'bg-emerald-500 text-black shadow-md' : 'bg-[#162320] text-slate-400'
                }`}
              >
                <Users className="w-3.5 h-3.5" />
                Family Group
              </button>
              <button
                onClick={() => setChatType('dm')}
                className={`flex-1 py-2 px-3 rounded-xl text-xs font-bold transition flex items-center justify-center gap-1.5 ${
                  chatType === 'dm' ? 'bg-emerald-500 text-black shadow-md' : 'bg-[#162320] text-slate-400'
                }`}
              >
                <MessageSquare className="w-3.5 h-3.5" />
                Direct Messages
              </button>
            </div>

            {chatType === 'dm' && (
              <div className="px-3 py-2 bg-[#0b1210] border-b border-white/[0.05] flex gap-2 overflow-x-auto">
                {otherMembers.map((m) => (
                  <button
                    key={m.id}
                    onClick={() => setSelectedDmMemberId(m.id)}
                    className={`flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-medium shrink-0 transition ${
                      selectedDmMemberId === m.id
                        ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                        : 'bg-[#162320] text-slate-400'
                    }`}
                  >
                    <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: m.avatar_color }} />
                    <span>{m.name}</span>
                  </button>
                ))}
              </div>
            )}

            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              {messages.length === 0 ? (
                <div className="text-center py-16 text-slate-500 text-xs">
                  No messages yet. Start the conversation!
                </div>
              ) : (
                messages.map((msg) => {
                  const isSelf = msg.sender_id === currentMemberId;
                  const isAlert = msg.msg_type === 'geofence_alert';
                  const isJourneyAlert = msg.msg_type === 'journey_alert';

                  if (isAlert) {
                    return (
                      <div
                        key={msg.id}
                        className="my-2 p-3 rounded-2xl bg-amber-950/40 border border-amber-500/30 text-amber-200 text-xs flex items-center gap-2 shadow-sm"
                      >
                        <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
                        <div className="flex-1 font-medium">{msg.body}</div>
                        <span className="text-[10px] text-amber-400/60">
                          {new Date(msg.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </span>
                      </div>
                    );
                  }

                  if (isJourneyAlert) {
                    let meta = null;
                    try {
                      meta = typeof msg.metadata === 'string' ? JSON.parse(msg.metadata) : msg.metadata;
                    } catch (e) {}

                    return (
                      <div
                        key={msg.id}
                        className="my-2 p-3 rounded-2xl bg-[#142320] border border-emerald-500/30 text-slate-100 text-xs shadow-md space-y-2"
                      >
                        <div className="flex items-center gap-2 font-medium text-emerald-300">
                          <Navigation className="w-4 h-4 text-emerald-400" />
                          <span>{msg.body}</span>
                        </div>
                        {meta?.googleMapsUrl && (
                          <a
                            href={meta.googleMapsUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 px-2.5 py-1 rounded-lg text-[11px] font-semibold border border-emerald-500/30 transition"
                          >
                            <span>Open Google Maps</span>
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        )}
                      </div>
                    );
                  }

                  return (
                    <div
                      key={msg.id}
                      className={`flex flex-col ${isSelf ? 'items-end' : 'items-start'}`}
                    >
                      {!isSelf && (
                        <span className="text-[10px] text-slate-400 ml-1 mb-0.5 font-medium">
                          {msg.sender_name}
                        </span>
                      )}
                      <div
                        className={`max-w-[78%] px-3.5 py-2.5 rounded-2xl text-xs leading-relaxed shadow-sm ${
                          isSelf
                            ? 'bg-emerald-600 text-white rounded-br-xs'
                            : 'bg-[#182623] text-slate-100 border border-white/[0.06] rounded-bl-xs'
                        }`}
                      >
                        {msg.body}
                      </div>
                      <span className="text-[9px] text-slate-500 mt-0.5 px-1">
                        {new Date(msg.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </span>
                    </div>
                  );
                })
              )}
              <div ref={messagesEndRef} />
            </div>

            <form onSubmit={handleSendMessage} className="p-3 bg-[#101917] border-t border-white/[0.08] flex gap-2">
              <input
                type="text"
                value={messageInput}
                onChange={(e) => setMessageInput(e.target.value)}
                placeholder={chatType === 'group' ? 'Message family...' : 'Direct message...'}
                className="flex-1 bg-[#162521] text-white text-xs px-3.5 py-2.5 rounded-xl border border-white/[0.08] focus:outline-none focus:border-emerald-400 placeholder:text-slate-500"
              />
              <button
                type="submit"
                disabled={!messageInput.trim()}
                className="bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-black px-3.5 rounded-xl flex items-center justify-center font-semibold transition"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          </div>
        )}

        {/* ================= TAB 3: JOURNEYS ================= */}
        {activeTab === 'journeys' && (
          <div className="flex-1 p-4 space-y-4 overflow-y-auto pb-24">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-white flex items-center gap-1.5">
                  <Navigation className="w-4 h-4 text-emerald-400" />
                  Family Journeys
                </h2>
                <p className="text-xs text-slate-400">Live ETA & Google Maps sync</p>
              </div>
              <button
                onClick={() => setShowJourneyModal(true)}
                className="bg-emerald-500 hover:bg-emerald-400 text-black text-xs font-bold px-3 py-1.5 rounded-xl shadow-md transition flex items-center gap-1"
              >
                + Start Trip
              </button>
            </div>

            <div className="space-y-3">
              {dashboard?.activeJourneys?.length === 0 ? (
                <div className="p-8 text-center rounded-2xl bg-[#111c19] border border-white/[0.06] text-slate-500 text-xs">
                  <Navigation className="w-8 h-8 text-slate-600 mx-auto mb-2 opacity-50" />
                  No family members are currently traveling.
                </div>
              ) : (
                dashboard.activeJourneys.map((j) => (
                  <div
                    key={j.id}
                    className="p-4 rounded-2xl bg-[#13201d] border border-emerald-500/30 shadow-lg space-y-3"
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <div
                          className="w-8 h-8 rounded-xl flex items-center justify-center text-xs font-bold text-white"
                          style={{ backgroundColor: j.avatar_color }}
                        >
                          {j.member_name.slice(0, 2).toUpperCase()}
                        </div>
                        <div>
                          <div className="text-xs font-bold text-white">{j.member_name}</div>
                          <div className="text-[10px] text-emerald-400 font-medium">{j.current_step}</div>
                        </div>
                      </div>

                      <div className="text-right">
                        <span className="text-xs font-extrabold text-emerald-300">
                          ~{j.eta_minutes} min ETA
                        </span>
                        <span className="text-[10px] text-slate-400 block">
                          Arrival: {new Date(j.eta_timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </span>
                      </div>
                    </div>

                    <div className="p-2.5 rounded-xl bg-[#0c1412] border border-white/[0.05] text-xs flex items-center justify-between">
                      <div>
                        <span className="text-[10px] text-slate-400 block">Destination</span>
                        <span className="font-semibold text-slate-200">{j.destination_name}</span>
                      </div>
                      <div className="flex items-center gap-1 text-slate-300 bg-[#162521] px-2 py-1 rounded-lg text-[11px]">
                        {j.transport_mode === 'transit' ? <Bus className="w-3.5 h-3.5 text-blue-400" /> :
                         j.transport_mode === 'walking' ? <Footprints className="w-3.5 h-3.5 text-amber-400" /> :
                         j.transport_mode === 'cycling' ? <Bike className="w-3.5 h-3.5 text-cyan-400" /> :
                         <Car className="w-3.5 h-3.5 text-emerald-400" />}
                        <span className="capitalize">{j.transport_mode}</span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 pt-1">
                      <a
                        href={j.google_maps_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex-1 flex items-center justify-center gap-1.5 bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 text-emerald-300 py-1.5 px-3 rounded-xl text-xs font-semibold transition"
                      >
                        <span>Open in Google Maps</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                      {j.member_id === currentMemberId && (
                        <button
                          onClick={() => handleCompleteJourney(j.id)}
                          className="bg-[#1b2b27] hover:bg-[#233833] text-slate-300 text-xs px-3 py-1.5 rounded-xl border border-white/[0.08] transition"
                        >
                          Mark Arrived
                        </button>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {/* ================= TAB 4: SETTINGS & ABOUT ================= */}
        {activeTab === 'settings' && (
          <div className="flex-1 p-4 space-y-4 overflow-y-auto pb-24">
            <div>
              <h2 className="text-base font-bold text-white flex items-center gap-1.5">
                <Settings className="w-4 h-4 text-emerald-400" />
                Settings & Perimeter
              </h2>
              <p className="text-xs text-slate-400">Configure Home bounds and system details</p>
            </div>

            {/* Family Invite Code & Link Card */}
            <div className="p-4 rounded-2xl bg-[#111c19] border border-emerald-500/25 space-y-3 shadow-lg">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-white flex items-center gap-1.5">
                  <Share2 className="w-3.5 h-3.5 text-emerald-400" />
                  Family Invite Code & Link
                </span>
                <span className="text-[10px] bg-emerald-950 text-emerald-300 px-2 py-0.5 rounded-full border border-emerald-800 font-semibold">
                  Share to Join
                </span>
              </div>

              <div className="bg-[#0c1412] p-3 rounded-xl border border-white/[0.06] flex items-center justify-between">
                <div>
                  <span className="text-[10px] text-slate-400 block font-medium">Invite Code</span>
                  <span className="font-mono text-base font-extrabold tracking-widest text-emerald-300">
                    {dashboard?.family?.invite_code || '------'}
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleCopyCode}
                    className="bg-[#182824] hover:bg-[#203630] border border-white/[0.08] text-slate-200 text-xs px-2.5 py-1.5 rounded-xl font-semibold transition flex items-center gap-1"
                  >
                    {copiedInvite ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5 text-slate-400" />}
                    <span>{copiedInvite ? 'Copied' : 'Code'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleCopyLink}
                    className="bg-[#182824] hover:bg-[#203630] border border-white/[0.08] text-slate-200 text-xs px-2.5 py-1.5 rounded-xl font-semibold transition flex items-center gap-1"
                  >
                    {copiedLink ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <ExternalLink className="w-3.5 h-3.5 text-slate-400" />}
                    <span>{copiedLink ? 'Copied' : 'Link'}</span>
                  </button>
                </div>
              </div>

              <button
                type="button"
                onClick={handleShareInvite}
                className="w-full bg-emerald-500 hover:bg-emerald-400 text-black py-2.5 rounded-xl text-xs font-bold transition flex items-center justify-center gap-1.5 shadow-md"
              >
                <Share2 className="w-3.5 h-3.5" />
                <span>Share Invite via WhatsApp / Messages</span>
              </button>
            </div>

            {/* Home Geofence Settings */}
            <div className="p-4 rounded-2xl bg-[#111c19] border border-white/[0.08] space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-white flex items-center gap-1.5">
                  <Home className="w-3.5 h-3.5 text-emerald-400" />
                  Home Safe Zone Boundary
                </span>
                <span className="text-[10px] bg-emerald-500/20 text-emerald-300 px-2 py-0.5 rounded font-semibold">
                  Leader Controlled
                </span>
              </div>

              <form onSubmit={handleSaveHome} className="space-y-3 text-xs">
                <div>
                  <label className="text-[10px] text-slate-400 block mb-1">Home Address / Title</label>
                  <input
                    type="text"
                    value={homeForm.address}
                    disabled={!isLeader}
                    onChange={(e) => setHomeForm({ ...homeForm, address: e.target.value })}
                    className="w-full bg-[#162521] text-white px-3 py-2 rounded-xl border border-white/[0.08] focus:border-emerald-400 disabled:opacity-50"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="text-[10px] text-slate-400 block mb-1">Latitude</label>
                    <input
                      type="number"
                      step="any"
                      value={homeForm.lat}
                      disabled={!isLeader}
                      onChange={(e) => setHomeForm({ ...homeForm, lat: e.target.value })}
                      className="w-full bg-[#162521] text-white px-3 py-2 rounded-xl border border-white/[0.08] focus:border-emerald-400 disabled:opacity-50"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] text-slate-400 block mb-1">Longitude</label>
                    <input
                      type="number"
                      step="any"
                      value={homeForm.lng}
                      disabled={!isLeader}
                      onChange={(e) => setHomeForm({ ...homeForm, lng: e.target.value })}
                      className="w-full bg-[#162521] text-white px-3 py-2 rounded-xl border border-white/[0.08] focus:border-emerald-400 disabled:opacity-50"
                    />
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => detectAccurateGps('settings')}
                  disabled={!isLeader || detectingGps}
                  className="w-full bg-[#162521] hover:bg-[#1e302b] text-emerald-300 py-1.5 rounded-xl text-xs font-semibold border border-emerald-500/30 flex items-center justify-center gap-1.5 transition"
                >
                  <Crosshair className="w-3.5 h-3.5" />
                  <span>Update to Current Real GPS Location</span>
                </button>

                <div>
                  <label className="text-[10px] text-slate-400 flex items-center justify-between mb-1">
                    <span>Geofence Radius Perimeter</span>
                    <span className="text-emerald-400 font-bold">{homeForm.radius} meters</span>
                  </label>
                  <input
                    type="range"
                    min="50"
                    max="500"
                    step="10"
                    value={homeForm.radius}
                    disabled={!isLeader}
                    onChange={(e) => setHomeForm({ ...homeForm, radius: e.target.value })}
                    className="w-full accent-emerald-500 cursor-pointer disabled:opacity-50"
                  />
                </div>

                {isLeader && (
                  <button
                    type="submit"
                    className="w-full bg-emerald-500 hover:bg-emerald-400 text-black py-2 rounded-xl font-bold transition"
                  >
                    Save Home Perimeter
                  </button>
                )}
              </form>
            </div>

            {/* Developer Simulation Tools (Cleanly tucked away here!) */}
            <div className="p-4 rounded-2xl bg-[#111c19] border border-white/[0.08] space-y-2.5">
              <span className="text-xs font-bold text-slate-300 flex items-center gap-1.5">
                <Sliders className="w-3.5 h-3.5 text-amber-400" />
                Geofence Auto-Alert Simulation
              </span>
              <p className="text-[11px] text-slate-400">
                Test the automated leave-home and return-home alerts for {currentMember?.name}:
              </p>
              <div className="grid grid-cols-2 gap-2 pt-1">
                <button
                  onClick={() => handleSimulateGeofence('leave')}
                  className="bg-[#1b2b27] hover:bg-[#233833] border border-amber-500/30 text-amber-300 py-2 px-3 rounded-xl text-xs font-semibold transition flex items-center justify-center gap-1"
                >
                  <AlertTriangle className="w-3.5 h-3.5" /> Simulate Leave
                </button>
                <button
                  onClick={() => handleSimulateGeofence('return')}
                  className="bg-[#1b2b27] hover:bg-[#233833] border border-emerald-500/30 text-emerald-300 py-2 px-3 rounded-xl text-xs font-semibold transition flex items-center justify-center gap-1"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" /> Simulate Return
                </button>
              </div>
            </div>

            {/* About App */}
            <div className="p-4 rounded-2xl bg-[#111c19] border border-emerald-500/20 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-white flex items-center gap-1.5">
                  <Info className="w-3.5 h-3.5 text-emerald-400" />
                  About KinPulse
                </span>
                <span className="text-[10px] text-emerald-400 font-semibold bg-emerald-950 px-2 py-0.5 rounded-full border border-emerald-800">
                  v1.0.0-alpha
                </span>
              </div>

              <div className="space-y-2 text-xs pt-1">
                <div className="flex items-center justify-between py-1 border-b border-white/[0.05]">
                  <span className="text-slate-400">Built by</span>
                  <span className="text-slate-100 font-semibold">Scempyyy</span>
                </div>

                <div className="flex items-center justify-between py-1 border-b border-white/[0.05]">
                  <span className="text-slate-400">GitHub Repository</span>
                  <a
                    href="https://github.com/Scempyyy"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-emerald-400 hover:underline flex items-center gap-1 font-semibold"
                  >
                    <Globe className="w-3.5 h-3.5" />
                    github.com/Scempyyy
                  </a>
                </div>

                <div className="flex items-center justify-between py-1">
                  <span className="text-slate-400">Server Architecture</span>
                  <span className="text-slate-300">Self-Hosted Express + SQLite WAL</span>
                </div>
              </div>

              {/* Connected Devices (matching system directives) */}
              <div className="mt-2 p-2.5 rounded-xl bg-[#0b1210] border border-white/[0.06] text-xs">
                <span className="text-[10px] text-slate-400 font-semibold uppercase tracking-wider block mb-1.5">
                  Connected Nodes (3 Devices)
                </span>
                <div className="space-y-1 text-[11px] text-slate-300">
                  <div className="flex items-center gap-1.5">
                    <Smartphone className="w-3 h-3 text-emerald-400" />
                    <span>Your Android Phone · Connected</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Laptop className="w-3 h-3 text-emerald-400" />
                    <span>Main Laptop · Connected</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Server className="w-3 h-3 text-emerald-400" />
                    <span>Home Server Core · Host</span>
                  </div>
                </div>
              </div>

              <div className="pt-2 space-y-2">
                <button
                  type="button"
                  onClick={() => setShowInviteModal(true)}
                  className="w-full bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/40 py-2.5 rounded-xl text-xs font-bold transition flex items-center justify-center gap-2 shadow-sm"
                >
                  <Share2 className="w-3.5 h-3.5" />
                  <span>Invite Family (Code: {dashboard?.family?.invite_code})</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    if (confirm('Disconnect from this device? You can reconnect anytime with your family invite code.')) {
                      if (typeof window !== 'undefined') {
                        localStorage.removeItem('kinpulse_member_id');
                      }
                      setCurrentMemberId('');
                      fetchDashboard();
                    }
                  }}
                  className="w-full bg-[#162521] hover:bg-[#1e302b] text-slate-300 border border-white/[0.08] py-2.5 rounded-xl text-xs font-semibold transition flex items-center justify-center gap-2"
                >
                  <span>Disconnect / Sign Out</span>
                </button>

                {isLeader && (
                  <button
                    type="button"
                    onClick={handleResetFamily}
                    className="w-full bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 text-rose-300 py-2 rounded-xl text-xs font-semibold transition"
                  >
                    Reset Entire Family Space
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Modal: Family Invite Code & Link */}
        {showInviteModal && (
          <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end justify-center p-3 sm:items-center">
            <div className="w-full max-w-sm bg-[#111c19] border border-white/[0.1] rounded-3xl p-5 space-y-4 shadow-2xl">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-bold text-white flex items-center gap-1.5">
                    <Share2 className="w-4 h-4 text-emerald-400" />
                    Invite Family Members
                  </h3>
                  <p className="text-[11px] text-slate-400">Share with family to join {dashboard?.family?.name || 'your space'}</p>
                </div>
                <button
                  onClick={() => setShowInviteModal(false)}
                  className="text-slate-400 hover:text-white text-xs p-1"
                >
                  ✕
                </button>
              </div>

              <div className="bg-[#0b1210] p-4 rounded-2xl border border-white/[0.08] text-center space-y-1">
                <span className="text-[10px] text-slate-400 uppercase tracking-wider font-semibold block">Family Invite Code</span>
                <div className="text-3xl font-black font-mono tracking-[0.2em] text-emerald-300 py-1">
                  {dashboard?.family?.invite_code || '------'}
                </div>
                <p className="text-[10px] text-slate-500">Enter this code in the app to join instantly</p>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={handleCopyCode}
                  className="p-2.5 rounded-xl bg-[#182623] hover:bg-[#203630] border border-white/[0.08] text-slate-200 text-xs font-semibold flex items-center justify-center gap-1.5 transition"
                >
                  {copiedInvite ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4 text-slate-400" />}
                  <span>{copiedInvite ? 'Code Copied!' : 'Copy Code'}</span>
                </button>

                <button
                  type="button"
                  onClick={handleCopyLink}
                  className="p-2.5 rounded-xl bg-[#182623] hover:bg-[#203630] border border-white/[0.08] text-slate-200 text-xs font-semibold flex items-center justify-center gap-1.5 transition"
                >
                  {copiedLink ? <Check className="w-4 h-4 text-emerald-400" /> : <ExternalLink className="w-4 h-4 text-slate-400" />}
                  <span>{copiedLink ? 'Link Copied!' : 'Copy Link'}</span>
                </button>
              </div>

              <button
                type="button"
                onClick={handleShareInvite}
                className="w-full bg-emerald-500 hover:bg-emerald-400 text-black py-3 rounded-xl font-bold text-xs transition flex items-center justify-center gap-2 shadow-lg"
              >
                <Share2 className="w-4 h-4" />
                <span>Share via WhatsApp / Messages</span>
              </button>
            </div>
          </div>
        )}

        {/* Modal: Duration Picker */}
        {showDurationModal && (
          <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end justify-center p-3 sm:items-center">
            <div className="w-full max-w-sm bg-[#111c19] border border-white/[0.1] rounded-3xl p-5 space-y-4 shadow-2xl">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-bold text-white flex items-center gap-1.5">
                    <Clock className="w-4 h-4 text-emerald-400" />
                    Share Location Duration
                  </h3>
                  <p className="text-[11px] text-slate-400">Choose how long family can access your position</p>
                </div>
                <button
                  onClick={() => setShowDurationModal(false)}
                  className="text-slate-400 hover:text-white text-xs p-1"
                >
                  ✕
                </button>
              </div>

              <div className="grid grid-cols-3 gap-2">
                {DURATION_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    onClick={() => handleToggleSharing(true, opt.value)}
                    className="p-2.5 rounded-xl bg-[#192824] hover:bg-emerald-500 hover:text-black text-slate-200 text-xs font-semibold border border-white/[0.05] transition text-center"
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Modal: Add Family Member */}
        {showAddMemberModal && (
          <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end justify-center p-3 sm:items-center">
            <div className="w-full max-w-sm bg-[#111c19] border border-white/[0.1] rounded-3xl p-5 space-y-4 shadow-2xl">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-white flex items-center gap-1.5">
                  <UserPlus className="w-4 h-4 text-emerald-400" />
                  Add Family Member
                </h3>
                <button
                  onClick={() => setShowAddMemberModal(false)}
                  className="text-slate-400 hover:text-white text-xs p-1"
                >
                  ✕
                </button>
              </div>

              <form onSubmit={handleAddMember} className="space-y-3 text-xs">
                <div>
                  <label className="text-[10px] text-slate-400 block mb-1">Member Name</label>
                  <input
                    type="text"
                    value={newMemberForm.name}
                    onChange={(e) => setNewMemberForm({ ...newMemberForm, name: e.target.value })}
                    placeholder="e.g. Sibling, Partner, Mom"
                    className="w-full bg-[#182623] text-white px-3 py-2 rounded-xl border border-white/[0.08] focus:border-emerald-400"
                    required
                  />
                </div>

                <div>
                  <label className="text-[10px] text-slate-400 block mb-1">Email (Optional)</label>
                  <input
                    type="email"
                    value={newMemberForm.email}
                    onChange={(e) => setNewMemberForm({ ...newMemberForm, email: e.target.value })}
                    placeholder="e.g. member@kinpulse.local"
                    className="w-full bg-[#182623] text-white px-3 py-2 rounded-xl border border-white/[0.08] focus:border-emerald-400"
                  />
                </div>

                <div>
                  <label className="text-[10px] text-slate-400 block mb-1">Avatar Color</label>
                  <div className="flex gap-2">
                    {['#10b981', '#06b6d4', '#f59e0b', '#a855f7', '#ec4899', '#3b82f6'].map((color) => (
                      <button
                        key={color}
                        type="button"
                        onClick={() => setNewMemberForm({ ...newMemberForm, avatarColor: color })}
                        className={`w-7 h-7 rounded-full transition ${newMemberForm.avatarColor === color ? 'ring-2 ring-white scale-110' : ''}`}
                        style={{ backgroundColor: color }}
                      />
                    ))}
                  </div>
                </div>

                <button
                  type="submit"
                  className="w-full bg-emerald-500 hover:bg-emerald-400 text-black py-2.5 rounded-xl font-bold transition shadow-md mt-2"
                >
                  Add Member to Family
                </button>
              </form>
            </div>
          </div>
        )}

        {/* Modal: Start Journey */}
        {showJourneyModal && (
          <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end justify-center p-3 sm:items-center">
            <div className="w-full max-w-sm bg-[#111c19] border border-white/[0.1] rounded-3xl p-5 space-y-4 shadow-2xl">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-bold text-white flex items-center gap-1.5">
                    <Navigation className="w-4 h-4 text-emerald-400" />
                    Start Google Maps Journey
                  </h3>
                  <p className="text-[11px] text-slate-400">Updates broadcast to all family members</p>
                </div>
                <button
                  onClick={() => setShowJourneyModal(false)}
                  className="text-slate-400 hover:text-white text-xs p-1"
                >
                  ✕
                </button>
              </div>

              <form onSubmit={handleStartJourney} className="space-y-3 text-xs">
                <div>
                  <label className="text-[10px] text-slate-400 block mb-1">Destination Address / Place</label>
                  <input
                    type="text"
                    value={journeyForm.destination}
                    onChange={(e) => setJourneyForm({ ...journeyForm, destination: e.target.value })}
                    placeholder="e.g. City Mall, University Campus"
                    className="w-full bg-[#182623] text-white px-3 py-2 rounded-xl border border-white/[0.08] focus:border-emerald-400"
                    required
                  />
                </div>

                <div>
                  <label className="text-[10px] text-slate-400 block mb-1">Transport Medium</label>
                  <div className="grid grid-cols-4 gap-1.5">
                    {[
                      { id: 'car', label: 'Car', icon: Car },
                      { id: 'transit', label: 'Transit', icon: Bus },
                      { id: 'walking', label: 'Walk', icon: Footprints },
                      { id: 'cycling', label: 'Cycle', icon: Bike }
                    ].map((mode) => {
                      const Icon = mode.icon;
                      return (
                        <button
                          key={mode.id}
                          type="button"
                          onClick={() => setJourneyForm({ ...journeyForm, transportMode: mode.id })}
                          className={`py-2 px-1 rounded-xl text-center border transition flex flex-col items-center gap-1 ${
                            journeyForm.transportMode === mode.id
                              ? 'bg-emerald-500 text-black font-bold border-emerald-400'
                              : 'bg-[#182623] text-slate-300 border-white/[0.06]'
                          }`}
                        >
                          <Icon className="w-4 h-4" />
                          <span className="text-[10px]">{mode.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <label className="text-[10px] text-slate-400 block mb-1">Estimated Travel Time (Minutes)</label>
                  <input
                    type="number"
                    min="1"
                    max="300"
                    value={journeyForm.etaMinutes}
                    onChange={(e) => setJourneyForm({ ...journeyForm, etaMinutes: parseInt(e.target.value, 10) || 15 })}
                    className="w-full bg-[#182623] text-white px-3 py-2 rounded-xl border border-white/[0.08] focus:border-emerald-400"
                    required
                  />
                </div>

                <button
                  type="submit"
                  className="w-full bg-emerald-500 hover:bg-emerald-400 text-black py-2.5 rounded-xl font-bold transition flex items-center justify-center gap-1.5 shadow-md mt-2"
                >
                  <Navigation className="w-4 h-4" />
                  Broadcast & Launch Journey
                </button>
              </form>
            </div>
          </div>
        )}

        {/* Bottom Navigation */}
        <nav className="fixed bottom-0 left-0 right-0 max-w-[460px] mx-auto z-40 bg-[#0e1614]/95 backdrop-blur-xl border-t border-white/[0.08] px-3 py-2 flex items-center justify-around">
          {[
            { id: 'map', label: 'Radar', icon: MapPin },
            { id: 'chat', label: 'Chats', icon: MessageSquare },
            { id: 'journeys', label: 'Journeys', icon: Compass },
            { id: 'settings', label: 'Settings', icon: Settings },
          ].map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`flex flex-col items-center gap-1 px-4 py-1 rounded-2xl transition ${
                  isActive ? 'text-emerald-400 font-bold' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <div className={`p-1 rounded-xl transition ${isActive ? 'bg-emerald-500/15 text-emerald-300' : ''}`}>
                  <Icon className="w-5 h-5" />
                </div>
                <span className="text-[10px] tracking-tight">{tab.label}</span>
              </button>
            );
          })}
        </nav>

      </div>
    </div>
  );
}
