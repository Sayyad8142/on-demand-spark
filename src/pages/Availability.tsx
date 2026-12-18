import { displayText, useWorkerLanguage, serviceLabel, displayLocale } from "@/i18n/display";
import { useState, useEffect, useCallback, useRef } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { ArrowUpRight, ArrowDownRight, Info } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { useServicePricing } from "@/hooks/useServicePricing";
import { surgeBySlot, surgeServices, serviceSurgeApplicability } from "@/lib/availabilitySurge";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useTranslation } from "react-i18next";
import BottomNav from "@/components/BottomNav";
import GuideSpeakerButton from "@/components/availability/GuideSpeakerButton";
import { useAvailabilityGuide } from "@/hooks/useAvailabilityGuide";
import { availabilityGuideTexts } from "@/lib/availabilityVoice";
import { errorMessage } from "@/lib/errorMessage";
type DayKey = 0 | 1 | 2 | 3 | 4 | 5 | 6;
type Slot = {
  label: string;
  start: string;
  end: string;
  selected: boolean;
};
const DAY_KEYS = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"];
const DAY_SHORT_KEYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];

// Generate 30-min slots from 7:00 AM to 7:00 PM
const generateSlots = (endHour: number = 19): Slot[] => {
  const slots: Slot[] = [];
  for (let hour = 7; hour < endHour; hour++) {
    for (let min = 0; min < 60; min += 30) {
      const h = hour.toString().padStart(2, "0");
      const m = min.toString().padStart(2, "0");

      // Convert to 12-hour format for label
      const hour12 = hour > 12 ? hour - 12 : hour === 0 ? 12 : hour;
      const period = hour >= 12 ? "PM" : "AM";
      const label = `${hour12}:${m} ${period}`;
      slots.push({
        label,
        start: `${h}:${m}:00`,
        end: `${String(hour + (min === 30 ? 1 : 0)).padStart(2, "0")}:${min === 30 ? "00" : "30"}:00`,
        selected: false
      });
    }
  }
  return slots;
};

const generateInitialWeekData = (endHour: number = 19): Record<DayKey, Slot[]> => ({
  0: generateSlots(endHour),
  1: generateSlots(endHour),
  2: generateSlots(endHour),
  3: generateSlots(endHour),
  4: generateSlots(endHour),
  5: generateSlots(endHour),
  6: generateSlots(endHour)
});

export default function Availability() {
  useWorkerLanguage();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const fromSignup = searchParams.get("from") === "signup" || searchParams.get("setup") === "1";
  const {
    toast
  } = useToast();
  const toastRef = useRef(toast);
  toastRef.current = toast;
  const {
    user
  } = useAuth();
  const { t } = useTranslation();
  // Informational only: surge hints never affect selection or saving.
  const pricing = useServicePricing(user?.id, "");
  const [surgeCommunityId, setSurgeCommunityId] = useState("");
  const [qualifiedServices, setQualifiedServices] = useState<string[]>([]);
  const surgeCommunities = (pricing.data?.communities ?? []).filter(c => surgeServices(c).length > 0);
  const surgeCommunity = surgeCommunities.find(c => c.id === surgeCommunityId) ?? surgeCommunities[0] ?? null;
  const surgeServiceList = surgeServices(surgeCommunity).filter(service => qualifiedServices.includes(service));
  const surgeMaps = surgeServiceList.map(service => ({ service, amounts: surgeBySlot(surgeCommunity, service) }));
  const showSurge = !pricing.error && surgeMaps.some(({ amounts }) => amounts.size > 0);
  const spokenSurgeServices = showSurge ? surgeMaps.filter(({ amounts }) => amounts.size > 0).map(({ service }) => ({
    service, ...serviceSurgeApplicability(surgeCommunity, service),
  })) : [];
  const guide = useAvailabilityGuide({
    texts: availabilityGuideTexts(spokenSurgeServices),
    onResult: (r) => {
      if (r === "unavailable") toastRef.current({ description: t("availability.voiceUnavailable") });
      else if (r === "fallback_english") toastRef.current({ description: t("availability.voiceEnglishOnly") });
    },
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [weekData, setWeekData] = useState<Record<DayKey, Slot[]>>(generateInitialWeekData());
  const [activeDay, setActiveDay] = useState<DayKey>(new Date().getDay() === 0 ? 6 : new Date().getDay() - 1 as DayKey);
  const [workerId, setWorkerId] = useState<string | null>(null);
  // UI-only: while on, edits to the open day are mirrored to every day (same data as "copy to all").
  const [sameEveryDay, setSameEveryDay] = useState(false);

  const getDayName = (index: number) => t(`availability.days.${DAY_KEYS[index]}`);
  const getDayShort = (index: number) => t(`availability.daysShort.${DAY_SHORT_KEYS[index]}`);

  const loadAvailability = useCallback(async (workerIdToLoad: string, endHour: number = 19) => {
    try {
      const {
        data,
        error
      } = await supabase.from("worker_availability").select("day_of_week, slots").eq("worker_id", workerIdToLoad).order("day_of_week");
      if (error) throw error;
      if (data && data.length > 0) {
        // Start fresh - all slots unselected with correct end hour
        const newWeekData: Record<DayKey, Slot[]> = generateInitialWeekData(endHour);

        // Mark only the saved slots as selected
        data.forEach((row: { day_of_week: number; slots: string[] | null }) => {
          const dayKey = row.day_of_week as DayKey;
          if (row.slots && Array.isArray(row.slots)) {
            const savedSlots = new Set(row.slots.map((s: string) => String(s).length === 5 ? `${s}:00` : String(s)));
            newWeekData[dayKey] = newWeekData[dayKey].map(slot => ({
              ...slot,
              selected: savedSlots.has(slot.start)
            }));
          }
        });
        setWeekData(newWeekData);
      } else {
        // First-time worker: nothing pre-selected — they must choose and save.
        setWeekData(generateInitialWeekData(endHour));
      }
    } catch (error: unknown) {
      console.error("Error loading availability:", error);
      toastRef.current({
        title: displayText("Error"),
        description: displayText("Failed to load your availability"),
        variant: "destructive"
      });
    } finally {
      setLoading(false);
    }
  }, []);

  const loadWorkerAndAvailability = useCallback(async () => {
    if (!user) return;

    try {
      // First try to fetch worker by user_id
      let { data: workerData, error: workerError } = await supabase
        .from("workers")
        .select("id, service_types")
        .eq("user_id", user.id)
        .maybeSingle();

      // If not found by user_id, try by worker id (for legacy workers where id = user_id)
      if (!workerData && !workerError) {
        const result = await supabase
          .from("workers")
          .select("id, service_types")
          .eq("id", user.id)
          .maybeSingle();
        workerData = result.data;
        workerError = result.error;
      }

      // If still not found, attempt to auto-create the worker row from auth claims
      if (!workerData && !workerError) {
        const { error: ensureError } = await supabase.rpc('ensure_worker_profile');
        if (ensureError) {
          console.error('❌ ensure_worker_profile failed:', ensureError);
        } else {
          // Retry fetch
          let retry = await supabase
            .from("workers")
            .select("id, service_types")
            .eq("user_id", user.id)
            .maybeSingle();

          if (!retry.data && !retry.error) {
            retry = await supabase
              .from("workers")
              .select("id, service_types")
              .eq("id", user.id)
              .maybeSingle();
          }

          workerData = retry.data;
          workerError = retry.error;
        }
      }

      if (workerError) throw workerError;

      if (workerData) {
        setWorkerId(workerData.id);
        setQualifiedServices(workerData.service_types ?? []);
        
        const endHour = 19;
        setWeekData(generateInitialWeekData(endHour));
        
        await loadAvailability(workerData.id, endHour);
      } else {
        // No worker record found
        toastRef.current({
          title: displayText("Error"),
          description: displayText("Worker profile not found"),
          variant: "destructive"
        });
        setLoading(false);
      }
    } catch (error: unknown) {
      console.error("Error loading worker:", error);
      toastRef.current({
        title: displayText("Error"),
        description: displayText("Failed to load your profile"),
        variant: "destructive"
      });
      setLoading(false);
    }
  }, [user, loadAvailability]);

  useEffect(() => {
    void loadWorkerAndAvailability();
  }, [loadWorkerAndAvailability]);

  const mirror = (prev: Record<DayKey, Slot[]>, day: DayKey): Record<DayKey, Slot[]> => {
    if (!sameEveryDay) return prev;
    const out = { ...prev };
    for (let d = 0; d < 7; d++) out[d as DayKey] = prev[day].map(s => ({ ...s }));
    return out;
  };
  const toggleSameEveryDay = () => {
    if (!sameEveryDay) copyToAllDays(activeDay);
    setSameEveryDay(v => !v);
  };
  const toggleSlot = (day: DayKey, index: number) => {
    setWeekData(prev => mirror({
      ...prev,
      [day]: prev[day].map((slot, i) => i === index ? {
        ...slot,
        selected: !slot.selected
      } : slot)
    }, day));
  };
  const selectAllDay = (day: DayKey) => {
    setWeekData(prev => mirror({
      ...prev,
      [day]: prev[day].map(slot => ({
        ...slot,
        selected: true
      }))
    }, day));
  };
  const clearDay = (day: DayKey) => {
    setWeekData(prev => mirror({
      ...prev,
      [day]: prev[day].map(slot => ({
        ...slot,
        selected: false
      }))
    }, day));
  };
  const copyToAllDays = (sourceDay: DayKey) => {
    const sourceSlots = weekData[sourceDay];
    const newWeekData = {
      ...weekData
    };
    for (let day = 0; day < 7; day++) {
      newWeekData[day as DayKey] = sourceSlots.map(slot => ({
        ...slot
      }));
    }
    setWeekData(newWeekData);
    toastRef.current({
      title: t('availability.copied'),
      description: t('availability.copiedDesc')
    });
  };
  const selectAllWeek = () => {
    const newWeekData = {
      ...weekData
    };
    for (let day = 0; day < 7; day++) {
      newWeekData[day as DayKey] = newWeekData[day as DayKey].map(slot => ({
        ...slot,
        selected: true
      }));
    }
    setWeekData(newWeekData);
  };
  const clearAllWeek = () => {
    setWeekData(generateInitialWeekData());
  };
  const saveAvailability = async () => {
    if (!workerId) {
      toastRef.current({
        title: displayText("Error"),
        description: displayText("Worker profile not found"),
        variant: "destructive"
      });
      return;
    }

    // Check if at least one slot is selected
    const hasAnySlot = Object.values(weekData).some(slots => slots.some(s => s.selected));
    if (!hasAnySlot) {
      toastRef.current({
        title: t('availability.noSlotsError'),
        description: displayText("Please select at least one time slot to continue."),
        variant: "destructive"
      });
      return;
    }
    setSaving(true);
    try {
      // Use upsert to avoid duplicate key errors
      const dayRecords = [];
      for (let day = 0; day < 7; day++) {
        const selectedSlots = weekData[day as DayKey].filter(s => s.selected).map(s => s.start);
        dayRecords.push({
          worker_id: workerId,
          day_of_week: day,
          slots: selectedSlots.length > 0 ? selectedSlots : []
        });
      }
      const {
        error
      } = await supabase.from("worker_availability").upsert(dayRecords, {
        onConflict: 'worker_id,day_of_week',
        ignoreDuplicates: false
      });
      if (error) throw error;
      toastRef.current({
        title: t('availability.saved'),
        description: t('availability.savedDesc')
      });

      // Redirect to home after saving
      navigate("/home");
    } catch (error: unknown) {
      console.error("Error saving availability:", error);
      toastRef.current({
        title: displayText("Error"),
        description: errorMessage(error, "Failed to save availability"),
        variant: "destructive"
      });
    } finally {
      setSaving(false);
    }
  };
  const getSummary = () => {
    const summary: string[] = [];
    weekData[activeDay].forEach((slot, i, arr) => {
      if (slot.selected) {
        const isFirst = i === 0 || !arr[i - 1].selected;
        const isLast = i === arr.length - 1 || !arr[i + 1].selected;
        if (isFirst) {
          const endSlot = arr.find((s, idx) => idx > i && !s.selected);
          const endTime = endSlot ? arr[endSlot ? arr.indexOf(endSlot) - 1 : i].label : arr[arr.length - 1].label;
          summary.push(`${slot.label}–${endTime}`);
        }
      }
    });
    return summary.length > 0 ? summary.join(", ") : t('availability.noSlotsSelected');
  };
  if (loading) {
    return <div className="min-h-screen bg-background flex items-center justify-center">
        <p className="text-muted-foreground">{t('common.loading')}</p>
      </div>;
  }
  const slots = weekData[activeDay];
  const fmt = (label: string) => label.replace('AM', displayText('AM')).replace('PM', displayText('PM'));
  const SECTIONS: { key: string; from: number; to: number }[] = [
    { key: "morning", from: 7, to: 12 },
    { key: "afternoon", from: 12, to: 17 },
    { key: "evening", from: 17, to: 19 },
  ];
  const slotHour = (s: Slot) => Number(s.start.slice(0, 2));
  const endLabel = (i: number) => {
    const next = slots[i + 1];
    if (next) return next.label;
    const [h, m] = slots[i].end.split(":").map(Number);
    const hh = h > 12 ? h - 12 : h;
    return `${hh}:${String(m).padStart(2, "0")} ${h >= 12 ? "PM" : "AM"}`;
  };

  const Toggle = ({ on }: { on: boolean }) => (
    <span aria-hidden className={`relative inline-flex h-6 w-11 shrink-0 rounded-full transition-colors ${on ? "bg-success" : "bg-muted"}`}>
      <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-background shadow-sm transition-transform ${on ? "translate-x-[22px]" : "translate-x-0.5"}`} />
    </span>
  );

  return (
    <div className="h-[100dvh] flex flex-col bg-background overflow-hidden">
      <div className="flex-1 overflow-y-auto min-h-0">
        <header className="px-4 pt-5 pb-3" style={{ paddingTop: "calc(1.25rem + env(safe-area-inset-top, 0px))" }}>
          <div className="flex items-center justify-between gap-3">
            <h1 className="text-[22px] font-semibold tracking-tight text-foreground leading-tight">
              {t('availability.title')}
            </h1>
            <GuideSpeakerButton state={guide.state} onPress={guide.toggle} />
          </div>
        </header>

        {fromSignup && (
          <div className="px-5 pb-3">
            <div className="rounded-xl px-3.5 py-2.5 border border-success/30 bg-success/5">
              <div className="flex items-center gap-3">
                <p className="flex-1 text-[13px] text-foreground/80 leading-snug">
                  {displayText("Welcome to Didi Now! Please select your working hours to start receiving bookings.")}
                </p>
                <GuideSpeakerButton state={guide.state} onPress={guide.toggle} />
              </div>
            </div>
          </div>
        )}

        {/* Select Days */}
        <section className="px-4 pt-2">
          <div className="flex items-center justify-between flex-wrap gap-2 mb-3">
            <h2 className="text-[15px] font-semibold text-foreground">{t('availability.selectDaysTitle')}</h2>
            <button
              type="button"
              role="switch"
              aria-checked={sameEveryDay}
              onClick={toggleSameEveryDay}
              className="flex items-center gap-2 text-[13px] font-medium text-muted-foreground"
            >
              <span>{t('availability.copyToAll')}</span>
              <Toggle on={sameEveryDay} />
            </button>
          </div>
          <div className="flex gap-1.5">
            {[0, 1, 2, 3, 4, 5, 6].map((i) => {
              const active = activeDay === i;
              return (
                <button
                  key={i}
                  onClick={() => setActiveDay(i as DayKey)}
                  aria-pressed={active}
                  className={`flex-1 h-11 rounded-lg text-[12px] uppercase tracking-wide transition-colors border ${active ? "bg-success text-success-foreground border-success font-semibold" : "bg-background text-muted-foreground border-border font-medium"}`}
                >
                  {getDayShort(i)}
                </button>
              );
            })}
          </div>
        </section>

        {/* Working time slots */}
        <section className="px-4 pt-3 pb-3">
          <div className="flex items-center justify-between flex-wrap gap-2 mb-1">
            <h2 className="text-[15px] font-semibold text-foreground">{getDayName(activeDay)}</h2>
            <div className="flex gap-1.5">
              <button onClick={() => selectAllDay(activeDay)} className="h-8 px-3 rounded-md border border-success/40 text-success text-[12px] font-semibold">
                {t('availability.selectAll')}
              </button>
              <button onClick={() => clearDay(activeDay)} className="h-8 px-3 rounded-md border border-border text-muted-foreground text-[12px] font-semibold">
                {t('availability.clear')}
              </button>
            </div>
          </div>
          {showSurge && <div className="mt-1.5 flex items-center gap-1.5 text-[11px] text-muted-foreground">
            <p className="min-w-0 flex-1 leading-snug">{t('availability.surgeCompactNote')}</p>
            <Dialog>
              <DialogTrigger asChild>
                <button type="button" aria-label={t('availability.surgeInfoOpen')} className="-my-1 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus:outline-none focus:ring-2 focus:ring-ring">
                  <Info aria-hidden="true" className="h-4 w-4" />
                </button>
              </DialogTrigger>
              <DialogContent className="w-[calc(100%-2rem)] max-w-sm rounded-2xl p-5">
                <DialogHeader className="pr-6 text-left">
                  <DialogTitle>{t('availability.surgeInfoTitle')}</DialogTitle>
                  <DialogDescription className="sr-only">{t('availability.surgeCompactNote')}</DialogDescription>
                </DialogHeader>
                <div className="space-y-3 text-[13px] leading-relaxed text-foreground">
                  {surgeMaps.filter(({ amounts }) => amounts.size > 0).map(({ service }) => {
                    const a = serviceSurgeApplicability(surgeCommunity, service);
                    return <p key={service}><span className="font-semibold">{serviceLabel(service)}:</span> {t(a.scheduled && a.instant ? 'availability.surgeServiceBoth' : a.scheduled ? 'availability.surgeServiceScheduled' : 'availability.surgeServiceInstant')}</p>;
                  })}
                  <p className="font-medium text-success">{t('availability.surgeGreenNote')}</p>
                  <p className="font-medium text-warning">{t('availability.surgeOrangeNote')}</p>
                  <p className="text-muted-foreground">{t('availability.surgeEstimateNote')}</p>
                </div>
              </DialogContent>
            </Dialog>
          </div>}

            {!pricing.error && surgeCommunities.length > 1 && <div className="flex flex-wrap gap-1.5 pt-1">
              {surgeCommunities.map(c => <button key={c.id} type="button" aria-pressed={c.id === surgeCommunity?.id}
                onClick={() => setSurgeCommunityId(c.id)}
                className={`rounded-md border px-2 py-1 text-xs ${c.id === surgeCommunity?.id ? "border-primary text-primary bg-primary/5" : "border-border"}`}>{c.name}</button>)}
            </div>}
          <div className="space-y-3 mt-2">
            {SECTIONS.map(sec => (
              <div key={sec.key} className="rounded-xl bg-muted/40 p-1">
                <h3 className="px-2 pt-1 pb-1.5 text-[12px] font-semibold uppercase tracking-wide text-muted-foreground">
                  {t(`availability.${sec.key}`)}
                </h3>
                <div className="space-y-1">
                  {slots.map((slot, i) => {
                    if (slotHour(slot) < sec.from || slotHour(slot) >= sec.to) return null;
                    const hints = showSurge ? surgeMaps.flatMap(({ service, amounts }) => {
                      const amount = amounts.get(slot.start);
                      return amount ? [{ service, amount }] : [];
                    }) : [];
                    return (
                      <button
                        key={i}
                        type="button"
                        role="switch"
                        aria-checked={slot.selected}
                        onClick={() => toggleSlot(activeDay, i)}
                        className="w-full flex items-center gap-2 rounded-lg bg-background px-2.5 py-1.5 min-h-11 text-left"
                      >
                        <span className="flex-1 min-w-0">
                          <span className="block text-[13px] font-semibold tabular-nums text-foreground">
                            <span>{fmt(slot.label)}</span><span> – {fmt(endLabel(i))}</span>
                          </span>
                          {hints.length > 0 && <span className="mt-1 flex max-w-full flex-wrap items-center gap-x-2.5 gap-y-1">
                            {hints.map(({ service, amount }) => <span key={service}
                              className={`inline-flex max-w-full items-center gap-0.5 whitespace-nowrap rounded-md px-1.5 py-1 text-[11px] font-semibold leading-none ${amount > 0 ? "bg-success/10 text-success" : "bg-warning/10 text-warning"}`}>
                              {amount > 0 ? <ArrowUpRight aria-hidden="true" className="h-3 w-3 shrink-0" /> : <ArrowDownRight aria-hidden="true" className="h-3 w-3 shrink-0" />}
                              <span>{t(`availability.surgeServiceShort.${service}`)} {t(amount > 0 ? 'availability.surgeExtra' : 'availability.surgeLess', { amount: Math.abs(amount).toLocaleString(displayLocale()) })}</span>
                            </span>)}
                          </span>}
                        </span>
                        <Toggle on={slot.selected} />
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Save Button — fixed above bottom nav */}
      <div
        className="px-5 pt-3 pb-3 bg-background border-t border-border"
        style={{ marginBottom: 'calc(4rem + env(safe-area-inset-bottom, 0px))' }}
      >
        <Button onClick={saveAvailability} disabled={saving} className="w-full h-12 rounded-xl text-[15px] font-semibold bg-success text-success-foreground hover:bg-success/90">
          {saving ? t('availability.saving') : t('availability.saveAvailability')}
        </Button>
      </div>

      <BottomNav />
    </div>
  );
}
