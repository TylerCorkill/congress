package route

import (
	"encoding/json"
	"fmt"
	"net/http"

	"congress-tracker/internal/server"
)

// One Senate roll call, parsed from senate.gov XML. Published roll calls never
// change, so they're cached for 30 days.
func GET(w http.ResponseWriter, r *http.Request) {
	server.Serve(w, r, func(v *server.Visitor) (any, error) {
		var n [3]int
		for i, name := range []string{"congress", "session", "roll"} {
			v, err := server.Int(r.PathValue(name))
			if err != nil {
				return nil, err
			}
			n[i] = v
		}
		c, s, roll := n[0], n[1], n[2]
		// v2: entries before document/majority were added lack them.
		return server.Cached(fmt.Sprintf("vote/senate/v2/%d/%d/%d", c, s, roll), 30*server.Day, false, func() (json.RawMessage, error) {
			if err := v.Upstream(); err != nil {
				return nil, err
			}
			return server.JSON(server.SenateVote(c, s, roll))
		})
	})
}
