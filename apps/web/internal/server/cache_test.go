package server

import (
	"crypto/sha1"
	"encoding/hex"
	"encoding/json"
	"errors"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"
)

func TestTTLFor(t *testing.T) {
	isolate(t) // 2026: the 119th Congress sits
	if got := CurrentCongress(); got != 119 {
		t.Fatalf("CurrentCongress() = %d at %v", got, now())
	}
	for _, c := range []struct {
		path string
		want time.Duration
	}{
		{"fingerprint/v3/119", Day},      // the sitting Congress
		{"fingerprint/v3/120", Day},      // (a later one can't be asked for, but isn't "over")
		{"fingerprint/v3/118", 30 * Day}, // over
		{"fingerprint/v1/93", 30 * Day},
		{"member", Day},
		{"member/W000779", Day},
		{"member/congress/118", Day},
		{"member/W000779/sponsored-legislation", Day},
		{"congress", 7 * Day},
		{"congress/118", 7 * Day},
		{"house-vote/118/1/1", 30 * Day},
		{"house-vote/118/2/17/members", 30 * Day},
		{"house-vote/118/1", 30 * time.Minute}, // a session's list still grows
		{"house-vote/118/1/1/extra", 30 * time.Minute},
		{"daily-congressional-record/170/50", 7 * Day},
		{"daily-congressional-record/170", 30 * time.Minute},
		{"daily-congressional-record/170/50/articles", 30 * time.Minute},
		{"bill/118/hr/1", 30 * time.Minute},
		{"bill", 30 * time.Minute},
		{"fingerprint/v3/x", 30 * time.Minute},
		{"", 30 * time.Minute},
	} {
		if got := TTLFor(c.path); got != c.want {
			t.Errorf("TTLFor(%q) = %v, want %v", c.path, got, c.want)
		}
	}
	// The fingerprint's TTL follows the clock: in 2027 the 119th is over.
	now = func() time.Time { return time.Date(2027, 1, 4, 0, 0, 0, 0, time.UTC) }
	if got := TTLFor("fingerprint/v3/119"); got != 30*Day {
		t.Errorf("in 2027, TTLFor(fingerprint/v3/119) = %v", got)
	}
}

func TestCachedStoresAndExpires(t *testing.T) {
	clock := isolate(t)
	calls := 0
	produce := func() (json.RawMessage, error) {
		calls++
		return json.RawMessage(`{"n":` + string(rune('0'+calls)) + `}`), nil
	}
	f, err := Cached("bill/118?format=json", time.Hour, false, produce)
	if err != nil || string(f.Body) != `{"n":1}` || !f.At.Equal(clock.Now()) || f.TTL != time.Hour {
		t.Fatalf("first: %+v %v", f, err)
	}
	// The file: <sha1(key)>.json holding {t, key, body} with t in Unix ms.
	sum := sha1.Sum([]byte("bill/118?format=json"))
	data, err := os.ReadFile(filepath.Join(cacheDir, hex.EncodeToString(sum[:])+".json"))
	if err != nil {
		t.Fatal(err)
	}
	if want := `{"t":1772366400000,"key":"bill/118?format=json","body":{"n":1}}`; string(data) != want {
		t.Errorf("cache file:\n got %s\nwant %s", data, want)
	}
	fetchedAt := clock.Now()

	clock.Add(time.Hour - time.Millisecond)
	f, err = Cached("bill/118?format=json", time.Hour, false, produce)
	if err != nil || string(f.Body) != `{"n":1}` || calls != 1 || !f.At.Equal(fetchedAt) {
		t.Fatalf("still fresh: %+v %v calls=%d", f, err, calls)
	}
	if r, ok := ReadCached("bill/118?format=json", time.Hour); !ok || string(r.Body) != `{"n":1}` {
		t.Errorf("ReadCached fresh: %+v %v", r, ok)
	}
	// fresh skips the cache and overwrites it.
	f, _ = Cached("bill/118?format=json", time.Hour, true, produce)
	if string(f.Body) != `{"n":2}` || calls != 2 {
		t.Fatalf("fresh: %s calls=%d", f.Body, calls)
	}
	// At exactly ttl it has expired.
	clock.Add(time.Hour)
	if _, ok := ReadCached("bill/118?format=json", time.Hour); ok {
		t.Error("ReadCached at ttl: still fresh")
	}
	f, _ = Cached("bill/118?format=json", time.Hour, false, produce)
	if string(f.Body) != `{"n":3}` || calls != 3 {
		t.Fatalf("expired: %s calls=%d", f.Body, calls)
	}
	// A longer ttl still finds the entry.
	clock.Add(2 * time.Hour)
	if _, ok := ReadCached("bill/118?format=json", 3*time.Hour); !ok {
		t.Error("ReadCached with a longer ttl: missing")
	}
	if _, ok := ReadCached("other", time.Hour); ok {
		t.Error("ReadCached of a missing key")
	}
}

func TestCachedErrors(t *testing.T) {
	isolate(t)
	boom := errors.New("boom")
	if _, err := Cached("k", time.Hour, false, func() (json.RawMessage, error) { return nil, boom }); err != boom {
		t.Errorf("produce error: %v", err)
	}
	if _, err := os.Stat(cacheDir); !os.IsNotExist(err) {
		t.Error("a failed produce wrote the cache")
	}

	// Unreadable entries count as missing.
	for name, content := range map[string]string{
		"garbage": "not json",
		"nobody":  `{"t":1772366400000,"key":"nobody"}`,
	} {
		os.MkdirAll(cacheDir, 0o755)
		os.WriteFile(cacheFile(name), []byte(content), 0o644)
		if _, ok := ReadCached(name, time.Hour); ok {
			t.Errorf("%s: read as fresh", name)
		}
	}
}

func TestCachedWriteFailuresStillServe(t *testing.T) {
	isolate(t)
	log := captureLog(t)
	ok := func() (json.RawMessage, error) { return json.RawMessage(`{"ok":true}`), nil }

	// The body isn't valid JSON, so the entry can't be marshalled.
	f, err := Cached("bad", time.Hour, false, func() (json.RawMessage, error) { return json.RawMessage(`{`), nil })
	if err != nil || string(f.Body) != `{` {
		t.Errorf("unmarshallable: %s %v", f.Body, err)
	}

	// The target is a directory, so the rename fails; the temporary file is removed.
	os.MkdirAll(cacheFile("dir"), 0o755)
	if f, err := Cached("dir", time.Hour, false, ok); err != nil || string(f.Body) != `{"ok":true}` {
		t.Errorf("rename: %s %v", f.Body, err)
	}
	if tmps, _ := filepath.Glob(filepath.Join(cacheDir, ".tmp-*")); len(tmps) != 0 {
		t.Errorf("left temporary files %v", tmps)
	}

	// The cache directory can't be written.
	dir := cacheDir
	if err := os.Chmod(dir, 0o500); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { os.Chmod(dir, 0o755) })
	if f, err := Cached("readonly", time.Hour, false, ok); err != nil || string(f.Body) != `{"ok":true}` {
		t.Errorf("read-only dir: %s %v", f.Body, err)
	}

	// The cache directory's path is a file.
	cacheDir = filepath.Join(t.TempDir(), "file")
	os.WriteFile(cacheDir, nil, 0o644)
	if f, err := Cached("nodir", time.Hour, false, ok); err != nil || string(f.Body) != `{"ok":true}` {
		t.Errorf("no dir: %s %v", f.Body, err)
	}

	for _, key := range []string{"bad", "dir", "readonly", "nodir"} {
		if !strings.Contains(log.String(), "cache write "+key+": ") {
			t.Errorf("no log line for %s in %q", key, log.String())
		}
	}
}
