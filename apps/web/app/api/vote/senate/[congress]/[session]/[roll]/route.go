package route

import (
	"net/http"

	"congress-tracker/internal/server"
)

// One Senate roll call, parsed from senate.gov XML (internal/server/routes.go).
func GET(w http.ResponseWriter, r *http.Request) {
	server.SenateVoteGET(w, r)
}
