// EnvFreePT Workbench. The local viewer can return only its own static page.
// All case data stays in the browser. There is no upload or evaluation API.
package main

import (
	"context"
	"crypto/rand"
	"crypto/sha256"
	"embed"
	"encoding/base64"
	"encoding/hex"
	"errors"
	"flag"
	"fmt"
	"io"
	"net"
	"net/http"
	"os"
	"strings"
	"sync/atomic"
	"time"
)

const version = "0.3.0-rc.1"
const envelope = "envfreept.web/1"

// Keep the list explicit. Private scratch files in web/ must never enter a binary.
//
//go:embed web/style.css web/page.html web/modules.txt
//go:embed web/rules.js web/input.js web/engine.js web/profiles.js web/demo.js
//go:embed web/report.js web/office.js web/handoff.js web/recovery.js
//go:embed web/trace.js web/workspace-ui.js web/trace-ui.js web/app.js
var assets embed.FS

func resource(name string) string {
	data, err := assets.ReadFile("web/" + name)
	if err != nil {
		panic(err)
	}
	return strings.ReplaceAll(string(data), "\r\n", "\n")
}

func assemble() (string, string) {
	sources := strings.Fields(resource("modules.txt"))
	chunks := make([]string, 0, len(sources))
	for _, n := range sources {
		chunks = append(chunks, resource(n))
	}
	script := strings.ReplaceAll(strings.Join(chunks, "\n;\n"), "@@VERSION@@", version)
	if strings.Contains(strings.ToLower(script), "</script") {
		panic("invalid inline script terminator")
	}
	h := sha256.Sum256([]byte(script))
	policy := "default-src 'none'; script-src 'sha256-" + base64.StdEncoding.EncodeToString(h[:]) + "'; style-src 'unsafe-inline'; img-src data:; object-src 'none'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-src 'none'"
	return strings.NewReplacer("@@POLICY@@", policy, "@@CSS@@", resource("style.css"), "@@SCRIPT@@", script, "@@VERSION@@", version).Replace(resource("page.html")), policy
}

type viewer struct {
	host, route, html, csp string
	alive                  atomic.Int64
}

func (v *viewer) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	if r.Host != v.host || r.URL.RawQuery != "" || r.URL.RawPath != "" || (r.Method != http.MethodGet && r.Method != http.MethodHead) {
		http.NotFound(w, r)
		return
	}
	w.Header().Set("Cache-Control", "no-store")
	w.Header().Set("Content-Security-Policy", v.csp+"; frame-ancestors 'none'")
	w.Header().Set("Cross-Origin-Resource-Policy", "same-origin")
	w.Header().Set("X-Content-Type-Options", "nosniff")
	w.Header().Set("Referrer-Policy", "no-referrer")
	w.Header().Set("X-Frame-Options", "DENY")
	w.Header().Set("Permissions-Policy", "camera=(), microphone=(), geolocation=()")
	if r.URL.Path == v.route+"alive" {
		v.alive.Store(time.Now().Unix())
		w.WriteHeader(http.StatusNoContent)
		return
	}
	if r.URL.Path != v.route {
		http.NotFound(w, r)
		return
	}
	v.alive.Store(time.Now().Unix())
	w.Header().Set("Content-Type", "text/html; charset=utf-8")
	if r.Method == http.MethodGet {
		_, _ = io.WriteString(w, v.html)
	}
}

func serve(auto bool) error {
	page, policy := assemble()
	listener, err := net.Listen("tcp4", "127.0.0.1:0")
	if err != nil {
		return err
	}
	defer listener.Close()
	var nonce [24]byte
	if _, err = rand.Read(nonce[:]); err != nil {
		return err
	}
	v := &viewer{host: listener.Addr().String(), route: "/" + hex.EncodeToString(nonce[:]) + "/", html: page, csp: policy}
	v.alive.Store(time.Now().Unix())
	server := &http.Server{Handler: v, ReadHeaderTimeout: 4 * time.Second, ReadTimeout: 8 * time.Second, WriteTimeout: 10 * time.Second, IdleTimeout: 15 * time.Second, MaxHeaderBytes: 16 << 10}
	url := "http://" + v.host + v.route
	fmt.Println("EnvFreePT Workbench", version)
	fmt.Println(url)
	if auto {
		if err := launch(url); err != nil {
			fmt.Fprintln(os.Stderr, "Open the local URL above in a browser or use the standalone HTML.")
		}
	}
	done := make(chan struct{})
	defer close(done)
	go func() {
		ticker := time.NewTicker(15 * time.Second)
		defer ticker.Stop()
		for {
			select {
			case <-done:
				return
			case <-ticker.C:
				if time.Now().Unix()-v.alive.Load() > 180 {
					ctx, cancel := context.WithTimeout(context.Background(), 4*time.Second)
					_ = server.Shutdown(ctx)
					cancel()
					return
				}
			}
		}
	}()
	err = server.Serve(listener)
	if errors.Is(err, http.ErrServerClosed) {
		return nil
	}
	return err
}

func run() error {
	noOpen := flag.Bool("no-open", false, "print the loopback URL instead of opening the system browser")
	html := flag.String("html", "", "write the standalone offline page to a new file and exit")
	archive := flag.String("verify", "", "verify the payload checksum of an exported case (no signature verification)")
	handoff := flag.String("verify-handoff", "", "check handoff filenames, sizes and SHA-256 without extracting files")
	expected := flag.String("expect-sha256", "", "trusted full ZIP checksum for --verify-handoff")
	ver := flag.Bool("version", false, "show the version and exit")
	flag.Parse()
	if flag.NArg() != 0 {
		return errors.New("unexpected arguments")
	}
	modes := 0
	for _, active := range []bool{*ver, *noOpen, *html != "", *archive != "", *handoff != ""} {
		if active {
			modes++
		}
	}
	if modes > 1 || (*expected != "" && *handoff == "") {
		return errors.New("choose one action, --expect-sha256 requires --verify-handoff")
	}
	flag.Visit(func(f *flag.Flag) {
		if f.Value.String() == "" {
			modes = -1
		}
	})
	if modes < 0 {
		return errors.New("empty option value")
	}
	if *handoff != "" {
		return verifyHandoff(*handoff, *expected)
	}
	if *ver {
		fmt.Println(version)
		return nil
	}
	if *archive != "" {
		return verify(*archive)
	}
	if *html != "" {
		data, _ := assemble()
		f, err := os.OpenFile(*html, os.O_CREATE|os.O_WRONLY|os.O_EXCL, 0600)
		if err != nil {
			return err
		}
		_, werr := io.WriteString(f, data)
		return errors.Join(werr, f.Close())
	}
	return serve(!*noOpen)
}
func main() {
	if err := run(); err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(1)
	}
}
