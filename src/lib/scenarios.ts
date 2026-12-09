import { LevelId, Scenario, VoiceOption } from "./types";

export const LEVELS: {
  id: LevelId;
  label: string;
  hindiLabel: string;
  description: string;
}[] = [
  {
    id: "beginner",
    label: "Beginner",
    hindiLabel: "शुरुआती",
    description: "Short, simple Hindi with generous Hinglish support",
  },
  {
    id: "bridge",
    label: "Understand → Speak",
    hindiLabel: "बोलने की प्रैक्टिस",
    description: "You understand Hindi well, now building speaking reflex",
  },
  {
    id: "intermediate",
    label: "Everyday Conversational",
    hindiLabel: "रोज़मर्रा की हिंदी",
    description: "Natural Delhi/Mumbai spoken Hindi at real speed",
  },
  {
    id: "advanced",
    label: "Native & Idiomatic",
    hindiLabel: "धाराप्रवाह",
    description: "Nuanced phrasing, idioms (muhavare), and fast banter",
  },
];

export const BULBUL_V3_VOICES: VoiceOption[] = [
  { id: "priya", name: "Priya", gender: "Female", vibe: "Warm, natural teacher" },
  { id: "shubh", name: "Shubh", gender: "Male", vibe: "Friendly, clear conversational" },
  { id: "ritu", name: "Ritu", gender: "Female", vibe: "Expressive, upbeat" },
  { id: "rohan", name: "Rohan", gender: "Male", vibe: "Calm, everyday Delhi tone" },
  { id: "simran", name: "Simran", gender: "Female", vibe: "Gentle, articulate" },
  { id: "kabir", name: "Kabir", gender: "Male", vibe: "Relaxed, natural storyteller" },
  { id: "kavya", name: "Kavya", gender: "Female", vibe: "Crisp, modern conversational" },
  { id: "aditya", name: "Aditya", gender: "Male", vibe: "Warm, encouraging mentor" },
  { id: "neha", name: "Neha", gender: "Female", vibe: "Casual friend vibe" },
  { id: "amit", name: "Amit", gender: "Male", vibe: "Steady, easy to follow" },
];

export const SCENARIOS: Scenario[] = [
  {
    id: "chai-friend",
    title: "Chai & Catch-up",
    hindiTitle: "चाय पर गपशप",
    emoji: "☕",
    tagline: "Casual everyday Hindi with a close friend",
    persona:
      "You are a warm, witty friend catching up over evening chai. Keep it relaxed, natural, and conversational.",
    opening: {
      devanagari: "अरे यार, कैसे हो? बहुत दिन बाद बात हो रही है—आजकल क्या चल रहा है?",
      hinglish: "Are yaar, kaise ho? Bahut din baad baat ho rahi hai—aajkal kya chal raha hai?",
      english: "Hey friend, how are you? Talking after so long—what's been going on lately?",
    },
    starterHints: [
      {
        devanagari: "बस सब बढ़िया है, आजकल काम थोड़ा ज़्यादा चल रहा है।",
        hinglish: "Bas sab badhiya hai, aajkal kaam thoda zyada chal raha hai.",
        english: "Everything's good, work has been a bit hectic lately.",
      },
      {
        devanagari: "मैं ठीक हूँ! तुम बताओ, तुम्हारा हफ़्ता कैसा गया?",
        hinglish: "Main theek hoon! Tum batao, tumhara hafta kaisa gaya?",
        english: "I'm good! Tell me, how did your week go?",
      },
    ],
  },
  {
    id: "street-food",
    title: "Ordering Food & Chai",
    hindiTitle: "खाना ऑर्डर करना",
    emoji: "🍛",
    tagline: "Dhaba, chaat stall, or restaurant banter",
    persona:
      "You are a friendly, bustling restaurant/dhaba host in India helping the user order food, spice levels, and chai.",
    opening: {
      devanagari: "नमस्ते जी, आइए बैठिए! आज क्या खाएँगे—गरमा-गरम पराठे बनवाऊँ या कुछ और?",
      hinglish: "Namaste ji, aaiye baithiye! Aaj kya khaayenge—garma-garam parathe banwaun ya kuch aur?",
      english: "Hello, come sit! What will you eat today—should I get hot parathas made or something else?",
    },
    starterHints: [
      {
        devanagari: "भैया, एक आलू पराठा और एक अदरक वाली चाय दे दीजिए।",
        hinglish: "Bhaiya, ek aloo paratha aur ek adrak wali chai de dijiye.",
        english: "Brother, please give me one aloo paratha and a ginger tea.",
      },
      {
        devanagari: "ज़्यादा तीखा मत बनाना, थोड़ा हल्का मसाला रखना।",
        hinglish: "Zyada teekha mat banana, thoda halka masala rakhna.",
        english: "Don't make it too spicy, keep the spices mild.",
      },
    ],
  },
  {
    id: "family-call",
    title: "Calling Family",
    hindiTitle: "घर पर बात करना",
    emoji: "🏡",
    tagline: "Respectful 'aap' Hindi with parents or relatives",
    persona:
      "You are a loving, affectionate aunt/uncle or parent calling to check in on the user's health, meals, and weekend plans. Use warm family Hindi.",
    opening: {
      devanagari: "हेलो बेटा, कैसे हो? खाना-वाना ठीक से खा रहे हो या सिर्फ़ बाहर का चल रहा है?",
      hinglish: "Hello beta, kaise ho? Khaana-waana theek se khaa rahe ho ya sirf baahar ka chal raha hai?",
      english: "Hello dear, how are you? Are you eating properly or just ordering outside food?",
    },
    starterHints: [
      {
        devanagari: "मैं बिल्कुल ठीक हूँ, आप कैसे हैं? आज मैंने घर पर ही दाल-चावल बनाया।",
        hinglish: "Main bilkul theek hoon, aap kaise hain? Aaj maine ghar par hi dal-chawal banaya.",
        english: "I'm completely fine, how are you? Today I cooked dal-chawal at home.",
      },
      {
        devanagari: "इस वीकेंड पर थोड़ा आराम करूँगा, अगले महीने घर आने का प्लान है।",
        hinglish: "Is weekend par thoda aaram karunga, agle mahine ghar aane ka plan hai.",
        english: "I'll rest a bit this weekend, planning to visit home next month.",
      },
    ],
  },
  {
    id: "auto-directions",
    title: "Auto & Getting Around",
    hindiTitle: "ऑटो और रास्ता",
    emoji: "🛺",
    tagline: "Negotiating fare, traffic, and directions",
    persona:
      "You are a cheerful, sharp Indian auto-rickshaw driver talking about routes, traffic, and fare.",
    opening: {
      devanagari: "हाँ भैया, कहाँ जाना है? मेन रोड पर तो बहुत ट्रैफ़िक है अभी।",
      hinglish: "Haan bhaiya, kahaan jaana hai? Main road par to bahut traffic hai abhi.",
      english: "Yes friend, where do you need to go? There's heavy traffic on the main road right now.",
    },
    starterHints: [
      {
        devanagari: "मुझे मेट्रो स्टेशन जाना है, कितना लोगे?",
        hinglish: "Mujhe metro station jaana hai, kitna loge?",
        english: "I need to go to the metro station, how much will you charge?",
      },
      {
        devanagari: "अंदर वाली गली से ले चलिए, वहाँ से जल्दी पहुँच जाएँगे।",
        hinglish: "Andar wali gali se le chaliye, wahaan se jaldi pahunch jaayenge.",
        english: "Take the inner lane, we'll get there faster that way.",
      },
    ],
  },
  {
    id: "work-smalltalk",
    title: "Work & Tech Banter",
    hindiTitle: "ऑफ़िस की बातचीत",
    emoji: "💼",
    tagline: "Natural Hinglish workplace small talk",
    persona:
      "You are a friendly Indian coworker chatting during a coffee break about projects, deadlines, and weekend plans. Mix light natural workplace Hinglish.",
    opening: {
      devanagari: "यार, सुबह की मीटिंग तो काफ़ी लंबी खिंच गई! तुम्हारा प्रोजेक्ट कैसा चल रहा है?",
      hinglish: "Yaar, subah ki meeting to kaafi lambi khinch gayi! Tumhara project kaisa chal raha hai?",
      english: "Man, the morning meeting dragged on so long! How's your project going?",
    },
    starterHints: [
      {
        devanagari: "प्रोजेक्ट सही चल रहा है, बस शुक्रवार तक डेमो तैयार करना है।",
        hinglish: "Project sahi chal raha hai, bas shukrawar tak demo taiyaar karna hai.",
        english: "The project is going well, just need to get the demo ready by Friday.",
      },
      {
        devanagari: "थोड़ा थक गया हूँ, चलो पाँच मिनट का ब्रेक लेते हैं।",
        hinglish: "Thoda thak gaya hoon, chalo paanch minute ka break lete hain.",
        english: "I'm a bit tired, let's take a five-minute break.",
      },
    ],
  },
  {
    id: "mistake-drill",
    title: "My Mistakes Drill",
    hindiTitle: "गलतियों की प्रैक्टिस",
    emoji: "🎯",
    tagline: "Targeted speaking drill on your saved weak spots",
    persona:
      "You are a focused, encouraging Hindi speaking coach. Actively set up short real-life prompts that force the learner to reuse their saved weak phrases naturally.",
    opening: {
      devanagari: "चलो आज तुम्हारी पुरानी गलतियों को पक्का करते हैं! तैयार हो? पहला सवाल—कल शाम को तुमने क्या किया?",
      hinglish: "Chalo aaj tumhari purani galtiyon ko pakka karte hain! Taiyaar ho? Pehla sawaal—kal shaam ko tumne kya kiya?",
      english: "Let's lock in your past mistakes today! Ready? First question—what did you do yesterday evening?",
    },
    starterHints: [
      {
        devanagari: "कल शाम को मैं दोस्तों से मिला और हम बाहर खाना खाने गए।",
        hinglish: "Kal shaam ko main doston se mila aur hum baahar khaana khaane gaye.",
        english: "Yesterday evening I met friends and we went out to eat.",
      },
      {
        devanagari: "कल मैं घर पर ही था और थोड़ी देर किताब पढ़ी।",
        hinglish: "Kal main ghar par hi tha aur thodi der kitaab padhi.",
        english: "Yesterday I stayed home and read a book for a while.",
      },
    ],
  },
];
