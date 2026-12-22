# Demo data: setup wizard (recommended) or manual steps

## Recommended: the in-app wizard

1. In Jira, open **Apps → ImpactTrail Demo Setup** (or the project sidebar item **ImpactTrail Epic Reports → Create demo Epics**).
2. Choose the Jira project, Confluence space, issue type and link type. The wizard shows a dry-run plan first and creates nothing until you confirm.
3. Pick a pack. Available fictional content:
   - **Technical Engineering Pack (T1–T4):** payment-webhook signing, PostgreSQL partitioning, CAN-FD firmware, Envoy mTLS.
   - **Simple starters (S1, S2) and the classic pair (A, B):** USB-C port, brake pad, battery cooling sensor, cabin pressure sensor.
   - **Big-org Epics (C1–C5, E1):** wire-settlement ISO 20022 cutover, zonal E/E and OTA, enterprise RAG gateway, Kafka KRaft migration, cell-based checkout, 800V thermal. These create a real Epic with child tickets plus Confluence test plan and decision pages.
4. Every item the wizard creates carries the label `changelens-demo-seed`. That label is also what allows the AI assistant to run on a free-tier key.

The wizard never overwrites or deletes anything. If demo items already exist it asks before creating another set.

## Manual alternative (two scenarios)

Use an approved empty sandbox project and Confluence space. The reviewer needs Jira browse/edit, create and link permissions, enabled issue linking, and Confluence read access. The preparer also needs page creation and validation assignment rights. Choose a standard non-subtask issue type available in this project. Record the actual site, project key, issue types, link type, space and two root links for judges.

Repeat these steps once per column:

| Field | A | B |
|---|---|---|
| Component | Battery Cooling Sensor | Cabin Pressure Sensor |
| Current Revision | A | B |
| Proposed Revision | B | C |
| Referenced Revision / Approved Revision | A | C |
| Validation assignee | Unassigned | Select an actual sandbox user |

1. In Confluence, **Create → Page** in the approved space. Title it `[Demo A/B] <component> validation plan`. In three plain paragraphs enter `Artifact Type: Test Plan`, `Component: <component>` and `Referenced Revision: <value>`. Replace angle-bracketed placeholders with the column's values. Publish and note the numeric page ID from `/pages/<ID>/` in its normal page URL (use the full page location rather than a short share link).
2. Create and publish `[Demo A/B] <component> revision decision`. Enter four paragraphs: `Artifact Type: Decision`, `Component: <component>`, `Approved Revision: <value>`, `Decision Status: Approved`. Note its ID.
3. In Jira select **Create**, the demo project and a standard issue type. Summary: `[Demo A/B] Update <component> to revision <proposed>`. Enter each of the following on its own description line and replace the example values. Use actual page IDs:

   ```text
   Component: Battery Cooling Sensor
   Current Revision: A
   Proposed Revision: B
   Confluence Page ID: 12345
   Confluence Page ID: 12346
   ```

4. Create a second Jira issue, `[Demo A/B] Validate <component>`, with label `changelens-validation` and assignee from the table. On the root issue choose **Link work item / Link issue**, select an available relationship (prefer **relates to**), choose the validation issue, and confirm the link. Either direction is supported. If linking is disabled, have the sandbox admin enable it before the demo. If unassigned issues are disallowed, Scenario A's owner check cannot be demonstrated until the sandbox permits them.
5. Record the two root issue URLs; open each as the judge user. There is no data-seeding job. Editing a source and rerunning the panel uses its latest readable data.
