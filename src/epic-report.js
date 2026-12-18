const { assess } = require("./assessment");
const { adfText, field, validId, validKey, sourcePath } = require("./domain");

const EPIC_CAP = 12;

const EPIC_DEMO_CATALOG = [
  {
    code: "C1",
    prefix: "[CORP-EPIC-01 · Core Payments]",
    badge: "ENTERPRISE FINTECH · 3 FINDINGS · 6 ARTIFACTS",
    enterprise: true,
    title:
      "Global Wire Settlement Cutover to ISO 20022 MX (MT103V2 → ISO20022MX4)",
    pitch:
      "Clearing & Settlement org migrates cross-border high-value payment rails from legacy SWIFT MT103V2 flat text to structured XML ISO20022MX4 (pacs.008). AML latency validation has an owner, but the SWIFT CBPR+ soak test is unassigned, the Recon Test Plan still parses MT103V2 tags, and RFC-412 Settlement Idempotency is still locked on MT103V2.",
    expected:
      "3 Findings (1 Unassigned Validation + Recon Test Plan + RFC-412 ADR) + 1 Aligned Validation + 1 Requirement",
    component: "Cross-Border Wire Settlement Engine",
    currentRev: "MT103V2",
    proposedRev: "ISO20022MX4",
    planRev: "MT103V2",
    decisionRev: "MT103V2",
    epicSummary:
      "Migrate Cross-Border Wire Settlement Rails from SWIFT MT103V2 to ISO20022MX4 (pacs.008)",
    epicNotes: [
      "Enterprise Program Scope — Coordinates Core Ledger, Sanctions Screening, Clearinghouse Gateway, and Treasury Reconciliation across 14 currencies.",
      "Regulatory Cutover Gate — Zero message truncation on structured remittance fields and full pacs.008 / pacs.002 schema parity under ISO20022MX4.",
    ],
    requirements: [
      {
        summary:
          "Implement pacs.008.001.08 XML schema validation & structured party-address mapping (ISO20022MX4)",
        notes: [
          "Workstream — Core Payment Ingestion: preserve full 140-char structured creditor/debtor postal elements.",
        ],
      },
    ],
    validations: [
      {
        summary:
          "Execute 72-hour SWIFT CBPR+ clearinghouse simulator settlement & pacs.002 NACK replay test",
        notes: [
          "Clearinghouse QA — Requires end-to-end sign-off before production routing table switch.",
        ],
        assignToActor: false,
      },
      {
        summary:
          "Verify sanctions & AML screening pipeline p99 latency < 12ms on 64KB ISO20022MX4 XML payloads",
        notes: [
          "Compliance Performance — Assigned to financial-crimes engineering lead.",
        ],
        assignToActor: true,
      },
    ],
    planTitle:
      "Treasury Nostro Reconciliation & Dead-Letter Replay Master Test Plan",
    planNotes: [
      "Enterprise QA Suite — Validates end-of-day camt.053 reconciliation, duplicate UETR detection, and poison-pill quarantine.",
      "Audit Gap — Test assertions still validate legacy MT103V2 :20: and :32A: block parsers instead of ISO20022MX4 XPath rules.",
    ],
    decisionTitle:
      "RFC-412 Ledger Idempotency Key Derivation & Settlement Finality Architecture",
    decisionNotes: [
      "Architecture Review Board — Previously standardized idempotency hashes on 16-char MT103V2 Sender Reference fields; requires superseding for 36-char UUIDv4 UETR in ISO20022MX4.",
    ],
  },
  {
    code: "C2",
    prefix: "[CORP-EPIC-02 · Vehicle Zonal E/E]",
    badge: "OEM AUTOMOTIVE PLATFORM · 3 FINDINGS · 6 ARTIFACTS",
    enterprise: true,
    title:
      "Next-Gen Zonal E/E 10Gbps Backbone & UNECE R156 OTA Gateway (ZONALGEN1 → ZONALGEN2)",
    pitch:
      "Vehicle Platform Engineering consolidates 42 legacy domain ECUs onto a 10BASE-T1S/Multi-Gigabit Automotive Ethernet Zonal Architecture (ZONALGEN2). MACsec security validation is assigned, but A/B OTA power-loss rollback testing has no owner, the Full-Vehicle HIL Test Plan is still on ZONALGEN1, and the Sleep-Current ARB Decision still locks ZONALGEN1 budgets.",
    expected:
      "3 Findings (Missing OTA Validation Owner + HIL Test Plan + Wake/Sleep ARB) + 1 Aligned Validation + 1 Requirement",
    component: "Zonal E/E Ethernet & OTA Gateway",
    currentRev: "ZONALGEN1",
    proposedRev: "ZONALGEN2",
    planRev: "ZONALGEN1",
    decisionRev: "ZONALGEN1",
    epicSummary:
      "Transition Vehicle Platform to ZONALGEN2 Ethernet Backbone & Dual-Bank UNECE R156 OTA",
    epicNotes: [
      "Program Target — MY28 Global EV Platform across Central Compute, Front-Left, Front-Right, and Rear Zonal Controllers.",
      "Homologation Gate — Must satisfy UNECE R156 SUMS audit trail and IEEE 802.1Qbv deterministic TSN latency bounds.",
    ],
    requirements: [
      {
        summary:
          "Configure SOME/IP service discovery & IEEE 802.1Qbv TSN time-aware shaper schedules (ZONALGEN2)",
        notes: [
          "Network Architecture — Guarantees < 2ms bounded jitter for chassis/braking control frames over zonal trunk.",
        ],
      },
    ],
    validations: [
      {
        summary:
          "Run dual-bank A/B OTA flash interruption & 12V brownout atomic rollback campaign on Zonal ECUs",
        notes: [
          "Vehicle Integration Bench — Simulates battery disconnect at 85% delta-image commit.",
        ],
        assignToActor: false,
      },
      {
        summary:
          "Validate IEEE 802.1AE MACsec hardware key-exchange & line-rate encryption on 10Gbps zonal trunk",
        notes: [
          "Cybersecurity V&V — Assigned to vehicle hardware-security lead.",
        ],
        assignToActor: true,
      },
    ],
    planTitle:
      "Full-Vehicle Integration Bench (FVIB) UDS Diagnostics & Zonal Routing Test Plan",
    planNotes: [
      "HIL / FVIB Scope — Automated UDS 0x2E/0x31/0x34 diagnostic flash and gateway routing verification.",
      "Audit Gap — Stimulus scripts still address legacy ZONALGEN1 CAN-gateway node IDs.",
    ],
    decisionTitle:
      "ARB-089 Zonal Controller Partial-Networking Wakeup & Key-Off Quiescent Current (< 2.5mA)",
    decisionNotes: [
      "Platform ARB — Approved quiescent power budget under ZONALGEN1 PHY hardware prior to adding always-on OTA wake transceiver.",
    ],
  },
  {
    code: "C3",
    prefix: "[CORP-EPIC-03 · Enterprise AI / RAG]",
    badge: "AI PLATFORM & SECURITY · 2 FINDINGS · 5 ARTIFACTS",
    enterprise: true,
    title:
      "Multi-Tenant Enterprise RAG Gateway — ACL Enforcement & PII Guardrails (RAGPIPEV2 → RAGPIPEV3)",
    pitch:
      "Central AI Platform team upgrades internal enterprise search/RAG infrastructure from RAGPIPEV2 to RAGPIPEV3 (late-binding document ACL verification + inline PII/secret redaction). Zero-retention Security ADR is already approved on RAGPIPEV3, but red-team cross-tenant leakage testing is unassigned and the Evaluation Test Plan still benchmarks RAGPIPEV2.",
    expected:
      "2 Findings (Unassigned Red-Team Validation + Outdated Eval Plan) + 1 Security ADR Aligned + 1 Requirement",
    component: "Enterprise Multi-Tenant RAG Gateway",
    currentRev: "RAGPIPEV2",
    proposedRev: "RAGPIPEV3",
    planRev: "RAGPIPEV2",
    decisionRev: "RAGPIPEV3",
    epicSummary:
      "Upgrade Enterprise RAG Gateway to RAGPIPEV3 Late-Binding ACLs & Inline PII Redaction",
    epicNotes: [
      "Org Scope — Serves 65,000 employees indexing Jira, Confluence, and engineering runbooks with strict per-user permission trimming.",
    ],
    requirements: [
      {
        summary:
          "Enforce real-time caller ACL re-verification on top-k vector chunks prior to prompt assembly (RAGPIPEV3)",
        notes: [
          "Trust & Safety — Eliminates stale permission cache windows when source document restrictions tighten.",
        ],
      },
    ],
    validations: [
      {
        summary:
          "Execute adversarial indirect prompt-injection & cross-tenant ACL bypass red-team campaign",
        notes: [
          "AppSec Red Team — Must pass 500 synthetic restricted-document probe cases with 0 leaks.",
        ],
        assignToActor: false,
      },
    ],
    planTitle:
      "AI Platform Retrieval Precision, Latency & Permission-Boundary Evaluation Plan",
    planNotes: [
      "Evaluation Harness — Runs nightly regression against synthetic permission matrices.",
      "Audit Gap — Harness fixture assertions still reference RAGPIPEV2 pre-chunking ACL tags.",
    ],
    decisionTitle:
      "SEC-ADR-319 Zero-Retention Model Egress & Synchronous PII/Secret Redaction Standard",
    decisionNotes: [
      "CISO Architecture Sign-off — Approved RAGPIPEV3 redaction pipeline and zero-training contractual boundary.",
    ],
  },
  {
    code: "C4",
    prefix: "[CORP-EPIC-04 · Event Backbone]",
    badge: "CLOUD DATA INFRA · 1 FINDING · 5 ARTIFACTS",
    enterprise: true,
    title:
      "Kafka Fleet KRaft Migration & S3 Tiered Storage Rollout (KAFKAV36 → KAFKAV39)",
    pitch:
      "Core Data Infrastructure org migrates a 4.5M events/sec Kafka backbone from ZooKeeper-based KAFKAV36 to KRaft quorum + S3 tiered storage KAFKAV39. SRE backpressure validation is assigned and the Chaos Test Plan matches KAFKAV39, but INFRA-ADR-177 Quorum Sizing still locks ZooKeeper KAFKAV36 topology rules.",
    expected:
      "1 Finding (Prior Quorum ADR on KAFKAV36) + 2 Checks Aligned (Chaos Test Plan + SRE Owner) + 1 Requirement",
    component: "Streaming Event Backbone Cluster",
    currentRev: "KAFKAV36",
    proposedRev: "KAFKAV39",
    planRev: "KAFKAV39",
    decisionRev: "KAFKAV36",
    epicSummary:
      "Migrate Streaming Event Backbone from ZooKeeper KAFKAV36 to KRaft & Tiered Storage KAFKAV39",
    epicNotes: [
      "Infrastructure Footprint — 18 production clusters, 1.4 PB daily ingress across Order, Telemetry, and Billing domains.",
    ],
    requirements: [
      {
        summary:
          "Cut over broker metadata plane to dedicated KRaft controller quorum & enable S3 remote log segments (KAFKAV39)",
        notes: [
          "Storage Efficiency — Reduces local NVMe footprint by 68% while isolating historical replay reads.",
        ],
      },
    ],
    validations: [
      {
        summary:
          "Benchmark 48-hour consumer replay from S3 tiered segments without impacting live producer p99 latency",
        notes: [
          "Staff SRE Benchmark — Assigned to streaming reliability lead.",
        ],
        assignToActor: true,
      },
    ],
    planTitle:
      "KRaft Controller Failover, Partition Rebalance & S3 Throttling Chaos Test Plan",
    planNotes: [
      "Chaos Suite — Validated and updated for KAFKAV39 KRaft quorum election and S3 503 retry budgets.",
    ],
    decisionTitle:
      "INFRA-ADR-177 Multi-AZ Broker Rack-Awareness & ZooKeeper Ensemble Quorum Sizing",
    decisionNotes: [
      "Prior Infra Standard — Mandated 5-node ZooKeeper ensembles and session timeouts under KAFKAV36; needs superseding for KRaft voters.",
    ],
  },
  {
    code: "C5",
    prefix: "[CORP-EPIC-05 · Cellular SRE]",
    badge: "PRODUCTION-READY BASELINE · 0 FINDINGS · 5 ARTIFACTS",
    enterprise: true,
    title:
      "Hyperscale Cell-Based Checkout Isolation & Sub-5s Regional Evacuation (CELLARCH2 → CELLARCH3)",
    pitch:
      "Principal SRE & Commerce Architecture org rolls out blast-radius-isolated cell routing (CELLARCH3) across 3 global regions. Child requirements, assigned GameDay chaos owner, Confluence evacuation test plan, and ARB-302 Cellular Routing Spec are 100% aligned.",
    expected:
      "0 Findings ('No potential issues found in the supported sources checked') · All Checks Aligned",
    component: "Global Cell-Based Checkout Router",
    currentRev: "CELLARCH2",
    proposedRev: "CELLARCH3",
    planRev: "CELLARCH3",
    decisionRev: "CELLARCH3",
    epicSummary:
      "Deploy Cell-Based Blast-Radius Isolation & Sub-5s Regional Evacuation (CELLARCH2 → CELLARCH3)",
    epicNotes: [
      "Availability Target — 99.995% checkout availability; caps single-cell poison-pill blast radius to < 2% of traffic.",
    ],
    requirements: [
      {
        summary:
          "Implement deterministic tenant-to-cell shuffle sharding & automated BGP/Anycast cell drain (CELLARCH3)",
        notes: [
          "Traffic Engineering — Drains unhealthy cells in < 4.2 seconds.",
        ],
      },
    ],
    validations: [
      {
        summary:
          "Execute live production-shadow Cell-04 blackhole & regional evacuation GameDay drill (CELLARCH3)",
        notes: ["Principal SRE Sign-off — Assigned and verified ready."],
        assignToActor: true,
      },
    ],
    planTitle:
      "Global Cell Evacuation, Shuffle-Shard Isolation & Quorum GameDay Test Plan",
    planNotes: [
      "GameDay Playbook — Updated for CELLARCH3 shuffle-sharded cell boundaries.",
    ],
    decisionTitle:
      "ARB-302 Cellular Blast-Radius Containment & Stateless Edge Routing Architecture",
    decisionNotes: [
      "Architecture Review Board — Approved CELLARCH3 cell sizing and zero-cross-cell dependency rules.",
    ],
  },
  {
    code: "E1",
    prefix: "[Epic · EV Fast-Charge]",
    badge: "AUTOMOTIVE · 3 FINDINGS",
    enterprise: false,
    title:
      "EV 800V Fast-Charge Thermal Management v2.0 (THERMALV1 → THERMALV2)",
    pitch:
      "Upgrading 800V DC fast-charge thermal control to THERMALV2; cold-soak HIL validation is unassigned, and both the Bench Test Plan and Coolant Pump ADR remain on THERMALV1.",
    expected: "3 Findings + 1 Child Requirement",
    component: "800V Fast-Charge Thermal Controller",
    currentRev: "THERMALV1",
    proposedRev: "THERMALV2",
    planRev: "THERMALV1",
    decisionRev: "THERMALV1",
    epicSummary:
      "Deliver 800V DC Fast-Charge Thermal Management v2.0 (THERMALV1 → THERMALV2)",
    epicNotes: [
      "Program Scope — Coordinates coolant valve firmware and cold-weather battery preconditioning.",
    ],
    requirements: [
      {
        summary:
          "Specify 800V DC fast-charge chiller flow-rate curve (THERMALV2)",
        notes: ["Defines target battery inlet coolant delta-T."],
      },
    ],
    validations: [
      {
        summary:
          "Execute -20C cold-soak 350kW fast-charge thermal bench validation",
        notes: ["Thermal chamber HIL test."],
        assignToActor: false,
      },
    ],
    planTitle: "800V Fast-Charge Thermal Chamber & HIL Validation Plan",
    planNotes: ["Thresholds still reference THERMALV1 pump curves."],
    decisionTitle: "ADR-108 Coolant Pump PWM Duty-Cycle Specification",
    decisionNotes: ["Approved under THERMALV1."],
  },
];

async function buildEpicReport(api, requestedProjectId) {
  const projects = await api.projects();
  const chosen =
    projects.find((p) => p.id === requestedProjectId) || projects[0] || null;
  const spaces = await api.spaces();

  if (!chosen || !validId(chosen.id)) {
    return {
      projects,
      spaces,
      selectedProject: null,
      epics: [],
      excludedEpics: 0,
      epicCap: EPIC_CAP,
      summary: {
        totalEpics: 0,
        epicsWithFindings: 0,
        epicsPartial: 0,
        epicsAligned: 0,
        totalFindings: 0,
        totalArtifactsScanned: 0,
      },
      catalog: EPIC_DEMO_CATALOG,
      analyzedAt: new Date().toISOString(),
    };
  }

  const opts = await api.options(chosen.id);
  const hasNativeEpic = opts.types.some(
    (t) => t.hierarchyLevel === 1 || /^epic$/i.test(t.name),
  );
  const rawEpics = await api.projectEpics(chosen.id, hasNativeEpic);
  const excludedEpics = Math.max(0, rawEpics.length - EPIC_CAP);
  const bounded = rawEpics.slice(0, EPIC_CAP);

  const queue = [...bounded];
  const epicRows = [];

  async function worker() {
    while (queue.length) {
      const ep = queue.shift();
      if (!ep || !validId(ep.id)) continue;
      const [assessment, fullIssue] = await Promise.all([
        assess(api, ep.id),
        api.issue(ep.id),
      ]);
      const descText = adfText(fullIssue?.fields?.description) || "";
      const component = field(descText, "component") || "";
      const currentRev = (
        field(descText, "current revision") || ""
      ).toUpperCase();
      const proposedRev = (
        field(descText, "proposed revision") || ""
      ).toUpperCase();

      const findings = assessment.checks.filter((c) => c.status === "finding");
      const aligned = assessment.checks.filter((c) => c.status === "passed");
      const unresolved =
        assessment.checks.filter((c) => c.status === "unable_to_verify")
          .length + assessment.gaps.length;
      const partial =
        unresolved +
          assessment.counts.excluded +
          assessment.counts.unsupported >
        0;

      const readinessState =
        findings.length > 0
          ? "needs_review"
          : partial || aligned.length === 0
            ? "partial"
            : "aligned";

      epicRows.push({
        id: ep.id,
        key: ep.key,
        summary: ep.summary,
        issueType: ep.issueType || "Epic",
        path: sourcePath("jira", ep.key),
        component: component
          ? component.replace(/\b\w/g, (m) => m.toUpperCase())
          : "Unspecified component",
        currentRev,
        proposedRev,
        readinessState,
        findingsCount: findings.length,
        alignedCount: aligned.length,
        unresolvedCount: unresolved,
        jiraCount: assessment.counts.jira,
        pageCount: assessment.counts.page,
        assessment,
      });
    }
  }

  await Promise.all([worker(), worker(), worker()]);

  const order = { needs_review: 0, partial: 1, aligned: 2 };
  epicRows.sort(
    (a, b) =>
      order[a.readinessState] - order[b.readinessState] ||
      b.findingsCount - a.findingsCount ||
      a.key.localeCompare(b.key),
  );

  const summary = {
    totalEpics: epicRows.length,
    epicsWithFindings: epicRows.filter((e) => e.findingsCount > 0).length,
    epicsPartial: epicRows.filter(
      (e) => e.findingsCount === 0 && e.readinessState === "partial",
    ).length,
    epicsAligned: epicRows.filter((e) => e.readinessState === "aligned").length,
    totalFindings: epicRows.reduce((acc, e) => acc + e.findingsCount, 0),
    totalArtifactsScanned: epicRows.reduce(
      (acc, e) => acc + e.jiraCount + e.pageCount,
      0,
    ),
  };

  return {
    projects,
    spaces,
    selectedProject: chosen,
    hasNativeEpic,
    types: opts.types,
    links: opts.links,
    epics: epicRows,
    excludedEpics,
    epicCap: EPIC_CAP,
    summary,
    catalog: EPIC_DEMO_CATALOG,
    analyzedAt: new Date().toISOString(),
  };
}

async function seedDemoEpics(api, actor, p) {
  if (p.confirm !== true || !validId(p.projectId) || !validId(p.spaceId)) {
    throw new Error(
      "Select a valid Jira project and Confluence space, then confirm Epic creation.",
    );
  }

  const requested =
    Array.isArray(p.epicCodes) && p.epicCodes.length > 0
      ? p.epicCodes
      : ["C1", "C2", "C3", "C4", "C5"];
  const specs = EPIC_DEMO_CATALOG.filter((e) => requested.includes(e.code));
  if (!specs.length) {
    throw new Error("Select at least one Epic scenario to create.");
  }

  const [projects, spaces, opts] = await Promise.all([
    api.projects(),
    api.spaces(),
    api.options(p.projectId),
  ]);
  if (
    !projects.some((pr) => pr.id === p.projectId) ||
    !spaces.some((sp) => sp.id === p.spaceId)
  ) {
    throw new Error(
      "Selected Jira project or Confluence space is unavailable.",
    );
  }

  const nativeEpicType = opts.types.find(
    (t) => t.hierarchyLevel === 1 || /^epic$/i.test(t.name),
  );
  const standardTypes = opts.types.filter((t) => (t.hierarchyLevel ?? 0) === 0);
  const childType =
    standardTypes.find((t) => /task|story|change|request/i.test(t.name)) ||
    standardTypes[0] ||
    opts.types[0];
  const epicType = nativeEpicType || childType;
  const linkType =
    opts.links.find((l) => /relat/i.test(l.name)) || opts.links[0];

  if (!epicType || !childType || !linkType) {
    throw new Error(
      "Project must have at least one creatable issue type and issue link type.",
    );
  }

  const created = [];
  const createdEpics = [];
  const stamp = new Date().toISOString().slice(0, 19).replace("T", " ");

  try {
    for (const spec of specs) {
      const planPage = await api.createPage(
        p.spaceId,
        `${spec.prefix} ${spec.planTitle} (${stamp})`,
        [
          "Artifact Type: Test Plan",
          `Component: ${spec.component}`,
          `Referenced Revision: ${spec.planRev}`,
          ...(spec.planNotes || []),
        ],
      );
      const planId = String(planPage?.id || "");
      if (!validId(planId))
        throw new Error("Confluence did not return a valid test-plan page ID.");
      created.push({
        epic: spec.code,
        kind: "Confluence Test Plan",
        label: `Page ${planId}: ${spec.planTitle}`,
        path: sourcePath("page", planId),
      });

      const decisionPage = await api.createPage(
        p.spaceId,
        `${spec.prefix} ${spec.decisionTitle} (${stamp})`,
        [
          "Artifact Type: Decision",
          `Component: ${spec.component}`,
          `Approved Revision: ${spec.decisionRev}`,
          "Decision Status: Approved",
          ...(spec.decisionNotes || []),
        ],
      );
      const decisionId = String(decisionPage?.id || "");
      if (!validId(decisionId))
        throw new Error("Confluence did not return a valid decision page ID.");
      created.push({
        epic: spec.code,
        kind: "Confluence ADR",
        label: `Page ${decisionId}: ${spec.decisionTitle}`,
        path: sourcePath("page", decisionId),
      });

      const epicIssue = await api.createSeedIssue({
        project: p.projectId,
        type: epicType.id,
        summary: `${spec.prefix} ${spec.epicSummary}`,
        lines: [
          `Component: ${spec.component}`,
          `Current Revision: ${spec.currentRev}`,
          `Proposed Revision: ${spec.proposedRev}`,
          `Confluence Page ID: ${planId}`,
          `Confluence Page ID: ${decisionId}`,
          ...(spec.epicNotes || []),
        ],
        labels: ["changelens-demo-seed", "changelens-epic"],
        assigneeId: actor,
      });
      if (!validId(epicIssue?.id) || !validKey(epicIssue.key)) {
        throw new Error("Jira did not return a valid Epic issue.");
      }
      created.push({
        epic: spec.code,
        kind: nativeEpicType ? "Jira Epic" : "Program Epic Work Item",
        label: `${epicIssue.key}: ${spec.epicSummary}`,
        path: sourcePath("jira", epicIssue.key),
      });

      for (const req of spec.requirements || []) {
        const reqIssue = await api.createSeedIssue({
          project: p.projectId,
          type: childType.id,
          parentId: nativeEpicType ? epicIssue.id : undefined,
          summary: `${spec.prefix} ${req.summary}`,
          lines: [`Component: ${spec.component}`, ...(req.notes || [])],
          labels: ["changelens-demo-seed", "changelens-requirement"],
          assigneeId: actor,
        });
        if (validId(reqIssue?.id) && validKey(reqIssue.key)) {
          await api.link(epicIssue.id, reqIssue.id, linkType.id);
          created.push({
            epic: spec.code,
            kind: "Child Requirement Ticket",
            label: `${reqIssue.key}: ${req.summary}`,
            path: sourcePath("jira", reqIssue.key),
          });
        }
      }

      for (const val of spec.validations || []) {
        const valIssue = await api.createSeedIssue({
          project: p.projectId,
          type: childType.id,
          parentId: nativeEpicType ? epicIssue.id : undefined,
          summary: `${spec.prefix} ${val.summary}`,
          lines: [
            `Validation task for ${spec.component} (Proposed Revision ${spec.proposedRev}).`,
            ...(val.notes || []),
          ],
          labels: ["changelens-demo-seed", "changelens-validation"],
          assigneeId: val.assignToActor ? actor : null,
        });
        if (!validId(valIssue?.id) || !validKey(valIssue.key)) {
          throw new Error(
            "Jira did not return a valid child validation ticket.",
          );
        }
        await api.link(epicIssue.id, valIssue.id, linkType.id);
        created.push({
          epic: spec.code,
          kind: "Child Validation Ticket",
          label: `${valIssue.key}: ${val.summary}`,
          path: sourcePath("jira", valIssue.key),
        });
      }

      createdEpics.push({
        code: spec.code,
        key: epicIssue.key,
        title: spec.title,
        expected: spec.expected,
        path: sourcePath("jira", epicIssue.key),
      });
    }

    return {
      ok: true,
      usedNativeEpicType: Boolean(nativeEpicType),
      epicTypeName: epicType.name,
      created,
      epics: createdEpics,
    };
  } catch (error) {
    return {
      ok: false,
      usedNativeEpicType: Boolean(nativeEpicType),
      epicTypeName: epicType.name,
      created,
      epics: createdEpics,
      repair: `Partial failure after creating ${created.length} item(s): ${error.message || "Check permissions and retry."}`,
    };
  }
}

module.exports = {
  EPIC_DEMO_CATALOG,
  buildEpicReport,
  seedDemoEpics,
};
