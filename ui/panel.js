import React, { useEffect, useState } from "react";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import { view } from "@forge/bridge";
import { ChangeLensPanel } from "./ChangeLensPanel.jsx";
import { DemoSeeder } from "./DemoSeeder.jsx";
import { EpicReportPage } from "./EpicReportPage.jsx";

function RootEntry() {
  const [mode, setMode] = useState("panel");
  const [siteOrigin, setSiteOrigin] = useState("");
  const [projectId, setProjectId] = useState("");

  useEffect(() => {
    let active = true;
    view
      .getContext()
      .then((c) => {
        if (!active) return;
        if (c?.siteUrl) setSiteOrigin(new URL(c.siteUrl).origin);
        if (c?.extension?.project?.id != null) {
          setProjectId(String(c.extension.project.id));
        }
        if (
          c?.moduleKey === "changelens-epic-report" ||
          c?.extension?.type === "jira:projectPage"
        ) {
          setMode("epicReport");
        } else if (
          c?.moduleKey === "changelens-setup" ||
          c?.extension?.type === "jira:globalPage"
        ) {
          setMode("seeder");
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  if (mode === "epicReport") {
    return React.createElement(EpicReportPage, {
      siteOrigin,
      initialProjectId: projectId,
      onOpenSetup: () => setMode("seeder"),
    });
  }
  if (mode === "seeder") {
    return React.createElement(DemoSeeder, {
      siteOrigin,
      onOpenEpicReport: () => setMode("epicReport"),
    });
  }
  return React.createElement(ChangeLensPanel);
}

const container = document.getElementById("root");
if (container) {
  const root = createRoot(container);
  flushSync(() => {
    root.render(React.createElement(RootEntry));
  });
}
