// @vitest-environment jsdom
/** "De olho nos rivais": nenhum rival fica de fora, seja 1 ou 10. */
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";

vi.mock("@/hooks/useTranslationApp", () => ({ useTranslationApp: () => ({ t: (k: string) => k, language: "pt" }) }));
vi.mock("@/components/ClubLogo", () => ({ ClubLogo: () => null }));
vi.mock("@/components/dashboard/ShareTropaModal", () => ({ default: () => null }));

import { RivaisCard } from "./RivaisCard";

const card = (n: number) =>
  render(
    <RivaisCard
      clubName="Vila Nova"
      crest={null}
      showNumbers
      data={{ ownVotes: 25, loading: false, rivals: Array.from({ length: n }, (_, i) => ({ name: `Rival ${i + 1}`, logo: null, votes: i })) }}
    />,
  );

describe("De olho nos rivais", () => {
  it.each([1, 3, 10])("com %i rival(is), todos aparecem", (n) => {
    card(n);
    expect(screen.getByTestId("rival-row-mine").textContent).toContain("Vila Nova");
    expect(screen.getAllByTestId("rival-row")).toHaveLength(n);
    expect(screen.getByText(`Rival ${n}`)).toBeTruthy();
  });
});
