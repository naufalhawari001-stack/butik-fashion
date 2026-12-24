CREATE TABLE IF NOT EXISTS storefront (id INTEGER PRIMARY KEY CHECK(id=1), data TEXT NOT NULL, revision INTEGER NOT NULL DEFAULT 1, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS media (key TEXT PRIMARY KEY, filename TEXT NOT NULL, mime TEXT NOT NULL, bytes INTEGER NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS sessions (hash TEXT PRIMARY KEY, expires INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS attempts (ip TEXT PRIMARY KEY, count INTEGER NOT NULL DEFAULT 0, until INTEGER NOT NULL);
-- Aggregate only anonymous page/device/day histograms; no individual rows.
-- Fixed 35-day ring: at most 35 * 2 * 4 rows, reused as days roll over.
CREATE TABLE IF NOT EXISTS cwv_daily (
  slot INTEGER NOT NULL CHECK(slot BETWEEN 0 AND 34),
  day INTEGER NOT NULL,
  device TEXT NOT NULL CHECK(device IN ('desktop','mobile')),
  page TEXT NOT NULL CHECK(page IN ('home','catalog','product','about')),
  visits INTEGER NOT NULL CHECK(visits >= 0),
  lcp TEXT NOT NULL CHECK(json_valid(lcp)),
  inp TEXT NOT NULL CHECK(json_valid(inp)),
  cls TEXT NOT NULL CHECK(json_valid(cls)),
  PRIMARY KEY(slot,device,page)
) WITHOUT ROWID;
