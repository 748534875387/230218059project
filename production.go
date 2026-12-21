package main

import (
	"context"
	"fmt"
	"net/http"
	"strings"
	"sync"
	"time"
)

type session struct {
	User    string
	Expires time.Time
}

var sessionMu sync.Mutex
var sessions = map[string]session{}

type identity struct{ User, Role string }

func listed(key, user string) bool {
	for _, s := range strings.Split(env(key), ",") {
		if strings.TrimSpace(s) == user {
			return true
		}
	}
	return false
}
func account(r *http.Request) identity {
	if !auth() {
		return identity{"", "admin"}
	}
	c, err := r.Cookie("ts_session")
	if err != nil {
		return identity{}
	}
	sessionMu.Lock()
	s := sessions[c.Value]
	sessionMu.Unlock()
	if s.User == "" || !time.Now().Before(s.Expires) {
		return identity{}
	}
	role := "viewer"
	if listed("TRACK_ADMINS", s.User) {
		role = "admin"
	} else if listed("TRACK_EDITORS", s.User) {
		role = "editor"
	}
	return identity{s.User, role}
}

// One revision check per process, independent of the number of browsers.
var feed = struct {
	sync.Mutex
	revision int64
	changed  chan struct{}
}{revision: -1, changed: make(chan struct{})}

func watch(ctx context.Context) {
	ticker := time.NewTicker(time.Second)
	defer ticker.Stop()
	for {
		version := localVersion.Load()
		if database != nil {
			short, cancel := context.WithTimeout(ctx, 4*time.Second)
			if ensureSchema(short) != nil || database.QueryRowContext(short, "SELECT revision FROM track_workspace WHERE id=1").Scan(&version) != nil {
				version = -1
			}
			cancel()
		}
		feed.Lock()
		if version != feed.revision {
			feed.revision = version
			close(feed.changed)
			feed.changed = make(chan struct{})
		}
		feed.Unlock()
		select {
		case <-ctx.Done():
			return
		case <-ticker.C:
		}
	}
}

func stream(w http.ResponseWriter, r *http.Request) {
	flush, ok := w.(http.Flusher)
	if !ok || r.Method != "GET" {
		http.Error(w, "Stream unavailable", 405)
		return
	}
	w.Header().Set("Content-Type", "text/event-stream")
	w.Header().Set("Cache-Control", "no-store")
	w.Header().Set("X-Accel-Buffering", "no")
	keep := time.NewTicker(15 * time.Second)
	defer keep.Stop()
	last := int64(-2)
	for {
		if account(r).Role == "" {
			fmt.Fprint(w, "event: expired\ndata: 1\n\n")
			flush.Flush()
			return
		}
		feed.Lock()
		version, ch := feed.revision, feed.changed
		feed.Unlock()
		if version != last {
			if _, err := fmt.Fprintf(w, "data: %d\n\n", version); err != nil {
				return
			}
			last = version
		} else if _, err := fmt.Fprint(w, ": ping\n\n"); err != nil {
			return
		}
		flush.Flush()
		select {
		case <-r.Context().Done():
			return
		case <-keep.C:
		case <-ch:
		}
	}
}
