package server

import (
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"reflect"
	"strings"
	"sync"
	"testing"
	"time"
)

// fpUpstream is a tiny congress.gov for fingerprint builds: routes maps
// "<path>@<offset>" (or "<path>" for any offset) to a handler; hits counts requests
// by "<path>@<offset>".
type fpUpstream struct {
	mu     sync.Mutex
	routes map[string]http.HandlerFunc
	hits   map[string]int
}

func newFPUpstream(t *testing.T, routes map[string]http.HandlerFunc) *fpUpstream {
	t.Helper()
	u := &fpUpstream{routes: routes, hits: map[string]int{}}
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		path := strings.TrimPrefix(r.URL.Path, "/v3/")
		key := path + "@" + r.URL.Query().Get("offset")
		if r.URL.Query().Get("limit") != "250" || r.URL.Query().Get("format") != "json" || r.URL.Query().Get("api_key") != "test-key" {
			t.Errorf("query %s", r.URL.RawQuery)
		}
		u.mu.Lock()
		u.hits[key]++
		h := u.routes[key]
		if h == nil {
			h = u.routes[path]
		}
		u.mu.Unlock()
		if h == nil {
			w.WriteHeader(404)
			w.Write([]byte(`{"error":"Not found"}`))
			return
		}
		h(w, r)
	}))
	t.Cleanup(srv.Close)
	apiBase = srv.URL + "/v3"
	return u
}

func (u *fpUpstream) snapshot() map[string]int {
	u.mu.Lock()
	defer u.mu.Unlock()
	m := map[string]int{}
	for k, v := range u.hits {
		m[k] = v
	}
	return m
}

func body(s string) http.HandlerFunc {
	return func(w http.ResponseWriter, _ *http.Request) { w.Write([]byte(s)) }
}

// waitFingerprint polls FingerprintFor until it stops answering pending.
func waitFingerprint(t *testing.T, c int) (any, error) {
	t.Helper()
	deadline := time.Now().Add(10 * time.Second)
	for time.Now().Before(deadline) {
		v, err := FingerprintFor(c, false)
		if _, pending := v.(FingerprintPending); !pending || err != nil {
			return v, err
		}
		time.Sleep(time.Millisecond)
	}
	t.Fatal("the build never finished")
	return nil, nil
}

const (
	members118p0 = `{"members":[
		{"bioguideId":"A000001","name":"Smith, Ann","partyName":"Democratic","state":"California","district":12,
		 "terms":{"item":[{"chamber":"House of Representatives","startYear":2019,"endYear":2022},{"chamber":"Senate","startYear":2023}]}},
		{"bioguideId":"B000002","name":"Jones, Bob","partyName":"Republican","state":"Texas",
		 "terms":{"item":[{"chamber":"House of Representatives","startYear":2001,"endYear":2010}]}},
		{"bioguideId":"","name":"Nobody"}
	],"pagination":{"next":"https://api.congress.gov/v3/member/congress/118?offset=250"}}`
	members118p1 = `{"members":[
		{"bioguideId":"A000001","name":"Smith, Ann (again)"},
		{"bioguideId":"C000003","name":"Case, Cy","partyName":"Independent","state":"Atlantis"},
		{"bioguideId":"D000004","name":"Doe, Di","partyName":"Libertarian","state":"Vermont",
		 "terms":{"item":[{"chamber":"Senate","startYear":2021,"endYear":2023},{"chamber":"House of Representatives","startYear":2025}]}}
	],"pagination":{}}`
	sponsoredA0 = `{"sponsoredLegislation":[
		{"congress":118,"type":"HR","number":"1","title":"Tax Act","introducedDate":"2023-01-09",
		 "policyArea":{"name":"Taxation"},"latestAction":{"text":"Became Public Law No: 118-1."}},
		{"congress":117,"type":"HR","number":"7","title":"Old","introducedDate":"2021-01-01"},
		{"congress":118,"title":"An amendment","introducedDate":"2023-02-01"},
		{"congress":118,"type":"S","number":"5","title":"No area","introducedDate":"2023-03-01"}
	],"pagination":{"next":"..."}}`
	sponsoredA1 = `{"sponsoredLegislation":[
		{"congress":118,"type":"HR","number":"1","title":"Tax Act (repeat)"},
		{"congress":118,"type":"SRES","number":"9","title":"Farms","introducedDate":"2023-04-01",
		 "policyArea":{"name":"Agriculture and Food"},"latestAction":{"text":"Referred to the Committee on Agriculture."}}
	],"pagination":{}}`
	sponsoredB = `{"sponsoredLegislation":[
		{"congress":118,"type":"HR","number":"2","title":"B's bill","introducedDate":"2023-05-01",
		 "policyArea":{"name":"Taxation"},"latestAction":{"text":"Passed House by voice vote."}}
	],"pagination":{}}`
	fingerprint118 = `{"congress":118,` +
		`"members":[` +
		`{"bioguideId":"A000001","name":"Smith, Ann","party":"D","state":"CA","chamber":"Senate","district":12},` +
		`{"bioguideId":"B000002","name":"Jones, Bob","party":"R","state":"TX","chamber":"House","district":null},` +
		`{"bioguideId":"C000003","name":"Case, Cy","party":"I","state":"","chamber":"House","district":null},` +
		`{"bioguideId":"D000004","name":"Doe, Di","party":"I","state":"VT","chamber":"Senate","district":null}],` +
		`"areas":["Agriculture and Food","Taxation"],` +
		`"bills":[` +
		`{"member":0,"type":"hr","number":"1","title":"Tax Act","area":1,"stage":"Law","introduced":"2023-01-09"},` +
		`{"member":0,"type":"s","number":"5","title":"No area","area":-1,"stage":"Introduced","introduced":"2023-03-01"},` +
		`{"member":0,"type":"sres","number":"9","title":"Farms","area":0,"stage":"Committee","introduced":"2023-04-01"},` +
		`{"member":1,"type":"hr","number":"2","title":"B's bill","area":1,"stage":"Passed House","introduced":"2023-05-01"}]}`
)

func TestFingerprintBuild(t *testing.T) {
	clock := isolate(t)
	t.Setenv("API_RATE_LIMIT", "0") // the test polls the route quickly
	resetLimits()
	gate := make(chan struct{})
	up := newFPUpstream(t, map[string]http.HandlerFunc{
		"member/congress/118@0":                    body(members118p0),
		"member/congress/118@250":                  body(members118p1),
		"member/A000001/sponsored-legislation@0":   body(sponsoredA0),
		"member/A000001/sponsored-legislation@250": body(sponsoredA1),
		"member/B000002/sponsored-legislation": func(w http.ResponseWriter, r *http.Request) {
			<-gate
			w.Write([]byte(sponsoredB))
		},
		"member/C000003/sponsored-legislation": body(`{"sponsoredLegislation":[],"pagination":{"next":"x"}}`),
		"member/D000004/sponsored-legislation": body(`{"pagination":{}}`),
	})
	// The route: Serve, then FingerprintFor with ?fresh=1 only (Cache-Control is ignored).
	route := func(w http.ResponseWriter, r *http.Request) {
		Serve(w, r, func(_ *Visitor) (any, error) { return FingerprintFor(118, r.URL.Query().Get("fresh") == "1") })
	}

	w := get(route, "/api/fingerprint/118", nil)
	if w.Code != 202 || w.Body.String() != `{"building":true,"done":0,"total":0}` || w.Header().Get("Cache-Control") != "no-store" {
		t.Fatalf("first: %d %s", w.Code, w.Body)
	}
	// Progress while B's list hangs: every member counted, all but B done.
	deadline := time.Now().Add(5 * time.Second)
	for {
		w = get(route, "/api/fingerprint/118", nil)
		if w.Code == 202 && w.Body.String() == `{"building":true,"done":3,"total":4}` {
			break
		}
		if w.Code != 202 || time.Now().After(deadline) {
			t.Fatalf("progress: %d %s", w.Code, w.Body)
		}
		time.Sleep(time.Millisecond)
	}
	// A fresh request while it builds doesn't start another.
	if w := get(route, "/api/fingerprint/118?fresh=1", nil); w.Code != 202 || w.Body.String() != `{"building":true,"done":3,"total":4}` {
		t.Errorf("fresh while building: %d %s", w.Code, w.Body)
	}
	close(gate)
	v, err := waitFingerprint(t, 118)
	if err != nil {
		t.Fatal(err)
	}
	f := v.(Fetched)
	if string(f.Body) != fingerprint118 {
		t.Errorf("aggregate:\n got %s\nwant %s", f.Body, fingerprint118)
	}
	if f.TTL != 30*Day || !f.At.Equal(clock.Now()) {
		t.Errorf("fetched %v %v", f.At, f.TTL)
	}
	// The shape of Fingerprint, FPMember and FPBill in packages/core/src/fingerprint.ts.
	var fp struct {
		Members, Bills []json.RawMessage
	}
	json.Unmarshal(f.Body, &fp)
	for _, c := range []struct {
		got  []string
		want string
	}{
		{keysOf(t, f.Body), "areas bills congress members"},
		{keysOf(t, fp.Members[0]), "bioguideId chamber district name party state"},
		{keysOf(t, fp.Bills[0]), "area introduced member number stage title type"},
	} {
		if strings.Join(c.got, " ") != c.want {
			t.Errorf("keys %v, want %s", c.got, c.want)
		}
	}
	if _, ok := ReadCached("fingerprint/v3/118", 30*Day); !ok {
		t.Error("not cached under fingerprint/v3/118")
	}
	before := up.snapshot()
	want := map[string]int{
		"member/congress/118@0": 1, "member/congress/118@250": 1,
		"member/A000001/sponsored-legislation@0": 1, "member/A000001/sponsored-legislation@250": 1,
		"member/B000002/sponsored-legislation@0": 1, "member/C000003/sponsored-legislation@0": 1,
		"member/D000004/sponsored-legislation@0": 1,
	}
	if !reflect.DeepEqual(before, want) {
		t.Errorf("upstream hits %v", before)
	}

	// Cached: 200 at once, with the cache headers; Cache-Control: no-cache (a hard
	// reload) doesn't rebuild.
	for _, hdr := range []map[string]string{nil, {"Cache-Control": "no-cache"}} {
		w := get(route, "/api/fingerprint/118", hdr)
		if w.Code != 200 || w.Body.String() != fingerprint118 || w.Header().Get("X-Cache-TTL") != "2592000" || w.Header().Get("X-Fetched-At") != "1772366400000" {
			t.Errorf("cached (%v): %d %v", hdr, w.Code, w.Header())
		}
	}
	if !reflect.DeepEqual(up.snapshot(), before) {
		t.Error("a cached answer went upstream")
	}

	// ?fresh=1 rebuilds, refetching every page.
	clock.Add(time.Minute)
	if w := get(route, "/api/fingerprint/118?fresh=1", nil); w.Code != 202 {
		t.Fatalf("fresh: %d %s", w.Code, w.Body)
	}
	v, err = waitFingerprint(t, 118)
	if err != nil || string(v.(Fetched).Body) != fingerprint118 || !v.(Fetched).At.Equal(clock.Now()) {
		t.Fatalf("rebuilt: %v %v", v, err)
	}
	for k, n := range up.snapshot() {
		if n != 2 {
			t.Errorf("%s fetched %d times after the rebuild", k, n)
		}
	}

	// Once the cached aggregate expires, a plain request rebuilds it (from pages that
	// have expired too: member lists keep a day).
	clock.Add(31 * Day)
	if v, _ := FingerprintFor(118, false); v != (FingerprintPending{true, 0, 0}) {
		t.Errorf("expired: %v", v)
	}
	waitFingerprint(t, 118)
	if n := up.snapshot()["member/congress/118@0"]; n != 3 {
		t.Errorf("member list fetched %d times", n)
	}
}

func TestFingerprintDemoKey(t *testing.T) {
	isolate(t)
	t.Setenv("CONGRESS_API_KEY", "")
	_, err := FingerprintFor(118, false)
	var he *HttpError
	if !errors.As(err, &he) || he.Status != 403 || !strings.Contains(he.Message, "needs a congress.gov API key") {
		t.Errorf("DEMO_KEY: %v", err)
	}
	t.Setenv("CONGRESS_API_KEY", "DEMO_KEY")
	if _, err := FingerprintFor(118, true); !errors.As(err, &he) || he.Status != 403 {
		t.Errorf("explicit DEMO_KEY: %v", err)
	}
}

func TestFingerprintErrors(t *testing.T) {
	isolate(t)
	var waits []time.Duration
	var mu sync.Mutex
	retryWait = func(d time.Duration) {
		mu.Lock()
		waits = append(waits, d)
		mu.Unlock()
	}
	one := func(id string) string {
		return `{"members":[{"bioguideId":"` + id + `","name":"X","partyName":"Democratic","state":"Ohio"}],"pagination":{}}`
	}
	up := newFPUpstream(t, map[string]http.HandlerFunc{
		// 117: a member's list is a 404 (not retried).
		"member/congress/117": body(one("E000005")),
		// 116: the member list keeps failing with 500s (two retries, then the error).
		"member/congress/116": func(w http.ResponseWriter, r *http.Request) {
			w.WriteHeader(500)
			w.Write([]byte(`{"error":"down"}`))
		},
		// 115 and 114: unreadable pages.
		"member/congress/115":                  body(`{"members":5}`),
		"member/congress/114":                  body(one("F000006")),
		"member/F000006/sponsored-legislation": body(`{"sponsoredLegislation":"x"}`),
	})

	for c, msg := range map[int]string{
		117: "sponsored legislation of E000005: Not found",
		116: "down",
		115: "json: cannot unmarshal number into Go struct field memberListPage.members of type []struct",
		114: "sponsored legislation of F000006: json: cannot unmarshal string",
	} {
		if v, err := FingerprintFor(c, false); err != nil || v != (FingerprintPending{true, 0, 0}) {
			t.Fatalf("%d: %v %v", c, v, err)
		}
		_, err := waitFingerprint(t, c)
		if err == nil || !strings.HasPrefix(err.Error(), msg) {
			t.Errorf("%d: %v, want %q", c, err, msg)
		}
		// Reported once; the next request starts over (and fails the same way).
		if v, err := FingerprintFor(c, false); err != nil || v != (FingerprintPending{true, 0, 0}) {
			t.Errorf("%d after the error: %v %v", c, v, err)
		}
		if _, err := waitFingerprint(t, c); err == nil || !strings.HasPrefix(err.Error(), msg) {
			t.Errorf("%d again: %v", c, err)
		}
	}
	hits := up.snapshot()
	if hits["member/E000005/sponsored-legislation@0"] != 2 {
		t.Errorf("404 retried: %v", hits)
	}
	if hits["member/congress/116@0"] != 6 { // 3 attempts a build, 2 builds
		t.Errorf("500 attempts: %d", hits["member/congress/116@0"])
	}
	mu.Lock()
	defer mu.Unlock()
	if len(waits) != 4 || waits[0] != 30*time.Second {
		t.Errorf("waits %v", waits)
	}
}

func TestThrottledRetryAfter(t *testing.T) {
	isolate(t)
	var waits []time.Duration
	retryWait = func(d time.Duration) { waits = append(waits, d) }
	paced := 0
	pace = func() error { paced++; return nil }
	attempts := map[string]int{}
	var mu sync.Mutex
	newFPUpstream(t, map[string]http.HandlerFunc{
		"retry": func(w http.ResponseWriter, r *http.Request) {
			mu.Lock()
			attempts[r.URL.Path]++
			n := attempts[r.URL.Path]
			mu.Unlock()
			if n == 1 {
				w.Header().Set("Retry-After", r.URL.Query().Get("ra"))
				w.WriteHeader(429)
				return
			}
			w.Write([]byte(`{}`))
		},
	})
	for ra, want := range map[string]time.Duration{"5": 5 * time.Second, "600": 600 * time.Second, "601": 30 * time.Second, "0": 30 * time.Second, "soon": 30 * time.Second, "": 30 * time.Second} {
		waits = nil
		path := "retry"
		attempts = map[string]int{}
		f, err := throttled(path, map[string]string{"limit": "250", "ra": ra}, true)
		if err != nil || string(f.Body) != `{}` || len(waits) != 1 || waits[0] != want {
			t.Errorf("Retry-After %q: %v %v", ra, waits, err)
		}
	}
	if paced != 12 {
		t.Errorf("paced %d times", paced)
	}
	// A pace error stops the fetch.
	stop := errors.New("stop")
	pace = func() error { return stop }
	if _, err := throttled("retry", map[string]string{"limit": "250"}, true); err != stop {
		t.Errorf("pace error: %v", err)
	}
}

func TestFingerprintPageCaps(t *testing.T) {
	isolate(t)
	// Lists that always say there's a next page stop at 8 member pages and 100
	// sponsored pages.
	up := newFPUpstream(t, map[string]http.HandlerFunc{
		"member/congress/112":                  body(`{"members":[{"bioguideId":"H000008","name":"H","partyName":"Republican","state":"Guam"}],"pagination":{"next":"more"}}`),
		"member/H000008/sponsored-legislation": body(`{"sponsoredLegislation":[{"congress":112,"type":"HJRES","number":"3","title":"T","latestAction":{"text":"Vetoed by President."}}],"pagination":{"next":"more"}}`),
	})
	FingerprintFor(112, false)
	v, err := waitFingerprint(t, 112)
	if err != nil {
		t.Fatal(err)
	}
	want := `{"congress":112,"members":[{"bioguideId":"H000008","name":"H","party":"R","state":"GU","chamber":"House","district":null}],"areas":[],"bills":[{"member":0,"type":"hjres","number":"3","title":"T","area":-1,"stage":"Vetoed","introduced":""}]}`
	if string(v.(Fetched).Body) != want {
		t.Errorf("got %s", v.(Fetched).Body)
	}
	members, bills := 0, 0
	for k, n := range up.snapshot() {
		if strings.HasPrefix(k, "member/congress/") {
			members += n
		} else {
			bills += n
		}
	}
	if members != 8 || bills != 100 {
		t.Errorf("%d member pages, %d sponsored pages", members, bills)
	}
}

func TestStageFromLatest(t *testing.T) {
	for text, want := range map[string]string{
		"Became Public Law No: 118-5.":                             "Law",
		"Became Private Law No: 118-1.":                            "Law",
		"Signed by President.":                                     "Law",
		"Vetoed by President.":                                     "Vetoed",
		"Veto message received in Senate.":                         "Vetoed",
		"Presented to President.":                                  "To President",
		"Passed Senate without amendment by Unanimous Consent.":    "Passed Senate",
		"Passed/agreed to in Senate: Resolution agreed to":         "Passed Senate",
		"Resolution agreed to in Senate without amendment":         "Passed Senate",
		"Passed House (Amended) by recorded vote: 220 - 210":       "Passed House",
		"On passage Passed by the Yeas and Nays: 300 - 100":        "Passed House",
		"Resolution agreed to in House":                            "Passed House",
		"Motion to reconsider laid on the table Agreed to without": "Passed House",
		"Failed of passage/not agreed to in House":                 "Failed",
		"On motion to suspend the rules: Failed to pass":           "Failed",
		"Referred to the House Committee on Ways and Means.":       "Committee",
		"Reported by the Committee on Finance.":                    "Committee",
		"Subcommittee Hearings Held":                               "Committee",
		"Introduced in House":                                      "Introduced",
		"":                                                         "Introduced",
		"Sponsor introductory remarks on measure.":                 "Introduced",
		"Star Print ordered on the bill.":                          "Introduced",
		// Priority: the first rule that matches wins.
		"Passed Senate; presented to President":                 "To President",
		"Passed House; referred to the Senate committee":        "Passed House",
		"Presented to President; vetoed by President":           "Vetoed",
		"Committee discharged. Passed Senate with an amendment": "Passed Senate",
	} {
		if got := StageFromLatest(text); got != want {
			t.Errorf("StageFromLatest(%q) = %s, want %s", text, got, want)
		}
	}
}

func TestPartyKeyAndHelpers(t *testing.T) {
	for in, want := range map[string]string{"Democratic": "D", "democrat": "D", "Republican": "R", "rep": "R", "Independent": "I", "Libertarian": "I", "": "I"} {
		if got := partyKey(in); got != want {
			t.Errorf("partyKey(%q) = %s", in, got)
		}
	}
	if congressFirstYear(1) != 1789 || congressFirstYear(118) != 2023 || congressFirstYear(119) != 2025 {
		t.Error("congressFirstYear")
	}
	if fingerprintKey(118) != "fingerprint/v3/118" || fingerprintVersion != "v3" {
		t.Error("fingerprintKey")
	}
	if TTLFor(fingerprintKey(93)) != 30*Day {
		t.Error("fingerprint key TTL")
	}
	for name, code := range map[string]string{"California": "CA", "District of Columbia": "DC", "U.S. Virgin Islands": "VI", "Virgin Islands": "VI", "Northern Mariana Islands": "MP"} {
		if stateCodes[name] != code {
			t.Errorf("stateCodes[%s] = %s", name, stateCodes[name])
		}
	}
	if len(stateCodes) != 57 {
		t.Errorf("%d state names", len(stateCodes))
	}
}

func TestCurrentCongress(t *testing.T) {
	isolate(t)
	for year, want := range map[int]int{1789: 1, 1790: 1, 1791: 2, 2023: 118, 2024: 118, 2025: 119, 2026: 119, 2027: 120} {
		now = func() time.Time { return time.Date(year, 6, 1, 0, 0, 0, 0, time.UTC) }
		if got := CurrentCongress(); got != want {
			t.Errorf("%d: %d, want %d", year, got, want)
		}
	}
}

func TestDefaultPace(t *testing.T) {
	// The real pace waits for the shared ticker (4 a second).
	start := time.Now()
	if err := pace(); err != nil {
		t.Fatal(err)
	}
	if d := time.Since(start); d > time.Second {
		t.Errorf("waited %v", d)
	}
}
