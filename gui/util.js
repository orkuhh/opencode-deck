function numeric(value) {
    return typeof value === "number" && Number.isFinite(value) ? value : 0;
}

function trimZeros(text) {
    return text.replace(/\.0+$/, "").replace(/(\.\d*?)0+$/, "$1");
}

function formatCompact(value) {
    const n = numeric(value);
    if (n < 1000 && Math.round(n) < 1000) return String(Math.round(n));
    if (n < 1000000) {
        const text = trimZeros((n / 1000).toFixed(n >= 100000 ? 0 : 1));
        return text === "1000" ? "1M" : text + "K";
    }
    if (n < 1000000000) {
        const text = trimZeros((n / 1000000).toFixed(n >= 100000000 ? 0 : 1));
        return text === "1000" ? "1B" : text + "M";
    }
    return trimZeros((n / 1000000000).toFixed(2)) + "B";
}

function formatCount(value) {
    const n = Math.round(numeric(value));
    return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

function formatTokens(value) {
    const n = numeric(value);
    if (n <= 0) return "0";
    if (n < 1000) return String(Math.round(n));
    return formatCompact(n);
}

function formatMoney(value) {
    const n = numeric(value);
    if (n > 0 && n < 0.01) return "<$0.01";
    const whole = Math.abs(n - Math.round(n)) < 0.005;
    return "$" + (whole ? String(Math.round(n)) : n.toFixed(2));
}

function formatCost(value) {
    const n = numeric(value);
    return n <= 0 ? "" : formatMoney(n);
}

function formatPercent(value) {
    return Math.round(Math.max(0, Math.min(100, numeric(value)))) + "%";
}

function formatReset(at) {
    let target;
    if (typeof at === "string") {
        const text = at.trim();
        target = /^-?\d+(\.\d+)?$/.test(text) ? Number(text) : Date.parse(text);
    } else {
        target = numeric(at);
    }
    if (!target || !Number.isFinite(target)) return "soon";
    const diff = target - Date.now();
    if (diff <= 0) return "now";
    const minutes = Math.ceil(diff / 60000);
    if (minutes < 60) return "in " + Math.max(1, minutes) + "m";
    const hours = Math.floor(minutes / 60);
    const remMinutes = minutes % 60;
    if (hours < 24) return "in " + hours + "h" + (remMinutes ? " " + remMinutes + "m" : "");
    const days = Math.floor(hours / 24);
    const remHours = hours % 24;
    if (days < 7) return "in " + days + "d" + (remHours ? " " + remHours + "h" : "");
    const date = new Date(target);
    const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    return months[date.getMonth()] + " " + date.getDate();
}

function formatAge(at) {
    let target;
    if (typeof at === "string") {
        const text = at.trim();
        target = /^-?\d+(\.\d+)?$/.test(text) ? Number(text) : Date.parse(text);
    } else {
        target = numeric(at);
    }
    if (!target || !Number.isFinite(target)) return "";
    const diff = Date.now() - target;
    if (diff < 60000) return "now";
    const minutes = Math.floor(diff / 60000);
    if (minutes < 60) return minutes + "m";
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return hours + "h";
    const days = Math.floor(hours / 24);
    if (days < 7) return days + "d";
    const date = new Date(target);
    const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    return months[date.getMonth()] + " " + date.getDate();
}

function stripSlash(value) {
    return String(value || "").replace(/[\\/]+$/, "");
}

function keyFor(value, isWindows) {
    const text = stripSlash(value);
    return isWindows ? text.toLowerCase() : text;
}

function sameDir(a, b, isWindows) {
    return Boolean(a) && Boolean(b) && keyFor(a, isWindows) === keyFor(b, isWindows);
}

function isInside(dir, root, isWindows) {
    const d = keyFor(dir, isWindows);
    const r = keyFor(root, isWindows);
    if (!d || !r) return false;
    return d === r || d.startsWith(r + "/") || d.startsWith(r + "\\");
}

function matchProject(projects, dir, isWindows) {
    let best = null;
    for (const project of Array.isArray(projects) ? projects : []) {
        if (!project || !project.canonical) continue;
        if (!isInside(dir, project.canonical, isWindows)) continue;
        if (!best || stripSlash(project.canonical).length > stripSlash(best.canonical).length) best = project;
    }
    return best;
}

function baseName(value) {
    const parts = stripSlash(value).split(/[\\/]+/).filter(Boolean);
    return parts.length ? parts[parts.length - 1] : "";
}

function projectLabel(project, dir) {
    if (project && project.name) return project.name;
    return baseName(project && project.canonical ? project.canonical : dir) || "No project";
}

function shortEditorName(name) {
    const text = String(name || "editor");
    if (/^visual studio code$/i.test(text)) return "VS Code";
    if (/^visual studio code - insiders$/i.test(text)) return "VS Code Insiders";
    return text;
}

function pickPreferredApp(apps, savedId) {
    const list = Array.isArray(apps) ? apps : [];
    if (savedId) {
        const saved = list.find((app) => app && app.id === savedId);
        if (saved) return saved;
    }
    const find = (re) => list.find((app) => app && re.test(String(app.name || "")));
    return (
        find(/visual studio code|vs code|vscode/i) ||
        find(/cursor|zed|sublime|webstorm|intellij/i) ||
        list.find((app) => app && !/explorer|file manager|finder/i.test(String(app.name || ""))) ||
        list[0] ||
        null
    );
}

function sanitizeCredentials(entries) {
    const out = [];
    for (const cred of Array.isArray(entries) ? entries : []) {
        if (!cred || typeof cred !== "object") continue;
        const integrationID = typeof cred.integrationID === "string" ? cred.integrationID : "";
        if (!integrationID) continue;
        out.push({
            id: typeof cred.id === "string" ? cred.id : "",
            integrationID,
            label: typeof cred.label === "string" ? cred.label.trim() : "",
            active: cred.active !== false,
        });
    }
    return out;
}

function displayName(integrationID, providerList) {
    if (integrationID === "opencode") return "OpenCode";
    if (integrationID === "openai") return "OpenAI";
    const match = Array.isArray(providerList) ? providerList.find((p) => p && p.integrationID === integrationID) : null;
    if (match && match.name) return match.name;
    const words = String(integrationID || "")
        .split(/[-_]+/)
        .filter(Boolean)
        .map((word) => {
            const lower = word.toLowerCase();
            if (lower === "ai") return "AI";
            return lower.charAt(0).toUpperCase() + lower.slice(1);
        });
    return words.length ? words.join(" ") : "Provider";
}

function connectedGroups(providers, credentials) {
    const providerList = Array.isArray(providers) ? providers : [];
    const credList = Array.isArray(credentials) ? credentials : [];
    const map = new Map();

    function ensure(integrationID) {
        let group = map.get(integrationID);
        if (group) return group;
        const providerIDs = providerList
            .filter((p) => p && p.integrationID === integrationID)
            .map((p) => p.id)
            .filter(Boolean);
        if (!providerIDs.includes(integrationID)) providerIDs.push(integrationID);
        group = {
            id: integrationID,
            name: displayName(integrationID, providerList),
            providerIDs,
            credentials: [],
            account: "",
        };
        map.set(integrationID, group);
        return group;
    }

    for (const cred of credList) {
        if (!cred.active) continue;
        ensure(cred.integrationID).credentials.push(cred);
    }
    for (const provider of providerList) {
        if (provider && provider.integrationID && provider.activation === "enabled") ensure(provider.integrationID);
    }

    const list = Array.from(map.values());
    for (const group of list) {
        const cred = group.credentials[0];
        group.account = cred ? cred.label || "Connected" : "Configured";
    }
    list.sort((a, b) => {
        if (a.id === "opencode") return -1;
        if (b.id === "opencode") return 1;
        return a.name.localeCompare(b.name);
    });
    return list;
}

function providerUsageFromStats(stats) {
    const byProvider = {};
    if (!stats || !Array.isArray(stats.models)) return byProvider;
    for (const entry of stats.models) {
        const id = entry && entry.model && entry.model.providerID;
        if (!id) continue;
        const tokens = entry.tokens || {};
        const cur = byProvider[id] || { steps: 0, input: 0, output: 0, reasoning: 0, cost: 0 };
        cur.steps += numeric(entry.steps);
        cur.input += numeric(tokens.input);
        cur.output += numeric(tokens.output);
        cur.reasoning += numeric(tokens.reasoning);
        cur.cost += numeric(entry.cost);
        byProvider[id] = cur;
    }
    return byProvider;
}

function groupUsage(byProvider, group) {
    const total = { steps: 0, tokens: 0, cost: 0 };
    if (!group) return total;
    for (const id of group.providerIDs || []) {
        const usage = byProvider[id];
        if (!usage) continue;
        total.steps += usage.steps;
        total.tokens += usage.input + usage.output + usage.reasoning;
        total.cost += usage.cost;
    }
    return total;
}

function budgetTitle(budget) {
    if (!budget) return "Budget";
    if (budget.coverage === "all") return "All models";
    const names = Array.isArray(budget.models) ? budget.models.map((m) => m && m.name).filter(Boolean) : [];
    if (names.length > 2) return names.slice(0, 2).join(", ") + " +" + (names.length - 2);
    if (names.length) return names.join(", ");
    if (Array.isArray(budget.vendors) && budget.vendors.length) return budget.vendors.join(", ") + " models";
    return "Models";
}

function shouldShowPanel(layout) {
    if (!layout.open) return false;
    if (layout.routeKind !== "session") return false;
    if (layout.composerActive === false) return false;
    if (layout.narrow) return false;
    if (layout.dialogOpen || layout.anyDialogOpen) return false;
    if (layout.sideOpen) return false;
    return true;
}

function layoutWatchChanged(prev, next) {
    if (Boolean(prev.sideOpen) !== Boolean(next.sideOpen)) return true;
    if (Boolean(prev.composerActive) !== Boolean(next.composerActive)) return true;
    if (prev.routeKind !== next.routeKind) return true;
    return Boolean(prev.narrow) !== Boolean(next.narrow);
}

function projectIdleThreads(project, liveSessions, serverSessions, activeSessionId, isWindows) {
    if (!project) return [];
    const byId = new Map();
    for (const item of Array.isArray(serverSessions) ? serverSessions : []) {
        if (!item || !item.id) continue;
        byId.set(item.id, { id: item.id, live: null, server: item });
    }
    for (const item of Array.isArray(liveSessions) ? liveSessions : []) {
        if (!item || !item.id) continue;
        const existing = byId.get(item.id);
        if (existing) existing.live = item;
        else byId.set(item.id, { id: item.id, live: item, server: null });
    }
    const out = [];
    for (const entry of byId.values()) {
        const live = entry.live;
        const server = entry.server;
        if ((live && live.parentId) || (server && server.parentID)) continue;
        const sessionProjectId = (live && live.projectId) || (server && server.projectID) || "";
        const sessionDir = (live && live.directory) || (server && server.location && server.location.directory) || "";
        const byProject =
            sessionProjectId && project.id
                ? sessionProjectId === project.id
                : isInside(sessionDir, project.canonical, isWindows);
        if (!byProject) continue;
        if (live) {
            if (live.busy || (live.status && live.status !== "idle")) continue;
        } else {
            const time = server.time || {};
            if (numeric(time.busy) > numeric(time.idle)) continue;
        }
        const serverTime = server && server.time ? server.time : {};
        const updated =
            numeric(live && live.updated) ||
            numeric(serverTime.updated) ||
            numeric(live && live.created) ||
            numeric(serverTime.created) ||
            0;
        out.push({
            id: entry.id,
            title: (live && live.title) || (server && server.title) || "Untitled",
            updated,
            active: entry.id === activeSessionId,
        });
    }
    out.sort((a, b) => b.updated - a.updated);
    return out;
}

module.exports = {
    numeric,
    formatCompact,
    formatCount,
    formatTokens,
    formatMoney,
    formatCost,
    formatPercent,
    formatReset,
    formatAge,
    projectIdleThreads,
    stripSlash,
    keyFor,
    sameDir,
    isInside,
    matchProject,
    baseName,
    projectLabel,
    shortEditorName,
    pickPreferredApp,
    sanitizeCredentials,
    displayName,
    connectedGroups,
    providerUsageFromStats,
    groupUsage,
    budgetTitle,
    shouldShowPanel,
    layoutWatchChanged,
};
