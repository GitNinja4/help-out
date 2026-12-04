const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PORT = Number(process.env.PORT || 3000);
const HOST = process.env.HOST || '0.0.0.0';
const DATA_FILE = path.join(__dirname, 'data', 'store.json');
const STATIC_FILES = {
  '/': { file: 'index.html', type: 'text/html' },
  '/index.html': { file: 'index.html', type: 'text/html' },
  '/app.js': { file: 'app.js', type: 'text/javascript' },
  '/styles.css': { file: 'styles.css', type: 'text/css' }
};

function freshStore() {
  return { profiles: {}, qrTokens: {}, incidents: {}, accessLogs: [] };
}

function loadStore() {
  fs.mkdirSync(path.dirname(DATA_FILE), { recursive: true });
  if (!fs.existsSync(DATA_FILE)) {
    const store = freshStore();
    fs.writeSync(fs.openSync(DATA_FILE, 'w'), JSON.stringify(store, null, 2));
    return store;
  }
  try {
    return JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
  } catch {
    return freshStore();
  }
}

let store = loadStore();
const saveStore = () => fs.writeFileSync(DATA_FILE, JSON.stringify(store, null, 2));
const token = () => crypto.randomBytes(24).toString('hex');

function send(res, status, payload, extraHeaders = {}) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...extraHeaders
  });
  res.end(JSON.stringify(payload));
}

function readJson(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', chunk => {
      body += chunk;
      if (body.length > 2_000_000) {
        reject(new Error('Payload too large'));
        req.destroy();
      }
    });
    req.on('end', () => {
      try {
        resolve(body ? JSON.parse(body) : {});
      } catch {
        reject(new Error('Invalid JSON'));
      }
    });
  });
}

function cleanProfile(body) {
  const text = (value, fallback = '') => typeof value === 'string' ? value.trim().slice(0, 500) : fallback;
  return {
    name: text(body.name, 'Unknown'),
    age: text(body.age, ''),
    blood: text(body.blood, 'Unknown'),
    contactName: text(body.contactName, ''),
    contactPhone: text(body.contactPhone, ''),
    allergies: text(body.allergies, 'None reported'),
    conditions: text(body.conditions, 'None reported'),
    hospital: text(body.hospital, ''),
    updatedAt: new Date().toISOString()
  };
}

function validQrToken(qrToken) {
  const record = store.qrTokens[qrToken];
  if (!record || record.revoked) return null;
  if (record.expiresAt && Date.now() > record.expiresAt) return null;
  return record;
}

function audit(action, details = {}) {
  store.accessLogs.push({ id: token(), action, details, timestamp: new Date().toISOString() });
  if (store.accessLogs.length > 10000) store.accessLogs.splice(0, store.accessLogs.length - 10000);
  saveStore();
}

async function api(req, res, url) {
  const method = req.method;
  if (method === 'POST' && url.pathname === '/api/emergency/qr/generate') {
    const body = await readJson(req);
    const profileId = body.profileId || crypto.randomUUID();
    const qrToken = token();
    const profile = cleanProfile(body.profile || body);
    store.profiles[profileId] = profile;
    store.qrTokens[qrToken] = {
      profileId,
      revoked: false,
      createdAt: Date.now(),
      expiresAt: Date.now() + (90 * 24 * 60 * 60 * 1000)
    };
    saveStore();
    audit('qr.generate', { profileId });
    return send(res, 200, { profileId, token: qrToken, expiresInDays: 90 });
  }

  const qrMatch = url.pathname.match(/^\/api\/emergency\/qr\/validate\/([a-f0-9]+)$/);
  if (method === 'GET' && qrMatch) {
    const record = validQrToken(qrMatch[1]);
    return send(res, record ? 200 : 404, record
      ? { valid: true, profileId: record.profileId }
      : { valid: false, error: 'QR token is invalid, expired, or revoked' });
  }

  const profileMatch = url.pathname.match(/^\/api\/emergency\/profile\/([a-f0-9]+)$/);
  if (method === 'GET' && profileMatch) {
    const record = validQrToken(profileMatch[1]);
    if (!record) return send(res, 404, { error: 'Invalid emergency QR token' });
    audit('medical.emergency_access', { profileId: record.profileId, qrToken: profileMatch[1] });
    return send(res, 200, {
      profile: store.profiles[record.profileId],
      profileId: record.profileId,
      breakGlass: true
    });
  }

  if (method === 'POST' && url.pathname === '/api/emergency/scan') {
    const body = await readJson(req);
    const record = validQrToken(body.token);
    if (!record) return send(res, 404, { error: 'Invalid emergency QR token' });
    audit('qr.scan', { profileId: record.profileId, location: body.location || null });
    return send(res, 200, { accepted: true, profileId: record.profileId });
  }

  if (method === 'POST' && url.pathname === '/api/emergency/incident/create') {
    const body = await readJson(req);
    const record = validQrToken(body.token);
    if (!record) return send(res, 404, { error: 'Invalid emergency QR token' });
    const incidentId = crypto.randomUUID();
    store.incidents[incidentId] = {
      incidentId,
      profileId: record.profileId,
      location: body.location || null,
      status: 'HELP_REQUESTED',
      createdAt: new Date().toISOString(),
      notifications: []
    };
    saveStore();
    audit('incident.create', { incidentId, profileId: record.profileId });
    return send(res, 201, store.incidents[incidentId]);
  }

  if (method === 'POST' && url.pathname === '/api/emergency/sos/trigger') {
    const body = await readJson(req);
    const incidentId = crypto.randomUUID();
    store.incidents[incidentId] = {
      incidentId,
      profileId: body.profileId || null,
      location: body.location || null,
      status: 'SOS_ACTIVE',
      trigger: body.reason || 'Manual SOS',
      createdAt: new Date().toISOString(),
      notifications: []
    };
    saveStore();
    audit('sos.trigger', { incidentId, trigger: body.reason });
    return send(res, 201, store.incidents[incidentId]);
  }

  if (method === 'GET' && url.pathname === '/api/emergency/nearby-ambulances') {
    return send(res, 200, {
      notice: 'No dispatch is confirmed. These are supported calling channels.',
      services: [
        { name: 'National Ambulance', number: '108', confirmedDispatch: false },
        { name: 'National Emergency', number: '112', confirmedDispatch: false }
      ]
    });
  }

  if (method === 'GET' && url.pathname === '/api/emergency/nearby-hospitals') {
    const lat = url.searchParams.get('lat');
    const lng = url.searchParams.get('lng');
    return send(res, 200, {
      searchUrl: lat && lng
        ? `https://www.google.com/maps/search/hospital+ambulance/@${lat},${lng},14z`
        : 'https://www.google.com/maps/search/hospital+ambulance+near+me'
    });
  }

  if (method === 'POST' && url.pathname === '/api/emergency/notify-contacts') {
    const body = await readJson(req);
    const result = {
      accepted: false,
      notice: 'SMS/push provider is not configured. Use the SMS or WhatsApp action in the app.'
    };
    if (body.contactPhone) {
      result.accepted = true;
      audit('contact.notification_interface', { phoneConfigured: true, incidentId: body.incidentId });
    }
    return send(res, 200, result);
  }

  const summaryMatch = url.pathname.match(/^\/api\/emergency\/medical-summary\/(.+)$/);
  if (method === 'GET' && summaryMatch) {
    const incident = store.incidents[summaryMatch[1]];
    if (!incident) return send(res, 404, { error: 'Incident not found' });
    const profile = incident.profileId ? store.profiles[incident.profileId] : null;
    audit('medical_summary.access', { incidentId: summaryMatch[1] });
    return send(res, 200, { incident, profile });
  }

  if (method === 'POST' && url.pathname === '/api/emergency/medical-access/grant') {
    const body = await readJson(req);
    const incident = store.incidents[body.incidentId];
    if (!incident) return send(res, 404, { error: 'Incident not found' });
    const grantId = token();
    audit('medical_access.grant', { incidentId: body.incidentId, grantee: body.grantee || 'Emergency responder' });
    return send(res, 200, { grantId, expiresInMinutes: 30 });
  }

  const statusMatch = url.pathname.match(/^\/api\/emergency\/incident\/(.+)\/status$/);
  if (method === 'GET' && statusMatch) {
    const incident = store.incidents[statusMatch[1]];
    if (!incident) return send(res, 404, { error: 'Incident not found' });
    return send(res, 200, { status: incident.status, incidentId: incident.incidentId, createdAt: incident.createdAt });
  }

  return send(res, 404, { error: 'Not found' });
}

function serveStatic(req, res, url) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, { Allow: 'GET, HEAD' });
    return res.end();
  }
  const asset = STATIC_FILES[url.pathname];
  if (!asset) {
    res.writeHead(404);
    return res.end('Not found');
  }
  const filePath = path.join(__dirname, asset.file);
  fs.readFile(filePath, (error, data) => {
    if (error) {
      res.writeHead(404);
      return res.end('Not found');
    }
    res.writeHead(200, {
      'Content-Type': `${asset.type}; charset=utf-8`,
      'X-Content-Type-Options': 'nosniff'
    });
    res.end(req.method === 'HEAD' ? undefined : data);
  });
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    if (url.pathname.startsWith('/api/')) await api(req, res, url);
    else serveStatic(req, res, url);
  } catch (error) {
    send(res, 500, { error: error.message || 'Server error' });
  }
});

server.listen(PORT, HOST, () => {
  console.log(`Suraksha QR is running at http://localhost:${PORT}`);
});
