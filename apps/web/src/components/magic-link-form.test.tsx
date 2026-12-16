import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { strings } from "@/strings";
import { MagicLinkForm, RESEND_COOLDOWN_SECONDS } from "./magic-link-form";

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

function fillAndSubmit(value: string) {
  fireEvent.change(screen.getByLabelText(strings.login.emailLabel), { target: { value } });
  fireEvent.click(screen.getByRole("button", { name: strings.login.emailSubmit }));
}

describe("MagicLinkForm", () => {
  it("rejects an empty or malformed email without calling the server", () => {
    const onSend = vi.fn();
    render(<MagicLinkForm onSend={onSend} />);

    fillAndSubmit("");
    expect(screen.getByRole("alert").textContent).toBe(strings.login.emailRequired);

    fillAndSubmit("bukan-email");
    expect(screen.getByRole("alert").textContent).toBe(strings.login.emailInvalid);
    const input = screen.getByLabelText(strings.login.emailLabel);
    expect(input.getAttribute("aria-invalid")).toBe("true");
    expect(input.getAttribute("aria-describedby")).toBe(screen.getByRole("alert").id);
    expect(onSend).not.toHaveBeenCalled();
  });

  it("shows the check-your-email state and a resend cooldown after success", async () => {
    vi.useFakeTimers();
    const onSend = vi.fn().mockResolvedValue({ ok: true });
    render(<MagicLinkForm onSend={onSend} />);

    fillAndSubmit("  kamu@contoh.com ");
    await act(async () => {
      await Promise.resolve();
    });

    expect(onSend).toHaveBeenCalledWith("kamu@contoh.com");
    expect(screen.getByRole("heading", { name: strings.login.sentTitle })).toBeTruthy();
    const resend = screen.getByRole("button", {
      name: strings.login.resendIn(RESEND_COOLDOWN_SECONDS),
    });
    expect(resend.hasAttribute("disabled")).toBe(true);

    for (let i = 0; i < RESEND_COOLDOWN_SECONDS; i += 1) {
      act(() => {
        vi.advanceTimersByTime(1000);
      });
    }
    expect(
      screen.getByRole("button", { name: strings.login.resend }).hasAttribute("disabled"),
    ).toBe(false);
  });

  it("shows the server's failure message inline and keeps the form", async () => {
    const message = strings.login.rateLimited(600);
    const onSend = vi.fn().mockResolvedValue({ ok: false, message });
    render(<MagicLinkForm onSend={onSend} />);

    fillAndSubmit("kamu@contoh.com");
    expect(await screen.findByText(message)).toBeTruthy();
    expect(screen.getByRole("button", { name: strings.login.emailSubmit })).toBeTruthy();
  });
});
