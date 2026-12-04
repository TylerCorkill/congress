package server

import (
	"fmt"
	"io"
	"math"
	"net/http"
	"net/url"
	"regexp"
	"strings"
	"sync"
)

// Senate roll calls aren't in the congress.gov API; senate.gov publishes them only
// as XML. Parse the few tags we need with regexes (no XML library) into JSON in
// the shapes of RollCall and SenateVoteList (lib/votes.ts).

type VoteMember struct {
	LisID string `json:"lisId"`
	Name  string `json:"name"`
	Party string `json:"party"`
	State string `json:"state"`
	Vote  string `json:"vote"`
}

type RollCall struct {
	Chamber     string `json:"chamber"`
	Congress    int    `json:"congress"`
	Session     int    `json:"session"`
	Roll        int    `json:"roll"`
	Question    string `json:"question"`
	Description string `json:"description"`
	Result      string `json:"result"`
	Date        string `json:"date"`
	Source      string `json:"source"`
	// The measure voted on ("H.R. 3684", "PN1272-5") and its title, and the majority
	// required ("1/2", "3/5"); empty when the XML has none.
	Document string       `json:"document,omitempty"`
	DocTitle string       `json:"documentTitle,omitempty"`
	Majority string       `json:"majority,omitempty"`
	Members  []VoteMember `json:"members"`
}

type SenateVoteListItem struct {
	Roll     float64 `json:"roll"`
	Date     string  `json:"date"`
	Issue    string  `json:"issue"`
	Question string  `json:"question"`
	Result   string  `json:"result"`
	Title    string  `json:"title"`
	Yeas     float64 `json:"yeas"`
	Nays     float64 `json:"nays"`
}

type SenateVoteList struct {
	Chamber  string               `json:"chamber"`
	Congress int                  `json:"congress"`
	Session  int                  `json:"session"`
	Source   string               `json:"source"`
	Votes    []SenateVoteListItem `json:"votes"`
}

var xmlEntities = strings.NewReplacer("&lt;", "<", "&gt;", ">", "&quot;", `"`, "&apos;", "'", "&amp;", "&")

var tagRes sync.Map // tag name -> *regexp.Regexp

// xmlText is the decoded, trimmed text of the first <tag> element in block.
func xmlText(block, tag string) string {
	re, ok := tagRes.Load(tag)
	if !ok {
		re, _ = tagRes.LoadOrStore(tag, regexp.MustCompile(`<`+tag+`(?:\s[^>]*)?>([\s\S]*?)</`+tag+`>`))
	}
	m := re.(*regexp.Regexp).FindStringSubmatch(block)
	if m == nil {
		return ""
	}
	return xmlEntities.Replace(strings.TrimSpace(m[1]))
}

var (
	memberRe = regexp.MustCompile(`<member>([\s\S]*?)</member>`)
	voteRe   = regexp.MustCompile(`<vote>([\s\S]*?)</vote>`)
	tagRe    = regexp.MustCompile(`<[^>]+>`)
	spaceRe  = regexp.MustCompile(`\s+`)
	yeaRe    = regexp.MustCompile(`(?i)^(yea|aye)$`)
	nayRe    = regexp.MustCompile(`(?i)^(nay|no)$`)
	presRe   = regexp.MustCompile(`(?i)present`)
)

// normalizeVote matches normalizeVote in lib/votes.ts: Yea/Aye -> Yes, Nay/No -> No.
func normalizeVote(v string) string {
	switch {
	case yeaRe.MatchString(v):
		return "Yes"
	case nayRe.MatchString(v):
		return "No"
	case presRe.MatchString(v):
		return "Present"
	}
	return "Not Voting"
}

// senateBase is the senate.gov origin: SENATE_BASE (a fixture server in tests
// and e2e runs), else https://www.senate.gov. No trailing slash.
var senateBase = envBase("SENATE_BASE", defaultSenateBase)

const defaultSenateBase = "https://www.senate.gov"

func fetchXML(u string) (string, error) {
	req, err := http.NewRequest(http.MethodGet, u, nil)
	if err != nil {
		return "", err
	}
	req.Header.Set("User-Agent", "Mozilla/5.0 (congress-tracker)")
	res, err := client.Do(req)
	if err != nil {
		return "", fmt.Errorf("fetch failed: %w", stripURL(err))
	}
	defer res.Body.Close()
	if res.StatusCode < 200 || res.StatusCode > 299 {
		host := u
		if p, err := url.Parse(u); err == nil {
			host = p.Host
		}
		return "", Errorf(res.StatusCode, fmt.Sprintf("Could not load roll call (%d) from %s", res.StatusCode, host))
	}
	body, err := io.ReadAll(res.Body)
	return string(body), err
}

func SenateVote(congress, session, roll int) (*RollCall, error) {
	u := fmt.Sprintf("%s/legislative/LIS/roll_call_votes/vote%d%d/vote_%d_%d_%05d.xml", senateBase, congress, session, congress, session, roll)
	xml, err := fetchXML(u)
	if err != nil {
		return nil, err
	}
	members := []VoteMember{}
	for _, m := range memberRe.FindAllStringSubmatch(xml, -1) {
		b := m[1]
		members = append(members, VoteMember{
			LisID: xmlText(b, "lis_member_id"),
			Name:  strings.TrimSpace(xmlText(b, "first_name") + " " + xmlText(b, "last_name")),
			Party: xmlText(b, "party"),
			State: xmlText(b, "state"),
			Vote:  normalizeVote(xmlText(b, "vote_cast")),
		})
	}
	return &RollCall{
		Chamber:     "Senate",
		Congress:    congress,
		Session:     session,
		Roll:        roll,
		Question:    xmlText(xml, "vote_question_text"),
		Description: xmlText(xml, "vote_title"),
		Result:      xmlText(xml, "vote_result_text"),
		Date:        xmlText(xml, "vote_date"),
		Source:      u,
		Document:    spaceRe.ReplaceAllString(strings.TrimSpace(xmlText(xml, "document_name")), " "),
		DocTitle:    xmlText(xml, "document_title"),
		Majority:    xmlText(xml, "majority_requirement"),
		Members:     members,
	}, nil
}

var months = map[string]int{"Jan": 1, "Feb": 2, "Mar": 3, "Apr": 4, "May": 5, "Jun": 6, "Jul": 7, "Aug": 8, "Sep": 9, "Oct": 10, "Nov": 11, "Dec": 12}

// SenateVoteListFor is the Senate's per-session vote menu: one entry per roll call
// with its tally. vote_date is "20-Nov"; the year comes from congress_year.
func SenateVoteListFor(congress, session int) (*SenateVoteList, error) {
	u := fmt.Sprintf("%s/legislative/LIS/roll_call_lists/vote_menu_%d_%d.xml", senateBase, congress, session)
	xml, err := fetchXML(u)
	if err != nil {
		return nil, err
	}
	year := xmlText(xml, "congress_year")
	votes := []SenateVoteListItem{}
	for _, m := range voteRe.FindAllStringSubmatch(xml, -1) {
		b := m[1]
		date := ""
		parts := strings.Split(xmlText(b, "vote_date"), "-")
		if len(parts) > 1 && year != "" && months[parts[1]] > 0 {
			date = fmt.Sprintf("%s-%02d-%s", year, months[parts[1]], padStart2(parts[0]))
		}
		question := spaceRe.ReplaceAllString(tagRe.ReplaceAllString(xmlText(b, "question"), ""), " ")
		votes = append(votes, SenateVoteListItem{
			Roll:     numberOr0(xmlText(b, "vote_number")),
			Date:     date,
			Issue:    xmlText(b, "issue"),
			Question: strings.TrimSpace(question),
			Result:   xmlText(b, "result"),
			Title:    xmlText(b, "title"),
			Yeas:     numberOr0(xmlText(b, "yeas")),
			Nays:     numberOr0(xmlText(b, "nays")),
		})
	}
	return &SenateVoteList{Chamber: "Senate", Congress: congress, Session: session, Source: u, Votes: votes}, nil
}

func padStart2(s string) string {
	if len(s) < 2 {
		return strings.Repeat("0", 2-len(s)) + s
	}
	return s
}

// numberOr0 is Number(s) || 0 (Infinity too, which JSON can't hold).
func numberOr0(s string) float64 {
	n := jsNumber(s)
	if math.IsNaN(n) || math.IsInf(n, 0) {
		return 0
	}
	return n
}
