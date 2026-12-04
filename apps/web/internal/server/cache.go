package server

import (
	"crypto/sha1"
	"encoding/hex"
	"encoding/json"
	"log"
	"os"
	"path/filepath"
	"regexp"
	"strconv"
	"strings"
	"time"
)

// Disk cache: <sha1(key)>.json files holding {t, key, body}. It lives under
// .next/cache (Next's own cache dir, kept across builds) rather than in the
// project: the dev server watches project files, and a write per API response
// there would trigger a rebuild and full page reload each time. Next.js starts
// the Go server in the project directory, so the path is relative to it.
// Against another upstream (CONGRESS_API_BASE or SENATE_BASE set, e.g. the fixture
// server) it's a directory of its own, so fixture data never lands in the real cache.
var cacheDir = cacheDirFor(apiBase, senateBase)

func cacheDirFor(api, senate string) string {
	dir := filepath.Join(".next", "cache", "congress-api")
	if api == defaultAPIBase && senate == defaultSenateBase {
		return dir
	}
	h := sha1.Sum([]byte(api + " " + senate))
	return dir + "-" + hex.EncodeToString(h[:4])
}

// now is the clock the cache, the rate limits and CurrentCongress read (a fake one
// in tests).
var now = time.Now

const (
	Hour = time.Hour
	Day  = 24 * time.Hour
)

var (
	rollCallPath = regexp.MustCompile(`^house-vote/\d+/\d+/\d+(/members)?$`)
	recordPath   = regexp.MustCompile(`^daily-congressional-record/\d+/\d+$`)
	fpPath       = regexp.MustCompile(`^fingerprint/v\d+/(\d+)$`)
)

// TTLFor is how long a congress.gov response (or an aggregate built from them, keyed
// by its own path) stays fresh.
func TTLFor(apiPath string) time.Duration {
	if m := fpPath.FindStringSubmatch(apiPath); m != nil {
		// A whole Congress's fingerprint (fingerprint.go): a day while the Congress
		// sits, 30 days once it's over.
		c, _ := strconv.Atoi(m[1])
		if c >= CurrentCongress() {
			return Day
		}
		return 30 * Day
	}
	switch {
	case strings.HasPrefix(apiPath, "member"):
		return Day
	case strings.HasPrefix(apiPath, "congress"):
		return 7 * Day
	// A published roll call or Record issue doesn't change; the charts fetch hundreds.
	case rollCallPath.MatchString(apiPath):
		return 30 * Day
	case recordPath.MatchString(apiPath):
		return 7 * Day
	}
	return 30 * time.Minute
}

type cacheEntry struct {
	T    float64         `json:"t"` // Unix milliseconds
	Key  string          `json:"key"`
	Body json.RawMessage `json:"body"`
}

// Fetched is a JSON body with the time it was produced (fetched upstream) and
// how long the cache keeps it. Handle sends At and TTL as the X-Fetched-At
// (Unix milliseconds) and X-Cache-TTL (seconds) headers.
type Fetched struct {
	Body json.RawMessage
	At   time.Time
	TTL  time.Duration
}

// Cached returns the JSON body cached under key if it is younger than ttl
// (and fresh is false), else produces it and stores it.
func Cached(key string, ttl time.Duration, fresh bool, produce func() (json.RawMessage, error)) (Fetched, error) {
	file := cacheFile(key)
	if !fresh {
		if f, ok := readCached(file, ttl); ok {
			return f, nil
		}
	}
	body, err := produce()
	if err != nil {
		return Fetched{}, err
	}
	at := now()
	if err := write(file, cacheEntry{float64(at.UnixMilli()), key, body}); err != nil {
		log.Printf("cache write %s: %v", key, err) // still serve the response
	}
	return Fetched{body, at, ttl}, nil
}

// ReadCached returns the body cached under key if it is younger than ttl, without
// producing it when it isn't.
func ReadCached(key string, ttl time.Duration) (Fetched, bool) {
	return readCached(cacheFile(key), ttl)
}

func cacheFile(key string) string {
	sum := sha1.Sum([]byte(key))
	return filepath.Join(cacheDir, hex.EncodeToString(sum[:])+".json")
}

func readCached(file string, ttl time.Duration) (Fetched, bool) {
	data, err := os.ReadFile(file)
	if err != nil {
		return Fetched{}, false
	}
	var e cacheEntry
	if json.Unmarshal(data, &e) != nil || e.Body == nil || float64(now().UnixMilli())-e.T >= float64(ttl.Milliseconds()) {
		return Fetched{}, false
	}
	return Fetched{e.Body, time.UnixMilli(int64(e.T)), ttl}, true
}

// write stores the entry through a temporary file, so a concurrent reader never
// sees a half-written one.
func write(file string, e cacheEntry) error {
	data, err := marshal(e)
	if err != nil {
		return err
	}
	if err := os.MkdirAll(cacheDir, 0o755); err != nil {
		return err
	}
	tmp, err := os.CreateTemp(cacheDir, ".tmp-*")
	if err != nil {
		return err
	}
	_, err = tmp.Write(data)
	if cerr := tmp.Close(); err == nil {
		err = cerr
	}
	if err == nil {
		err = os.Rename(tmp.Name(), file)
	}
	if err != nil {
		os.Remove(tmp.Name())
	}
	return err
}
