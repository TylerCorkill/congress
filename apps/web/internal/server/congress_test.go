package server

import (
	"crypto/sha1"
	"encoding/hex"
	"errors"
	"net"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"reflect"
	"slices"
	"strings"
	"sync"
	"testing"
	"time"
)

func TestAPIKey(t *testing.T) {
	t.Setenv("CONGRESS_API_KEY", "")
	if APIKey() != "DEMO_KEY" || !IsDemoKey() {
		t.Error("unset key is not DEMO_KEY")
	}
	t.Setenv("CONGRESS_API_KEY", "abc")
	if APIKey() != "abc" || IsDemoKey() {
		t.Error("set key not used")
	}
}

func TestCheckPath(t *testing.T) {
	want := strings.Fields(`amendment bill bound-congressional-record committee committee-meeting
		committee-print committee-report congress congressional-record crsreport
		daily-congressional-record hearing house-communication house-requirement house-vote law
		member nomination senate-communication summaries treaty`)
	var got []string
	for p := range AllowedPrefixes {
		got = append(got, p)
		if path, err := CheckPath([]string{p}); err != nil || path != p {
			t.Errorf("CheckPath([%s]) = %q, %v", p, path, err)
		}
	}
	slices.Sort(got)
	if !slices.Equal(got, want) {
		t.Errorf("AllowedPrefixes = %q", got)
	}
	for _, segs := range [][]string{
		{"bill", "118", "hr", "1"},
		{"nomination", "119", "1272-5"},
		{"committee", "senate", "ssju00"},
		{"bill", "118", "hr", "1", "text.v2"},
		{"member", "W000779", "sponsored_legislation"},
	} {
		if got, err := CheckPath(segs); err != nil || got != strings.Join(segs, "/") {
			t.Errorf("CheckPath(%q) = %q, %v", segs, got, err)
		}
	}
	for _, segs := range [][]string{
		nil,
		{},
		{"bills"},
		{"Bill"},
		{"senate-vote", "118"},
		{"fingerprint", "118"},
		{"bill", ".."},
		{"bill", "../member"},
		{"bill", "a..b"},
		{"bill", ".hidden"},
		{"bill", ""},
		{"bill", "118", ""},
		{"bill", "a/b"},
		{"bill", "a%2Fb"},
		{"bill", "a b"},
		{"bill", "a?b"},
		{"bill", "a\\b"},
		{"bill", "é"},
		{"", "bill"},
	} {
		_, err := CheckPath(segs)
		var he *HttpError
		if !errors.As(err, &he) || he.Status != 400 || he.Message != "Endpoint not allowed" {
			t.Errorf("CheckPath(%q) = %v, want 400", segs, err)
		}
	}
}

func TestParseQuery(t *testing.T) {
	for raw, want := range map[string]map[string]string{
		"":                              {},
		"a=1&b=2":                       {"a": "1", "b": "2"},
		"a=1&a=2":                       {"a": "2"}, // last wins, like Object.fromEntries
		"a":                             {"a": ""},
		"a=&=b":                         {"a": "", "": "b"},
		"&&a=1&":                        {"a": "1"},
		"q=a+b%20c":                     {"q": "a b c"},
		"q=%41%4a%4A":                   {"q": "AJJ"},
		"q=100%":                        {"q": "100%"},
		"q=%zz%4":                       {"q": "%zz%4"},
		"q=a;b=c":                       {"q": "a;b=c"},
		"q=%E2%82%AC":                   {"q": "€"},
		"q=%FF":                         {"q": "�"},
		"fresh=1&api_key=x&sort=a+desc": {"fresh": "1", "api_key": "x", "sort": "a desc"},
		"a=b=c":                         {"a": "b=c"},
	} {
		if got := ParseQuery(raw); !reflect.DeepEqual(got, want) {
			t.Errorf("ParseQuery(%q) = %q, want %q", raw, got, want)
		}
	}
}

func TestEncodeSorted(t *testing.T) {
	for _, c := range []struct {
		q    map[string]string
		want string
	}{
		{map[string]string{}, ""},
		{map[string]string{"offset": "0", "limit": "50", "format": "json"}, "format=json&limit=50&offset=0"},
		{map[string]string{"sort": "updateDate desc"}, "sort=updateDate+desc"},
		{map[string]string{"q": "a&b=c/d?e"}, "q=a%26b%3Dc%2Fd%3Fe"},
		{map[string]string{"q": "*-._~!'()"}, "q=*-._%7E%21%27%28%29"},
		{map[string]string{"q": "€"}, "q=%E2%82%AC"},
		{map[string]string{"B": "1", "a": "2", "_": "3"}, "B=1&_=3&a=2"},
		// UTF-16 code unit order: U+1D7D8 (a surrogate pair, 0xD835...) sorts before U+FFFD.
		{map[string]string{"�": "1", "\U0001D7D8": "2"}, "%F0%9D%9F%98=2&%EF%BF%BD=1"},
	} {
		if got := encodeSorted(c.q); got != c.want {
			t.Errorf("encodeSorted(%q) = %q, want %q", c.q, got, c.want)
		}
	}
}

// upstreamServer is a fake api.congress.gov: it records each request and answers
// with respond (default: {"path": ...}).
type upstreamServer struct {
	*httptest.Server
	mu   sync.Mutex
	reqs []*http.Request
}

func newUpstream(t *testing.T, respond http.HandlerFunc) *upstreamServer {
	t.Helper()
	u := &upstreamServer{}
	u.Server = httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		u.mu.Lock()
		u.reqs = append(u.reqs, r)
		u.mu.Unlock()
		if respond != nil {
			respond(w, r)
			return
		}
		w.Write([]byte(`{"path":"` + r.URL.Path + `"}`))
	}))
	t.Cleanup(u.Close)
	apiBase = u.URL + "/v3"
	return u
}

func (u *upstreamServer) count() int {
	u.mu.Lock()
	defer u.mu.Unlock()
	return len(u.reqs)
}

func (u *upstreamServer) last() *http.Request {
	u.mu.Lock()
	defer u.mu.Unlock()
	return u.reqs[len(u.reqs)-1]
}

func TestCongressAPIKeyAndRequest(t *testing.T) {
	clock := isolate(t)
	t.Setenv("CONGRESS_API_KEY", "k&y=1")
	up := newUpstream(t, nil)
	v := &Visitor{key: "1.2.3.4"}

	// The query as the proxy route parses it: a repeated name keeps its last value;
	// api_key and fresh never reach the key or the upstream URL (other than the real key).
	params := ParseQuery("sort=updateDate+desc&offset=0&limit=10&limit=50&api_key=mine&fresh=1&format=xml")
	f, err := CongressAPI(v, "bill/118/hr", params, false)
	if err != nil {
		t.Fatal(err)
	}
	if string(f.Body) != `{"path":"/v3/bill/118/hr"}` || f.TTL != 30*time.Minute || !f.At.Equal(clock.Now()) {
		t.Errorf("fetched %+v", f)
	}
	r := up.last()
	if want := "format=json&limit=50&offset=0&sort=updateDate+desc&api_key=k%26y%3D1"; r.URL.RawQuery != want {
		t.Errorf("upstream query %q, want %q", r.URL.RawQuery, want)
	}
	if r.Header.Get("Accept") != "application/json" {
		t.Errorf("Accept %q", r.Header.Get("Accept"))
	}
	if v.upstream != 1 {
		t.Errorf("visitor upstream count %d", v.upstream)
	}
	// The cache key is the old TypeScript proxy's: path ? URLSearchParams.sort().toString().
	key := "bill/118/hr?format=json&limit=50&offset=0&sort=updateDate+desc"
	sum := sha1.Sum([]byte(key))
	if _, err := os.Stat(filepath.Join(cacheDir, hex.EncodeToString(sum[:])+".json")); err != nil {
		t.Errorf("no cache file for %q: %v", key, err)
	}
	if params["api_key"] != "mine" || params["fresh"] != "1" {
		t.Error("CongressAPI changed the caller's params")
	}

	// The same params in another order (and without the dropped ones) hit the cache.
	if _, err := CongressAPI(v, "bill/118/hr", map[string]string{"limit": "50", "sort": "updateDate desc", "offset": "0"}, false); err != nil || up.count() != 1 {
		t.Errorf("cache miss: %v, %d upstream requests", err, up.count())
	}
	// fresh refetches.
	if _, err := CongressAPI(v, "bill/118/hr", map[string]string{"limit": "50", "sort": "updateDate desc", "offset": "0"}, true); err != nil || up.count() != 2 {
		t.Errorf("fresh: %v, %d upstream requests", err, up.count())
	}
	// A path without params still sends format=json.
	CongressAPI(v, "member/W000779", nil, false)
	if r := up.last(); r.URL.RawQuery != "format=json&api_key=k%26y%3D1" || r.URL.Path != "/v3/member/W000779" {
		t.Errorf("no params: %s?%s", r.URL.Path, r.URL.RawQuery)
	}
}

func TestCongressAPIUpstreamLimit(t *testing.T) {
	isolate(t)
	t.Setenv("API_UPSTREAM_LIMIT", "1")
	resetLimits()
	up := newUpstream(t, nil)
	v := &Visitor{key: "1.2.3.4"}
	if _, err := CongressAPI(v, "bill/1", nil, false); err != nil {
		t.Fatal(err)
	}
	// A cache hit spends nothing.
	if _, err := CongressAPI(v, "bill/1", nil, false); err != nil {
		t.Fatal(err)
	}
	_, err := CongressAPI(v, "bill/2", nil, false)
	var he *HttpError
	if !errors.As(err, &he) || he.Status != 429 || up.count() != 1 {
		t.Errorf("over the limit: %v, %d upstream requests", err, up.count())
	}
}

func TestCongressAPIErrors(t *testing.T) {
	isolate(t)
	up := newUpstream(t, func(w http.ResponseWriter, r *http.Request) {
		switch strings.TrimPrefix(r.URL.Path, "/v3/") {
		case "bill/429":
			w.Header().Set("Retry-After", "17")
			w.WriteHeader(429)
		case "bill/404":
			w.WriteHeader(404)
			w.Write([]byte(`{"error":{"message":"Unknown resource"}}`))
		case "bill/500":
			w.WriteHeader(500)
			w.Write([]byte(`<html>oops</html>`))
		case "bill/invalid":
			w.Write([]byte(`{"a":`))
		case "bill/short":
			// Promise more than is sent, then hang up.
			w.Header().Set("Content-Length", "100")
			w.Write([]byte(`{"a":1`))
			conn, _, _ := w.(http.Hijacker).Hijack()
			conn.Close()
		}
	})
	v := &Visitor{key: "x"}
	cases := []struct {
		path, msg, retry string
		status           int
	}{
		{"bill/429", "Rate limit hit (try again shortly).", "17", 429},
		{"bill/404", "Unknown resource", "", 404},
		{"bill/500", "<html>oops</html>", "", 500},
	}
	for _, c := range cases {
		_, err := CongressAPI(v, c.path, nil, false)
		var he *HttpError
		if !errors.As(err, &he) || he.Status != c.status || he.Message != c.msg || he.RetryAfter != c.retry {
			t.Errorf("%s: %#v", c.path, err)
		}
	}
	if _, err := CongressAPI(v, "bill/invalid", nil, false); err == nil || err.Error() != "api.congress.gov returned invalid JSON for bill/invalid" {
		t.Errorf("invalid JSON: %v", err)
	}
	if _, err := CongressAPI(v, "bill/short", nil, false); err == nil || !strings.HasPrefix(err.Error(), "reading bill/short: ") {
		t.Errorf("short body: %v", err)
	}
	// Errors are not cached.
	n := up.count()
	CongressAPI(v, "bill/404", nil, false)
	if up.count() != n+1 {
		t.Error("an error response was cached")
	}

	// A transport error doesn't carry the URL (it holds the key).
	t.Setenv("CONGRESS_API_KEY", "secret")
	ln, _ := net.Listen("tcp", "127.0.0.1:0")
	addr := ln.Addr().String()
	ln.Close()
	apiBase = "http://" + addr + "/v3"
	_, err := CongressAPI(v, "bill/1", nil, false)
	if err == nil || !strings.HasPrefix(err.Error(), "fetch failed: ") || strings.Contains(err.Error(), "secret") || strings.Contains(err.Error(), "api_key") {
		t.Errorf("transport error: %v", err)
	}
	// Neither does a malformed CONGRESS_API_BASE's parse error.
	for _, base := range []string{"http://bad host/v3", "http://[::1/v3", "http://x/%zz", "http://x:port/v3", "\x7f://x"} {
		apiBase = base
		_, err = CongressAPI(v, "bill/1", map[string]string{"q": "secret-query"}, false)
		if err == nil || !strings.HasPrefix(err.Error(), "bad upstream URL: ") ||
			strings.Contains(err.Error(), "secret") || strings.Contains(err.Error(), "api_key") {
			t.Errorf("bad base %q: %v", base, err)
		}
	}
}

func TestStripURL(t *testing.T) {
	inner := errors.New("inner")
	if stripURL(inner) != inner {
		t.Error("plain error changed")
	}
}

func TestUpstreamMessage(t *testing.T) {
	isolate(t)
	long := strings.Repeat("é", 299) + "😀x" // the emoji straddles UTF-16 unit 300
	for _, c := range []struct {
		status int
		body   string
		want   string
	}{
		{404, `{"error":{"message":"Not here"}}`, "Not here"},
		{400, `{"error":"Bad request"}`, "Bad request"},
		{400, `{"error":{"message":"","code":3}}`, `{"message":"","code":3}`},
		{400, `{"error":{"message":0}}`, `{"message":0}`},
		{400, `{"error":{"message":7}}`, "7"},
		{400, `{"error":["a", "b"]}`, `["a","b"]`},
		{400, `{"error":true}`, "true"},
		{400, `{"error":null,"x":1}`, `{"error":null,"x":1}`},
		{400, `{"error":false}`, `{"error":false}`},
		{400, `{"error":""}`, `{"error":""}`},
		{400, `{"error":0}`, `{"error":0}`},
		{400, `{"message":"no error field"}`, `{"message":"no error field"}`},
		{400, `[1,2]`, `[1,2]`},
		{500, "plain text", "plain text"},
		{500, "", ""},
		{500, long, long[:len(long)-len("😀x")] + "�"},
	} {
		if got := upstreamMessage(c.status, []byte(c.body)); got != c.want {
			t.Errorf("upstreamMessage(%d, %.40q) = %.60q, want %.60q", c.status, c.body, got, c.want)
		}
	}
	if got := upstreamMessage(429, nil); got != "Rate limit hit (try again shortly)." {
		t.Errorf("429 with a key: %q", got)
	}
	t.Setenv("CONGRESS_API_KEY", "")
	if got := upstreamMessage(429, nil); !strings.Contains(got, "DEMO_KEY") {
		t.Errorf("429 with DEMO_KEY: %q", got)
	}
}

func TestTruthy(t *testing.T) {
	for raw, want := range map[string]bool{
		"": false, "null": false, "false": false, `""`: false, "0": false, "0.0": false, "-0": false, " 0 ": false,
		"1": true, "-2.5": true, "true": true, `"x"`: true, "{}": true, "[]": true, `" "`: true,
	} {
		if got := truthy([]byte(raw)); got != want {
			t.Errorf("truthy(%q) = %v", raw, got)
		}
	}
}

func TestTruncateUTF16(t *testing.T) {
	if got := truncateUTF16("abc", 3); got != "abc" {
		t.Error(got)
	}
	if got := truncateUTF16("abcd", 3); got != "abc" {
		t.Error(got)
	}
	if got := truncateUTF16("a😀", 2); got != "a�" { // a lone high surrogate, as JS slice leaves it
		t.Errorf("%q", got)
	}
}
