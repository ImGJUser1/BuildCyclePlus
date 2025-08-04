require('dotenv').config();
const express = require('express');
const cors = require('cors');
const mongoose = require('mongoose');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
<<<<<<< HEAD
const multer = require('multer');
=======
const { Pool } = require('pg');
>>>>>>> 690fe3e3ef7189edaf168cf90e716b782fd71e29
const PDFDocument = require('pdfkit');
const { Storage } = require('@google-cloud/storage');
const { GoogleGenerativeAI } = require('@google/generative-ai');

// Initialize Express
const app = express();
app.use(cors({ origin: process.env.FRONTEND_URL || 'https://your-frontend.vercel.app' }));
app.use(express.json());
<<<<<<< HEAD
const upload = multer({ storage: multer.memoryStorage() });

// Initialize MongoDB
mongoose.connect(process.env.MONGO_DB_URL, { dbName: 'buildcycle' })
  .then(() => console.log('Connected to MongoDB'))
  .catch(err => console.error('MongoDB connection error:', err.message));
=======


// Configure multer for memory storage (for GCS uploads)
const upload = multer({ storage: multer.memoryStorage() });

// PostgreSQL connection pool setup
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.DATABASE_URL?.includes('render.com') ? { rejectUnauthorized: false } : false,
});
>>>>>>> 690fe3e3ef7189edaf168cf90e716b782fd71e29

// Initialize GCS
const storage = new Storage({ credentials: JSON.parse(process.env.GCS_KEYFILE), projectId: process.env.GCS_PROJECT_ID });
const bucket = storage.bucket(process.env.GCS_BUCKET);

// Initialize Gemini AI
const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
const geminiModel = genAI.getGenerativeModel({ model: 'gemini-1.5-flash' });

// Schemas
const schemas = {
  User: mongoose.model('User', new mongoose.Schema({
    name: { type: String, required: true },
    email: { type: String, required: true, unique: true, lowercase: true },
    password: { type: String, required: true },
    role: { type: String, enum: ['user', 'admin'], default: 'user' },
    created_at: { type: Date, default: Date.now }
  })),
  Site: mongoose.model('Site', new mongoose.Schema({
    name: { type: String, required: true },
    status: { type: String, enum: ['ongoing', 'paused', 'blocked'], default: 'ongoing' },
    coordinates: { lat: Number, lng: Number }
  })),
  AttendanceLog: mongoose.model('AttendanceLog', new mongoose.Schema({
    user_id: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    site_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Site', required: true },
    checkin_time: { type: Date, required: true },
    checkout_time: Date,
    latitude: Number,
    longitude: Number,
    asset: String,
    notes: String
  })),
  SitePhoto: mongoose.model('SitePhoto', new mongoose.Schema({
    user_id: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    site_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Site', required: true },
    file_path: { type: String, required: true },
    site_name: { type: String, required: true },
    zone: String,
    task: String,
    notes: String,
    phase: String,
    uploaded_at: { type: Date, default: Date.now }
  })),
  PunchList: mongoose.model('PunchList', new mongoose.Schema({
    site_photo_id: { type: mongoose.Schema.Types.ObjectId, ref: 'SitePhoto', required: true },
    item: { type: String, required: true },
    resolved: { type: Boolean, default: false }
  })),
  Material: mongoose.model('Material', new mongoose.Schema({
    user_id: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    site_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Site', required: true },
    name: { type: String, required: true },
    unit: String,
    batch_no: String,
    delivered_at: Date,
    used_at: Date,
    quantity: { type: Number, required: true },
    phase: String,
    vendor: String,
    cost_per_unit: Number
  })),
  DelayEvent: mongoose.model('DelayEvent', new mongoose.Schema({
    site_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Site', required: true },
    reason: { type: String, required: true },
    delay_days: { type: Number, required: true },
    cost_impact: Number,
    phase: String,
    reporter_id: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    created_at: { type: Date, default: Date.now }
  })),
  SafetyIncident: mongoose.model('SafetyIncident', new mongoose.Schema({
    user_id: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    site_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Site', required: true },
    description: { type: String, required: true },
    happened_at: { type: Date, default: Date.now },
    ppe_issued: Boolean
  })),
  Vendor: mongoose.model('Vendor', new mongoose.Schema({
    name: { type: String, required: true },
    contact_info: { type: Object, required: true },
    documents: Object,
    created_at: { type: Date, default: Date.now }
  })),
  VendorBill: mongoose.model('VendorBill', new mongoose.Schema({
    vendor_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Vendor', required: true },
    description: { type: String, required: true },
    amount: { type: Number, required: true },
    due_date: { type: Date, required: true },
    doc_url: String,
    uploaded_by: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    status: { type: String, enum: ['pending', 'paid'], default: 'pending' },
    uploaded_at: { type: Date, default: Date.now }
  })),
  Machinery: mongoose.model('Machinery', new mongoose.Schema({
    name: { type: String, required: true },
    usage_start: { type: Date, required: true },
    usage_end: Date,
    idle_time: Number,
    rental_cost_per_minute: Number,
    site_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Site', required: true }
  })),
  Wage: mongoose.model('Wage', new mongoose.Schema({
    user_id: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    work_log_id: { type: mongoose.Schema.Types.ObjectId, ref: 'AttendanceLog', required: true },
    hours: Number,
    payout: Number,
    lateness_penalty: Number,
    status: { type: String, enum: ['pending', 'paid'], default: 'pending' },
    approved_by: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }
  })),
  Checklist: mongoose.model('Checklist', new mongoose.Schema({
    phase: { type: String, required: true },
    tasks: [{ task: String, completed: Boolean }],
    site_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Site', required: true }
  })),
  AuditDoc: mongoose.model('AuditDoc', new mongoose.Schema({
    type: { type: String, required: true },
    file_path: { type: String, required: true },
    uploaded_at: { type: Date, default: Date.now }
  })),
  EmergencyContact: mongoose.model('EmergencyContact', new mongoose.Schema({
    site_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Site', required: true },
    name: { type: String, required: true },
    phone: { type: String, required: true },
    role: String
  })),
  Anomaly: mongoose.model('Anomaly', new mongoose.Schema({
    type: { type: String, required: true },
    description: { type: String, required: true },
    severity: { type: String, enum: ['Low', 'Medium', 'High'], required: true },
    detected_at: { type: Date, default: Date.now }
  })),
  Notification: mongoose.model('Notification', new mongoose.Schema({
    vendor_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Vendor', required: true },
    message: { type: String, required: true },
    type: { type: String, enum: ['billing', 'inspection', 'safety'], required: true },
    created_at: { type: Date, default: Date.now }
  }))
};

// Middleware
const authenticateToken = (req, res, next) => {
  const token = req.headers.authorization?.split(' ')[1];
  if (!token) return res.status(401).json({ status: 'error', message: 'Access token required' });
  jwt.verify(token, process.env.JWT_SECRET, (err, user) => {
    if (err) return res.status(403).json({ status: 'error', message: 'Invalid or expired token' });
    req.user = user;
    next();
  });
};

const authorizeAdmin = (req, res, next) => {
  if (req.user.role !== 'admin') return res.status(403).json({ status: 'error', message: 'Admin access required' });
  next();
};

// Gemini AI Helpers
const generatePunchList = async (imageUrl, phase) => {
  try {
    const result = await geminiModel.generateContent(`Analyze construction site photo at ${imageUrl} for phase ${phase}. Generate a punch list (e.g., fix cracks, clean debris).`);
    return result.response.text().split('\n').filter(item => item.trim()).map(item => ({ item, resolved: false }));
  } catch (err) {
    console.error('Gemini AI punch list error:', err.message);
    return [];
  }
};

const extractBOQ = async (pdfUrl) => {
  try {
    const result = await geminiModel.generateContent(`Extract quantities (e.g., cement bags, steel bars) from PDF at ${pdfUrl}. Return JSON format.`);
    return JSON.parse(result.response.text());
  } catch (err) {
    console.error('Gemini AI BOQ extraction error:', err.message);
    return {};
  }
};

const compareDrawingToPhoto = async (drawingUrl, photoUrl) => {
  try {
    const result = await geminiModel.generateContent(`Compare construction drawing at ${drawingUrl} with site photo at ${photoUrl}. Describe progress (e.g., walls built, beams installed).`);
    return result.response.text();
  } catch (err) {
    console.error('Gemini AI comparison error:', err.message);
    return 'Unable to compare drawing and photo';
  }
};

const detectAnomalies = async () => {
  const anomalies = [];
  try {
    // Long work hours
    const longHours = await schemas.AttendanceLog.aggregate([
      { $match: { checkout_time: { $ne: null }, checkin_time: { $gte: new Date(Date.now() - 24 * 60 * 60 * 1000) } } },
      { $lookup: { from: 'users', localField: 'user_id', foreignField: '_id', as: 'user' } },
      { $unwind: '$user' },
      { $project: { name: '$user.name', hours: { $divide: [{ $subtract: ['$checkout_time', '$checkin_time'] }, 3600000] } } },
      { $match: { hours: { $gt: 12 } } }
    ]);
    anomalies.push(...longHours.map(row => ({
      type: 'Long Work Hours',
      description: `${row.name} logged ${row.hours.toFixed(2)} hours`,
      severity: 'High'
    })));
    // Overstaffing
    const overstaffing = await schemas.AttendanceLog.aggregate([
      { $match: { checkin_time: { $gte: new Date(Date.now() - 24 * 60 * 60 * 1000) } } },
      { $group: { _id: '$site_id', count: { $sum: 1 } } },
      { $match: { count: { $gt: 20 } } },
      { $lookup: { from: 'sites', localField: '_id', foreignField: '_id', as: 'site' } },
      { $unwind: '$site' }
    ]);
    anomalies.push(...overstaffing.map(s => ({
      type: 'Overstaffing',
      description: `Site ${s.site.name} has ${s.count} workers`,
      severity: 'Medium'
    })));
    // Billing anomalies (simplified, no Gemini AI for now due to cost)
    const bills = await schemas.VendorBill.aggregate([
      { $group: { _id: { vendor_id: '$vendor_id', description: '$description', amount: '$amount' }, count: { $sum: 1 } } },
      { $match: { count: { $gt: 1 } } }
    ]);
    anomalies.push(...bills.map(b => ({
      type: 'Duplicate Bill',
      description: `Vendor ${b._id.vendor_id} has ${b.count} identical bills for ${b._id.description} (₹${b._id.amount})`,
      severity: 'High'
    })));
    await schemas.Anomaly.insertMany(anomalies);
  } catch (err) {
    console.error('Anomaly detection error:', err.message);
  }
  return anomalies;
};

// Authentication Routes
app.post('/api/auth/signup', async (req, res) => {
  try {
    const { name, email, password } = req.body;
    if (!name || !email || !password) return res.status(400).json({ status: 'error', message: 'Name, email, and password required' });
    const hashedPassword = await bcrypt.hash(password, 10);
    const user = await schemas.User.create({ name, email, password: hashedPassword });
    const token = jwt.sign({ userId: user._id, role: user.role }, process.env.JWT_SECRET, { expiresIn: '12h' });
    res.json({ status: 'success', token, user: { id: user._id, name, email, role: user.role } });
  } catch (err) {
    console.error('Signup error:', err.message);
    if (err.code === 11000) return res.status(409).json({ status: 'error', message: 'Email already in use' });
    res.status(500).json({ status: 'error', message: 'Server error: Unable to create user' });
  }
});

app.post('/api/auth/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) return res.status(400).json({ status: 'error', message: 'Email and password required' });
    const user = await schemas.User.findOne({ email: email.toLowerCase() });
    if (!user || !(await bcrypt.compare(password, user.password))) {
      return res.status(401).json({ status: 'error', message: 'Invalid email or password' });
    }
    const token = jwt.sign({ userId: user._id, role: user.role }, process.env.JWT_SECRET, { expiresIn: '12h' });
    res.json({ status: 'success', token, user: { id: user._id, name: user.name, email, role: user.role } });
  } catch (err) {
    console.error('Login error:', err.message);
    res.status(500).json({ status: 'error', message: 'Server error: Unable to login' });
  }
});

// LiveWork Grid™ Routes
app.post('/api/attendance/checkin', authenticateToken, async (req, res) => {
  try {
    const { site_id, latitude, longitude, asset, notes } = req.body;
    if (!site_id) return res.status(400).json({ status: 'error', message: 'Site ID required' });
    const log = await schemas.AttendanceLog.create({
      user_id: req.user.userId,
      site_id,
      checkin_time: new Date(),
      latitude,
      longitude,
      asset,
      notes
    });
    res.json({ status: 'success', log });
  } catch (err) {
    console.error('Checkin error:', err.message);
    res.status(500).json({ status: 'error', message: 'Server error: Unable to check in' });
  }
});

app.post('/api/attendance/checkout', authenticateToken, async (req, res) => {
  try {
    const { checkin_id } = req.body;
    if (!checkin_id) return res.status(400).json({ status: 'error', message: 'Check-in ID required' });
    const log = await schemas.AttendanceLog.findByIdAndUpdate(checkin_id, { checkout_time: new Date() }, { new: true });
    if (!log) return res.status(404).json({ status: 'error', message: 'Check-in not found' });
    res.json({ status: 'success', log });
  } catch (err) {
    console.error('Checkout error:', err.message);
    res.status(500).json({ status: 'error', message: 'Server error: Unable to check out' });
  }
});

app.get('/api/attendance/today', authenticateToken, authorizeAdmin, async (req, res) => {
  try {
    const logs = await schemas.AttendanceLog.find({ checkin_time: { $gte: new Date().setHours(0, 0, 0, 0) } })
      .populate('user_id', 'name')
      .populate('site_id', 'name')
      .sort({ checkin_time: -1 });
    res.json({ status: 'success', logs });
  } catch (err) {
    console.error('Attendance fetch error:', err.message);
    res.status(500).json({ status: 'error', message: 'Server error: Unable to fetch attendance' });
  }
});

app.post('/api/machinery/usage', authenticateToken, async (req, res) => {
  try {
    const { name, usage_start, usage_end, site_id, rental_cost_per_minute } = req.body;
    if (!name || !usage_start || !site_id) return res.status(400).json({ status: 'error', message: 'Name, usage start, and site ID required' });
    const machinery = await schemas.Machinery.create({
      name,
      usage_start,
      usage_end,
      idle_time: usage_end ? (new Date(usage_end) - new Date(usage_start)) / 60000 : 0,
      rental_cost_per_minute,
      site_id
    });
    res.json({ status: 'success', machinery });
  } catch (err) {
    console.error('Machinery usage error:', err.message);
    res.status(500).json({ status: 'error', message: 'Server error: Unable to log machinery usage' });
  }
});

app.post('/api/wages/calculate', authenticateToken, authorizeAdmin, async (req, res) => {
  try {
    const logs = await schemas.AttendanceLog.find({ checkin_time: { $gte: new Date(Date.now() - 24 * 60 * 60 * 1000) } });
    const wages = logs.map(log => {
      const hours = log.checkout_time ? (log.checkout_time - log.checkin_time) / 3600000 : 0;
      const penalty = log.checkin_time > new Date().setHours(9, 0, 0, 0) ? 0.1 * hours * 500 : 0;
      return {
        user_id: log.user_id,
        work_log_id: log._id,
        hours,
        payout: hours * 500,
        lateness_penalty: penalty
      };
    });
    await schemas.Wage.insertMany(wages);
    res.json({ status: 'success', wages });
  } catch (err) {
    console.error('Wage calculation error:', err.message);
    res.status(500).json({ status: 'error', message: 'Server error: Unable to calculate wages' });
  }
});

// WorkIntel™ Routes
app.post('/api/photos/upload', authenticateToken, upload.single('photo'), async (req, res) => {
  try {
    const { site_id, site_name, zone, task, notes, phase } = req.body;
    if (!req.file || !site_id || !site_name) return res.status(400).json({ status: 'error', message: 'Photo, site ID, and site name required' });
    const fileName = `photos/${Date.now()}_${req.file.originalname}`;
    const file = bucket.file(fileName);
    await file.save(req.file.buffer, { contentType: req.file.mimetype });
    const fileUrl = `https://storage.googleapis.com/${process.env.GCS_BUCKET}/${fileName}`;
    const photo = await schemas.SitePhoto.create({
      user_id: req.user.userId,
      site_id,
      file_path: fileUrl,
      site_name,
      zone,
      task,
      notes,
      phase
    });
    const punchItems = await generatePunchList(fileUrl, phase || 'unknown');
    await schemas.PunchList.insertMany(punchItems.map(item => ({ site_photo_id: photo._id, ...item })));
    res.json({ status: 'success', photo, punchItems });
  } catch (err) {
    console.error('Photo upload error:', err.message);
    res.status(500).json({ status: 'error', message: 'Server error: Unable to upload photo' });
  }
});

app.get('/api/photos', authenticateToken, authorizeAdmin, async (req, res) => {
  try {
    const photos = await schemas.SitePhoto.find()
      .populate('user_id', 'name')
      .populate('site_id', 'name');
    const photosWithPunchLists = await Promise.all(photos.map(async photo => ({
      ...photo.toObject(),
      punchList: await schemas.PunchList.find({ site_photo_id: photo._id })
    })));
    res.json({ status: 'success', photos: photosWithPunchLists });
  } catch (err) {
    console.error('Photo fetch error:', err.message);
    res.status(500).json({ status: 'error', message: 'Server error: Unable to fetch photos' });
  }
});

app.put('/api/punch-list/:id', authenticateToken, async (req, res) => {
  try {
    const punch = await schemas.PunchList.findByIdAndUpdate(req.params.id, { resolved: true }, { new: true });
    if (!punch) return res.status(404).json({ status: 'error', message: 'Punch list item not found' });
    res.json({ status: 'success', punch });
  } catch (err) {
    console.error('Punch list update error:', err.message);
    res.status(500).json({ status: 'error', message: 'Server error: Unable to update punch list' });
  }
});

app.post('/api/checklists', authenticateToken, async (req, res) => {
  try {
    const { phase, site_id } = req.body;
    if (!phase || !site_id) return res.status(400).json({ status: 'error', message: 'Phase and site ID required' });
    const tasks = phase === 'foundation' ? ['Pour concrete', 'Check alignment'] : ['Install fixtures', 'Paint walls'];
    const checklist = await schemas.Checklist.create({
      phase,
      tasks: tasks.map(task => ({ task, completed: false })),
      site_id
    });
    res.json({ status: 'success', checklist });
  } catch (err) {
    console.error('Checklist creation error:', err.message);
    res.status(500).json({ status: 'error', message: 'Server error: Unable to create checklist' });
  }
});

app.get('/api/progress/deviance', authenticateToken, async (req, res) => {
  try {
    const logs = await schemas.AttendanceLog.find({ checkin_time: { $gte: new Date(Date.now() - 24 * 60 * 60 * 1000) } })
      .populate('user_id', 'name');
    const deviations = logs.filter(log => log.checkin_time < new Date().setHours(7, 0, 0, 0)).map(log => ({
      type: 'Early Start',
      description: `User ${log.user_id.name} started early at ${log.checkin_time.toISOString()}`,
      severity: 'Low'
    }));
    res.json({ status: 'success', deviations });
  } catch (err) {
    console.error('Deviance fetch error:', err.message);
    res.status(500).json({ status: 'error', message: 'Server error: Unable to fetch deviations' });
  }
});

// DocFusion™ Routes
app.get('/api/reports/weekly', authenticateToken, authorizeAdmin, async (req, res) => {
  try {
    const [attendance, photos] = await Promise.all([
      schemas.AttendanceLog.find({ checkin_time: { $gte: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000) } })
        .populate('user_id', 'name')
        .sort({ checkin_time: -1 }),
      schemas.SitePhoto.find({ uploaded_at: { $gte: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000) } })
        .populate('user_id', 'name')
        .sort({ uploaded_at: -1 })
    ]);
    const photosWithPunchLists = await Promise.all(photos.map(async photo => ({
      ...photo.toObject(),
      punchList: await schemas.PunchList.find({ site_photo_id: photo._id })
    })));
    const doc = new PDFDocument();
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', 'attachment; filename=weekly_report.pdf');
    doc.pipe(res);
    doc.fontSize(20).text('BuildCycle+ Weekly Report', { align: 'center' });
    doc.moveDown();
    doc.fontSize(16).text('Attendance Logs:');
    doc.moveDown(0.5);
    if (!attendance.length) doc.fontSize(12).text('No attendance logs for the past week.');
    else attendance.forEach(log => {
      doc.fontSize(12).text(`${log.user_id.name}: ${log.checkin_time.toISOString()} - ${log.checkout_time?.toISOString() || 'Active'}`);
    });
    doc.moveDown();
    doc.fontSize(16).text('Site Photos and Punch Lists:');
    doc.moveDown(0.5);
    if (!photosWithPunchLists.length) doc.fontSize(12).text('No site photos for the past week.');
    else photosWithPunchLists.forEach(photo => {
      doc.fontSize(12).text(`Site: ${photo.site_name} (Uploaded by ${photo.user_id.name})`);
      doc.text(`Photo: ${photo.file_path}`);
      if (photo.notes) doc.text(`Notes: ${photo.notes}`);
      if (photo.phase) doc.text(`Phase: ${photo.phase}`);
      doc.text('Punch List:');
      if (!photo.punchList.length) doc.text('  - No items.');
      else photo.punchList.forEach(item => doc.text(`  - ${item.item} (Resolved: ${item.resolved})`));
      doc.moveDown(0.5);
    });
    doc.end();
  } catch (err) {
    console.error('Weekly report error:', err.message);
    res.status(500).json({ status: 'error', message: 'Server error: Unable to generate report' });
  }
});

app.get('/api/client-view/:site_id', authenticateToken, async (req, res) => {
  try {
    const { site_id } = req.params;
    const [photos, logs] = await Promise.all([
      schemas.SitePhoto.find({ site_id }).populate('user_id', 'name'),
      schemas.AttendanceLog.find({ site_id }).populate('user_id', 'name')
    ]);
    res.json({ status: 'success', photos, logs });
  } catch (err) {
    console.error('Client view error:', err.message);
    res.status(500).json({ status: 'error', message: 'Server error: Unable to fetch client view' });
  }
});

app.get('/api/templates/boq', authenticateToken, async (req, res) => {
  try {
    const materials = await schemas.Material.find();
    const doc = new PDFDocument();
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', 'attachment; filename=boq.pdf');
    doc.pipe(res);
    doc.fontSize(16).text('Bill of Quantities');
    doc.moveDown();
    if (!materials.length) doc.fontSize(12).text('No materials recorded.');
    else materials.forEach(m => doc.fontSize(12).text(`${m.name}: ${m.quantity} ${m.unit || 'units'}`));
    doc.end();
  } catch (err) {
    console.error('BOQ template error:', err.message);
    res.status(500).json({ status: 'error', message: 'Server error: Unable to generate BOQ' });
  }
});

// PulseMesh™ Routes
app.get('/api/site-canvas', authenticateToken, async (req, res) => {
  try {
    const sites = await schemas.Site.find();
    res.json({ status: 'success', sites });
  } catch (err) {
    console.error('Site canvas error:', err.message);
    res.status(500).json({ status: 'error', message: 'Server error: Unable to fetch sites' });
  }
});

app.get('/api/kpi-pulseboard', authenticateToken, async (req, res) => {
  try {
    const vendors = await schemas.VendorBill.aggregate([
      { $group: { 
        _id: '$vendor_id', 
        totalBills: { $sum: 1 }, 
        paidBills: { $sum: { $cond: [{ $eq: ['$status', 'paid'] }, 1, 0] } },
        totalAmount: { $sum: '$amount' }
      } },
      { $lookup: { from: 'vendors', localField: '_id', foreignField: '_id', as: 'vendor' } },
      { $unwind: '$vendor' },
      { $project: { 
        name: '$vendor.name', 
        score: { $multiply: [{ $divide: ['$paidBills', '$totalBills'] }, 100] },
        totalAmount: 1
      } }
    ]);
    res.json({ status: 'success', vendors });
  } catch (err) {
    console.error('KPI pulseboard error:', err.message);
    res.status(500).json({ status: 'error', message: 'Server error: Unable to fetch KPIs' });
  }
});

// MatriLedger™ Routes
app.post('/api/materials', authenticateToken, async (req, res) => {
  try {
    const { name, unit, batch_no, delivered_at, used_at, quantity, phase, vendor, cost_per_unit, site_id } = req.body;
    if (!name || !quantity || !site_id) return res.status(400).json({ status: 'error', message: 'Name, quantity, and site ID required' });
    const material = await schemas.Material.create({
      user_id: req.user.userId,
      site_id,
      name,
      unit,
      batch_no,
      delivered_at,
      used_at,
      quantity,
      phase,
      vendor,
      cost_per_unit
    });
    res.json({ status: 'success', material });
  } catch (err) {
    console.error('Material creation error:', err.message);
    res.status(500).json({ status: 'error', message: 'Server error: Unable to create material' });
  }
});

app.get('/api/materials', authenticateToken, async (req, res) => {
  try {
    const materials = await schemas.Material.find().populate('site_id', 'name');
    res.json({ status: 'success', materials });
  } catch (err) {
    console.error('Material fetch error:', err.message);
    res.status(500).json({ status: 'error', message: 'Server error: Unable to fetch materials' });
  }
});

app.get('/api/materials/forecast', authenticateToken, async (req, res) => {
  try {
    const materials = await schemas.Material.find();
    const forecasts = materials.map(m => {
      const usageRate = m.quantity / 30; // Simplified: assumes 30-day usage
      const daysLeft = usageRate ? m.quantity / usageRate : 0;
      return { name: m.name, daysLeft: Math.round(daysLeft), shortage: daysLeft < 7 ? 'Critical' : 'Safe' };
    });
    res.json({ status: 'success', forecasts });
  } catch (err) {
    console.error('Material forecast error:', err.message);
    res.status(500).json({ status: 'error', message: 'Server error: Unable to generate forecast' });
  }
});

// BudgetCraft™ Routes
app.post('/api/delays', authenticateToken, async (req, res) => {
  try {
    const { reason, delay_days, cost_impact, phase, site_id } = req.body;
    if (!reason || !delay_days || !site_id) return res.status(400).json({ status: 'error', message: 'Reason, delay days, and site ID required' });
    const delay = await schemas.DelayEvent.create({
      site_id,
      reason,
      delay_days,
      cost_impact,
      phase,
      reporter_id: req.user.userId
    });
    res.json({ status: 'success', delay });
  } catch (err) {
    console.error('Delay creation error:', err.message);
    res.status(500).json({ status: 'error', message: 'Server error: Unable to create delay' });
  }
});

app.get('/api/delays', authenticateToken, async (req, res) => {
  try {
    const delays = await schemas.DelayEvent.find().populate('site_id', 'name');
    res.json({ status: 'success', delays });
  } catch (err) {
    console.error('Delay fetch error:', err.message);
    res.status(500).json({ status: 'error', message: 'Server error: Unable to fetch delays' });
  }
});

app.get('/api/delays/impact', authenticateToken, async (req, res) => {
  try {
    const delays = await schemas.DelayEvent.find().populate('site_id', 'name');
    const impacts = delays.map(d => ({
      site_name: d.site_id?.name || 'Unknown',
      cost_impact: d.cost_impact || 0,
      manpower_impact: d.delay_days * 10 // Simplified: 10 workers per day
    }));
    res.json({ status: 'success', impacts });
  } catch (err) {
    console.error('Delay impact error:', err.message);
    res.status(500).json({ status: 'error', message: 'Server error: Unable to fetch delay impacts' });
  }
});

app.get('/api/dashboard', authenticateToken, async (req, res) => {
  try {
    const [activeWorkers, openPunchItems, materialCosts] = await Promise.all([
      schemas.AttendanceLog.countDocuments({ checkin_time: { $gte: new Date(Date.now() - 24 * 60 * 60 * 1000) }, checkout_time: null }),
      schemas.PunchList.countDocuments({ resolved: false }),
      schemas.Material.aggregate([
        { $group: { _id: '$vendor', total: { $sum: { $multiply: ['$quantity', '$cost_per_unit'] } } } }
      ])
    ]);
    res.json({ status: 'success', activeWorkers, openPunchItems, materialCosts });
  } catch (err) {
    console.error('Dashboard error:', err.message);
    res.status(500).json({ status: 'error', message: 'Server error: Unable to fetch dashboard data' });
  }
});

// DrawSync™ Routes
app.post('/api/boq/extract', authenticateToken, upload.single('pdf'), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ status: 'error', message: 'PDF file required' });
    const fileName = `boq/${Date.now()}_${req.file.originalname}`;
    const file = bucket.file(fileName);
    await file.save(req.file.buffer, { contentType: 'application/pdf' });
    const fileUrl = `https://storage.googleapis.com/${process.env.GCS_BUCKET}/${fileName}`;
    const quantities = await extractBOQ(fileUrl);
    res.json({ status: 'success', quantities, fileUrl });
  } catch (err) {
    console.error('BOQ extraction error:', err.message);
    res.status(500).json({ status: 'error', message: 'Server error: Unable to extract BOQ' });
  }
});

// Venderra™ Routes
app.post('/api/vendors', authenticateToken, async (req, res) => {
  try {
    const { name, contact_info, documents } = req.body;
    if (!name || !contact_info) return res.status(400).json({ status: 'error', message: 'Name and contact info required' });
    const vendor = await schemas.Vendor.create({ name, contact_info, documents });
    res.json({ status: 'success', vendor });
  } catch (err) {
    console.error('Vendor creation error:', err.message);
    res.status(500).json({ status: 'error', message: 'Server error: Unable to create vendor' });
  }
});

app.post('/api/vendor-bills', authenticateToken, async (req, res) => {
  try {
    const { vendor_id, description, amount, due_date, doc_url } = req.body;
    if (!vendor_id || !description || !amount || !due_date) {
      return res.status(400).json({ status: 'error', message: 'Vendor ID, description, amount, and due date required' });
    }
    const bill = await schemas.VendorBill.create({
      vendor_id,
      description,
      amount,
      due_date,
      doc_url,
      uploaded_by: req.user.userId
    });
    res.json({ status: 'success', bill });
  } catch (err) {
    console.error('Vendor bill creation error:', err.message);
    res.status(500).json({ status: 'error', message: 'Server error: Unable to create bill' });
  }
});

app.get('/api/vendor-bills', authenticateToken, async (req, res) => {
  try {
    const bills = await schemas.VendorBill.find().populate('vendor_id', 'name');
    res.json({ status: 'success', bills });
  } catch (err) {
    console.error('Vendor bill fetch error:', err.message);
    res.status(500).json({ status: 'error', message: 'Server error: Unable to fetch bills' });
  }
});

app.put('/api/vendor-bills/:id', authenticateToken, async (req, res) => {
  try {
    const { status } = req.body;
    if (!status) return res.status(400).json({ status: 'error', message: 'Status required' });
    const bill = await schemas.VendorBill.findByIdAndUpdate(req.params.id, { status }, { new: true });
    if (!bill) return res.status(404).json({ status: 'error', message: 'Bill not found' });
    res.json({ status: 'success', bill });
  } catch (err) {
    console.error('Vendor bill update error:', err.message);
    res.status(500).json({ status: 'error', message: 'Server error: Unable to update bill' });
  }
});

app.post('/api/vendors/nudge', authenticateToken, async (req, res) => {
  try {
    const bills = await schemas.VendorBill.find({ 
      status: 'pending', 
      due_date: { $lte: new Date(Date.now() + 24 * 60 * 60 * 1000) } 
    }).populate('vendor_id', 'name');
    const notifications = bills.map(bill => ({
      vendor_id: bill.vendor_id._id,
      message: `Reminder: Bill ${bill.description} due on ${bill.due_date.toISOString().split('T')[0]}`,
      type: 'billing'
    }));
    await schemas.Notification.insertMany(notifications);
    res.json({ status: 'success', notifications });
  } catch (err) {
    console.error('Vendor nudge error:', err.message);
    res.status(500).json({ status: 'error', message: 'Server error: Unable to send nudges' });
  }
});

app.get('/api/notifications', authenticateToken, async (req, res) => {
  try {
    const notifications = await schemas.Notification.find().populate('vendor_id', 'name');
    res.json({ status: 'success', notifications });
  } catch (err) {
    console.error('Notification fetch error:', err.message);
    res.status(500).json({ status: 'error', message: 'Server error: Unable to fetch notifications' });
  }
});

app.post('/api/vendor-portal/bills', async (req, res) => {
  try {
    const { vendor_id, description, amount, due_date, doc_url } = req.body;
    if (!vendor_id || !description || !amount || !due_date) {
      return res.status(400).json({ status: 'error', message: 'Vendor ID, description, amount, and due date required' });
    }
    const bill = await schemas.VendorBill.create({
      vendor_id,
      description,
      amount,
      due_date,
      doc_url,
      status: 'pending'
    });
    res.json({ status: 'success', bill });
  } catch (err) {
    console.error('Vendor portal bill creation error:', err.message);
    res.status(500).json({ status: 'error', message: 'Server error: Unable to create bill' });
  }
});

// SafeCore™ Routes
app.post('/api/safety/incidents', authenticateToken, async (req, res) => {
  try {
    const { site_id, description, happened_at, ppe_issued } = req.body;
    if (!site_id || !description) return res.status(400).json({ status: 'error', message: 'Site ID and description required' });
    const incident = await schemas.SafetyIncident.create({
      user_id: req.user.userId,
      site_id,
      description,
      happened_at: happened_at || new Date(),
      ppe_issued: ppe_issued || false
    });
    res.json({ status: 'success', incident });
  } catch (err) {
    console.error('Safety incident creation error:', err.message);
    res.status(500).json({ status: 'error', message: 'Server error: Unable to create incident' });
  }
});

app.get('/api/safety/incidents', authenticateToken, async (req, res) => {
  try {
    const incidents = await schemas.SafetyIncident.find().populate('site_id', 'name');
    res.json({ status: 'success', incidents });
  } catch (err) {
    console.error('Safety incident fetch error:', err.message);
    res.status(500).json({ status: 'error', message: 'Server error: Unable to fetch incidents' });
  }
});

app.get('/api/safety/scorecard', authenticateToken, async (req, res) => {
  try {
    const incidents = await schemas.SafetyIncident.aggregate([
      { $group: { _id: '$user_id', count: { $sum: 1 } } },
      { $lookup: { from: 'users', localField: '_id', foreignField: '_id', as: 'user' } },
      { $unwind: '$user' },
      { $project: { name: '$user.name', compliance_score: { $subtract: [100, { $multiply: ['$count', 10] } ] } } }
    ]);
    res.json({ status: 'success', incidents });
  } catch (err) {
    console.error('Safety scorecard error:', err.message);
    res.status(500).json({ status: 'error', message: 'Server error: Unable to fetch scorecard' });
  }
});

app.post('/api/audit/upload', authenticateToken, upload.single('doc'), async (req, res) => {
  try {
    const { type } = req.body;
    if (!req.file || !type) return res.status(400).json({ status: 'error', message: 'Document and type required' });
    const fileName = `audit/${Date.now()}_${req.file.originalname}`;
    const file = bucket.file(fileName);
    await file.save(req.file.buffer, { contentType: req.file.mimetype });
    const fileUrl = `https://storage.googleapis.com/${process.env.GCS_BUCKET}/${fileName}`;
    const auditDoc = await schemas.AuditDoc.create({ type, file_path: fileUrl });
    res.json({ status: 'success', auditDoc });
  } catch (err) {
    console.error('Audit upload error:', err.message);
    res.status(500).json({ status: 'error', message: 'Server error: Unable to upload audit document' });
  }
});

app.get('/api/emergency-contacts', authenticateToken, async (req, res) => {
  try {
    const contacts = await schemas.EmergencyContact.find().populate('site_id', 'name');
    res.json({ status: 'success', contacts });
  } catch (err) {
    console.error('Emergency contact fetch error:', err.message);
    res.status(500).json({ status: 'error', message: 'Server error: Unable to fetch emergency contacts' });
  }
});

// SentinelIQ™ Routes
app.get('/api/anomalies', authenticateToken, authorizeAdmin, async (req, res) => {
  try {
    const anomalies = await detectAnomalies();
    res.json({ status: 'success', anomalies });
  } catch (err) {
    console.error('Anomaly fetch error:', err.message);
    res.status(500).json({ status: 'error', message: 'Server error: Unable to fetch anomalies' });
  }
});

app.get('/api/suggestions', authenticateToken, async (req, res) => {
  try {
    const vendors = await schemas.Vendor.find().sort({ created_at: -1 }).limit(3);
    const materials = await schemas.Material.find();
    const result = await geminiModel.generateContent(`Suggest cost-saving material swaps for construction based on materials: ${JSON.stringify(materials)}`);
    res.json({ status: 'success', suggestedVendors: vendors, materialSwaps: result.response.text() });
  } catch (err) {
    console.error('Suggestions error:', err.message);
    res.status(500).json({ status: 'error', message: 'Server error: Unable to fetch suggestions' });
  }
});

// Bonus Layer Routes
app.get('/api/audit/export', authenticateToken, async (req, res) => {
  try {
    const docs = await schemas.AuditDoc.find();
    res.json({ status: 'success', docs });
  } catch (err) {
    console.error('Audit export error:', err.message);
    res.status(500).json({ status: 'error', message: 'Server error: Unable to export audit documents' });
  }
});

app.get('/api/cross-site', authenticateToken, async (req, res) => {
  try {
    const vendorPerformance = await schemas.VendorBill.aggregate([
      { $group: { _id: { vendor_id: '$vendor_id', site_id: '$site_id' }, total: { $sum: '$amount' } } },
      { $lookup: { from: 'vendors', localField: '_id.vendor_id', foreignField: '_id', as: 'vendor' } },
      { $unwind: '$vendor' },
      { $lookup: { from: 'sites', localField: '_id.site_id', foreignField: '_id', as: 'site' } },
      { $unwind: '$site' },
      { $project: { vendor_name: '$vendor.name', site_name: '$site.name', total: 1 } }
    ]);
    res.json({ status: 'success', vendorPerformance });
  } catch (err) {
    console.error('Cross-site analysis error:', err.message);
    res.status(500).json({ status: 'error', message: 'Server error: Unable to fetch cross-site data' });
  }
});

// Health Check
app.get('/api/health', (req, res) => {
  res.json({ status: 'success', message: 'API is running' });
});

// Start Server
const PORT = process.env.PORT || 8080;
<<<<<<< HEAD
app.listen(PORT, () => console.log(`Server running on port ${PORT}`));
=======
app.listen(PORT, () => {
  console.log(`BuildCycle+ backend listening on port ${PORT}`);
});
>>>>>>> 690fe3e3ef7189edaf168cf90e716b782fd71e29
