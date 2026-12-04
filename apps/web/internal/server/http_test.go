package server

import (
	"encoding/json"
	"errors"
	"fmt"
	"math"
	"net/http"
	"strings"
	"testing"
	"time"
)

func TestHandle(t *testing.T) {
	log := captureLog(t)
	at := time.UnixMilli(1772366400123)
	for _, c := range []struct {
		name    string
		v       any
		err     error
		status  int
		body    string
		headers map[string]string
	}{
		{"value", map[string]any{"a": "<&>", "b": []int{1}}, nil, 200, `{"a":"<&>","b":[1]}`,
			map[string]string{"Cache-Control": "no-store", "Content-Type": "application/json", "X-Fetched-At": "", "Retry-After": ""}},
		{"raw", json.RawMessage(`{"x": 1}`), nil, 200, `{"x":1}`, map[string]string{"Cache-Control": "no-store"}},
		{"nil", nil, nil, 200, `null`, nil},
		{"fetched", Fetched{json.RawMessage(`[1,2]`), at, 30*time.Minute + 999*time.Millisecond}, nil, 200, `[1,2]`,
			map[string]string{"X-Fetched-At": "1772366400123", "X-Cache-TTL": "1800", "Cache-Control": "no-store"}},
		{"pending", FingerprintPending{true, 3, 550}, nil, 202, `{"building":true,"done":3,"total":550}`,
			map[string]string{"Cache-Control": "no-store", "Content-Type": "application/json"}},
		{"Errorf", nil, Errorf(404, "No such bill"), 404, `{"error":"No such bill"}`,
			map[string]string{"Content-Type": "application/json", "Cache-Control": "", "Retry-After": ""}},
		{"wrapped", nil, fmt.Errorf("outer: %w", Errorf(400, "inner")), 400, `{"error":"outer: inner"}`, nil},
		{"retry", nil, &HttpError{429, "Slow down", "42"}, 429, `{"error":"Slow down"}`, map[string]string{"Retry-After": "42"}},
		{"plain", nil, errors.New("disk on fire"), 500, `{"error":"disk on fire"}`, nil},
		{"error wins over a value", Fetched{At: at}, Errorf(502, "bad gateway"), 502, `{"error":"bad gateway"}`, map[string]string{"X-Fetched-At": ""}},
		{"unmarshallable", make(chan int), nil, 500, `{"error":"json: unsupported type: chan int"}`, map[string]string{"Cache-Control": ""}},
	} {
		w := get(func(w http.ResponseWriter, _ *http.Request) {
			Handle(w, func() (any, error) { return c.v, c.err })
		}, "/", nil)
		if w.Code != c.status || w.Body.String() != c.body {
			t.Errorf("%s: %d %s, want %d %s", c.name, w.Code, w.Body, c.status, c.body)
		}
		for k, v := range c.headers {
			if got := w.Header().Get(k); got != v {
				t.Errorf("%s: %s = %q, want %q", c.name, k, got, v)
			}
		}
	}
	// Server errors are logged, client errors aren't.
	if !strings.Contains(log.String(), "api error: disk on fire") || strings.Contains(log.String(), "No such bill") || !strings.Contains(log.String(), "bad gateway") {
		t.Errorf("log %q", log.String())
	}
}

func TestServe(t *testing.T) {
	isolate(t)
	t.Setenv("API_RATE_LIMIT", "1")
	resetLimits()
	called := 0
	h := func(w http.ResponseWriter, r *http.Request) {
		Serve(w, r, func(v *Visitor) (any, error) {
			called++
			if v.key != "192.0.2.1" || v.client != "ios/2" {
				t.Errorf("visitor %+v", v)
			}
			return map[string]bool{"ok": true}, nil
		})
	}
	hdr := map[string]string{"X-Congress-Client": "ios/2"}
	if w := get(h, "/", hdr); w.Code != 200 || w.Body.String() != `{"ok":true}` {
		t.Errorf("first: %d %s", w.Code, w.Body)
	}
	w := get(h, "/", hdr)
	if w.Code != 429 || w.Header().Get("Retry-After") != "60" || called != 1 {
		t.Errorf("second: %d %q called=%d", w.Code, w.Header().Get("Retry-After"), called)
	}
	if want := `{"error":"Rate limit hit: too many requests from this address (try again in 60s)."}`; w.Body.String() != want {
		t.Errorf("429 body %s", w.Body)
	}
	statsMu.Lock()
	c := *stats["ios/2"]
	statsMu.Unlock()
	if c != (clientCounts{requests: 2, limited: 1}) {
		t.Errorf("counts %+v", c)
	}
}

func TestServeProxyEndToEnd(t *testing.T) {
	// The proxy route's path through the package: Serve, CheckPath, ParseQuery,
	// CongressAPI; an upstream 429's Retry-After reaches the client.
	isolate(t)
	newUpstream(t, func(w http.ResponseWriter, r *http.Request) {
		if strings.HasSuffix(r.URL.Path, "/slow") {
			w.Header().Set("Retry-After", "120")
			w.WriteHeader(429)
			return
		}
		w.Write([]byte(`{"bills":[]}`))
	})
	h := func(w http.ResponseWriter, r *http.Request) {
		Serve(w, r, func(v *Visitor) (any, error) {
			p, err := CheckPath(strings.Split(strings.TrimPrefix(r.URL.Path, "/api/cg/"), "/"))
			if err != nil {
				return nil, err
			}
			q := ParseQuery(r.URL.RawQuery)
			return CongressAPI(v, p, q, q["fresh"] == "1")
		})
	}
	w := get(h, "/api/cg/bill/118?limit=1", nil)
	if w.Code != 200 || w.Body.String() != `{"bills":[]}` || w.Header().Get("X-Cache-TTL") != "1800" || w.Header().Get("X-Fetched-At") != "1772366400000" {
		t.Errorf("ok: %d %s %v", w.Code, w.Body, w.Header())
	}
	w = get(h, "/api/cg/bill/slow", nil)
	if w.Code != 429 || w.Header().Get("Retry-After") != "120" || w.Body.String() != `{"error":"Rate limit hit (try again shortly)."}` {
		t.Errorf("429: %d %s %v", w.Code, w.Body, w.Header())
	}
	w = get(h, "/api/cg/fingerprint/118", nil)
	if w.Code != 400 || w.Body.String() != `{"error":"Endpoint not allowed"}` {
		t.Errorf("not allowed: %d %s", w.Code, w.Body)
	}
}

func TestJSON(t *testing.T) {
	if b, err := JSON(map[string]string{"a": "<b>"}, nil); err != nil || string(b) != `{"a":"<b>"}` {
		t.Errorf("%s %v", b, err)
	}
	boom := errors.New("boom")
	if b, err := JSON(1, boom); err != boom || b != nil {
		t.Errorf("%s %v", b, err)
	}
	if _, err := JSON(math.NaN(), nil); err == nil {
		t.Error("NaN marshalled")
	}
}

func TestInt(t *testing.T) {
	// Number(s) in JavaScript, then a positive whole number no bigger than 2^53.
	ok := map[string]int{
		"1": 1, "118": 118, " 12 ": 12, "\t7\n": 7, "1e2": 100, "1E2": 100, "17.0": 17, "17.": 17, "+5": 5,
		"0x11": 17, "0X11": 17, "0o17": 15, "0O17": 15, "0b101": 5, "0B101": 5, "007": 7, "1.5e1": 15,
		"9007199254740992": 1 << 53,
		"9007199254740993": 1 << 53, // Number() rounds it to 2^53 too
	}
	for s, want := range ok {
		if got, err := Int(s); err != nil || got != want {
			t.Errorf("Int(%q) = %d, %v; want %d", s, got, err, want)
		}
	}
	bad := []string{
		"", " ", "0", "-1", "1.5", "abc", "12abc", "1,000", "1_000", "0x", "0x1_0", "0xg", "0b2", "0o8",
		"Infinity", "-Infinity", "1e400", "NaN", "9007199254740994", "0x20000000000002", "-0x11", "+0x11", "+0x1p4", "1_0", "0x1p4", "0x1.8p1", ".", "e5",
		"18446744073709551616000", "0xffffffffffffffffff",
	}
	for _, s := range bad {
		_, err := Int(s)
		var he *HttpError
		if !errors.As(err, &he) || he.Status != 400 || he.Message != "Invalid number: "+s {
			t.Errorf("Int(%q) = %v, want 400", s, err)
		}
	}
}

func TestJSNumber(t *testing.T) {
	for s, want := range map[string]float64{
		"": 0, "  ": 0, "1": 1, "-2.5": -2.5, "0x10": 16, "1e400": math.Inf(1), "-1e400": math.Inf(-1), "Infinity": math.Inf(1),
	} {
		if got := jsNumber(s); got != want {
			t.Errorf("jsNumber(%q) = %v, want %v", s, got, want)
		}
	}
	for _, s := range []string{"x", "0x", "0xz", "1 2"} {
		if got := jsNumber(s); !math.IsNaN(got) {
			t.Errorf("jsNumber(%q) = %v, want NaN", s, got)
		}
	}
}

func TestHttpErrorError(t *testing.T) {
	if (&HttpError{Status: 418, Message: "teapot"}).Error() != "teapot" {
		t.Error("Error()")
	}
}
