package main

import (
	"net/http"
	"slices"
)

const backlogID = "backlog"

type Plan struct {
	Source, Target string
	Tasks          map[string]int
	Capacity       map[string]int
	Revision       int
}

func applyPlan(items []Sprint, plan Plan) int {
	targetIndex := slices.IndexFunc(items, func(s Sprint) bool { return s.ID == plan.Target })
	if targetIndex < 0 {
		return http.StatusConflict
	}
	target := &items[targetIndex]
	if target.Status == "done" {
		return http.StatusConflict
	}
	if plan.Capacity != nil {
		if target.ID == backlogID || target.Revision != plan.Revision {
			return http.StatusConflict
		}
		for name, points := range plan.Capacity {
			if memberKey(name) == "" || points < 0 || points > 999 {
				return http.StatusBadRequest
			}
		}
		target.Capacity = plan.Capacity
		target.Revision++
		return http.StatusOK
	}
	sourceIndex := slices.IndexFunc(items, func(s Sprint) bool { return s.ID == plan.Source })
	if sourceIndex < 0 || sourceIndex == targetIndex || len(plan.Tasks) == 0 {
		return http.StatusBadRequest
	}
	source := &items[sourceIndex]
	kept := make([]Task, 0, len(source.Tasks))
	moved := 0
	for _, task := range source.Tasks {
		version, selected := plan.Tasks[task.ID]
		if !selected {
			kept = append(kept, task)
			continue
		}
		if task.Version != version || task.Status == "done" {
			return http.StatusConflict
		}
		task.record("Sprint", source.Title, target.Title)
		move := &task.Activity[len(task.Activity)-1]
		move.FromID, move.ToID = source.ID, target.ID
		task.Version++
		target.Tasks = append(target.Tasks, task)
		moved++
	}
	if moved != len(plan.Tasks) {
		return http.StatusConflict
	}
	source.Tasks = kept
	source.Revision++
	target.Revision++
	return http.StatusOK
}

// Check the final graph under the workspace lock, including reopened tasks.
func validDependencies(items []Sprint) bool {
	tasks := map[string]*Task{}
	for _, s := range items {
		for i := range s.Tasks {
			tasks[s.Tasks[i].ID] = &s.Tasks[i]
		}
	}
	visiting, checked := map[string]bool{}, map[string]bool{}
	var visit func(string) bool
	visit = func(id string) bool {
		if checked[id] {
			return true
		}
		task := tasks[id]
		if task == nil || visiting[id] {
			return false
		}
		visiting[id] = true
		for _, dep := range task.DependsOn {
			if !visit(dep) {
				return false
			}
			if tasks[dep].Status != "done" && task.Status != "todo" && task.Status != "blocked" {
				return false
			}
		}
		visiting[id] = false
		checked[id] = true
		return true
	}
	for id := range tasks {
		if !visit(id) {
			return false
		}
	}
	return true
}
