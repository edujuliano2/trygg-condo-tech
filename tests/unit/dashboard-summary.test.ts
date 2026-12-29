import { describe, expect, it } from "vitest";

import { summarizeDocumentStatuses } from "@/server/dashboard/service";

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
