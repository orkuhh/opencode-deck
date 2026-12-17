async function getJson(server, path) {
    try {
        const res = await server.RequestAsync("GET", path);
        if (!res || !res.ok) {
            return {
                ok: false,
                status: res ? res.status : 0,
                error: (res && (res.error || res.text)) || "Request failed",
            };
        }
        return { ok: true, data: res.json };
    } catch (err) {
        return { ok: false, status: 0, error: (err && err.message) || String(err) };
    }
}

async function loadSnapshot(server, directory, util, options) {
    const location = directory ? "?location%5Bdirectory%5D=" + server.EncodeUri(directory) : "";
    const now = Date.now();
    const start = new Date(now);
    start.setHours(0, 0, 0, 0);
    const statsPath = "/api/experimental/session/stats?from=" + start.getTime() + "&to=" + now + "&tools=none";
    const includeInfo = !options || options.includeInfo !== false;

    const [info, projects, providers, credentials, limits, stats, sessions] = await Promise.all([
        includeInfo ? getJson(server, "/api/info") : Promise.resolve({ ok: true, data: null }),
        getJson(server, "/api/project"),
        getJson(server, "/api/provider" + location),
        getJson(server, "/api/credential"),
        getJson(server, "/api/experimental/usage/limits" + location),
        getJson(server, statsPath),
        getJson(server, "/api/session?parentID=null&archived=false&limit=100"),
    ]);

    const providerList = providers.ok && providers.data && Array.isArray(providers.data.data) ? providers.data.data : undefined;
    const credList = credentials.ok && credentials.data && Array.isArray(credentials.data.data)
        ? util.sanitizeCredentials(credentials.data.data)
        : undefined;
    let limitsValue;
    if (limits.ok) {
        const body = limits.data;
        limitsValue = body && typeof body === "object" && "data" in body ? body.data : null;
    }

    return {
        info: info.ok && info.data ? info.data : undefined,
        projects: projects.ok && Array.isArray(projects.data) ? projects.data : undefined,
        providers: providerList,
        credentials: credList,
        limits: limitsValue,
        stats: stats.ok && stats.data && stats.data.data ? stats.data.data : undefined,
        sessions: sessions.ok && sessions.data && Array.isArray(sessions.data.data) ? sessions.data.data : undefined,
        errors: {
            info: info.ok ? null : info.error,
            projects: projects.ok ? null : projects.error,
            providers: providers.ok ? null : providers.error,
            credentials: credentials.ok ? null : credentials.error,
            limits: limits.ok ? null : limits.error,
            stats: stats.ok ? null : stats.error,
            sessions: sessions.ok ? null : sessions.error,
        },
    };
}

module.exports = { loadSnapshot };
