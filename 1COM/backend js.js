// backend/server.js
const express = require('express');
const cors = require('cors');
const multer = require('multer');
const cron = require('node-cron');

const app = express();
app.use(cors());
app.use(express.json({ limit: '5mb' }));

// Memory stores for demo
const users = {}; // key: uid -> {docs, selfieVerified}
const listings = [
  {
    id: 1, type: 'pg', title: 'PG near RPD College',
    state: 'Karnataka', district: 'Belagavi', pincode: '590001',
    rent: 1899, occupancy: '3 per room',
    ownerName: 'Owner A', ownerPhone: '+919998887776'
  },
  {
    id: 2, type: 'pg', title: 'Girls PG Tilakwadi',
    state: 'Karnataka', district: 'Belagavi', pincode: '590006',
    rent: 2200, occupancy: '2 per room',
    ownerName: 'Owner B', ownerPhone: '+919994445553'
  },
  {
    id: 10, type: 'home', title: '1BHK Hanuman Nagar',
    state: 'Karnataka', district: 'Belagavi', pincode: '590009',
    rent: 6500, occupancy: 'Family',
    ownerName: 'Owner C', ownerPhone: '+919887776665'
  }
];

const bookings = []; // {id, uid, listingId, confirmedAt, joinDate, ownerContactRevealed, depositStatus, rentSchedule}
const notifications = []; // {uid, message, createdAt}

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 2 * 1024 * 1024 } // 2MB per file
});

// Utilities
function nowISO() { return new Date().toISOString(); }
function addDays(date, days) {
  const d = new Date(date);
  d.setDate(d.getDate() + days);
  return d.toISOString();
}

// Routes

// Health
app.get('/', (req, res) => res.send('PG Rental API running'));

// Listings filter
// GET /listings?type=pg|home&state=&district=&pincode=
app.get('/listings', (req, res) => {
  const { type, state, district, pincode } = req.query;
  let results = listings;
  if (type) results = results.filter(l => l.type === type);
  if (state) results = results.filter(l => l.state.toLowerCase() === state.toLowerCase());
  if (district) results = results.filter(l => l.district.toLowerCase() === district.toLowerCase());
  if (pincode) results = results.filter(l => l.pincode === pincode);
  res.json({ count: results.length, data: results });
});

// Document upload: Aadhaar, Certificate, Passport photo, PAN (optional)
// POST /users/:uid/docs multipart: aadhaar, certificate, passportPhoto, pan
app.post('/users/:uid/docs', upload.fields([
  { name: 'aadhaar', maxCount: 1 },
  { name: 'certificate', maxCount: 1 },
  { name: 'passportPhoto', maxCount: 1 },
  { name: 'pan', maxCount: 1 }
]), (req, res) => {
  const { uid } = req.params;
  const files = req.files || {};
  if (!files.aadhaar || !files.certificate || !files.passportPhoto) {
    return res.status(400).json({ error: 'Missing mandatory documents: aadhaar, certificate, passportPhoto' });
  }
  users[uid] = users[uid] || {};
  users[uid].docs = {
    aadhaar: files.aadhaar[0].buffer.toString('base64'),
    certificate: files.certificate[0].buffer.toString('base64'),
    passportPhoto: files.passportPhoto[0].buffer.toString('base64'),
    pan: files.pan?.[0] ? files.pan[0].buffer.toString('base64') : null
  };
  res.json({ success: true });
});

// Selfie verify (stub): compares base64 lengths as dummy match
// POST /users/:uid/selfie { selfieBase64 }
app.post('/users/:uid/selfie', (req, res) => {
  const { uid } = req.params;
  const { selfieBase64 } = req.body;
  const user = users[uid];
  if (!user || !user.docs?.passportPhoto) {
    return res.status(400).json({ error: 'Upload documents first' });
  }
  // Stub "match": simplistic check — in production use face recognition API
  const passLen = user.docs.passportPhoto.length;
  const selfLen = (selfieBase64 || '').length;
  const matched = Math.abs(passLen - selfLen) < Math.floor(passLen * 0.2);
  users[uid].selfieVerified = matched;
  if (!matched) return res.status(401).json({ error: 'Selfie verification failed' });
  res.json({ success: true, verified: true });
});

// Book listing: mark timestamp, same-day deposit notification
// POST /bookings { uid, listingId, joinDateISO }
app.post('/bookings', (req, res) => {
  const { uid, listingId, joinDateISO } = req.body;
  if (!uid || !listingId || !joinDateISO) return res.status(400).json({ error: 'Missing uid, listingId, joinDateISO' });
  if (!users[uid]?.selfieVerified) return res.status(401).json({ error: 'Identity not verified' });

  const listing = listings.find(l => l.id === Number(listingId));
  if (!listing) return res.status(404).json({ error: 'Listing not found' });

  const id = bookings.length + 1;
  const confirmedAt = nowISO();
  const booking = {
    id,
    uid,
    listingId: listing.id,
    listingTitle: listing.title,
    rentShown: listing.rent, // total to show to user
    confirmedAt,
    joinDate: joinDateISO,
    ownerContactRevealed: false,
    depositStatus: 'pending',
    rentSchedule: { nextDue: addDays(joinDateISO, 20) }
  };
  bookings.push(booking);

  // Notify student deposit due today (same day of confirmation)
  notifications.push({
    uid,
    message: 'Your room is confirmed. Please pay the deposit today via platform or directly to owner.',
    createdAt: nowISO()
  });

  res.json({ success: true, booking });
});

// Reveal owner contact after student marks "Ready to connect"
// POST /bookings/:id/reveal-owner { uid }
app.post('/bookings/:id/reveal-owner', (req, res) => {
  const booking = bookings.find(b => b.id === Number(req.params.id));
  if (!booking) return res.status(404).json({ error: 'Booking not found' });
  const { uid } = req.body;
  if (booking.uid !== uid) return res.status(403).json({ error: 'Not your booking' });

  booking.ownerContactRevealed = true;
  const listing = listings.find(l => l.id === booking.listingId);

  notifications.push({
    uid,
    message: `Owner contact unlocked: ${listing.ownerName}, ${listing.ownerPhone}. Please pay deposit today.`,
    createdAt: nowISO()
  });

  res.json({ success: true, owner: { name: listing.ownerName, phone: listing.ownerPhone } });
});

// Deposit payment record (no platform maintenance deductions per spec)
// POST /payments/deposit { bookingId, uid, method: 'platform'|'direct', amount }
app.post('/payments/deposit', (req, res) => {
  const { bookingId, uid, method, amount } = req.body;
  const booking = bookings.find(b => b.id === Number(bookingId));
  if (!booking) return res.status(404).json({ error: 'Booking not found' });
  if (booking.uid !== uid) return res.status(403).json({ error: 'Not your booking' });

  booking.depositStatus = 'paid';
  booking.depositPayment = { method, amount, paidAt: nowISO() };

  notifications.push({
    uid,
    message: 'Deposit recorded. Welcome!',
    createdAt: nowISO()
  });

  res.json({ success: true });
});

// Rent reminder check endpoint (for testing trigger)
// GET /rent/check will push reminders for bookings with nextDue today or earlier
app.get('/rent/check', (req, res) => {
  const today = new Date();
  const reminded = [];
  bookings.forEach(b => {
    if (!b.rentSchedule?.nextDue) return;
    const due = new Date(b.rentSchedule.nextDue);
    if (today >= due && !b.rentSchedule.lastRemindedAt) {
      notifications.push({
        uid: b.uid,
        message: 'Rent due today. Pay via platform or directly to owner.',
        createdAt: nowISO()
      });
      b.rentSchedule.lastRemindedAt = nowISO();
      // Next month cycle: +30 days (simple cycle for demo)
      b.rentSchedule.nextDue = addDays(b.rentSchedule.nextDue, 30);
      reminded.push(b.id);
    }
  });
  res.json({ success: true, reminded });
});

// View notifications for a user
// GET /notifications/:uid
app.get('/notifications/:uid', (req, res) => {
  const { uid } = req.params;
  const list = notifications.filter(n => n.uid === uid);
  res.json({ count: list.length, data: list });
});

// Optional cron to auto-check daily at 9 AM server time
cron.schedule('0 9 * * *', () => {
  console.log('[CRON] Running daily rent reminder check');
  // Simulate HTTP call to /rent/check if you prefer
}, { timezone: 'Asia/Kolkata' });

const PORT = process.env.PORT || 4000;
app.listen(PORT, () => console.log(`Backend running on http://localhost:${PORT}`));