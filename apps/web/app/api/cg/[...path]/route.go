package route

import (
	"net/http"

	"congress-tracker/internal/server"
)

// Proxy: /api/cg/<congress.gov path> -> api.congress.gov/v3 (internal/server/routes.go).
func GET(w http.ResponseWriter, r *http.Request) {
	server.ProxyGET(w, r, ParamValues(r, "path"))
}
