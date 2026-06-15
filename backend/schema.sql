CREATE TABLE livestock_batches (
  id VARCHAR(32) PRIMARY KEY,
  name VARCHAR(80) NOT NULL,
  type VARCHAR(32) NOT NULL,
  supplier VARCHAR(120),
  arrival_date DATE NOT NULL,
  quarantine_days INTEGER NOT NULL DEFAULT 7,
  quantity_in INTEGER NOT NULL CHECK (quantity_in >= 0),
  dead_count INTEGER NOT NULL DEFAULT 0 CHECK (dead_count >= 0),
  sold_count INTEGER NOT NULL DEFAULT 0 CHECK (sold_count >= 0),
  unit_cost DECIMAL(10,2) NOT NULL DEFAULT 0,
  sale_price DECIMAL(10,2) NOT NULL DEFAULT 0,
  tank_no VARCHAR(40),
  status VARCHAR(24) NOT NULL CHECK (status IN ('quarantine', 'released', 'treatment', 'dead')),
  notes TEXT,
  created_at TIMESTAMP NOT NULL,
  updated_at TIMESTAMP NOT NULL,
  early_released BOOLEAN DEFAULT FALSE,
  early_released_at TIMESTAMP,
  early_release_note TEXT,
  CHECK (dead_count + sold_count <= quantity_in)
);

CREATE INDEX idx_livestock_batches_status ON livestock_batches(status);
CREATE INDEX idx_livestock_batches_arrival_date ON livestock_batches(arrival_date);

CREATE TABLE quarantine_checks (
  id VARCHAR(32) PRIMARY KEY,
  batch_id VARCHAR(32) NOT NULL REFERENCES livestock_batches(id),
  check_date DATE NOT NULL,
  status VARCHAR(24) NOT NULL CHECK (status IN ('quarantine', 'released', 'treatment', 'dead')),
  temperature DECIMAL(5,2),
  ph DECIMAL(4,2),
  ammonia DECIMAL(6,3),
  deaths INTEGER NOT NULL DEFAULT 0 CHECK (deaths >= 0),
  action TEXT,
  note TEXT,
  created_at TIMESTAMP NOT NULL,
  early_release BOOLEAN DEFAULT FALSE,
  early_release_days INTEGER
);

CREATE INDEX idx_quarantine_checks_batch_id ON quarantine_checks(batch_id);
CREATE INDEX idx_quarantine_checks_check_date ON quarantine_checks(check_date);

CREATE TABLE sales (
  id VARCHAR(32) PRIMARY KEY,
  customer_name VARCHAR(80) NOT NULL DEFAULT '散客',
  sold_at TIMESTAMP NOT NULL,
  total DECIMAL(10,2) NOT NULL DEFAULT 0,
  note TEXT,
  created_at TIMESTAMP NOT NULL
);

CREATE TABLE sale_items (
  id INTEGER PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
  sale_id VARCHAR(32) NOT NULL REFERENCES sales(id),
  batch_id VARCHAR(32) NOT NULL REFERENCES livestock_batches(id),
  batch_name VARCHAR(80) NOT NULL,
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  unit_price DECIMAL(10,2) NOT NULL DEFAULT 0,
  subtotal DECIMAL(10,2) NOT NULL DEFAULT 0
);

CREATE INDEX idx_sale_items_sale_id ON sale_items(sale_id);
CREATE INDEX idx_sale_items_batch_id ON sale_items(batch_id);

INSERT INTO livestock_batches (
  id, name, type, supplier, arrival_date, quarantine_days, quantity_in,
  dead_count, sold_count, unit_cost, sale_price, tank_no, status, notes,
  created_at, updated_at, early_released, early_released_at, early_release_note
) VALUES
('BAT-20260614-001', '红绿灯', 'tropical_fish', '城南批发水族', '2026-06-14', 7, 120, 3, 0, 1.20, 4.00, 'A-03', 'quarantine', '入缸后先停食观察。', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP, FALSE, NULL, NULL),
('BAT-20260612-001', '黄金米虾', 'shrimp', '本地玩家寄售', '2026-06-12', 2, 80, 2, 12, 2.50, 8.00, 'B-01', 'released', '', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP, FALSE, NULL, NULL);

INSERT INTO quarantine_checks (
  id, batch_id, check_date, status, temperature, ph, ammonia, deaths, action, note, created_at
) VALUES
('CHK-20260614-001', 'BAT-20260614-001', '2026-06-14', 'quarantine', 25.50, 6.80, 0, 3, '换水三分之一，继续观察', '运输应激，有少量死亡。', CURRENT_TIMESTAMP);
