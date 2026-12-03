package route

import (
	"encoding/json"
	"fmt"
	"net/http"

	"congress-tracker/internal/server"
)

// Every Senate roll call in a session with its tally (senate.gov's vote menu).
// The list grows while the Senate is in session, so it refreshes hourly.
func GET(w http.ResponseWriter, r *http.Request) {
	server.Serve(w, r, func(v *server.Visitor) (any, error) {
		c, err := server.Int(r.PathValue("congress"))
		if err != nil {
			return nil, err
		}
		s, err := server.Int(r.PathValue("session"))
		if err != nil {
			return nil, err
		}
		fresh := server.ParseQuery(r.URL.RawQuery)["fresh"] == "1"
		return server.Cached(fmt.Sprintf("votes/senate/%d/%d", c, s), server.Hour, fresh, func() (json.RawMessage, error) {
			if err := v.Upstream(); err != nil {
				return nil, err
			}
			return server.JSON(server.SenateVoteListFor(c, s))
		})
	})
}
