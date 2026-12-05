package route

import (
	"net/http"

	"congress-tracker/internal/server"
)

// Whether the server is on the shared DEMO_KEY (internal/server/routes.go).
func GET(w http.ResponseWriter, r *http.Request) {
	server.ConfigGET(w, r)
}
