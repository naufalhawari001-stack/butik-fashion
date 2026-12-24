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
