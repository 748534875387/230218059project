package main

import (
	"encoding/hex"
	"encoding/json"
	"mime"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"time"
)

type Contribution struct {
	TaskID, Author, Text, Filename string
	Data                           []byte
}

func validFileID(id string) bool {
	_, err := hex.DecodeString(id)
	return len(id) == 48 && err == nil
}

func discussion(w http.ResponseWriter, r *http.Request, store *workspace, items []Sprint, p *Contribution) {
	folder := filepath.Join(store.dir, "attachments")
	if r.Method == "GET" {
		id := r.URL.Query().Get("file")
		if validFileID(id) {
			for _, s := range items {
				for _, task := range s.Tasks {
					for _, e := range task.Activity {
						if e.FileID == id && e.Field == "Attachment" {
							w.Header().Set("Content-Disposition", mime.FormatMediaType("attachment", map[string]string{"filename": e.After}))
							w.Header().Set("Content-Type", "application/octet-stream")
							w.Header().Set("Content-Security-Policy", "sandbox")
							data, err := store.file(id)
							if err != nil {
								http.NotFound(w, r)
								return
							}
							w.Write(data)
							return
						}
					}
				}
			}
		}
		http.NotFound(w, r)
		return
	}
	if p == nil {
		http.Error(w, "Missing post", 400)
		return
	}
	p.Author = strings.TrimSpace(p.Author)
	p.Text = strings.TrimSpace(p.Text)
	if p.Author == "" || len(p.Author) > 320 || len(p.Text) > 8000 || (p.Text == "" && p.Filename == "") {
		http.Error(w, "Invalid post", 400)
		return
	}
	if p.Filename != "" || len(p.Data) > 0 {
		switch strings.ToLower(filepath.Ext(p.Filename)) {
		case ".png", ".jpg", ".jpeg", ".webp", ".pdf", ".txt", ".csv", ".md", ".docx", ".xlsx", ".json":
		default:
			http.Error(w, "Invalid type", 400)
			return
		}
		if strings.ContainsAny(p.Filename, "/\\:\r\n\x00") || len(p.Filename) > 255 || len(p.Data) == 0 || len(p.Data) > 5<<20 {
			http.Error(w, "Invalid attachment", 400)
			return
		}
	}
	for i := range items {
		for j := range items[i].Tasks {
			task := &items[i].Tasks[j]
			if task.ID != p.TaskID {
				continue
			}
			start := len(task.Activity)
			if p.Text != "" {
				task.Activity = append(task.Activity, TaskEvent{At: time.Now().UTC(), Author: p.Author, Field: "Comment", After: p.Text})
			}
			var path string
			if len(p.Data) > 0 {
				id := token()
				path = filepath.Join(folder, id)
				if !store.put(id, p.Data) {
					if store.tx == nil {
						os.Remove(path)
					}
					http.Error(w, "Upload failed", 500)
					return
				}
				task.Activity = append(task.Activity, TaskEvent{At: time.Now().UTC(), Author: p.Author, Field: "Attachment", After: p.Filename, FileID: id, Size: len(p.Data)})
			}
			if !store.save(items, nil, nil) {
				if path != "" && store.tx == nil {
					os.Remove(path)
				}
				http.Error(w, "Save failed", 500)
				return
			}
			json.NewEncoder(w).Encode(task.Activity[start:])
			return
		}
	}
	http.NotFound(w, r)
}
