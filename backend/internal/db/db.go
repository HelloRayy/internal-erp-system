package db

import (
	"database/sql"
	"fmt"
	"os"
	"path/filepath"

	_ "modernc.org/sqlite"
)

func Open(dbPath string) (*sql.DB, error) {
	dir := filepath.Dir(dbPath)
	if err := os.MkdirAll(dir, 0o755); err != nil {
		return nil, fmt.Errorf("create db dir: %w", err)
	}

	dsn := fmt.Sprintf("file:%s?_pragma=foreign_keys(1)&_pragma=journal_mode(WAL)&_pragma=busy_timeout(5000)", dbPath)
	conn, err := sql.Open("sqlite", dsn)
	if err != nil {
		return nil, fmt.Errorf("open sqlite: %w", err)
	}

	conn.SetMaxOpenConns(1)
	if err := conn.Ping(); err != nil {
		_ = conn.Close()
		return nil, fmt.Errorf("ping sqlite: %w", err)
	}

	if err := migrate(conn); err != nil {
		_ = conn.Close()
		return nil, fmt.Errorf("migrate sqlite: %w", err)
	}

	return conn, nil
}

func migrate(conn *sql.DB) error {
	schema := `
CREATE TABLE IF NOT EXISTS users (
	id INTEGER PRIMARY KEY AUTOINCREMENT,
	name TEXT NOT NULL,
	email TEXT NOT NULL UNIQUE,
	password_hash TEXT NOT NULL,
	role TEXT NOT NULL DEFAULT 'employee',
	created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS projects (
	id INTEGER PRIMARY KEY AUTOINCREMENT,
	code TEXT NOT NULL UNIQUE,
	name TEXT NOT NULL,
	description TEXT NOT NULL DEFAULT '',
	repo_path TEXT NOT NULL DEFAULT '',
	hourly_rate REAL NOT NULL DEFAULT 0,
	currency TEXT NOT NULL DEFAULT 'IDR',
	color TEXT NOT NULL DEFAULT '#64748b',
	status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'paused', 'archived')),
	created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
	updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS schedules (
	id INTEGER PRIMARY KEY AUTOINCREMENT,
	project_id INTEGER NOT NULL,
	title TEXT NOT NULL,
	standup_note TEXT NOT NULL DEFAULT '',
	scheduled_date TEXT NOT NULL,
	target_minutes INTEGER NOT NULL DEFAULT 60,
	status TEXT NOT NULL DEFAULT 'planned' CHECK (status IN ('planned', 'in_progress', 'done', 'skipped')),
	created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
	updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
	FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS work_sessions (
	id INTEGER PRIMARY KEY AUTOINCREMENT,
	user_id INTEGER NOT NULL,
	project_id INTEGER NOT NULL,
	schedule_id INTEGER,
	hourly_rate_snapshot REAL NOT NULL,
	started_at DATETIME NOT NULL,
	last_activity_at DATETIME NOT NULL,
	ended_at DATETIME,
	end_reason TEXT CHECK (end_reason IN ('manual', 'auto_idle')),
	active_seconds INTEGER NOT NULL DEFAULT 0,
	earned_amount REAL NOT NULL DEFAULT 0,
	closing_note TEXT NOT NULL DEFAULT '',
	FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
	FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
	FOREIGN KEY (schedule_id) REFERENCES schedules(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS activity_logs (
	id INTEGER PRIMARY KEY AUTOINCREMENT,
	session_id INTEGER NOT NULL,
	recorded_at DATETIME NOT NULL,
	keystroke_count INTEGER NOT NULL DEFAULT 0,
	mouse_clicks_count INTEGER NOT NULL DEFAULT 0,
	file_changes_count INTEGER NOT NULL DEFAULT 0,
	git_commits_count INTEGER NOT NULL DEFAULT 0,
	summary TEXT NOT NULL DEFAULT '',
	FOREIGN KEY (session_id) REFERENCES work_sessions(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS milestone_bonuses (
	id INTEGER PRIMARY KEY AUTOINCREMENT,
	project_id INTEGER NOT NULL,
	title TEXT NOT NULL,
	amount REAL NOT NULL,
	currency TEXT NOT NULL DEFAULT 'IDR',
	awarded_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
	note TEXT NOT NULL DEFAULT '',
	FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
);
`
	if _, err := conn.Exec(schema); err != nil {
		return err
	}
	// Idempotent migrations for existing databases.
	_, _ = conn.Exec(`ALTER TABLE activity_logs ADD COLUMN mouse_clicks_count INTEGER NOT NULL DEFAULT 0`)
	_, _ = conn.Exec(`ALTER TABLE projects ADD COLUMN budget_hours REAL NOT NULL DEFAULT 0`)
	_, _ = conn.Exec(`ALTER TABLE projects ADD COLUMN brief_doc TEXT NOT NULL DEFAULT ''`)
	_, _ = conn.Exec(`ALTER TABLE projects ADD COLUMN priority TEXT NOT NULL DEFAULT 'normal'`)
	_, _ = conn.Exec(`ALTER TABLE projects ADD COLUMN due_date TEXT NOT NULL DEFAULT ''`)
	_, _ = conn.Exec(`ALTER TABLE projects ADD COLUMN in_scope TEXT NOT NULL DEFAULT ''`)
	_, _ = conn.Exec(`ALTER TABLE projects ADD COLUMN out_of_scope TEXT NOT NULL DEFAULT ''`)
	_, _ = conn.Exec(`ALTER TABLE projects ADD COLUMN dod_items TEXT NOT NULL DEFAULT ''`)
	_, _ = conn.Exec(`ALTER TABLE projects ADD COLUMN resource_links TEXT NOT NULL DEFAULT ''`)
	_, _ = conn.Exec(`ALTER TABLE schedules ADD COLUMN tag TEXT NOT NULL DEFAULT 'feature'`)
	_, _ = conn.Exec(`ALTER TABLE work_sessions ADD COLUMN agy_start_5h REAL NOT NULL DEFAULT -1`)
	_, _ = conn.Exec(`ALTER TABLE work_sessions ADD COLUMN agy_start_weekly REAL NOT NULL DEFAULT -1`)
	_, _ = conn.Exec(`ALTER TABLE work_sessions ADD COLUMN agy_end_5h REAL NOT NULL DEFAULT -1`)
	_, _ = conn.Exec(`ALTER TABLE work_sessions ADD COLUMN agy_end_weekly REAL NOT NULL DEFAULT -1`)
	_, _ = conn.Exec(`ALTER TABLE projects ADD COLUMN client_id INTEGER REFERENCES clients(id) ON DELETE SET NULL`)
	_, _ = conn.Exec(`ALTER TABLE projects ADD COLUMN contract_type TEXT NOT NULL DEFAULT 'hourly'`)
	_, _ = conn.Exec(`ALTER TABLE projects ADD COLUMN fixed_price REAL NOT NULL DEFAULT 0`)
	_, _ = conn.Exec(`ALTER TABLE projects ADD COLUMN retainer_monthly_hours REAL NOT NULL DEFAULT 0`)
	_, _ = conn.Exec(`ALTER TABLE projects ADD COLUMN retainer_monthly_fee REAL NOT NULL DEFAULT 0`)
	_, _ = conn.Exec(`ALTER TABLE work_sessions ADD COLUMN is_manual INTEGER NOT NULL DEFAULT 0`)
	_, _ = conn.Exec(`
CREATE TABLE IF NOT EXISTS clients (
	id INTEGER PRIMARY KEY AUTOINCREMENT,
	name TEXT NOT NULL,
	company TEXT NOT NULL DEFAULT '',
	email TEXT NOT NULL DEFAULT '',
	phone TEXT NOT NULL DEFAULT '',
	payment_terms_days INTEGER NOT NULL DEFAULT 14,
	notes TEXT NOT NULL DEFAULT '',
	status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive')),
	created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
	updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS project_expenses (
	id INTEGER PRIMARY KEY AUTOINCREMENT,
	project_id INTEGER NOT NULL,
	title TEXT NOT NULL,
	amount REAL NOT NULL,
	currency TEXT NOT NULL DEFAULT 'IDR',
	incurred_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
	note TEXT NOT NULL DEFAULT '',
	FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS project_invoices (
	id INTEGER PRIMARY KEY AUTOINCREMENT,
	project_id INTEGER NOT NULL,
	label TEXT NOT NULL,
	period_from TEXT NOT NULL DEFAULT '',
	period_to TEXT NOT NULL DEFAULT '',
	total_amount REAL NOT NULL,
	currency TEXT NOT NULL DEFAULT 'IDR',
	status TEXT NOT NULL DEFAULT 'unpaid' CHECK (status IN ('unpaid', 'paid', 'locked')),
	created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
	FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
);
`)
	return nil
}
