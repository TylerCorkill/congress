package route

import (
	"fmt"
	"net/http"

	"congress-tracker/internal/server"
)

// The legislative fingerprint of a whole Congress: its members and every bill they
// sponsored in it (internal/server/fingerprint.go, Fingerprint in lib/fingerprint.ts).
// 200 with the aggregate once it's cached; 202 {building, done, total} while it's
// being built (poll again). Only ?fresh=1 rebuilds it: unlike the proxy, this route
// ignores Cache-Control: no-cache, which browsers send on a hard reload and a rebuild
// takes minutes.
func GET(w http.ResponseWriter, r *http.Request) {
	server.Serve(w, r, func(_ *server.Visitor) (any, error) {
		c, err := server.Int(r.PathValue("congress"))
		if err != nil {
			return nil, err
		}
		if c < server.FirstFingerprintCongress || c > server.CurrentCongress() {
			return nil, server.Errorf(http.StatusNotFound, fmt.Sprintf("No fingerprint for Congress %d: they run from the %drd to the current one", c, server.FirstFingerprintCongress))
		}
		return server.FingerprintFor(c, r.URL.Query().Get("fresh") == "1")
	})
}
