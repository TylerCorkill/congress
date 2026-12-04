package server

import (
	"errors"
	"net"
	"net/http"
	"net/url"
	"strings"
	"sync/atomic"
	"testing"
)

func TestCheckPath(t *testing.T) {
	tests := []struct {
		name string
		segs []string
		want string
		ok   bool
	}{
		{"bill", []string{"bill", "119", "hr", "1"}, "bill/119/hr/1", true},
		{"dots inside", []string{"member", "A000.1"}, "member/A000.1", true},
		{"underscore start", []string{"bill", "_x"}, "bill/_x", true},
		{"empty", nil, "", false},
		{"unknown prefix", []string{"secrets", "1"}, "", false},
		{"dotdot", []string{"bill", "..", "member"}, "", false},
		{"dotdot inside", []string{"bill", "a..b"}, "", false},
		{"leading dot", []string{"bill", ".env"}, "", false},
		{"empty segment", []string{"bill", ""}, "", false},
		{"slash", []string{"bill", "a/b"}, "", false},
		{"space", []string{"bill", "a b"}, "", false},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			got, err := CheckPath(tt.segs)
			if (err == nil) != tt.ok || got != tt.want {
				t.Errorf("CheckPath(%q) = %q, %v; want %q, ok=%v", tt.segs, got, err, tt.want, tt.ok)
			}
			var he *HttpError
			if err != nil && (!errors.As(err, &he) || he.Status != http.StatusBadRequest) {
				t.Errorf("error = %v, want a 400", err)
			}
		})
	}
}

func TestAPIKey(t *testing.T) {
	t.Setenv("CONGRESS_API_KEY", "abc")
	if APIKey() != "abc" || IsDemoKey() {
		t.Errorf("APIKey() = %q, IsDemoKey() = %v", APIKey(), IsDemoKey())
	}
	t.Setenv("CONGRESS_API_KEY", "")
	if APIKey() != "DEMO_KEY" || !IsDemoKey() {
		t.Errorf("APIKey() = %q, IsDemoKey() = %v", APIKey(), IsDemoKey())
	}
}

func TestParseQuery(t *testing.T) {
	tests := []struct {
		raw  string
		want map[string]string
	}{
		{"", map[string]string{}},
		{"a=1&b=2", map[string]string{"a": "1", "b": "2"}},
		{"a=1&a=2", map[string]string{"a": "2"}},
		{"&&a=1&", map[string]string{"a": "1"}},
		{"a", map[string]string{"a": ""}},
		{"=x", map[string]string{"": "x"}},
		{"a=b=c", map[string]string{"a": "b=c"}},
		{"q=a+b%20c", map[string]string{"q": "a b c"}},
		{"a+b=c", map[string]string{"a b": "c"}},
		{"a=%zz&b=%4", map[string]string{"a": "%zz", "b": "%4"}},
		{"a=%41%62%7E", map[string]string{"a": "Ab~"}},
		{"a=%4", map[string]string{"a": "%4"}},
		{"a=%e2%82%ac", map[string]string{"a": "€"}},
		{"a=%ff", map[string]string{"a": "�"}},
		{"a=1;b=2", map[string]string{"a": "1;b=2"}},
	}
	for _, tt := range tests {
		got := ParseQuery(tt.raw)
		if len(got) != len(tt.want) {
			t.Errorf("ParseQuery(%q) = %v, want %v", tt.raw, got, tt.want)
			continue
		}
		for k, v := range tt.want {
			if got[k] != v {
				t.Errorf("ParseQuery(%q)[%q] = %q, want %q", tt.raw, k, got[k], v)
			}
		}
	}
}

func TestEncodeSorted(t *testing.T) {
	tests := []struct {
		name string
		in   map[string]string
		want string
	}{
		{"empty", map[string]string{}, ""},
		{"sorted by name", map[string]string{"b": "2", "a": "1", "C": "3"}, "C=3&a=1&b=2"},
		{"space and unreserved", map[string]string{"q": "a b*c-d.e_f~"}, "q=a+b*c-d.e_f%7E"},
		{"utf8", map[string]string{"q": "é€"}, "q=%C3%A9%E2%82%AC"},
		{"reserved", map[string]string{"a&b": "c=d/e?"}, "a%26b=c%3Dd%2Fe%3F"},
		// URLSearchParams.sort orders by UTF-16 code unit: an astral character
		// (surrogate D83D) sorts before U+FF5E, though its code point is larger.
		{"utf16 order", map[string]string{"～": "1", "\U0001F600": "2"}, "%F0%9F%98%80=2&%EF%BD%9E=1"},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			if got := encodeSorted(tt.in); got != tt.want {
				t.Errorf("encodeSorted = %q, want %q", got, tt.want)
			}
		})
	}
}

func TestTruncateUTF16(t *testing.T) {
	tests := []struct {
		in   string
		n    int
		want string
	}{
		{"hello", 10, "hello"},
		{"hello", 5, "hello"},
		{"hello", 3, "hel"},
		{"a\U0001F600b", 4, "a\U0001F600b"},
		{"a\U0001F600b", 3, "a\U0001F600"},
		{"a\U0001F600b", 2, "a�"}, // cut inside a surrogate pair
	}
	for _, tt := range tests {
		if got := truncateUTF16(tt.in, tt.n); got != tt.want {
			t.Errorf("truncateUTF16(%q, %d) = %q, want %q", tt.in, tt.n, got, tt.want)
		}
	}
}

func TestTruthy(t *testing.T) {
	tests := map[string]bool{
		"":        false,
		"null":    false,
		" null ":  false,
		"false":   false,
		`""`:      false,
		"0":       false,
		"0.0":     false,
		"1":       true,
		"-2.5":    true,
		"true":    true,
		`"x"`:     true,
		"[]":      true,
		"{}":      true,
		`{"a":1}`: true,
	}
	for in, want := range tests {
		if got := truthy([]byte(in)); got != want {
			t.Errorf("truthy(%q) = %v, want %v", in, got, want)
		}
	}
}

func TestUpstreamMessage(t *testing.T) {
	long := strings.Repeat("x", 400)
	tests := []struct {
		name   string
		status int
		text   string
		key    string
		want   string
	}{
		{"429 demo", 429, "", "", "Rate limit hit (DEMO_KEY allows ~10 requests/hour; add CONGRESS_API_KEY to apps/web/.env)."},
		{"429 key", 429, "", "k", "Rate limit hit (try again shortly)."},
		{"error.message", 400, `{"error":{"message":"bad param"}}`, "k", "bad param"},
		{"error string", 400, `{"error":"plain"}`, "k", "plain"},
		{"error object without message", 400, `{"error": {"code": 7,  "x": [1, 2]}}`, "k", `{"code":7,"x":[1,2]}`},
		{"error object with empty message", 400, `{"error":{"message":""}}`, "k", `{"message":""}`},
		{"error number", 400, `{"error": 5}`, "k", "5"},
		{"error null", 500, `{"error":null}`, "k", `{"error":null}`},
		{"error false", 500, `{"error":false}`, "k", `{"error":false}`},
		{"error zero", 500, `{"error":0}`, "k", `{"error":0}`},
		{"no error key", 500, `{"other":1}`, "k", `{"other":1}`},
		{"not an object", 500, `[1,2]`, "k", `[1,2]`},
		{"not JSON", 502, "<html>Bad Gateway</html>", "k", "<html>Bad Gateway</html>"},
		{"truncated", 500, long, "k", long[:300]},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			t.Setenv("CONGRESS_API_KEY", tt.key)
			if got := upstreamMessage(tt.status, []byte(tt.text)); got != tt.want {
				t.Errorf("upstreamMessage = %q, want %q", got, tt.want)
			}
		})
	}
}

func TestStripURL(t *testing.T) {
	inner := errors.New("connection refused")
	if got := stripURL(&url.Error{Op: "Get", URL: "http://x/?api_key=secret", Err: inner}); got != inner {
		t.Errorf("stripURL(url.Error) = %v", got)
	}
	plain := errors.New("plain")
	if got := stripURL(plain); got != plain {
		t.Errorf("stripURL(plain) = %v", got)
	}
}

func TestCongressAPI(t *testing.T) {
	setup(t)
	var calls atomic.Int32
	var gotURL, gotAccept string
	upstreamServer(t, http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		calls.Add(1)
		gotURL = r.URL.String()
		gotAccept = r.Header.Get("Accept")
		w.Write([]byte(`{"ok":true}`))
	}))

	params := map[string]string{"limit": "5", "api_key": "mine", "fresh": "1", "q": "a b"}
	f, err := CongressAPI(nil, "bill/119", params, false)
	if err != nil {
		t.Fatal(err)
	}
	if string(f.Body) != `{"ok":true}` {
		t.Errorf("body = %s", f.Body)
	}
	if want := "/v3/bill/119?format=json&limit=5&q=a+b&api_key=test-key"; gotURL != want {
		t.Errorf("upstream URL = %q, want %q", gotURL, want)
	}
	if gotAccept != "application/json" {
		t.Errorf("Accept = %q", gotAccept)
	}
	if params["api_key"] != "mine" {
		t.Error("CongressAPI modified params")
	}

	// A second call is served from the cache, a fresh one is not.
	if _, err := CongressAPI(nil, "bill/119", params, false); err != nil || calls.Load() != 1 {
		t.Errorf("cache hit: err=%v calls=%d", err, calls.Load())
	}
	if _, err := CongressAPI(nil, "bill/119", params, true); err != nil || calls.Load() != 2 {
		t.Errorf("fresh: err=%v calls=%d", err, calls.Load())
	}
}

func TestCongressAPIUpstreamLimit(t *testing.T) {
	setup(t)
	swap(t, &upstreamLimit, limit{rate: 1, burst: 1})
	var calls atomic.Int32
	upstreamServer(t, http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		calls.Add(1)
		w.Write([]byte(`{}`))
	}))
	v := &Visitor{key: "v"}
	if _, err := CongressAPI(v, "bill/1", nil, false); err != nil {
		t.Fatal(err)
	}
	_, err := CongressAPI(v, "bill/2", nil, false)
	var he *HttpError
	if !errors.As(err, &he) || he.Status != http.StatusTooManyRequests {
		t.Fatalf("err = %v, want 429", err)
	}
	if calls.Load() != 1 || v.upstream != 2 {
		t.Errorf("calls = %d, v.upstream = %d", calls.Load(), v.upstream)
	}
	// A cache hit spends no token.
	if _, err := CongressAPI(v, "bill/1", nil, false); err != nil {
		t.Errorf("cache hit: %v", err)
	}
}

func TestCongressAPIErrors(t *testing.T) {
	setup(t)
	tests := []struct {
		name       string
		handler    http.HandlerFunc
		status     int // 0: not an HttpError
		message    string
		retryAfter string
	}{
		{"429 passes Retry-After", func(w http.ResponseWriter, r *http.Request) {
			w.Header().Set("Retry-After", "42")
			w.WriteHeader(429)
		}, 429, "Rate limit hit (try again shortly).", "42"},
		{"500 with message", func(w http.ResponseWriter, r *http.Request) {
			w.WriteHeader(500)
			w.Write([]byte(`{"error":{"message":"boom"}}`))
		}, 500, "boom", ""},
		{"300 is an error", func(w http.ResponseWriter, r *http.Request) {
			w.WriteHeader(304)
		}, 304, "", ""},
		{"invalid JSON", func(w http.ResponseWriter, r *http.Request) {
			w.Write([]byte(`<xml/>`))
		}, 0, "api.congress.gov returned invalid JSON for bill/9", ""},
		{"truncated body", func(w http.ResponseWriter, r *http.Request) {
			w.Header().Set("Content-Length", "100")
			w.Write([]byte(`{"a"`))
			conn, _, _ := w.(http.Hijacker).Hijack()
			conn.Close()
		}, 0, "reading bill/9: unexpected EOF", ""},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			upstreamServer(t, tt.handler)
			_, err := CongressAPI(nil, "bill/9", nil, true)
			if err == nil {
				t.Fatal("no error")
			}
			var he *HttpError
			if tt.status == 0 {
				if errors.As(err, &he) || err.Error() != tt.message {
					t.Errorf("err = %v, want plain %q", err, tt.message)
				}
				return
			}
			if !errors.As(err, &he) || he.Status != tt.status || he.Message != tt.message || he.RetryAfter != tt.retryAfter {
				t.Errorf("err = %#v, want %d %q retry %q", err, tt.status, tt.message, tt.retryAfter)
			}
		})
	}
}

func TestCongressAPITransportErrors(t *testing.T) {
	setup(t)
	// A closed port: the error must not carry the URL (and the key in it).
	l, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	addr := l.Addr().String()
	l.Close()
	swap(t, &apiBase, "http://"+addr+"/v3")
	_, err = CongressAPI(nil, "bill/1", nil, true)
	if err == nil || !strings.HasPrefix(err.Error(), "fetch failed: ") || strings.Contains(err.Error(), "test-key") {
		t.Errorf("err = %v", err)
	}

	// An unusable URL.
	swap(t, &apiBase, "http://[::1")
	if _, err = CongressAPI(nil, "bill/1", nil, true); err == nil {
		t.Error("bad URL: no error")
	}
}

func TestCongressAPIBeforeHook(t *testing.T) {
	setup(t)
	var calls atomic.Int32
	upstreamServer(t, http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		calls.Add(1)
		w.Write([]byte(`{}`))
	}))
	boom := errors.New("no tokens")
	if _, err := congressAPI("bill/1", nil, true, func() error { return boom }); err != boom {
		t.Errorf("err = %v", err)
	}
	if calls.Load() != 0 {
		t.Error("fetched despite the hook error")
	}
	if _, err := congressAPI("bill/1", nil, true, nil); err != nil || calls.Load() != 1 {
		t.Errorf("nil hook: err=%v calls=%d", err, calls.Load())
	}
}
