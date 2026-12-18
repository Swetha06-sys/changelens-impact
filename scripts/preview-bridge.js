// Local simulation bridge substituted for @forge/bridge ONLY by scripts/preview.js
const base = new URL("./", location.href);
const listeners = new Set();

export function subscribePreviewEvents(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

function emit(payload) {
  for (const fn of listeners) fn(payload);
}

export const view = {
  getContext: async () => ({
    siteUrl: base.origin,
    extension: { issue: { key: "DEMO-1" } },
  }),
};

export const router = {
  open: async (path) => {
    const clean = path.startsWith("/") ? path.slice(1) : path;
    const response = await fetch(
      new URL(`api/inspect?path=${encodeURIComponent(clean)}`, base),
    );
    const data = await response.json();
    if (!response.ok) throw new Error(data.message || "Source unavailable.");
    emit({ type: "inspect", artifact: data });
  },
};

export async function invoke(name, payload = {}) {
  const started = performance.now();
  const response = await fetch(new URL(`api/${name}`, base), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const value = await response.json();
  const elapsedMs = Math.max(1, Math.round(performance.now() - started));
  emit({
    type: "trace",
    action: name,
    ok: response.ok,
    elapsedMs,
    events: value.events || [],
    snapshot: value.snapshot || null,
  });
  if (!response.ok) throw new Error(value.message);
  return value.result;
}
