-- Тыйын эңмей — PostgreSQL схемасы (сервер аны өзү автоматтык түрдө түзөт)
CREATE TABLE IF NOT EXISTS questions (
  id SERIAL PRIMARY KEY,
  topic TEXT NOT NULL,
  text TEXT NOT NULL,
  options JSONB NOT NULL,
  correct INT NOT NULL DEFAULT 0,
  custom BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS questions_topic_idx ON questions(topic);
CREATE TABLE IF NOT EXISTS races (
  id SERIAL PRIMARY KEY,
  code TEXT,
  class_name TEXT,
  topics TEXT,
  question_count INT,
  players INT,
  winner_name TEXT,
  winner_class TEXT,
  winner_horse TEXT,
  finished_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS race_results (
  id SERIAL PRIMARY KEY,
  race_id INT REFERENCES races(id) ON DELETE CASCADE,
  place INT,
  name TEXT,
  class_name TEXT,
  horse TEXT,
  correct INT,
  answered INT,
  total INT
);
CREATE INDEX IF NOT EXISTS race_results_race_idx ON race_results(race_id);
CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT);
