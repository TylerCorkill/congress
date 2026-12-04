package server

import (
	"encoding/json"
	"fmt"
	"net/http"
	"regexp"
)

// The bodies of the Route Handlers in app/api: each route.go is a one-line call
// into this file, so they can be tested without Next.

var noCache = regexp.MustCompile(`(?i)no-cache`)

// ProxyGET is /api/cg/<congress.gov path>?<params> -> https://api.congress.gov/v3/<path>
// (JSON, key added server-side, disk-cached). segs are the path segments Next
// parsed. ?fresh=1 or Cache-Control: no-cache (sent on a forced RTK Query
// refetch) skips the cache.
func ProxyGET(w http.ResponseWriter, r *http.Request, segs []string) {
	Serve(w, r, func(v *Visitor) (any, error) {
		apiPath, err := CheckPath(segs)
		if err != nil {
			return nil, err
		}
		query := ParseQuery(r.URL.RawQuery)
		fresh := query["fresh"] == "1" || noCache.MatchString(r.Header.Get("Cache-Control"))
		// Finish the upstream fetch (and fill the cache) even if the client leaves.
		return CongressAPI(v, apiPath, query, fresh)
	})
}

// ConfigGET answers whether the server is on the shared DEMO_KEY (the layout also
// reads this directly).
func ConfigGET(w http.ResponseWriter, r *http.Request) {
	Serve(w, r, func(_ *Visitor) (any, error) {
		return map[string]bool{"demoKey": IsDemoKey()}, nil
	})
}

// FingerprintGET answers the legislative fingerprint of the Congress in the
// {congress} path value: 200 with the aggregate once it's cached, 202
// {building, done, total} while it's being built (poll again). Only ?fresh=1
// rebuilds it: unlike the proxy, this route ignores Cache-Control: no-cache, which
// browsers send on a hard reload and a rebuild takes minutes.
func FingerprintGET(w http.ResponseWriter, r *http.Request) {
	Serve(w, r, func(_ *Visitor) (any, error) {
		c, err := Int(r.PathValue("congress"))
		if err != nil {
			return nil, err
		}
		if c < FirstFingerprintCongress || c > CurrentCongress() {
			return nil, Errorf(http.StatusNotFound, fmt.Sprintf("No fingerprint for Congress %d: they run from the %drd to the current one", c, FirstFingerprintCongress))
		}
		return FingerprintFor(c, r.URL.Query().Get("fresh") == "1")
	})
}

// SenateVoteGET is one Senate roll call, parsed from senate.gov XML. Published roll
// calls never change, so they're cached for 30 days.
func SenateVoteGET(w http.ResponseWriter, r *http.Request) {
	Serve(w, r, func(v *Visitor) (any, error) {
		var n [3]int
		for i, name := range []string{"congress", "session", "roll"} {
			x, err := Int(r.PathValue(name))
			if err != nil {
				return nil, err
			}
			n[i] = x
		}
		c, s, roll := n[0], n[1], n[2]
		// v2: entries before document/majority were added lack them.
		return Cached(fmt.Sprintf("vote/senate/v2/%d/%d/%d", c, s, roll), 30*Day, false, func() (json.RawMessage, error) {
			if err := v.Upstream(); err != nil {
				return nil, err
			}
			return JSON(SenateVote(c, s, roll))
		})
	})
}

// SenateVoteListGET is every Senate roll call in a session with its tally
// (senate.gov's vote menu). The list grows while the Senate is in session, so it
// refreshes hourly.
func SenateVoteListGET(w http.ResponseWriter, r *http.Request) {
	Serve(w, r, func(v *Visitor) (any, error) {
		c, err := Int(r.PathValue("congress"))
		if err != nil {
			return nil, err
		}
		s, err := Int(r.PathValue("session"))
		if err != nil {
			return nil, err
		}
		fresh := ParseQuery(r.URL.RawQuery)["fresh"] == "1"
		return Cached(fmt.Sprintf("votes/senate/%d/%d", c, s), Hour, fresh, func() (json.RawMessage, error) {
			if err := v.Upstream(); err != nil {
				return nil, err
			}
			return JSON(SenateVoteListFor(c, s))
		})
	})
}
