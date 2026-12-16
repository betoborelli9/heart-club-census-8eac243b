import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderHook } from "@testing-library/react";
import { STUCK_AFTER_MS, useStuckButtonRelease } from "./useStuckButtonRelease";

const pageShow = (persisted: boolean) => {
  const e = new Event("pageshow");
  Object.defineProperty(e, "persisted", { value: persisted });
  window.dispatchEvent(e);
};

describe("useStuckButtonRelease", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("solta o botão quando o torcedor volta da tela do Google (página devolvida pelo navegador)", () => {
    const release = vi.fn();
    renderHook(() => useStuckButtonRelease(true, release));
    pageShow(true);
    expect(release).toHaveBeenCalledWith("back");
  });

  it("uma carga normal da página não mexe em nada", () => {
    const release = vi.fn();
    renderHook(() => useStuckButtonRelease(true, release));
    pageShow(false);
    expect(release).not.toHaveBeenCalled();
  });

  it("solta o botão se a tela do Google não abrir a tempo (internet fraca)", () => {
    const release = vi.fn();
    renderHook(() => useStuckButtonRelease(true, release));
    vi.advanceTimersByTime(STUCK_AFTER_MS - 1);
    expect(release).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(release).toHaveBeenCalledWith("slow");
  });

  it("com o botão parado, não faz nada", () => {
    const release = vi.fn();
    renderHook(() => useStuckButtonRelease(false, release));
    pageShow(true);
    vi.advanceTimersByTime(STUCK_AFTER_MS * 2);
    expect(release).not.toHaveBeenCalled();
  });
});
