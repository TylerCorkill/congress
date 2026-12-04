package server

import (
	"path/filepath"
	"testing"
)

func TestEnvBase(t *testing.T) {
	t.Setenv("X_BASE", "")
	if got := envBase("X_BASE", "https://api.congress.gov/v3"); got != "https://api.congress.gov/v3" {
		t.Errorf("unset: got %q", got)
	}
	t.Setenv("X_BASE", " http://localhost:4010/v3/ ")
	if got := envBase("X_BASE", "https://api.congress.gov/v3"); got != "http://localhost:4010/v3" {
		t.Errorf("set: got %q", got)
	}
}

func TestDefaultUpstreams(t *testing.T) {
	// The test binary runs without CONGRESS_API_BASE/SENATE_BASE (unless the caller sets them).
	if apiBase != defaultAPIBase && envBase("CONGRESS_API_BASE", "") == "" {
		t.Errorf("apiBase = %q", apiBase)
	}
	if senateBase != defaultSenateBase && envBase("SENATE_BASE", "") == "" {
		t.Errorf("senateBase = %q", senateBase)
	}
}

func TestCacheDirFor(t *testing.T) {
	real := filepath.Join(".next", "cache", "congress-api")
	if got := cacheDirFor(defaultAPIBase, defaultSenateBase); got != real {
		t.Errorf("defaults: got %q", got)
	}
	a := cacheDirFor("http://localhost:4010/v3", "http://localhost:4010")
	b := cacheDirFor("http://localhost:4011/v3", "http://localhost:4011")
	if a == real || b == real || a == b {
		t.Errorf("fixture dirs %q, %q must differ from each other and from %q", a, b, real)
	}
}
