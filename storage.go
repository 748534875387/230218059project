package main

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	_ "github.com/lib/pq"
	"os"
	"path/filepath"
	"sync"
	"sync/atomic"
	"time"
)

// A workspace is the consistency boundary for dependencies, transfers and team removals.
type workspace struct {
	dir     string
	items   []Sprint
	members []Member
	tx      *sql.Tx
	ctx     context.Context
}

var database *sql.DB
var schemaLock sync.Mutex
var schemaReady bool
var localVersion atomic.Int64

func init() { localVersion.Store(time.Now().UnixNano()) }

func connect() error {
	if !configured("DATABASE_URL") {
		return nil
	}
	db, err := sql.Open("postgres", env("DATABASE_URL"))
	if err != nil {
		return err
	}
	db.SetMaxOpenConns(8)
	database = db
	return nil
}

func ensureSchema(ctx context.Context) error {
	schemaLock.Lock()
	defer schemaLock.Unlock()
	if schemaReady {
		return nil
	}
	_, err := database.ExecContext(ctx, `
 CREATE TABLE IF NOT EXISTS track_workspace(
 id integer PRIMARY KEY CHECK(id=1), revision bigint NOT NULL DEFAULT 0,
 sprints jsonb NOT NULL DEFAULT '[]', members jsonb NOT NULL DEFAULT '[]');
 INSERT INTO track_workspace(id) VALUES(1) ON CONFLICT DO NOTHING;
 CREATE TABLE IF NOT EXISTS track_attachment(id text PRIMARY KEY, content bytea NOT NULL);
 `)
	schemaReady = err == nil
	return err
}

func dataDir() string {
	if configured("TRACK_DATA_DIR") {
		return env("TRACK_DATA_DIR")
	}
	return "data"
}
func readLocal(dir string) (*workspace, error) {
	w := &workspace{dir: dir, items: []Sprint{}, members: []Member{}}
	if !finishDeletion(dir) {
		return nil, errors.New("pending deletion")
	}
	for name, out := range map[string]any{"sprints.json": &w.items, "team.json": &w.members} {
		b, err := os.ReadFile(filepath.Join(dir, name))
		if errors.Is(err, os.ErrNotExist) {
			continue
		}
		if err != nil {
			return nil, err
		}
		if err = json.Unmarshal(b, out); err != nil {
			return nil, err
		}
	}
	if w.items == nil || w.members == nil {
		return nil, errors.New("invalid workspace")
	}
	return w, nil
}
func openWorkspace(ctx context.Context, write bool) (*workspace, error) {
	if database == nil {
		return readLocal(dataDir())
	}
	if err := ensureSchema(ctx); err != nil {
		return nil, err
	}
	tx, err := database.BeginTx(ctx, nil)
	if err != nil {
		return nil, err
	}
	w := &workspace{tx: tx, ctx: ctx}
	q := "SELECT sprints,members FROM track_workspace WHERE id=1"
	if write {
		q += " FOR UPDATE"
	}
	var s, m []byte
	err = tx.QueryRowContext(ctx, q).Scan(&s, &m)
	if err != nil || json.Unmarshal(s, &w.items) != nil || json.Unmarshal(m, &w.members) != nil {
		tx.Rollback()
		return nil, errors.New("cannot read workspace")
	}
	return w, nil
}
func (w *workspace) close() {
	if w.tx != nil {
		w.tx.Rollback()
	}
}
func (w *workspace) file(id string) ([]byte, error) {
	if w.tx == nil {
		return os.ReadFile(filepath.Join(w.dir, "attachments", id))
	}
	var b []byte
	err := w.tx.QueryRowContext(w.ctx, "SELECT content FROM track_attachment WHERE id=$1", id).Scan(&b)
	return b, err
}
func (w *workspace) put(id string, b []byte) bool {
	if w.tx == nil {
		dir := filepath.Join(w.dir, "attachments")
		return os.MkdirAll(dir, 0700) == nil && os.WriteFile(filepath.Join(dir, id), b, 0600) == nil
	}
	_, err := w.tx.ExecContext(w.ctx, "INSERT INTO track_attachment(id,content) VALUES($1,$2)", id, b)
	return err == nil
}
func (w *workspace) save(sprints []Sprint, members []Member, removed []Task) bool {
	var files []string
	for _, task := range removed {
		for _, e := range task.Activity {
			if validFileID(e.FileID) {
				files = append(files, e.FileID)
			}
		}
	}
	if w.tx != nil {
		if sprints == nil {
			sprints = w.items
		}
		if members == nil {
			members = w.members
		}
		s, err := json.Marshal(sprints)
		if err != nil {
			return false
		}
		m, err := json.Marshal(members)
		if err != nil {
			return false
		}
		for _, id := range files {
			if _, err = w.tx.ExecContext(w.ctx, "DELETE FROM track_attachment WHERE id=$1", id); err != nil {
				return false
			}
		}
		_, err = w.tx.ExecContext(w.ctx, "UPDATE track_workspace SET sprints=$1,members=$2,revision=revision+1 WHERE id=1", string(s), string(m))
		return err == nil && w.tx.Commit() == nil
	}
	var ok bool
	switch {
	case sprints != nil && members != nil:
		ok = saveJSON(filepath.Join(w.dir, "pending-delete.json"), deletionResult{members, sprints}) && finishDeletion(w.dir)
	case sprints != nil:
		ok = saveJSON(filepath.Join(w.dir, "sprints.json"), sprints)
	case members != nil:
		ok = saveJSON(filepath.Join(w.dir, "team.json"), members)
	}
	if ok {
		for _, id := range files {
			os.Remove(filepath.Join(w.dir, "attachments", id))
		}
		localVersion.Add(1)
	}
	return ok
}

// Explicit one-time import only into a pristine database. No implicit copy or dual writes.
func importLocal(ctx context.Context) bool {
	if database == nil {
		return false
	}
	local, err := readLocal(dataDir())
	if err != nil || len(local.items)+len(local.members) == 0 || !validDependencies(local.items) {
		return false
	}
	w, err := openWorkspace(ctx, true)
	if err != nil {
		return false
	}
	defer w.close()
	var revision int64
	if w.tx.QueryRowContext(ctx, "SELECT revision FROM track_workspace WHERE id=1").Scan(&revision) != nil || revision != 0 || len(w.items)+len(w.members) > 0 {
		return false
	}
	for _, s := range local.items {
		for _, t := range s.Tasks {
			for _, e := range t.Activity {
				if e.FileID == "" {
					continue
				}
				if !validFileID(e.FileID) {
					return false
				}
				b, err := local.file(e.FileID)
				if err != nil || !w.put(e.FileID, b) {
					return false
				}
			}
		}
	}
	return w.save(local.items, local.members, nil)
}
