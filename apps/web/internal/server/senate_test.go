package server

import (
	"errors"
	"net"
	"net/http"
	"reflect"
	"strings"
	"testing"
)

func TestXMLText(t *testing.T) {
	tests := []struct {
		name, block, tag, want string
	}{
		{"plain", "<a>x</a>", "a", "x"},
		{"trimmed", "<a>\n  x y \n</a>", "a", "x y"},
		{"entities", "<a>&lt;b&gt; &amp; &quot;c&quot; &apos;d&apos;</a>", "a", `<b> & "c" 'd'`},
		{"attributes", `<a id="1">x</a>`, "a", "x"},
		{"first of several", "<a>1</a><a>2</a>", "a", "1"},
		{"missing", "<b>x</b>", "a", ""},
		{"empty", "<a></a>", "a", ""},
		{"prefix is not the tag", "<ab>x</ab>", "a", ""},
		{"multiline", "<a>one\ntwo</a>", "a", "one\ntwo"},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			if got := xmlText(tt.block, tt.tag); got != tt.want {
				t.Errorf("xmlText = %q, want %q", got, tt.want)
			}
		})
	}
}

func TestNormalizeVote(t *testing.T) {
	tests := map[string]string{
		"Yea": "Yes", "yea": "Yes", "Aye": "Yes",
		"Nay": "No", "NO": "No",
		"Present": "Present", "Present, Giving Live Pair": "Present",
		"Not Voting": "Not Voting", "": "Not Voting", "Yeah": "Not Voting",
	}
	for in, want := range tests {
		if got := normalizeVote(in); got != want {
			t.Errorf("normalizeVote(%q) = %q, want %q", in, got, want)
		}
	}
}

func TestPadStart2AndNumberOr0(t *testing.T) {
	for in, want := range map[string]string{"": "00", "5": "05", "12": "12", "123": "123"} {
		if got := padStart2(in); got != want {
			t.Errorf("padStart2(%q) = %q, want %q", in, got, want)
		}
	}
	for in, want := range map[string]float64{"": 0, "12": 12, "00012": 12, " 3 ": 3, "x": 0, "Infinity": 0, "-Infinity": 0, "-4": -4} {
		if got := numberOr0(in); got != want {
			t.Errorf("numberOr0(%q) = %v, want %v", in, got, want)
		}
	}
}

func serveXML(t *testing.T, files map[string]string) (hits *[]string) {
	t.Helper()
	var seen []string
	upstreamServer(t, http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		seen = append(seen, r.URL.Path+" "+r.Header.Get("User-Agent"))
		body, ok := files[r.URL.Path]
		if !ok {
			http.NotFound(w, r)
			return
		}
		w.Write([]byte(body))
	}))
	return &seen
}

func TestSenateVote(t *testing.T) {
	setup(t)
	hits := serveXML(t, map[string]string{
		"/legislative/LIS/roll_call_votes/vote1191/vote_119_1_00012.xml": readTestdata(t, "vote_detail.xml"),
	})
	got, err := SenateVote(119, 1, 12)
	if err != nil {
		t.Fatal(err)
	}
	want := &RollCall{
		Chamber:     "Senate",
		Congress:    119,
		Session:     1,
		Roll:        12,
		Question:    `On the Nomination (Confirmation: Jane & Co <Doe>)`,
		Description: `A "quoted" title`,
		Result:      "Nomination Confirmed (51-47)",
		Date:        "November 20, 2025,  04:15 PM",
		Source:      senateBase + "/legislative/LIS/roll_call_votes/vote1191/vote_119_1_00012.xml",
		Document:    "PN1272-5 Extra",
		DocTitle:    "Jane Doe, of Ohio",
		Majority:    "1/2",
		Members: []VoteMember{
			{"S001", "Al Alpha", "R", "AL", "Yes"},
			{"S002", "Bea Beta", "D", "CA", "No"},
			{"S003", "Gamma", "I", "VT", "Present"},
			{"S004", "Dee Delta", "D", "NY", "Not Voting"},
		},
	}
	if !reflect.DeepEqual(got, want) {
		t.Errorf("got  %+v\nwant %+v", got, want)
	}
	if len(*hits) != 1 || !strings.HasSuffix((*hits)[0], "Mozilla/5.0 (congress-tracker)") {
		t.Errorf("hits = %v", *hits)
	}
}

func TestSenateVoteWithoutMembers(t *testing.T) {
	setup(t)
	serveXML(t, map[string]string{
		"/legislative/LIS/roll_call_votes/vote1161/vote_116_1_00001.xml": "<roll_call_vote></roll_call_vote>",
	})
	got, err := SenateVote(116, 1, 1)
	if err != nil {
		t.Fatal(err)
	}
	if got.Members == nil || len(got.Members) != 0 || got.Document != "" || got.Majority != "" {
		t.Errorf("got %+v", got)
	}
}

func TestSenateVoteList(t *testing.T) {
	setup(t)
	serveXML(t, map[string]string{
		"/legislative/LIS/roll_call_lists/vote_menu_119_1.xml": readTestdata(t, "vote_list.xml"),
	})
	got, err := SenateVoteListFor(119, 1)
	if err != nil {
		t.Fatal(err)
	}
	want := &SenateVoteList{
		Chamber:  "Senate",
		Congress: 119,
		Session:  1,
		Source:   senateBase + "/legislative/LIS/roll_call_lists/vote_menu_119_1.xml",
		Votes: []SenateVoteListItem{
			{Roll: 12, Date: "2025-11-20", Issue: "PN1272-5", Question: "On the Nomination Confirmation: Jane Doe", Result: "Confirmed", Title: "Jane Doe, of Ohio", Yeas: 0, Nays: 0},
			{Roll: 1, Date: "2025-01-03", Issue: "H.R. 1", Question: "On Passage", Result: "Passed", Title: "Big bill"},
			{Roll: 2},
			{Roll: 3},
		},
	}
	// vote 12 keeps its tally in a nested element the regexes read directly.
	want.Votes[0].Yeas, want.Votes[0].Nays = 51, 47
	if !reflect.DeepEqual(got, want) {
		t.Errorf("got  %+v\nwant %+v", got, want)
	}
}

func TestSenateVoteListWithoutYear(t *testing.T) {
	setup(t)
	serveXML(t, map[string]string{
		"/legislative/LIS/roll_call_lists/vote_menu_119_2.xml": "<votes><vote><vote_number>1</vote_number><vote_date>20-Nov</vote_date></vote></votes>",
	})
	got, err := SenateVoteListFor(119, 2)
	if err != nil || len(got.Votes) != 1 || got.Votes[0].Date != "" {
		t.Errorf("got %+v, %v", got, err)
	}
}

func TestFetchXMLErrors(t *testing.T) {
	setup(t)
	serveXML(t, nil)
	_, err := SenateVote(119, 1, 99999)
	var he *HttpError
	if !errors.As(err, &he) || he.Status != 404 || !strings.HasPrefix(he.Message, "Could not load roll call (404) from 127.0.0.1:") {
		t.Errorf("err = %#v", err)
	}
	if _, err := SenateVoteListFor(119, 1); !errors.As(err, &he) || he.Status != 404 {
		t.Errorf("list err = %v", err)
	}

	// A read that breaks halfway.
	upstreamServer(t, http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Length", "100")
		w.Write([]byte("<a>"))
		conn, _, _ := w.(http.Hijacker).Hijack()
		conn.Close()
	}))
	if _, err := SenateVote(119, 1, 1); err == nil || !strings.Contains(err.Error(), "unexpected EOF") {
		t.Errorf("truncated: %v", err)
	}

	// A closed port.
	l, _ := net.Listen("tcp", "127.0.0.1:0")
	addr := l.Addr().String()
	l.Close()
	swap(t, &senateBase, "http://"+addr)
	if _, err := SenateVote(119, 1, 1); err == nil || !strings.HasPrefix(err.Error(), "fetch failed: ") {
		t.Errorf("closed port: %v", err)
	}

	// An unusable URL.
	swap(t, &senateBase, "http://[::1")
	if _, err := SenateVote(119, 1, 1); err == nil {
		t.Error("bad URL: no error")
	}
	if _, err := SenateVoteListFor(119, 1); err == nil {
		t.Error("list, bad URL: no error")
	}
}
