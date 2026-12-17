import '@/i18n/performanceScoreHistoryMessages';
import { useTranslation } from 'react-i18next';
import { displayLocale } from '@/i18n/display';
import { SCORE_REASON_KEYS, scoreDelta, type ScoreChange } from '@/lib/performanceScoreHistory';
const COMPONENT:Record<string,string>={completed:'completedComponent',online:'onlineComponent',rating:'ratingComponent',recent:'recentComponent',topRating:'topRatingComponent',connection:'connectionComponent',penalties:'penaltiesComponent',limit_adjustment:'limit'};
export default function ScoreHistoryEntry({entry,compact=false}:{entry:ScoreChange;compact?:boolean}) {
 const {t}=useTranslation();const text=(k:string)=>t(`scoreHistory.${k}`);
 const reason=SCORE_REASON_KEYS[entry.reason_code]??'recalculation';
 return <li className="rounded-xl border border-border bg-background p-3 space-y-2">
  <div className="flex items-start justify-between gap-3"><span className="text-sm font-semibold">{text(reason)}</span><span className={`shrink-0 font-bold tabular-nums ${entry.difference.startsWith('-')?'text-destructive':'text-emerald-600 dark:text-emerald-400'}`}>{scoreDelta(entry.difference)}</span></div>
  <time dateTime={entry.server_at} className="block text-xs text-muted-foreground">{new Date(entry.server_at).toLocaleString(displayLocale(),{timeZone:'Asia/Kolkata',day:'numeric',month:'short',year:'numeric',hour:'numeric',minute:'2-digit'})} IST</time>
  {!compact && <><dl className="grid grid-cols-2 gap-2 text-xs"><div><dt className="text-muted-foreground">{text('previous')}</dt><dd className="font-semibold tabular-nums">{entry.previous_score}</dd></div><div><dt className="text-muted-foreground">{text('updated')}</dt><dd className="font-semibold tabular-nums">{entry.updated_score}</dd></div></dl>
  <p className="text-xs text-muted-foreground">{text('reason')}: {text(`${reason}Body`)}</p>
  {entry.reason_codes.length>1 && <ul className="list-disc pl-4 text-xs text-muted-foreground space-y-1">{entry.reason_codes.map(k=><li key={k}>{text(`${SCORE_REASON_KEYS[k]??'recalculation'}Body`)}</li>)}</ul>}
  {entry.booking_id && <p className="break-all text-xs text-muted-foreground">{text('booking')}: {entry.booking_id}</p>}
  {Object.keys(entry.component_changes).length>0 && <details className="text-xs"><summary className="cursor-pointer font-medium">{text('components')}</summary><dl className="mt-2 space-y-1">{Object.entries(entry.component_changes).map(([key,c])=><div key={key} className="flex justify-between gap-2"><dt>{text(COMPONENT[key]??'recalculation')}</dt><dd className="tabular-nums">{c.previous===null?'—':c.previous} → {c.updated}{c.difference!==null?` (${scoreDelta(c.difference)})`:''}</dd></div>)}</dl>{Object.values(entry.component_changes).some(c=>c.previous===null)&&<p className="mt-2 text-muted-foreground">{text('unknown')}</p>}<p className="mt-2 text-muted-foreground">{text('exact')}</p></details>}
  </>}
 </li>;
}
