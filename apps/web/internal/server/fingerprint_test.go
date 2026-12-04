package server

import (
	"encoding/json"
	"errors"
	"fmt"
	"net"
	"net/http"
	"reflect"
	"strconv"
	"strings"
	"sync"
	"sync/atomic"
	"testing"
	"time"
)

const fpMembersPage1 = `{
  "members": [
    {"bioguideId": "A1", "name": "Alpha, A", "partyName": "Democratic", "state": "Alabama", "district": null,
     "terms": {"item": [
       {"chamber": "House of Representatives", "startYear": 2011, "endYear": 2019},
       {"chamber": "Senate", "startYear": 2023}]}},
    {"bioguideId": "B1", "name": "Beta, B", "partyName": "Republican", "state": "Texas", "district": 5,
     "terms": {"item": [{"chamber": "House of Representatives", "startYear": 2019, "endYear": 2027}]}},
    {"bioguideId": "C1", "name": "Gamma, C", "partyName": "Independent", "state": "Vermont",
     "terms": {"item": [{"chamber": "Senate", "startYear": 2001, "endYear": 2013}]}},
    {"bioguideId": "", "name": "Nobody"}
  ],
  "pagination": {"next": "https://api.congress.gov/v3/member/congress/119?offset=250"}
}`

const fpMembersPage2 = `{
  "members": [
    {"bioguideId": "B1", "name": "Beta again", "partyName": "Republican", "state": "Texas"},
    {"bioguideId": "D1", "name": "Delta, D", "partyName": "", "state": "Nowhere"}
  ],
  "pagination": {}
}`

const fpSponsoredA1P1 = `{
  "sponsoredLegislation": [
    {"congress": 119, "type": "HR", "number": "1", "title": "T1", "introducedDate": "2025-01-03",
     "policyArea": {"name": "Health"}, "latestAction": {"text": "Became Public Law No: 119-1."}},
    {"congress": 118, "type": "HR", "number": "9", "title": "old"},
    {"congress": 119, "type": "", "number": "9", "title": "an amendment"},
    {"congress": 119, "type": "S", "number": "", "title": "no number"},
    {"congress": 119, "type": "HR", "number": "1", "title": "T1 again"},
    {"congress": 119, "type": "S", "number": "2", "title": "T2", "introducedDate": "2025-01-04"}
  ],
  "pagination": {"next": "x"}
}`

const fpSponsoredA1P2 = `{
  "sponsoredLegislation": [
    {"congress": 119, "type": "HRES", "number": "3", "title": "T3", "introducedDate": "2025-02-01",
     "policyArea": {"name": "Agriculture"}, "latestAction": {"text": "Referred to the Committee on Rules."}}
  ],
  "pagination": {}
}`

const fpSponsoredC1 = `{
  "sponsoredLegislation": [
    {"congress": 119, "type": "SRES", "number": "4", "title": "T4", "introducedDate": "2025-03-01",
     "policyArea": {"name": "Health"}, "latestAction": {"text": "Passed Senate without amendment."}}
  ]
}`

var fpWant = Fingerprint{
	Congress: 119,
	Members: []FPMember{
		{"A1", "Alpha, A", "D", "AL", "Senate", nil},
		{"B1", "Beta, B", "R", "TX", "House", intp(5)},
		{"C1", "Gamma, C", "I", "VT", "Senate", nil},
		{"D1", "Delta, D", "I", "", "House", nil},
	},
	Areas: []string{"Agriculture", "Health"},
	Bills: []FPBill{
		{0, "hr", "1", "T1", 1, "Law", "2025-01-03"},
		{0, "s", "2", "T2", -1, "Introduced", "2025-01-04"},
		{0, "hres", "3", "T3", 0, "Committee", "2025-02-01"},
		{2, "sres", "4", "T4", 1, "Passed Senate", "2025-03-01"},
	},
}

func intp(n int) *int { return &n }

// fpServer is a fake congress.gov for the fingerprint build.
type fpServer struct {
	mu       sync.Mutex
	paths    []string
	gate     chan struct{} // when set, sponsored-legislation requests wait for it to close
	override func(w http.ResponseWriter, r *http.Request) bool
}

func (s *fpServer) count(prefix string) int {
	s.mu.Lock()
	defer s.mu.Unlock()
	n := 0
	for _, p := range s.paths {
		if strings.HasPrefix(p, prefix) {
			n++
		}
	}
	return n
}

func (s *fpServer) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	s.mu.Lock()
	s.paths = append(s.paths, strings.TrimPrefix(r.URL.Path, "/v3/"))
	gate, override := s.gate, s.override
	s.mu.Unlock()
	if override != nil && override(w, r) {
		return
	}
	path := strings.TrimPrefix(r.URL.Path, "/v3/")
	offset := r.URL.Query().Get("offset")
	switch {
	case strings.HasPrefix(path, "member/congress/"):
		if offset == "0" {
			w.Write([]byte(fpMembersPage1))
		} else {
			w.Write([]byte(fpMembersPage2))
		}
	case strings.HasSuffix(path, "/sponsored-legislation"):
		if gate != nil {
			<-gate
		}
		switch {
		case path == "member/A1/sponsored-legislation" && offset == "0":
			w.Write([]byte(fpSponsoredA1P1))
		case path == "member/A1/sponsored-legislation":
			w.Write([]byte(fpSponsoredA1P2))
		case path == "member/B1/sponsored-legislation":
			w.Write([]byte(`{"sponsoredLegislation": [], "pagination": {"next": "x"}}`))
		case path == "member/C1/sponsored-legislation":
			w.Write([]byte(fpSponsoredC1))
		default:
			w.Write([]byte(`{"sponsoredLegislation": []}`))
		}
	default:
		http.NotFound(w, r)
	}
}

// waitFP polls FingerprintFor until it is no longer pending.
func waitFP(t *testing.T, c int) (any, error) {
	t.Helper()
	deadline := time.Now().Add(20 * time.Second)
	for time.Now().Before(deadline) {
		v, err := FingerprintFor(c, false)
		if _, pending := v.(FingerprintPending); !pending || err != nil {
			return v, err
		}
		time.Sleep(2 * time.Millisecond)
	}
	t.Fatal("the fingerprint build never finished")
	return nil, nil
}

func decodeFP(t *testing.T, v any) Fingerprint {
	t.Helper()
	f, ok := v.(Fetched)
	if !ok {
		t.Fatalf("got %T, want Fetched", v)
	}
	var fp Fingerprint
	if err := json.Unmarshal(f.Body, &fp); err != nil {
		t.Fatal(err)
	}
	return fp
}

func TestFingerprintBuild(t *testing.T) {
	setup(t)
	clock := newClock(t, time.Date(2026, 6, 1, 0, 0, 0, 0, time.UTC))
	srv := &fpServer{}
	upstreamServer(t, srv)
	var paced atomic.Int32
	swap(t, &pace, func() { paced.Add(1) })

	v, err := FingerprintFor(119, false)
	if p, ok := v.(FingerprintPending); err != nil || !ok || !p.Building {
		t.Fatalf("first call = %#v, %v", v, err)
	}
	v, err = waitFP(t, 119)
	if err != nil {
		t.Fatal(err)
	}
	if got := decodeFP(t, v); !reflect.DeepEqual(got, fpWant) {
		t.Errorf("got  %+v\nwant %+v", got, fpWant)
	}
	if f := v.(Fetched); f.TTL != Day {
		t.Errorf("TTL = %v, want a day for the current Congress", f.TTL)
	}
	// 2 member pages + A1 (2 pages) + B1 + C1 + D1 = 7.
	if srv.count("member/congress/119") != 2 || srv.count("member/A1/") != 2 || paced.Load() != 7 {
		t.Errorf("paths = %v, paced %d", srv.paths, paced.Load())
	}

	// Cached now: no new requests, and an old entry is rebuilt.
	before := len(srv.paths)
	if v, err := FingerprintFor(119, false); err != nil || !reflect.DeepEqual(decodeFP(t, v), fpWant) || len(srv.paths) != before {
		t.Errorf("cached call: %v, %d new requests", err, len(srv.paths)-before)
	}
	clock.advance(25 * time.Hour)
	if v, _ := FingerprintFor(119, false); !isPending(v) {
		t.Errorf("expired entry: got %T, want a rebuild", v)
	}
	if _, err := waitFP(t, 119); err != nil {
		t.Fatal(err)
	}

	// fresh refetches every page, even the cached ones.
	before = len(srv.paths)
	if v, _ := FingerprintFor(119, true); !isPending(v) {
		t.Errorf("fresh: got %T", v)
	}
	if _, err := waitFP(t, 119); err != nil {
		t.Fatal(err)
	}
	if len(srv.paths)-before != 7 {
		t.Errorf("fresh fetched %d pages, want 7", len(srv.paths)-before)
	}
}

func isPending(v any) bool { _, ok := v.(FingerprintPending); return ok }

func TestFingerprintPastCongressTTL(t *testing.T) {
	setup(t)
	newClock(t, time.Date(2026, 6, 1, 0, 0, 0, 0, time.UTC))
	upstreamServer(t, &fpServer{})
	FingerprintFor(118, false)
	v, err := waitFP(t, 118)
	if err != nil {
		t.Fatal(err)
	}
	if f := v.(Fetched); f.TTL != 30*Day {
		t.Errorf("TTL = %v", f.TTL)
	}
}

func TestFingerprintProgress(t *testing.T) {
	setup(t)
	newClock(t, time.Date(2026, 6, 1, 0, 0, 0, 0, time.UTC))
	srv := &fpServer{gate: make(chan struct{})}
	upstreamServer(t, srv)
	FingerprintFor(119, false)

	deadline := time.Now().Add(10 * time.Second)
	for {
		v, _ := FingerprintFor(119, true) // fresh while running changes nothing
		if p := v.(FingerprintPending); p.Total == 4 {
			if p.Done != 0 || !p.Building {
				t.Errorf("pending = %+v", p)
			}
			break
		}
		if time.Now().After(deadline) {
			t.Fatal("never saw the member total")
		}
		time.Sleep(2 * time.Millisecond)
	}
	close(srv.gate)
	if _, err := waitFP(t, 119); err != nil {
		t.Fatal(err)
	}
	if b := fpBuilds[119]; b.done != 4 {
		t.Errorf("done = %d", b.done)
	}
}

func TestFingerprintDemoKey(t *testing.T) {
	setup(t)
	t.Setenv("CONGRESS_API_KEY", "")
	v, err := FingerprintFor(119, false)
	var he *HttpError
	if v != nil || !errors.As(err, &he) || he.Status != 403 || len(fpBuilds) != 0 {
		t.Errorf("got %v, %v", v, err)
	}
}

func TestFingerprintErrors(t *testing.T) {
	tests := []struct {
		name     string
		override func(w http.ResponseWriter, r *http.Request) bool
		want     string
	}{
		{"member list upstream error", func(w http.ResponseWriter, r *http.Request) bool {
			if strings.HasPrefix(r.URL.Path, "/v3/member/congress/") {
				w.WriteHeader(500)
				w.Write([]byte(`{"error":"down"}`))
				return true
			}
			return false
		}, "down"},
		{"member list shape", func(w http.ResponseWriter, r *http.Request) bool {
			if strings.HasPrefix(r.URL.Path, "/v3/member/congress/") {
				w.Write([]byte(`{"members": 5}`))
				return true
			}
			return false
		}, "json: cannot unmarshal"},
		{"sponsored list shape", func(w http.ResponseWriter, r *http.Request) bool {
			if strings.HasSuffix(r.URL.Path, "/sponsored-legislation") {
				w.Write([]byte(`{"sponsoredLegislation": 5}`))
				return true
			}
			return false
		}, "sponsored legislation of "},
		{"sponsored upstream error, several members", func(w http.ResponseWriter, r *http.Request) bool {
			if strings.HasSuffix(r.URL.Path, "/sponsored-legislation") {
				w.WriteHeader(404)
				return true
			}
			return false
		}, "sponsored legislation of "},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			setup(t)
			newClock(t, time.Date(2026, 6, 1, 0, 0, 0, 0, time.UTC))
			srv := &fpServer{override: tt.override}
			upstreamServer(t, srv)
			FingerprintFor(119, false)
			v, err := waitFP(t, 119)
			if v != nil || err == nil || !strings.Contains(err.Error(), tt.want) {
				t.Fatalf("got %v, %v; want an error containing %q", v, err, tt.want)
			}
			// The error is reported once; the next request starts over.
			if v, err := FingerprintFor(119, false); err != nil || !isPending(v) {
				t.Errorf("after the error: %v, %v", v, err)
			}
			if _, err := waitFP(t, 119); err == nil {
				t.Error("the second build should fail too")
			}
		})
	}
}

func TestFingerprintMemberPagesAreBounded(t *testing.T) {
	setup(t)
	newClock(t, time.Date(2026, 6, 1, 0, 0, 0, 0, time.UTC))
	srv := &fpServer{override: func(w http.ResponseWriter, r *http.Request) bool {
		path := strings.TrimPrefix(r.URL.Path, "/v3/")
		switch {
		case strings.HasPrefix(path, "member/congress/"):
			w.Write([]byte(`{"members":[{"bioguideId":"Z1","name":"Z","state":"Ohio"}],"pagination":{"next":"x"}}`))
		case path == "member/Z1/sponsored-legislation":
			w.Write([]byte(`{"sponsoredLegislation":[{"congress":119,"type":"HR","number":"1"}],"pagination":{"next":"x"}}`))
		}
		return true
	}}
	upstreamServer(t, srv)
	FingerprintFor(119, false)
	v, err := waitFP(t, 119)
	if err != nil {
		t.Fatal(err)
	}
	if srv.count("member/congress/") != 8 || srv.count("member/Z1/") != 100 {
		t.Errorf("member pages %d, sponsored pages %d", srv.count("member/congress/"), srv.count("member/Z1/"))
	}
	if fp := decodeFP(t, v); len(fp.Members) != 1 || len(fp.Bills) != 1 || fp.Bills[0].Area != -1 {
		t.Errorf("fp = %+v", fp)
	}
}

func TestFingerprintEmptyMemberListStops(t *testing.T) {
	setup(t)
	newClock(t, time.Date(2026, 6, 1, 0, 0, 0, 0, time.UTC))
	srv := &fpServer{override: func(w http.ResponseWriter, r *http.Request) bool {
		w.Write([]byte(`{"members":[],"pagination":{"next":"x"}}`))
		return true
	}}
	upstreamServer(t, srv)
	FingerprintFor(119, false)
	v, err := waitFP(t, 119)
	if err != nil || srv.count("member/congress/") != 1 {
		t.Fatalf("%v, %d requests", err, srv.count("member/congress/"))
	}
	if fp := decodeFP(t, v); len(fp.Members) != 0 || len(fp.Bills) != 0 || len(fp.Areas) != 0 {
		t.Errorf("fp = %+v", fp)
	}
}

func TestFingerprintGET(t *testing.T) {
	setup(t)
	newClock(t, time.Date(2026, 6, 1, 0, 0, 0, 0, time.UTC))
	upstreamServer(t, &fpServer{})
	at := func(c string) func(*http.Request) { return pathValues(map[string]string{"congress": c}) }

	for _, tt := range []struct {
		c      string
		status int
		body   string
	}{
		{"abc", 400, `{"error":"Invalid number: abc"}`},
		{"92", 404, `{"error":"No fingerprint for Congress 92: they run from the 93rd to the current one"}`},
		{"120", 404, `{"error":"No fingerprint for Congress 120: they run from the 93rd to the current one"}`},
	} {
		if w := get(FingerprintGET, "/api/fingerprint/"+tt.c, at(tt.c)); w.Code != tt.status || w.Body.String() != tt.body {
			t.Errorf("%s: %d %q", tt.c, w.Code, w.Body.String())
		}
	}

	w := get(FingerprintGET, "/api/fingerprint/119?fresh=1", at("119"))
	if w.Code != 202 || !strings.HasPrefix(w.Body.String(), `{"building":true`) {
		t.Fatalf("%d %q", w.Code, w.Body.String())
	}
	waitFP(t, 119)
	w = get(FingerprintGET, "/api/fingerprint/119", at("119"))
	if w.Code != 200 || w.Header().Get("X-Cache-TTL") != "86400" || !strings.Contains(w.Body.String(), `"congress":119`) {
		t.Errorf("%d %q %v", w.Code, w.Body.String(), w.Header())
	}
}

func TestThrottled(t *testing.T) {
	setup(t)
	var sleeps []time.Duration
	swap(t, &sleep, func(d time.Duration) { sleeps = append(sleeps, d) })
	var paced int
	swap(t, &pace, func() { paced++ })

	type step struct {
		status     int
		retryAfter string
	}
	tests := []struct {
		name   string
		steps  []step
		status int // final status, 0 for success
		sleeps []time.Duration
	}{
		{"ok", []step{{200, ""}}, 0, nil},
		{"429 then ok", []step{{429, "5"}, {200, ""}}, 0, []time.Duration{5 * time.Second}},
		{"429 without Retry-After", []step{{429, ""}, {200, ""}}, 0, []time.Duration{30 * time.Second}},
		{"Retry-After not a number", []step{{429, "soon"}, {200, ""}}, 0, []time.Duration{30 * time.Second}},
		{"Retry-After zero", []step{{429, "0"}, {200, ""}}, 0, []time.Duration{30 * time.Second}},
		{"Retry-After too long", []step{{429, "601"}, {200, ""}}, 0, []time.Duration{30 * time.Second}},
		{"Retry-After at the limit", []step{{429, "600"}, {200, ""}}, 0, []time.Duration{600 * time.Second}},
		{"503 twice then ok", []step{{503, ""}, {500, ""}, {200, ""}}, 0, []time.Duration{30 * time.Second, 30 * time.Second}},
		{"gives up after three tries", []step{{500, ""}, {500, ""}, {502, ""}, {200, ""}}, 502, []time.Duration{30 * time.Second, 30 * time.Second}},
		{"404 is final", []step{{404, ""}, {200, ""}}, 404, nil},
		{"400 is final", []step{{400, ""}, {200, ""}}, 400, nil},
	}
	for i, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			sleeps, paced = nil, 0
			var n int
			upstreamServer(t, http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
				s := tt.steps[n]
				n++
				if s.retryAfter != "" {
					w.Header().Set("Retry-After", s.retryAfter)
				}
				w.WriteHeader(s.status)
				if s.status == 200 {
					w.Write([]byte(`{}`))
				}
			}))
			_, err := throttled(fmt.Sprintf("bill/%d", i), nil, true)
			var he *HttpError
			switch {
			case tt.status == 0 && err != nil:
				t.Errorf("err = %v", err)
			case tt.status != 0 && (!errors.As(err, &he) || he.Status != tt.status):
				t.Errorf("err = %v, want %d", err, tt.status)
			}
			if !reflect.DeepEqual(sleeps, tt.sleeps) || paced != n {
				t.Errorf("sleeps = %v (want %v), paced %d for %d requests", sleeps, tt.sleeps, paced, n)
			}
		})
	}

	t.Run("network errors are final", func(t *testing.T) {
		sleeps = nil
		l, _ := net.Listen("tcp", "127.0.0.1:0")
		addr := l.Addr().String()
		l.Close()
		swap(t, &apiBase, "http://"+addr+"/v3")
		if _, err := throttled("bill/x", nil, true); err == nil || len(sleeps) != 0 {
			t.Errorf("err = %v, sleeps = %v", err, sleeps)
		}
	})

	t.Run("cache hits are not paced", func(t *testing.T) {
		paced = 0
		upstreamServer(t, http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) { w.Write([]byte(`{}`)) }))
		throttled("bill/cached", nil, false)
		throttled("bill/cached", nil, false)
		if paced != 1 {
			t.Errorf("paced %d times", paced)
		}
	})
}

func TestRealPaceAndSleep(t *testing.T) {
	// The package defaults: pace waits for the next 250 ms tick; sleep is time.Sleep.
	start := time.Now()
	pace()
	if time.Since(start) > 2*time.Second {
		t.Error("pace blocked too long")
	}
	sleep(time.Millisecond)
}

func TestStageFromLatest(t *testing.T) {
	tests := map[string]string{
		"Became Public Law No: 119-1.":                       "Law",
		"Became Private Law No: 119-1.":                      "Law",
		"Signed by President.":                               "Law",
		"Vetoed by President.":                               "Vetoed",
		"Presented to President.":                            "To President",
		"Passed Senate with an amendment":                    "Passed Senate",
		"Passed/agreed to in Senate: ok":                     "Passed Senate",
		"Resolution agreed to in Senate":                     "Passed Senate",
		"Passed House":                                       "Passed House",
		"On passage Passed by recorded vote":                 "Passed House",
		"Resolution agreed to in House":                      "Passed House",
		"Failed of passage in House":                         "Failed",
		"Referred to the Committee on Rules":                 "Committee",
		"Ordered to be Reported by the Subcommittee":         "Committee",
		"Introduced in House":                                "Introduced",
		"":                                                   "Introduced",
		"Something unrecognised":                             "Introduced",
		"Referred to the House Committee. Passed Senate too": "Passed Senate",
	}
	for in, want := range tests {
		if got := StageFromLatest(in); got != want {
			t.Errorf("StageFromLatest(%q) = %q, want %q", in, got, want)
		}
	}
}

func TestPartyKey(t *testing.T) {
	for in, want := range map[string]string{
		"Democratic": "D", "democratic": "D", "Republican": "R", "Independent": "I",
		"": "I", "Libertarian": "I", "Democratic-Farmer-Labor": "D",
	} {
		if got := partyKey(in); got != want {
			t.Errorf("partyKey(%q) = %q, want %q", in, got, want)
		}
	}
}

func TestFingerprintHelpers(t *testing.T) {
	if congressFirstYear(1) != 1789 || congressFirstYear(119) != 2025 {
		t.Error("congressFirstYear")
	}
	if got := fingerprintKey(119); got != "fingerprint/"+fingerprintVersion+"/119" {
		t.Errorf("fingerprintKey = %q", got)
	}
	if strconv.Itoa(FirstFingerprintCongress) != "93" {
		t.Error("FirstFingerprintCongress")
	}
}
