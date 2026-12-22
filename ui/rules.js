// Human-readable wording for the deterministic rules, shared by every ImpactTrail page.
export const RULE_META = {
  VALIDATION_OWNER_MISSING: {
    title: "Validation owner missing",
    badge: "OWNERSHIP GAP",
    category: "Jira Validation",
    why: "This change is linked to a Jira validation task (labeled changelens-validation), which means testing is required — but nobody is assigned to run it. Without a clear owner, validation work is easily forgotten before release.",
    howToResolve:
      "Open the linked validation issue and assign an owner, or click 'Create follow-up' to draft a tracked coordination task.",
  },
  TEST_REVISION_MISMATCH: {
    title: "Test plan revision differs",
    badge: "REVISION DRIFT",
    category: "Confluence Test Plan",
    why: "Your Jira change proposes a new revision, but the linked Confluence Test Plan still references an older revision for the exact same component. Running an outdated test plan can miss new specs or tolerances.",
    howToResolve:
      "Update the Confluence Test Plan to cover the new revision (or create a follow-up task for the validation engineer), then click Re-analyze.",
  },
  DECISION_REVIEW: {
    title: "Decision needs review",
    badge: "PRIOR DECISION",
    category: "Confluence Decision",
    why: "An approved Confluence Decision page for this component explicitly locked in a different revision. Before moving forward, the team should confirm whether that earlier decision should be superseded.",
    howToResolve:
      "Review the prior Confluence Decision with the tech lead — either supersede it for the new revision or create a follow-up review task.",
  },
  ARTIFACT_ROLE: {
    title: "Artifact role check",
    badge: "CONTEXT",
    category: "Linked Source",
    why: "Linked item provides general context or is missing a recognized ImpactTrail role marker.",
    howToResolve:
      "Add a supported role marker if automated checking is desired.",
  },
};
