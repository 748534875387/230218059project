package main

import (
	"bytes"
	"encoding/json"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestDiscussionLifecycle(t *testing.T) {
	t.Setenv("VK_AUTH_URL", "")
	dir := t.TempDir()
	t.Setenv("TRACK_DATA_DIR", dir)
	task := Task{ID: "one", Title: "Test", Status: "todo", Priority: "medium", Version: 1}
	if !saveJSON(filepath.Join(dir, "sprints.json"), []Sprint{{ID: "s", Tasks: []Task{task}}}) {
		t.Fatal("seed")
	}
	request := func(path string, body any, want int) *httptest.ResponseRecorder {
		method := "POST"
		if body == nil {
			method = "GET"
		}
		b, _ := json.Marshal(body)
		req := httptest.NewRequest(method, "/api/"+path, bytes.NewReader(b))
		req.Header.Set("X-Track-Sprint", "1")
		w := httptest.NewRecorder()
		api(w, req)
		if w.Code != want {
			t.Fatalf("%s %d %s", path, w.Code, w.Body.String())
		}
		return w
	}
	p := Contribution{TaskID: "one", Author: "Alex", Text: "@Jo review", Filename: "../bad.txt", Data: []byte("receipt")}
	request("discussion", map[string]any{"Post": p}, 400)
	p.Filename = "trace.txt"
	w := request("discussion", map[string]any{"Post": p}, 200)
	var events []TaskEvent
	if json.Unmarshal(w.Body.Bytes(), &events) != nil || len(events) != 2 || events[0].After != p.Text {
		t.Fatal(w.Body.String())
	}
	id := events[1].FileID
	file := "discussion?file=" + id
	w = request(file, nil, 200)
	if w.Body.String() != "receipt" || !strings.HasPrefix(w.Header().Get("Content-Disposition"), "attachment") {
		t.Fatal("download")
	}
	task.Title = "Edited"
	w = request("sprints", map[string]any{"ID": "s", "Task": task}, 200)
	if !strings.Contains(w.Body.String(), id) || !strings.Contains(w.Body.String(), p.Text) {
		t.Fatal("history lost")
	}
	request("sprints", map[string]any{"Delete": deletion{Kind: "task", TaskID: "one", SprintID: "s", Version: 2}}, 200)
	request(file, nil, 404)
	if _, err := os.Stat(filepath.Join(dir, "attachments", id)); !os.IsNotExist(err) {
		t.Fatal("attachment left behind")
	}
}
