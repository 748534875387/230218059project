# Track Sprint

Track Sprint is a bilingual Go web app for sprint planning, Kanban boards, team collaboration and engineering analytics.

## First run from GitHub

The repository includes source code, fonts, demo assets and the vendored PostgreSQL driver. Local data and executables stay on your computer. With Go 1.22 or later installed, open a terminal and run

```sh
git clone https://github.com/748534875387/230218059project.git
cd 230218059project
go run .
```

Open http://localhost:8080/app and choose **DEMO DATA** to explore a sample workspace. To use the Windows launcher after cloning, stop the server with Ctrl+C and run `go build -o TrackSprint.exe .` once from the project folder.

## Start on Windows

1. Open the TrackSprint folder containing `TrackSprint.exe`.
2. Double-click **Start Track Sprint.cmd**. Keep the window open.
3. Open http://localhost:8080/app in your browser. If the page is already open, refresh it.

Press Ctrl+C in that window to stop the server. Closing the browser alone leaves it running. If the port is already in use, check the URL before launching a second copy. If the server was started in the background, use Task Manager to end TrackSprint.exe after saving changes.

The built executable runs without installing Go. From PowerShell you can also run `.\TrackSprint.exe` inside this directory. Keep the executable and data folder together so the app finds your existing records.

## Run from source

With Go 1.22 or later installed and available on PATH, run `go run .` in the directory containing `go.mod`. Set PORT to change the port. Fonts, artwork and client scripts are embedded in the executable.

## Storage and deployment

Build from this directory with `go build -o TrackSprint.exe .`. The PostgreSQL driver is vendored. The server serves embedded assets, so rebuild after changing any client file. Keep the working directory stable or set an absolute TRACK_DATA_DIR.

| Deployment | Storage | Reason |
| --- | --- | --- |
| DATABASE_URL absent | Local sprints.json, team.json and attachments under TRACK_DATA_DIR (default data) | Existing installs keep their records and the first deploy needs no database service. Use one Go process and a persistent directory. Back up the whole directory together while writes are stopped. |
| DATABASE_URL set | PostgreSQL track_workspace and track_attachment | A single transaction can change multiple sprints, team assignments and attachment data. If PostgreSQL fails, writes fail and the local files stay untouched. |
| Demo | Browser session storage for this tab | Sample data, simulated updates and demo account changes remain separate from shared work. Turning off demo discards this tab's sample workspace. |

PostgreSQL stores sprints and members as two JSONB columns in one versioned workspace row. This preserves nested task histories, checklist order and dependencies. Each write locks the row before checking versions and validating the dependency graph. File bytes live in a separate table so reading a board never loads attachments. This design fits one small department. It serializes writes and rewrites the workspace document, so a larger multi-team service should split the data into indexed sprint, member, task and activity tables.

Use a dedicated PostgreSQL database or schema. Supply DATABASE_URL through the deployment environment with the connection settings appropriate for that server. The app initializes tables and needs schema creation rights at setup. Back up both tables together. A new database starts empty.

### One-time migration

1. Stop writes to the local installation and back up the data directory.
2. Set TRACK_DATA_DIR to that directory and DATABASE_URL to the new database. Run `TrackSprint.exe -import-local` from the project folder.
3. The import copies the roster, sprints, backlog, histories and attached files in one transaction. It refuses empty input, missing referenced files and an already-used target. The original local files remain in place.
4. Start the app with the same DATABASE_URL. Check the workspace panel and sprint counts. Removing DATABASE_URL later selects the old local data. Changes made in PostgreSQL do not copy back.

## Access and synchronization

SSO activates only with both VK_AUTH_URL and VK_AUTH_PATH. **Without SSO, everyone who can reach this app has admin access.** Restrict network exposure on the first deploy. With SSO enabled, register the CAS service and set VK_PUBLIC_URL to the deployment origin. Set the following comma-separated lists of exact, case-sensitive CAS user IDs before starting the server.

| Setting | Role | Workspace rights |
| --- | --- | --- |
| TRACK_ADMINS | Admin | All editor actions, team management and permanent deletion |
| TRACK_EDITORS | Editor | Sprint and task editing, transfers, capacity planning, comments and uploads |
| Other signed-in users | Viewer | Read boards, reports, discussions and files |

Admin takes precedence. Team job titles are independent of permissions. CAS supplies the author for signed-in posts. Sessions are in process memory, so use one instance or sticky routing with SSO. Notification read state stays in each browser per account.

The status control in the faculty strip opens the access panel. In demo mode it offers eight accounts and a simulated teammate comment. The live workspace uses /api/events with server-sent events. One revision check per second per server triggers client refreshes. Keep event streaming unbuffered at the proxy. The stream sends a heartbeat every 15 seconds. Editing dialogs retain their drafts and conflicting updates return 409. The landing console is simulated separately.

## Checks

Run `go test ./...` and `go vet ./...`. The suite covers a mock CAS login and logout, roles, public probes, live updates and attachment handling. For the optional PostgreSQL test, set TRACK_TEST_DATABASE_URL to a dedicated test database URL. The test creates and removes its own randomly named schema.

## Integration contracts

| Integration | Environment and behavior |
| --- | --- |
| AI chat | VK_LLM_URL is a complete OpenAI-compatible chat completions endpoint. Set VK_LLM_MODEL and optionally VK_LLM_API_KEY. Conversation history stays in the current page. |
| Contact | VK_MAIL_HOST, VK_MAIL_FROM and VK_MAIL_TO enable SMTP. VK_MAIL_PORT defaults to 587. VK_MAIL_USER and VK_MAIL_PASSWORD enable SMTP authentication. |
| SSO | VK_AUTH_URL and VK_AUTH_PATH identify the CAS server and base path, e.g. https://sso.example.edu and /cas. Register the application's /login callback with CAS. Behind a proxy set VK_PUBLIC_URL to the external HTTPS origin. Sessions expire after eight hours and on server restart. |
| Component indicators | The panel shows configuration presence for DATABASE_URL, REDIS_URL and nonempty RUSTFS_ variables. Redis and RustFS are optional indicators only. The live status is separate. |
| Probes | /healthz and /readyz are public and return 200. |

The interface defaults to Turkish. The header language switch remembers the browser's selection. The landing console displays simulated events. Font licenses are included in assets.
