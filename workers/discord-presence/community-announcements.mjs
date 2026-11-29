import { createHash } from "node:crypto";

export const DEFAULT_ROADMAP_URL = "https://raw.githubusercontent.com/Truwty/snoozer-uk/main/docs/roadmap.json";
const VALID_STATUSES = new Set(["complete", "in_progress", "in_review", "blocked", "planned", "cancelled"]);
const STATUS_PRESENTATION = {
  complete: { icon: "✅", label: "Complete" },
  in_progress: { icon: "🟡", label: "In progress" },
  in_review: { icon: "🧪", label: "In review" },
  blocked: { icon: "⛔", label: "Blocked" },
  planned: { icon: "⚪", label: "Planned" },
  cancelled: { icon: "🚫", label: "Cancelled" },
};

const clean = (value, max = 500) => typeof value === "string"
  ? value.replace(/\r\n?/g, "\n").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, " ").replace(/[ \t]+/g, " ").trim().slice(0, max)
  : "";

function validRepositorySlug(value) {
  return typeof value === "string" && /^[A-Za-z0-9][A-Za-z0-9_.-]*\/[A-Za-z0-9][A-Za-z0-9_.-]*$/.test(value);
}

function validCommitSha(value) {
  return typeof value === "string" && /^[a-f0-9]{7,64}$/i.test(value);
}

export function validateRoadmapDocument(value) {
  if (!value || typeof value !== "object" || !Array.isArray(value.items) || value.items.length < 1 || value.items.length > 20) {
    throw new Error("The Snoozer roadmap document is invalid or contains no tracked milestones.");
  }
  const ids = new Set();
  const items = value.items.map((item) => {
    if (!item || typeof item !== "object") throw new Error("The Snoozer roadmap contains an invalid milestone.");
    const id = clean(item.id, 80);
    const title = clean(item.title, 140);
    const summary = clean(item.summary, 360);
    const status = VALID_STATUSES.has(item.status) ? item.status : null;
    if (!id || !title || !summary || !status || ids.has(id)) {
      throw new Error("The Snoozer roadmap contains a milestone with missing or duplicate fields.");
    }
    ids.add(id);
    let github = null;
    if (item.github !== undefined && item.github !== null) {
      if (!["pull_request", "issue"].includes(item.github.type)
        || !Number.isSafeInteger(item.github.number) || item.github.number < 1) {
        throw new Error("The Snoozer roadmap contains an invalid GitHub reference.");
      }
      github = { type: item.github.type, number: item.github.number };
    }
    const category = ["website", "discord"].includes(item.category) ? item.category : null;
    if (!category) throw new Error("The Snoozer roadmap milestone must belong to the website or Discord category.");
    return { id, category, title, summary, status, github };
  });
  return {
    title: clean(value.title, 180) || "Snoozer product roadmap",
    description: clean(value.description, 400),
    items,
  };
}

export async function fetchRoadmapDocument(fetcher = globalThis.fetch, url = DEFAULT_ROADMAP_URL) {
  if (typeof fetcher !== "function") throw new Error("Roadmap fetching is unavailable.");
  const response = await fetcher(url, {
    headers: { Accept: "application/json" },
    cache: "no-store",
    signal: AbortSignal.timeout(8_000),
  });
  if (!response?.ok) throw new Error("Roadmap source returned HTTP " + String(response?.status ?? "unknown") + ".");
  return validateRoadmapDocument(await response.json());
}

async function fetchGitHubReference(fetcher, repositorySlug, reference) {
  if (!validRepositorySlug(repositorySlug)) throw new Error("The roadmap GitHub repository is not configured safely.");
  const endpoint = reference.type === "pull_request" ? "pulls" : "issues";
  const url = "https://api.github.com/repos/" + repositorySlug + "/" + endpoint + "/" + reference.number;
  const response = await fetcher(url, {
    headers: {
      Accept: "application/vnd.github+json",
      "User-Agent": "Snoozer-Discord-Community-Bot",
      "X-GitHub-Api-Version": "2022-11-28",
    },
    cache: "no-store",
    signal: AbortSignal.timeout(8_000),
  });
  if (!response?.ok) throw new Error("GitHub roadmap reference returned HTTP " + String(response?.status ?? "unknown") + ".");
  return response.json();
}

export async function resolveRoadmapItems(document, fetcher = globalThis.fetch, repositorySlug = "Truwty/snoozer-uk") {
  const roadmap = validateRoadmapDocument(document);
  const items = await Promise.all(roadmap.items.map(async (item) => {
    if (!item.github) return item;
    try {
      const reference = await fetchGitHubReference(fetcher, repositorySlug, item.github);
      let status = item.status;
      if (item.github.type === "pull_request") {
        if (reference.merged === true || reference.merged_at) status = "complete";
        else if (reference.state === "open") status = "in_review";
      } else if (reference.state === "closed") {
        if (reference.state_reason === "completed") status = "complete";
        else if (reference.state_reason === "not_planned") status = "cancelled";
      }
      return { ...item, status };
    } catch {
      // A temporary GitHub outage must not wipe a previously-authored status.
      return item;
    }
  }));
  return { ...roadmap, items };
}

export function buildRoadmapEmbed(document, updatedAt = new Date().toISOString()) {
  const roadmap = validateRoadmapDocument(document);
  const total = roadmap.items.length;
  const complete = roadmap.items.filter((item) => item.status === "complete").length;
  const inProgress = roadmap.items.filter((item) => item.status === "in_progress").length;
  const inReview = roadmap.items.filter((item) => item.status === "in_review").length;
  const blocked = roadmap.items.filter((item) => item.status === "blocked").length;
  const percent = Math.round((complete / total) * 100);
  const filled = Math.round((complete / total) * 12);
  const bar = "█".repeat(filled) + "░".repeat(12 - filled);
  const lines = [
    "**Overall milestone progress**",
    "`" + bar + "` **" + complete + "/" + total + " complete · " + percent + "%**",
    "✅ Complete  ·  🟡 In progress  ·  🧪 In review  ·  ⛔ Blocked  ·  ⚪ Planned",
    "",
  ];
  let previousCategory = "";
  for (const item of roadmap.items) {
    if (item.category !== previousCategory) {
      lines.push(item.category === "website" ? "**🌐 WEBSITE & STUDIO**" : "**💬 DISCORD COMMUNITY**", "");
      previousCategory = item.category;
    }
    const presentation = STATUS_PRESENTATION[item.status];
    lines.push(presentation.icon + " **" + item.title + "** · " + presentation.label);
    lines.push(item.summary);
    if (item.github) {
      const kind = item.github.type === "pull_request" ? "PR" : "Issue";
      const path = item.github.type === "pull_request" ? "pull" : "issues";
      lines.push("[" + kind + " #" + item.github.number + "](https://github.com/Truwty/snoozer-uk/" + path + "/" + item.github.number + ")");
    }
    lines.push("");
  }
  const description = lines.join("\n").trim().slice(0, 4_000);
  return {
    title: clean(roadmap.title, 180),
    description,
    color: blocked > 0 ? 0xd5a33c : 0x438f9b,
    fields: [
      { name: "Website goals", value: String(roadmap.items.filter((item) => item.category === "website").length), inline: true },
      { name: "Discord goals", value: String(roadmap.items.filter((item) => item.category === "discord").length), inline: true },
      { name: "In progress", value: String(inProgress), inline: true },
      { name: "Blocked", value: String(blocked), inline: true },
    ],
    footer: { text: "Snoozer · " + (roadmap.description || "Tracked product milestones") },
    timestamp: updatedAt,
  };
}

async function fetchCommitFromPatch(fetcher, repositorySlug, commitSha) {
  const url = "https://github.com/" + repositorySlug + "/commit/" + commitSha + ".patch";
  const response = await fetcher(url, {
    headers: {
      Accept: "text/plain",
      "User-Agent": "Snoozer-Discord-Community-Bot",
    },
    cache: "no-store",
    signal: AbortSignal.timeout(8_000),
  });
  if (!response?.ok) throw new Error("GitHub commit patch lookup returned HTTP " + String(response?.status ?? "unknown") + ".");
  const patch = await response.text();
  if (typeof patch !== "string" || patch.length < 20 || patch.length > 256_000) {
    throw new Error("GitHub returned an invalid or oversized commit patch.");
  }
  const lines = patch.split(/\r?\n/);
  const subjectIndex = lines.findIndex(line => /^Subject:\s*/i.test(line));
  if (subjectIndex < 0) throw new Error("GitHub commit patch did not contain a Subject header.");
  const subjectParts = [lines[subjectIndex].replace(/^Subject:\s*(?:\[PATCH\]\s*)?/i, "").trim()];
  let index = subjectIndex + 1;
  while (index < lines.length && /^ /.test(lines[index])) {
    subjectParts.push(lines[index].trim());
    index += 1;
  }
  while (index < lines.length && lines[index].trim() !== "") index += 1;
  while (index < lines.length && lines[index].trim() === "") index += 1;
  const bodyLines = [];
  while (index < lines.length && lines[index] !== "---" && !lines[index].startsWith("diff --git ")) {
    bodyLines.push(lines[index]);
    index += 1;
  }
  const subject = clean(subjectParts.join(" "), 180);
  if (subject.length < 4) throw new Error("GitHub commit patch did not contain a usable commit subject.");
  const dateHeader = lines.find(line => /^Date:\s*/i.test(line));
  const committedAt = dateHeader ? new Date(dateHeader.replace(/^Date:\s*/i, "").trim()) : null;
  return {
    subject,
    body: clean(bodyLines.join("\n"), 2_400),
    sha: commitSha.toLowerCase(),
    url: "https://github.com/" + repositorySlug + "/commit/" + commitSha,
    committedAt: committedAt && Number.isFinite(committedAt.getTime()) ? committedAt.toISOString() : new Date().toISOString(),
  };
}

export async function fetchDeploymentDetails(fetcher = globalThis.fetch, repositorySlug, commitSha) {
  if (!validRepositorySlug(repositorySlug) || !validCommitSha(commitSha)) return null;
  let apiFailure = null;
  try {
    const response = await fetcher("https://api.github.com/repos/" + repositorySlug + "/commits/" + commitSha, {
      headers: {
        Accept: "application/vnd.github+json",
        "User-Agent": "Snoozer-Discord-Community-Bot",
        "X-GitHub-Api-Version": "2022-11-28",
      },
      cache: "no-store",
      signal: AbortSignal.timeout(8_000),
    });
    if (response?.ok) {
      const result = await response.json();
      const message = clean(result?.commit?.message, 3_200);
      if (!message) throw new Error("GitHub did not return a commit message for the deployed revision.");
      const [subject, ...bodyLines] = message.split(/\r?\n/);
      return {
        subject: clean(subject, 180),
        body: clean(bodyLines.join("\n"), 2_400),
        sha: commitSha.toLowerCase(),
        url: typeof result?.html_url === "string" && result.html_url.startsWith("https://github.com/")
          ? result.html_url
          : "https://github.com/" + repositorySlug + "/commit/" + commitSha,
        committedAt: result?.commit?.author?.date ?? new Date().toISOString(),
      };
    }
    apiFailure = new Error("GitHub deployment commit lookup returned HTTP " + String(response?.status ?? "unknown") + ".");
  } catch (error) {
    apiFailure = error instanceof Error ? error : new Error("GitHub commit API lookup failed.");
  }

  try {
    return await fetchCommitFromPatch(fetcher, repositorySlug, commitSha);
  } catch (patchError) {
    const detail = patchError instanceof Error ? patchError.message : "unknown patch endpoint failure";
    const apiDetail = apiFailure?.message ?? "unknown GitHub API failure";
    throw new Error("GitHub commit lookup failed (" + apiDetail + "); patch fallback failed (" + detail + ").");
  }
}

export function buildDeploymentEmbed(details) {
  const description = [
    details.body,
    "[View commit](" + details.url + ")",
    "[Website changelog](https://snoozer.uk/help/changelog)",
  ].filter(Boolean).join("\n\n").slice(0, 3_500);
  return {
    title: "Snoozer update · " + clean(details.subject, 150),
    description,
    color: 0x35a79b,
    author: { name: "Snoozer Team" },
    footer: { text: "Automated deployment · " + details.sha.slice(0, 7) },
    timestamp: details.committedAt,
  };
}

export function discordEmbedHash(embed) {
  const stableEmbed = { ...(embed ?? {}) };
  delete stableEmbed.timestamp;
  return createHash("sha256").update(JSON.stringify(stableEmbed)).digest("hex");
}
