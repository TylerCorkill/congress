package route

import (
	"net/http"

	"congress-tracker/internal/server"
)

// iOS universal links: which of this site's paths open in the native app
// (internal/server/applinks.go; 404 without APPLE_TEAM_ID).
func GET(w http.ResponseWriter, r *http.Request) {
	server.ServeWellKnown(w, server.AppSiteAssociation)
}
