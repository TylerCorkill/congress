package route

import (
	"net/http"

	"congress-tracker/internal/server"
)

// Android App Links: the app allowed to open this site's links
// (internal/server/applinks.go; 404 without ANDROID_CERT_SHA256).
func GET(w http.ResponseWriter, r *http.Request) {
	server.ServeWellKnown(w, server.AssetLinks)
}
