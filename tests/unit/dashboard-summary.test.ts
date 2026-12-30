import { describe, expect, it } from "vitest";

import {
  summarizeAnnouncementStatuses,
  summarizeDocumentStatuses,
} from "@/server/dashboard/service";

describe("summarizeDocumentStatuses", () => {
  it("agrega documentos por estado de indexação", () => {
    expect(
      summarizeDocumentStatuses([
        { indexing_status: "indexed" },
        { indexing_status: "pending" },
        { indexing_status: "indexing" },
        { indexing_status: "failed" },
        { indexing_status: "not_indexed" },
        { indexing_status: null },
      ]),
    ).toEqual({
      total: 6,
      indexed: 1,
      inProgress: 2,
      failed: 1,
      notIndexed: 2,
    });
  });

  it("retorna zeros para lista vazia", () => {
    expect(summarizeDocumentStatuses([])).toEqual({
      total: 0,
      indexed: 0,
      inProgress: 0,
      failed: 0,
      notIndexed: 0,
    });
  });
});

describe("summarizeAnnouncementStatuses", () => {
  it("agrega comunicados por status (aprovados e rascunhos)", () => {
    expect(
      summarizeAnnouncementStatuses([
        { status: "approved" },
        { status: "draft" },
        { status: "draft" },
        { status: "unknown" },
      ]),
    ).toEqual({ total: 4, approved: 1, draft: 3 });
  });

  it("retorna zeros para lista vazia", () => {
    expect(summarizeAnnouncementStatuses([])).toEqual({ total: 0, approved: 0, draft: 0 });
  });
});
