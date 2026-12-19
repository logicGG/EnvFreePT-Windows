package main

import (
	"crypto/sha256"
	"encoding/base64"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestBundle(t *testing.T) {
	a, policy := assemble()
	if !strings.Contains(a, "EnvFreePT") || !strings.Contains(a, "web-government") || !strings.Contains(a, "GB/T 28448-2019") || !strings.Contains(a, version) || strings.Contains(a, "@@") {
		t.Fatal("assembled page incomplete")
	}
	if strings.Count(a, "<script>") != 1 || strings.Count(a, "</script>") != 1 {
		t.Fatal("expected one local script")
	}
	start := strings.Index(a, "<script>") + len("<script>")
	digest := sha256.Sum256([]byte(a[start:strings.Index(a, "</script>")]))
	if !strings.Contains(policy, "'sha256-"+base64.StdEncoding.EncodeToString(digest[:])+"'") {
		t.Fatal("wrong CSP hash")
	}
	for _, v := range []string{"default-src 'none'", "base-uri 'none'", "form-action 'none'", "connect-src 'self'"} {
		if !strings.Contains(policy, v) {
			t.Fatal(v)
		}
	}
}
func TestOnlyViewerResources(t *testing.T) {
	html, csp := assemble()
	v := &viewer{host: "127.0.0.1:45678", route: "/case-viewer/", html: html, csp: csp}
	tests := []struct {
		method, host, path string
		code               int
		page               bool
	}{
		{"GET", v.host, v.route, 200, true},
		{"HEAD", v.host, v.route, 200, false},
		{"GET", v.host, v.route + "alive", 204, false},
		{"HEAD", v.host, v.route + "alive", 204, false},
		{"POST", v.host, v.route, 404, false},
		{"GET", v.host, "/", 404, false},
		{"GET", v.host, v.route + "data", 404, false},
		{"GET", "localhost:45678", v.route, 404, false},
		{"GET", v.host, v.route + "?file=test", 404, false},
	}
	for _, tt := range tests {
		t.Run(tt.method+"_"+tt.host+tt.path, func(t *testing.T) {
			r := httptest.NewRequest(tt.method, "http://"+tt.host+tt.path, nil)
			w := httptest.NewRecorder()
			v.ServeHTTP(w, r)
			if w.Code != tt.code {
				t.Fatalf("status %d", w.Code)
			}
			if tt.page && w.Body.String() != html {
				t.Fatal("different body")
			}
			if !tt.page && strings.Contains(w.Body.String(), "EnvFreePT") {
				t.Fatal("unexpected content")
			}
			if tt.code == http.StatusOK {
				if w.Header().Get("Cache-Control") != "no-store" || w.Header().Get("X-Frame-Options") != "DENY" || !strings.Contains(w.Header().Get("Content-Security-Policy"), "frame-ancestors 'none'") {
					t.Fatal("missing response protections")
				}
				if tt.method == "HEAD" && w.Body.Len() != 0 {
					t.Fatal("HEAD response has body")
				}
			}
		})
	}
}
func TestChecksumAndImportBoundary(t *testing.T) {
	path := filepath.Join("fixtures", "demo-retest.eft.json")
	if err := verify(path); err != nil {
		t.Fatal(err)
	}
	b, err := os.ReadFile(path)
	if err != nil {
		t.Fatal(err)
	}
	var record map[string]string
	if err = json.Unmarshal(b, &record); err != nil {
		t.Fatal(err)
	}
	record["sha256"] = strings.Repeat("0", 64)
	altered, err := json.Marshal(record)
	if err != nil {
		t.Fatal(err)
	}
	for _, content := range [][]byte{altered, []byte("{}"), []byte("not a case")} {
		name := filepath.Join(t.TempDir(), "invalid.eft.json")
		if err = os.WriteFile(name, content, 0600); err != nil {
			t.Fatal(err)
		}
		if verify(name) == nil {
			t.Fatal("invalid input accepted")
		}
	}
}
