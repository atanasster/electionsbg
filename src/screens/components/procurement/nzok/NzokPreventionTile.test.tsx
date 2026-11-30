// Component guard for the НЗОК prevention tile. The two properties that matter:
// prevention and chronic follow-up stay SEPARATE figures (summing them would let
// either claim the other's money), and the "this is a floor" caveat is always
// rendered, since the report cannot separate vaccine purchases or the tests
// ordered at a check-up.

import "@testing-library/jest-dom/vitest";
import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import type { NzokPreventionFile } from "@/data/budget/types";

vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (k: string) => k, i18n: { language: "bg" } }),
}));

const file: { current: NzokPreventionFile | null } = { current: null };
vi.mock("@/data/budget/useBudget", () => ({
  useNzokPrevention: () => ({ data: file.current }),
}));

const { NzokPreventionTile } = await import("./NzokPreventionTile");

const year = (
  y: number,
  preventionEur: number,
): NzokPreventionFile["years"][number] => ({
  year: y,
  reportUrl: `https://strategy.bg/download/${y}`,
  totalPaymentsEur: 4_100_000_000,
  hospitalEur: 2_000_000_000,
  primaryCareEur: 286_000_000,
  preventionEur,
  dispensaryEur: 82_000_000,
  items: [
    {
      id: "adult_checkups",
      group: "prevention",
      provider: "gp",
      amountEur: preventionEur,
      sourceBgnThousand: 1,
    },
    {
      id: "dispensary_gp",
      group: "dispensary",
      provider: "gp",
      amountEur: 82_000_000,
      sourceBgnThousand: 1,
    },
  ],
});

describe("NzokPreventionTile", () => {
  it("renders nothing before the file exists", () => {
    file.current = null;
    const { container } = render(<NzokPreventionTile />);
    expect(container).toBeEmptyDOMElement();
  });

  it("states the share, the hospital ratio and the growth on the prior year", () => {
    file.current = {
      generatedAt: "",
      source: { note: "" },
      years: [year(2023, 50_000_000), year(2024, 100_000_000)],
    };
    render(<NzokPreventionTile />);
    expect(
      screen.getByText(/През 2024 г\. НЗОК е платила/),
    ).toBeInTheDocument();
    expect(screen.getByText("2,4%")).toBeInTheDocument();
    expect(screen.getByText("20 €")).toBeInTheDocument();
    expect(screen.getByText(/нараснала с/)).toBeInTheDocument();
  });

  it("keeps chronic follow-up out of the prevention headline", () => {
    file.current = {
      generatedAt: "",
      source: { note: "" },
      years: [year(2024, 100_000_000)],
    };
    render(<NzokPreventionTile />);
    // 100M / 4.1bn = 2.4%; adding the 82M follow-up would read 4.4%.
    expect(screen.queryByText("4,4%")).not.toBeInTheDocument();
    expect(
      screen.getAllByText(/Наблюдение на хронично болни/).length,
    ).toBeGreaterThan(0);
  });

  it("always prints the floor caveat and switches year on click", () => {
    file.current = {
      generatedAt: "",
      source: { note: "" },
      years: [year(2023, 50_000_000), year(2024, 100_000_000)],
    };
    render(<NzokPreventionTile />);
    expect(screen.getByText(/Сумата е долна граница/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "2023" }));
    expect(
      screen.getByText(/През 2023 г\. НЗОК е платила/),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Отчет за 2023 г." }),
    ).toHaveAttribute("href", "https://strategy.bg/download/2023");
  });
});
