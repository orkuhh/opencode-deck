const ui = require("@opencode/ui");
const util = require("./util.js");

const ROW = Object.freeze({
    w: "full",
    h: 36,
    px: 10,
    gap: 8,
    align: "center",
    radius: 8,
    hover: "surface-hover",
    hoverTransition: "instant",
});

function renderTrigger(s) {
    return ui.iconButton({
        key: "deck-trigger",
        icon: "monitor",
        label: "Workspace deck",
        help: "Workspace deck",
        variant: "ghost",
        size: "small",
        pressed: Boolean(s.open),
        onPress: () => s.onToggle(),
    });
}

function renderTopRow(s, a) {
    const subtitle = s.projectPath ? s.projectName + "  ·  " + s.projectPath : s.projectName;
    return ui.row(
        { key: "top-row", w: "full", minH: 48, pl: 2, pr: 2, gap: 2, align: "center", radius: 10, hoverGroup: true },
        [
            ui.row(
                {
                    key: "top-main",
                    grow: 1,
                    minW: 0,
                    h: 44,
                    pl: 10,
                    pr: 6,
                    gap: 10,
                    align: "center",
                    radius: 8,
                    hover: "surface-hover",
                    hoverTransition: "instant",
                    onPress: () => a.setView("projects"),
                },
                [
                    ui.icon("monitor", { key: "top-icon", size: 16, color: "icon-base" }),
                    ui.col({ key: "top-text", grow: 1, minW: 0, gap: 1 }, [
                        ui.text(s.envName, {
                            key: "env-name",
                            size: 13,
                            weight: "medium",
                            color: "text-chrome",
                            truncate: true,
                            noWrap: true,
                        }),
                        ui.text(subtitle, {
                            key: "env-sub",
                            size: 11,
                            color: "text-weak",
                            truncate: true,
                            noWrap: true,
                        }),
                    ]),
                ]
            ),
            ui.iconButton({
                key: "reveal-folder",
                icon: "folder",
                label: "Reveal project folder",
                help: "Reveal project folder",
                variant: "ghost",
                size: "small",
                onPress: () => a.revealFolder(),
            }),
            ui.iconButton({
                key: "switch-project",
                icon: "chevron-down",
                label: "Switch project",
                help: "Switch project",
                variant: "ghost",
                size: "small",
                onPress: () => a.setView("projects"),
            }),
            ui.box({ key: "close-panel-wrap", revealOnHover: true }, [
                ui.iconButton({
                    key: "close-panel",
                    icon: "close",
                    label: "Close panel",
                    help: "Close panel",
                    variant: "ghost",
                    size: "small",
                    onPress: () => a.closePanel(),
                }),
            ]),
        ]
    );
}

function editorGlyph(app, key) {
    if (app && app.icon) {
        return ui.image({ key, image: app.icon, w: 16, h: 16, radius: 3 });
    }
    if (app && /visual studio code|vs code|vscode/i.test(String(app.name || ""))) {
        return ui.icon("vscode", { key, size: 16, color: "accent" });
    }
    return ui.icon("arrow-up-right", { key, size: 15, color: "icon-base" });
}

function renderEditorRow(s, a) {
    const app = s.preferredApp;
    const label = app ? "Open in " + util.shortEditorName(app.name) : "Reveal project folder";
    return ui.row({ key: "open-in-row", w: "full", h: 36, pl: 2, pr: 2, gap: 2, align: "center" }, [
        ui.row(
            {
                key: "open-in-main",
                grow: 1,
                minW: 0,
                h: "full",
                pl: 10,
                pr: 6,
                gap: 8,
                align: "center",
                radius: 8,
                hover: "surface-hover",
                hoverTransition: "instant",
                onPress: () => a.openInPreferred(),
            },
            [
                editorGlyph(app, "editor-icon"),
                ui.text(label, {
                    key: "open-in-label",
                    size: 13,
                    color: "text-chrome",
                    grow: 1,
                    truncate: true,
                    noWrap: true,
                }),
            ]
        ),
        ui.iconButton({
            key: "choose-editor",
            icon: "chevron-down",
            label: "Choose editor",
            help: "Choose editor",
            variant: "ghost",
            size: "small",
            onPress: () => a.setView("editors"),
        }),
    ]);
}

function renderScriptRows(s, a) {
    const out = [];
    for (const script of s.scripts) {
        out.push(
            ui.row({ key: "script-" + script.id, w: "full", h: 36, pl: 2, pr: 2, gap: 2, align: "center" }, [
                ui.row(
                    {
                        key: "run-" + script.id,
                        grow: 1,
                        minW: 0,
                        h: "full",
                        pl: 10,
                        pr: 6,
                        gap: 8,
                        align: "center",
                        radius: 8,
                        hover: "surface-hover",
                        hoverTransition: "instant",
                        help: script.command || "",
                        onPress: () => a.runScript(script),
                    },
                    [
                        ui.icon(script.icon || "play", { key: "script-icon", size: 15, color: "icon-base" }),
                        ui.text(script.name, {
                            key: "script-name",
                            size: 13,
                            color: "text-chrome",
                            truncate: true,
                            noWrap: true,
                        }),
                    ]
                ),
                ui.iconButton({
                    key: "edit-" + script.id,
                    icon: "edit",
                    label: "Edit " + script.name,
                    help: "Edit script",
                    variant: "ghost",
                    size: "small",
                    onPress: () => a.openEditScript(script),
                }),
            ])
        );
    }
    out.push(
        ui.row(Object.assign({}, ROW, { key: "add-script", pl: 12, gap: 8, onPress: () => a.openAddScript() }), [
            ui.icon("plus", { key: "add-script-icon", size: 15, color: "icon-base" }),
            ui.text("Add project script", { key: "add-script-label", size: 13, color: "text-chrome", grow: 1 }),
        ])
    );
    return out;
}

function formatActivity(s, group, compact) {
    if (!group || !s.stats) return "";
    const usage = util.groupUsage(s.usageByProvider, group);
    if (usage.steps <= 0) return compact ? "" : "No activity today";
    const tokens = util.formatTokens(usage.tokens) + (compact ? "" : " tokens");
    const parts = [util.formatCount(usage.steps) + " steps", tokens];
    const cost = util.formatCost(usage.cost);
    if (cost) parts.push(cost);
    return (compact ? "" : "Today: ") + parts.join(" · ");
}

function resetHintText(resetText, reached) {
    const short = resetText.startsWith("in ") ? resetText.slice(3) : resetText;
    return reached ? "Limit · " + short : short;
}

function renderProviderHead(key, title, subtitle, onOpen, openLabel) {
    const children = [
        ui.text(title, {
            key: key + "-title",
            size: 12,
            weight: "medium",
            color: "text-chrome",
            grow: 1,
            truncate: true,
            noWrap: true,
        }),
    ];
    if (subtitle) {
        children.push(
            ui.text(subtitle, {
                key: key + "-sub",
                size: 11,
                color: "text-weak",
                truncate: true,
                tabular: true,
                maxW: 180,
            })
        );
    }
    if (onOpen) {
        children.push(
            ui.iconButton({
                key: key + "-open",
                icon: "arrow-up-right",
                label: openLabel,
                help: openLabel,
                variant: "ghost",
                size: "small",
                onPress: onOpen,
            })
        );
    }
    return ui.row({ key: "prov-head-" + key, w: "full", minH: 22, pl: 10, pr: 4, gap: 4, align: "center" }, children);
}

function meterBar(key, percent, limited) {
    const pct = Math.max(0, Math.min(100, util.numeric(percent)));
    const pctText = Math.round(pct * 10) / 10 + "%";
    const critical = Boolean(limited) || pct >= 100;
    const warn = pct >= 80;
    const color = critical ? "status-danger" : warn ? "status-warning" : "accent";
    return ui.box({ key: key + "-track", w: "full", h: 3, radius: 2, fill: "surface-3" }, [
        ui.box({ key: key + "-fill", w: pctText, h: 3, radius: 2, fill: color }),
    ]);
}

function renderGoMeters(go) {
    const out = [];
    const windows = [
        ["rolling", "5-hour"],
        ["weekly", "Weekly"],
        ["monthly", "Monthly"],
    ];
    for (const [key, label] of windows) {
        const meter = go[key];
        if (!meter) continue;
        const pct = Math.max(0, Math.min(100, util.numeric(meter.percent)));
        const critical = Boolean(meter.limited) || pct >= 100;
        const warn = pct >= 80;
        const resetText = util.formatReset(meter.resetsAt);
        const resetHelp = (critical ? "Limit reached · resets " : "Resets ") + resetText;
        out.push(
            ui.col({ key: "go-" + key, w: "full", pl: 10, pr: 10, py: 2, gap: 3 }, [
                ui.row({ key: "go-row-" + key, w: "full", align: "center", gap: 6 }, [
                    ui.text(label, { key: "go-label-" + key, size: 12, color: "text-base", help: resetHelp }),
                    ui.text(resetHintText(resetText, critical), {
                        key: "go-reset-" + key,
                        size: 10,
                        color: critical ? "status-danger" : "text-weak",
                        help: resetHelp,
                    }),
                    ui.spacer({ key: "go-spacer-" + key, grow: 1 }),
                    ui.text(util.formatPercent(pct), {
                        key: "go-pct-" + key,
                        size: 11,
                        tabular: true,
                        color: critical ? "status-danger" : warn ? "status-warning" : "text-weak",
                    }),
                ]),
                meterBar("go-" + key, pct, meter.limited),
            ])
        );
    }
    return out;
}

function renderBudgets(budgets) {
    const out = [];
    for (const budget of budgets) {
        if (!budget || !budget.id) continue;
        const limit = util.numeric(budget.limit);
        const spent = util.numeric(budget.spent);
        const pct = limit > 0 ? Math.max(0, Math.min(100, (spent / limit) * 100)) : 0;
        const critical = spent >= limit && limit > 0;
        const resetText = budget.resetsAt ? util.formatReset(budget.resetsAt) : null;
        const resetHelp = resetText ? (critical ? "Limit reached · resets " : "Resets ") + resetText : undefined;
        const topRow = [
            ui.text(util.budgetTitle(budget), {
                key: "budget-title-" + budget.id,
                size: 12,
                color: "text-base",
                truncate: true,
                noWrap: true,
                maxW: 160,
                help: resetHelp,
            }),
        ];
        if (resetText) {
            topRow.push(
                ui.text(resetHintText(resetText, critical), {
                    key: "budget-reset-" + budget.id,
                    size: 10,
                    color: critical ? "status-danger" : "text-weak",
                    help: resetHelp,
                })
            );
        }
        topRow.push(
            ui.spacer({ key: "budget-spacer-" + budget.id, grow: 1 }),
            ui.text(util.formatMoney(spent) + " of " + util.formatMoney(limit), {
                key: "budget-amt-" + budget.id,
                size: 11,
                tabular: true,
                color: critical ? "status-danger" : "text-weak",
            })
        );
        out.push(
            ui.col({ key: "budget-" + budget.id, w: "full", pl: 10, pr: 10, py: 2, gap: 3 }, [
                ui.row({ key: "budget-row-" + budget.id, w: "full", align: "center", gap: 6 }, topRow),
                meterBar("budget-" + budget.id, pct, critical),
            ])
        );
    }
    return out;
}

function renderUsage(s, a) {
    const out = [
        ui.row({ key: "usage-header", w: "full", h: 22, pl: 10, pr: 4, gap: 6, align: "center" }, [
            ui.text("USAGE", {
                key: "usage-title",
                size: 10,
                weight: "semibold",
                tracking: 0.8,
                color: "text-weak",
                grow: 1,
            }),
            ui.iconButton({
                key: "usage-refresh",
                icon: "refresh",
                label: "Refresh usage",
                help: "Refresh usage",
                variant: "ghost",
                size: "small",
                onPress: () => a.refresh(),
            }),
        ]),
    ];

    const opencode = s.groups.find((group) => group.id === "opencode") || null;
    const go = s.limits && s.limits.go ? s.limits.go : null;
    const budgets = s.limits && Array.isArray(s.limits.budgets) ? s.limits.budgets : [];
    const workspace = s.limits && s.limits.workspace ? s.limits.workspace : null;
    const hasOpencodeBlock = Boolean(opencode || go || budgets.length || workspace);
    let blocks = 0;

    if (hasOpencodeBlock) {
        const subtitle = workspace && workspace.name ? workspace.name : opencode ? opencode.account : "";
        out.push(
            renderProviderHead(
                "opencode",
                go ? "OpenCode Go" : "OpenCode",
                subtitle,
                workspace && workspace.usageURL ? () => a.openUsage() : null,
                "Open usage in OpenCode Console"
            )
        );
        if (go) out.push(...renderGoMeters(go));
        if (budgets.length) out.push(...renderBudgets(budgets));
        if (opencode) {
            const summary = formatActivity(s, opencode, false);
            if (summary) {
                out.push(
                    ui.text(summary, {
                        key: "usage-line-opencode",
                        size: 10,
                        color: "text-weak",
                        pl: 10,
                        pr: 10,
                        pt: 1,
                        pb: 2,
                        truncate: true,
                        noWrap: true,
                    })
                );
            }
        }
        if (opencode && s.limitsKnown && s.limits === null) {
            out.push(
                ui.text("OpenCode Console is not connected for this location.", {
                    key: "usage-line-opencode-note",
                    size: 10,
                    color: "text-weak",
                    pl: 10,
                    pr: 10,
                    pb: 2,
                    wrap: true,
                })
            );
        }
        blocks += 1;
    }

    for (const group of s.groups) {
        if (group.id === "opencode") continue;
        if (blocks > 0) out.push(ui.divider({ key: "provider-sep-" + group.id, mx: 8, my: 2 }));
        const activity = formatActivity(s, group, true);
        const accountLabel =
            group.account &&
            group.account.toLowerCase() !== group.name.toLowerCase() &&
            group.account !== "Connected"
                ? group.account
                : "";
        out.push(
            renderProviderHead(
                group.id,
                group.name,
                activity || accountLabel || "Connected",
                group.id === "openai" ? () => a.openChatGptUsage() : null,
                "Open ChatGPT usage"
            )
        );
        if (activity && accountLabel) {
            out.push(
                ui.text(accountLabel, {
                    key: "usage-line-" + group.id,
                    size: 10,
                    color: "text-weak",
                    pl: 10,
                    pr: 10,
                    pt: 1,
                    pb: 2,
                    truncate: true,
                    noWrap: true,
                })
            );
        }
        blocks += 1;
    }

    if (blocks === 0) {
        out.push(
            ui.col({ key: "usage-empty", w: "full", px: 12, py: 6 }, [
                ui.text(s.loaded ? "No providers connected." : "Loading provider usage…", {
                    key: "usage-empty-text",
                    size: 12,
                    color: "text-weak",
                }),
            ])
        );
    }

    if (s.error) {
        out.push(
            ui.row({ key: "usage-error", w: "full", pl: 10, pr: 8, py: 4, gap: 6, align: "center" }, [
                ui.icon("warning", { key: "usage-error-icon", size: 12, color: "status-warning" }),
                ui.text("Couldn't refresh some usage data", {
                    key: "usage-error-text",
                    size: 10,
                    color: "text-weak",
                    grow: 1,
                    truncate: true,
                    help: String(s.error),
                }),
            ])
        );
    }

    return out;
}

function renderMain(s, a) {
    return [
        renderTopRow(s, a),
        ui.divider({ key: "sep-1", my: 3 }),
        renderEditorRow(s, a),
        ui.divider({ key: "sep-2", my: 3 }),
        ...renderScriptRows(s, a),
        ui.divider({ key: "sep-3", my: 3 }),
        ...renderUsage(s, a),
    ];
}

function subHeader(key, title, onBack) {
    return ui.row({ key: key + "-head", w: "full", minH: 42, pl: 2, pr: 2, gap: 4, align: "center" }, [
        ui.iconButton({
            key: key + "-back",
            icon: "outline-arrow-left",
            label: "Back",
            help: "Back",
            variant: "ghost",
            size: "small",
            onPress: onBack,
        }),
        ui.text(title, {
            key: key + "-title",
            size: 13,
            weight: "medium",
            color: "text-chrome",
            grow: 1,
            truncate: true,
            noWrap: true,
        }),
    ]);
}

function renderProjectsView(s, a) {
    const out = [subHeader("projects", "Projects", () => a.setView("main"))];
    if (!s.projects.length) {
        out.push(
            ui.col({ key: "projects-empty", w: "full", px: 12, py: 10 }, [
                ui.text(s.loaded ? "No projects yet." : "Loading projects…", {
                    key: "projects-empty-text",
                    size: 12,
                    color: "text-weak",
                }),
            ])
        );
    } else {
        const rows = s.projects.map((project, idx) => {
            const projKey = project.id || project.canonical || String(idx);
            const current =
                (project.id && project.id === s.currentProjectId) ||
                (!project.id && util.sameDir(project.canonical, s.projectPath, s.isWindows));
            const threads = (s.threadsByProject && s.threadsByProject[projKey]) || [];
            const expanded = s.expandedProjectKey === projKey;
            const rowKids = [
                ui.row(
                    {
                        key: "project-main-" + projKey,
                        grow: 1,
                        minW: 0,
                        gap: 8,
                        align: "center",
                        onPress: () => a.switchProject(project),
                    },
                    [
                        ui.icon(current ? "check" : "folder", {
                            key: "project-icon",
                            size: 15,
                            color: current ? "icon-strong" : "icon-base",
                        }),
                        ui.col({ key: "project-text", grow: 1, minW: 0, gap: 1 }, [
                            ui.text(util.projectLabel(project, project.canonical), {
                                key: "project-name",
                                size: 13,
                                color: "text-chrome",
                                truncate: true,
                                noWrap: true,
                            }),
                            ui.text(project.canonical, {
                                key: "project-path",
                                size: 10,
                                color: "text-weak",
                                truncate: true,
                                noWrap: true,
                            }),
                        ]),
                    ]
                ),
            ];
            if (threads.length > 0) {
                rowKids.push(
                    ui.text(String(threads.length), {
                        key: "project-thread-count-" + projKey,
                        size: 10,
                        color: "text-weak",
                        tabular: true,
                    }),
                    ui.iconButton({
                        key: "project-threads-toggle-" + projKey,
                        icon: expanded ? "chevron-up" : "chevron-down",
                        label: (expanded ? "Hide" : "Show") + " idle threads",
                        help: threads.length + (threads.length === 1 ? " idle thread" : " idle threads"),
                        variant: "ghost",
                        size: "small",
                        onPress: () => a.toggleProjectThreads(projKey),
                    })
                );
            }
            const wrapKids = [
                ui.row(
                    {
                        key: "project-" + projKey,
                        w: "full",
                        minH: 44,
                        px: 10,
                        py: 4,
                        gap: 8,
                        align: "center",
                        radius: 8,
                        selected: Boolean(current),
                        hover: "surface-hover",
                        hoverTransition: "instant",
                    },
                    rowKids
                ),
            ];
            if (expanded && threads.length > 0) {
                wrapKids.push(
                    ui.col(
                        { key: "project-threads-" + projKey, w: "full", pl: 20, pr: 4, py: 2, gap: 1 },
                        threads.map((thread) => {
                            const kids = [
                                ui.icon(thread.active ? "check" : "comment", {
                                    key: "thread-icon-" + thread.id,
                                    size: 13,
                                    color: thread.active ? "icon-strong" : "icon-weak",
                                }),
                                ui.text(thread.title, {
                                    key: "thread-title-" + thread.id,
                                    size: 12,
                                    color: "text-chrome",
                                    grow: 1,
                                    truncate: true,
                                    noWrap: true,
                                }),
                            ];
                            const age = util.formatAge(thread.updated);
                            if (age) {
                                kids.push(
                                    ui.text(age, {
                                        key: "thread-age-" + thread.id,
                                        size: 10,
                                        color: "text-weak",
                                        tabular: true,
                                    })
                                );
                            }
                            return ui.row(
                                {
                                    key: "thread-" + thread.id,
                                    w: "full",
                                    h: 30,
                                    px: 8,
                                    gap: 6,
                                    align: "center",
                                    radius: 6,
                                    hover: "surface-hover",
                                    hoverTransition: "instant",
                                    selected: Boolean(thread.active),
                                    onPress: () => a.openSession(thread.id),
                                },
                                kids
                            );
                        })
                    )
                );
            }
            return ui.col({ key: "project-wrap-" + projKey, w: "full", gap: 1 }, wrapKids);
        });
        out.push(ui.col({ key: "projects-list", w: "full", gap: 2, maxH: 340, scrollY: true }, rows));
    }
    out.push(ui.divider({ key: "projects-sep", my: 3 }));
    out.push(
        ui.row(Object.assign({}, ROW, { key: "add-project", pl: 12, onPress: () => a.openProject() }), [
            ui.icon("plus", { key: "add-project-icon", size: 15, color: "icon-base" }),
            ui.text("Add project", { key: "add-project-label", size: 13, color: "text-chrome", grow: 1 }),
        ])
    );
    return out;
}

function renderEditorsView(s, a) {
    const out = [subHeader("editors", "Open in", () => a.setView("main"))];
    if (!s.apps.length) {
        out.push(
            ui.text("No editors found for this folder.", {
                key: "editors-empty",
                size: 12,
                color: "text-weak",
                pl: 12,
                pr: 12,
                py: 8,
                wrap: true,
            })
        );
    } else {
        const rows = s.apps.map((app) => {
            const selected = app.id === s.preferredAppId;
            const kids = [
                editorGlyph(app, "app-icon"),
                ui.text(app.name || app.id, {
                    key: "app-name",
                    size: 13,
                    color: "text-chrome",
                    grow: 1,
                    truncate: true,
                    noWrap: true,
                }),
            ];
            if (selected) kids.push(ui.icon("check", { key: "app-check", size: 14, color: "icon-strong" }));
            return ui.row(
                {
                    key: "app-" + app.id,
                    w: "full",
                    h: 36,
                    px: 10,
                    gap: 8,
                    align: "center",
                    radius: 8,
                    selected,
                    hover: "surface-hover",
                    hoverTransition: "instant",
                    onPress: () => a.openInEditor(app),
                },
                kids
            );
        });
        out.push(ui.col({ key: "editors-list", w: "full", gap: 2, maxH: 300, scrollY: true }, rows));
    }
    out.push(ui.divider({ key: "editors-sep", my: 3 }));
    out.push(
        ui.row(
            Object.assign({}, ROW, {
                key: "reveal-row",
                pl: 12,
                onPress: () => {
                    a.revealFolder();
                    a.setView("main");
                },
            }),
            [
                ui.icon("folder", { key: "reveal-icon", size: 15, color: "icon-base" }),
                ui.text("Reveal project folder", { key: "reveal-label", size: 13, color: "text-chrome", grow: 1 }),
            ]
        )
    );
    return out;
}

function renderPanel(s, a) {
    const children =
        s.view === "projects"
            ? renderProjectsView(s, a)
            : s.view === "editors"
              ? renderEditorsView(s, a)
              : renderMain(s, a);
    return ui.col(
        {
            key: "deck-card",
            role: "group",
            label: "Workspace deck",
            w: 352,
            pin: { top: 84, right: 18 },
            pad: 6,
            gap: 2,
            radius: 14,
            fill: "surface-1",
            border: "border-base",
            borderWidth: 1,
            shadow: "floating",
        },
        children
    );
}

function renderScriptDialog(d, a) {
    const adding = d.draft.mode === "add";
    const title = adding ? "Add project script" : "Edit project script";
    const description = d.projectName ? "Project: " + d.projectName : undefined;
    const footer = d.draft.confirmDelete
        ? ui.row({ key: "dlg-footer", w: "full", align: "center", gap: 8 }, [
              ui.text("Delete this script?", { key: "confirm-text", size: 12, color: "text-weak", grow: 1 }),
              ui.button({ key: "keep", text: "Keep", variant: "ghost", onPress: () => a.cancelDeleteScript() }),
              ui.button({ key: "delete-confirm", text: "Delete", variant: "danger", onPress: () => a.confirmDeleteScript() }),
          ])
        : ui.row({ key: "dlg-footer", w: "full", align: "center", gap: 8 }, [
              ...(adding
                  ? []
                  : [ui.button({ key: "delete", text: "Delete", variant: "danger", onPress: () => a.requestDeleteScript() })]),
              ui.spacer({ key: "dlg-spacer", grow: 1 }),
              ui.button({ key: "cancel", text: "Cancel", variant: "ghost", onPress: () => a.cancelScript() }),
              ui.button({
                  key: "save",
                  text: adding ? "Add script" : "Save",
                  variant: "contrast",
                  onPress: () => a.saveScript(),
              }),
          ]);

    const body = [
        ui.col({ key: "field-name", w: "full", gap: 4 }, [
            ui.text("Name", { key: "name-label", size: 12, color: "text-weak" }),
            ui.field({
                key: "name-input",
                editor: d.nameEditor,
                w: "full",
                placeholder: "e.g. Dev server",
                invalid: d.errorKind === "name",
                onSubmit: () => a.submitName(),
            }),
        ]),
        ui.col({ key: "field-command", w: "full", gap: 4 }, [
            ui.text("Command", { key: "command-label", size: 12, color: "text-weak" }),
            ui.field({
                key: "command-input",
                editor: d.commandEditor,
                w: "full",
                placeholder: "e.g. npm run dev",
                mono: true,
                invalid: d.errorKind === "command",
                onSubmit: () => a.saveScript(),
            }),
        ]),
        ui.col({ key: "field-icon", w: "full", gap: 4 }, [
            ui.text("Icon", { key: "icon-label", size: 12, color: "text-weak" }),
            ui.segmented({
                key: "icon-picker",
                items: d.iconItems,
                value: d.draft.icon || "play",
                onChange: (event) => a.setDraftIcon(event && event.value ? event.value : "play"),
            }),
        ]),
    ];
    if (d.error) {
        body.push(
            ui.text(d.error, {
                key: "dialog-error",
                role: "alert",
                size: 12,
                color: "status-danger",
                w: "full",
                wrap: true,
            })
        );
    }
    body.push(ui.spacer({ key: "body-spacer", grow: 1 }), footer);

    return ui.col({ key: "deck-script-dialog", w: "full", h: 368 }, [
        ui.dialogHeader({ key: "dlg-header", title, description, wrapTitle: false }),
        ui.col({ key: "dlg-body", w: "full", grow: 1, minH: 0, px: 12, pb: 12, gap: 10 }, body),
    ]);
}

module.exports = { renderTrigger, renderPanel, renderScriptDialog };
