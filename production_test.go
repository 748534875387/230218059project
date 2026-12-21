package main

import (
	"bufio"
	"context"
	"database/sql"
	"encoding/json"
	"io"
	"net/http"
	"net/http/httptest"
	"net/url"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"
)

func TestSSOAndPermissions(t *testing.T) {
	t.Setenv("TRACK_DATA_DIR", t.TempDir())
	t.Setenv("VK_AUTH_PATH", "/cas")
	t.Setenv("VK_AUTH_URL", "")
	t.Setenv("TRACK_ADMINS", "lead")
	t.Setenv("TRACK_EDITORS", "dev")
	t.Setenv("REDIS_URL", "redis://secret-sentinel")
	mux := routes()
	call := func(path, body string, cookie *http.Cookie, want int) *httptest.ResponseRecorder {
		method := "GET"
		if body != "" {
			method = "POST"
		}
		r := httptest.NewRequest(method, path, strings.NewReader(body))
		if cookie != nil {
			r.AddCookie(cookie)
		}
		r.Header.Set("X-Track-Sprint", "1")
		w := httptest.NewRecorder()
		mux.ServeHTTP(w, r)
		if w.Code != want {
			t.Fatalf("%s got %d want %d", path, w.Code, want)
		}
		return w
	}
	call("/login", "", nil, 303)
	call("/app", "", nil, 200)
	casServer := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path != "/cas/serviceValidate" {
			w.WriteHeader(404)
			return
		}
		u := r.URL.Query().Get("ticket")
		if u == "invalid" {
			w.WriteHeader(403)
			return
		}
		io.WriteString(w, "<serviceResponse><authenticationSuccess><user>"+u+"</user></authenticationSuccess></serviceResponse>")
	}))
	defer casServer.Close()
	t.Setenv("VK_AUTH_URL", casServer.URL)
	for _, p := range []string{"/", "/healthz", "/readyz"} {
		call(p, "", nil, 200)
	}
	call("/app", "", nil, 303)
	call("/api/events", "", nil, 401)
	call("/api/sprints", "", nil, 401)
	call("/login?ticket=invalid", "", nil, 401)
	if strings.Contains(call("/api/config", "", nil, 200).Body.String(), "secret-sentinel") {
		t.Fatal("secret leak")
	}
	loginAs := func(name string) *http.Cookie { return call("/login?ticket="+name, "", nil, 303).Result().Cookies()[0] }
	view, edit, admin := loginAs("guest"), loginAs("dev"), loginAs("lead")
	call("/api/team", "", view, 200)
	body := `{"Title":"Alpha","Start":"2026-01-01","End":"2026-01-14"}`
	call("/api/sprints", body, view, 403)
	call("/api/discussion", "{}", view, 403)
	call("/api/sprints", body, edit, 200)
	call("/api/sprints", `{"Delete":{}}`, edit, 403)
	member := `{"Member":{"Name":"Taylor","Role":"Developer"}}`
	call("/api/team", member, edit, 403)
	call("/api/team", member, admin, 200)
	call("/logout", "", edit, 303)
	call("/api/team", "", edit, 401)
}

func TestSync(t *testing.T) {
	t.Setenv("VK_AUTH_URL", "")
	t.Setenv("TRACK_DATA_DIR", t.TempDir())
	ctx, cancel := context.WithCancel(context.Background())
	done := make(chan struct{})
	go func() { watch(ctx); close(done) }()
	srv := httptest.NewServer(routes())
	defer srv.Close()
	defer func() { cancel(); <-done }()
	client := http.Client{Timeout: 6 * time.Second}
	res, err := client.Get(srv.URL + "/api/events")
	if err != nil {
		t.Fatal(err)
	}
	defer res.Body.Close()
	scanner := bufio.NewScanner(res.Body)
	next := func() string {
		for scanner.Scan() {
			if strings.HasPrefix(scanner.Text(), "data: ") && scanner.Text() != "data: -1" {
				return scanner.Text()
			}
		}
		t.Fatal("missing update")
		return ""
	}
	before := next()
	req, _ := http.NewRequest("POST", srv.URL+"/api/sprints", strings.NewReader(`{"Title":"Live","Start":"2026-04-01","End":"2026-04-03"}`))
	req.Header.Set("X-Track-Sprint", "1")
	saved, err := client.Do(req)
	if err != nil {
		t.Fatal(err)
	}
	saved.Body.Close()
	if saved.StatusCode != 200 || next() == before {
		t.Fatal("change not broadcast")
	}
}

func TestPostgres(t *testing.T) {
	raw := os.Getenv("TRACK_TEST_DATABASE_URL")
	if raw == "" {
		t.Skip("optional PostgreSQL integration test")
	}
	u, err := url.Parse(raw)
	if err != nil {
		t.Fatal("test URL invalid")
	}
	base, err := sql.Open("postgres", raw)
	if err != nil {
		t.Fatal("driver")
	}
	defer base.Close()
	schema := "tracktest_" + token()[:16]
	if _, err = base.Exec("CREATE SCHEMA " + schema); err != nil {
		t.Fatal(err)
	}
	defer base.Exec("DROP SCHEMA " + schema + " CASCADE")
	q := u.Query()
	q.Set("search_path", schema)
	u.RawQuery = q.Encode()
	t.Setenv("DATABASE_URL", u.String())
	t.Setenv("TRACK_DATA_DIR", t.TempDir())
	if connect() != nil {
		t.Fatal("open db")
	}
	defer func() { database.Close(); database = nil; schemaReady = false }()
	ctx := context.Background()
	file := token()
	local := workspace{dir: dataDir()}
	task := Task{ID: "test", Activity: []TaskEvent{{FileID: file, Field: "Attachment"}}}
	if !local.put(file, []byte("attached")) || !saveJSON(filepath.Join(dataDir(), "sprints.json"), []Sprint{{ID: "s", Tasks: []Task{task}}}) || !saveJSON(filepath.Join(dataDir(), "team.json"), []Member{{Name: "Alex"}}) {
		t.Fatal("seed")
	}
	if !importLocal(ctx) || importLocal(ctx) {
		t.Fatal("import safety")
	}
	w, err := openWorkspace(ctx, true)
	if err != nil {
		t.Fatal(err)
	}
	defer w.close()
	b, err := w.file(file)
	if err != nil || string(b) != "attached" || len(w.members) != 1 || len(w.items) != 1 {
		t.Fatal("readback")
	}
	w.items[0].Tasks = []Task{}
	if !w.save(w.items, nil, []Task{task}) {
		t.Fatal("commit")
	}
	if _, err = w.file(file); err == nil {
		t.Fatal("transaction still open")
	}
	read, err := openWorkspace(ctx, false)
	if err != nil {
		t.Fatal(err)
	}
	defer read.close()
	if _, err = read.file(file); err != sql.ErrNoRows || len(read.items[0].Tasks) != 0 {
		t.Fatal("delete")
	}
	var original []Sprint
	originalBytes, _ := os.ReadFile(filepath.Join(dataDir(), "sprints.json"))
	if json.Unmarshal(originalBytes, &original) != nil || len(original[0].Tasks) != 1 {
		t.Fatal("local data changed")
	}
}
