package server

import (
	"encoding/json"
	"errors"
	"net"
	"net/http"
	"net/http/httptest"
	"path/filepath"
	"reflect"
	"strings"
	"sync"
	"testing"
)

// senateFixtures serves fixtures/upstream/senate as senate.gov and records the
// User-Agent of each request.
func senateFixtures(t *testing.T) *[]string {
	t.Helper()
	var agents []string
	var mu sync.Mutex
	files := http.FileServer(http.Dir(filepath.Join(fixtures, "senate")))
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		mu.Lock()
		agents = append(agents, r.Header.Get("User-Agent"))
		mu.Unlock()
		files.ServeHTTP(w, r)
	}))
	t.Cleanup(srv.Close)
	senateBase = srv.URL
	return &agents
}

// The keys of RollCall and VoteMember in packages/core/src/votes.ts (Senate side).
var (
	rollCallKeys     = []string{"chamber", "congress", "date", "description", "document", "documentTitle", "majority", "members", "question", "result", "roll", "session", "source"}
	senateMemberKeys = []string{"lisId", "name", "party", "state", "vote"}
	voteListKeys     = []string{"chamber", "congress", "session", "source", "votes"}
	voteListItemKeys = []string{"date", "issue", "nays", "question", "result", "roll", "title", "yeas"}
	voteCasts        = map[string]bool{"Yes": true, "No": true, "Present": true, "Not Voting": true}
)

func TestSenateVoteFixtures(t *testing.T) {
	isolate(t)
	agents := senateFixtures(t)
	// Tallies counted from each file's <vote_cast> elements.
	for _, c := range []struct {
		session, roll      int
		yes, no, notVoting int
		document, majority string
	}{
		{1, 78, 96, 0, 4, "S. 870", "3/5"},
		{1, 94, 95, 2, 3, "S. 870", "3/5"},
		{1, 332, 49, 51, 0, "H.R. 815", "3/5"},
		{2, 39, 49, 50, 1, "H.R. 815", "3/5"},
		{2, 41, 67, 32, 1, "H.R. 815", "3/5"},
		{2, 42, 64, 19, 17, "H.R. 815", "1/2"},
		{2, 43, 40, 53, 7, "H.R. 815", "1/2"},
		{2, 45, 66, 33, 1, "H.R. 815", "3/5"},
		{2, 47, 66, 33, 1, "H.R. 815", "3/5"},
		{2, 48, 70, 29, 1, "H.R. 815", "1/2"},
		{2, 103, 78, 18, 4, "H.R. 2882", "1/2"},
		{2, 105, 45, 51, 4, "H.R. 2882", "1/2"},
		{2, 106, 34, 63, 3, "H.R. 2882", "1/2"},
		{2, 107, 51, 47, 2, "H.R. 2882", "1/2"},
		{2, 108, 51, 47, 2, "H.R. 2882", "1/2"},
		{2, 109, 47, 51, 2, "H.R. 2882", "1/2"},
		{2, 110, 51, 47, 2, "H.R. 2882", "1/2"},
		{2, 111, 47, 51, 2, "H.R. 2882", "1/2"},
		{2, 112, 47, 51, 2, "H.R. 2882", "1/2"},
		{2, 113, 47, 51, 2, "H.R. 2882", "1/2"},
		{2, 114, 74, 24, 2, "H.R. 2882", "3/5"},
		{2, 151, 48, 50, 2, "H.R. 815", "1/2"},
		{2, 152, 80, 19, 1, "H.R. 815", "3/5"},
		{2, 153, 75, 20, 5, "H.R. 815", "3/5"},
		{2, 154, 79, 18, 3, "H.R. 815", "1/2"},
		{2, 200, 88, 2, 10, "S. 870", "1/2"},
	} {
		rc, err := SenateVote(118, c.session, c.roll)
		if err != nil {
			t.Errorf("%d/%d: %v", c.session, c.roll, err)
			continue
		}
		tally := map[string]int{}
		for _, m := range rc.Members {
			tally[m.Vote]++
			if m.LisID == "" || m.Name == "" || m.State == "" || m.Party == "" || !voteCasts[m.Vote] {
				t.Errorf("%d/%d: member %+v", c.session, c.roll, m)
			}
		}
		if len(rc.Members) != 100 || tally["Yes"] != c.yes || tally["No"] != c.no || tally["Not Voting"] != c.notVoting {
			t.Errorf("%d/%d: %d members, tally %v", c.session, c.roll, len(rc.Members), tally)
		}
		if rc.Chamber != "Senate" || rc.Congress != 118 || rc.Session != c.session || rc.Roll != c.roll ||
			rc.Document != c.document || rc.Majority != c.majority || rc.Question == "" || rc.Result == "" || rc.Date == "" || rc.DocTitle == "" {
			t.Errorf("%d/%d: %+v", c.session, c.roll, *rc)
		}
		body, _ := marshal(rc)
		if got := keysOf(t, body); !reflect.DeepEqual(got, rollCallKeys) {
			t.Errorf("%d/%d: keys %v", c.session, c.roll, got)
		}
		var raw struct{ Members []json.RawMessage }
		json.Unmarshal(body, &raw)
		if got := keysOf(t, raw.Members[0]); !reflect.DeepEqual(got, senateMemberKeys) {
			t.Errorf("member keys %v", got)
		}
	}
	if len(*agents) == 0 || (*agents)[0] != "Mozilla/5.0 (congress-tracker)" {
		t.Errorf("User-Agent %v", *agents)
	}

	// One in full.
	rc, _ := SenateVote(118, 1, 78)
	rc.Members = rc.Members[:2]
	got, _ := marshal(rc)
	want := `{"chamber":"Senate","congress":118,"session":1,"roll":78,` +
		`"question":"On Cloture on the Motion to Proceed S. 870",` +
		`"description":"Motion to Invoke Cloture: Motion to Proceed to S. 870",` +
		`"result":"Cloture on the Motion to Proceed Agreed to (96-0, 3/5 majority required)",` +
		`"date":"March 29, 2023,  12:40 PM",` +
		`"source":"` + senateBase + `/legislative/LIS/roll_call_votes/vote1181/vote_118_1_00078.xml",` +
		`"document":"S. 870",` +
		`"documentTitle":"A bill to amend the Federal Fire Prevention and Control Act of 1974 to authorize appropriations for the United States Fire Administration and firefighter assistance grant programs.",` +
		`"majority":"3/5",` +
		`"members":[{"lisId":"S354","name":"Tammy Baldwin","party":"D","state":"WI","vote":"Yes"},` +
		`{"lisId":"S317","name":"John Barrasso","party":"R","state":"WY","vote":"Yes"}]}`
	if string(got) != want {
		t.Errorf("roll call 78:\n got %s\nwant %s", got, want)
	}
}

func TestSenateVoteListFixtures(t *testing.T) {
	isolate(t)
	senateFixtures(t)
	for _, c := range []struct {
		session, votes int
		first          SenateVoteListItem
	}{
		{1, 352, SenateVoteListItem{352, "2023-12-19", "PN36", "On the Nomination", "Confirmed", "Confirmation: Elizabeth H. Richard, of Virginia, to be Coordinator for Counterterrorism", 49, 15}},
		{2, 339, SenateVoteListItem{}},
	} {
		l, err := SenateVoteListFor(118, c.session)
		if err != nil {
			t.Fatal(err)
		}
		if l.Chamber != "Senate" || l.Congress != 118 || l.Session != c.session || len(l.Votes) != c.votes ||
			!strings.HasSuffix(l.Source, "/legislative/LIS/roll_call_lists/vote_menu_118_"+string(rune('0'+c.session))+".xml") {
			t.Errorf("session %d: %s %d %d %s, %d votes", c.session, l.Chamber, l.Congress, l.Session, l.Source, len(l.Votes))
		}
		if c.first.Roll != 0 && l.Votes[0] != c.first {
			t.Errorf("first vote %+v", l.Votes[0])
		}
		year := "2023-"
		if c.session == 2 {
			year = "2024-"
		}
		for _, v := range l.Votes {
			if v.Roll <= 0 || !strings.HasPrefix(v.Date, year) || len(v.Date) != 10 || v.Question == "" || v.Result == "" ||
				strings.ContainsAny(v.Question, "<>\n") || strings.Contains(v.Question, "  ") {
				t.Errorf("session %d: %+v", c.session, v)
				break
			}
		}
		// Every roll call from the highest down to 1.
		if int(l.Votes[0].Roll) != c.votes || l.Votes[len(l.Votes)-1].Roll != 1 {
			t.Errorf("rolls %v..%v", l.Votes[0].Roll, l.Votes[len(l.Votes)-1].Roll)
		}
		body, _ := marshal(l)
		if got := keysOf(t, body); !reflect.DeepEqual(got, voteListKeys) {
			t.Errorf("keys %v", got)
		}
		var raw struct{ Votes []json.RawMessage }
		json.Unmarshal(body, &raw)
		if got := keysOf(t, raw.Votes[0]); !reflect.DeepEqual(got, voteListItemKeys) {
			t.Errorf("item keys %v", got)
		}
	}
}

// fakeSenate serves the given XML for every path.
func fakeSenate(t *testing.T, xml string) {
	t.Helper()
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) { w.Write([]byte(xml)) }))
	t.Cleanup(srv.Close)
	senateBase = srv.URL
}

func TestSenateVoteParsing(t *testing.T) {
	isolate(t)
	fakeSenate(t, `<roll_call_vote>
  <vote_question_text>On the  &quot;Amendment&quot; &amp; more</vote_question_text>
  <vote_title attr="x">Title &lt;1&gt;</vote_title>
  <vote_result_text>Agreed to</vote_result_text>
  <vote_date>January 5, 2024</vote_date>
  <document><document_name>  H.R.
     3684 </document_name></document>
  <members>
    <member><last_name>Doe</last_name><first_name>Jane</first_name><party>I</party><state>VT</state><vote_cast>Present, Giving Live Pair</vote_cast><lis_member_id>S1</lis_member_id></member>
    <member><last_name>Roe</last_name><party>R</party><vote_cast>Aye</vote_cast></member>
    <member><first_name>Al</first_name><vote_cast>no</vote_cast></member>
    <member><vote_cast>Guilty</vote_cast></member>
    <member><vote_cast></vote_cast></member>
    <member><vote_cast>YEA</vote_cast></member>
  </members>
</roll_call_vote>`)
	rc, err := SenateVote(118, 2, 1)
	if err != nil {
		t.Fatal(err)
	}
	if rc.Question != `On the  "Amendment" & more` || rc.Description != "Title <1>" || rc.Document != "H.R. 3684" || rc.DocTitle != "" || rc.Majority != "" {
		t.Errorf("%+v", rc)
	}
	var votes, names []string
	for _, m := range rc.Members {
		votes = append(votes, m.Vote)
		names = append(names, m.Name)
	}
	if want := []string{"Present", "Yes", "No", "Not Voting", "Not Voting", "Yes"}; !reflect.DeepEqual(votes, want) {
		t.Errorf("votes %q", votes)
	}
	if want := []string{"Jane Doe", "Roe", "Al", "", "", ""}; !reflect.DeepEqual(names, want) {
		t.Errorf("names %q", names)
	}
	// No document or majority: the keys are left out, as RollCall's optional fields.
	body, _ := marshal(rc)
	if strings.Contains(string(body), "documentTitle") || strings.Contains(string(body), "majority") {
		t.Errorf("empty optional fields sent: %s", body)
	}

	// No members at all: an empty list, not null.
	fakeSenate(t, `<roll_call_vote></roll_call_vote>`)
	rc, _ = SenateVote(118, 2, 2)
	if body, _ := marshal(rc); !strings.Contains(string(body), `"members":[]`) || strings.Contains(string(body), "document") {
		t.Errorf("empty: %s", body)
	}
	if !strings.HasSuffix(rc.Source, "/legislative/LIS/roll_call_votes/vote1182/vote_118_2_00002.xml") {
		t.Errorf("source %s", rc.Source)
	}
}

func TestSenateVoteListParsing(t *testing.T) {
	isolate(t)
	fakeSenate(t, `<vote_summary><congress_year>2024</congress_year><votes>
  <vote><vote_number>00005</vote_number><vote_date>5-Jan</vote_date><issue>S. 1</issue>
    <question>On <em>the</em>
      Motion</question><result>Agreed to</result><vote_tally><yeas>51</yeas><nays>x</nays></vote_tally><title>A &amp; B</title></vote>
  <vote><vote_number>4</vote_number><vote_date>12-Foo</vote_date></vote>
  <vote><vote_number></vote_number><vote_date>12</vote_date><yeas>Infinity</yeas></vote>
  <vote><vote_date>123-Dec</vote_date></vote>
</votes></vote_summary>`)
	l, err := SenateVoteListFor(118, 2)
	if err != nil {
		t.Fatal(err)
	}
	want := []SenateVoteListItem{
		{5, "2024-01-05", "S. 1", "On the Motion", "Agreed to", "A & B", 51, 0},
		{4, "", "", "", "", "", 0, 0},
		{0, "", "", "", "", "", 0, 0},
		{0, "2024-12-123", "", "", "", "", 0, 0},
	}
	if !reflect.DeepEqual(l.Votes, want) {
		t.Errorf("votes\n got %+v\nwant %+v", l.Votes, want)
	}
	// Without congress_year there are no dates; without votes, an empty list.
	fakeSenate(t, `<vote_summary><vote><vote_number>1</vote_number><vote_date>5-Jan</vote_date></vote></vote_summary>`)
	l, _ = SenateVoteListFor(118, 2)
	if l.Votes[0].Date != "" {
		t.Errorf("date without a year: %q", l.Votes[0].Date)
	}
	fakeSenate(t, `<vote_summary/>`)
	l, _ = SenateVoteListFor(118, 2)
	if body, _ := marshal(l); !strings.Contains(string(body), `"votes":[]`) {
		t.Errorf("empty: %s", body)
	}
}

func TestSenateFetchErrors(t *testing.T) {
	isolate(t)
	senateFixtures(t)
	// A roll call that doesn't exist: senate.gov's status, with its host.
	_, err := SenateVote(118, 1, 99999)
	var he *HttpError
	host := strings.TrimPrefix(senateBase, "http://")
	if !errors.As(err, &he) || he.Status != 404 || he.Message != "Could not load roll call (404) from "+host {
		t.Errorf("missing roll call: %#v", err)
	}
	if _, err := SenateVoteListFor(118, 9); !errors.As(err, &he) || he.Status != 404 {
		t.Errorf("missing list: %v", err)
	}

	ln, _ := net.Listen("tcp", "127.0.0.1:0")
	senateBase = "http://" + ln.Addr().String()
	ln.Close()
	if _, err := SenateVote(118, 1, 1); err == nil || !strings.HasPrefix(err.Error(), "fetch failed: ") {
		t.Errorf("unreachable: %v", err)
	}
	if _, err := SenateVoteListFor(118, 1); err == nil {
		t.Error("unreachable list: no error")
	}
	senateBase = "http://bad host"
	if _, err := SenateVote(118, 1, 1); err == nil {
		t.Error("bad base: no error")
	}

	// A body cut short.
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Length", "100")
		w.Write([]byte("<roll_call_vote>"))
		conn, _, _ := w.(http.Hijacker).Hijack()
		conn.Close()
	}))
	defer srv.Close()
	senateBase = srv.URL
	if _, err := SenateVote(118, 1, 1); err == nil {
		t.Error("short body: no error")
	}
}

func TestXMLText(t *testing.T) {
	for _, c := range []struct{ block, tag, want string }{
		{`<a>x</a>`, "a", "x"},
		{`<a b="1">  x  </a>`, "a", "x"},
		{`<ab>no</ab><a>yes</a>`, "a", "yes"},
		{`<a>1</a><a>2</a>`, "a", "1"},
		{`<a/>`, "a", ""},
		{`<a>multi
line</a>`, "a", "multi\nline"},
		{`<a>&amp;lt;</a>`, "a", "&lt;"}, // decoded once
		{`<a>&apos;&quot;</a>`, "a", `'"`},
		{``, "a", ""},
	} {
		if got := xmlText(c.block, c.tag); got != c.want {
			t.Errorf("xmlText(%q, %s) = %q, want %q", c.block, c.tag, got, c.want)
		}
	}
}

func TestPadStart2AndNumberOr0(t *testing.T) {
	for in, want := range map[string]string{"": "00", "5": "05", "12": "12", "123": "123"} {
		if got := padStart2(in); got != want {
			t.Errorf("padStart2(%q) = %q", in, got)
		}
	}
	for in, want := range map[string]float64{"": 0, "7": 7, "007": 7, " 3 ": 3, "x": 0, "Infinity": 0, "-1e999": 0, "-4": -4, "1.5": 1.5} {
		if got := numberOr0(in); got != want {
			t.Errorf("numberOr0(%q) = %v", in, got)
		}
	}
}
