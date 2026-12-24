import { describe, expect, it } from "vitest";
import { CX_MODEL_VERSION } from "@/lib/glpm-cx/apply-cx";
import { canHydrateLatestCxUiPayload } from "@/lib/glpm-cx/hydrate-cx-payload";

const fullUi = {
  base: { homeWin: 0.31 },
  cx: { modelVersion: CX_MODEL_VERSION, homeWin: 0.26 },
  insights: {},
  satellites: {},
};

describe("canHydrateLatestCxUiPayload", () => {
  it("hydrates only when the latest current-version row has a full UI payload", () => {
    expect(
      canHydrateLatestCxUiPayload({
        model_version: CX_MODEL_VERSION,
        breakdown: { uiPayload: fullUi },
      })
    ).toBe(true);
  });

  it("does not hydrate a lite snapshot with no UI payload", () => {
    expect(
      canHydrateLatestCxUiPayload({
        model_version: CX_MODEL_VERSION,
        breakdown: { apply: {} },
      })
    ).toBe(false);
  });

  it("does not hydrate an older model version", () => {
    expect(
      canHydrateLatestCxUiPayload({
        model_version: "glpm_cx_v1.2",
        breakdown: {
          uiPayload: {
            ...fullUi,
            cx: { modelVersion: "glpm_cx_v1.2", homeWin: 0.35 },
          },
        },
      })
    ).toBe(false);
  });
});
