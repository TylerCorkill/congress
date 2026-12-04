package server

import (
	"net/http"
	"strings"
	"sync/atomic"
	"testing"
)

func pathValues(vals map[string]string) func(*http.Request) {
	return func(r *http.Request) {
		for k, v := range vals {
			r.SetPathValue(k, v)
		}
	}
}

func TestProxyGET(t *testing.T) {
	setup(t)
	var calls atomic.Int32
	var lastURL atomic.Value
	upstreamServer(t, http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		calls.Add(1)
		lastURL.Store(r.URL.String())
		w.Write([]byte(`{"bills":[]}`))
	}))
	h := func(segs []string) func(http.ResponseWriter, *http.Request) {
		return func(w http.ResponseWriter, r *http.Request) { ProxyGET(w, r, segs) }
	}
	segs := []string{"bill", "119"}

	w := get(h(segs), "/api/cg/bill/119?limit=2&fresh=0")
	if w.Code != 200 || w.Body.String() != `{"bills":[]}` {
		t.Fatalf("%d %q", w.Code, w.Body.String())
	}
	if w.Header().Get("X-Cache-TTL") != "1800" || w.Header().Get("X-Fetched-At") == "" || w.Header().Get("Cache-Control") != "no-store" {
		t.Errorf("headers = %v", w.Header())
	}
	if lastURL.Load() != "/v3/bill/119?format=json&limit=2&api_key=test-key" {
		t.Errorf("upstream URL = %v", lastURL.Load())
	}

	get(h(segs), "/api/cg/bill/119?limit=2")
	if calls.Load() != 1 {
		t.Errorf("not cached: %d calls", calls.Load())
	}
	get(h(segs), "/api/cg/bill/119?limit=2&fresh=1")
	if calls.Load() != 2 {
		t.Errorf("fresh=1 did not bypass the cache: %d calls", calls.Load())
	}
	get(h(segs), "/api/cg/bill/119?limit=2", func(r *http.Request) { r.Header.Set("Cache-Control", "max-age=0, No-Cache") })
	if calls.Load() != 3 {
		t.Errorf("no-cache did not bypass the cache: %d calls", calls.Load())
	}

	w = get(h([]string{"secrets"}), "/api/cg/secrets")
	if w.Code != 400 || w.Body.String() != `{"error":"Endpoint not allowed"}` {
		t.Errorf("%d %q", w.Code, w.Body.String())
	}
}

func TestConfigGET(t *testing.T) {
	setup(t)
	if w := get(ConfigGET, "/api/config"); w.Body.String() != `{"demoKey":false}` || w.Code != 200 {
		t.Errorf("%d %q", w.Code, w.Body.String())
	}
	t.Setenv("CONGRESS_API_KEY", "")
	if w := get(ConfigGET, "/api/config"); w.Body.String() != `{"demoKey":true}` {
		t.Errorf("%q", w.Body.String())
	}
}

func TestSenateVoteGET(t *testing.T) {
	setup(t)
	var calls atomic.Int32
	upstreamServer(t, http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		calls.Add(1)
		if r.URL.Path != "/legislative/LIS/roll_call_votes/vote1192/vote_119_2_00007.xml" {
			http.NotFound(w, r)
			return
		}
		w.Write([]byte(readTestdata(t, "vote_detail.xml")))
	}))
	vals := pathValues(map[string]string{"congress": "119", "session": "2", "roll": "7"})

	w := get(SenateVoteGET, "/api/vote/senate/119/2/7", vals)
	if w.Code != 200 || !strings.Contains(w.Body.String(), `"chamber":"Senate"`) || w.Header().Get("X-Cache-TTL") != "2592000" {
		t.Fatalf("%d %q %v", w.Code, w.Body.String(), w.Header())
	}
	get(SenateVoteGET, "/api/vote/senate/119/2/7", vals)
	if calls.Load() != 1 {
		t.Errorf("not cached: %d", calls.Load())
	}

	for _, missing := range []string{"congress", "session", "roll"} {
		m := map[string]string{"congress": "119", "session": "2", "roll": "7", missing: "x"}
		if w := get(SenateVoteGET, "/", pathValues(m)); w.Code != 400 {
			t.Errorf("bad %s: %d", missing, w.Code)
		}
	}

	// An upstream failure passes its status on.
	w = get(SenateVoteGET, "/", pathValues(map[string]string{"congress": "119", "session": "2", "roll": "8"}))
	if w.Code != 404 || !strings.Contains(w.Body.String(), "Could not load roll call (404)") {
		t.Errorf("%d %q", w.Code, w.Body.String())
	}

	// Upstream limit.
	swap(t, &upstreamLimit, limit{rate: 1.0 / 3600, burst: 1})
	w = get(SenateVoteGET, "/", pathValues(map[string]string{"congress": "119", "session": "2", "roll": "9"}))
	if w.Code != 404 {
		t.Fatalf("first uncached request: %d", w.Code)
	}
	w = get(SenateVoteGET, "/", pathValues(map[string]string{"congress": "119", "session": "2", "roll": "10"}))
	if w.Code != 429 || w.Header().Get("Retry-After") == "" {
		t.Errorf("%d %v", w.Code, w.Header())
	}
}

func TestSenateVoteListGET(t *testing.T) {
	setup(t)
	var calls atomic.Int32
	upstreamServer(t, http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		calls.Add(1)
		if r.URL.Path != "/legislative/LIS/roll_call_lists/vote_menu_119_1.xml" {
			http.NotFound(w, r)
			return
		}
		w.Write([]byte(readTestdata(t, "vote_list.xml")))
	}))
	vals := pathValues(map[string]string{"congress": "119", "session": "1"})

	w := get(SenateVoteListGET, "/api/votes/senate/119/1", vals)
	if w.Code != 200 || !strings.Contains(w.Body.String(), `"issue":"PN1272-5"`) || w.Header().Get("X-Cache-TTL") != "3600" {
		t.Fatalf("%d %q %v", w.Code, w.Body.String(), w.Header())
	}
	get(SenateVoteListGET, "/api/votes/senate/119/1", vals)
	if calls.Load() != 1 {
		t.Errorf("not cached: %d", calls.Load())
	}
	get(SenateVoteListGET, "/api/votes/senate/119/1?fresh=1", vals)
	if calls.Load() != 2 {
		t.Errorf("fresh=1 did not refetch: %d", calls.Load())
	}

	for _, m := range []map[string]string{{"congress": "x", "session": "1"}, {"congress": "119", "session": "0"}} {
		if w := get(SenateVoteListGET, "/", pathValues(m)); w.Code != 400 {
			t.Errorf("%v: %d", m, w.Code)
		}
	}

	swap(t, &upstreamLimit, limit{rate: 1.0 / 3600, burst: 1})
	get(SenateVoteListGET, "/?fresh=1", vals)
	if w := get(SenateVoteListGET, "/?fresh=1", vals); w.Code != 429 {
		t.Errorf("limit: %d", w.Code)
	}
}
