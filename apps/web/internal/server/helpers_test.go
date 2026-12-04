package server

import (
	"bytes"
	"encoding/json"
	"io"
	"log"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"sort"
	"sync"
	"testing"
	"time"
)

func TestMain(m *testing.M) {
	log.SetOutput(io.Discard) // the handlers log errors and rate limits; tests check them where it matters
	os.Exit(m.Run())
}

// fakeClock is a settable clock for now.
type fakeClock struct {
	mu sync.Mutex
	t  time.Time
}

func (c *fakeClock) Now() time.Time {
	c.mu.Lock()
	defer c.mu.Unlock()
	return c.t
}

func (c *fakeClock) Add(d time.Duration) {
	c.mu.Lock()
	c.t = c.t.Add(d)
	c.mu.Unlock()
}

// isolate gives a test its own cache directory, a fake clock, the default limits
// from a clean environment, and empty rate-limit, stats and fingerprint state; it
// restores the package's globals afterwards.
func isolate(t *testing.T) *fakeClock {
	t.Helper()
	for _, k := range []string{"API_RATE_LIMIT", "API_UPSTREAM_LIMIT", "API_UPSTREAM_LIMIT_TOTAL", "API_TRUSTED_PROXIES", "APPLE_TEAM_ID", "ANDROID_CERT_SHA256", "APP_BUNDLE_ID"} {
		t.Setenv(k, "")
	}
	t.Setenv("CONGRESS_API_KEY", "test-key")
	clock := &fakeClock{t: time.Date(2026, 3, 1, 12, 0, 0, 0, time.UTC)}
	saved := struct {
		dir, api, senate string
		now              func() time.Time
		pace             func() error
		retry            func(time.Duration)
		client           *http.Client
	}{cacheDir, apiBase, senateBase, now, pace, retryWait, client}
	cacheDir = filepath.Join(t.TempDir(), "cache")
	now = clock.Now
	pace = func() error { return nil }
	retryWait = func(time.Duration) {}
	resetLimits()
	statsMu.Lock()
	stats, statsStart = map[string]*clientCounts{}, clock.Now()
	statsMu.Unlock()
	fpMu.Lock()
	fpBuilds = map[int]*fpBuild{}
	fpMu.Unlock()
	t.Cleanup(func() {
		cacheDir, apiBase, senateBase = saved.dir, saved.api, saved.senate
		now, pace, retryWait, client = saved.now, saved.pace, saved.retry, saved.client
		resetLimits()
	})
	return clock
}

// resetLimits reloads the limits from the environment and forgets every bucket.
func resetLimits() {
	loadLimits()
	limitMu.Lock()
	visitors, totalUpstream, lastSweep = map[string]*visitorState{}, bucket{}, time.Time{}
	limitMu.Unlock()
}

// captureLog sends the log to a buffer for the rest of the test.
func captureLog(t *testing.T) *syncBuffer {
	t.Helper()
	var buf syncBuffer
	log.SetOutput(&buf)
	t.Cleanup(func() { log.SetOutput(io.Discard) })
	return &buf
}

type syncBuffer struct {
	mu  sync.Mutex
	buf bytes.Buffer
}

func (b *syncBuffer) Write(p []byte) (int, error) {
	b.mu.Lock()
	defer b.mu.Unlock()
	return b.buf.Write(p)
}

func (b *syncBuffer) String() string {
	b.mu.Lock()
	defer b.mu.Unlock()
	return b.buf.String()
}

// fixtures is the repository's recorded upstream responses (fixtures/upstream).
var fixtures = filepath.Join("..", "..", "..", "..", "fixtures", "upstream")

// keysOf is a JSON object's keys, sorted.
func keysOf(t *testing.T, raw []byte) []string {
	t.Helper()
	var m map[string]json.RawMessage
	if err := json.Unmarshal(raw, &m); err != nil {
		t.Fatalf("not a JSON object: %v: %s", err, raw)
	}
	keys := make([]string, 0, len(m))
	for k := range m {
		keys = append(keys, k)
	}
	sort.Strings(keys)
	return keys
}

// get runs a handler func the way a route does and returns the recorded response.
func get(h http.HandlerFunc, target string, header map[string]string) *httptest.ResponseRecorder {
	r := httptest.NewRequest(http.MethodGet, target, nil)
	for k, v := range header {
		r.Header.Set(k, v)
	}
	w := httptest.NewRecorder()
	h(w, r)
	return w
}
