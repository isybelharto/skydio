import assert from "node:assert/strict";
import test from "node:test";
import { projectLinkQuery, projectLoginDestination } from "./lib/erp/project-link.mjs";

const asset = new URLSearchParams("project=project-1&tab=asset&_rsc=internal");

test("preserves the project and supported tab across login", () => {
  assert.equal(projectLinkQuery(asset), "?project=project-1&tab=asset");
  assert.equal(projectLoginDestination("/dashboard", asset), "/project?project=project-1&tab=asset");
  assert.equal(projectLoginDestination("/project", asset), "/project?project=project-1&tab=asset");
  assert.equal(projectLoginDestination("/website", asset), "/website");
  assert.equal(projectLoginDestination("/dashboard", new URLSearchParams("project=project-1&tab=team")), "/project?project=project-1&tab=team");
});

test("ignores unsupported tabs, ambiguous project IDs, and external destinations", () => {
  assert.equal(projectLinkQuery(new URLSearchParams("project=project-1&tab=bad")), "?project=project-1");
  for (const query of ["", "project=", "project=a&project=b", "project=%2F%2Fexample.com", "next=https://example.com"]) {
    assert.equal(projectLoginDestination("/dashboard", new URLSearchParams(query)), "/dashboard");
  }
});
