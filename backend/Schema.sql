-- Schema for BuildCycle+ application
-- Includes all tables for the backend and the new uploaded_files table

-- Users table
CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT UNIQUE NOT NULL,
  password TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'user'
);

-- Attendance logs table
CREATE TABLE IF NOT EXISTS attendance_logs (
  id SERIAL PRIMARY KEY,
  user_id INTEGER REFERENCES users(id),
  checkin_time TIMESTAMP NOT NULL,
  checkout_time TIMESTAMP,
  latitude DOUBLE PRECISION,
  longitude DOUBLE PRECISION,
  asset TEXT,
  notes TEXT
);

-- Site photos table
CREATE TABLE IF NOT EXISTS site_photos (
  id SERIAL PRIMARY KEY,
  user_id INTEGER REFERENCES users(id),
  file_path TEXT NOT NULL,
  site_name TEXT NOT NULL,
  notes TEXT,
  phase TEXT,
  uploaded_at TIMESTAMP DEFAULT NOW()
);

-- Punch lists table
CREATE TABLE IF NOT EXISTS punch_lists (
  id SERIAL PRIMARY KEY,
  site_photo_id INTEGER REFERENCES site_photos(id),
  item TEXT NOT NULL,
  resolved BOOLEAN DEFAULT FALSE
);

-- Materials table
CREATE TABLE IF NOT EXISTS materials (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  unit TEXT NOT NULL,
  batch_no TEXT,
  delivered_at TIMESTAMP NOT NULL,
  used_at TIMESTAMP,
  quantity INTEGER NOT NULL,
  phase TEXT,
  vendor TEXT,
  cost_per_unit DECIMAL,
  user_id INTEGER REFERENCES users(id)
);

-- Delay events table
CREATE TABLE IF NOT EXISTS delay_events (
  id SERIAL PRIMARY KEY,
  site_name TEXT NOT NULL,
  reason TEXT NOT NULL,
  delay_days INTEGER NOT NULL,
  cost_impact DECIMAL,
  phase TEXT,
  reporter_id INTEGER REFERENCES users(id),
  created_at TIMESTAMP DEFAULT NOW()
);

-- Vendors table
CREATE TABLE IF NOT EXISTS vendors (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  contact_info TEXT NOT NULL,
  documents JSONB,
  created_at TIMESTAMP DEFAULT NOW()
);

-- Vendor bills table
CREATE TABLE IF NOT EXISTS vendor_bills (
  id SERIAL PRIMARY KEY,
  vendor_id INTEGER REFERENCES vendors(id),
  description TEXT NOT NULL,
  amount DECIMAL NOT NULL,
  due_date DATE,
  doc_url TEXT,
  uploaded_by INTEGER REFERENCES users(id),
  status TEXT DEFAULT 'pending',
  uploaded_at TIMESTAMP DEFAULT NOW()
);

-- Safety incidents table
CREATE TABLE IF NOT EXISTS safety_incidents (
  id SERIAL PRIMARY KEY,
  user_id INTEGER REFERENCES users(id),
  site_name TEXT NOT NULL,
  description TEXT NOT NULL,
  happened_at TIMESTAMP DEFAULT NOW()
);

-- Uploaded files table
CREATE TABLE IF NOT EXISTS uploaded_files (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id),
  file_name VARCHAR(255) NOT NULL,
  file_type VARCHAR(50),
  file_url TEXT NOT NULL,
  file_size_bytes BIGINT,
  upload_time TIMESTAMPTZ DEFAULT NOW(),
  file_description TEXT,
  upload_category VARCHAR(50),
  associated_entity_id INTEGER,
  associated_entity_type VARCHAR(50),
  is_active BOOLEAN DEFAULT TRUE
);

-- Insert sample data for testing
INSERT INTO users (name, email, password, role) VALUES
  ('Admin User', 'admin@example.com', '$2b$10$your_hashed_password', 'admin'),
  ('Test User', 'user@example.com', '$2b$10$your_hashed_password', 'user');

INSERT INTO vendors (name, contact_info) VALUES
  ('ABC Supplies', 'contact@abcsupplies.com, 555-1234');

INSERT INTO vendor_bills (vendor_id, description, amount, due_date, uploaded_by, status) VALUES
  (1, 'Concrete delivery', 5000.00, '2025-08-10', 1, 'pending'),
  (1, 'Concrete delivery', 5000.00, '2025-08-11', 1, 'pending');

INSERT INTO materials (name, unit, batch_no, delivered_at, quantity, user_id) VALUES
  ('Cement', 'bags', 'B123', NOW(), 1500, 1);

INSERT INTO attendance_logs (user_id, checkin_time, checkout_time) VALUES
  (1, NOW() - INTERVAL '13 hours', NOW() - INTERVAL '1 hour');

INSERT INTO safety_incidents (user_id, site_name, description) VALUES
  (1, 'Site A', 'Minor slip incident reported');

INSERT INTO uploaded_files (user_id, file_name, file_type, file_url, file_size_bytes, upload_category, associated_entity_id, associated_entity_type) VALUES
  (1, 'test-document.pdf', 'application/pdf', 'https://storage.googleapis.com/constrops-photos/test-document.pdf', 102400, 'vendor-docs', 1, 'vendor');