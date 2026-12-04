package server

import (
	"errors"
	"fmt"
	"net/http"
	"net/http/httptest"
	"net/netip"
	"strings"
	"testing"
	"time"
)

func TestBucket(t *testing.T) {
	t0 := time.Date(2026, 1, 1, 0, 0, 0, 0, time.UTC)
	var b bucket
	if !b.full(t0, 1, 3) {
		t.Error("a new bucket is not full")
	}
	// Starts full: three at once, then the fourth waits a second.
	for i := 0; i < 3; i++ {
		if wait, ok := b.take(t0, 1, 3); !ok || wait != 0 {
			t.Fatalf("take %d: %v %v", i, wait, ok)
		}
	}
	if wait, ok := b.take(t0, 1, 3); ok || wait != time.Second {
		t.Errorf("empty: %v %v", wait, ok)
	}
	// Refills evenly: half a second gives half a token, so half a second more to wait.
	if wait, ok := b.take(t0.Add(500*time.Millisecond), 1, 3); ok || wait != 500*time.Millisecond {
		t.Errorf("half refilled: %v %v", wait, ok)
	}
	if _, ok := b.take(t0.Add(time.Second), 1, 3); !ok {
		t.Error("refilled token not available")
	}
	if b.full(t0.Add(time.Second), 1, 3) || b.full(t0.Add(3*time.Second), 1, 3) || !b.full(t0.Add(4*time.Second), 1, 3) {
		t.Error("full() wrong")
	}
	// Never more than burst.
	b.take(t0.Add(time.Hour), 1, 3)
	if b.tokens != 2 {
		t.Errorf("tokens after a long wait: %v", b.tokens)
	}
}

func TestLimitFromEnv(t *testing.T) {
	log := captureLog(t)
	for _, c := range []struct {
		env   string
		burst float64
	}{
		{"", 600}, {"  ", 600}, {"120", 120}, {" 30 ", 30}, {"0", 0}, {"-5", 600}, {"abc", 600}, {"1.5", 600},
	} {
		t.Setenv("X_LIMIT", c.env)
		l := limitFromEnv("X_LIMIT", 600, time.Minute)
		if l.burst != c.burst || l.rate != c.burst/60 || l.off() != (c.burst == 0) {
			t.Errorf("%q: %+v", c.env, l)
		}
	}
	if !strings.Contains(log.String(), `X_LIMIT="abc" is not a whole number; using 600`) {
		t.Errorf("log %q", log.String())
	}
}

func TestLoadLimits(t *testing.T) {
	isolate(t)
	if requestLimit != (limit{10, 600}) || upstreamLimit != (limit{1000.0 / 3600, 1000}) || totalLimit != (limit{4000.0 / 3600, 4000}) {
		t.Errorf("defaults: %+v %+v %+v", requestLimit, upstreamLimit, totalLimit)
	}
	t.Setenv("API_RATE_LIMIT", "60")
	t.Setenv("API_UPSTREAM_LIMIT", "0")
	t.Setenv("API_UPSTREAM_LIMIT_TOTAL", "36")
	t.Setenv("API_TRUSTED_PROXIES", "10.0.0.0/8")
	loadLimits()
	if requestLimit != (limit{1, 60}) || !upstreamLimit.off() || totalLimit != (limit{36.0 / 3600, 36}) {
		t.Errorf("from env: %+v %+v %+v", requestLimit, upstreamLimit, totalLimit)
	}
	if len(trustedProxies) != 1 || trustedProxies[0].String() != "10.0.0.0/8" {
		t.Errorf("trusted %v", trustedProxies)
	}
}

func TestParsePrefixes(t *testing.T) {
	log := captureLog(t)
	for in, want := range map[string]string{
		"":                 "[127.0.0.0/8 ::1/128]",
		" ":                "[127.0.0.0/8 ::1/128]",
		"10.1.2.3":         "[10.1.2.3/32]",
		"10.1.2.3/8, ,::1": "[10.0.0.0/8 ::1/128]",
		"::ffff:10.0.0.1":  "[10.0.0.1/32]",
		"2001:db8::/32":    "[2001:db8::/32]",
		"nope,1.2.3.4":     "[1.2.3.4/32]",
	} {
		if got := fmt.Sprint(parsePrefixes(in)); got != want {
			t.Errorf("parsePrefixes(%q) = %s, want %s", in, got, want)
		}
	}
	if !strings.Contains(log.String(), `ignoring "nope"`) {
		t.Errorf("log %q", log.String())
	}
}

func TestClientAddr(t *testing.T) {
	isolate(t)
	t.Setenv("API_TRUSTED_PROXIES", "127.0.0.0/8, ::1, 10.0.0.0/8")
	resetLimits()
	for _, c := range []struct {
		name, remote string
		xff          []string
		want         string
	}{
		{"direct client", "203.0.113.5:4000", nil, "203.0.113.5"},
		{"direct client ignores XFF", "203.0.113.5:4000", []string{"1.1.1.1"}, "203.0.113.5"},
		{"no port", "203.0.113.5", nil, "203.0.113.5"},
		{"mapped", "[::ffff:203.0.113.5]:80", nil, "203.0.113.5"},
		{"ipv6", "[2001:db8::1]:80", nil, "2001:db8::1"},
		{"garbage remote", "nonsense", nil, "invalid IP"},
		{"proxy without XFF", "127.0.0.1:1", nil, "127.0.0.1"},
		{"proxy with XFF", "127.0.0.1:1", []string{"198.51.100.7"}, "198.51.100.7"},
		{"rightmost untrusted wins", "127.0.0.1:1", []string{"6.6.6.6, 198.51.100.7, 10.0.0.2"}, "198.51.100.7"},
		{"spoofed left part ignored", "127.0.0.1:1", []string{"6.6.6.6", "198.51.100.7"}, "198.51.100.7"},
		{"headers joined", "127.0.0.1:1", []string{"198.51.100.7", "10.0.0.3, 10.0.0.2"}, "198.51.100.7"},
		{"all trusted", "::1", []string{"10.0.0.9, 127.0.0.2"}, "10.0.0.9"},
		{"garbage stops", "127.0.0.1:1", []string{"198.51.100.7, junk, 10.0.0.2"}, "10.0.0.2"},
		{"empty XFF", "127.0.0.1:1", []string{""}, "127.0.0.1"},
		{"mapped hop", "127.0.0.1:1", []string{" ::ffff:198.51.100.7 "}, "198.51.100.7"},
	} {
		r := httptest.NewRequest("GET", "/", nil)
		r.RemoteAddr = c.remote
		for _, h := range c.xff {
			r.Header.Add("X-Forwarded-For", h)
		}
		if got := ClientAddr(r).String(); got != c.want {
			t.Errorf("%s: %s, want %s", c.name, got, c.want)
		}
	}
}

func TestVisitorKey(t *testing.T) {
	for in, want := range map[string]string{
		"203.0.113.5":          "203.0.113.5",
		"2001:db8:1:2:3:4:5:6": "2001:db8:1:2::/64",
		"2001:db8:1:2:ffff::1": "2001:db8:1:2::/64",
		"2001:db8:1:3::1":      "2001:db8:1:3::/64",
		"::1":                  "::/64",
	} {
		if got := visitorKey(netip.MustParseAddr(in)); got != want {
			t.Errorf("visitorKey(%s) = %s, want %s", in, got, want)
		}
	}
	if visitorKey(netip.Addr{}) != "unknown" {
		t.Error("invalid address")
	}
}

func is429(t *testing.T, err error, msg, retry string) {
	t.Helper()
	var he *HttpError
	if !errors.As(err, &he) || he.Status != 429 || he.Message != msg || he.RetryAfter != retry {
		t.Errorf("got %#v, want 429 %q Retry-After %s", err, msg, retry)
	}
}

func request(remote, client string) *http.Request {
	r := httptest.NewRequest("GET", "/api/cg/bill", nil)
	r.RemoteAddr = remote
	if client != "" {
		r.Header.Set("X-Congress-Client", client)
	}
	return r
}

func TestRequestLimit(t *testing.T) {
	clock := isolate(t)
	t.Setenv("API_RATE_LIMIT", "2")
	resetLimits()
	log := captureLog(t)
	for i := 0; i < 2; i++ {
		if _, err := admit(request("203.0.113.5:1", "")); err != nil {
			t.Fatal(err)
		}
	}
	_, err := admit(request("203.0.113.5:2", ""))
	is429(t, err, "Rate limit hit: too many requests from this address (try again in 30s).", "30")
	// Another address has its own bucket; so does each IPv6 /64, shared within it.
	if _, err := admit(request("203.0.113.6:1", "")); err != nil {
		t.Error(err)
	}
	admit(request("[2001:db8::1]:1", ""))
	admit(request("[2001:db8::2]:1", ""))
	_, err = admit(request("[2001:db8::3]:1", ""))
	is429(t, err, "Rate limit hit: too many requests from this address (try again in 30s).", "30")
	if _, err := admit(request("[2001:db8:0:1::1]:1", "")); err != nil {
		t.Error(err)
	}
	// Logged once a minute per address.
	admit(request("203.0.113.5:2", ""))
	if n := strings.Count(log.String(), "rate limit: 203.0.113.5 (web)"); n != 1 {
		t.Errorf("logged %d times: %s", n, log.String())
	}
	// Retry-After rounds up, and is at least 1.
	clock.Add(29500 * time.Millisecond)
	_, err = admit(request("203.0.113.5:2", ""))
	is429(t, err, "Rate limit hit: too many requests from this address (try again in 1s).", "1")
	clock.Add(time.Second)
	if _, err := admit(request("203.0.113.5:2", "")); err != nil {
		t.Errorf("after the refill: %v", err)
	}
	clock.Add(2 * time.Minute) // refilled to the burst, no more
	admit(request("203.0.113.5:2", ""))
	admit(request("203.0.113.5:2", ""))
	_, err = admit(request("203.0.113.5:2", ""))
	is429(t, err, "Rate limit hit: too many requests from this address (try again in 30s).", "30")
	if n := strings.Count(log.String(), "rate limit: 203.0.113.5 (web)"); n != 2 {
		t.Errorf("logged %d times after a minute", n)
	}

	// 0 turns it off.
	t.Setenv("API_RATE_LIMIT", "0")
	resetLimits()
	for i := 0; i < 1000; i++ {
		if _, err := admit(request("203.0.113.5:1", "")); err != nil {
			t.Fatal(err)
		}
	}
	if len(visitors) != 0 {
		t.Error("an unlimited request made a visitor")
	}
}

func TestUpstreamLimits(t *testing.T) {
	clock := isolate(t)
	t.Setenv("API_UPSTREAM_LIMIT", "2")
	t.Setenv("API_UPSTREAM_LIMIT_TOTAL", "3")
	resetLimits()
	a := &Visitor{key: "a"}
	b := &Visitor{key: "b"}
	if a.Upstream() != nil || a.Upstream() != nil {
		t.Fatal("a's first two")
	}
	is429(t, a.Upstream(), "Rate limit hit: too many uncached requests from this address (try again in 1800s).", "1800")
	if err := b.Upstream(); err != nil {
		t.Fatal(err)
	}
	// The total is spent: b is refused even with tokens of its own, and keeps them.
	is429(t, b.Upstream(), "Rate limit hit: the server's hourly budget of congress.gov requests is spent (try again in 1200s).", "1200")
	if got := visitors["b"].upstream.tokens; got != 1 {
		t.Errorf("b's refused token was spent: %v left", got)
	}
	if a.upstream != 3 || b.upstream != 2 {
		t.Errorf("upstream counts %d %d", a.upstream, b.upstream)
	}
	clock.Add(21 * time.Minute)
	if err := b.Upstream(); err != nil {
		t.Errorf("after the total refills one: %v", err)
	}

	// A nil Visitor (the fingerprint build) is never limited.
	var none *Visitor
	for i := 0; i < 10; i++ {
		if none.Upstream() != nil {
			t.Fatal("nil visitor limited")
		}
	}

	// Per-address off, total on.
	t.Setenv("API_UPSTREAM_LIMIT", "0")
	resetLimits()
	c := &Visitor{key: "c"}
	for i := 0; i < 3; i++ {
		if err := c.Upstream(); err != nil {
			t.Fatal(err)
		}
	}
	is429(t, c.Upstream(), "Rate limit hit: the server's hourly budget of congress.gov requests is spent (try again in 1200s).", "1200")

	// Total off, per-address on.
	t.Setenv("API_UPSTREAM_LIMIT", "1")
	t.Setenv("API_UPSTREAM_LIMIT_TOTAL", "0")
	resetLimits()
	if err := c.Upstream(); err != nil {
		t.Fatal(err)
	}
	is429(t, c.Upstream(), "Rate limit hit: too many uncached requests from this address (try again in 3600s).", "3600")
	d := &Visitor{key: "d"}
	if err := d.Upstream(); err != nil {
		t.Error(err)
	}

	// Both off.
	t.Setenv("API_UPSTREAM_LIMIT", "0")
	resetLimits()
	for i := 0; i < 100; i++ {
		if err := c.Upstream(); err != nil {
			t.Fatal(err)
		}
	}
}

func TestSweep(t *testing.T) {
	clock := isolate(t)
	a := &Visitor{key: "a"}
	a.Upstream()
	clock.Add(30 * time.Second)
	(&Visitor{key: "b"}).Upstream()
	if len(visitors) != 2 {
		t.Fatalf("%d visitors", len(visitors))
	}
	// An hour on, a's and b's buckets have refilled: they're forgotten.
	clock.Add(time.Hour)
	(&Visitor{key: "c"}).Upstream()
	if _, ok := visitors["a"]; ok {
		t.Error("a not swept")
	}
	if _, ok := visitors["c"]; !ok {
		t.Error("c missing")
	}
	// At most once a minute.
	clock.Add(30 * time.Second)
	(&Visitor{key: "d"}).Upstream()
	clock.Add(time.Hour)
	(&Visitor{key: "e"}).Upstream()
	if len(visitors) != 1 {
		t.Errorf("visitors after the second sweep: %v", visitors)
	}
	clock.Add(time.Second) // within the minute: no sweep
	(&Visitor{key: "f"}).Upstream()
	clock.Add(time.Hour)
	(&Visitor{key: "g"}).Upstream()
	if len(visitors) != 1 {
		t.Errorf("visitors after the third sweep: %v", visitors)
	}
	// A visitor whose bucket is still refilling stays.
	t.Setenv("API_UPSTREAM_LIMIT", "1")
	resetLimits()
	(&Visitor{key: "h"}).Upstream()
	clock.Add(2 * time.Minute)
	(&Visitor{key: "i"}).Upstream()
	if _, ok := visitors["h"]; !ok {
		t.Error("h swept while refilling")
	}
}

func TestClientID(t *testing.T) {
	for in, want := range map[string]string{
		"":                       "",
		" mobile/1.0.0 ":         "mobile/1.0.0",
		"ios+1.0_rc-2":           "ios+1.0_rc-2",
		"evil\nlog line; rm -rf": "evilloglinerm-rf",
		strings.Repeat("a", 50):  strings.Repeat("a", 40),
	} {
		if got := clientID(in); got != want {
			t.Errorf("clientID(%q) = %q, want %q", in, got, want)
		}
	}
}

func TestClientStats(t *testing.T) {
	clock := isolate(t)
	log := captureLog(t)
	t.Setenv("API_UPSTREAM_LIMIT", "1")
	resetLimits()
	h := func(w http.ResponseWriter, r *http.Request) {
		Serve(w, r, func(v *Visitor) (any, error) {
			if r.URL.Query().Get("up") != "" {
				v.Upstream()
				return nil, v.Upstream() // the second is over the limit
			}
			return map[string]int{}, nil
		})
	}
	get(h, "/", map[string]string{"X-Congress-Client": "mobile/1.0.0"})
	get(h, "/?up=1", map[string]string{"X-Congress-Client": "mobile/1.0.0"})
	get(h, "/", nil)
	if strings.Contains(log.String(), "api clients") {
		t.Fatal("logged before 10 minutes")
	}
	clock.Add(10 * time.Minute)
	get(h, "/", nil)
	want := "api clients, last 10m0s: mobile/1.0.0=2 (upstream 2, limited 1), web=2 (upstream 0, limited 0)"
	if !strings.Contains(log.String(), want) {
		t.Errorf("log %q, want %q", log.String(), want)
	}
	// Then it starts over, and says nothing for a quiet period.
	statsMu.Lock()
	n := len(stats)
	statsMu.Unlock()
	if n != 0 {
		t.Errorf("stats not reset: %d", n)
	}
	flushStats(clock.Now().Add(time.Hour))
	if strings.Count(log.String(), "api clients") != 1 {
		t.Error("logged an empty period")
	}

	// Past maxClientIDs, new IDs count as "other".
	for i := 0; i < maxClientIDs+5; i++ {
		get(h, "/", map[string]string{"X-Congress-Client": fmt.Sprintf("app/%d", i)})
	}
	statsMu.Lock()
	defer statsMu.Unlock()
	if len(stats) != maxClientIDs+1 || stats["other"] == nil || stats["other"].requests != 5 {
		t.Errorf("%d labels, other=%+v", len(stats), stats["other"])
	}
}
