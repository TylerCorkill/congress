package server

import (
	"bytes"
	"log"
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"sync"
	"testing"
	"time"
)

// swap sets *p to v for the test and restores it afterwards.
func swap[T any](t *testing.T, p *T, v T) {
	t.Helper()
	old := *p
	*p = v
	t.Cleanup(func() { *p = old })
}

// logBuf captures what the package logs.
type logBuf struct {
	mu  sync.Mutex
	buf bytes.Buffer
}

func (l *logBuf) Write(p []byte) (int, error) {
	l.mu.Lock()
	defer l.mu.Unlock()
	return l.buf.Write(p)
}

func (l *logBuf) String() string {
	l.mu.Lock()
	defer l.mu.Unlock()
	return l.buf.String()
}

// setup isolates a test: its own cache dir, a test API key, no rate limits, empty
// per-process state, a quiet captured log.
func setup(t *testing.T) *logBuf {
	t.Helper()
	swap(t, &cacheDir, t.TempDir())
	t.Setenv("CONGRESS_API_KEY", "test-key")
	for _, n := range []string{"APPLE_TEAM_ID", "ANDROID_CERT_SHA256", "APP_BUNDLE_ID"} {
		t.Setenv(n, "")
	}
	swap(t, &requestLimit, limit{})
	swap(t, &upstreamLimit, limit{})
	swap(t, &totalLimit, limit{})
	swap(t, &trustedProxies, parsePrefixes(""))
	swap(t, &visitors, map[string]*visitorState{})
	swap(t, &totalUpstream, bucket{})
	swap(t, &lastSweep, time.Time{})
	swap(t, &stats, map[string]*clientCounts{})
	swap(t, &statsStart, now())
	swap(t, &fpBuilds, map[int]*fpBuild{})
	swap(t, &pace, func() {})
	swap(t, &sleep, func(time.Duration) {})
	lb := &logBuf{}
	log.SetOutput(lb)
	t.Cleanup(func() { log.SetOutput(os.Stderr) })
	return lb
}

// fakeClock replaces now with a clock the test moves by hand.
type fakeClock struct {
	mu sync.Mutex
	t  time.Time
}

func newClock(t *testing.T, at time.Time) *fakeClock {
	c := &fakeClock{t: at}
	swap(t, &now, c.now)
	return c
}

func (c *fakeClock) now() time.Time {
	c.mu.Lock()
	defer c.mu.Unlock()
	return c.t
}

func (c *fakeClock) advance(d time.Duration) {
	c.mu.Lock()
	defer c.mu.Unlock()
	c.t = c.t.Add(d)
}

// upstreamServer starts a test server and points both upstream bases at it
// (congress.gov under /v3, senate.gov at the root).
func upstreamServer(t *testing.T, h http.Handler) *httptest.Server {
	t.Helper()
	srv := httptest.NewServer(h)
	t.Cleanup(srv.Close)
	swap(t, &apiBase, srv.URL+"/v3")
	swap(t, &senateBase, srv.URL)
	return srv
}

// get runs a handler on a GET request and returns the recorded response.
func get(h func(http.ResponseWriter, *http.Request), target string, mod ...func(*http.Request)) *httptest.ResponseRecorder {
	r := httptest.NewRequest(http.MethodGet, target, nil)
	r.RemoteAddr = "203.0.113.9:1234"
	for _, m := range mod {
		m(r)
	}
	w := httptest.NewRecorder()
	h(w, r)
	return w
}

func readTestdata(t *testing.T, name string) string {
	t.Helper()
	b, err := os.ReadFile("testdata/" + name)
	if err != nil {
		t.Fatal(err)
	}
	return string(b)
}

func contains(t *testing.T, got, want string) {
	t.Helper()
	if !strings.Contains(got, want) {
		t.Errorf("%q does not contain %q", got, want)
	}
}
