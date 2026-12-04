const SAMPLE = {
  name: 'Aryan Sharma',
  age: '22',
  blood: 'B+',
  contactName: 'Rajesh Sharma (Father)',
  contactPhone: '+919876543210',
  allergies: 'Penicillin',
  conditions: 'Mild asthma (inhaler)',
  hospital: 'City Trauma & Emergency Center'
};

const state = {
  profile: null,
  token: null,
  scannedProfile: null,
  gps: null,
  incidentId: null,
  scanner: null,
  scanning: false,
  sosTimer: null,
  sosSeconds: 5,
  shakeEnabled: false,
  lastShake: 0
};

function el(id) { return document.getElementById(id); }

function toast(message) {
  const node = el('toast');
  node.textContent = message;
  node.classList.remove('hidden');
  clearTimeout(toast.timeout);
  toast.timeout = setTimeout(() => node.classList.add('hidden'), 3500);
}

function switchTab(tab) {
  document.querySelectorAll('.panel').forEach(panel => panel.classList.add('hidden'));
  document.querySelectorAll('.tab').forEach(button => button.classList.remove('active'));
  el(`panel-${tab}`).classList.remove('hidden');
  el(`tab-${tab}`).classList.add('active');
  if (tab !== 'scan') stopCamera();
  history.replaceState(null, '', tab === 'scan' ? '#scan' : tab === 'sos' ? '#sos' : '#qr');
}

document.querySelectorAll('[data-tab]').forEach(button => {
  button.addEventListener('click', () => switchTab(button.dataset.tab));
});

function formData() {
  const ids = ['name','age','blood','contactName','contactPhone','allergies','conditions','hospital'];
  return Object.fromEntries(ids.map(id => [id, el(id).value.trim()]));
}

function setForm(profile) {
  Object.entries(profile).forEach(([key, value]) => {
    if (el(key)) el(key).value = value;
  });
  updatePreview();
}

function updatePreview() {
  const p = formData();
  el('qr-blood').textContent = p.blood || 'Unknown';
  el('preview-name').textContent = p.name || '—';
  el('preview-age').textContent = `Age ${p.age || '—'} · Blood ${p.blood || '—'}`;
  el('preview-contact').textContent = `${p.contactName || '—'} · ${p.contactPhone || '—'}`;
  el('preview-medical').textContent = `${p.allergies || 'No allergy listed'} · ${p.conditions || 'No conditions listed'}`;
}

function loadProfile() {
  try {
    const saved = JSON.parse(localStorage.getItem('suraksha_profile'));
    setForm(saved || SAMPLE);
  } catch {
    setForm(SAMPLE);
  }
}

async function api(path, options = {}) {
  const response = await fetch(path, {
    ...options,
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) }
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'Request failed');
  return data;
}

async function saveAndGenerate(event) {
  event?.preventDefault();
  const profile = formData();
  if (!profile.name || !profile.age || !profile.contactName || !profile.contactPhone) {
    toast('Complete all required profile fields.');
    return;
  }
  el('qr-status').textContent = 'Generating a secure profile token…';
  try {
    const result = await api('/api/emergency/qr/generate', {
      method: 'POST',
      body: JSON.stringify({ profileId: localStorage.getItem('suraksha_profile_id') || undefined, profile })
    });
    state.profile = profile;
    state.token = result.token;
    localStorage.setItem('suraksha_profile', JSON.stringify(profile));
    localStorage.setItem('suraksha_profile_id', result.profileId);
    localStorage.setItem('suraksha_token', result.token);
    const emergencyUrl = `${location.origin}/#scan?emergency=${encodeURIComponent(result.token)}`;
    drawQR(emergencyUrl);
    el('qr-status').textContent = `QR active · token expires in ${result.expiresInDays} days`;
    toast('Profile saved and secure QR generated.');
  } catch (error) {
    el('qr-status').textContent = 'Could not reach the server.';
    toast(error.message);
  }
}

function drawQR(value) {
  new QRious({
    element: el('qr-canvas'),
    value,
    size: 320,
    level: 'M',
    background: '#ffffff',
    foreground: '#0f172a'
  });
}

async function restoreQr() {
  const savedToken = localStorage.getItem('suraksha_token');
  if (savedToken) {
    state.token = savedToken;
    const emergencyUrl = `${location.origin}/#scan?emergency=${encodeURIComponent(savedToken)}`;
    drawQR(emergencyUrl);
    el('qr-status').textContent = 'Saved secure emergency QR';
  } else {
    drawQR(`${location.origin}/#scan`);
  }
}

el('profile-form').addEventListener('submit', saveAndGenerate);
el('profile-form').addEventListener('input', updatePreview);
el('blood').addEventListener('change', updatePreview);
el('sample-btn').addEventListener('click', () => {
  setForm(SAMPLE);
  toast('Sample profile loaded.');
});

function downloadSticker() {
  const canvas = el('qr-canvas');
  const p = formData();
  const sticker = document.createElement('canvas');
  sticker.width = 600;
  sticker.height = 760;
  const ctx = sticker.getContext('2d');
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, 600, 760);
  ctx.strokeStyle = '#dc2626'; ctx.lineWidth = 16; ctx.strokeRect(8, 8, 584, 744);
  ctx.fillStyle = '#dc2626'; ctx.fillRect(8, 8, 584, 110);
  ctx.fillStyle = '#fff'; ctx.textAlign = 'center';
  ctx.font = '900 30px Inter, sans-serif'; ctx.fillText('EMERGENCY MEDICAL QR', 300, 58);
  ctx.font = '700 18px Inter, sans-serif'; ctx.fillText('SCAN IN CASE OF ACCIDENT · CALL 108', 300, 92);
  ctx.drawImage(canvas, 130, 145, 340, 340);
  ctx.fillStyle = '#fef2f2'; ctx.fillRect(60, 510, 480, 64);
  ctx.fillStyle = '#dc2626'; ctx.font = '900 34px Inter, sans-serif';
  ctx.fillText(`BLOOD GROUP: ${p.blood}`, 300, 554);
  ctx.fillStyle = '#0f172a'; ctx.font = '800 28px Inter, sans-serif';
  ctx.fillText(`${p.name} (${p.age} yrs)`, 300, 622);
  ctx.fillStyle = '#334155'; ctx.font = '700 20px Inter, sans-serif';
  ctx.fillText(`ICE: ${p.contactPhone}`, 300, 662);
  ctx.fillStyle = '#64748b'; ctx.font = '600 18px Inter, sans-serif';
  ctx.fillText('Helmet · Vehicle · ID · Wallet', 300, 712);
  const link = document.createElement('a');
  link.download = `Suraksha_QR_${p.name.replace(/\W+/g, '_') || 'Emergency'}.png`;
  link.href = sticker.toDataURL('image/png');
  link.click();
  toast('Printable emergency sticker downloaded.');
}

el('download-btn').addEventListener('click', downloadSticker);
el('print-btn').addEventListener('click', () => {
  downloadSticker();
  setTimeout(() => window.print(), 300);
});

async function validateToken(rawToken) {
  let token = rawToken.trim();
  try {
    const url = new URL(token);
    token = url.searchParams.get('emergency') || token;
    if (url.hash.includes('emergency=')) {
      token = url.hash.split('emergency=')[1].split(/[&#]/)[0];
    }
  } catch {}
  if (token.includes('/')) token = token.split('/').pop();
  if (token.includes('?emergency=')) token = token.split('?emergency=')[1].split(/[&#]/)[0];

  try {
    await api(`/api/emergency/qr/validate/${encodeURIComponent(token)}`);
    const result = await api(`/api/emergency/profile/${encodeURIComponent(token)}`);
    state.scannedProfile = result.profile;
    displayScannedProfile(result.profile);
    await api('/api/emergency/scan', {
      method: 'POST',
      body: JSON.stringify({ token, location: state.gps })
    });
  } catch (error) {
    toast(error.message || 'Invalid, expired, or revoked QR.');
  }
}

function displayScannedProfile(profile) {
  el('scan-blood').textContent = profile.blood || 'Unknown';
  el('scan-name').textContent = `${profile.name || 'Unknown'} · ${profile.age || '—'} yrs`;
  el('scan-contact').textContent = `${profile.contactName || 'Emergency contact'} · ${profile.contactPhone || '112'}`;
  el('scan-allergies').textContent = profile.allergies || 'None reported';
  el('scan-conditions').textContent = `${profile.conditions || 'None reported'} · ${profile.hospital || 'Nearest hospital'}`;
  el('family-call').href = `tel:${(profile.contactPhone || '112').replace(/[^+\d]/g, '')}`;
  el('scanned-result').classList.remove('hidden');
  el('scanned-result').scrollIntoView({ behavior:'smooth', block:'start' });
  refreshGps();
}

el('token-btn').addEventListener('click', () => validateToken(el('token-input').value));
el('token-input').addEventListener('keydown', event => {
  if (event.key === 'Enter') validateToken(el('token-input').value);
});
el('demo-btn').addEventListener('click', () => {
  const token = localStorage.getItem('suraksha_token');
  if (token) validateToken(token);
  else displayScannedProfile(SAMPLE);
});

async function startCamera() {
  el('scanner-wrapper').classList.remove('hidden');
  el('camera-btn').classList.add('hidden');
  el('stop-btn').classList.remove('hidden');
  try {
    if (!state.scanner) state.scanner = new Html5Qrcode('qr-reader');
    state.scanning = true;
    await state.scanner.start(
      { facingMode:'environment' },
      { fps:10, qrbox:{width:230,height:230} },
      decodedText => {
        let token = decodedText;
        try {
          const url = new URL(decodedText);
          token = url.searchParams.get('emergency') || url.hash.split('?emergency=')[1] || token;
        } catch {}
        stopCamera();
        validateToken(token);
      },
      () => {}
    );
  } catch (error) {
    stopCamera();
    toast('Camera unavailable. Check permission or use image/manual fallback.');
  }
}

async function stopCamera() {
  if (state.scanner && state.scanning) {
    try { await state.scanner.stop(); } catch {}
  }
  state.scanning = false;
  el('scanner-wrapper').classList.add('hidden');
  el('camera-btn').classList.remove('hidden');
  el('stop-btn').classList.add('hidden');
}

el('camera-btn').addEventListener('click', startCamera);
el('stop-btn').addEventListener('click', stopCamera);
el('qr-file').addEventListener('change', async event => {
  const file = event.target.files[0];
  if (!file) return;
  try {
    const scanner = new Html5Qrcode('qr-file-hidden');
    const decoded = await scanner.scanFile(file, true);
    validateToken(decoded);
  } catch {
    toast('No valid QR code detected in this image.');
  } finally {
    event.target.value = '';
  }
});

function refreshGps() {
  if (!navigator.geolocation) {
    el('gps-text').textContent = 'GPS not supported. Enter location manually.';
    el('sos-gps').textContent = '📍 GPS not supported.';
    return;
  }
  el('gps-text').textContent = 'Requesting exact GPS location…';
  navigator.geolocation.getCurrentPosition(position => {
    const lat = position.coords.latitude.toFixed(6);
    const lng = position.coords.longitude.toFixed(6);
    state.gps = { lat, lng, accuracy: Math.round(position.coords.accuracy), timestamp: new Date().toISOString() };
    const text = `Lat ${lat}, Lng ${lng} · ±${state.gps.accuracy}m`;
    el('gps-text').textContent = text;
    el('sos-gps').textContent = `📍 ${text}`;
    el('hospital-link').href = `https://www.google.com/maps/search/hospital+ambulance/@${lat},${lng},14z`;
  }, () => {
    el('gps-text').textContent = 'Permission denied. Enter location manually or refresh.';
    el('sos-gps').textContent = '📍 Location permission denied.';
  }, { enableHighAccuracy:true, timeout:8000, maximumAge:10000 });
}

el('refresh-gps').addEventListener('click', refreshGps);

function reportMessage() {
  const p = state.scannedProfile || state.profile || SAMPLE;
  const location = state.gps
    ? `https://maps.google.com/?q=${state.gps.lat},${state.gps.lng}`
    : '(GPS unavailable — confirm accident location manually)';
  return [
    'MEDICAL EMERGENCY / ACCIDENT ALERT',
    `Patient: ${p.name || 'Unknown'} (${p.age || '—'} yrs)`,
    `Blood group: ${p.blood || 'Unknown'}`,
    `Allergies: ${p.allergies || 'None reported'}`,
    `Conditions: ${p.conditions || 'None reported'}`,
    `Emergency contact: ${p.contactName || '—'} (${p.contactPhone || '—'})`,
    `Accident location: ${location}`,
    `Timestamp: ${state.gps?.timestamp || new Date().toISOString()}`,
    'No ambulance dispatch is confirmed. Sent via Suraksha QR.'
  ].join('\n');
}

function shareWhatsapp() {
  const p = state.scannedProfile || state.profile || SAMPLE;
  const digits = (p.contactPhone || '').replace(/\D/g, '');
  const target = digits.length >= 10 ? `https://wa.me/${digits}` : 'https://wa.me/';
  window.open(`${target}?text=${encodeURIComponent(reportMessage())}`, '_blank', 'noopener');
}

function shareSms() {
  const p = state.scannedProfile || state.profile || SAMPLE;
  const phone = (p.contactPhone || '').replace(/[^+\d]/g, '');
  location.href = `sms:${phone}?body=${encodeURIComponent(reportMessage())}`;
}

el('whatsapp-btn').addEventListener('click', shareWhatsapp);
el('sms-btn').addEventListener('click', shareSms);

function startSos(reason) {
  switchTab('sos');
  clearInterval(state.sosTimer);
  state.sosSeconds = 5;
  el('sos-active').classList.remove('hidden');
  el('sos-actions').classList.add('hidden');
  el('cancel-sos').classList.remove('hidden');
  el('sos-reason').textContent = reason;
  el('countdown').textContent = '5';
  el('sos-headline').textContent = 'Triggering emergency alert in 5 seconds…';
  refreshGps();
  state.sosTimer = setInterval(() => {
    state.sosSeconds--;
    el('countdown').textContent = state.sosSeconds;
    el('sos-headline').textContent = `Triggering emergency alert in ${state.sosSeconds} seconds…`;
    if (state.sosSeconds <= 0) activateSos(reason);
  }, 1000);
}

async function activateSos(reason) {
  clearInterval(state.sosTimer);
  el('sos-headline').textContent = 'SOS ALERT ACTIVE';
  el('countdown').textContent = '🚨';
  el('cancel-sos').classList.add('hidden');
  el('sos-actions').classList.remove('hidden');
  const p = state.profile || SAMPLE;
  el('sos-family-call').href = `tel:${(p.contactPhone || '112').replace(/[^+\d]/g, '')}`;
  try {
    await api('/api/emergency/sos/trigger', {
      method:'POST',
      body:JSON.stringify({ profileId:localStorage.getItem('suraksha_profile_id'), location:state.gps, reason })
    });
  } catch {}
  toast('SOS alert active. Call or notify contacts now.');
}

function cancelSos() {
  clearInterval(state.sosTimer);
  el('sos-active').classList.add('hidden');
  toast('SOS cancelled.');
}

el('sos-button').addEventListener('click', () => startSos('Manual SOS'));
el('cancel-sos').addEventListener('click', cancelSos);
el('sos-whatsapp').addEventListener('click', shareWhatsapp);
el('sos-sms').addEventListener('click', shareSms);

async function toggleShake() {
  if (state.shakeEnabled) {
    window.removeEventListener('devicemotion', handleMotion);
    state.shakeEnabled = false;
    el('shake-btn').textContent = 'Enable shake SOS';
    el('shake-status').textContent = 'Inactive';
    toast('Shake detection disabled.');
    return;
  }
  try {
    if (typeof DeviceMotionEvent !== 'undefined' && typeof DeviceMotionEvent.requestPermission === 'function') {
      const permission = await DeviceMotionEvent.requestPermission();
      if (permission !== 'granted') {
        toast('Motion permission was denied.');
        return;
      }
    }
    window.addEventListener('devicemotion', handleMotion);
    state.shakeEnabled = true;
    el('shake-btn').textContent = 'Disable shake SOS';
    el('shake-status').textContent = 'Active while this page remains open';
    toast('Shake-to-SOS enabled.');
  } catch {
    toast('Motion sensors are unavailable on this browser.');
  }
}

function handleMotion(event) {
  const acc = event.accelerationIncludingGravity;
  if (!acc) return;
  const force = Math.sqrt((acc.x || 0) ** 2 + (acc.y || 0) ** 2 + (acc.z || 0) ** 2);
  const now = Date.now();
  if (force > 26 && now - state.lastShake > 6000) {
    state.lastShake = now;
    startSos('Sudden shake / impact detected');
  }
}

el('shake-btn').addEventListener('click', toggleShake);

function initialize() {
  loadProfile();
  restoreQr();
  refreshGps();
  const hash = location.hash;
  if (hash.startsWith('#scan')) {
    switchTab('scan');
    const match = hash.match(/[?&]emergency=([^&]+)/);
    if (match) validateToken(decodeURIComponent(match[1]));
  } else if (hash === '#sos') {
    switchTab('sos');
  } else {
    switchTab('qr');
  }
}

initialize();
