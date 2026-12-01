import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { fileURLToPath } from "node:url";
import {
  prepareApprovedBaseline,
  validateRuntimeContext,
  boundedRuntimeJson,
} from "./site-monitor-runtime.mjs";
import { fingerprint } from "./site-integrity-monitor.mjs";
import {
  prepareTrialGate,
  trialAdmission,
  createTrialPreflight,
  createTrialObservation,
} from "./site-monitor-trial.mjs";
const audit = JSON.parse(
  readFileSync(new URL("../../../docs/acceptance/monitoring/executor-audit.json", import.meta.url)),
);
const source = "d".repeat(40),
  started = "2026-10-11T15:00:00Z",
  now = Date.parse(started) + 300000;
const recovery = () => ({
  schemaVersion: 1,
  status: "OWNER_APPROVED_CLOSED_GATE_RECOVERY",
  owner: "Xpotato1024",
  baselineSha256: audit.baselineSha256,
  auditSha256: fingerprint(audit),
  closedRuns: [],
});
const gate = () => ({
  schemaVersion: 3,
  status: "ACTIVE",
  owner: "Xpotato1024",
  sourceSha: source,
  baselineSha256: audit.baselineSha256,
  actionsEmailConfirmed: true,
  slackConfirmed: true,
  checkpoint: audit.records[1].checkpoint,
  transition: {
    status: "OWNER_APPROVED_EXECUTOR_TRANSITION",
    auditSha256: fingerprint(audit),
    effectiveAt: started,
  },
  recoverySha256: fingerprint(recovery()),
  trial: {
    status: "OWNER_APPROVED_FINITE_TRIAL",
    startedAt: started,
    expiresAt: "2026-10-11T17:00:00Z",
    afterRunNumber: 100,
    maxAttempts: 24,
    maxGithubGetsPerAttempt: 64,
  },
});
const prepare = (g = gate(), r = recovery()) =>
  prepareTrialGate({
    gate: g,
    recovery: r,
    audit,
    sourceSha: source,
    baselineSha256: audit.baselineSha256,
  });
test("finite gate preserves the old audit/checkpoint and rejects unbounded schema1/2", () => {
  const before = JSON.stringify(audit);
  assert.deepEqual(prepare().checkpoint, audit.records[1].checkpoint);
  assert.equal(JSON.stringify(audit), before);
  for (const schemaVersion of [1, 2]) assert.throws(() => prepare({ ...gate(), schemaVersion }));
});
test("24th consumes reserved capacity; 25th and expiry/start violations need zero IO", () => {
  const g = prepare();
  assert.equal(trialAdmission(g, 124, now).ordinal, 24);
  for (const [number, time] of [
    [125, now],
    [100, now],
    [101, Date.parse(g.trial.expiresAt)],
    [101, Date.parse(started) - 1],
  ])
    assert.throws(() => trialAdmission(g, number, time));
});
test("trial never extends beyond two hours or changes fixed ceilings", () => {
  for (const patch of [
    { expiresAt: "2026-10-11T17:00:00.001Z" },
    { maxAttempts: 25 },
    { maxGithubGetsPerAttempt: 65 },
    { afterRunNumber: 0 },
    { startedAt: "2026-02-30T00:00:00Z" },
  ])
    assert.throws(() => prepare({ ...gate(), trial: { ...gate().trial, ...patch } }));
});
test("proposed/changed/unknown recovery and overwritten checkpoint remain closed", () => {
  for (const r of [
    { ...recovery(), status: "PROPOSED" },
    { ...recovery(), baselineSha256: "0".repeat(64) },
    { ...recovery(), closedRuns: [{}] },
  ])
    assert.throws(() => prepare({ ...gate(), recoverySha256: fingerprint(r) }, r));
  assert.throws(() =>
    prepare({ ...gate(), checkpoint: { ...gate().checkpoint, sourceSha: source } }),
  );
});
const raw = (id, number, sha, event, created, updated, conclusion = "success") => ({
  id,
  run_number: number,
  run_attempt: 1,
  repository: { full_name: "Xpotato1024/xpotato-site" },
  path: ".github/workflows/site-integrity-monitor.yml",
  head_branch: "main",
  head_sha: sha,
  event,
  actor: { login: "Xpotato1024" },
  triggering_actor: { login: "Xpotato1024" },
  status: "completed",
  conclusion,
  created_at: created,
  updated_at: updated,
});
function fixture() {
  const records = audit.records.map((r, i) =>
    raw(
      Number(r.checkpoint.runId),
      10 + i,
      r.checkpoint.sourceSha,
      "workflow_dispatch",
      r.checkpoint.createdAt,
      r.checkpoint.completedAt,
    ),
  );
  const current = {
    ...raw(999, 101, source, "schedule", started, started, null),
    status: "in_progress",
  };
  const runs = [...records, current],
    calls = [];
  const jobs = Object.fromEntries(
    records.map((r) => [
      r.id,
      {
        total_count: 2,
        jobs: [
          {
            run_id: r.id,
            head_sha: r.head_sha,
            name: "bootstrap",
            status: "completed",
            conclusion: "success",
            started_at: r.created_at,
            completed_at: r.updated_at,
          },
          {
            run_id: r.id,
            head_sha: r.head_sha,
            name: "observe",
            status: "completed",
            conclusion: "skipped",
          },
        ],
      },
    ]),
  );
  const f = { runs, current, jobs, calls, clock: () => now };
  f.fetch = async (url, init) => {
    calls.push(url);
    assert.equal(init.method, "GET");
    assert.equal(init.redirect, "manual");
    const u = new URL(url),
      m = u.pathname.match(/\/runs\/(\d+)(\/attempts\/1\/jobs)?$/);
    if (m) return Response.json(m[2] ? jobs[m[1]] : runs.find((r) => String(r.id) === m[1]));
    const [a, b] = u.searchParams.get("created").split("..").map(Date.parse),
      rows = runs.filter((r) => Date.parse(r.created_at) >= a && Date.parse(r.created_at) <= b);
    return Response.json({ total_count: rows.length, workflow_runs: rows });
  };
  return f;
}
const baseline = () => ({
  schemaVersion: 2,
  status: "OWNER_APPROVED",
  selection: {
    runId: "1",
    runAttempt: 1,
    artifactId: "2",
    sourceSha: "e".repeat(40),
    digest: "sha256:" + "a".repeat(64),
  },
  accountId: "a".repeat(32),
  workerTag: "b".repeat(32),
  credentialId: "c".repeat(32),
  deploymentId: "20000000-0000-0000-0000-000000000000",
  versionId: "10000000-0000-0000-0000-000000000000",
  settingsSha256: "1".repeat(64),
  scriptSettingsSha256: "2".repeat(64),
  versionResourcesSha256: "3".repeat(64),
  accountSubdomainSha256: "4".repeat(64),
  zoneIds: [],
  samples: [{ path: "/", sha256: "5".repeat(64) }],
  checkpointRunId: null,
});
function trialFixture() {
  const f = fixture(),
    b = baseline(),
    a = { ...audit, baselineSha256: fingerprint(b) },
    r = { ...recovery(), baselineSha256: fingerprint(b), auditSha256: fingerprint(a) },
    g = {
      ...gate(),
      baselineSha256: fingerprint(b),
      transition: { ...gate().transition, auditSha256: fingerprint(a) },
      recoverySha256: fingerprint(r),
    };
  return { ...f, b, a, r, g };
}
const preflight = (f) =>
  createTrialPreflight({
    audit: f.a,
    recovery: f.r,
    credentialProvider: async () => "synthetic-github-token",
    fetchImpl: f.fetch,
    clock: f.clock,
  });
test("complete old history is retained; finite preflight verifies actual bootstrap jobs", async () => {
  const f = trialFixture(),
    result = await preflight(f)({
      baseline: f.b,
      gate: f.g,
      currentRunId: "999",
      currentRunNumber: 101,
      deadlineAt: now + 120000,
    });
  assert.equal(result.coverageStatus, "COVERAGE_INCIDENT_RETAINED");
  assert.equal(result.trialOrdinal, 1);
  assert.ok(f.calls.length <= 64);
});
test("expired and 25th attempt preflight touches no credentials/GET", async () => {
  for (const [number, time] of [
    [125, now],
    [101, Date.parse(gate().trial.expiresAt)],
  ]) {
    const f = trialFixture();
    let credentials = 0;
    const check = createTrialPreflight({
      audit: f.a,
      recovery: f.r,
      credentialProvider: async () => {
        credentials++;
      },
      fetchImpl: f.fetch,
      clock: () => time,
    });
    await assert.rejects(
      check({ baseline: f.b, gate: f.g, currentRunId: "999", currentRunNumber: number }),
    );
    assert.equal(credentials, 0);
    assert.equal(f.calls.length, 0);
  }
});
function addClosed(f) {
  const c = raw(
    555,
    50,
    audit.sourceSha,
    "schedule",
    "2026-10-11T12:00:00Z",
    "2026-10-11T12:00:01Z",
    "skipped",
  );
  f.runs.splice(2, 0, c);
  f.jobs[c.id] = {
    total_count: 2,
    jobs: ["bootstrap", "observe"].map((name) => ({
      run_id: c.id,
      head_sha: c.head_sha,
      name,
      status: "completed",
      conclusion: "skipped",
    })),
  };
  f.r.closedRuns.push({
    runId: String(c.id),
    runAttempt: 1,
    event: "schedule",
    sourceSha: c.head_sha,
    createdAt: c.created_at,
    completedAt: c.updated_at,
    classification: "OWNER_ATTESTED_GATE_CLOSED_UNOBSERVED",
    closure: {
      stoppedRecordRunId: audit.records[1].checkpoint.runId,
      closedFrom: audit.records[1].stoppedAt,
      closedUntil: started,
      stopReceiptSha256: audit.records[1].stopReceiptSha256,
      gateReadbackSha256: "6".repeat(64),
      ownerDecisionSha256: "7".repeat(64),
    },
  });
  f.g.recoverySha256 = fingerprint(f.r);
  return c;
}
test("owner-attested closed gate skip is separately retained, not converted to success", async () => {
  const f = trialFixture(),
    c = addClosed(f),
    r = await preflight(f)({
      baseline: f.b,
      gate: f.g,
      currentRunId: "999",
      currentRunNumber: 101,
    });
  assert.ok(r.coverageChecks.includes("OWNER_ATTESTED_GATE_CLOSED_UNOBSERVED"));
  assert.equal(c.conclusion, "skipped");
  assert.equal(r.retainedClosedRuns, 1);
});
for (const fault of [
  "unlisted skip",
  "failure",
  "job failure",
  "job missing",
  "identity",
  "closure digest",
  "source",
  "attempt",
  "run number",
  "receipt missing",
])
  test("recovery/history fault blocks CF: " + fault, async () => {
    const f = trialFixture(),
      c = addClosed(f);
    if (fault === "unlisted skip") {
      f.r.closedRuns = [];
      f.g.recoverySha256 = fingerprint(f.r);
    }
    if (fault === "failure") c.conclusion = "failure";
    if (fault === "job failure") f.jobs[c.id].jobs[0].conclusion = "failure";
    if (fault === "job missing") f.jobs[c.id].total_count = 3;
    if (fault === "identity") c.created_at = "2026-10-11T12:00:02Z";
    if (fault === "closure digest") f.r.closedRuns[0].closure.stopReceiptSha256 = "0".repeat(64);
    if (fault === "source") c.head_sha = "f".repeat(40);
    if (fault === "attempt") c.run_attempt = 2;
    if (fault === "run number") f.current.run_number = 102;
    if (fault === "receipt missing") {
      const p = raw(777, 101, source, "schedule", started, started);
      f.runs.splice(3, 0, p);
      f.jobs[777] = {
        total_count: 1,
        jobs: [
          {
            run_id: 777,
            head_sha: source,
            name: "observe",
            status: "completed",
            conclusion: "success",
            started_at: started,
            completed_at: started,
            steps: [],
          },
        ],
      };
      f.current.run_number = 102;
    }
    let cf = 0;
    await assert.rejects(async () => {
      const obs = createTrialObservation({
        baseline: f.b,
        gate: f.g,
        audit: f.a,
        recovery: f.r,
        currentRunId: "999",
        currentRunNumber: fault === "run number" ? 101 : f.current.run_number,
        historyPreflight: preflight(f),
        credentialProvider: () => {
          cf++;
        },
        fetchImpl: () => {
          cf++;
        },
        clock: f.clock,
      });
      await obs.check();
    });
    assert.equal(cf, 0);
  });
test("deadline can expire during GitHub reads and blocks all subsequent work", async () => {
  const f = trialFixture();
  let time = Date.parse(f.g.trial.expiresAt) - 1;
  f.clock = () => time;
  const fetch = f.fetch;
  f.fetch = async (...args) => {
    const r = await fetch(...args);
    time += 2;
    return r;
  };
  await assert.rejects(
    preflight(f)({ baseline: f.b, gate: f.g, currentRunId: "999", currentRunNumber: 101 }),
  );
  assert.equal(f.calls.length, 1);
});
async function cli({
  patchEnv = {},
  patchGate = {},
  baselineJson,
  patchFixture = () => {},
  time = now,
} = {}) {
  const f = trialFixture();
  patchFixture(f);
  let baselineReads = 0,
    githubReads = 0,
    cfReads = 0,
    providerGets = 0;
  const logs = [],
    errors = [],
    outputs = [];
  const environment = {
    SITE_MONITOR_AUTHORIZATION: "separately-approved-readonly-monitor",
    GITHUB_REPOSITORY: "Xpotato1024/xpotato-site",
    GITHUB_REPOSITORY_ID: "1179212752",
    GITHUB_REPOSITORY_OWNER_ID: "190472511",
    GITHUB_ACTOR_ID: "190472511",
    GITHUB_REF: "refs/heads/main",
    GITHUB_EVENT_NAME: "schedule",
    GITHUB_ACTOR: "Xpotato1024",
    GITHUB_TRIGGERING_ACTOR: "Xpotato1024",
    GITHUB_RUN_ATTEMPT: "1",
    GITHUB_RUN_ID: "999",
    GITHUB_RUN_NUMBER: "101",
    GITHUB_SHA: source,
    GITHUB_ACTIONS: "true",
    GITHUB_OUTPUT: "synthetic-command-file",
    SITE_MONITOR_RUNTIME_GATE_JSON: JSON.stringify({ ...f.g, ...patchGate }),
    ...patchEnv,
  };
  Object.defineProperty(environment, "SITE_MONITOR_APPROVED_BASELINE_JSON", {
    get() {
      baselineReads++;
      return baselineJson ?? JSON.stringify(f.b);
    },
  });
  Object.defineProperty(environment, "GITHUB_TOKEN", {
    get() {
      githubReads++;
      return "synthetic-github-token";
    },
  });
  Object.defineProperty(environment, "CLOUDFLARE_SITE_MONITOR_READ_TOKEN", {
    get() {
      cfReads++;
      return "synthetic-cloudflare-token";
    },
  });
  const code = readFileSync(new URL("./site-integrity-monitor-cli.mjs", import.meta.url), "utf8")
    .replace(/^import\s+[^;]*;\r?\n/gm, "")
    .replaceAll(
      "import.meta.url",
      JSON.stringify(new URL("./site-integrity-monitor-cli.mjs", import.meta.url).href),
    );
  const process = { env: environment, argv: ["node", "cli", "approval"], exitCode: 0 };
  await runInNewContext(
    code,
    {
      process,
      Buffer,
      URL,
      fileURLToPath,
      prepareApprovedBaseline,
      validateRuntimeContext,
      boundedRuntimeJson,
      prepareTrialGate,
      trialAdmission,
      Date: class extends Date {
        static now() {
          return time;
        }
      },
      stat: async () => ({ isFile: () => true, size: 1024 }),
      readFile: async (p) =>
        Buffer.from(
          JSON.stringify(
            p instanceof URL
              ? p.pathname.includes("executor-audit")
                ? f.a
                : f.r
              : {
                  schemaVersion: 1,
                  status: "OWNER_APPROVED_BASELINE",
                  baselineSha256: fingerprint(f.b),
                },
          ),
        ),
      appendFile: async (p, v) => outputs.push(v),
      execFileSync: () => source,
      createTrialPreflight: (o) =>
        createTrialPreflight({ ...o, clock: () => time, fetchImpl: f.fetch }),
      createTrialObservation: (o) => createTrialObservation({ ...o, clock: () => time }),
      fetch: async () => {
        providerGets++;
        return new Response("private-marker", { status: 403 });
      },
      console: { log: (v) => logs.push(v), error: (v) => errors.push(v) },
    },
    { timeout: 1000 },
  );
  return {
    baselineReads,
    githubReads,
    cfReads,
    providerGets,
    logs,
    errors,
    outputs,
    exitCode: process.exitCode,
  };
}
test("actual trial CLI validates records and history before the synthetic provider; safe failure marker", async () => {
  const r = await cli();
  assert.equal(r.baselineReads, 1);
  assert.ok(r.githubReads > 0);
  assert.equal(r.cfReads, 1);
  assert.equal(r.providerGets, 1);
  assert.equal(r.exitCode, 1);
  assert.deepEqual(r.outputs, ["status=PROVIDER_OR_PUBLIC_INCIDENT\n"]);
  for (const marker of ["private-marker", "synthetic-cloudflare-token", baseline().accountId])
    assert.ok(!r.logs.join("").includes(marker));
});
for (const options of [
  { patchGate: { schemaVersion: 1 } },
  { patchGate: { schemaVersion: 2 } },
  { patchGate: { status: "DISABLED" } },
  { patchEnv: { GITHUB_RUN_NUMBER: "125" } },
  { time: Date.parse(gate().trial.expiresAt) },
  { patchEnv: { GITHUB_ACTOR: "other" } },
  { patchEnv: { GITHUB_TRIGGERING_ACTOR: "other" } },
  { patchEnv: { GITHUB_EVENT_NAME: "workflow_dispatch" } },
  { patchEnv: { GITHUB_RUN_ATTEMPT: "2" } },
  { patchEnv: { GITHUB_SHA: "f".repeat(40) } },
  { patchEnv: { GITHUB_RUN_ID: "0" } },
  { patchEnv: { GITHUB_RUN_NUMBER: "unsafe" } },
  { patchEnv: { SITE_MONITOR_RUNTIME_GATE_JSON: "private-marker" } },
  {
    patchFixture: (f) => {
      f.r.status = "PROPOSED";
      f.g.recoverySha256 = fingerprint(f.r);
    },
  },
])
  test(
    "actual CLI rejects legacy/unapproved/exhausted/context without credentials " +
      JSON.stringify(options),
    async () => {
      const r = await cli(options);
      assert.equal(r.baselineReads, 0);
      assert.equal(r.githubReads, 0);
      assert.equal(r.cfReads, 0);
      assert.equal(r.providerGets, 0);
      assert.equal(r.exitCode, 1);
      assert.ok(!r.errors.join("").includes("private-marker"));
    },
  );
for (const value of [
  "private-marker",
  " ".repeat(8193),
  JSON.stringify({ ...baseline(), workerTag: "0".repeat(32) }),
])
  test(
    "trial CLI malformed/oversized/wrong baseline before all external credentials " + value.length,
    async () => {
      const r = await cli({ baselineJson: value });
      assert.equal(r.baselineReads, 1);
      assert.equal(r.githubReads, 0);
      assert.equal(r.cfReads, 0);
      assert.equal(r.exitCode, 1);
    },
  );
test("actual CLI unclassified skip never emits the match marker or accesses CF", async () => {
  const r = await cli({
    patchFixture: (f) => {
      f.runs.splice(
        2,
        0,
        raw(
          555,
          50,
          audit.sourceSha,
          "schedule",
          "2026-10-11T12:00:00Z",
          "2026-10-11T12:00:01Z",
          "skipped",
        ),
      );
    },
  });
  assert.equal(r.cfReads, 0);
  assert.equal(r.providerGets, 0);
  assert.equal(r.exitCode, 1);
  assert.deepEqual(r.outputs, ["status=HISTORY_OR_APPROVAL_UNKNOWN\n"]);
});
test("64 GitHub reservations bound even long/incomplete history, before any CF work", async () => {
  const f = trialFixture(),
    start = "2026-12-31T15:00:00Z";
  f.g.trial.startedAt = start;
  f.g.trial.expiresAt = "2026-12-31T17:00:00Z";
  f.g.transition.effectiveAt = start;
  f.current.created_at = start;
  f.current.updated_at = start;
  f.clock = () => Date.parse(start) + 1000;
  await assert.rejects(
    preflight(f)({ baseline: f.b, gate: f.g, currentRunId: "999", currentRunNumber: 101 }),
    /TRIAL_GITHUB_BUDGET_EXHAUSTED/,
  );
  assert.equal(f.calls.length, 64);
});
test("actual 24th run verifies all 23 predecessor match receipts within 64 GETs", async () => {
  const f = trialFixture(),
    at = (s) => new Date(Date.parse(started) + s * 1000).toISOString().replace(".000Z", "Z");
  for (let i = 0; i < 23; i++) {
    const r = raw(700 + i, 101 + i, source, "schedule", at(i * 300), at(i * 300 + 10));
    f.runs.splice(f.runs.length - 1, 0, r);
    f.jobs[r.id] = {
      total_count: 1,
      jobs: [
        {
          run_id: r.id,
          head_sha: source,
          name: "observe",
          status: "completed",
          conclusion: "success",
          started_at: r.created_at,
          completed_at: r.updated_at,
          steps: [
            {
              name: "Trial readonly observation",
              number: 1,
              status: "completed",
              conclusion: "success",
              started_at: r.created_at,
              completed_at: r.updated_at,
            },
            {
              name: "Monitor receipt OBSERVED_MATCH",
              number: 2,
              status: "completed",
              conclusion: "success",
            },
          ],
        },
      ],
    };
  }
  f.current.run_number = 124;
  f.current.created_at = at(6900);
  f.current.updated_at = at(6900);
  f.clock = () => Date.parse(at(6901));
  const result = await preflight(f)({
    baseline: f.b,
    gate: f.g,
    currentRunId: "999",
    currentRunNumber: 124,
  });
  assert.equal(result.trialOrdinal, 24);
  assert.ok(f.calls.length <= 64);
});
test("shared expiry aborts a non-cooperating history callback before CF", async () => {
  const f = trialFixture(),
    time = Date.now();
  f.g.trial.startedAt = new Date(time - 1000).toISOString();
  f.g.transition.effectiveAt = f.g.trial.startedAt;
  f.g.trial.expiresAt = new Date(time + 40).toISOString();
  let signal,
    cf = 0;
  const obs = createTrialObservation({
    baseline: f.b,
    gate: f.g,
    audit: f.a,
    recovery: f.r,
    currentRunId: "999",
    currentRunNumber: 101,
    historyPreflight: async (args) => {
      signal = args.signal;
      return new Promise(() => {});
    },
    credentialProvider: () => {
      cf++;
    },
    fetchImpl: () => {
      cf++;
    },
  });
  await assert.rejects(obs.check(), /TRIAL_DEADLINE/);
  assert.equal(cf, 0);
  assert.ok(signal.aborted);
});
