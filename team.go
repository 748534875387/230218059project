package main

import (
	"encoding/json"

	"net/http"
	"os"
	"path/filepath"
	"strings"
)

type Member struct {
	Name, Role      string
	Avatar, Version int
}

// Match the names already used by Kanban, including Turkish case variants.
func memberKey(name string) string {
	return strings.ReplaceAll(strings.ToLower(strings.Join(strings.Fields(name), " ")), "ı", "i")
}

// Caller holds mu for the complete read-modify-write operation.
func teamAPI(w http.ResponseWriter, r *http.Request, store *workspace, items []Sprint, input *Member) {
	members, index, err := store.loadMembers(items)
	if err != nil {
		http.Error(w, "Team unavailable", 500)
		return
	}
	if r.Method == "POST" {
		if input == nil {
			http.Error(w, "Member required", 400)
			return
		}
		m := *input
		m.Name = strings.Join(strings.Fields(m.Name), " ")
		m.Role = strings.TrimSpace(m.Role)
		if m.Name == "" || len(m.Name) > 320 || m.Role == "" || len(m.Role) > 320 || m.Avatar < 0 || m.Avatar > 8 {
			http.Error(w, "Invalid profile", 400)
			return
		}
		i, exists := index[memberKey(m.Name)]
		if exists {
			if members[i].Version != m.Version || members[i].Name != m.Name {
				http.Error(w, "Profile changed", 409)
				return
			}
			m.Version++
			members[i] = m
		} else {
			if m.Version != 0 {
				http.Error(w, "Unknown member", 404)
				return
			}
			m.Version = 1
			members = append(members, m)
		}
		if !store.save(nil, members, nil) {
			http.Error(w, "Save failed", 500)
			return
		}
	}
	json.NewEncoder(w).Encode(members)
}

func saveJSON(path string, value any) bool {
	data, err := json.Marshal(value)
	return err == nil && os.MkdirAll(filepath.Dir(path), 0700) == nil &&
		os.WriteFile(path+".tmp", data, 0600) == nil && os.Rename(path+".tmp", path) == nil
}

func (w *workspace) loadMembers(items []Sprint) ([]Member, map[string]int, error) {
	members := w.members
	index := map[string]int{}
	for i, m := range members {
		index[memberKey(m.Name)] = i
	}
	for _, s := range items {
		for _, task := range s.Tasks {
			key := memberKey(task.Assignee)
			if _, ok := index[key]; key != "" && !ok {
				index[key] = len(members)
				members = append(members, Member{Name: task.Assignee, Avatar: len(members) % 9})
			}
		}
	}
	return members, index, nil
}
