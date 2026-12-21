package main

import (
	"encoding/json"
	"errors"
	"net/http"
	"os"
	"path/filepath"
	"slices"
)

type deletion struct {
	Kind, SprintID, TaskID, Name, ReassignTo string
	Version                                  int
}

type deletionResult struct {
	Members []Member
	Sprints []Sprint
}

// A member removal changes both files. Replay an interrupted commit before
// serving any further requests to the directory or sprint board.
func finishDeletion(dir string) bool {
	path := filepath.Join(dir, "pending-delete.json")
	b, err := os.ReadFile(path)
	if errors.Is(err, os.ErrNotExist) {
		return true
	}
	var next deletionResult
	if err != nil || json.Unmarshal(b, &next) != nil || next.Sprints == nil || next.Members == nil {
		return false
	}
	return saveJSON(filepath.Join(dir, "sprints.json"), next.Sprints) &&
		saveJSON(filepath.Join(dir, "team.json"), next.Members) && os.Remove(path) == nil
}

func removeRecord(w http.ResponseWriter, store *workspace, items []Sprint, d deletion) {
	members, index, err := store.loadMembers(items)
	if err != nil {
		http.Error(w, "Team unavailable", 500)
		return
	}
	var removed []Task
	switch d.Kind {
	case "member":
		key := memberKey(d.Name)
		i, exists := index[key]
		if !exists || key == "" || members[i].Version != d.Version || members[i].Name != d.Name {
			http.Error(w, "Member changed", 409)
			return
		}
		recipient := ""
		if d.ReassignTo != "" {
			target, found := index[memberKey(d.ReassignTo)]
			if !found || target == i {
				http.Error(w, "Recipient unavailable", http.StatusConflict)
				return
			}
			recipient = members[target].Name
		}
		members = slices.Delete(members, i, i+1)
		for i := range items {
			for name := range items[i].Capacity {
				if memberKey(name) == key {
					delete(items[i].Capacity, name)
					items[i].Revision++
				}
			}
			for j := range items[i].Tasks {
				task := &items[i].Tasks[j]
				if memberKey(task.Assignee) == key {
					task.record("Assignee", task.Assignee, recipient)
					task.Assignee = recipient
					task.Version++
					items[i].Revision++
				}
			}
		}
	case "sprint", "task":
		i := slices.IndexFunc(items, func(s Sprint) bool { return s.ID == d.SprintID })
		if i < 0 || d.SprintID == "" {
			http.Error(w, "Sprint missing", 409)
			return
		}
		if d.Kind == "sprint" {
			if d.SprintID == backlogID {
				http.Error(w, "Invalid backlog deletion", 400)
				return
			}
			if items[i].Revision != d.Version {
				http.Error(w, "Sprint changed", 409)
				return
			}
			removed = items[i].Tasks
			items = slices.Delete(items, i, i+1)
		} else {
			tasks := items[i].Tasks
			j := slices.IndexFunc(tasks, func(task Task) bool { return task.ID == d.TaskID })
			if j < 0 || d.TaskID == "" || tasks[j].Version != d.Version {
				http.Error(w, "Task changed", 409)
				return
			}
			removed = []Task{tasks[j]}
			items[i].Tasks = slices.Delete(tasks, j, j+1)
			items[i].Revision++
		}
	default:
		http.Error(w, "Invalid deletion", 400)
		return
	}
	if !validDependencies(items) {
		http.Error(w, "Dependencies", 422)
		return
	}
	next := deletionResult{members, items}
	if !store.save(items, members, removed) {
		http.Error(w, "Storage unavailable", 500)
		return
	}

	json.NewEncoder(w).Encode(next)
}
