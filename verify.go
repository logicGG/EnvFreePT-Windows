package main

import (
	"archive/zip"
	"bytes"
	"crypto/sha256"
	"encoding/binary"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"os"
	"strings"
	"time"
	"unicode/utf8"
)

func checksum(data []byte) string {
	sum := sha256.Sum256(data)
	return hex.EncodeToString(sum[:])
}

func isDigest(s string) bool {
	_, err := hex.DecodeString(s)
	return len(s) == 64 && err == nil && strings.ToLower(s) == s
}

func readBounded(path string, limit int64) ([]byte, error) {
	info, err := os.Stat(path)
	if err != nil {
		return nil, err
	}
	if !info.Mode().IsRegular() || info.Size() < 1 || info.Size() > limit {
		return nil, errors.New("expected a non-empty regular file within the size limit")
	}
	f, err := os.Open(path)
	if err != nil {
		return nil, err
	}
	defer f.Close()
	data, err := io.ReadAll(io.LimitReader(f, limit+1))
	if err != nil {
		return nil, err
	}
	if int64(len(data)) != info.Size() {
		return nil, errors.New("file changed while reading")
	}
	return data, nil
}

// Check keys with exact case. json.Unmarshal into a struct otherwise permits
// case-insensitive aliases and silently replaces repeated or escaped keys.
func exactFields(data []byte, fields map[string]any) error {
	bad := errors.New("missing, repeated or invalid JSON field")
	if !utf8.Valid(data) || !json.Valid(data) {
		return bad
	}
	dec := json.NewDecoder(bytes.NewReader(data))
	if t, err := dec.Token(); err != nil || t != json.Delim('{') {
		return bad
	}
	for dec.More() {
		k, err := dec.Token()
		name, ok := k.(string)
		if err != nil || !ok {
			return bad
		}
		target, ok := fields[name]
		if !ok {
			return bad
		}
		var raw json.RawMessage
		if dec.Decode(&raw) != nil || bytes.Equal(raw, []byte("null")) || json.Unmarshal(raw, target) != nil {
			return bad
		}
		delete(fields, name)
	}
	if len(fields) != 0 {
		return bad
	}
	return nil
}

// Only verifies the outer container and payload checksum. The domain checks
// and decryption stay in the browser, shared with the standalone viewer.
func verify(path string) error {
	b, err := readBounded(path, 16<<20)
	if err != nil {
		return err
	}
	b = bytes.TrimPrefix(b, []byte{0xef, 0xbb, 0xbf})
	var format, payload, digest string
	if err = exactFields(b, map[string]any{"format": &format, "payload": &payload, "sha256": &digest}); err != nil ||
		format != envelope || !json.Valid([]byte(payload)) || !strings.HasPrefix(strings.TrimSpace(payload), "{") {
		return errors.New("not a plain EnvFreePT case archive")
	}
	if checksum([]byte(payload)) != digest {
		return errors.New("SHA-256 mismatch")
	}
	fmt.Println("Payload SHA-256 matches. This does not verify authorship or assessment conclusions.")
	return nil
}

type handoffEntry struct {
	name   string
	size   int64
	digest string
}

func manifestEntries(raw []byte) ([]handoffEntry, error) {
	bad := errors.New("invalid handoff manifest")
	var format, appVersion, rules, state, generated, checked, roundDigest, historyDigest string
	var demo bool
	var round int
	var items []json.RawMessage
	err := exactFields(raw, map[string]any{
		"format": &format, "version": &appVersion, "rules": &rules, "state": &state,
		"generatedAt": &generated, "checkedAt": &checked, "roundDigest": &roundDigest,
		"historyDigest": &historyDigest, "demo": &demo, "round": &round, "files": &items,
	})
	if err != nil || format != "envfreept.handoff/1" || appVersion != version || rules != "web-cn-2026.12-r1" ||
		(state != "ok" && state != "fail") || round < 1 || round > 30 || !isDigest(roundDigest) || !isDigest(historyDigest) || len(items) != 4 {
		return nil, bad
	}
	for _, stamp := range []string{generated, checked} {
		const layout = "2006-01-02T15:04:05.000Z"
		t, err := time.Parse(layout, stamp)
		if err != nil || t.Format(layout) != stamp {
			return nil, bad
		}
	}
	out := make([]handoffEntry, 4)
	for i, name := range []string{"report.html", "record.docx", "ledger.xlsx", "inventory.json"} {
		item := &out[i]
		err = exactFields(items[i], map[string]any{"name": &item.name, "bytes": &item.size, "sha256": &item.digest})
		if err != nil || item.name != name || item.size <= 0 || item.size > 64<<20 || !isDigest(item.digest) {
			return nil, bad
		}
	}
	return out, nil
}

// Only the five fixed, stored members of a handoff are accepted. The reports
// are hashed as opaque bytes. No filesystem extraction, opening or rendering.
func checkHandoff(data []byte, expected string) (string, error) {
	bad := errors.New("unexpected handoff ZIP structure")
	if len(data) < 22 || len(data) > 64<<20 {
		return "", bad
	}
	digest := checksum(data)
	if expected != "" && (!isDigest(strings.ToLower(expected)) || !strings.EqualFold(expected, digest)) {
		return "", errors.New("trusted whole-file SHA-256 does not match")
	}
	// Bound the central directory before letting archive/zip allocate entries.
	end := data[len(data)-22:]
	le := binary.LittleEndian
	dirLen := le.Uint32(end[12:])
	if string(end[:4]) != "PK\x05\x06" || le.Uint32(end[4:]) != 0 || le.Uint16(end[8:]) != 5 ||
		le.Uint16(end[10:]) != 5 || dirLen > 512 || int64(dirLen)+int64(le.Uint32(end[16:])) != int64(len(data)-22) ||
		le.Uint16(end[20:]) != 0 {
		return "", bad
	}
	z, err := zip.NewReader(bytes.NewReader(data), int64(len(data)))
	if err != nil || len(z.File) != 5 || z.Comment != "" {
		return "", bad
	}
	entries := []handoffEntry{{name: "manifest.json", size: int64(z.File[0].UncompressedSize64)}}
	if entries[0].size <= 0 || entries[0].size > 8192 {
		return "", bad
	}
	var offset, central int64
	for i, f := range z.File {
		entry := entries[i]
		start, err := f.DataOffset()
		if err != nil || f.Name != entry.name || f.Method != zip.Store || f.Flags != 0x800 ||
			f.UncompressedSize64 != uint64(entry.size) || f.CompressedSize64 != f.UncompressedSize64 ||
			len(f.Extra) > 0 || f.Comment != "" || start != offset+30+int64(len(f.Name)) || start+entry.size > int64(len(data)) ||
			!bytes.Equal(data[offset:offset+4], []byte("PK\x03\x04")) || string(data[offset+30:start]) != f.Name {
			return "", bad
		}
		local := data[offset:start]
		if le.Uint16(local[6:]) != f.Flags || le.Uint16(local[8:]) != f.Method ||
			le.Uint32(local[14:]) != f.CRC32 || le.Uint32(local[18:]) != uint32(entry.size) ||
			le.Uint32(local[22:]) != uint32(entry.size) || le.Uint16(local[26:]) != uint16(len(f.Name)) ||
			le.Uint16(local[28:]) != 0 {
			return "", bad
		}
		offset = start + entry.size
		central += 46 + int64(len(f.Name))
		body, err := f.Open()
		if err != nil {
			return "", bad
		}
		if i == 0 {
			header, readErr := io.ReadAll(io.LimitReader(body, 8193))
			_ = body.Close()
			if readErr != nil || int64(len(header)) != entry.size {
				return "", bad
			}
			files, parseErr := manifestEntries(header)
			if parseErr != nil {
				return "", parseErr
			}
			entries = append(entries, files...)
			continue
		}
		hash := sha256.New()
		n, err := io.Copy(hash, io.LimitReader(body, entry.size+1))
		_ = body.Close()
		if err != nil || n != entry.size || hex.EncodeToString(hash.Sum(nil)) != entry.digest {
			return "", fmt.Errorf("size, CRC or SHA-256 mismatch: %s", entry.name)
		}
	}
	if offset+central+22 != int64(len(data)) {
		return "", bad
	}
	return digest, nil
}

func verifyHandoff(path, expected string) error {
	data, err := readBounded(path, 64<<20)
	if err != nil {
		return err
	}
	sum, err := checkHandoff(data, expected)
	if err != nil {
		return err
	}
	fmt.Println("Handoff file checksums match. ZIP SHA-256:", sum)
	if expected == "" {
		fmt.Println("No trusted external checksum supplied. Compare the ZIP digest independently.")
	}
	fmt.Println("Use the GUI to regenerate from the reviewed case. No identity or conclusions verified.")
	return nil
}
