package route

import (
	"net/http"

	"congress-tracker/internal/server"
)

// Whether the server is on the shared DEMO_KEY (the layout also reads this directly).
func GET(w http.ResponseWriter, r *http.Request) {
	server.Serve(w, r, func(_ *server.Visitor) (any, error) {
		return map[string]bool{"demoKey": server.IsDemoKey()}, nil
	})
}
