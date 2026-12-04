package server

import (
	"net/http"
	"os"
	"regexp"
	"strings"
)

// The files that tie the website to the native app (apps/mobile), so a link to
// https://<site>/bill/119/hr/1 opens the bill in the app when it's installed:
// /.well-known/apple-app-site-association (iOS universal links) and
// /.well-known/assetlinks.json (Android App Links). Both come from the
// environment (apps/web/.env):
//
//	APPLE_TEAM_ID        the Apple Developer team ID (10 characters)
//	ANDROID_CERT_SHA256  the SHA-256 fingerprints of the app signing certificates,
//	                     comma- or space-separated (Play Console > App integrity;
//	                     add the upload/EAS key's too to test locally signed builds)
//	APP_BUNDLE_ID        the iOS bundle ID and Android package (default below)
//
// Without its variables a file is a 404, so the OS treats the site as unclaimed.

// DefaultAppID is apps/mobile/app.config.ts BUNDLE_ID.
const DefaultAppID = "io.github.tylercorkill.congress"

func appID() string {
	if id := strings.TrimSpace(os.Getenv("APP_BUNDLE_ID")); id != "" {
		return id
	}
	return DefaultAppID
}

var teamID = regexp.MustCompile(`^[A-Z0-9]{10}$`)

// AppSiteAssociation is the apple-app-site-association document: every page
// opens in the app except the API, Next's assets and these files.
func AppSiteAssociation() (any, error) {
	team := strings.TrimSpace(os.Getenv("APPLE_TEAM_ID"))
	if !teamID.MatchString(team) {
		return nil, Errorf(http.StatusNotFound, "Not found")
	}
	type component = map[string]any
	return map[string]any{
		"applinks": map[string]any{
			"details": []map[string]any{{
				"appIDs": []string{team + "." + appID()},
				"components": []component{
					{"/": "/api/*", "exclude": true},
					{"/": "/_next/*", "exclude": true},
					{"/": "/.well-known/*", "exclude": true},
					{"/": "*"},
				},
			}},
		},
	}, nil
}

var hexOnly = regexp.MustCompile(`^[0-9A-F]{64}$`)

// CertFingerprints parses ANDROID_CERT_SHA256: each fingerprint as 32 colon-
// separated uppercase hex bytes (keytool's form), with or without colons given.
func CertFingerprints(env string) []string {
	var out []string
	for _, f := range strings.FieldsFunc(env, func(r rune) bool { return r == ',' || r == ' ' || r == '\n' }) {
		h := strings.ToUpper(strings.ReplaceAll(f, ":", ""))
		if !hexOnly.MatchString(h) {
			continue
		}
		pairs := make([]string, 0, 32)
		for i := 0; i < 64; i += 2 {
			pairs = append(pairs, h[i:i+2])
		}
		out = append(out, strings.Join(pairs, ":"))
	}
	return out
}

// AssetLinks is the assetlinks.json document for the Android app.
func AssetLinks() (any, error) {
	certs := CertFingerprints(os.Getenv("ANDROID_CERT_SHA256"))
	if len(certs) == 0 {
		return nil, Errorf(http.StatusNotFound, "Not found")
	}
	return []map[string]any{{
		"relation": []string{"delegate_permission/common.handle_all_urls"},
		"target": map[string]any{
			"namespace":                "android_app",
			"package_name":             appID(),
			"sha256_cert_fingerprints": certs,
		},
	}}, nil
}

// ServeWellKnown writes a /.well-known document as application/json, cacheable
// for an hour (Apple's CDN and Google's verifier fetch it; never a redirect).
func ServeWellKnown(w http.ResponseWriter, fn func() (any, error)) {
	v, err := fn()
	if err != nil {
		Handle(w, func() (any, error) { return nil, err })
		return
	}
	body, err := marshal(v)
	if err != nil {
		Handle(w, func() (any, error) { return nil, err })
		return
	}
	w.Header().Set("Content-Type", "application/json")
	w.Header().Set("Cache-Control", "public, max-age=3600")
	w.Write(body)
}
