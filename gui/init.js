const plugin = require("@opencode/plugin");
const data = require("./data.js");
const util = require("./util.js");
const views = require("./view.js");

const SCRIPT_ICONS = [
    { id: "play", icon: "play", label: "Run" },
    { id: "terminal", icon: "terminal", label: "Terminal" },
    { id: "settings", icon: "settings", label: "Setup" },
    { id: "refresh", icon: "refresh", label: "Watch" },
    { id: "globe", icon: "globe", label: "Web" },
];

function cancelTask(handle) {
    if (!handle) return;
    try {
        task.cancel(handle);
    } catch (_) {}
}

module.exports = plugin.defineWindow((ctx) => {
    const App = ctx.GetService("App");
    const Server = ctx.GetService("Server");
    const Servers = ctx.GetService("Servers");
    const Sessions = ctx.GetService("Sessions");
    const Tabs = ctx.GetService("Tabs");
    const Store = ctx.GetService("Store");
    const Composer = ctx.GetService("Composer");
    const Workspace = ctx.GetService("Workspace");
    const Terminal = ctx.GetService("Terminal");
    const Layout = ctx.GetService("Layout");
    const Dialog = ctx.GetService("Dialog");
    const Toast = ctx.GetService("Toast");
    const System = ctx.GetService("System");
    const IS_WIN = App.Platform === "windows";

    const scriptsStore = Store.Value("scripts", {});
    const prefsStore = Store.Value("preferences", { editorId: null });
    const panelStore = Store.Value("panel", { open: true });

    const changed = ctx.CreateSignal();
    const nameEditor = ctx.CreateEditor();
    const commandEditor = ctx.CreateEditor();

    const state = {
        view: "main",
        loaded: false,
        loadedAt: 0,
        requestedDirectory: "",
        info: null,
        projects: [],
        sessions: [],
        expandedProjectKey: null,
        providers: [],
        credentials: [],
        limits: null,
        limitsKnown: false,
        stats: null,
        error: null,
        dialogError: null,
        dialogErrorKind: null,
        sideOpen: false,
        narrow: false,
        composerActive: true,
        routeKind: "",
    };
    let dialogDraft = null;
    let dialogOpen = false;
    let disposed = false;
    let refreshGen = 0;
    let refreshInFlight = false;
    let refreshPending = false;
    let refreshPromise = null;
    let refreshTimer = null;
    let refreshTimerDelay = null;
    let slotDirectory = "";
    let sideTimer = null;

    function fire() {
        if (!disposed) changed.Fire();
    }

    function errorMessage(error) {
        return error && typeof error.message === "string" && error.message ? error.message : String(error || "Something went wrong");
    }

    function openState() {
        const value = panelStore.Get();
        return Boolean(value && value.open);
    }

    function envName() {
        if (state.info && typeof state.info.hostname === "string" && state.info.hostname) return state.info.hostname;
        const list = Servers.List() || [];
        const current = list.find((item) => item && item.current) || list.find((item) => item && item.isLocal);
        return (current && current.name) || "Workspace";
    }

    function currentDirectory() {
        let directory = Composer.Directory() || "";
        if (!directory) {
            const routed = Sessions.Routed();
            directory = (routed && routed.directory) || "";
        }
        if (!directory) directory = slotDirectory;
        if (!directory && state.projects.length) {
            const sorted = state.projects
                .slice()
                .sort((a, b) => util.numeric(b.time && b.time.active) - util.numeric(a.time && a.time.active));
            if (sorted[0] && sorted[0].canonical) directory = sorted[0].canonical;
        }
        return util.stripSlash(directory);
    }

    function scriptsFor(key) {
        const all = scriptsStore.Get() || {};
        return Array.isArray(all[key]) ? all[key] : [];
    }

    function writeScripts(key, list) {
        const next = Object.assign({}, scriptsStore.Get() || {});
        if (list.length) next[key] = list;
        else delete next[key];
        scriptsStore.Set(next);
    }

    function refresh() {
        if (disposed || !Server.IsLive()) return Promise.resolve();
        const directory = currentDirectory();
        state.requestedDirectory = directory;
        const gen = ++refreshGen;
        if (refreshInFlight) {
            refreshPending = true;
            return refreshPromise || Promise.resolve();
        }
        refreshInFlight = true;
        refreshPromise = (async () => {
            let snap = null;
            try {
                snap = await data.loadSnapshot(Server, directory, util, { includeInfo: !state.info });
            } catch (err) {
                if (gen === refreshGen) state.error = errorMessage(err);
            }
            if (disposed) {
                refreshInFlight = false;
                refreshPromise = null;
                return;
            }
            if (gen === refreshGen && directory === state.requestedDirectory && snap) {
                if (snap.info) state.info = snap.info;
                if (snap.projects) state.projects = snap.projects;
                if (snap.providers) state.providers = snap.providers;
                if (snap.credentials) state.credentials = snap.credentials;
                if (snap.limits !== undefined) {
                    state.limits = snap.limits;
                    state.limitsKnown = true;
                }
                if (snap.stats) state.stats = snap.stats;
                if (snap.sessions) state.sessions = snap.sessions;
                state.error =
                    snap.errors.limits ||
                    snap.errors.stats ||
                    snap.errors.projects ||
                    snap.errors.credentials ||
                    snap.errors.info ||
                    null;
                state.loaded = true;
                state.loadedAt = Date.now();
            }
            refreshInFlight = false;
            refreshPromise = null;
            if (refreshPending) {
                refreshPending = false;
                void refresh();
                return;
            }
            fire();
        })();
        return refreshPromise;
    }

    function stopSideWatch() {
        cancelTask(sideTimer);
        sideTimer = null;
    }

    function watchSideRegion() {
        if (disposed || !openState() || state.routeKind !== "session" || !state.composerActive || sideTimer) return;
        sideTimer = task.delay(0.25, () => {
            sideTimer = null;
            if (disposed || !openState() || state.routeKind !== "session" || !state.composerActive) return;
            syncLayoutState(false);
            watchSideRegion();
        });
    }

    function syncSideWatch() {
        if (disposed || !openState() || state.routeKind !== "session" || !state.composerActive) {
            stopSideWatch();
            return;
        }
        watchSideRegion();
    }

    function startSideWatch() {
        if (disposed || !openState()) return;
        syncLayoutState(false);
        syncSideWatch();
    }

    function syncLayoutState(deferFire) {
        const next = layoutSnapshot();
        if (!util.layoutWatchChanged(state, next)) return false;
        state.sideOpen = next.sideOpen;
        state.narrow = next.narrow;
        state.composerActive = next.composerActive;
        state.routeKind = next.routeKind;
        if (deferFire) task.defer(() => fire());
        else fire();
        return true;
    }

    function scheduleRefresh(delaySeconds) {
        if (disposed || !openState()) return;
        const delay = typeof delaySeconds === "number" && delaySeconds > 0 ? delaySeconds : 0.5;
        if (refreshTimer && refreshTimerDelay !== null && refreshTimerDelay <= delay) return;
        cancelTask(refreshTimer);
        refreshTimerDelay = delay;
        refreshTimer = task.delay(delay, () => {
            refreshTimer = null;
            refreshTimerDelay = null;
            void refresh();
        });
    }

    function regionOpen() {
        if (Layout.RegionOpen() || Layout.RegionFocused()) return true;
        const routed = Sessions.Routed();
        const sid = routed && routed.id ? routed.id : undefined;
        const keys = sid ? Layout.StoredPanels(sid) : Layout.StoredPanels();
        for (const key of keys || []) {
            if (Layout.PanelState(key, sid) === "visible") return true;
        }
        return false;
    }

    function routeKindValue() {
        if (typeof App.Route === "function") {
            const route = App.Route();
            return route && typeof route.kind === "string" ? route.kind : "";
        }
        return Sessions.Routed() ? "session" : "";
    }

    function panelPressed() {
        return util.shouldShowPanel({
            open: openState(),
            routeKind: state.routeKind,
            composerActive: state.composerActive,
            narrow: state.narrow,
            sideOpen: state.sideOpen,
        });
    }

    function layoutSnapshot() {
        return {
            sideOpen: regionOpen(),
            narrow: Boolean(Layout.Narrow()),
            composerActive: Boolean(Composer.Active()),
            routeKind: routeKindValue(),
        };
    }

    function togglePanel(force) {
        const routeKind = routeKindValue();
        const composerActive = Boolean(Composer.Active());
        const onThread = routeKind === "session" && composerActive;
        const narrowNow = onThread && Boolean(Layout.Narrow());
        const sideOpenNow = onThread && regionOpen();
        const visible = util.shouldShowPanel({
            open: openState(),
            routeKind,
            composerActive,
            narrow: narrowNow,
            sideOpen: sideOpenNow,
        });
        const want = typeof force === "boolean" ? force : !visible;
        if (want) {
            panelStore.Set({ open: true });
            state.view = "main";
            state.expandedProjectKey = null;
            startSideWatch();
            fire();
            if (!state.loaded || Date.now() - state.loadedAt > 15000) void refresh();
            if (!onThread) Toast.Info("Workspace deck hidden", "Open a thread to show it.");
            else if (narrowNow) Toast.Info("Workspace deck hidden", "Widen the window to show it.");
            else if (sideOpenNow) Toast.Info("Workspace deck hidden", "Close the side panel to show it.");
            return;
        }
        if (dialogOpen) closeScriptDialog();
        stopSideWatch();
        state.expandedProjectKey = null;
        panelStore.Set({ open: false });
        fire();
    }

    function revealFolder() {
        const directory = currentDirectory();
        if (!directory) {
            Toast.Error("No folder", "No project folder is active.");
            return;
        }
        try {
            System.Reveal(directory);
        } catch (err) {
            Toast.Error("Couldn't reveal folder", errorMessage(err));
        }
    }

    function openEditor(app) {
        if (!app || !app.id) {
            revealFolder();
            return;
        }
        const directory = currentDirectory();
        if (!directory) {
            Toast.Error("Can't open editor", "No project folder is active.");
            return;
        }
        try {
            Workspace.OpenIn(app.id, directory);
            prefsStore.Set(Object.assign({}, prefsStore.Get() || {}, { editorId: app.id }));
            state.view = "main";
            fire();
        } catch (err) {
            Toast.Error("Couldn't open editor", errorMessage(err));
        }
    }

    function openInPreferred() {
        const prefs = prefsStore.Get() || {};
        const app = util.pickPreferredApp(Workspace.OpenInApps() || [], prefs.editorId || null);
        if (!app) {
            revealFolder();
            return;
        }
        openEditor(app);
    }

    function switchProject(project) {
        if (!project || !project.canonical) return;
        try {
            Layout.NewDraft(project.canonical);
            state.view = "main";
            state.expandedProjectKey = null;
            fire();
            scheduleRefresh();
        } catch (err) {
            Toast.Error("Couldn't open project", errorMessage(err));
        }
    }

    function toggleProjectThreads(projectKey) {
        state.expandedProjectKey = state.expandedProjectKey === projectKey ? null : projectKey;
        fire();
    }

    function openSession(sessionId) {
        try {
            Tabs.Open({ sessionId, focus: true });
        } catch (err) {
            Toast.Error("Couldn't open thread", errorMessage(err));
            return;
        }
        state.view = "main";
        state.expandedProjectKey = null;
        fire();
        scheduleRefresh();
    }

    function openProject() {
        try {
            state.view = "main";
            fire();
            Layout.OpenProject(Servers.Current() || "local");
        } catch (err) {
            Toast.Error("Couldn't add project", errorMessage(err));
        }
    }

    function openUsage() {
        const url = state.limits && state.limits.workspace && state.limits.workspace.usageURL;
        if (url) System.OpenExternal(url);
    }

    function openChatGptUsage() {
        System.OpenExternal("https://chatgpt.com/#settings/Usage");
    }

    function currentProjectInfo() {
        const directory = currentDirectory();
        const matched = util.matchProject(state.projects, directory, IS_WIN);
        const project = matched || { id: "", canonical: directory, name: util.baseName(directory), time: {} };
        const projectPath = util.stripSlash(project.canonical || directory);
        return {
            directory,
            project,
            projectPath,
            key: util.keyFor(projectPath, IS_WIN),
            name: util.projectLabel(project, directory),
        };
    }

    function resetDialogState() {
        const wasOpen = dialogOpen;
        dialogOpen = false;
        dialogDraft = null;
        state.dialogError = null;
        state.dialogErrorKind = null;
        if (wasOpen) fire();
    }

    function closeScriptDialog() {
        resetDialogState();
        Dialog.Close();
    }

    function openScriptDialog() {
        dialogOpen = true;
        fire();
        try {
            Dialog.Open("script-editor");
        } catch (err) {
            dialogOpen = false;
            dialogDraft = null;
            fire();
            Toast.Error("Couldn't open the script editor", errorMessage(err));
            return;
        }
        task.defer(() => nameEditor.Focus());
    }

    function openAddScript() {
        const info = currentProjectInfo();
        if (!info.key) {
            Toast.Error("Can't add script", "No project folder is active.");
            return;
        }
        dialogDraft = {
            mode: "add",
            scriptId: null,
            projectKey: info.key,
            projectName: info.name,
            icon: "play",
            confirmDelete: false,
        };
        state.dialogError = null;
        state.dialogErrorKind = null;
        nameEditor.SetText("");
        commandEditor.SetText("");
        openScriptDialog();
    }

    function openEditScript(script) {
        if (!script) return;
        const info = currentProjectInfo();
        dialogDraft = {
            mode: "edit",
            scriptId: script.id,
            projectKey: info.key,
            projectName: info.name,
            icon: script.icon || "play",
            confirmDelete: false,
        };
        state.dialogError = null;
        state.dialogErrorKind = null;
        nameEditor.SetText(script.name || "");
        commandEditor.SetText(script.command || "");
        openScriptDialog();
    }

    function setDraftIcon(icon) {
        if (!dialogDraft) return;
        dialogDraft.icon = icon || "play";
        fire();
    }

    function saveScript() {
        if (!dialogDraft) return;
        const name = nameEditor.Text().trim();
        const command = commandEditor.Text().trim();
        if (!name) {
            state.dialogError = "Give this script a name.";
            state.dialogErrorKind = "name";
            fire();
            return;
        }
        if (!command) {
            state.dialogError = "Enter a command for the script to run.";
            state.dialogErrorKind = "command";
            fire();
            return;
        }
        const key = dialogDraft.projectKey;
        const list = scriptsFor(key).slice();
        if (dialogDraft.mode === "edit") {
            const next = list.map((item) =>
                item.id === dialogDraft.scriptId
                    ? Object.assign({}, item, { name, command, icon: dialogDraft.icon || "play" })
                    : item
            );
            writeScripts(key, next);
        } else {
            list.push({
                id: "sc_" + System.RandomId().slice(0, 8),
                name,
                command,
                icon: dialogDraft.icon || "play",
            });
            writeScripts(key, list);
        }
        closeScriptDialog();
    }

    function requestDeleteScript() {
        if (!dialogDraft) return;
        dialogDraft.confirmDelete = true;
        fire();
    }

    function cancelDeleteScript() {
        if (!dialogDraft) return;
        dialogDraft.confirmDelete = false;
        fire();
    }

    function confirmDeleteScript() {
        if (!dialogDraft) return;
        const key = dialogDraft.projectKey;
        writeScripts(key, scriptsFor(key).filter((item) => item.id !== dialogDraft.scriptId));
        closeScriptDialog();
    }

    async function runScript(script) {
        const directory = currentDirectory();
        const routed = Sessions.Routed();
        const sessionId = routed && routed.id ? routed.id : "";
        if (!directory) {
            Toast.Error("Can't run script", "No project folder is active.");
            return;
        }
        if (!sessionId) {
            Toast.Error("Can't run script", "Open a session to run project scripts.");
            return;
        }
        if (!Terminal.Available()) {
            Toast.Error("Can't run script", "Terminals aren't available in this window.");
            return;
        }
        const program = IS_WIN ? "cmd.exe" : "/bin/sh";
        const args = IS_WIN ? ["/d", "/s", "/c", script.command] : ["-lc", script.command];
        try {
            Terminal.Create({
                directory,
                cwd: directory,
                title: script.name || "Script",
                command: program,
                args,
            });
        } catch (err) {
            Toast.Error("Couldn't run " + (script.name || "script"), errorMessage(err));
            return;
        }
        panelStore.Set({ open: false });
        state.view = "main";
        fire();
        try {
            await Terminal.OpenAsync(sessionId);
        } catch (_) {}
    }

    function buildViewState(directory) {
        const matched = util.matchProject(state.projects, directory, IS_WIN);
        const project = matched || { id: "", canonical: directory, name: util.baseName(directory), time: {} };
        const projectPath = util.stripSlash(project.canonical || directory);
        const key = util.keyFor(projectPath, IS_WIN);
        const projects = state.projects
            .slice()
            .sort((a, b) => util.numeric(b.time && b.time.active) - util.numeric(a.time && a.time.active));
        const routed = Sessions.Routed();
        const activeSessionId = routed && routed.id ? routed.id : "";
        const liveSessions = Sessions.List() || [];
        const threadsByProject = {};
        for (const proj of projects) {
            threadsByProject[proj.id || proj.canonical] = util.projectIdleThreads(
                proj,
                liveSessions,
                state.sessions,
                activeSessionId,
                IS_WIN
            );
        }
        const apps = Workspace.OpenInApps() || [];
        const prefs = prefsStore.Get() || {};
        const preferred = util.pickPreferredApp(apps, prefs.editorId || null);
        return {
            view: state.view,
            isWindows: IS_WIN,
            open: openState(),
            envName: envName(),
            projectName: util.projectLabel(project, directory),
            projectPath,
            projectKey: key,
            currentProjectId: project.id || "",
            directory,
            projects,
            threadsByProject,
            expandedProjectKey: state.expandedProjectKey,
            apps,
            preferredApp: preferred,
            preferredAppId: preferred ? preferred.id : null,
            scripts: scriptsFor(key),
            groups: util.connectedGroups(state.providers, state.credentials),
            usageByProvider: util.providerUsageFromStats(state.stats),
            limits: state.limits,
            limitsKnown: state.limitsKnown,
            stats: state.stats,
            loaded: state.loaded,
            error: state.error,
        };
    }

    const actions = {
        setView: (next) => {
            if (state.view === next) return;
            state.view = next;
            if (next !== "projects") state.expandedProjectKey = null;
            fire();
            if (Date.now() - state.loadedAt > 30000) void refresh();
        },
        closePanel: () => togglePanel(false),
        revealFolder,
        openInPreferred,
        openInEditor: openEditor,
        switchProject,
        toggleProjectThreads,
        openSession,
        openProject,
        openAddScript,
        openEditScript,
        runScript,
        refresh: () => {
            void refresh();
        },
        openUsage,
        openChatGptUsage,
        saveScript,
        submitName: () => {
            if (!commandEditor.Text().trim()) {
                commandEditor.Focus();
                return;
            }
            saveScript();
        },
        cancelScript: closeScriptDialog,
        setDraftIcon,
        requestDeleteScript,
        cancelDeleteScript,
        confirmDeleteScript,
    };

    ctx.AddCommand({
        id: "toggle",
        title: "Workspace deck",
        description: "Toggle the floating workspace, project scripts, and provider usage deck",
        group: "Workspace",
        section: "general",
        keywords: "deck workspace project editor scripts usage providers limits panel",
        bind: "mod+alt+p",
        slash: { name: "deck" },
        run: () => {
            togglePanel();
        },
    });

    ctx.AddTitlebarItem({
        id: "panel",
        show: () => ({
            label: envName(),
            icon: "monitor",
            title: "Workspace deck",
            pressed: panelPressed(),
        }),
        run: () => togglePanel(),
    });

    ctx.AddDialog({
        id: "script-editor",
        size: "normal",
        render: (view) => {
            if (!dialogDraft) return null;
            const version = [
                changed.Version(),
                dialogDraft.mode,
                dialogDraft.scriptId || "",
                dialogDraft.icon || "",
                dialogDraft.confirmDelete ? "1" : "0",
                state.dialogError || "",
                state.dialogErrorKind || "",
            ].join("|");
            return view.Memo("deck-script-editor", version, () =>
                views.renderScriptDialog(
                    {
                        draft: dialogDraft,
                        error: state.dialogError,
                        errorKind: state.dialogErrorKind,
                        iconItems: SCRIPT_ICONS,
                        projectName: dialogDraft.projectName || "",
                        nameEditor,
                        commandEditor,
                    },
                    actions
                )
            );
        },
        onDismiss: () => resetDialogState(),
    });

    ctx.AddSlot({
        id: "trigger",
        at: "session.header",
        render: (view) => {
            const version = [panelStore.Version(), changed.Version(), envName()].join("|");
            return view.Memo("deck-trigger", version, () =>
                views.renderTrigger({
                    open: panelPressed(),
                    envName: envName(),
                    onToggle: () => togglePanel(),
                })
            );
        },
    });

    ctx.AddSlot({
        id: "panel",
        at: "window.overlay",
        render: (view, props) => {
            slotDirectory = props && props.directory ? util.stripSlash(props.directory) : "";
            const layout = layoutSnapshot();
            if (util.layoutWatchChanged(state, layout)) {
                state.sideOpen = layout.sideOpen;
                state.narrow = layout.narrow;
                state.composerActive = layout.composerActive;
                state.routeKind = layout.routeKind;
                task.defer(() => {
                    syncSideWatch();
                    fire();
                });
            }
            const showPanel = util.shouldShowPanel({
                open: openState(),
                dialogOpen,
                anyDialogOpen: Boolean(Dialog.AnyOpen()),
                routeKind: layout.routeKind,
                composerActive: layout.composerActive,
                narrow: layout.narrow,
                sideOpen: layout.sideOpen,
            });
            if (!showPanel) return null;
            const directory = currentDirectory();
            if (directory && state.requestedDirectory !== directory) {
                state.requestedDirectory = directory;
                task.defer(() => scheduleRefresh());
            }
            const prefsNow = prefsStore.Get() || {};
            const appsNow = Workspace.OpenInApps() || [];
            const preferredNow = util.pickPreferredApp(appsNow, prefsNow.editorId || null);
            const liveSig =
                state.view === "projects"
                    ? (Sessions.List() || [])
                          .map((item) =>
                              item && item.id
                                  ? item.id +
                                    ":" +
                                    (item.busy ? "1" : "0") +
                                    ":" +
                                    (item.status || "") +
                                    ":" +
                                    (item.updated || item.created || "")
                                  : ""
                          )
                          .join(",")
                    : "";
            const version = [
                panelStore.Version(),
                scriptsStore.Version(),
                prefsStore.Version(),
                changed.Version(),
                state.view,
                state.expandedProjectKey || "",
                liveSig,
                directory,
                envName(),
                preferredNow ? preferredNow.id || "" : "",
                appsNow.map((app) => (app ? (app.id || "") + ":" + (app.name || "") : "")).join(","),
                state.loaded ? "1" : "0",
                String(state.error || ""),
            ].join("|");
            return view.Memo("deck-panel", version, () => views.renderPanel(buildViewState(currentDirectory()), actions));
        },
    });

    panelStore.Changed.Connect(() => {
        if (openState()) startSideWatch();
        else stopSideWatch();
        fire();
    });
    scriptsStore.Changed.Connect(() => fire());
    prefsStore.Changed.Connect(() => fire());

    nameEditor.Changed.Connect(() => {
        if (state.dialogError && state.dialogErrorKind === "name") {
            state.dialogError = null;
            state.dialogErrorKind = null;
            fire();
        }
    });
    commandEditor.Changed.Connect(() => {
        if (state.dialogError && state.dialogErrorKind === "command") {
            state.dialogError = null;
            state.dialogErrorKind = null;
            fire();
        }
    });

    Server.OnEvent("credential.").Connect(() => scheduleRefresh());
    Server.OnEvent("provider.updated").Connect(() => {
        fire();
        scheduleRefresh();
    });
    Server.OnEvent("integration.updated").Connect(() => scheduleRefresh());
    Server.OnEvent("project.updated").Connect(() => scheduleRefresh());
    Server.OnEvent("session.usage").Connect(() => scheduleRefresh(4));
    Server.Connected.Connect((up) => {
        if (up) {
            fire();
            scheduleRefresh();
        }
    });
    Sessions.Changed.Connect(() => {
        if (state.view === "projects") fire();
    });
    if (App.RouteChanged && typeof App.RouteChanged.Connect === "function") {
        App.RouteChanged.Connect(() => {
            const layoutChanged = syncLayoutState(false);
            syncSideWatch();
            if (!layoutChanged && state.routeKind === "session" && state.composerActive) fire();
        });
    }
    Sessions.RoutedChanged.Connect(() => {
        const layoutChanged = syncLayoutState(false);
        syncSideWatch();
        if (state.routeKind === "session" && state.composerActive) {
            if (!layoutChanged) fire();
            scheduleRefresh();
        }
    });
    Servers.Changed.Connect(() => {
        fire();
        scheduleRefresh();
    });

    ctx.Disposing.Connect(() => {
        disposed = true;
        stopSideWatch();
        cancelTask(refreshTimer);
        refreshTimer = null;
        refreshTimerDelay = null;
    });

    const initialLayout = layoutSnapshot();
    state.sideOpen = initialLayout.sideOpen;
    state.narrow = initialLayout.narrow;
    state.composerActive = initialLayout.composerActive;
    state.routeKind = initialLayout.routeKind;
    syncSideWatch();
    void refresh();
});
