package route

import (
	"net/http"
	"regexp"

	"congress-tracker/internal/server"
)

var noCache = regexp.MustCompile(`(?i)no-cache`)

// Proxy: /api/cg/<congress.gov path>?<params> -> https://api.congress.gov/v3/<path>
// (JSON, key added server-side, disk-cached). The generated RTK Query endpoints
// (@congress/api/generated) call this. ?fresh=1 or Cache-Control: no-cache
// (sent on a forced RTK Query refetch) skips the cache.
func GET(w http.ResponseWriter, r *http.Request) {
	server.Serve(w, r, func(v *server.Visitor) (any, error) {
		apiPath, err := server.CheckPath(ParamValues(r, "path"))
		if err != nil {
			return nil, err
		}
		query := server.ParseQuery(r.URL.RawQuery)
		fresh := query["fresh"] == "1" || noCache.MatchString(r.Header.Get("Cache-Control"))
		// Finish the upstream fetch (and fill the cache) even if the client leaves.
		return server.CongressAPI(v, apiPath, query, fresh)
	})
}
