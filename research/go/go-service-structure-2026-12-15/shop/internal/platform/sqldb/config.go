package sqldb

import (
	"database/sql"

	"example.com/shop/internal/platform/env"
)

// Config is what the database pool needs. Variables: DATABASE_URL (it
// carries the password, so it is a Secret), DATABASE_MAX_OPEN_CONNS.
type Config struct {
	URL          env.Secret
	MaxOpenConns int
}

// LoadConfig reads the group; r already carries the owner's prefix.
func LoadConfig(r *env.Reader) Config {
	c := Config{URL: r.Secret("URL"), MaxOpenConns: r.Int("MAX_OPEN_CONNS", 10)}
	if c.MaxOpenConns < 1 {
		r.Errorf("MAX_OPEN_CONNS", "must be at least 1, got %d", c.MaxOpenConns)
	}
	return c
}

// Open returns a pool for the driver named "postgres"; the main package
// imports the driver.
func Open(c Config) (*sql.DB, error) {
	db, err := sql.Open("postgres", c.URL.Reveal())
	if err != nil {
		return nil, err
	}
	db.SetMaxOpenConns(c.MaxOpenConns)
	return db, nil
}
