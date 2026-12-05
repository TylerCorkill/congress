package route

import (
	"net/http"

	"congress-tracker/internal/server"
)

// The legislative fingerprint of a whole Congress: 200 with the aggregate once it's
// cached, 202 while it builds (internal/server/fingerprint.go, routes.go).
func GET(w http.ResponseWriter, r *http.Request) {
	server.FingerprintGET(w, r)
}
