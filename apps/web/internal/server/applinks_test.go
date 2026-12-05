package server

import (
	"encoding/json"
	"net/http/httptest"
	"reflect"
	"strings"
	"testing"
)

func TestAppID(t *testing.T) {
	setup(t)
	if appID() != DefaultAppID {
		t.Errorf("appID() = %q", appID())
	}
	t.Setenv("APP_BUNDLE_ID", "  com.example.app ")
	if appID() != "com.example.app" {
		t.Errorf("appID() = %q", appID())
	}
}

func TestAppSiteAssociation(t *testing.T) {
	setup(t)
	for _, bad := range []string{"", "short", "abcdefghij", "ABCDEFGHIJK", "ABCDE-GHIJ"} {
		t.Setenv("APPLE_TEAM_ID", bad)
		if _, err := AppSiteAssociation(); err == nil || err.(*HttpError).Status != 404 {
			t.Errorf("team %q: err = %v", bad, err)
		}
	}
	t.Setenv("APPLE_TEAM_ID", " ABCDE12345 ")
	v, err := AppSiteAssociation()
	if err != nil {
		t.Fatal(err)
	}
	body, _ := marshal(v)
	var got struct {
		Applinks struct {
			Details []struct {
				AppIDs     []string
				Components []map[string]any
			}
		}
	}
	if err := json.Unmarshal(body, &got); err != nil {
		t.Fatal(err)
	}
	d := got.Applinks.Details[0]
	if !reflect.DeepEqual(d.AppIDs, []string{"ABCDE12345." + DefaultAppID}) || len(d.Components) != 4 {
		t.Errorf("got %s", body)
	}
	if d.Components[3]["/"] != "*" || d.Components[0]["exclude"] != true {
		t.Errorf("components = %v", d.Components)
	}
}

func TestCertFingerprints(t *testing.T) {
	hex := strings.Repeat("ab", 32)
	colon := strings.TrimSuffix(strings.Repeat("AB:", 32), ":")
	tests := []struct {
		name, env string
		want      []string
	}{
		{"empty", "", nil},
		{"plain hex", hex, []string{colon}},
		{"colons lower", strings.ToLower(colon), []string{colon}},
		{"separators", hex + "," + colon + " " + hex + "\n" + hex, []string{colon, colon, colon, colon}},
		{"invalid skipped", "xyz," + hex + ",ab:cd", []string{colon}},
		{"wrong length", strings.Repeat("ab", 31), nil},
	}
	for _, tt := range tests {
		if got := CertFingerprints(tt.env); !reflect.DeepEqual(got, tt.want) {
			t.Errorf("%s: %v, want %v", tt.name, got, tt.want)
		}
	}
}

func TestAssetLinks(t *testing.T) {
	setup(t)
	if _, err := AssetLinks(); err == nil || err.(*HttpError).Status != 404 {
		t.Errorf("err = %v", err)
	}
	t.Setenv("ANDROID_CERT_SHA256", strings.Repeat("ab", 32))
	t.Setenv("APP_BUNDLE_ID", "com.example.app")
	v, err := AssetLinks()
	if err != nil {
		t.Fatal(err)
	}
	body, _ := marshal(v)
	want := `[{"relation":["delegate_permission/common.handle_all_urls"],"target":{"namespace":"android_app","package_name":"com.example.app","sha256_cert_fingerprints":["` +
		strings.TrimSuffix(strings.Repeat("AB:", 32), ":") + `"]}}]`
	if string(body) != want {
		t.Errorf("got %s", body)
	}
}

func TestServeWellKnown(t *testing.T) {
	setup(t)
	w := httptest.NewRecorder()
	ServeWellKnown(w, func() (any, error) { return map[string]string{"a": "b"}, nil })
	if w.Code != 200 || w.Body.String() != `{"a":"b"}` ||
		w.Header().Get("Content-Type") != "application/json" || w.Header().Get("Cache-Control") != "public, max-age=3600" {
		t.Errorf("%d %q %v", w.Code, w.Body.String(), w.Header())
	}

	w = httptest.NewRecorder()
	ServeWellKnown(w, AssetLinks)
	if w.Code != 404 || w.Body.String() != `{"error":"Not found"}` || w.Header().Get("Cache-Control") != "" {
		t.Errorf("%d %q %v", w.Code, w.Body.String(), w.Header())
	}

	w = httptest.NewRecorder()
	ServeWellKnown(w, func() (any, error) { return make(chan int), nil })
	if w.Code != 500 {
		t.Errorf("unmarshalable: %d", w.Code)
	}
}
