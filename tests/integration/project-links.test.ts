import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createProject, createProjectLink } from "@/lib/data/projects";
import {
  createTestUser,
  deleteTestUsers,
  hasTestEnv,
  type TestClient,
} from "./helpers";

describe.skipIf(!hasTestEnv)("links de apoio só http(s) no banco", () => {
  let sb: TestClient;
  let projectId: string;

  beforeAll(async () => {
    ({ client: sb } = await createTestUser());
    projectId = await createProject(sb, { name: "Links" });
  });

  afterAll(async () => {
    await deleteTestUsers();
  });

  it("aceita https e recusa javascript:, data: e endereço sem esquema", async () => {
    await expect(
      createProjectLink(sb, { projectId, url: "https://figma.com/x" }),
    ).resolves.toMatchObject({ url: "https://figma.com/x" });

    for (const url of [
      "javascript:alert(1)",
      "data:text/html,<b>oi</b>",
      "figma.com/x",
    ]) {
      const { error } = await sb
        .from("project_links")
        .insert({ project_id: projectId, url });
      expect(error?.code, url).toBe("23514");
    }
  });
});
