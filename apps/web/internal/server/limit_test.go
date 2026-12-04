package server

import (
	"fmt"
	"net/http"
	"net/http/httptest"
	"net/netip"
	"strings"
	"testing"
	"time"
)

var t0 = time.Date(2026, 1, 1, 0, 0, 0, 0, time.UTC)

func TestBucket(t *testing.T) {
	var b bucket
	// The first use starts full.
	for i := 0; i < 3; i++ {
		if _, ok := b.take(t0, 1, 3); !ok {
			t.Fatalf("take %d refused", i)
		}
	}
	wait, ok := b.take(t0, 1, 3)
	if ok || wait != time.Second {
		t.Errorf("empty bucket: wait=%v ok=%v", wait, ok)
	}
	// Half a second later: half a token.
	wait, ok = b.take(t0.Add(500*time.Millisecond), 1, 3)
	if ok || wait != 500*time.Millisecond {
		t.Errorf("half a token: wait=%v ok=%v", wait, ok)
	}
	// Refills, but never past the burst.
	if _, ok := b.take(t0.Add(time.Hour), 1, 3); !ok || b.tokens != 2 {
		t.Errorf("after an hour: tokens=%v ok=%v", b.tokens, ok)
	}
}

func TestBucketFull(t *testing.T) {
	var b bucket
	if !b.full(t0, 1, 3) {
		t.Error("an unused bucket is full")
	}
	b.take(t0, 1, 3)
	if b.full(t0, 1, 3) {
		t.Error("a used bucket is not full")
	}
	if !b.full(t0.Add(time.Second), 1, 3) {
		t.Error("refilled bucket is full")
	}
}

func TestLimitFromEnv(t *testing.T) {
	lb := setup(t)
	tests := []struct {
		env     string
		set     bool
		burst   float64
		warning bool
	}{
		{"", false, 600, false},
		{"", true, 600, false},
		{"  ", true, 600, false},
		{"10", true, 10, false},
		{" 10 ", true, 10, false},
		{"0", true, 0, false},
		{"abc", true, 600, true},
		{"-5", true, 600, true},
		{"1.5", true, 600, true},
	}
	for _, tt := range tests {
		before := len(lb.String())
		if tt.set {
			t.Setenv("API_TEST_LIMIT", tt.env)
		} else {
			t.Setenv("API_TEST_LIMIT", "")
		}
		l := limitFromEnv("API_TEST_LIMIT", 600, time.Minute)
		if l.burst != tt.burst || l.rate != tt.burst/60 {
			t.Errorf("env %q: %+v", tt.env, l)
		}
		if l.off() != (tt.burst == 0) {
			t.Errorf("env %q: off() = %v", tt.env, l.off())
		}
		if warned := len(lb.String()) > before; warned != tt.warning {
			t.Errorf("env %q: warned = %v", tt.env, warned)
		}
	}
}

func TestParsePrefixes(t *testing.T) {
	lb := setup(t)
	def := parsePrefixes("")
	if len(def) != 2 || def[0].String() != "127.0.0.0/8" || def[1].String() != "::1/128" {
		t.Errorf("default = %v", def)
	}
	if got := parsePrefixes("   "); len(got) != 2 {
		t.Errorf("blank = %v", got)
	}
	got := parsePrefixes("10.1.2.3/8, 192.168.0.1 ,, ::ffff:10.0.0.9, fd00::1, nonsense")
	want := []string{"10.0.0.0/8", "192.168.0.1/32", "10.0.0.9/32", "fd00::1/128"}
	if len(got) != len(want) {
		t.Fatalf("got %v", got)
	}
	for i, p := range got {
		if p.String() != want[i] {
			t.Errorf("prefix %d = %v, want %v", i, p, want[i])
		}
	}
	contains(t, lb.String(), `ignoring "nonsense"`)
}

func req(remote string, xff ...string) *http.Request {
	r := httptest.NewRequest(http.MethodGet, "/", nil)
	r.RemoteAddr = remote
	for _, h := range xff {
		r.Header.Add("X-Forwarded-For", h)
	}
	return r
}

func TestClientAddr(t *testing.T) {
	setup(t)
	swap(t, &trustedProxies, parsePrefixes("127.0.0.1, 10.0.0.0/8"))
	tests := []struct {
		name string
		r    *http.Request
		want string
	}{
		{"direct", req("203.0.113.5:4000"), "203.0.113.5"},
		{"no port", req("203.0.113.5"), "203.0.113.5"},
		{"untrusted ignores the header", req("203.0.113.5:1", "1.1.1.1"), "203.0.113.5"},
		{"v4-mapped", req("[::ffff:203.0.113.5]:1"), "203.0.113.5"},
		{"trusted without header", req("127.0.0.1:1"), "127.0.0.1"},
		{"trusted with header", req("127.0.0.1:1", "198.51.100.7"), "198.51.100.7"},
		{"client-supplied hops are skipped from the right", req("127.0.0.1:1", "1.2.3.4, 198.51.100.7"), "198.51.100.7"},
		{"trusted hops are skipped", req("127.0.0.1:1", "198.51.100.7, 10.0.0.2, 10.0.0.3"), "198.51.100.7"},
		{"all trusted", req("127.0.0.1:1", "10.0.0.2, 10.0.0.3"), "10.0.0.2"},
		{"several headers", req("127.0.0.1:1", "9.9.9.9", "198.51.100.7, 10.0.0.2"), "198.51.100.7"},
		{"garbage stops the walk", req("127.0.0.1:1", "198.51.100.7, junk, 10.0.0.2"), "10.0.0.2"},
		{"garbage only", req("127.0.0.1:1", "junk"), "127.0.0.1"},
		{"mapped hop", req("127.0.0.1:1", "::ffff:198.51.100.7"), "198.51.100.7"},
		{"unparseable remote", req("not an address"), "invalid IP"},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			if got := ClientAddr(tt.r); got.String() != tt.want {
				t.Errorf("ClientAddr = %v, want %v", got, tt.want)
			}
		})
	}
}

func TestVisitorKey(t *testing.T) {
	tests := []struct {
		addr netip.Addr
		want string
	}{
		{netip.Addr{}, "unknown"},
		{netip.MustParseAddr("203.0.113.5"), "203.0.113.5"},
		{netip.MustParseAddr("2001:db8:1:2:aaaa:bbbb:cccc:dddd"), "2001:db8:1:2::/64"},
		{netip.MustParseAddr("2001:db8:1:2:1111:2222:3333:4444"), "2001:db8:1:2::/64"},
		{netip.MustParseAddr("2001:db8:1:3::1"), "2001:db8:1:3::/64"},
	}
	for _, tt := range tests {
		if got := visitorKey(tt.addr); got != tt.want {
			t.Errorf("visitorKey(%v) = %q, want %q", tt.addr, got, tt.want)
		}
	}
}

func TestClientID(t *testing.T) {
	long := strings.Repeat("a", 60)
	for in, want := range map[string]string{
		"":                 "",
		"mobile/1.0.0":     "mobile/1.0.0",
		"  mobile/1.0.0  ": "mobile/1.0.0",
		"a b\nc<script>":   "abcscript",
		"x+y-z_1":          "x+y-z_1",
		long:               long[:40],
		"étude/1":          "tude/1",
	} {
		if got := clientID(in); got != want {
			t.Errorf("clientID(%q) = %q, want %q", in, got, want)
		}
	}
	if got := (&Visitor{}).label(); got != "web" {
		t.Errorf("label = %q", got)
	}
	if got := (&Visitor{client: "mobile/1"}).label(); got != "mobile/1" {
		t.Errorf("label = %q", got)
	}
}

func TestAdmit(t *testing.T) {
	setup(t)
	clock := newClock(t, t0)
	swap(t, &requestLimit, limit{rate: 1, burst: 2})
	mk := func(remote string) (*Visitor, error) {
		return admit(req(remote))
	}
	for i := 0; i < 2; i++ {
		if v, err := mk("203.0.113.5:1"); err != nil || v.key != "203.0.113.5" {
			t.Fatalf("admit %d: %v %+v", i, err, v)
		}
	}
	_, err := mk("203.0.113.5:1")
	he, ok := err.(*HttpError)
	if !ok || he.Status != 429 || he.RetryAfter != "1" || !strings.Contains(he.Message, "too many requests from this address") {
		t.Fatalf("err = %#v", err)
	}
	// Another address has its own bucket; so does the same one a second later.
	if _, err := mk("203.0.113.6:1"); err != nil {
		t.Error(err)
	}
	clock.advance(time.Second)
	if _, err := mk("203.0.113.5:1"); err != nil {
		t.Error(err)
	}
}

func TestUpstreamTokens(t *testing.T) {
	lb := setup(t)
	clock := newClock(t, t0)

	// A nil visitor is never limited.
	var nilV *Visitor
	if err := nilV.Upstream(); err != nil {
		t.Error(err)
	}

	// Everything off: nothing is tracked.
	v := &Visitor{key: "a"}
	if err := v.Upstream(); err != nil || len(visitors) != 0 || v.upstream != 1 {
		t.Errorf("limits off: %v %v %d", err, visitors, v.upstream)
	}

	// Per-address limit.
	swap(t, &upstreamLimit, limit{rate: 1.0 / 3600, burst: 2})
	for i := 0; i < 2; i++ {
		if err := v.Upstream(); err != nil {
			t.Fatal(err)
		}
	}
	err := v.Upstream()
	he, ok := err.(*HttpError)
	if !ok || he.Status != 429 || he.RetryAfter != "3600" || !strings.Contains(he.Message, "too many uncached requests from this address") {
		t.Fatalf("err = %#v", err)
	}
	contains(t, lb.String(), "rate limit: a (web)")
	if stats["web"].limited != 1 {
		t.Errorf("stats = %+v", stats["web"])
	}
	// Logged once a minute per visitor.
	n := strings.Count(lb.String(), "rate limit:")
	v.Upstream()
	if strings.Count(lb.String(), "rate limit:") != n {
		t.Error("logged again within a minute")
	}
	clock.advance(2 * time.Minute)
	(&Visitor{key: "a", client: "mobile/1"}).Upstream()
	if strings.Count(lb.String(), "rate limit:") != n+1 {
		t.Error("not logged after a minute")
	}
}

func TestTotalUpstreamLimit(t *testing.T) {
	setup(t)
	newClock(t, t0)
	swap(t, &totalLimit, limit{rate: 1.0 / 3600, burst: 2})
	a, b := &Visitor{key: "a"}, &Visitor{key: "b"}

	// With no per-address limit only the total counts.
	if err := a.Upstream(); err != nil {
		t.Fatal(err)
	}
	if err := b.Upstream(); err != nil {
		t.Fatal(err)
	}
	err := a.Upstream()
	he, ok := err.(*HttpError)
	if !ok || he.Status != 429 || !strings.Contains(he.Message, "hourly budget") {
		t.Fatalf("err = %#v", err)
	}

	// With both, a refusal by the total gives the per-address token back.
	swap(t, &totalUpstream, bucket{})
	swap(t, &upstreamLimit, limit{rate: 1.0 / 3600, burst: 5})
	swap(t, &visitors, map[string]*visitorState{})
	c := &Visitor{key: "c"}
	c.Upstream()
	c.Upstream()
	if err := c.Upstream(); err == nil {
		t.Fatal("expected the total limit")
	}
	if got := visitors["c"].upstream.tokens; got != 3 {
		t.Errorf("per-address tokens = %v, want 3 (2 spent)", got)
	}

	// Other buckets are untouched by the request bucket.
	if err := (&Visitor{key: "d"}).take(func(s *visitorState) *bucket { return &s.requests }, limit{}, "requests", false); err != nil {
		t.Error(err)
	}
}

func TestSweep(t *testing.T) {
	setup(t)
	clock := newClock(t, t0)
	swap(t, &requestLimit, limit{rate: 1, burst: 2})
	swap(t, &upstreamLimit, limit{rate: 1, burst: 2})
	(&Visitor{key: "busy"}).take(func(s *visitorState) *bucket { return &s.requests }, requestLimit, "requests", false)
	(&Visitor{key: "idle"}).take(func(s *visitorState) *bucket { return &s.requests }, requestLimit, "requests", false)
	if len(visitors) != 2 {
		t.Fatalf("visitors = %d", len(visitors))
	}
	// Under a minute since the last sweep: nothing happens.
	clock.advance(30 * time.Second)
	sweep(clock.now())
	if len(visitors) != 2 {
		t.Errorf("early sweep removed visitors")
	}
	// Past it, both buckets have refilled.
	clock.advance(31 * time.Second)
	sweep(clock.now())
	if len(visitors) != 0 {
		t.Errorf("visitors = %v", visitors)
	}
	// A visitor still short of its burst is kept.
	swap(t, &requestLimit, limit{rate: 1.0 / 3600, burst: 2})
	(&Visitor{key: "slow"}).take(func(s *visitorState) *bucket { return &s.requests }, requestLimit, "requests", false)
	clock.advance(2 * time.Minute)
	sweep(clock.now())
	if len(visitors) != 1 {
		t.Errorf("visitors = %v", visitors)
	}
}

func TestClientStats(t *testing.T) {
	lb := setup(t)
	clock := newClock(t, t0)
	statsStart = t0

	web := &Visitor{key: "a", upstream: 3}
	app := &Visitor{key: "b", client: "mobile/1.0.0"}
	countRequest(web)
	countRequest(app)
	countLimited("web")
	if got := stats["web"]; got.requests != 1 || got.upstream != 3 || got.limited != 1 {
		t.Errorf("web = %+v", got)
	}
	if strings.Contains(lb.String(), "api clients") {
		t.Error("flushed too early")
	}

	clock.advance(10*time.Minute + 400*time.Millisecond)
	countRequest(web)
	contains(t, lb.String(), "api clients, last 10m0s: mobile/1.0.0=1 (upstream 0, limited 0), web=2 (upstream 6, limited 1)")
	if len(stats) != 0 || !statsStart.Equal(clock.now()) {
		t.Errorf("not reset: %v %v", stats, statsStart)
	}

	// No traffic, nothing logged.
	n := len(lb.String())
	clock.advance(time.Hour)
	flushStats(clock.now())
	if len(lb.String()) != n {
		t.Error("logged without traffic")
	}
}

func TestClientStatsOverflow(t *testing.T) {
	setup(t)
	for i := 0; i < maxClientIDs; i++ {
		countLimited(fmt.Sprintf("c%d", i))
	}
	countLimited("one too many")
	countLimited("and another")
	countLimited("c0")
	if len(stats) != maxClientIDs+1 {
		t.Fatalf("labels = %d", len(stats))
	}
	if stats["other"].limited != 2 || stats["c0"].limited != 2 {
		t.Errorf("other=%+v c0=%+v", stats["other"], stats["c0"])
	}
}
