package main

import (
	"slices"
	"strconv"
	"strings"
	"time"
)

type Subtask struct {
	Title string
	Done  bool
}

type TaskEvent struct {
	Author               string `json:",omitempty"`
	FileID               string `json:",omitempty"`
	Size                 int    `json:",omitempty"`
	At                   time.Time
	Field, Before, After string
	FromID               string `json:",omitempty"`
	ToID                 string `json:",omitempty"`
}

func (task *Task) validDetails() bool {
	if task.Type == "" {
		task.Type = "feature"
	}
	if !slices.Contains([]string{"feature", "bug", "improvement", "research", "debt"}, task.Type) ||
		!slices.Contains([]int{0, 1, 2, 3, 5, 8, 13, 21, 34}, task.Points) ||
		len(task.Description) > 12000 || len(task.Subtasks) > 50 {
		return false
	}
	if task.Deadline != "" {
		if _, err := time.Parse("2006-01-02", task.Deadline); err != nil {
			return false
		}
	}
	for i := range task.Subtasks {
		sub := &task.Subtasks[i]
		sub.Title = strings.TrimSpace(sub.Title)
		if sub.Title == "" || len(sub.Title) > 600 {
			return false
		}
	}
	return true
}

func (task *Task) record(field, before, after string) {
	task.Activity = append(task.Activity, TaskEvent{At: time.Now().UTC(), Field: field, Before: before, After: after})
}

func (task *Task) changes(old Task) {
	for _, change := range [][3]string{
		{"Title", old.Title, task.Title}, {"Assignee", old.Assignee, task.Assignee},
		{"Type", old.Type, task.Type}, {"Priority", old.Priority, task.Priority},
		{"Status", old.Status, task.Status}, {"Deadline", old.Deadline, task.Deadline},
		{"Points", strconv.Itoa(old.Points), strconv.Itoa(task.Points)},
	} {
		if change[1] != change[2] && (old.ID != "" || change[0] == "Assignee" || change[0] == "Status") {
			task.record(change[0], change[1], change[2])
		}
	}
	if !slices.Equal(old.DependsOn, task.DependsOn) {
		task.record("Dependencies", strconv.Itoa(len(old.DependsOn)), strconv.Itoa(len(task.DependsOn)))
	}
	if old.ID != "" && old.Description != task.Description {
		task.record("Description", "", "")
	}
	if !slices.Equal(old.Subtasks, task.Subtasks) {
		task.record("Subtasks", checklistCount(old.Subtasks), checklistCount(task.Subtasks))
	}
}

func checklistCount(items []Subtask) string {
	done := 0
	for _, item := range items {
		if item.Done {
			done++
		}
	}
	return strconv.Itoa(done) + "/" + strconv.Itoa(len(items))
}
