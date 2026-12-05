package route

import (
	"net/http"

	"congress-tracker/internal/server"
)

// Every Senate roll call in a session with its tally (internal/server/routes.go).
func GET(w http.ResponseWriter, r *http.Request) {
	server.SenateVoteListGET(w, r)
}
