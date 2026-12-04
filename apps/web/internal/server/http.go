// Package server holds the code shared by the Go Route Handlers in app/api:
// the congress.gov proxy, the disk cache, the senate.gov XML parser, and the
// {error} JSON responses.
package server

import (
	"bytes"
	"encoding/json"
	"errors"
	"log"
	"math"
	"net/http"
	"strconv"
	"strings"
	"time"
)

// HttpError is an error with the HTTP status to respond with. RetryAfter (an
// upstream 429's Retry-After), if set, is passed on as that header.
type HttpError struct {
	Status     int
	Message    string
	RetryAfter string
}

func (e *HttpError) Error() string { return e.Message }

func Errorf(status int, msg string) error { return &HttpError{Status: status, Message: msg} }

// Serve is Handle for an API route: it admits the request under the per-client
// limits (limit.go), 429 if it's over, and passes fn the request's Visitor, whose
// Upstream() a route calls before each uncached fetch (CongressAPI does).
func Serve(w http.ResponseWriter, r *http.Request, fn func(v *Visitor) (any, error)) {
	v, err := admit(r)
	defer countRequest(v)
	Handle(w, func() (any, error) {
		if err != nil {
			return nil, err
		}
		return fn(v)
	})
}

// Handle runs fn and writes its value as JSON (Cache-Control: no-store), or an
// error as {"error": msg} with the HttpError's status (500 for anything else).
// A json.RawMessage value is sent as is; a Fetched value is sent as its body,
// with X-Fetched-At (Unix ms) and X-Cache-TTL (seconds) headers.
func Handle(w http.ResponseWriter, fn func() (any, error)) {
	v, err := fn()
	if f, ok := v.(Fetched); ok && err == nil {
		w.Header().Set("X-Fetched-At", strconv.FormatInt(f.At.UnixMilli(), 10))
		w.Header().Set("X-Cache-TTL", strconv.FormatInt(int64(f.TTL/time.Second), 10))
		v = f.Body
	}
	var body []byte
	if err == nil {
		body, err = marshal(v)
	}
	if err != nil {
		status := http.StatusInternalServerError
		var he *HttpError
		if errors.As(err, &he) {
			status = he.Status
			if he.RetryAfter != "" {
				w.Header().Set("Retry-After", he.RetryAfter)
			}
		}
		if status >= 500 {
			log.Printf("api error: %v", err)
		}
		writeJSON(w, status, map[string]string{"error": err.Error()})
		return
	}
	w.Header().Set("Cache-Control", "no-store")
	w.Header().Set("Content-Type", "application/json")
	if _, ok := v.(FingerprintPending); ok {
		// Still building: the client polls until the 200.
		w.WriteHeader(http.StatusAccepted)
	}
	w.Write(body)
}

func writeJSON(w http.ResponseWriter, status int, v any) {
	body, _ := marshal(v)
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	w.Write(body)
}

// JSON marshals a producer's result for Cached: JSON(SenateVote(c, s, r)).
func JSON[T any](v T, err error) (json.RawMessage, error) {
	if err != nil {
		return nil, err
	}
	return marshal(v)
}

// marshal is json.Marshal without HTML escaping (<, >, & are kept as is, like
// JSON.stringify) and without the encoder's trailing newline.
func marshal(v any) ([]byte, error) {
	var buf bytes.Buffer
	enc := json.NewEncoder(&buf)
	enc.SetEscapeHTML(false)
	if err := enc.Encode(v); err != nil {
		return nil, err
	}
	return bytes.TrimSuffix(buf.Bytes(), []byte("\n")), nil
}

// Int parses a positive integer path parameter the way the JavaScript handlers
// did with Number(): surrounding spaces, "1e2", "17.0" and "0x11" are accepted.
func Int(s string) (int, error) {
	n := jsNumber(s) // NaN and ±Inf fail the check below
	if n != math.Trunc(n) || n <= 0 || n > 1<<53 {
		return 0, Errorf(http.StatusBadRequest, "Invalid number: "+s)
	}
	return int(n), nil
}

// jsNumber converts a string like JavaScript's Number(): "" is 0, anything
// unparseable is NaN.
func jsNumber(s string) float64 {
	t := strings.TrimSpace(s)
	if t == "" {
		return 0
	}
	if len(t) > 2 && t[0] == '0' && strings.ContainsRune("xXoObB", rune(t[1])) {
		if u, err := strconv.ParseUint(t, 0, 64); err == nil && !strings.Contains(t, "_") {
			return float64(u)
		}
		return math.NaN()
	}
	// ParseFloat also takes Go's digit separators ("1_000") and hex floats ("+0x1p4"),
	// which Number() doesn't.
	if strings.ContainsAny(t, "_xX") {
		return math.NaN()
	}
	if f, err := strconv.ParseFloat(t, 64); err == nil || errors.Is(err, strconv.ErrRange) {
		return f
	}
	return math.NaN()
}
