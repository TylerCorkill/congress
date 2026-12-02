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
)

// HttpError is an error with the HTTP status to respond with.
type HttpError struct {
	Status  int
	Message string
}

func (e *HttpError) Error() string { return e.Message }

func Errorf(status int, msg string) error { return &HttpError{status, msg} }

// Handle runs fn and writes its value as JSON (Cache-Control: no-store), or an
// error as {"error": msg} with the HttpError's status (500 for anything else).
// A json.RawMessage value is sent as is.
func Handle(w http.ResponseWriter, fn func() (any, error)) {
	v, err := fn()
	var body []byte
	if err == nil {
		body, err = marshal(v)
	}
	if err != nil {
		status := http.StatusInternalServerError
		var he *HttpError
		if errors.As(err, &he) {
			status = he.Status
		}
		if status >= 500 {
			log.Printf("api error: %v", err)
		}
		writeJSON(w, status, map[string]string{"error": err.Error()})
		return
	}
	w.Header().Set("Cache-Control", "no-store")
	w.Header().Set("Content-Type", "application/json")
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
	if f, err := strconv.ParseFloat(t, 64); err == nil || errors.Is(err, strconv.ErrRange) {
		return f
	}
	return math.NaN()
}
