package server

import (
	"encoding/json"
	"errors"
	"os"
	"path/filepath"
	"strconv"
	"testing"
	"time"
)

func TestTTLFor(t *testing.T) {
	// 2026 is the 119th Congress.
	newClock(t, time.Date(2026, 6, 1, 0, 0, 0, 0, time.UTC))
	tests := []struct {
		path string
		want time.Duration
	}{
		{"fingerprint/v3/119", Day},
		{"fingerprint/v3/120", Day},
		{"fingerprint/v3/118", 30 * Day},
		{"fingerprint/v3/93", 30 * Day},
		{"member/A000001", Day},
		{"member", Day},
		{"congress/119", 7 * Day},
		{"house-vote/119/1/5", 30 * Day},
		{"house-vote/119/1/5/members", 30 * Day},
		{"house-vote/119/1", 30 * time.Minute},
		{"house-vote/119/1/5/other", 30 * time.Minute},
		{"daily-congressional-record/171/100", 7 * Day},
		{"daily-congressional-record/171", 30 * time.Minute},
		{"bill/119/hr/1", 30 * time.Minute},
		{"", 30 * time.Minute},
	}
	for _, tt := range tests {
		if got := TTLFor(tt.path); got != tt.want {
			t.Errorf("TTLFor(%q) = %v, want %v", tt.path, got, tt.want)
		}
	}
}

func TestCurrentCongress(t *testing.T) {
	for year, want := range map[int]int{1789: 1, 1790: 1, 1791: 2, 2025: 119, 2026: 119, 2027: 120} {
		newClock(t, time.Date(year, 7, 1, 0, 0, 0, 0, time.UTC))
		if got := CurrentCongress(); got != want {
			t.Errorf("CurrentCongress() in %d = %d, want %d", year, got, want)
		}
	}
}

func TestCacheFileIsStable(t *testing.T) {
	setup(t)
	a, b := cacheFile("bill/1?format=json"), cacheFile("bill/1?format=json")
	if a != b || filepath.Dir(a) != cacheDir || filepath.Ext(a) != ".json" {
		t.Errorf("cacheFile = %q, %q", a, b)
	}
	if cacheFile("bill/2") == a {
		t.Error("different keys share a file")
	}
}

func TestCached(t *testing.T) {
	setup(t)
	clock := newClock(t, time.Date(2026, 1, 1, 12, 0, 0, 0, time.UTC))
	produced := 0
	produce := func() (json.RawMessage, error) {
		produced++
		return json.RawMessage(`{"n":` + strconv.Itoa(produced) + `}`), nil
	}

	f, err := Cached("k", time.Hour, false, produce)
	if err != nil || string(f.Body) != `{"n":1}` || !f.At.Equal(clock.now()) || f.TTL != time.Hour {
		t.Fatalf("miss: %+v, %v", f, err)
	}

	// A hit keeps the time it was fetched.
	clock.advance(30 * time.Minute)
	f, err = Cached("k", time.Hour, false, produce)
	if err != nil || produced != 1 || string(f.Body) != `{"n":1}` || !f.At.Equal(clock.now().Add(-30*time.Minute)) {
		t.Fatalf("hit: %+v, %v, produced %d", f, err, produced)
	}
	if g, ok := ReadCached("k", time.Hour); !ok || string(g.Body) != `{"n":1}` {
		t.Errorf("ReadCached = %+v, %v", g, ok)
	}

	// fresh skips the cache and rewrites it.
	f, _ = Cached("k", time.Hour, true, produce)
	if produced != 2 || string(f.Body) != `{"n":2}` {
		t.Errorf("fresh: %+v, produced %d", f, produced)
	}

	// Expired.
	clock.advance(time.Hour)
	if _, ok := ReadCached("k", time.Hour); ok {
		t.Error("ReadCached returned an expired entry")
	}
	f, _ = Cached("k", time.Hour, false, produce)
	if produced != 3 || string(f.Body) != `{"n":3}` {
		t.Errorf("expired: %+v, produced %d", f, produced)
	}

	// A longer TTL on the same entry keeps it.
	clock.advance(2 * time.Hour)
	if _, ok := ReadCached("k", 3*time.Hour); !ok {
		t.Error("entry younger than the TTL was not returned")
	}
}

func TestCachedProducerError(t *testing.T) {
	setup(t)
	boom := errors.New("boom")
	if _, err := Cached("k", time.Hour, false, func() (json.RawMessage, error) { return nil, boom }); err != boom {
		t.Errorf("err = %v", err)
	}
	if _, ok := ReadCached("k", time.Hour); ok {
		t.Error("an error was cached")
	}
}

func TestReadCachedRejectsBadFiles(t *testing.T) {
	setup(t)
	now := time.Now()
	fresh := strconv.FormatInt(now.UnixMilli(), 10)
	tests := map[string]string{
		"corrupt":        `{"t": 1, "key"`,
		"empty":          ``,
		"missing body":   `{"t":` + fresh + `,"key":"k"}`,
		"wrong type":     `[1,2]`,
		"old":            `{"t":1000,"key":"k","body":{}}`,
		"body of a type": `{"t":"x","key":"k","body":{}}`,
	}
	for name, content := range tests {
		t.Run(name, func(t *testing.T) {
			if err := os.WriteFile(cacheFile(name), []byte(content), 0o644); err != nil {
				t.Fatal(err)
			}
			if _, ok := readCached(cacheFile(name), time.Hour); ok {
				t.Error("accepted")
			}
		})
	}
	if _, ok := ReadCached("never written", time.Hour); ok {
		t.Error("missing file accepted")
	}
	// A valid one passes, for contrast.
	good := `{"t":` + fresh + `,"key":"k","body":{"a":1}}`
	os.WriteFile(cacheFile("good"), []byte(good), 0o644)
	if f, ok := readCached(cacheFile("good"), time.Hour); !ok || string(f.Body) != `{"a":1}` {
		t.Errorf("valid entry: %+v, %v", f, ok)
	}
}

func TestCachedWriteFailures(t *testing.T) {
	body := func() (json.RawMessage, error) { return json.RawMessage(`{"a":1}`), nil }

	t.Run("cache dir is a file", func(t *testing.T) {
		lb := setup(t)
		file := filepath.Join(t.TempDir(), "file")
		os.WriteFile(file, nil, 0o644)
		cacheDir = filepath.Join(file, "sub")
		f, err := Cached("k", time.Hour, false, body)
		if err != nil || string(f.Body) != `{"a":1}` {
			t.Errorf("still expected the response: %+v, %v", f, err)
		}
		contains(t, lb.String(), "cache write k")
	})

	t.Run("cache dir not writable", func(t *testing.T) {
		lb := setup(t)
		if os.Geteuid() == 0 {
			t.Skip("root ignores directory permissions")
		}
		os.Chmod(cacheDir, 0o500)
		t.Cleanup(func() { os.Chmod(cacheDir, 0o755) })
		if _, err := Cached("k", time.Hour, false, body); err != nil {
			t.Error(err)
		}
		contains(t, lb.String(), "cache write k")
	})

	t.Run("target is a directory", func(t *testing.T) {
		lb := setup(t)
		dir := cacheFile("k")
		os.MkdirAll(filepath.Join(dir, "child"), 0o755)
		if _, err := Cached("k", time.Hour, false, body); err != nil {
			t.Error(err)
		}
		contains(t, lb.String(), "cache write k")
		// The temporary file is cleaned up.
		entries, _ := filepath.Glob(filepath.Join(cacheDir, ".tmp-*"))
		if len(entries) != 0 {
			t.Errorf("left %v", entries)
		}
	})

	t.Run("body that is not JSON", func(t *testing.T) {
		lb := setup(t)
		_, err := Cached("k", time.Hour, false, func() (json.RawMessage, error) { return json.RawMessage("not json"), nil })
		if err != nil {
			t.Error(err)
		}
		contains(t, lb.String(), "cache write k")
	})
}
