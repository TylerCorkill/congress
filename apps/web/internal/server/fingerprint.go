package server

import (
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"regexp"
	"slices"
	"strconv"
	"strings"
	"sync"
	"time"
)

// The legislative fingerprint of a whole Congress (app/api/fingerprint/[congress]):
// every member who served in it and every bill or resolution they sponsored in it,
// with its policy area and how far it got. congress.gov has no endpoint for bills by
// sponsor party, state or policy area, so this walks member/congress/{congress} and
// each member's whole sponsored-legislation list (see memberBills): ~550 members, one
// to a dozen 250-item pages each, some 2,000 requests. Uncached that takes ten minutes
// or so, so it runs in the background; the route answers 202 with progress until the
// aggregate is in the disk cache. The structs mirror lib/fingerprint.ts: keep them in
// step, and bump fingerprintVersion when the shape or the way it's built changes.

// v3: v1 and v2 stopped paging members' lists early and missed bills.
const fingerprintVersion = "v3"

// FirstFingerprintCongress: congress.gov's bill records (with policy areas) are
// complete from the 93rd Congress (1973) on. lib/fingerprint.ts FIRST_CONGRESS.
const FirstFingerprintCongress = 93

type FPMember struct {
	BioguideID string `json:"bioguideId"`
	Name       string `json:"name"`  // "Wyden, Ron"
	Party      string `json:"party"` // D, R or I
	State      string `json:"state"` // two-letter code
	Chamber    string `json:"chamber"`
	District   *int   `json:"district"`
}

type FPBill struct {
	Member     int    `json:"member"` // index into Members
	Type       string `json:"type"`   // lower case: hr, s, hres, ...
	Number     string `json:"number"`
	Title      string `json:"title"`
	Area       int    `json:"area"`  // index into Areas, -1 for no policy area yet
	Stage      string `json:"stage"` // stageFromLatest (lib/status.ts) of the latest action
	Introduced string `json:"introduced"`
}

type Fingerprint struct {
	Congress int        `json:"congress"`
	Members  []FPMember `json:"members"`
	Areas    []string   `json:"areas"`
	Bills    []FPBill   `json:"bills"`
}

// FingerprintPending is the 202 answer while the aggregate is being built.
type FingerprintPending struct {
	Building bool `json:"building"`
	Done     int  `json:"done"`  // members whose bills are in
	Total    int  `json:"total"` // 0 while the member list loads
}

// CurrentCongress is the Congress sitting now (lib/format.ts CURRENT_CONGRESS).
func CurrentCongress() int { return (now().Year()-1789)/2 + 1 }

func congressFirstYear(c int) int { return 1789 + 2*(c-1) }

// The cache key; TTLFor gives it a day while the Congress sits, 30 days after.
func fingerprintKey(c int) string { return fmt.Sprintf("fingerprint/%s/%d", fingerprintVersion, c) }

type fpBuild struct {
	mu          sync.Mutex
	done, total int
	err         error
	running     bool
}

var (
	fpMu     sync.Mutex
	fpBuilds = map[int]*fpBuild{}
)

// FingerprintFor answers the route: the cached aggregate (a Fetched), or a
// FingerprintPending while a build runs. fresh starts a rebuild that also refetches
// every upstream page. A build that failed reports its error once; the next request
// starts over (the pages that loaded are in the cache by then).
func FingerprintFor(c int, fresh bool) (any, error) {
	if IsDemoKey() {
		return nil, Errorf(http.StatusForbidden, "The fingerprint of a Congress needs a congress.gov API key (CONGRESS_API_KEY in apps/web/.env).")
	}
	fpMu.Lock()
	b := fpBuilds[c]
	if b == nil {
		b = &fpBuild{}
		fpBuilds[c] = b
	}
	fpMu.Unlock()

	b.mu.Lock()
	defer b.mu.Unlock()
	if b.running {
		return FingerprintPending{true, b.done, b.total}, nil
	}
	if b.err != nil {
		err := b.err
		b.err = nil
		return nil, err
	}
	key := fingerprintKey(c)
	if !fresh {
		if f, ok := ReadCached(key, TTLFor(key)); ok {
			return f, nil
		}
	}
	b.running, b.done, b.total = true, 0, 0
	go func() {
		_, err := Cached(key, TTLFor(key), true, func() (json.RawMessage, error) {
			return JSON(buildFingerprint(c, fresh, b))
		})
		b.mu.Lock()
		b.running, b.err = false, err
		b.mu.Unlock()
	}()
	return FingerprintPending{true, 0, 0}, nil
}

// upstream spaces uncached congress.gov requests: a build shares the key's 5,000
// requests an hour with everything else, so it stays at 4 a second.
var upstream = time.NewTicker(250 * time.Millisecond)

// pace waits for the build's next upstream slot; retryWait waits before a retry.
// Tests replace both, so a build runs at once.
var (
	pace      = func() error { <-upstream.C; return nil }
	retryWait = time.Sleep
)

// throttled is CongressAPI at the upstream pace, retrying a 429 or 5xx twice.
func throttled(apiPath string, params map[string]string, fresh bool) (Fetched, error) {
	for attempt := 0; ; attempt++ {
		f, err := congressAPI(apiPath, params, fresh, pace)
		var he *HttpError
		if err == nil || attempt >= 2 || !errors.As(err, &he) || (he.Status != http.StatusTooManyRequests && he.Status < 500) {
			return f, err
		}
		wait := 30 * time.Second
		if s, e := strconv.Atoi(he.RetryAfter); e == nil && s > 0 && s <= 600 {
			wait = time.Duration(s) * time.Second
		}
		retryWait(wait)
	}
}

type memberListPage struct {
	Members []struct {
		BioguideID string `json:"bioguideId"`
		Name       string `json:"name"`
		PartyName  string `json:"partyName"`
		State      string `json:"state"`
		District   *int   `json:"district"`
		Terms      struct {
			Item []struct {
				Chamber   string `json:"chamber"`
				StartYear int    `json:"startYear"`
				EndYear   *int   `json:"endYear"`
			} `json:"item"`
		} `json:"terms"`
	} `json:"members"`
	Pagination struct {
		Next string `json:"next"`
	} `json:"pagination"`
}

type sponsoredPage struct {
	Items []struct {
		Congress       int    `json:"congress"`
		Type           string `json:"type"`
		Number         string `json:"number"`
		Title          string `json:"title"`
		IntroducedDate string `json:"introducedDate"`
		PolicyArea     *struct {
			Name string `json:"name"`
		} `json:"policyArea"`
		LatestAction *struct {
			Text string `json:"text"`
		} `json:"latestAction"`
	} `json:"sponsoredLegislation"`
	Pagination struct {
		Next string `json:"next"`
	} `json:"pagination"`
}

const fpPage = 250

type rawBill struct {
	bill FPBill
	area string
}

func buildFingerprint(c int, fresh bool, b *fpBuild) (Fingerprint, error) {
	fp := Fingerprint{Congress: c, Members: []FPMember{}, Areas: []string{}, Bills: []FPBill{}}
	first := congressFirstYear(c)

	// Everyone who served in the Congress (without currentMember, congress.gov lists
	// former members too). The same pages the Members list loads.
	seenMember := map[string]bool{}
	for offset := 0; offset < 8*fpPage; offset += fpPage {
		f, err := throttled(fmt.Sprintf("member/congress/%d", c), map[string]string{"limit": strconv.Itoa(fpPage), "offset": strconv.Itoa(offset)}, fresh)
		if err != nil {
			return fp, err
		}
		var page memberListPage
		if err := json.Unmarshal(f.Body, &page); err != nil {
			return fp, err
		}
		for _, m := range page.Members {
			if m.BioguideID == "" || seenMember[m.BioguideID] {
				continue
			}
			seenMember[m.BioguideID] = true
			// The chamber they sat in during this Congress: their last term that overlaps
			// it (chamberOf in MembersView).
			chamber := ""
			for _, t := range m.Terms.Item {
				if t.StartYear <= first+1 && (t.EndYear == nil || *t.EndYear >= first) {
					chamber = t.Chamber
				}
			}
			if chamber == "" && len(m.Terms.Item) > 0 {
				chamber = m.Terms.Item[len(m.Terms.Item)-1].Chamber
			}
			ch := "House"
			if strings.Contains(strings.ToLower(chamber), "senate") {
				ch = "Senate"
			}
			fp.Members = append(fp.Members, FPMember{m.BioguideID, m.Name, partyKey(m.PartyName), stateCodes[m.State], ch, m.District})
		}
		if page.Pagination.Next == "" || len(page.Members) == 0 {
			break
		}
	}
	b.mu.Lock()
	b.total = len(fp.Members)
	b.mu.Unlock()

	// Each member's bills, 4 members at a time (the ticker sets the pace).
	type result struct {
		i     int
		bills []rawBill
		err   error
	}
	jobs := make(chan int)
	results := make(chan result)
	var wg sync.WaitGroup
	for w := 0; w < 4; w++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			for i := range jobs {
				bills, err := memberBills(fp.Members[i].BioguideID, c, fresh)
				results <- result{i, bills, err}
			}
		}()
	}
	go func() {
		defer close(jobs)
		for i := range fp.Members {
			jobs <- i
		}
	}()
	go func() {
		wg.Wait()
		close(results)
	}()
	perMember := make([][]rawBill, len(fp.Members))
	var firstErr error
	for r := range results {
		if r.err != nil && firstErr == nil {
			firstErr = fmt.Errorf("sponsored legislation of %s: %w", fp.Members[r.i].BioguideID, r.err)
		}
		perMember[r.i] = r.bills
		b.mu.Lock()
		b.done++
		b.mu.Unlock()
	}
	if firstErr != nil {
		return fp, firstErr
	}

	// Policy areas in name order and bills in member order, so the same upstream data
	// always gives the same bytes.
	seenArea := map[string]bool{}
	for _, list := range perMember {
		for _, r := range list {
			if r.area != "" && !seenArea[r.area] {
				seenArea[r.area] = true
				fp.Areas = append(fp.Areas, r.area)
			}
		}
	}
	slices.Sort(fp.Areas)
	areaIndex := map[string]int{}
	for i, a := range fp.Areas {
		areaIndex[a] = i
	}
	for i, list := range perMember {
		for _, r := range list {
			r.bill.Member = i
			r.bill.Area = -1
			if r.area != "" {
				r.bill.Area = areaIndex[r.area]
			}
			fp.Bills = append(fp.Bills, r.bill)
		}
	}
	return fp, nil
}

// memberBills reads a member's whole sponsored-legislation list and keeps Congress c's
// bills and resolutions (amendments, which have no type, are left out). The whole list,
// because it has no usable order: it starts newest first, but further down it can jump
// back decades and then forward again (Eleanor Holmes Norton's runs 117th, 102nd…113th,
// 117th, 114th…116th, 117th), so no stopping point is safe. The pages are the same for
// every Congress and are the ones the member page loads, so one crawl serves every
// Congress (and the member page) from the cache.
func memberBills(id string, c int, fresh bool) ([]rawBill, error) {
	out := []rawBill{}
	seen := map[string]bool{} // a list that shifts while it's paged can repeat an item
	for offset := 0; offset < 100*fpPage; offset += fpPage {
		f, err := throttled("member/"+id+"/sponsored-legislation", map[string]string{"limit": strconv.Itoa(fpPage), "offset": strconv.Itoa(offset)}, fresh)
		if err != nil {
			return nil, err
		}
		var page sponsoredPage
		if err := json.Unmarshal(f.Body, &page); err != nil {
			return nil, err
		}
		for _, it := range page.Items {
			if it.Congress != c || it.Type == "" || it.Number == "" || seen[it.Type+it.Number] {
				continue
			}
			seen[it.Type+it.Number] = true
			area, action := "", ""
			if it.PolicyArea != nil {
				area = it.PolicyArea.Name
			}
			if it.LatestAction != nil {
				action = it.LatestAction.Text
			}
			out = append(out, rawBill{FPBill{
				Type:       strings.ToLower(it.Type),
				Number:     it.Number,
				Title:      it.Title,
				Stage:      StageFromLatest(action),
				Introduced: it.IntroducedDate,
			}, area})
		}
		if page.Pagination.Next == "" || len(page.Items) == 0 {
			break
		}
	}
	return out, nil
}

// stageRules mirror RULES in lib/status.ts (text only: sponsored-legislation items
// carry no action code). Keep them in step.
var stageRules = []struct {
	stage string
	re    *regexp.Regexp
}{
	{"Law", regexp.MustCompile(`(?i)became (public|private) law|became law|signed by (the )?president`)},
	{"Vetoed", regexp.MustCompile(`(?i)vetoed by president|veto message`)},
	{"To President", regexp.MustCompile(`(?i)presented to president`)},
	{"Passed Senate", regexp.MustCompile(`(?i)passed senate|passed/agreed to in senate|resolution agreed to in senate`)},
	{"Passed House", regexp.MustCompile(`(?i)passed house|passed/agreed to in house|on passage passed|resolution agreed to in house|motion to reconsider laid on the table agreed to`)},
	{"Failed", regexp.MustCompile(`(?i)failed of passage|failed to pass`)},
	{"Committee", regexp.MustCompile(`(?i)referred to|committee|reported by|subcommittee`)},
	{"Introduced", regexp.MustCompile(`(?i)introduced`)},
}

// StageFromLatest is stageFromLatest (lib/status.ts) for a latest action's text.
func StageFromLatest(text string) string {
	for _, r := range stageRules {
		if r.re.MatchString(text) {
			return r.stage
		}
	}
	return "Introduced"
}

// partyKey mirrors lib/format.ts: Democratic -> D, Republican -> R, anything else I.
func partyKey(p string) string {
	switch strings.ToUpper(p + " ")[0] {
	case 'D':
		return "D"
	case 'R':
		return "R"
	}
	return "I"
}

// State names as congress.gov writes them, to codes (lib/format.ts STATES).
var stateCodes = map[string]string{
	"Alabama": "AL", "Alaska": "AK", "American Samoa": "AS", "Arizona": "AZ", "Arkansas": "AR", "California": "CA",
	"Colorado": "CO", "Connecticut": "CT", "Delaware": "DE", "District of Columbia": "DC", "Florida": "FL",
	"Georgia": "GA", "Guam": "GU", "Hawaii": "HI", "Idaho": "ID", "Illinois": "IL", "Indiana": "IN", "Iowa": "IA",
	"Kansas": "KS", "Kentucky": "KY", "Louisiana": "LA", "Maine": "ME", "Maryland": "MD", "Massachusetts": "MA",
	"Michigan": "MI", "Minnesota": "MN", "Mississippi": "MS", "Missouri": "MO", "Montana": "MT", "Nebraska": "NE",
	"Nevada": "NV", "New Hampshire": "NH", "New Jersey": "NJ", "New Mexico": "NM", "New York": "NY",
	"North Carolina": "NC", "North Dakota": "ND", "Northern Mariana Islands": "MP", "Ohio": "OH", "Oklahoma": "OK",
	"Oregon": "OR", "Pennsylvania": "PA", "Puerto Rico": "PR", "Rhode Island": "RI", "South Carolina": "SC",
	"South Dakota": "SD", "Tennessee": "TN", "Texas": "TX", "Utah": "UT", "Vermont": "VT",
	"Virgin Islands": "VI", "U.S. Virgin Islands": "VI", "Virginia": "VA", "Washington": "WA", "West Virginia": "WV",
	"Wisconsin": "WI", "Wyoming": "WY",
}
