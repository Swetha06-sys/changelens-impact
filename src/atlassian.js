import api, { route } from "@forge/api";

function escapeXml(str) {
  return String(str)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

async function decode(response, json = true) {
  if (!response.ok)
    throw Object.assign(new Error("Atlassian request failed."), {
      status: response.status,
    });
  return json ? response.json() : undefined;
}
const jira = async (path) => decode(await api.asUser().requestJira(path));
async function post(path, body, json) {
  const response = await api.asUser().requestJira(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  return decode(response, json);
}
export const adapter = {
  issue: (id) =>
    jira(
      route`/rest/api/3/issue/${id}?fields=summary,description,project,issuetype,labels,assignee,issuelinks`,
    ),
  page: async (id) =>
    decode(
      await api
        .asUser()
        .requestConfluence(
          route`/wiki/api/v2/pages/${id}?body-format=atlas_doc_format`,
        ),
    ),
  async epicChildren(epicId) {
    const res = await post(
      route`/rest/api/3/search/jql`,
      { jql: `parent = ${epicId}`, fields: ["summary"], maxResults: 25 },
      true,
    );
    return (res.issues ?? []).map((it) => String(it.id));
  },
  async projectEpics(project, hasNativeEpic = false) {
    const primaryJql = hasNativeEpic
      ? `project = ${project} AND (issuetype = Epic OR labels = "changelens-epic") ORDER BY created DESC`
      : `project = ${project} AND labels = "changelens-epic" ORDER BY created DESC`;
    let res;
    try {
      res = await post(
        route`/rest/api/3/search/jql`,
        {
          jql: primaryJql,
          fields: ["summary", "issuetype"],
          maxResults: 20,
        },
        true,
      );
    } catch {
      res = await post(
        route`/rest/api/3/search/jql`,
        {
          jql: `project = ${project} AND labels = "changelens-epic" ORDER BY created DESC`,
          fields: ["summary", "issuetype"],
          maxResults: 20,
        },
        true,
      );
    }
    return (res.issues ?? []).map((it) => ({
      id: String(it.id),
      key: it.key,
      summary: it.fields?.summary ?? it.key,
      issueType: it.fields?.issuetype?.name ?? "Epic",
    }));
  },
  async projects() {
    const res = await jira(route`/rest/api/3/project/search?maxResults=50`);
    return (res.values ?? []).map((p) => ({
      id: String(p.id),
      key: p.key,
      name: p.name,
    }));
  },
  async spaces() {
    const res = await decode(
      await api
        .asUser()
        .requestConfluence(route`/wiki/api/v2/spaces?status=current&limit=50`),
    );
    return (res.results ?? []).map((s) => ({
      id: String(s.id),
      key: s.key,
      name: s.name,
      type: s.type,
    }));
  },
  async existingSeeds(project) {
    const jql = `project = ${project} AND labels = "changelens-demo-seed"`;
    const res = await post(
      route`/rest/api/3/search/jql`,
      { jql, fields: ["summary"], maxResults: 20 },
      true,
    );
    return (res.issues ?? []).map((it) => ({
      id: String(it.id),
      key: it.key,
      summary: it.fields?.summary ?? it.key,
    }));
  },
  async createPage(spaceId, title, lines) {
    const html = lines.map((l) => `<p>${escapeXml(l)}</p>`).join("");
    const response = await api
      .asUser()
      .requestConfluence(route`/wiki/api/v2/pages`, {
        method: "POST",
        headers: {
          Accept: "application/json",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          spaceId,
          status: "current",
          title,
          body: { representation: "storage", value: html },
        }),
      });
    return decode(response, true);
  },
  async createSeedIssue({
    project,
    type,
    parentId,
    summary,
    lines,
    labels,
    assigneeId,
  }) {
    const content = lines.map((line) => ({
      type: "paragraph",
      content: line ? [{ type: "text", text: line }] : [],
    }));
    const baseFields = {
      project: { id: project },
      issuetype: { id: type },
      summary,
      labels,
      description: { version: 1, type: "doc", content },
    };
    let created;
    if (parentId) {
      try {
        created = await post(
          route`/rest/api/3/issue`,
          { fields: { ...baseFields, parent: { id: parentId } } },
          true,
        );
      } catch {
        created = await post(
          route`/rest/api/3/issue`,
          { fields: baseFields },
          true,
        );
      }
    } else {
      created = await post(
        route`/rest/api/3/issue`,
        { fields: baseFields },
        true,
      );
    }
    if (assigneeId && created?.id) {
      await api
        .asUser()
        .requestJira(route`/rest/api/3/issue/${created.id}/assignee`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ accountId: assigneeId }),
        });
    }
    return created;
  },
  async options(project) {
    const permissions = await jira(
      route`/rest/api/3/mypermissions?projectId=${project}&permissions=CREATE_ISSUES,LINK_ISSUES`,
    );
    if (
      !permissions.permissions?.CREATE_ISSUES?.havePermission ||
      !permissions.permissions?.LINK_ISSUES?.havePermission
    )
      throw new Error(
        "Create and link permissions are required in this project.",
      );
    const links = await jira(route`/rest/api/3/issueLinkType`);
    const types = [];
    let start = 0;
    while (true) {
      const page = await jira(
        route`/rest/api/3/issue/createmeta/${project}/issuetypes?startAt=${start}&maxResults=50`,
      );
      const list = page.issueTypes ?? page.values;
      if (!Array.isArray(list))
        throw new Error("Could not verify available issue types.");
      types.push(
        ...list
          .filter((t) => !t.subtask)
          .map((t) => ({
            id: String(t.id),
            name: t.name,
            hierarchyLevel: t.hierarchyLevel ?? 0,
          })),
      );
      start += list.length;
      if (typeof page.total !== "number" || start >= page.total || !list.length)
        break;
      if (start >= 500)
        throw new Error(
          "Project issue type list exceeded the supported bound.",
        );
    }
    return {
      types,
      links: links.issueLinkTypes.map((t) => ({
        id: t.id,
        name: t.name,
        outward: t.outward,
      })),
    };
  },
  create(project, type, summary, description) {
    const content = description.split(/\r?\n/).map((line) => ({
      type: "paragraph",
      content: line ? [{ type: "text", text: line }] : [],
    }));
    return post(
      route`/rest/api/3/issue`,
      {
        fields: {
          project: { id: project },
          issuetype: { id: type },
          summary,
          description: { version: 1, type: "doc", content },
        },
      },
      true,
    );
  },
  link(root, child, type) {
    return post(
      route`/rest/api/3/issueLink`,
      {
        type: { id: type },
        inwardIssue: { id: root },
        outwardIssue: { id: child },
      },
      false,
    );
  },
};
