import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { UpiPayoutPolicyCard, type UpiCardProps } from "../UpiPayoutPolicyCard";

const base: UpiCardProps = { upi: { limit: 5, used: 0, reserved: 0, remaining: 5, live: false }, maskedUpiId: "a••••@okaxis", holdReason: null, bankAdded: false, bankReady: false, pendingInr: 300, nextPayout: null, dailyTimeIst: "20:00:00" };
const show = (p: Partial<UpiCardProps>) => render(<MemoryRouter><UpiPayoutPolicyCard {...base} {...p} /></MemoryRouter>);

describe("UPI payout card scenarios", () => {
  it("new UPI-only worker while UPI is off: saved, pending activation, server 8 PM time", () => {
    show({ holdReason: "Instant UPI payouts are not active yet. Your earnings stay safe and pending." });
    expect(screen.getByTestId("upi-state")).toHaveTextContent("Saved — instant UPI payouts not active yet");
    expect(screen.getByTestId("upi-used")).toHaveTextContent("0 / 5");
    expect(screen.getByTestId("upi-policy-note")).toHaveTextContent("8:00 PM IST");
    expect(screen.queryByText(/7 PM|7:00 PM|Verified/)).toBeNull();
  });
  it("existing UPI worker with live UPI after 3 payouts gets the add-bank reminder", () => {
    show({ upi: { limit: 5, used: 3, reserved: 0, remaining: 2, live: true } });
    expect(screen.getByTestId("upi-state")).toHaveTextContent("instant UPI payouts active");
    expect(screen.getByText(/Only a few instant UPI payouts are left/)).toBeInTheDocument();
  });
  it("exhausted allowance shows the completed message", () => {
    show({ upi: { limit: 5, used: 5, reserved: 0, remaining: 0, live: true }, holdReason: "All 5 instant UPI payouts used. Add a bank account to receive daily payouts at 8 PM." });
    expect(screen.getByText(/All your instant UPI payouts are used/)).toBeInTheDocument();
    expect(screen.getByTestId("upi-hold-reason")).toHaveTextContent("All 5 instant UPI payouts used");
  });
  it("failed UPI transfer shows the server reason exactly", () => {
    show({ upi: { limit: 5, used: 1, reserved: 0, remaining: 4, live: true }, holdReason: "Instant UPI transfer failed. Add a bank account to receive this in the 8 PM daily payout." });
    expect(screen.getByTestId("upi-hold-reason")).toHaveTextContent("Instant UPI transfer failed.");
  });
  it("worker without UPI is offered Add UPI ID", () => {
    show({ maskedUpiId: null });
    expect(screen.getByTestId("upi-state")).toHaveTextContent("Not added");
    expect(screen.getByRole("button", { name: "Add UPI ID" })).toBeInTheDocument();
  });
});
