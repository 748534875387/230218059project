// Track Sprint serves the shared department sprint board.
package main

import (
	"bytes"
	"context"
	"crypto/rand"
	"crypto/subtle"
	"embed"
	"encoding/hex"
	"encoding/json"
	"encoding/xml"
	"fmt"
	"io"
	"log"
	"net/http"
	"net/smtp"
	"net/url"
	"os"

	"slices"
	"strings"
	"sync"
	"time"
)

//go:embed assets/*
var files embed.FS
var env = os.Getenv
var remote = &http.Client{Timeout: 30 * time.Second, CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }}
var mu sync.Mutex

type Task struct {
	DependsOn                             []string
	Type, Description, Deadline           string
	Points                                int
	Subtasks                              []Subtask
	Activity                              []TaskEvent
	ID, Title, Assignee, Priority, Status string
	Version                               int
}

func (s *Sprint) saveTask(task Task) int {
	task.Title = strings.TrimSpace(task.Title)
	task.Assignee = strings.TrimSpace(task.Assignee)
	if task.Title == "" || len(task.Title) > 800 || len(task.Assignee) > 320 {
		return http.StatusBadRequest
	}
	switch task.Priority {
	case "low", "medium", "high", "urgent":
	default:
		return http.StatusBadRequest
	}
	switch task.Status {
	case "todo", "active", "blocked", "review", "done":
	default:
		return http.StatusBadRequest
	}
	if !task.validDetails() {
		return http.StatusBadRequest
	}
	if task.ID == "" {
		task.Activity = nil
		task.record("Created", "", "")
		task.changes(Task{})
		task.ID = token()
		task.Version = 1
		s.Tasks = append(s.Tasks, task)
		return http.StatusOK
	}
	for i, current := range s.Tasks {
		if current.ID != task.ID {
			continue
		}
		if current.Version != task.Version {
			return http.StatusConflict
		}
		task.Activity = current.Activity
		task.changes(current)
		task.Version++
		s.Tasks[i] = task
		return http.StatusOK
	}
	return http.StatusNotFound
}

type Sprint struct {
	Capacity                            map[string]int
	Revision                            int
	Tasks                               []Task
	ID, Title, Goal, Start, End, Status string
	Logs                                []string
}

func token() string {
	var b [24]byte
	if _, e := rand.Read(b[:]); e != nil {
		panic(e)
	}
	return hex.EncodeToString(b[:])
}
func configured(keys ...string) bool {
	for _, k := range keys {
		if env(k) == "" {
			return false
		}
	}
	return true
}
func auth() bool { return configured("VK_AUTH_URL", "VK_AUTH_PATH") }
func cas() string {
	return strings.TrimRight(env("VK_AUTH_URL"), "/") + "/" + strings.Trim(env("VK_AUTH_PATH"), "/")
}
func login(w http.ResponseWriter, r *http.Request) {
	if !auth() {
		http.Redirect(w, r, "/app", 303)
		return
	}
	service := env("VK_PUBLIC_URL")
	if service == "" {
		scheme := "http"
		if r.TLS != nil {
			scheme = "https"
		}
		service = scheme + "://" + r.Host
	}
	service = strings.TrimRight(service, "/") + "/login"
	q := url.Values{"service": {service}}
	ticket := r.URL.Query().Get("ticket")
	if ticket == "" {
		http.Redirect(w, r, cas()+"/login?"+q.Encode(), 302)
		return
	}
	q.Set("ticket", ticket)
	res, e := remote.Get(cas() + "/serviceValidate?" + q.Encode())
	if e != nil {
		http.Error(w, "SSO unavailable", 503)
		return
	}
	defer res.Body.Close()
	var data struct {
		User string `xml:"authenticationSuccess>user"`
	}
	if res.StatusCode != 200 || xml.NewDecoder(io.LimitReader(res.Body, 65536)).Decode(&data) != nil || data.User == "" {
		http.Error(w, "SSO verification failed", 401)
		return
	}
	id := token()
	sessionMu.Lock()
	for k, t := range sessions {
		if time.Now().After(t.Expires) {
			delete(sessions, k)
		}
	}
	sessions[id] = session{data.User, time.Now().Add(8 * time.Hour)}
	sessionMu.Unlock()
	http.SetCookie(w, &http.Cookie{Name: "ts_session", Value: id, Path: "/", HttpOnly: true, Secure: strings.HasPrefix(service, "https://"), SameSite: http.SameSiteLaxMode})
	http.Redirect(w, r, "/app", 303)
}
func api(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "no-store")
	w.Header().Set("Content-Type", "application/json")
	w.Header().Set("X-Content-Type-Options", "nosniff")
	mail := configured("VK_MAIL_HOST", "VK_MAIL_FROM", "VK_MAIL_TO")
	ai := configured("VK_LLM_URL", "VK_LLM_MODEL")
	if r.Method == "GET" && r.URL.Path == "/api/config" {
		storage := false
		for _, s := range os.Environ() {
			k, v, _ := strings.Cut(s, "=")
			if strings.HasPrefix(k, "RUSTFS_") && v != "" {
				storage = true
			}
		}
		json.NewEncoder(w).Encode(map[string]any{"account": account(r), "ai": ai, "mail": mail, "auth": auth(), "PostgreSQL": configured("DATABASE_URL"), "Redis": configured("REDIS_URL"), "RustFS": storage})
		return
	}
	var in struct {
		Revision                                                  *int
		Post                                                      *Contribution
		Plan                                                      *Plan
		Delete                                                    *deletion
		Member                                                    *Member
		Task                                                      *Task
		ID, Title, Goal, Start, End, Status, Note, Message, Email string
		History                                                   []struct{ Role, Content string }
	}
	if r.Method == "POST" {
		if r.Header.Get("X-Track-Sprint") != "1" {
			http.Error(w, "Forbidden", 403)
			return
		}
		limit := int64(32768)
		if r.URL.Path == "/api/discussion" {
			limit = 7 << 20
		}
		if r.URL.Path == "/api/sprints" {
			limit = 128 << 10
		}
		if json.NewDecoder(http.MaxBytesReader(w, r.Body, limit)).Decode(&in) != nil {
			http.Error(w, "Invalid input", 400)
			return
		}
	} else if r.Method != "GET" {
		http.Error(w, "Method", 405)
		return
	}
	switch r.URL.Path {
	case "/api/sprints", "/api/team", "/api/discussion":
		actor := account(r)
		if actor.Role == "" {
			http.Error(w, "Login required", 401)
			return
		}
		if r.Method == "POST" {
			if actor.Role == "viewer" || (actor.Role != "admin" && (in.Delete != nil || r.URL.Path == "/api/team")) {
				http.Error(w, "Forbidden", 403)
				return
			}
			if in.Post != nil && actor.User != "" {
				in.Post.Author = actor.User
			}
		}
		if database == nil {
			mu.Lock()
			defer mu.Unlock()
		}
		ctx, cancel := context.WithTimeout(r.Context(), 15*time.Second)
		defer cancel()
		store, err := openWorkspace(ctx, r.Method == "POST")
		if err != nil {
			http.Error(w, "Storage unavailable", 503)
			return
		}
		defer store.close()
		items := store.items
		for i := range items {
			for j := range items[i].Tasks {
				task := &items[i].Tasks[j]
				if task.Type == "" {
					task.Type = "feature"
				}
			}
		}
		if r.URL.Path == "/api/discussion" {
			discussion(w, r, store, items, in.Post)
			return
		}
		if in.Delete != nil {
			removeRecord(w, store, items, *in.Delete)
			return
		}
		if r.URL.Path == "/api/team" {
			teamAPI(w, r, store, items, in.Member)
			return
		}
		if r.Method == "POST" {
			needsBacklog := in.ID == backlogID || (in.Plan != nil && in.Plan.Target == backlogID)
			if needsBacklog && !slices.ContainsFunc(items, func(s Sprint) bool { return s.ID == backlogID }) {
				items = append(items, Sprint{ID: backlogID, Title: "Backlog", Status: "backlog", Tasks: []Task{}, Logs: []string{}})
			}
			if in.Plan != nil {
				code := applyPlan(items, *in.Plan)
				if code != http.StatusOK {
					http.Error(w, http.StatusText(code), code)
					return
				}
			} else if in.ID == backlogID && in.Task == nil {
				http.Error(w, "Invalid backlog update", 400)
				return
			} else if in.ID == "" && in.Task != nil {
				http.Error(w, "Missing sprint", 400)
				return
			} else if in.ID == "" {
				_, a := time.Parse("2006-01-02", in.Start)
				_, b := time.Parse("2006-01-02", in.End)
				if strings.TrimSpace(in.Title) == "" || a != nil || b != nil || in.End < in.Start {
					http.Error(w, "Invalid sprint", 400)
					return
				}
				items = append([]Sprint{{ID: token(), Title: strings.TrimSpace(in.Title), Goal: in.Goal, Start: in.Start, End: in.End, Status: "planned", Logs: []string{}, Tasks: []Task{}}}, items...)
			} else {
				found := false
				for i := range items {
					if subtle.ConstantTimeCompare([]byte(items[i].ID), []byte(in.ID)) == 1 {
						found = true
						items[i].Revision++
						if in.Task != nil {
							code := items[i].saveTask(*in.Task)
							if code != http.StatusOK {
								http.Error(w, http.StatusText(code), code)
								return
							}
							break
						}
						if in.Revision == nil || *in.Revision != items[i].Revision-1 {
							http.Error(w, "Sprint changed", 409)
							return
						}
						if in.Status != "planned" && in.Status != "active" && in.Status != "done" {
							http.Error(w, "Invalid status", 400)
							return
						}
						items[i].Status = in.Status
						if strings.TrimSpace(in.Note) != "" {
							items[i].Logs = append(items[i].Logs, time.Now().UTC().Format("2006-01-02")+" · "+in.Note)
						}
						break
					}
				}
				if !found {
					http.NotFound(w, r)
					return
				}
			}
			if !validDependencies(items) {
				http.Error(w, "Dependencies", 422)
				return
			}
			if !store.save(items, nil, nil) {
				http.Error(w, "Save failed", 500)
				return
			}
		}
		json.NewEncoder(w).Encode(items)
	case "/api/chat":
		if !ai || r.Method != "POST" {
			http.Error(w, "AI not configured", 503)
			return
		}
		for _, m := range in.History {
			if m.Role != "user" && m.Role != "assistant" {
				http.Error(w, "Invalid role", 400)
				return
			}
		}
		msgs := []map[string]string{}
		for _, m := range in.History {
			msgs = append(msgs, map[string]string{"role": m.Role, "content": m.Content})
		}
		if len(msgs) == 0 {
			http.Error(w, "Empty chat", 400)
			return
		}
		body, _ := json.Marshal(map[string]any{"model": env("VK_LLM_MODEL"), "messages": msgs})
		req, e := http.NewRequestWithContext(r.Context(), "POST", env("VK_LLM_URL"), bytes.NewReader(body))
		if e != nil {
			http.Error(w, "Invalid AI endpoint", 503)
			return
		}
		req.Header.Set("Content-Type", "application/json")
		if key := env("VK_LLM_API_KEY"); key != "" {
			req.Header.Set("Authorization", "Bearer "+key)
		}
		res, e := remote.Do(req)
		if e != nil {
			http.Error(w, "AI unavailable", 502)
			return
		}
		defer res.Body.Close()
		var reply struct {
			Choices []struct{ Message struct{ Content string } }
		}
		if res.StatusCode != 200 || json.NewDecoder(io.LimitReader(res.Body, 2<<20)).Decode(&reply) != nil || len(reply.Choices) == 0 {
			http.Error(w, "AI unavailable", 502)
			return
		}
		json.NewEncoder(w).Encode(reply.Choices[0].Message.Content)
	case "/api/mail":
		if !mail || r.Method != "POST" {
			http.Error(w, "Mail disabled", 503)
			return
		}
		if strings.TrimSpace(in.Message) == "" || strings.ContainsAny(in.Email, "\r\n") {
			http.Error(w, "Invalid message", 400)
			return
		}
		host := env("VK_MAIL_HOST")
		port := env("VK_MAIL_PORT")
		if port == "" {
			port = "587"
		}
		var a smtp.Auth
		if configured("VK_MAIL_USER", "VK_MAIL_PASSWORD") {
			a = smtp.PlainAuth("", env("VK_MAIL_USER"), env("VK_MAIL_PASSWORD"), host)
		}
		e := smtp.SendMail(host+":"+port, a, env("VK_MAIL_FROM"), []string{env("VK_MAIL_TO")}, []byte(fmt.Sprintf("From: %s\r\nTo: %s\r\nSubject: Track Sprint\r\nContent-Type: text/plain; charset=UTF-8\r\n\r\n%s\r\n%s", env("VK_MAIL_FROM"), env("VK_MAIL_TO"), in.Email, in.Message)))
		if e != nil {
			http.Error(w, "Delivery failed", 502)
			return
		}
		fmt.Fprint(w, "true")
	default:
		http.NotFound(w, r)
	}
}
func routes() http.Handler {
	m := http.NewServeMux()
	for _, p := range []string{"/healthz", "/readyz"} {
		m.HandleFunc(p, func(w http.ResponseWriter, r *http.Request) { fmt.Fprintln(w, "ok") })
	}
	m.Handle("/assets/", http.FileServer(http.FS(files)))
	m.HandleFunc("/login", login)
	m.HandleFunc("/logout", func(w http.ResponseWriter, r *http.Request) {
		c, e := r.Cookie("ts_session")
		if e == nil {
			sessionMu.Lock()
			delete(sessions, c.Value)
			sessionMu.Unlock()
		}
		http.SetCookie(w, &http.Cookie{Name: "ts_session", Path: "/", MaxAge: -1})
		if auth() {
			http.Redirect(w, r, cas()+"/logout", 303)
			return
		}
		http.Redirect(w, r, "/", 303)
	})
	m.HandleFunc("/", func(w http.ResponseWriter, r *http.Request) {
		if auth() && r.URL.Path != "/" && r.URL.Path != "/api/config" {
			if account(r).Role == "" {
				if strings.HasPrefix(r.URL.Path, "/api/") {
					http.Error(w, "Login required", 401)
				} else {
					http.Redirect(w, r, "/login", 303)
				}
				return
			}
		}
		if strings.HasPrefix(r.URL.Path, "/api/") {
			if r.URL.Path == "/api/events" {
				stream(w, r)
				return
			}
			api(w, r)
			return
		}
		switch r.URL.Path {
		case "/", "/app", "/mail", "/chat", "/team", "/planning", "/analytics":
			b, _ := files.ReadFile("assets/index.html")
			w.Header().Set("Content-Type", "text/html; charset=utf-8")
			w.Write(b)
		default:
			http.NotFound(w, r)
		}
	})
	return m
}
func main() {
	if connect() != nil {
		log.Fatal("Database configuration invalid")
	}
	if len(os.Args) == 2 && os.Args[1] == "-import-local" {
		ctx, cancel := context.WithTimeout(context.Background(), 5*time.Minute)
		defer cancel()
		if !importLocal(ctx) {
			log.Fatal("Import declined. Check the source files and use an empty PostgreSQL workspace.")
		}
		log.Print("Workspace imported")
		return
	}
	go watch(context.Background())
	m := routes()
	port := env("PORT")
	if port == "" {
		port = "8080"
	}
	log.Fatal((&http.Server{Addr: ":" + port, Handler: m, ReadHeaderTimeout: 5 * time.Second}).ListenAndServe())
}
