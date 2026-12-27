/** Critical alert text travels with the other small worker message bundles. */
const rows = [
  ["BOOKING CANCELLED", "बुकिंग रद्द हो गई", "బుకింగ్ రద్దు చేయబడింది"],
  ["OK, Understood", "ठीक है, समझ गया", "సరే, అర్థమైంది"],
  ["Booking ID", "बुकिंग आईडी", "బుకింగ్ ID"],
  ["Do not go to the flat", "फ्लैट पर न जाएं", "ఫ్లాట్‌కు వెళ్లవద్దు"],
  ["This booking was cancelled after work started", "काम शुरू होने के बाद यह बुकिंग रद्द हुई", "పని ప్రారంభమైన తర్వాత ఈ బుకింగ్ రద్దు చేయబడింది"],
  ["Contact Support", "सपोर्ट से संपर्क करें", "సపోర్ట్‌ను సంప్రదించండి"],
] as const;
export const cancellationMessages = Object.fromEntries((["en", "hi", "te"] as const).map((language, index) => [language,
  Object.fromEntries(rows.map(row => [row[0].replace(/[^a-zA-Z0-9]+/g, "_").replace(/^_|_$/g, ""), row[index]])),
])) as Record<"en" | "hi" | "te", Record<string, string>>;