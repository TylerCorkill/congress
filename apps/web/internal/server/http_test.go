package server

import (
	"encoding/json"
	"errors"
	"math"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"
)

func handle(fn func() (any, error)) *httptest.ResponseRecorder {
	w := httptest.NewRecorder()
	Handle(w, fn)
	return w
}

func TestHandleValue(t *testing.T) {
	w := handle(func() (any, error) { return map[string]string{"a": "<b>&"}, nil })
	if w.Code != 200 || w.Body.String() != `{"a":"<b>&"}` {
		t.Errorf("%d %q", w.Code, w.Body.String())
	}
	if w.Header().Get("Cache-Control") != "no-store" || w.Header().Get("Content-Type") != "application/json" {
		t.Errorf("headers = %v", w.Header())
	}
	if w.Header().Get("X-Fetched-At") != "" {
		t.Error("X-Fetched-At on a plain value")
	}
}

func TestHandleFetched(t *testing.T) {
	at := time.UnixMilli(1700000000123)
	w := handle(func() (any, error) {
		return Fetched{Body: json.RawMessage(`{"x":1}`), At: at, TTL: 90*time.Second + 500*time.Millisecond}, nil
	})
	if w.Code != 200 || w.Body.String() != `{"x":1}` {
		t.Errorf("%d %q", w.Code, w.Body.String())
	}
	if got := w.Header().Get("X-Fetched-At"); got != "1700000000123" {
		t.Errorf("X-Fetched-At = %q", got)
	}
	if got := w.Header().Get("X-Cache-TTL"); got != "90" {
		t.Errorf("X-Cache-TTL = %q", got)
	}
}

func TestHandlePending(t *testing.T) {
	w := handle(func() (any, error) { return FingerprintPending{true, 3, 10}, nil })
	if w.Code != http.StatusAccepted || w.Body.String() != `{"building":true,"done":3,"total":10}` {
		t.Errorf("%d %q", w.Code, w.Body.String())
	}
	if w.Header().Get("Content-Type") != "application/json" {
		t.Errorf("Content-Type = %q", w.Header().Get("Content-Type"))
	}
}

func TestHandleErrors(t *testing.T) {
	lb := setup(t)
	tests := []struct {
		name       string
		fn         func() (any, error)
		status     int
		body       string
		retryAfter string
		logged     bool
	}{
		{"errorf", func() (any, error) { return nil, Errorf(404, "Not here") }, 404, `{"error":"Not here"}`, "", false},
		{"retry after", func() (any, error) {
			return nil, &HttpError{Status: 429, Message: "slow down", RetryAfter: "12"}
		}, 429, `{"error":"slow down"}`, "12", false},
		{"wrapped", func() (any, error) { return nil, errors.Join(errors.New("x"), Errorf(400, "bad")) }, 400, `{"error":"x\nbad"}`, "", false},
		{"plain error is a 500", func() (any, error) { return nil, errors.New("kaboom") }, 500, `{"error":"kaboom"}`, "", true},
		{"unmarshalable value", func() (any, error) { return make(chan int), nil }, 500, `{"error":"json: unsupported type: chan int"}`, "", true},
		{"invalid raw body", func() (any, error) {
			return Fetched{Body: json.RawMessage("nope"), At: time.Now()}, nil
		}, 500, "", "", true},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			before := len(lb.String())
			w := handle(tt.fn)
			if w.Code != tt.status {
				t.Errorf("status = %d, want %d", w.Code, tt.status)
			}
			if tt.body != "" && w.Body.String() != tt.body {
				t.Errorf("body = %q, want %q", w.Body.String(), tt.body)
			}
			if w.Header().Get("Retry-After") != tt.retryAfter {
				t.Errorf("Retry-After = %q", w.Header().Get("Retry-After"))
			}
			if w.Header().Get("Content-Type") != "application/json" {
				t.Errorf("Content-Type = %q", w.Header().Get("Content-Type"))
			}
			if w.Header().Get("Cache-Control") != "" {
				t.Errorf("errors must not set Cache-Control: %q", w.Header().Get("Cache-Control"))
			}
			if logged := len(lb.String()) > before; logged != tt.logged {
				t.Errorf("logged = %v, want %v", logged, tt.logged)
			}
		})
	}
}

func TestServe(t *testing.T) {
	setup(t)
	called := 0
	var seen *Visitor
	h := func(w http.ResponseWriter, r *http.Request) {
		Serve(w, r, func(v *Visitor) (any, error) {
			called++
			seen = v
			return map[string]int{"ok": 1}, nil
		})
	}
	w := get(h, "/", func(r *http.Request) { r.Header.Set("X-Congress-Client", "mobile/1.0") })
	if w.Code != 200 || w.Body.String() != `{"ok":1}` || called != 1 {
		t.Errorf("%d %q called %d", w.Code, w.Body.String(), called)
	}
	if seen.key != "203.0.113.9" || seen.client != "mobile/1.0" {
		t.Errorf("visitor = %+v", seen)
	}
	counts := stats["mobile/1.0"]
	if counts == nil || counts.requests != 1 {
		t.Errorf("stats = %+v", stats)
	}

	// Over the request limit: 429 with Retry-After, and fn is not called.
	swap(t, &requestLimit, limit{rate: 1.0 / 60, burst: 1})
	swap(t, &visitors, map[string]*visitorState{})
	get(h, "/")
	called = 0
	w = get(h, "/")
	if w.Code != 429 || called != 0 || w.Header().Get("Retry-After") == "" {
		t.Errorf("limited: %d called %d headers %v", w.Code, called, w.Header())
	}
}

func TestJSON(t *testing.T) {
	raw, err := JSON(map[string]string{"a": "&"}, nil)
	if err != nil || string(raw) != `{"a":"&"}` {
		t.Errorf("JSON = %s, %v", raw, err)
	}
	boom := errors.New("boom")
	if _, err := JSON((*int)(nil), boom); err != boom {
		t.Errorf("err = %v", err)
	}
	if _, err := JSON(make(chan int), nil); err == nil {
		t.Error("expected a marshal error")
	}
}

func TestInt(t *testing.T) {
	tests := []struct {
		in   string
		want int
		ok   bool
	}{
		{"119", 119, true},
		{" 7 ", 7, true},
		{"1e2", 100, true},
		{"17.0", 17, true},
		{"0x11", 17, true},
		{"0X11", 17, true},
		{"0b101", 5, true},
		{"0o17", 15, true},
		{"9007199254740992", 1 << 53, true},
		{"9007199254740994", 0, false},
		{"0", 0, false},
		{"", 0, false},
		{"-1", 0, false},
		{"1.5", 0, false},
		{"abc", 0, false},
		{"NaN", 0, false},
		{"Infinity", 0, false},
		{"1e999", 0, false},
		{"0x", 0, false},
		{"0xZZ", 0, false},
		{"0x_1", 0, false},
	}
	for _, tt := range tests {
		got, err := Int(tt.in)
		if (err == nil) != tt.ok || got != tt.want {
			t.Errorf("Int(%q) = %d, %v; want %d, ok=%v", tt.in, got, err, tt.want, tt.ok)
		}
		var he *HttpError
		if err != nil && (!errors.As(err, &he) || he.Status != 400 || he.Message != "Invalid number: "+tt.in) {
			t.Errorf("Int(%q) error = %v", tt.in, err)
		}
	}
}

func TestJSNumber(t *testing.T) {
	if got := jsNumber(""); got != 0 {
		t.Errorf(`jsNumber("") = %v`, got)
	}
	if got := jsNumber("  "); got != 0 {
		t.Errorf(`jsNumber("  ") = %v`, got)
	}
	if got := jsNumber("1e999"); !math.IsInf(got, 1) {
		t.Errorf("jsNumber(1e999) = %v", got)
	}
	if got := jsNumber("x"); !math.IsNaN(got) {
		t.Errorf("jsNumber(x) = %v", got)
	}
	if got := jsNumber("-0.5"); got != -0.5 {
		t.Errorf("jsNumber(-0.5) = %v", got)
	}
}
