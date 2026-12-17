import i18n from './config';
const messages = {
  en: { Today:'Today', Weekly:'Weekly', Monthly:'Monthly', This_Week:'This Week', This_Month:'This Month',
    Jobs_Completed_Today:'Jobs Completed Today', Earnings_period:'Earnings period', Not_ranked:'Not ranked',
    Earnings_ranking_uses_completed_bookings_in_IST_Equal_earnings_share_a_rank:'Earnings ranking uses completed bookings in IST. Equal earnings share a rank.',
    Earnings_are_unavailable_Please_retry:'Earnings are unavailable. Please retry.', Retry:'Retry',
    No_workers_in_your_community:'No workers in your community.', Elite:'Elite', Pro:'Pro', Rising:'Rising', Standard:'Standard' },
  hi: { Today:'आज', Weekly:'साप्ताहिक', Monthly:'मासिक', This_Week:'इस हफ़्ते', This_Month:'इस महीने',
    Jobs_Completed_Today:'आज पूरे किए गए काम', Earnings_period:'कमाई की अवधि', Not_ranked:'रैंक नहीं है',
    Earnings_ranking_uses_completed_bookings_in_IST_Equal_earnings_share_a_rank:'कमाई की रैंकिंग भारतीय समय के अनुसार पूरे किए गए कामों पर है। बराबर कमाई की रैंक समान है।',
    Earnings_are_unavailable_Please_retry:'कमाई उपलब्ध नहीं है। फिर से कोशिश करें।', Retry:'फिर से कोशिश करें',
    No_workers_in_your_community:'आपकी कम्युनिटी में कोई कर्मचारी नहीं है।', Elite:'उत्कृष्ट', Pro:'कुशल', Rising:'उभरते हुए', Standard:'सामान्य' },
  te: { Today:'ఈరోజు', Weekly:'వారానికి', Monthly:'నెలకు', This_Week:'ఈ వారం', This_Month:'ఈ నెల',
    Jobs_Completed_Today:'ఈరోజు పూర్తయిన పనులు', Earnings_period:'సంపాదన కాలం', Not_ranked:'ర్యాంక్ లేదు',
    Earnings_ranking_uses_completed_bookings_in_IST_Equal_earnings_share_a_rank:'భారత కాలమానం ప్రకారం పూర్తయిన పనుల సంపాదనతో ర్యాంకింగ్ ఉంటుంది. సమాన సంపాదనకు ఒకే ర్యాంక్.',
    Earnings_are_unavailable_Please_retry:'సంపాదన అందుబాటులో లేదు. మళ్లీ ప్రయత్నించండి.', Retry:'మళ్లీ ప్రయత్నించండి',
    No_workers_in_your_community:'మీ కమ్యూనిటీలో వర్కర్లు లేరు.', Elite:'అత్యుత్తమ', Pro:'నిపుణ', Rising:'ఎదుగుతున్న', Standard:'సాధారణ' },
};
for (const [language, worker] of Object.entries(messages)) i18n.addResourceBundle(language,'translation',{worker},true,true);