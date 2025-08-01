require('dotenv').config();
const express = require('express');
const cors = require('cors');
const multer = require('multer');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const { Pool } = require('pg');
const { Storage } = require('@google-cloud/storage');
const PDFDocument = require('pdfkit');

const app = express();
app.use(cors());
app.use(express.json());

// Initialize Google Cloud Storage
const storage = new Storage();
const bucket = storage.bucket(process.env.GCS_BUCKET);

// Configure multer for memory storage (for GCS uploads)
const upload = multer({ storage: multer.memoryStorage() });

// PostgreSQL connection pool setup
const pool = new Pool({
  user: process.env.DB_USER,
  host: process.env.DB_HOST,
  database: process.env.DB_NAME,
  password: process.env.DB_PASS,
  port: process.env.DB_PORT || 5432,
});

// Middleware: authenticate JWT token
function authenticateToken(req, res, next) {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1]; // Bearer TOKEN
  if (!token) return res.status(401).json({ status: 'error', message: 'Token missing' });

  jwt.verify(token, process.env.JWT_SECRET, (err, user) => {
    if (err) return res.status(403).json({ status: 'error', message: 'Invalid/Expired token' });
    req.user = user;
    next();
  });
}

// Middleware: authorize only admins
function authorizeAdmin(req, res, next) {
  if (req.user.role !== 'admin')
    return res.status(403).json({ status: 'error', message: 'Admin access required' });
  next();
}

// Anomaly detection logic
async function detectAnomalies() {
  const anomalies = [];

  // 1. Long work hours (workers logged > 12 hours in a day)
  const longHours = await pool.query(`
    SELECT u.name, 
           EXTRACT(EPOCH FROM (a.checkout_time - a.checkin_time))/3600 AS hours
    FROM attendance_logs a
    JOIN users u ON a.user_id = u.id
    WHERE a.checkout_time IS NOT NULL
      AND a.checkin_time >= NOW() - INTERVAL '1 DAY'
      AND EXTRACT(EPOCH FROM (a.checkout_time - a.checkin_time))/3600 > 12
  `);

  longHours.rows.forEach(row => {
    anomalies.push({
      type: 'Long Work Hours',
      description: `${row.name} logged ${parseFloat(row.hours).toFixed(2)} hours in the last day.`,
      severity: 'High'
    });
  });

  // 2. Duplicate bills
  const dupBills = await pool.query(`
    SELECT vb.vendor_id, v.name as vendor, vb.amount, COUNT(*) as count
    FROM vendor_bills vb
    JOIN vendors v ON vb.vendor_id = v.id
    WHERE vb.uploaded_at >= NOW() - INTERVAL '7 DAY'
    GROUP BY vb.vendor_id, v.name, vb.amount
    HAVING COUNT(*) > 1
  `);

  dupBills.rows.forEach(row => {
    anomalies.push({
      type: 'Duplicate Vendor Bills',
      description: `Vendor ${row.vendor} has ${row.count} bills of Rs.${row.amount} created in the last week.`,
      severity: 'Medium'
    });
  });

  // 3. Spike in material usage
  const materialUsage = await pool.query(`
    SELECT SUM(quantity) AS total_qty
    FROM materials
    WHERE delivered_at >= NOW() - INTERVAL '1 DAY'
  `);

  if (materialUsage.rows[0].total_qty > 1000) {
    anomalies.push({
      type: 'Material Usage Spike',
      description: `High material usage detected: ${materialUsage.rows[0].total_qty} units today.`,
      severity: 'Medium'
    });
  }

  return anomalies;
}

// --------- Health Check -----------
app.get('/api/health', (req, res) => {
  res.json({ status: 'OK', message: 'Backend server running!' });
});

// --------- User Signup -----------
app.post('/api/signup', async (req, res) => {
  try {
    const { name, email, password } = req.body;
    if (!name || !email || !password)
      return res.status(400).json({ status: 'error', message: 'Name, email, and password required' });
    const hashedPwd = await bcrypt.hash(password, 10);

    const result = await pool.query(
      'INSERT INTO users (name, email, password, role) VALUES ($1, $2, $3, $4) RETURNING id, name, email, role',
      [name, email.toLowerCase(), hashedPwd, 'user']
    );
    res.json({ status: 'success', user: result.rows[0] });
  } catch (e) {
    if (e.code === '23505') // Unique violation
      return res.status(409).json({ status: 'error', message: 'Email already in use' });
    res.status(500).json({ status: 'error', message: e.message });
  }
});

// --------- User Login with JWT -----------
app.post('/api/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password)
      return res.status(400).json({ status: 'error', message: 'Email and password required' });

    const userRes = await pool.query('SELECT id, name, email, password, role FROM users WHERE email=$1', [
      email.toLowerCase(),
    ]);

    if (userRes.rows.length === 0)
      return res.status(401).json({ status: 'fail', message: 'Invalid credentials' });

    const user = userRes.rows[0];
    const valid = await bcrypt.compare(password, user.password);
    if (!valid) return res.status(401).json({ status: 'fail', message: 'Invalid credentials' });

    const token = jwt.sign(
      { userId: user.id, role: user.role, name: user.name, email: user.email },
      process.env.JWT_SECRET,
      { expiresIn: '12h' }
    );

    res.json({ status: 'success', token, user: { id: user.id, name: user.name, email: user.email, role: user.role } });
  } catch (e) {
    res.status(500).json({ status: 'error', message: e.message });
  }
});

// --------- Attendance Logs ---------

// User check-in (authenticated)
app.post('/api/checkin', authenticateToken, async (req, res) => {
  try {
    const { latitude, longitude, asset, notes } = req.body;
    const userId = req.user.userId;
    const result = await pool.query(
      `INSERT INTO attendance_logs 
       (user_id, checkin_time, latitude, longitude, asset, notes)
       VALUES ($1, NOW(), $2, $3, $4, $5) RETURNING *`,
      [userId, latitude || null, longitude || null, asset || null, notes || null]
    );
    res.json({ status: 'success', checkin: result.rows[0] });
  } catch (err) {
    res.status(500).json({ status: 'error', message: err.message });
  }
});

// User check-out (authenticated)
app.post('/api/checkout', authenticateToken, async (req, res) => {
  try {
    const { logId } = req.body;
    if (!logId) return res.status(400).json({ status: 'error', message: 'logId required' });
    const result = await pool.query(
      'UPDATE attendance_logs SET checkout_time = NOW() WHERE id = $1 RETURNING *',
      [logId]
    );
    if (result.rows.length === 0)
      return res.status(404).json({ status: 'error', message: 'Log not found' });
    res.json({ status: 'success', checkout: result.rows[0] });
  } catch (err) {
    res.status(500).json({ status: 'error', message: err.message });
  }
});

// Get today's attendance logs (admin only)
app.get('/api/attendance/today', authenticateToken, authorizeAdmin, async (req, res) => {
  try {
    const logs = await pool.query(`
      SELECT al.*, u.name FROM attendance_logs al
      JOIN users u ON al.user_id = u.id
      WHERE DATE(al.checkin_time) = CURRENT_DATE
      ORDER BY al.checkin_time DESC
    `);
    res.json({ status: 'success', logs: logs.rows });
  } catch (err) {
    res.status(500).json({ status: 'error', message: err.message });
  }
});

// --------- Site Photo & Punch List with GCS ---------

// Upload photo to GCS + generate punch list (authenticated)
app.post('/api/upload-photo', authenticateToken, upload.single('photo'), async (req, res) => {
  try {
    const { siteName, notes, phase } = req.body;
    const userId = req.user.userId;
    const file = req.file;

    if (!file) return res.status(400).json({ status: 'error', message: 'File missing' });
    if (!siteName) return res.status(400).json({ status: 'error', message: 'siteName required' });

    const gcsFileName = `photos/${Date.now()}_${file.originalname}`;
    const gcsFile = bucket.file(gcsFileName);

    const stream = gcsFile.createWriteStream({
      metadata: { contentType: file.mimetype },
    });

    stream.on('error', (err) => {
      return res.status(500).json({ status: 'error', message: err.message });
    });

    stream.on('finish', async () => {
      const publicUrl = `https://storage.googleapis.com/${process.env.GCS_BUCKET}/${gcsFileName}`;

      const photoInsert = await pool.query(
        `INSERT INTO site_photos (user_id, file_path, site_name, notes, phase)
         VALUES ($1, $2, $3, $4, $5) RETURNING *`,
        [userId, publicUrl, siteName, notes || null, phase || null]
      );

      // Mock punch list generation (replace with AI later)
      const punchItems = ['Clean up debris', 'Fix wall defect'];
      for (const item of punchItems) {
        await pool.query('INSERT INTO punch_lists (site_photo_id, item) VALUES ($1, $2)', [
          photoInsert.rows[0].id,
          item,
        ]);
      }

      res.json({ status: 'success', photo: photoInsert.rows[0], punchList: punchItems });
    });

    stream.end(file.buffer);
  } catch (e) {
    res.status(500).json({ status: 'error', message: e.message });
  }
});

// Get all site photos with punch lists (admin only)
app.get('/api/site-photos', authenticateToken, authorizeAdmin, async (req, res) => {
  try {
    const photos = await pool.query(`
      SELECT sp.*, u.name AS user_name
      FROM site_photos sp
      JOIN users u ON sp.user_id = u.id
      ORDER BY sp.uploaded_at DESC
    `);

    for (const photo of photos.rows) {
      const punchListRes = await pool.query(
        'SELECT id, item, resolved FROM punch_lists WHERE site_photo_id = $1 ORDER BY id',
        [photo.id]
      );
      photo.punchList = punchListRes.rows;
    }

    res.json({ status: 'success', photos: photos.rows });
  } catch (e) {
    res.status(500).json({ status: 'error', message: e.message });
  }
});

// Mark a punch list item as resolved (admin only)
app.patch('/api/punch-list/:id', authenticateToken, authorizeAdmin, async (req, res) => {
  try {
    const punchId = req.params.id;
    const result = await pool.query(
      'UPDATE punch_lists SET resolved = TRUE WHERE id = $1 RETURNING *',
      [punchId]
    );
    if (result.rows.length === 0)
      return res.status(404).json({ status: 'error', message: 'Punch list item not found' });
    res.json({ status: 'success', punchItem: result.rows[0] });
  } catch (e) {
    res.status(500).json({ status: 'error', message: e.message });
  }
});

// --------- Weekly Report with PDF ---------

app.get('/api/reports/weekly', authenticateToken, authorizeAdmin, async (req, res) => {
  try {
    // Fetch attendance logs
    const attendance = await pool.query(`
      SELECT u.name, al.checkin_time, al.checkout_time
      FROM attendance_logs al
      JOIN users u ON al.user_id = u.id
      WHERE al.checkin_time >= NOW() - INTERVAL '7 days'
      ORDER BY al.checkin_time DESC
    `);

    // Fetch site photos with punch lists
    const photos = await pool.query(`
      SELECT sp.*, u.name AS user_name
      FROM site_photos sp
      JOIN users u ON sp.user_id = u.id
      WHERE sp.uploaded_at >= NOW() - INTERVAL '7 days'
      ORDER BY sp.uploaded_at DESC
    `);

    for (const photo of photos.rows) {
      const punchListRes = await pool.query(
        'SELECT id, item, resolved FROM punch_lists WHERE site_photo_id = $1 ORDER BY id',
        [photo.id]
      );
      photo.punchList = punchListRes.rows;
    }

    // Generate PDF
    const doc = new PDFDocument();
    res.setHeader('Content-Disposition', 'attachment; filename=weekly_report.pdf');
    res.setHeader('Content-Type', 'application/pdf');
    doc.pipe(res);

    // PDF Content
    doc.fontSize(20).text('BuildCycle+ Weekly Report', { align: 'center' });
    doc.moveDown();

    // Attendance Section
    doc.fontSize(16).text('Attendance Logs:');
    doc.moveDown(0.5);
    if (attendance.rows.length === 0) {
      doc.fontSize(12).text('No attendance logs for the past week.');
    } else {
      attendance.rows.forEach((row) => {
        const checkout = row.checkout_time ? row.checkout_time.toISOString() : 'Present';
        doc.fontSize(12).text(`${row.name}: ${row.checkin_time.toISOString()} - ${checkout}`);
      });
    }

    // Photos and Punch Lists Section
    doc.moveDown();
    doc.fontSize(16).text('Site Photos and Punch Lists:');
    doc.moveDown(0.5);
    if (photos.rows.length === 0) {
      doc.fontSize(12).text('No site photos for the past week.');
    } else {
      photos.rows.forEach((photo) => {
        doc.fontSize(12).text(`Site: ${photo.site_name} (Uploaded by ${photo.user_name})`);
        doc.text(`Photo URL: ${photo.file_path}`);
        if (photo.notes) doc.text(`Notes: ${photo.notes}`);
        if (photo.phase) doc.text(`Phase: ${photo.phase}`);
        doc.text('Punch List:');
        if (photo.punchList.length === 0) {
          doc.text('  - No punch list items.');
        } else {
          photo.punchList.forEach((item) => {
            doc.text(`  - ${item.item} (Resolved: ${item.resolved})`);
          });
        }
        doc.moveDown(0.5);
      });
    }

    doc.end();
  } catch (err) {
    res.status(500).json({ status: 'error', message: err.message });
  }
});

// --------- Dashboard KPIs ---------

app.get('/api/dashboard', authenticateToken, async (req, res) => {
  try {
    const todayCount = await pool.query(`SELECT COUNT(*) FROM attendance_logs WHERE DATE(checkin_time) = CURRENT_DATE`);
    const ongoingCount = await pool.query(`SELECT COUNT(*) FROM attendance_logs WHERE checkout_time IS NULL`);
    const openPunchesCount = await pool.query(`SELECT COUNT(*) FROM punch_lists WHERE resolved = FALSE`);
    const photosCount = await pool.query(`SELECT COUNT(*) FROM site_photos`);
    const phaseKPIs = await pool.query(`SELECT phase, COUNT(*) AS uploads FROM site_photos GROUP BY phase`);

    const resources = {
      labour: parseInt(todayCount.rows[0].count),
      material: 7, // Static for now
      machinery: 3, // Static for now
    };

    res.json({
      activeToday: parseInt(todayCount.rows[0].count),
      currentlyOnSite: parseInt(ongoingCount.rows[0].count),
      openPunches: parseInt(openPunchesCount.rows[0].count),
      progressPhotos: parseInt(photosCount.rows[0].count),
      resources,
      phaseKPIs: phaseKPIs.rows,
    });
  } catch (e) {
    res.status(500).json({ status: 'error', message: e.message });
  }
});

// --------- Materials Endpoints ---------

// Add a material entry (Protected, any logged-in user)
app.post('/api/materials', authenticateToken, async (req, res) => {
  const { name, unit, batch_no, delivered_at, used_at, quantity, phase, vendor, cost_per_unit } = req.body;
  const userId = req.user.userId;
  try {
    const result = await pool.query(
      `INSERT INTO materials (name, unit, batch_no, delivered_at, used_at, quantity, phase, vendor, cost_per_unit, user_id)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING *`,
      [name, unit, batch_no, delivered_at, used_at, quantity, phase, vendor, cost_per_unit, userId]
    );
    res.json({ status: 'success', material: result.rows[0] });
  } catch (err) {
    res.status(500).json({ status: 'error', message: err.message });
  }
});

// View all materials (Admin only)
app.get('/api/materials', authenticateToken, authorizeAdmin, async (req, res) => {
  try {
    const result = await pool.query('SELECT * FROM materials ORDER BY delivered_at DESC');
    res.json({ status: 'success', materials: result.rows });
  } catch (err) {
    res.status(500).json({ status: 'error', message: err.message });
  }
});

// --------- Delay Events Endpoints ---------

// Log a delay/cost event (any logged-in user)
app.post('/api/delays', authenticateToken, async (req, res) => {
  const { site_name, reason, delay_days, cost_impact, phase } = req.body;
  const reporter_id = req.user.userId;
  try {
    const result = await pool.query(
      `INSERT INTO delay_events (site_name, reason, delay_days, cost_impact, phase, reporter_id)
       VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`,
      [site_name, reason, delay_days, cost_impact, phase, reporter_id]
    );
    res.json({ status: 'success', event: result.rows[0] });
  } catch (err) {
    res.status(500).json({ status: 'error', message: err.message });
  }
});

// List all delay/cost events for dashboard (admin only)
app.get('/api/delays', authenticateToken, authorizeAdmin, async (req, res) => {
  try {
    const result = await pool.query('SELECT * FROM delay_events ORDER BY created_at DESC');
    res.json({ status: 'success', events: result.rows });
  } catch (err) {
    res.status(500).json({ status: 'error', message: err.message });
  }
});

// --------- Safety Incidents Endpoints ---------

// POST /api/safety - Report a safety incident (authenticated users)
app.post('/api/safety', authenticateToken, async (req, res) => {
  try {
    const { site_name, description } = req.body;
    if (!site_name || !description) {
      return res.status(400).json({ status: 'error', message: 'Site name and description are required.' });
    }
    const user_id = req.user.userId;

    const result = await pool.query(
      `INSERT INTO safety_incidents (user_id, site_name, description)
       VALUES ($1, $2, $3) RETURNING *`,
      [user_id, site_name, description]
    );

    res.json({ status: 'success', incident: result.rows[0] });
  } catch (err) {
    res.status(500).json({ status: 'error', message: err.message });
  }
});

// GET /api/safety - List all safety incidents (admin only)
app.get('/api/safety', authenticateToken, authorizeAdmin, async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT si.id, si.site_name, si.happened_at, si.description, u.name as reporter_name
       FROM safety_incidents si
       JOIN users u ON si.user_id = u.id
       ORDER BY si.happened_at DESC`
    );
    res.json({ status: 'success', incidents: result.rows });
  } catch (err) {
    res.status(500).json({ status: 'error', message: err.message });
  }
});

// --------- Vendor Endpoints ---------

// Add a vendor (admin only)
app.post('/api/vendors', authenticateToken, authorizeAdmin, async (req, res) => {
  const { name, contact_info, documents } = req.body;
  try {
    const result = await pool.query(
      `INSERT INTO vendors (name, contact_info, documents) VALUES ($1, $2, $3) RETURNING *`,
      [name, contact_info, documents || {}]
    );
    res.json({ status: 'success', vendor: result.rows[0] });
  } catch (err) {
    res.status(500).json({ status: 'error', message: err.message });
  }
});

// List vendors (admin + users)
app.get('/api/vendors', authenticateToken, async (req, res) => {
  try {
    const result = await pool.query(`SELECT * FROM vendors ORDER BY created_at DESC`);
    res.json({ status: 'success', vendors: result.rows });
  } catch (err) {
    res.status(500).json({ status: 'error', message: err.message });
  }
});

// Submit/upload a vendor bill (admin only)
app.post('/api/vendor-bills', authenticateToken, authorizeAdmin, async (req, res) => {
  const { vendor_id, description, amount, due_date, doc_url } = req.body;
  const uploaded_by = req.user.userId;
  try {
    const result = await pool.query(
      `INSERT INTO vendor_bills (vendor_id, description, amount, due_date, doc_url, uploaded_by)
       VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`,
      [vendor_id, description, amount, due_date, doc_url, uploaded_by]
    );
    res.json({ status: 'success', bill: result.rows[0] });
  } catch (err) {
    res.status(500).json({ status: 'error', message: err.message });
  }
});

// List bills (with vendor info, for admin)
app.get('/api/vendor-bills', authenticateToken, authorizeAdmin, async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT vb.*, v.name as vendor_name FROM vendor_bills vb
       JOIN vendors v ON vb.vendor_id = v.id
       ORDER BY vb.uploaded_at DESC`
    );
    res.json({ status: 'success', bills: result.rows });
  } catch (err) {
    res.status(500).json({ status: 'error', message: err.message });
  }
});

// Update bill status (e.g. MARK as 'paid')
app.patch('/api/vendor-bills/:id', authenticateToken, authorizeAdmin, async (req, res) => {
  const { id } = req.params;
  const { status } = req.body;
  try {
    const result = await pool.query(
      `UPDATE vendor_bills SET status = $1 WHERE id = $2 RETURNING *`,
      [status, id]
    );
    if (result.rows.length === 0)
      return res.status(404).json({ status: 'error', message: 'Bill not found' });
    res.json({ status: 'success', bill: result.rows[0] });
  } catch (err) {
    res.status(500).json({ status: 'error', message: err.message });
  }
});

// --------- Anomaly Detection Endpoint ---------

// GET /api/anomalies - Get current anomaly reports and recommendations (admin only)
app.get('/api/anomalies', authenticateToken, authorizeAdmin, async (req, res) => {
  try {
    const anomalies = await detectAnomalies();
    const recommendations = anomalies.map(a => {
      switch (a.type) {
        case 'Long Work Hours':
          return 'Consider reviewing worker schedules to prevent burnout.';
        case 'Duplicate Vendor Bills':
          return 'Verify vendor bills and audit payment process.';
        case 'Material Usage Spike':
          return 'Investigate possible material wastage or theft.';
        default:
          return 'Review issue for possible actions.';
      }
    });

    res.json({ status: 'success', anomalies, recommendations });
  } catch (err) {
    res.status(500).json({ status: 'error', message: err.message });
  }
});

// --------- Start Server -----------
const PORT = process.env.PORT || 8080;
app.listen(PORT, () => {
  console.log(`BuildCycle+ backend listening on port ${PORT}`);
});