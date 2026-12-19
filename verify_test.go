package main

import (
	"archive/zip"
	"bytes"
	"encoding/json"
	"hash/crc32"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestAmbiguousEnvelope(t *testing.T) {
	p := filepath.Join(t.TempDir(), "archive.json")
	b, err := os.ReadFile("fixtures/demo-first.eft.json")
	if err != nil {
		t.Fatal(err)
	}
	for _, s := range []string{
		"{" + "\"format\":\"envfreept.web/1\"," + string(b[1:]),
		strings.Replace(string(b), "\"format\"", "\"Format\"", 1),
		"{\"\\u0066ormat\":\"envfreept.web/1\"," + string(b[1:]),
		"{\"extra\":1," + string(b[1:]), string(b) + "null", "{}", string([]byte{0xff}), "",
	} {
		if err = os.WriteFile(p, []byte(s), 0600); err != nil {
			t.Fatal(err)
		}
		if verify(p) == nil {
			t.Fatal("ambiguous envelope accepted")
		}
	}
}

func fixtureZIP(t *testing.T, variant string) []byte {
	t.Helper()
	paths := []string{"report.html", "record.docx", "ledger.xlsx", "inventory.json"}
	data := map[string][]byte{}
	var files []map[string]any
	for _, path := range paths {
		body := []byte("opaque data " + path)
		data[path] = body
		files = append(files, map[string]any{"name": path, "sha256": checksum(body), "bytes": len(body)})
	}
	header := map[string]any{
		"format": "envfreept.handoff/1", "version": version, "rules": "web-cn-2026.12-r1",
		"round": 1, "demo": true, "state": "fail", "files": files,
		"generatedAt": "2026-01-01T00:00:00.000Z", "checkedAt": "2026-01-01T00:00:00.000Z",
		"roundDigest": checksum([]byte("round")), "historyDigest": checksum([]byte("history")),
	}
	switch variant {
	case "badDigest":
		files[2]["sha256"] = checksum(nil)
	case "wrongName":
		files[2]["name"] = "other"
	case "wrongVersion":
		header["version"] = "0"
	case "wrongState":
		header["state"] = "review"
	case "null":
		header["demo"] = nil
	case "nullEntry":
		files[1]["bytes"] = nil
	case "extra":
		paths = append(paths, "extra.txt")
	case "traversal":
		paths[0] = "../report.html"
	case "wrongCount":
		header["files"] = files[:3]
	case "wrongMember":
		data[paths[0]] = []byte("opaque data wrong!.html")
	}
	var err error
	data["manifest.json"], err = json.Marshal(header)
	if err != nil {
		t.Fatal(err)
	}
	if variant == "duplicate" {
		data["manifest.json"] = append([]byte("{\"round\":1,"), data["manifest.json"][1:]...)
	}
	var b bytes.Buffer
	z := zip.NewWriter(&b)
	for _, path := range append([]string{"manifest.json"}, paths...) {
		body := data[path]
		if variant == "deflate" {
			w, err := z.Create(path)
			if err != nil {
				t.Fatal(err)
			}
			if _, err = w.Write(body); err != nil {
				t.Fatal(err)
			}
			continue
		}
		w, err := z.CreateRaw(&zip.FileHeader{Name: path, Flags: 0x800, Method: zip.Store, CRC32: crc32.ChecksumIEEE(body), CompressedSize64: uint64(len(body)), UncompressedSize64: uint64(len(body))})
		if err != nil {
			t.Fatal(err)
		}
		if _, err = w.Write(body); err != nil {
			t.Fatal(err)
		}
	}
	if err = z.Close(); err != nil {
		t.Fatal(err)
	}
	return b.Bytes()
}

func TestHandoffChecksum(t *testing.T) {
	data := fixtureZIP(t, "")
	for _, expected := range []string{"", checksum(data), strings.ToUpper(checksum(data))} {
		if sum, err := checkHandoff(data, expected); err != nil || sum != checksum(data) {
			t.Fatalf("digest: %q, error: %v", sum, err)
		}
	}
	for _, expected := range []string{"?", checksum(nil)} {
		if _, err := checkHandoff(data, expected); err == nil {
			t.Fatal("wrong external digest accepted")
		}
	}
	for _, variant := range []string{"deflate", "badDigest", "wrongName", "wrongVersion", "wrongState", "null", "nullEntry", "extra", "traversal", "wrongCount", "wrongMember", "duplicate"} {
		t.Run(variant, func(t *testing.T) {
			if _, err := checkHandoff(fixtureZIP(t, variant), ""); err == nil {
				t.Fatal("invalid package accepted")
			}
		})
	}
	for _, corrupt := range [][]byte{nil, data[:len(data)-1], append(bytes.Clone(data), 1), data[:36]} {
		if _, err := checkHandoff(corrupt, ""); err == nil {
			t.Fatal("bad length accepted")
		}
	}
	for _, pos := range []int{0, 6, 8, 14, 22, 41, 65, len(data) - 15, len(data) - 4} {
		wrong := bytes.Clone(data)
		wrong[pos] ^= 1
		if _, err := checkHandoff(wrong, ""); err == nil {
			t.Fatalf("accepted corruption at %d", pos)
		}
	}
}

func TestExplicitAssetList(t *testing.T) {
	paths := strings.Fields(resource("modules.txt"))
	seen := map[string]bool{"style.css": true, "modules.txt": true, "page.html": true}
	for _, name := range paths {
		if seen[name] || !strings.HasSuffix(name, ".js") {
			t.Fatal("invalid module list", name)
		}
		seen[name] = true
	}
	files, err := assets.ReadDir("web")
	if err != nil || len(seen) != len(files) {
		t.Fatal("embedded assets differ from module list")
	}
	for _, f := range files {
		if !seen[f.Name()] {
			t.Fatal("unlisted embedded file", f.Name())
		}
	}
	if !strings.Contains(resource("rules.js"), "'web-cn-2026.12-r1'") {
		t.Fatal("review Go manifest compatibility for changed rule set")
	}
}
