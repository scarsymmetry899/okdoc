import { freshShareExpiry } from "./share-link";
import { createDemoBoardCases } from "./demo-board-seed";
import { applySampleDocuments } from "./sample-documents";
import {
  SAMPLE_LAB_ANANYA_SVG,
  SAMPLE_LAB_LAKSHMI_SVG,
  SAMPLE_LAB_RAMESH_SVG,
  SAMPLE_WOUND_RAMESH_SVG,
} from "./sample-assets";
import { PatientCase } from "./types";

export const DEFAULT_DOCTOR_NAME = "Dr. Arvind Kulkarni, MD";
export const DEFAULT_CLINIC_NAME = "Swasthya OPD & Tele-Clinic";
export const DEFAULT_TIMINGS =
  "Mon–Sat · 10:00 AM – 1:30 PM (OPD) & 6:00 PM – 7:30 PM (Tele-consult)";

export function createSeedCases(): PatientCase[] {
  const now = Date.now();
  const minsAgo = (m: number) => new Date(now - m * 60 * 1000).toISOString();
  const daysAgo = (d: number) =>
    new Date(now - d * 24 * 60 * 60 * 1000).toISOString();

  const seeded: PatientCase[] = [
    {
      id: "case-ramesh-kumar",
      shareToken: "ramesh-kumar-4f8b2a9c1e6d",
      name: "Ramesh Kumar",
      age: 54,
      gender: "M",
      preferredLanguage: "hi",
      phone: "+91 98480 11234",
      email: "ramesh.kumar@example.in",
      telegramChatId: "",
      visitType: "teleconsult",
      doctorName: DEFAULT_DOCTOR_NAME,
      clinicName: DEFAULT_CLINIC_NAME,
      availableTimings: DEFAULT_TIMINGS,
      nextFollowUp: "Thu, 3 Dec 2026 · 6:00 PM",
      status: "needs_reply",
      lastActivityAt: minsAgo(14),
      lastPreview:
        "Doctor saab, pair ke ghav pe halka dard hai, HbA1c 8.4 aaya hai...",
      patientBrief: {
        vitalsSummary: "BP 134/84 mmHg · Temp 98.4°F · SpO2 98% · Wt 74 kg",
        allergies: "No known drug allergies (NKDA)",
        chiefComplaintBrief:
          "Day 5 diabetic foot ulcer check · mild ankle soreness · new HbA1c 8.4% & FBS 164 mg/dL uploaded",
        updatedAt: minsAgo(20),
      },
      consultationSessions: [],
      sampleDictations: [
        {
          label: "Hinglish Tele-consult (Foot Ulcer + HbA1c)",
          text: "Ramesh ji ka HbA1c 8.4 percent hai aur fasting sugar 164 hai. Right foot ulcer day 5 photo clean hai, granulation accha dikh raha hai, infection badha nahi hai. Metformin 500 mg plus Glimepiride 1 mg combo subah nashte se pehle aur raat khane ke baad 1-0-1 chalayenge 30 din ke liye. Augmentin 625 mg 1-0-1 khane ke baad sirf 3 din aur continue karein. Daily betadine aur normal saline dressing karein aur tight chappal avoid karein. Next follow up Thursday 3 December shaam 6 se 7:30 tele-consult mein rakhte hain. Agar pair mein sujan badhe, pus aaye, ya bukhar aaye toh turant clinic ya emergency aayein.",
        },
        {
          label: "Quick Dressing Adjustment (Short)",
          text: "Ramesh Kumar foot ulcer healing well, no pus. Continue Glycomet GP1 1-0-0 before breakfast for 30 days, Mupirocin ointment local application twice daily for 7 days. Repeat fasting sugar before next review on Saturday 10 AM to 1 PM OPD. Red flags: fever, spreading redness, foul smell.",
        },
      ],
      attachments: [
        {
          id: "att-ramesh-lab",
          title: "HbA1c & Glycemic Profile (Nov 2026)",
          kind: "lab_pdf",
          fileName: "HbA1c_Lipid_Panel_Nov2026.pdf",
          mimeType: "image/svg+xml",
          dataUrl: SAMPLE_LAB_RAMESH_SVG,
          uploadedAt: minsAgo(25),
          testCategory: "diabetes_hba1c",
          testStatus: "completed",
          uploadedBy: "patient",
          summaryTag: "HbA1c 8.4% · FBS 164 mg/dL",
          highlights: [
            "HbA1c: 8.4% (High — target <7.0%)",
            "Fasting Glucose: 164 mg/dL",
            "Creatinine: 0.98 mg/dL (Normal)",
          ],
          aiInsights:
            "Glycemic control remains elevated (HbA1c 8.4%, FBS 164 mg/dL) with preserved kidney function (Creatinine 0.98 mg/dL), supporting safe oral hypoglycemic intensification.",
        },
        {
          id: "att-ramesh-wound",
          title: "Right Foot Ulcer · Day 5 Dressing Photo",
          kind: "wound_photo",
          fileName: "Foot_Ulcer_Dressing_Day5.jpg",
          mimeType: "image/svg+xml",
          dataUrl: SAMPLE_WOUND_RAMESH_SVG,
          uploadedAt: minsAgo(16),
          testCategory: "wound_photo",
          testStatus: "completed",
          uploadedBy: "patient",
          summaryTag: "Day 5 Photo · Granulation",
          aiInsights:
            "Clean granulation tissue visible at ulcer base with no frank purulence; continue saline dressing and off-loading footwear.",
        },
      ],
      messages: [
        {
          id: "msg-ramesh-1",
          sender: "patient",
          text: "Namaste Doctor saab, naya HbA1c report aur aaj subah ka foot dressing photo bheja hai. Pair ke ghav pe halka dard hai — kya dawai badalni hai aur dressing roz karein?",
          sentAt: minsAgo(14),
          channel: "whatsapp_legacy",
        },
      ],
      visits: [
        {
          id: "visit-ramesh-prev",
          createdAt: daysAgo(5),
          updatedAt: daysAgo(5),
          sentAt: daysAgo(5),
          status: "sent",
          sourceMode: "opd",
          aiEngine: "gemini",
          rawDictation:
            "Ramesh 54M diabetic foot superficial ulcer right medial malleolus. Started Augmentin 625 BD for 5 days, daily saline dressing, off-loading footwear. Review with HbA1c in 5 days.",
          dispatchHistory: [
            {
              id: "disp-ramesh-1",
              channel: "telegram",
              sentAt: daysAgo(5),
              recipient: "Telegram Patient Chat",
              language: "hi",
              mode: "preview",
            },
          ],
          structured: {
            chiefComplaint:
              "Superficial diabetic foot ulcer on right ankle (3 days), Type 2 Diabetes follow-up",
            diagnosis:
              "Type 2 Diabetes Mellitus with healing superficial neuropathic foot ulcer",
            medicines: [
              {
                id: "med-r-1",
                name: "Tab. Augmentin 625 mg",
                dose: "625 mg",
                frequencyCode: "1-0-1",
                timing: {
                  morning: true,
                  afternoon: false,
                  night: true,
                  relation: "after_food",
                },
                duration: "5 days",
                instructions: "Complete full antibiotic course after meals",
              },
              {
                id: "med-r-2",
                name: "Mupirocin 2% Ointment",
                dose: "Topical thin layer",
                frequencyCode: "1-0-1",
                timing: {
                  morning: true,
                  afternoon: false,
                  night: true,
                  relation: "anytime",
                },
                duration: "7 days",
                instructions: "Apply after saline cleaning and sterile gauze",
              },
            ],
            followUpDate: "Thu, 3 Dec 2026 · 6:00 PM",
            consultTimings: DEFAULT_TIMINGS,
            nextSteps: [
              "Daily normal saline cleaning & sterile dry dressing",
              "Wear soft cushioned footwear; avoid walking barefoot",
            ],
            testsOrdered: ["HbA1c", "Fasting Blood Glucose", "Serum Creatinine"],
            redFlags: [
              "Fever or chills",
              "Increasing redness, pus discharge, or foul smell from wound",
            ],
            lowConfidenceFields: [],
            doctorApproved: true,
            summaries: {
              en: {
                language: "en",
                greeting: "Hello Ramesh ji,",
                summaryText:
                  "Your foot wound needs daily clean dressing and a 5-day antibiotic course to prevent infection. Please get your HbA1c sugar test done before our next check-in.",
                careInstructions: [
                  "Clean the wound daily with normal saline and cover with clean sterile gauze.",
                  "Do not walk barefoot; wear soft off-loading sandals.",
                ],
                medicineGuide: [
                  {
                    name: "Tab. Augmentin 625 mg",
                    dose: "1 tablet",
                    scheduleText: "Morning & Night after food",
                    timingSlots: ["morning", "night"],
                    relationText: "After food",
                    durationText: "5 days",
                    durationDays: 5,
                    instructions: "Do not skip doses",
                  },
                  {
                    name: "Mupirocin 2% Ointment",
                    dose: "Thin topical layer",
                    scheduleText: "Morning & Night",
                    timingSlots: ["morning", "night"],
                    relationText: "Anytime",
                    durationText: "7 days",
                    durationDays: 7,
                    instructions: "Apply after saline cleaning and sterile gauze",
                  },
                ],
                followUpNote: "Review on Thu, 3 Dec 2026 · 6:00 PM with HbA1c report",
                localizedDiagnosis: "Type 2 Diabetes Mellitus with healing superficial neuropathic foot ulcer",
                localizedFollowUp: "Thu, 3 Dec 2026 · 6:00 PM",
                localizedTimings: DEFAULT_TIMINGS,
                localizedTestsOrdered: ["HbA1c", "Fasting Blood Glucose", "Serum Creatinine"],
                localizedTestsCompleted: ["HbA1c & Glycemic Profile (Nov 2026)"],
                redFlagsTitle: "Go to hospital immediately if:",
                redFlags: [
                  "Fever or chills develop",
                  "Swelling, pus, or spreading redness around the wound",
                ],
              },
              hi: {
                language: "hi",
                greeting: "नमस्ते रमेश जी,",
                summaryText:
                  "आपके पैर के घाव को संक्रमण से बचाने के लिए रोज़ साफ़ ड्रेसिंग और 5 दिन की एंटीबायोटिक दवा ज़रूरी है। अगली जांच से पहले HbA1c और शुगर की रिपोर्ट करवाएं।",
                careInstructions: [
                  "रोज़ नॉर्मल सलाइन से घाव साफ़ करें और साफ़ पट्टी बांधें।",
                  "नंगे पैर न चलें और नरम चप्पल पहनें।",
                ],
                medicineGuide: [
                  {
                    name: "Tab. Augmentin 625 mg",
                    dose: "1 गोली",
                    scheduleText: "सुबह और रात खाना खाने के बाद",
                    timingSlots: ["morning", "night"],
                    relationText: "खाने के बाद",
                    durationText: "5 दिन",
                    durationDays: 5,
                    instructions: "पूरी खुराक समय पर लें",
                  },
                  {
                    name: "Mupirocin 2% Ointment",
                    dose: "हल्की परत लगाएं",
                    scheduleText: "सुबह और रात",
                    timingSlots: ["morning", "night"],
                    relationText: "कभी भी",
                    durationText: "7 दिन",
                    durationDays: 7,
                    instructions: "सलाइन से साफ़ करने के बाद लगाएं",
                  },
                ],
                followUpNote: "गुरुवार, 3 दिसंबर 2026 · शाम 6:00 बजे HbA1c रिपोर्ट के साथ मिलें",
                localizedDiagnosis: "डायबिटिक फुट अल्सर और टाइप 2 डायबिटीज़ फॉलो-अप",
                localizedFollowUp: "गुरुवार, 3 दिसंबर 2026 · शाम 6:00 बजे",
                localizedTimings: "सोम–शनि · सुबह 10:00 – दोपहर 1:30 (ओपीडी) व शाम 6:00 – 7:30 (टेली-कंसल्ट)",
                localizedTestsOrdered: ["HbA1c जांच", "फास्टिंग ब्लड शुगर", "सीरम क्रिएटिनिन"],
                localizedTestsCompleted: ["HbA1c और शुगर प्रोफ़ाइल (नवंबर 2026)"],
                redFlagsTitle: "तुरंत अस्पताल जाएं यदि:",
                redFlags: [
                  "तेज़ बुखार या ठंड लगे",
                  "घाव के पास सूजन, मवाद या लालिमा बढ़े",
                ],
              },
              te: {
                language: "te",
                greeting: "నమస్కారం రమేష్ గారు,",
                summaryText:
                  "మీ కాలి పుండు ఇన్ఫెక్షన్ రాకుండా ఉండటానికి రోజూ శుభ్రంగా డ్రెస్సింగ్ మరియు 5 రోజుల యాంటీబయాటిక్ అవసరం. తదుపరి పరీక్షకు ముందు HbA1c చేయించండి.",
                careInstructions: [
                  "రోజూ నార్మల్ సలైన్ తో పుండును శుభ్రం చేసి శుభ్రమైన గజ్ గుడ్డ కట్టండి.",
                  "చెప్పులు లేకుండా నడవకండి.",
                ],
                medicineGuide: [
                  {
                    name: "Tab. Augmentin 625 mg",
                    dose: "1 టాబ్లెట్",
                    scheduleText: "ఉదయం & రాత్రి భోజనం తర్వాత",
                    timingSlots: ["morning", "night"],
                    relationText: "భోజనం తర్వాత",
                    durationText: "5 రోజులు",
                    durationDays: 5,
                    instructions: "కోర్సు పూర్తిగా వాడండి",
                  },
                  {
                    name: "Mupirocin 2% Ointment",
                    dose: "పల్చని పొరగా రాయండి",
                    scheduleText: "ఉదయం & రాత్రి",
                    timingSlots: ["morning", "night"],
                    relationText: "ఎప్పుడైనా",
                    durationText: "7 రోజులు",
                    durationDays: 7,
                    instructions: "సలైన్‌తో శుభ్రం చేసిన తర్వాత రాయండి",
                  },
                ],
                followUpNote: "గురువారం, 3 డిసెంబర్ 2026 · సాయంత్రం 6:00 గంటలకు HbA1c రిపోర్టుతో కలవండి",
                localizedDiagnosis: "డయాబెటిక్ ఫుట్ అల్సర్ మరియు టైప్ 2 డయాబెటిస్ ఫాలో-అప్",
                localizedFollowUp: "గురువారం, 3 డిసెంబర్ 2026 · సాయంత్రం 6:00 గంటలు",
                localizedTimings: "సోమ–శని · ఉదయం 10:00 – మధ్యాహ్నం 1:30 (ఓపీడీ) & సాయంత్రం 6:00 – 7:30 (టెలి-కన్సల్ట్)",
                localizedTestsOrdered: ["HbA1c పరీక్ష", "ఫాస్టింగ్ బ్లడ్ షుగర్", "సీరం క్రియాటినిన్"],
                localizedTestsCompleted: ["HbA1c & షుగర్ రిపోర్ట్ (నవంబర్ 2026)"],
                redFlagsTitle: "వెంటనే ఆసుపత్రికి వెళ్ళండి:",
                redFlags: [
                  "జ్వరం లేదా చలి వస్తే",
                  "పుండు చుట్టూ వాపు, చీము లేదా ఎరుపు పెరిగితే",
                ],
              },
            },
          },
        },
      ],
    },
    {
      id: "case-lakshmi-devi",
      shareToken: "lakshmi-devi-9d3c7e1a5b82",
      name: "Lakshmi Devi",
      age: 42,
      gender: "F",
      preferredLanguage: "te",
      phone: "+91 99081 44567",
      email: "lakshmi.devi@example.in",
      telegramChatId: "",
      visitType: "opd",
      doctorName: DEFAULT_DOCTOR_NAME,
      clinicName: DEFAULT_CLINIC_NAME,
      availableTimings: DEFAULT_TIMINGS,
      nextFollowUp: "Pending approval · 6 weeks",
      status: "draft",
      lastActivityAt: minsAgo(42),
      lastPreview: "Draft note ready · TSH 7.8, persistent dry cough 10 days",
      patientBrief: {
        vitalsSummary: "BP 118/76 mmHg · Temp 98.6°F · SpO2 99% · Wt 61 kg",
        allergies: "No known allergies",
        chiefComplaintBrief:
          "10-day dry cough & fatigue; asking whether morning thyroid tablet dose needs titration after TSH 7.8",
        updatedAt: minsAgo(55),
      },
      consultationSessions: [],
      sampleDictations: [
        {
          label: "Tenglish OPD (Thyroid + Dry Cough)",
          text: "Lakshmi gariki 10 days nundi dry cough undi, fever ledu, chest clear ga undi, WBC normal 7600. Kani TSH 7.8 ki perigindi, mild hypothyroidism undi. Thyronorm 50 mcg roju morning empty stomach 1-0-0 start cheyali, coffee or breakfast 45 minutes tarvata teesukovali, 6 weeks tarvata repeat TSH. Dry cough kosam Levocetirizine plus Montelukast night okati 0-0-1 7 days, warm steam inhalation twice daily. Next visit 6 weeks tarvata Monday to Saturday morning 10 AM to 1:30 PM OPD lo chupinchukovali. Breathing difficulty, high fever, or chest pain vaste ventane hospital ki randi.",
        },
      ],
      attachments: [
        {
          id: "att-lakshmi-lab",
          title: "Thyroid Profile & CBC (28 Nov 2026)",
          kind: "lab_pdf",
          fileName: "Thyroid_CBC_Report.pdf",
          mimeType: "image/svg+xml",
          dataUrl: SAMPLE_LAB_LAKSHMI_SVG,
          uploadedAt: minsAgo(58),
          testCategory: "thyroid",
          testStatus: "completed",
          uploadedBy: "patient",
          summaryTag: "TSH 7.8 µIU/mL · Hb 11.4",
          highlights: [
            "TSH: 7.8 µIU/mL (Elevated)",
            "Free T4: 1.02 ng/dL (Normal)",
            "WBC: 7,600 /µL (Normal)",
          ],
          aiInsights:
            "Mildly elevated TSH (7.8 µIU/mL) with normal Free T4 and normal WBC count points to subclinical hypothyroidism without acute bacterial leukocytosis.",
        },
      ],
      messages: [
        {
          id: "msg-lakshmi-1",
          sender: "patient",
          text: "Doctor garu, thyroid report vachindi. Morning tablet dose marchala?",
          sentAt: minsAgo(48),
          channel: "portal",
        },
      ],
      visits: [
        {
          id: "visit-lakshmi-draft",
          createdAt: minsAgo(42),
          updatedAt: minsAgo(42),
          status: "draft",
          sourceMode: "opd",
          aiEngine: "gemini",
          rawDictation:
            "Lakshmi 42F OPD. TSH 7.8 elevated, CBC normal. Dry allergic cough 10 days, chest clear. Increase Thyronorm to 50 mcg empty stomach morning, add Montair LC night 7 days. Review with repeat TSH in 6 weeks.",
          dispatchHistory: [],
          structured: {
            chiefComplaint: "10-day dry cough & fatigue; TSH elevated at 7.8 µIU/mL",
            diagnosis:
              "Subclinical / Mild Hypothyroidism (needs dose titration) + Post-viral Airway Sensitivity",
            medicines: [
              {
                id: "med-l-1",
                name: "Tab. Thyronorm 50 mcg",
                dose: "50 mcg",
                frequencyCode: "1-0-0",
                timing: {
                  morning: true,
                  afternoon: false,
                  night: false,
                  relation: "before_food",
                },
                duration: "6 weeks",
                instructions:
                  "Take strictly on empty stomach with plain water; wait 45 mins before tea/breakfast",
                lowConfidence: true,
              },
              {
                id: "med-l-2",
                name: "Tab. Montair LC (Montelukast + Levocetirizine)",
                dose: "1 tablet",
                frequencyCode: "0-0-1",
                timing: {
                  morning: false,
                  afternoon: false,
                  night: true,
                  relation: "after_food",
                },
                duration: "7 days",
                instructions: "Take at bedtime for dry cough",
              },
            ],
            followUpDate: "After 6 weeks (with repeat TSH)",
            consultTimings: DEFAULT_TIMINGS,
            nextSteps: [
              "Steam inhalation twice daily for throat comfort",
              "Take iron/calcium supplements at least 4 hours after Thyronorm",
            ],
            testsOrdered: ["Repeat Serum TSH after 6 weeks"],
            redFlags: [
              "Shortness of breath or wheezing",
              "High-grade fever or blood-streaked sputum",
            ],
            lowConfidenceFields: ["medicines[0].dose"],
            doctorApproved: false,
            summaries: {
              en: {
                language: "en",
                greeting: "Hello Lakshmi garu,",
                summaryText:
                  "Your blood count is normal, and your thyroid level (TSH 7.8) is mildly high. We are starting Thyronorm 50 mcg every morning on an empty stomach and a bedtime tablet for your dry cough.",
                careInstructions: [
                  "Take Thyronorm first thing in the morning with water and wait 45 minutes before coffee or breakfast.",
                  "Do steam inhalation twice a day for your dry cough.",
                ],
                medicineGuide: [
                  {
                    name: "Tab. Thyronorm 50 mcg",
                    dose: "1 tablet",
                    scheduleText: "Morning empty stomach",
                    timingSlots: ["morning"],
                    relationText: "Before food",
                    durationText: "6 weeks",
                    instructions: "Wait 45 minutes before tea/breakfast",
                  },
                  {
                    name: "Tab. Montair LC",
                    dose: "1 tablet",
                    scheduleText: "Night after dinner",
                    timingSlots: ["night"],
                    relationText: "After food",
                    durationText: "7 days",
                    instructions: "Relieves dry cough",
                  },
                ],
                followUpNote: `Repeat TSH in 6 weeks and visit (${DEFAULT_TIMINGS})`,
                redFlagsTitle: "Go to hospital if:",
                redFlags: [
                  "Difficulty breathing or chest tightness",
                  "High fever develops",
                ],
              },
              hi: {
                language: "hi",
                greeting: "नमस्ते लक्ष्मी जी,",
                summaryText:
                  "आपका ब्लड टेस्ट सामान्य है, लेकिन थायरॉयड (TSH 7.8) थोड़ा बढ़ा हुआ है। सुबह खाली पेट Thyronorm 50 mcg और सूखी खांसी के लिए रात की दवा शुरू कर रहे हैं।",
                careInstructions: [
                  "थायरॉयड की गोली सुबह खाली पेट सादे पानी से लें और 45 मिनट तक चाय या नाश्ता न करें।",
                  "दिन में दो बार भाप लें।",
                ],
                medicineGuide: [
                  {
                    name: "Tab. Thyronorm 50 mcg",
                    dose: "1 गोली",
                    scheduleText: "सुबह खाली पेट",
                    timingSlots: ["morning"],
                    relationText: "खाली पेट",
                    durationText: "6 सप्ताह",
                    instructions: "नाश्ते से 45 मिनट पहले",
                  },
                  {
                    name: "Tab. Montair LC",
                    dose: "1 गोली",
                    scheduleText: "रात खाने के बाद",
                    timingSlots: ["night"],
                    relationText: "खाने के बाद",
                    durationText: "7 दिन",
                    instructions: "सूखी खांसी के लिए",
                  },
                ],
                followUpNote: `6 सप्ताह बाद TSH टेस्ट के साथ मिलें (${DEFAULT_TIMINGS})`,
                redFlagsTitle: "तुरंत अस्पताल जाएं यदि:",
                redFlags: ["सांस लेने में तकलीफ़ हो", "तेज़ बुखार आए"],
              },
              te: {
                language: "te",
                greeting: "నమస్కారం లక్ష్మీ గారు,",
                summaryText:
                  "మీ రక్త పరీక్ష సాధారణంగా ఉంది కానీ థైరాయిడ్ (TSH 7.8) కొద్దిగా ఎక్కువగా ఉంది. ఉదయం ఖాళీ కడుపుతో Thyronorm 50 mcg మరియు పొడి దగ్గుకు రాత్రి టాబ్లెట్ ప్రారంభించాలి.",
                careInstructions: [
                  "Thyronorm టాబ్లెట్ ఉదయం లేవగానే ఖాళీ కడుపుతో నీళ్లతో వేసుకుని 45 నిమిషాల తర్వాతే కాఫీ లేదా టిఫిన్ తీసుకోండి.",
                  "పొడి దగ్గు తగ్గడానికి రోజుకు రెండుసార్లు ఆవిరి పట్టండి.",
                ],
                medicineGuide: [
                  {
                    name: "Tab. Thyronorm 50 mcg",
                    dose: "1 టాబ్లెట్",
                    scheduleText: "ఉదయం ఖాళీ కడుపుతో",
                    timingSlots: ["morning"],
                    relationText: "భోజనానికి ముందు",
                    durationText: "6 వారాలు",
                    instructions: "45 నిమిషాల తర్వాత టిఫిన్ చేయండి",
                  },
                  {
                    name: "Tab. Montair LC",
                    dose: "1 టాబ్లెట్",
                    scheduleText: "రాత్రి భోజనం తర్వాత",
                    timingSlots: ["night"],
                    relationText: "భోజనం తర్వాత",
                    durationText: "7 రోజులు",
                    instructions: "పొడి దగ్గు తగ్గడానికి",
                  },
                ],
                followUpNote: `6 వారాల తర్వాత మళ్ళీ TSH పరీక్ష చేయించి కలవండి (${DEFAULT_TIMINGS})`,
                redFlagsTitle: "వెంటనే ఆసుపత్రికి వెళ్ళండి:",
                redFlags: [
                  "శ్వాస తీసుకోవడంలో ఇబ్బంది లేదా ఛాతీ నొప్పి వస్తే",
                  "అధిక జ్వరం వస్తే",
                ],
              },
            },
          },
        },
      ],
    },
    {
      id: "case-ananya-sharma",
      shareToken: "ananya-sharma-2c8e6f4a9d71",
      name: "Ananya Sharma",
      age: 29,
      gender: "F",
      preferredLanguage: "en",
      phone: "+91 98112 77890",
      email: "ananya.sharma@example.in",
      telegramChatId: "",
      visitType: "teleconsult",
      doctorName: DEFAULT_DOCTOR_NAME,
      clinicName: DEFAULT_CLINIC_NAME,
      availableTimings: DEFAULT_TIMINGS,
      nextFollowUp: "Today · 6:30 PM Tele-consult",
      status: "follow_up_today",
      lastActivityAt: minsAgo(110),
      lastPreview:
        "Day 7 platelets recovered to 1.68 Lakh · Ready for discharge advice",
      patientBrief: {
        vitalsSummary: "BP 112/72 mmHg · Afebrile 72h · SpO2 99% · HR 76 bpm",
        allergies: "Avoid NSAIDs / Ibuprofen (post-dengue)",
        chiefComplaintBrief:
          "Day 7 post-dengue recovery review; platelet count improved to 1.68 Lakh/µL",
        updatedAt: minsAgo(115),
      },
      consultationSessions: [],
      sampleDictations: [
        {
          label: "Discharge / Recovery Care Sheet",
          text: "Ananya is recovering well on Day 7 post-dengue fever. Platelets bounced back from 82,000 to 1,68,000 and hematocrit is stable at 37.4 percent, no fever for 72 hours. Stop paracetamol unless fever returns. Start oral hydration with ORS, coconut water, and light home-cooked protein diet. Take Tab. Becosules 1-0-0 after breakfast for 15 days for post-viral weakness. Avoid ibuprofen or aspirin completely. Follow up only if needed in 1 week during evening tele-consult 6 PM to 7:30 PM. Red flags: persistent vomiting, severe abdominal pain, gum bleeding, or dizziness.",
        },
      ],
      attachments: [
        {
          id: "att-ananya-lab",
          title: "Dengue Recovery & Platelet Trend (Day 7)",
          kind: "lab_pdf",
          fileName: "Dengue_NS1_Platelet_Trend.pdf",
          mimeType: "image/svg+xml",
          dataUrl: SAMPLE_LAB_ANANYA_SVG,
          uploadedAt: minsAgo(120),
          testCategory: "blood_cbc",
          testStatus: "completed",
          uploadedBy: "patient",
          summaryTag: "Platelets 1,68,000 /µL ↑",
          highlights: [
            "Platelets: 1,68,000 /µL (Recovered)",
            "Hematocrit: 37.4% (Stable)",
            "SGOT/SGPT: Resolving trend",
          ],
          aiInsights:
            "Platelet count rebounded cleanly to 1.68 Lakh/µL with stable hematocrit (37.4%) and improving liver transaminases, indicating safe post-dengue recovery.",
        },
      ],
      messages: [
        {
          id: "msg-ananya-1",
          sender: "patient",
          text: "Hi Doctor, uploaded today's Day 7 platelet report! Fever is gone since 2 days. Can I resume normal food and work from home?",
          sentAt: minsAgo(110),
          channel: "telegram",
        },
      ],
      visits: [
        {
          id: "visit-ananya-day4",
          createdAt: daysAgo(3),
          updatedAt: daysAgo(3),
          sentAt: daysAgo(3),
          status: "sent",
          sourceMode: "teleconsult",
          aiEngine: "gemini",
          rawDictation:
            "Ananya 29F Day 4 Dengue fever. Platelets 82k, vitals stable, good oral intake. Dolo 650 SOS for fever, plenty of fluids 3L/day, strict bed rest. Repeat CBC in 48-72h.",
          dispatchHistory: [
            {
              id: "disp-ananya-1",
              channel: "email",
              sentAt: daysAgo(3),
              recipient: "ananya.sharma@example.in",
              language: "en",
              mode: "preview",
            },
          ],
          structured: {
            chiefComplaint: "Dengue fever Day 4 follow-up, platelet count 82,000/µL",
            diagnosis: "Uncomplicated Dengue Fever (Critical/Recovery transition)",
            medicines: [
              {
                id: "med-a-1",
                name: "Tab. Dolo 650 mg (Paracetamol)",
                dose: "650 mg",
                frequencyCode: "SOS",
                timing: {
                  morning: false,
                  afternoon: false,
                  night: false,
                  relation: "after_food",
                },
                duration: "Max 3/day if fever >100°F",
                instructions: "Do NOT take ibuprofen, diclofenac, or aspirin",
              },
            ],
            followUpDate: "Review in 72 hours with repeat CBC",
            consultTimings: DEFAULT_TIMINGS,
            nextSteps: [
              "Drink 2.5–3 litres of fluids daily (ORS, coconut water, buttermilk)",
              "Complete rest; monitor temperature twice daily",
            ],
            testsOrdered: ["Repeat CBC with Platelet & Hematocrit on Day 7"],
            redFlags: [
              "Severe abdominal pain or persistent vomiting",
              "Bleeding gums, nosebleed, or extreme dizziness",
            ],
            lowConfidenceFields: [],
            doctorApproved: true,
            summaries: {
              en: {
                language: "en",
                greeting: "Hi Ananya,",
                summaryText:
                  "Your Day 4 dengue report shows platelets at 82,000 which needs close hydration and rest. Avoid painkillers other than Dolo 650.",
                careInstructions: [
                  "Drink 2.5–3L fluids daily (ORS, coconut water, soups).",
                  "Strictly avoid Ibuprofen, Combiflam, or Aspirin.",
                ],
                medicineGuide: [
                  {
                    name: "Tab. Dolo 650 mg",
                    dose: "1 tablet",
                    scheduleText: "Only if fever > 100°F",
                    timingSlots: [],
                    relationText: "After food",
                    durationText: "SOS",
                    instructions: "Keep at least 6 hours gap between doses",
                  },
                ],
                followUpNote: "Repeat CBC on Day 7 and join tele-consult",
                localizedDiagnosis: "Uncomplicated Dengue Fever (Critical/Recovery transition)",
                localizedFollowUp: "Review in 72 hours with repeat CBC",
                localizedTimings: DEFAULT_TIMINGS,
                localizedTestsOrdered: ["Repeat CBC with Platelet & Hematocrit on Day 7"],
                localizedTestsCompleted: ["Dengue Recovery & Platelet Trend (Day 7)"],
                redFlagsTitle: "Go to hospital emergency if:",
                redFlags: [
                  "Persistent vomiting or severe tummy pain",
                  "Any bleeding from gums/nose or fainting",
                ],
              },
              hi: {
                language: "hi",
                greeting: "नमस्ते अनन्या,",
                summaryText:
                  "डेंगू के चौथे दिन प्लेटलेट्स 82,000 हैं। खूब तरल पदार्थ लें और आराम करें। Dolo 650 के अलावा कोई अन्य दर्द की गोली न लें।",
                careInstructions: [
                  "दिन में 2.5–3 लीटर पानी, ORS या नारियल पानी पिएं।",
                  "Ibuprofen या Aspirin बिल्कुल न लें।",
                ],
                medicineGuide: [
                  {
                    name: "Tab. Dolo 650 mg",
                    dose: "1 गोली",
                    scheduleText: "सिर्फ़ बुखार होने पर",
                    timingSlots: [],
                    relationText: "खाने के बाद",
                    durationText: "ज़रूरत अनुसार",
                    durationDays: 3,
                    instructions: "6 घंटे का अंतर रखें",
                  },
                ],
                followUpNote: "72 घंटे बाद दोबारा CBC जांच के साथ मिलें",
                localizedDiagnosis: "साधारण डेंगू बुखार (सुधार चरण)",
                localizedFollowUp: "72 घंटे बाद दोबारा CBC जांच के साथ",
                localizedTimings: "सोम–शनि · सुबह 10:00 – दोपहर 1:30 (ओपीडी) व शाम 6:00 – 7:30 (टेली-कंसल्ट)",
                localizedTestsOrdered: ["7वें दिन दोबारा CBC, प्लेटलेट और हेमाटोक्रिट जांच"],
                localizedTestsCompleted: ["डेंगू रिकवरी और प्लेटलेट रिपोर्ट (दिन 7)"],
                redFlagsTitle: "तुरंत अस्पताल जाएं यदि:",
                redFlags: [
                  "लगातार उल्टी या पेट में तेज़ दर्द हो",
                  "मसूड़ों/नाक से खून आए या चक्कर आए",
                ],
              },
              te: {
                language: "te",
                greeting: "నమస్కారం అనన్య,",
                summaryText:
                  "డెంగ్యూ 4వ రోజు ప్లేట్‌లెట్లు 82,000 ఉన్నాయి. తగినంత ద్రవాలు మరియు విశ్రాంతి అవసరం. Dolo 650 తప్ప ఇతర నొప్పి మాత్రలు వాడకండి.",
                careInstructions: [
                  "రోజుకు 2.5–3 లీటర్ల నీరు, ORS, కొబ్బరి నీళ్ళు తాగండి.",
                  "Ibuprofen లేదా Aspirin అస్సలు వాడకండి.",
                ],
                medicineGuide: [
                  {
                    name: "Tab. Dolo 650 mg",
                    dose: "1 టాబ్లెట్",
                    scheduleText: "జ్వరం వస్తే మాత్రమే",
                    timingSlots: [],
                    relationText: "భోజనం తర్వాత",
                    durationText: "అవసరమైనప్పుడు",
                    durationDays: 3,
                    instructions: "కనీసం 6 గంటల గ్యాప్ ఇవ్వండి",
                  },
                ],
                followUpNote: "72 గంటల్లో మళ్ళీ CBC పరీక్షతో సమీక్ష",
                localizedDiagnosis: "సాధారణ డెంగ్యూ జ్వరం (కోలుకునే దశ)",
                localizedFollowUp: "72 గంటల్లో మళ్ళీ CBC పరీక్షతో",
                localizedTimings: "సోమ–శని · ఉదయం 10:00 – మధ్యాహ్నం 1:30 (ఓపీడీ) & సాయంత్రం 6:00 – 7:30 (టెలి-కన్సల్ట్)",
                localizedTestsOrdered: ["7వ రోజు మళ్ళీ CBC, ప్లేట్‌లెట్ & హిమాటోక్రిట్ పరీక్ష"],
                localizedTestsCompleted: ["డెంగ్యూ రికవరీ & ప్లేట్‌లెట్ రిపోర్ట్ (రోజు 7)"],
                redFlagsTitle: "వెంటనే ఆసుపత్రికి వెళ్ళండి:",
                redFlags: [
                  "ఆగకుండా వాంతులు లేదా తీవ్రమైన కడుపు నొప్పి",
                  "చిగుళ్ళు/ముక్కు నుండి రక్తస్రావం లేదా కళ్ళు తిరగడం",
                ],
              },
            },
          },
        },
      ],
    },
  ];
  const expiry = freshShareExpiry();
  return applySampleDocuments([...seeded, ...createDemoBoardCases()]).map((item) => ({
    ...item,
    shareExpiresAt: expiry,
    shareRevokedAt: undefined,
  }));
}
