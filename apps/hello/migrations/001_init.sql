CREATE TABLE hello_waves (
  id INTEGER PRIMARY KEY,
  login TEXT NOT NULL,
  at TEXT NOT NULL DEFAULT (datetime('now'))
);
