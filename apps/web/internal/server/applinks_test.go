package server

import (
	"net/http"
	"reflect"
	"strings"
	"testing"
)

const (
	fpA = "14:6D:E9:83:C5:73:06:50:D8:EE:B9:95:2F:34:FC:64:16:A0:83:42:E6:1D:BE:A8:8A:04:96:B2:3F:CF:44:E5"
	fpB = "AA:BB:CC:DD:EE:FF:00:11:22:33:44:55:66:77:88:99:AA:BB:CC:DD:EE:FF:00:11:22:33:44:55:66:77:88:99"
)

func TestCertFingerprints(t *testing.T) {
	bare := "146de983c5730650d8eeb9952f34fc6416a08342e61dbea88a0496b23fcf44e5"
	for env, want := range map[string][]string{
		"":                          nil,
		fpA:                         {fpA},
		bare:                        {fpA},
		fpA + "," + fpB:             {fpA, fpB},
		" " + fpA + " ,\n" + fpB:    {fpA, fpB},
		"nothex," + fpA:             {fpA},
		fpA[:len(fpA)-3]:            nil, // 31 bytes
		bare + "00":                 nil, // 33 bytes
		"zz" + bare[2:]:             nil,
		"14:6d:e9" + fpA[8:] + " x": {fpA},
	} {
		if got := CertFingerprints(env); !reflect.DeepEqual(got, want) {
			t.Errorf("CertFingerprints(%q) = %q, want %q", env, got, want)
		}
	}
}

func TestAssetLinks(t *testing.T) {
	isolate(t)
	h := func(w http.ResponseWriter, _ *http.Request) { ServeWellKnown(w, AssetLinks) }
	for _, env := range []string{"", "not a fingerprint"} {
		t.Setenv("ANDROID_CERT_SHA256", env)
		w := get(h, "/.well-known/assetlinks.json", nil)
		if w.Code != 404 || w.Body.String() != `{"error":"Not found"}` || w.Header().Get("Cache-Control") != "" {
			t.Errorf("%q: %d %s %v", env, w.Code, w.Body, w.Header())
		}
	}
	t.Setenv("ANDROID_CERT_SHA256", fpA+","+fpB)
	w := get(h, "/.well-known/assetlinks.json", nil)
	want := `[{"relation":["delegate_permission/common.handle_all_urls"],"target":{"namespace":"android_app","package_name":"io.github.tylercorkill.congress","sha256_cert_fingerprints":["` + fpA + `","` + fpB + `"]}}]`
	if w.Code != 200 || w.Body.String() != want {
		t.Errorf("got %d %s", w.Code, w.Body)
	}
	if w.Header().Get("Content-Type") != "application/json" || w.Header().Get("Cache-Control") != "public, max-age=3600" {
		t.Errorf("headers %v", w.Header())
	}
	t.Setenv("APP_BUNDLE_ID", " com.example.app ")
	w = get(h, "/.well-known/assetlinks.json", nil)
	if want := `"package_name":"com.example.app"`; !strings.Contains(w.Body.String(), want) {
		t.Errorf("bundle ID: %s", w.Body)
	}
}

func TestAppSiteAssociation(t *testing.T) {
	isolate(t)
	h := func(w http.ResponseWriter, _ *http.Request) { ServeWellKnown(w, AppSiteAssociation) }
	for _, team := range []string{"", "ABC", "abcde12345", "ABCDE123456"} {
		t.Setenv("APPLE_TEAM_ID", team)
		if w := get(h, "/", nil); w.Code != 404 || w.Body.String() != `{"error":"Not found"}` {
			t.Errorf("%q: %d %s", team, w.Code, w.Body)
		}
	}
	t.Setenv("APPLE_TEAM_ID", " ABCDE12345 ")
	w := get(h, "/", nil)
	want := `{"applinks":{"details":[{"appIDs":["ABCDE12345.io.github.tylercorkill.congress"],"components":[{"/":"/api/*","exclude":true},{"/":"/_next/*","exclude":true},{"/":"/.well-known/*","exclude":true},{"/":"*"}]}]}}`
	if w.Code != 200 || w.Body.String() != want || w.Header().Get("Cache-Control") != "public, max-age=3600" {
		t.Errorf("got %d %s", w.Code, w.Body)
	}
}

func TestServeWellKnownMarshalError(t *testing.T) {
	w := get(func(w http.ResponseWriter, _ *http.Request) {
		ServeWellKnown(w, func() (any, error) { return func() {}, nil })
	}, "/", nil)
	if w.Code != 500 || w.Body.String() != `{"error":"json: unsupported type: func()"}` {
		t.Errorf("%d %s", w.Code, w.Body)
	}
}
