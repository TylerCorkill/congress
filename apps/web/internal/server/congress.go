package server

import (
	"bytes"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"os"
	"regexp"
	"slices"
	"strings"
	"time"
	"unicode/utf16"
)

// apiBase is the congress.gov API root: CONGRESS_API_BASE (a fixture server in
// tests and e2e runs), else https://api.congress.gov/v3. No trailing slash.
var apiBase = envBase("CONGRESS_API_BASE", defaultAPIBase)

const defaultAPIBase = "https://api.congress.gov/v3"

// envBase reads a base URL from the environment, without its trailing slashes.
func envBase(name, def string) string {
	if v := strings.TrimSpace(os.Getenv(name)); v != "" {
		def = v
	}
	return strings.TrimRight(def, "/")
}

func APIKey() string {
	if k := os.Getenv("CONGRESS_API_KEY"); k != "" {
		return k
	}
	return "DEMO_KEY"
}

func IsDemoKey() bool { return APIKey() == "DEMO_KEY" }

// AllowedPrefixes are the api.congress.gov endpoints that may be proxied (first path segment).
var AllowedPrefixes = map[string]bool{}

func init() {
	for _, p := range strings.Fields(`bill member law committee congress summaries house-vote
		amendment nomination treaty committee-report committee-print committee-meeting hearing
		house-communication senate-communication house-requirement crsreport
		congressional-record daily-congressional-record bound-congressional-record`) {
		AllowedPrefixes[p] = true
	}
}

// Path segments arrive decoded, so "..%2F" arrives as "../": allow only plain ID characters.
var plainSegment = regexp.MustCompile(`^[A-Za-z0-9_-][A-Za-z0-9._-]*$`)

// CheckPath validates the proxied path segments and returns the API path.
func CheckPath(segs []string) (string, error) {
	if len(segs) == 0 || !AllowedPrefixes[segs[0]] {
		return "", Errorf(http.StatusBadRequest, "Endpoint not allowed")
	}
	for _, s := range segs {
		if !plainSegment.MatchString(s) || strings.Contains(s, "..") {
			return "", Errorf(http.StatusBadRequest, "Endpoint not allowed")
		}
	}
	return strings.TrimRight(strings.Join(segs, "/"), "/"), nil
}

var client = &http.Client{Timeout: 2 * time.Minute}

// CongressAPI GETs an api.congress.gov path as JSON, through the disk cache.
// format=json is always sent (the API defaults to XML) and the key is added
// here, server-side. params holds one value per name. An uncached fetch first
// spends one of v's upstream tokens (limit.go).
func CongressAPI(v *Visitor, apiPath string, params map[string]string, fresh bool) (Fetched, error) {
	return congressAPI(apiPath, params, fresh, v.Upstream)
}

// congressAPI is CongressAPI with before, if set, called before each upstream request
// (not for cache hits); its error is returned instead of fetching. The fingerprint
// build paces itself with it.
func congressAPI(apiPath string, params map[string]string, fresh bool, before func() error) (Fetched, error) {
	q := map[string]string{}
	for k, v := range params {
		q[k] = v
	}
	q["format"] = "json"
	delete(q, "api_key")
	delete(q, "fresh")
	qs := encodeSorted(q)
	return Cached(apiPath+"?"+qs, TTLFor(apiPath), fresh, func() (json.RawMessage, error) {
		if before != nil {
			if err := before(); err != nil {
				return nil, err
			}
		}
		u := fmt.Sprintf("%s/%s?%s&api_key=%s", apiBase, apiPath, qs, formEscape(APIKey()))
		req, err := http.NewRequest(http.MethodGet, u, nil)
		if err != nil {
			// A malformed CONGRESS_API_BASE: the parse error quotes the URL, key included.
			return nil, fmt.Errorf("bad upstream URL: %w", stripURL(err))
		}
		req.Header.Set("Accept", "application/json")
		res, err := client.Do(req)
		if err != nil {
			return nil, fmt.Errorf("fetch failed: %w", stripURL(err))
		}
		defer res.Body.Close()
		text, err := io.ReadAll(res.Body)
		if err != nil {
			return nil, fmt.Errorf("reading %s: %w", apiPath, stripURL(err))
		}
		if res.StatusCode < 200 || res.StatusCode > 299 {
			return nil, &HttpError{Status: res.StatusCode, Message: upstreamMessage(res.StatusCode, text), RetryAfter: res.Header.Get("Retry-After")}
		}
		if !json.Valid(text) {
			return nil, fmt.Errorf("api.congress.gov returned invalid JSON for %s", apiPath)
		}
		return json.RawMessage(text), nil
	})
}

// stripURL drops the request URL from a transport error, since it carries the key.
func stripURL(err error) error {
	var ue *url.Error
	if errors.As(err, &ue) {
		return ue.Err
	}
	return err
}

// upstreamMessage picks the error message out of a failed congress.gov
// response: error.message, else error, else the first 300 characters.
func upstreamMessage(status int, text []byte) string {
	if status == http.StatusTooManyRequests {
		if IsDemoKey() {
			return "Rate limit hit (DEMO_KEY allows ~10 requests/hour; add CONGRESS_API_KEY to apps/web/.env)."
		}
		return "Rate limit hit (try again shortly)."
	}
	msg := truncateUTF16(string(text), 300)
	var j map[string]json.RawMessage
	if json.Unmarshal(text, &j) != nil {
		return msg
	}
	pick := j["error"]
	var e map[string]json.RawMessage
	if json.Unmarshal(pick, &e) == nil && truthy(e["message"]) {
		pick = e["message"]
	}
	if !truthy(pick) {
		return msg
	}
	var s string
	if json.Unmarshal(pick, &s) == nil {
		return s
	}
	var buf bytes.Buffer
	if json.Compact(&buf, pick) != nil {
		return msg
	}
	return buf.String()
}

// truthy reports whether a JSON value is truthy in JavaScript.
func truthy(raw json.RawMessage) bool {
	switch s := string(bytes.TrimSpace(raw)); s {
	case "", "null", "false", `""`:
		return false
	default:
		var f float64
		if json.Unmarshal(raw, &f) == nil {
			return f != 0
		}
		return true
	}
}

func truncateUTF16(s string, n int) string {
	u := utf16.Encode([]rune(s))
	if len(u) <= n {
		return s
	}
	return string(utf16.Decode(u[:n]))
}

// ParseQuery parses a raw query string like URLSearchParams, keeping the last
// value of a repeated name (as Object.fromEntries does). Unlike url.ParseQuery
// it accepts ";" and invalid percent escapes as literal text.
func ParseQuery(raw string) map[string]string {
	q := map[string]string{}
	for _, pair := range strings.Split(raw, "&") {
		if pair == "" {
			continue
		}
		k, v, _ := strings.Cut(pair, "=")
		q[formUnescape(k)] = formUnescape(v)
	}
	return q
}

func formUnescape(s string) string {
	s = strings.ReplaceAll(s, "+", " ")
	var b []byte
	for i := 0; i < len(s); i++ {
		if s[i] == '%' && i+2 < len(s) && isHex(s[i+1]) && isHex(s[i+2]) {
			b = append(b, unhex(s[i+1])<<4|unhex(s[i+2]))
			i += 2
			continue
		}
		b = append(b, s[i])
	}
	return strings.ToValidUTF8(string(b), "�")
}

func isHex(c byte) bool {
	return '0' <= c && c <= '9' || 'a' <= c && c <= 'f' || 'A' <= c && c <= 'F'
}

func unhex(c byte) byte {
	switch {
	case c <= '9':
		return c - '0'
	case c >= 'a':
		return c - 'a' + 10
	}
	return c - 'A' + 10
}

// encodeSorted serializes params like URLSearchParams after sort(): names in
// UTF-16 code unit order, application/x-www-form-urlencoded.
func encodeSorted(q map[string]string) string {
	keys := make([]string, 0, len(q))
	for k := range q {
		keys = append(keys, k)
	}
	slices.SortFunc(keys, func(a, b string) int {
		return slices.Compare(utf16.Encode([]rune(a)), utf16.Encode([]rune(b)))
	})
	parts := make([]string, len(keys))
	for i, k := range keys {
		parts[i] = formEscape(k) + "=" + formEscape(q[k])
	}
	return strings.Join(parts, "&")
}

// formEscape keeps ASCII letters, digits and *-._, turns spaces into +, and
// percent-encodes every other UTF-8 byte.
func formEscape(s string) string {
	var b strings.Builder
	for _, c := range []byte(s) {
		switch {
		case 'a' <= c && c <= 'z', 'A' <= c && c <= 'Z', '0' <= c && c <= '9', strings.IndexByte("*-._", c) >= 0:
			b.WriteByte(c)
		case c == ' ':
			b.WriteByte('+')
		default:
			fmt.Fprintf(&b, "%%%02X", c)
		}
	}
	return b.String()
}
