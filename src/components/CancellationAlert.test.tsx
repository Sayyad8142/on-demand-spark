import { expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import "@/i18n/config";
import CancellationAlert from "./CancellationAlert";
it("the confirmed screen includes the server booking ID/time and acknowledgement closes it", () => {
  const onClose = vi.fn();
  render(<MemoryRouter><CancellationAlert detail={{ bookingId: "synthetic-booking", kind: "before_start", byCustomer: false, source: "test", scheduledDate: "2026-12-27", scheduledTime: "17:30:00" }} onClose={onClose} /></MemoryRouter>);
  expect(screen.getByRole("alertdialog")).toHaveTextContent("synthetic-booking");
  expect(screen.getByRole("alertdialog")).toHaveTextContent("17:30:00 IST");
  fireEvent.click(screen.getByRole("button", { name: "OK, Understood" }));
  expect(onClose).toHaveBeenCalledTimes(1);
});