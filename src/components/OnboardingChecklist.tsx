import { hasValidSlots } from "@/lib/availabilityGate";
import { displayText, useWorkerLanguage, serviceLabel, bookingStatusLabel, displayLocale } from "@/i18n/display";
import { useEffect, useState } from "react";
import { Card } from "@/components/ui/card";
import { CheckCircle2, Circle, ChevronRight, Sparkles } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useNavigate } from "react-router-dom";
import { Capacitor } from "@capacitor/core";
import { getBankSetupStatus } from "@/lib/bankSetup";
import { bankAccountState, type BankAccountState, type BankDetails } from "@/lib/bankSelfService";

interface OnboardingWorker {
  service_types?: string[] | null;
  selected_community_id?: string | null;
  communities?: string[] | null;
}

interface OnboardingChecklistProps {
  workerId: string;
  worker: OnboardingWorker;
  onStatusChange?: (complete: boolean) => void;
  /** Same backend bank status as Payment Details (useBankDetails). */
  bank?: BankDetails | null;
}

export interface OnboardingStatus {
  hasServiceTypes: boolean;
  hasCommunity: boolean;
  hasAvailabilitySlots: boolean;
  hasBankDetails: boolean;
  /** Backend bank state; null until Admin's answer arrives. */
  bankState?: BankAccountState | null;
  isComplete: boolean;
  /** true only after the saved slots were actually read from the backend */
  availabilitySlotsKnown?: boolean;
}

// Home and the checklist ask for the same saved hours at the same moment: share that one
// request while it is in the air. Nothing is kept afterwards, so every later check is live.
type SlotsAnswer = { data: unknown; error: unknown };
const slotsInFlight = new Map<string, Promise<SlotsAnswer>>();
function readSavedSlots(workerId: string): Promise<SlotsAnswer> {
  const pending = slotsInFlight.get(workerId);
  if (pending) return pending;
  const request: Promise<SlotsAnswer> = Promise.resolve(
    supabase.from("worker_availability").select("slots").eq("worker_id", workerId),
  ).then(
    (answer) => { slotsInFlight.delete(workerId); return { data: answer.data, error: answer.error }; },
    (error) => { slotsInFlight.delete(workerId); return { data: null, error }; },
  );
  slotsInFlight.set(workerId, request);
  return request;
}

export function useOnboardingStatus(workerId: string | undefined, worker: OnboardingWorker | null, bank?: BankDetails | null): OnboardingStatus {
  const [hasSlots, setHasSlots] = useState(true); // optimistic default
  const [slotsKnown, setSlotsKnown] = useState(false);

  useEffect(() => {
    if (!workerId) return;
    readSavedSlots(workerId)
      .then(({ data, error }) => {
        // On a read failure keep the optimistic default so the worker isn't
        // wrongly blocked from going online.
        if (error) return;
        setHasSlots(hasValidSlots(data as Parameters<typeof hasValidSlots>[0]));
        setSlotsKnown(true);
      });

  }, [workerId]);

  const hasServiceTypes = !!(worker?.service_types && worker.service_types.length > 0);
  const hasCommunity = !!(worker?.selected_community_id || (worker?.communities && worker.communities.length > 0));
  // Bank setup is a payout reminder, separate from work readiness. The
  // backend answer (bank_eligible = payout-ready with Cashfree) wins; profile
  // columns are only a fallback when that answer is unavailable.
  const bankState = bank ? bankAccountState(bank.setup, bank.payoutEligible) : null;
  const hasBankDetails = bankState ? bankState === "ready" : getBankSetupStatus(worker).hasBankDetails;

  return {
    hasServiceTypes,
    hasCommunity,
    hasAvailabilitySlots: hasSlots,
    availabilitySlotsKnown: slotsKnown,
    hasBankDetails,
    bankState,
    isComplete: hasServiceTypes && hasCommunity && hasSlots,
  };
}

export function OnboardingChecklist({ workerId, worker, onStatusChange, bank }: OnboardingChecklistProps) {
  useWorkerLanguage();
  const navigate = useNavigate();
  const status = useOnboardingStatus(workerId, worker, bank);

  useEffect(() => {
    onStatusChange?.(status.isComplete);
  }, [status.isComplete, onStatusChange]);

  // If complete, don't show anything — worker is ready
  if (status.isComplete && status.hasBankDetails) return null;

  const steps = [
    {
      label: displayText("Select your services"),
      done: status.hasServiceTypes,
      action: () => navigate("/profile"),
    },
    {
      label: displayText("Select your area"),
      done: status.hasCommunity,
      action: () => navigate("/profile"),
    },
    {
      label: displayText(status.bankState === "registering" ? "Bank registration in progress" : status.bankState === "correction" ? "Correct bank details" : status.bankState === "shared" ? "Shared account verification required" : "Add bank details for payouts"),
      done: status.hasBankDetails,
      action: () => navigate("/account-details"),
    },
    {
      label: displayText("Set your working hours"),
      done: status.hasAvailabilitySlots,
      action: () => navigate("/availability"),
    },
  ];

  const completedCount = steps.filter((s) => s.done).length;

  return (
    <Card className="p-4 bg-blue-50 dark:bg-blue-950 border-blue-300 dark:border-blue-700">
      <div className="space-y-3">
        <div>
          <h3 className="font-bold text-sm text-blue-900 dark:text-blue-100">
            {displayText("Complete your setup")}
          </h3>
          <p className="text-xs text-blue-700 dark:text-blue-300 mt-1">
            {completedCount}/{steps.length} {displayText("steps done")}
          </p>
        </div>

        <div className="space-y-2">
          {steps.map((step, i) => (
            <button
              key={i}
              onClick={step.done ? undefined : step.action}
              disabled={step.done}
              className={`w-full flex items-center gap-3 p-2.5 rounded-lg text-left transition-colors ${
                step.done
                  ? "bg-green-100 dark:bg-green-900/30"
                  : "bg-white dark:bg-blue-900 hover:bg-blue-100 dark:hover:bg-blue-800 cursor-pointer"
              }`}
            >
              {step.done ? (
                <CheckCircle2 className="w-5 h-5 text-green-600 flex-shrink-0" />
              ) : (
                <Circle className="w-5 h-5 text-blue-400 flex-shrink-0" />
              )}
              <span
                className={`text-sm flex-1 ${
                  step.done
                    ? "text-green-700 dark:text-green-300 line-through"
                    : "text-blue-900 dark:text-blue-100 font-medium"
                }`}
              >
                {step.label}
              </span>
              {!step.done && <ChevronRight className="w-4 h-4 text-blue-400" />}
            </button>
          ))}
        </div>
      </div>
    </Card>
  );
}
