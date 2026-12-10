import { FlashcardDraft } from "@hinditutor/contracts";
import { saveLearnerMemory } from "./memory-store.js";
import { pullMochiDeckSnapshot, pushCardsToMochi } from "./mochi.js";

const STARTER_CARDS: FlashcardDraft[] = [
  // Verb chunks (action frames you actually say out loud)
  {
    front: "I want good tea.",
    devanagari: "मुझे अच्छी चाय चाहिए।",
    hinglish: "Mujhe acchi chai chahiye.",
    note: "चाय (chai) is feminine → अच्छी. Like Telugu 'naaku kavali', use मुझे + चाहिए.",
    category: "verb-chunk",
  },
  {
    front: "I have to take a shower.",
    devanagari: "मुझे नहाना है।",
    hinglish: "Mujhe nahaanaa hai.",
    note: "Obligation frame: मुझे + infinitive (-ना) + है (I have to ...).",
    category: "verb-chunk",
  },
  {
    front: "I can do it. (male speaker)",
    devanagari: "मैं कर सकता हूँ।",
    hinglish: "Main kar saktaa hoon.",
    note: "Stem + सकता हूँ = I can (masc). Swap कर with बोल (speak), जा (go), आ (come).",
    category: "verb-chunk",
  },
  {
    front: "I am going to the gym. (male speaker)",
    devanagari: "मैं जिम जा रहा हूँ।",
    hinglish: "Main gym jaa rahaa hoon.",
    note: "Present continuous: stem + रहा हूँ (masc) / रही हूँ (fem).",
    category: "verb-chunk",
  },
  {
    front: "I want to learn Hindi quickly.",
    devanagari: "मैं जल्दी हिंदी सीखना चाहता हूँ।",
    hinglish: "Main jaldi Hindi seekhnaa chaahtaa hoon.",
    note: "Infinitive (-ना) + चाहता हूँ = I want to [verb].",
    category: "verb-chunk",
  },

  // Gender-marked noun pairs (the #1 Telugu -> Hindi trap)
  {
    front: "Where will I find good food? (food = masc)",
    devanagari: "अच्छा खाना कहाँ मिलेगा?",
    hinglish: "Acchaa khaanaa kahaan milegaa?",
    note: "खाना (food) is masculine → अच्छा + मिलेगा (-aa/-egaa).",
    category: "gender-chunk",
  },
  {
    front: "Where will I find good coffee? (coffee = fem)",
    devanagari: "अच्छी कॉफ़ी कहाँ मिलेगी?",
    hinglish: "Acchi coffee kahaan milegi?",
    note: "कॉफ़ी (coffee) is feminine → अच्छी + मिलेगी (-i/-egi).",
    category: "gender-chunk",
  },
  {
    front: "My car is outside. (car = fem)",
    devanagari: "मेरी गाड़ी बाहर है।",
    hinglish: "Meri gaadi baahar hai.",
    note: "गाड़ी (car) is feminine → मेरी. Contrast: मेरा फ़ोन (phone = masc).",
    category: "gender-chunk",
  },
  {
    front: "Cold water, please. (water = masc)",
    devanagari: "ठंडा पानी दीजिए।",
    hinglish: "Thandaa paani dijiye.",
    note: "Trap! पानी ends in -ई but is MASCULINE → ठंडा पानी, never ठंडी पानी.",
    category: "gender-chunk",
  },
  {
    front: "What is the time? / What time is it? (time = masc)",
    devanagari: "कितना समय हुआ है? / क्या टाइम हुआ है?",
    hinglish: "Kitnaa samay huaa hai? / Kyaa time huaa hai?",
    note: "समय and टाइम are masculine → कितना / हुआ.",
    category: "gender-chunk",
  },

  // Split-ergative ने + past object agreement (the #2 Telugu -> Hindi trap)
  {
    front: "I ate rice this morning. (rice = masc)",
    devanagari: "मैंने आज सुबह चावल खाया।",
    hinglish: "Maine aaj subah chaawal khaayaa.",
    note: "Transitive past needs मैंने. Verb agrees with object चावल (masc) → खाया.",
    category: "ergative-ne",
  },
  {
    front: "I drank tea this morning. (tea = fem)",
    devanagari: "मैंने आज सुबह चाय पी।",
    hinglish: "Maine aaj subah chai pi.",
    note: "Verb agrees with feminine object चाय → पी (not पिया), even when a man speaks.",
    category: "ergative-ne",
  },
  {
    front: "I ate roti. (roti = fem)",
    devanagari: "मैंने रोटी खाई।",
    hinglish: "Maine roti khaayi.",
    note: "रोटी is feminine → खाई. Compare: मैंने खाना खाया (masc).",
    category: "ergative-ne",
  },
  {
    front: "I saw that movie. (film = fem)",
    devanagari: "मैंने वह फ़िल्म देखी।",
    hinglish: "Maine woh film dekhi.",
    note: "फ़िल्म is feminine → देखी. With मैंने, forget your own gender; match the object.",
    category: "ergative-ne",
  },
  {
    front: "I went home yesterday. (intransitive = NO ने)",
    devanagari: "मैं कल घर गया था।",
    hinglish: "Main kal ghar gayaa thaa.",
    note: "जाना (to go) is intransitive → NEVER use मैंने. Verb agrees with YOU → गया था.",
    category: "ergative-ne",
  },

  // Pronouns & polite frames (आप / तुम / तू + requests)
  {
    front: "Can you help me? (polite)",
    devanagari: "क्या आप मेरी मदद कर सकते हैं?",
    hinglish: "Kyaa aap meri madad kar sakte hain?",
    note: "मदद (help) is feminine → मेरी मदद. आप always takes plural सकते हैं.",
    category: "pronoun-frame",
  },
  {
    front: "Can you help me find it? (polite)",
    devanagari: "क्या आप मुझे यह ढूँढने में मदद कर सकते हैं?",
    hinglish: "Kyaa aap mujhe yeh dhoondhne mein madad kar sakte hain?",
    note: "ढूँढना + में → oblique ढूँढने में (in finding).",
    category: "pronoun-frame",
  },
  {
    front: "How are you? (polite vs. friend)",
    devanagari: "आप कैसे हैं? / तुम कैसे हो?",
    hinglish: "Aap kaise hain? / Tum kaise ho?",
    note: "Use आप + हैं for elders/strangers, तुम + हो for peers/friends.",
    category: "pronoun-frame",
  },
  {
    front: "Please say that again slowly.",
    devanagari: "कृपया धीरे से फिर से बोलिए।",
    hinglish: "Kripyaa dheere se phir se boliye.",
    note: "Stem + -इए = warm polite request (बोलिए, बैठिए, आइए, दीजिए).",
    category: "pronoun-frame",
  },

  // High-frequency conversational glue
  {
    front: "Actually / Basically, ...",
    devanagari: "दरअसल, ...",
    hinglish: "Darasal, ...",
    note: "Instant native-sounding opener when explaining something.",
    category: "glue",
  },
  {
    front: "That's why I came here.",
    devanagari: "इसलिए मैं यहाँ आया।",
    hinglish: "Isliye main yahaan aayaa.",
    note: "इसलिए = therefore / that's why. Great connector for longer sentences.",
    category: "glue",
  },
  {
    front: "No problem / It's totally fine.",
    devanagari: "कोई बात नहीं।",
    hinglish: "Koi baat nahin.",
    note: "Used constantly in Hindi for 'no worries / you're welcome / never mind'.",
    category: "glue",
  },

  // Directly from last Vaani call (call-2026-12-09T19-18-24-y3fl)
  {
    front: "I didn't understand that.",
    devanagari: "मुझे समझ नहीं आया।",
    hinglish: "Mujhe samajh nahin aayaa.",
    note: "Literal: 'to me understanding did not come' — exact mirror of Telugu 'naaku ardham kaaledu'.",
    category: "from-call",
  },
  {
    front: "How do you say this in Hindi?",
    devanagari: "इसे हिंदी में कैसे कहते हैं?",
    hinglish: "Ise Hindi mein kaise kehte hain?",
    note: "Survival question you can use live in Hindi instead of switching to English.",
    category: "from-call",
  },
];

async function main(): Promise<void> {
  const deckName = "Vaani · Spoken Hindi";
  const pushed = await pushCardsToMochi(STARTER_CARDS, deckName);
  if (!pushed) {
    console.error("Mochi API key not found (env MOCHI_API_KEY or macOS Keychain mochi-api/local-learning).");
    process.exit(1);
  }
  console.log(`Mochi push complete: deck=${pushed.deckId} created=${pushed.created} skipped=${pushed.skipped}`);

  const snapshot = await pullMochiDeckSnapshot(deckName);
  if (!snapshot) {
    console.error("Failed to pull Mochi deck snapshot.");
    process.exit(1);
  }

  const saved = saveLearnerMemory({
    mochiDeckId: snapshot.deckId,
    mochiDeckName: deckName,
    lastSessionId: "call-2026-12-09T19-18-24-y3fl",
    lastSessionSummary:
      "Practiced ordering & finding food/drinks with gender agreement (अच्छा खाना कहाँ मिलेगा, अच्छी कॉफ़ी कहाँ मिलेगी, मुझे अच्छी चाय चाहिए), split-ergative मैंने with चावल खाया / चाय पी, and started polite help requests (क्या आप मदद कर सकते हैं? → ढूँढने में मदद) plus obligation (मुझे नहाना है).",
    masteredChunks: [
      "मुझे अच्छी चाय चाहिए",
      "अच्छा खाना कहाँ मिलेगा?",
      "अच्छी कॉफ़ी कहाँ मिलेगी?",
      "मैंने आज सुबह चावल खाया",
      "मैंने आज सुबह चाय पी",
      "मैं कर सकता हूँ",
    ],
    weakChunks: [
      "क्या आप मुझे ढूँढने में मदद कर सकते हैं?",
      "मुझे नहाना है (obligation vs past)",
      "inanimate gender agreement on new nouns",
    ],
    mochiCards: snapshot.cards,
  });

  console.log(
    `Saved data/learner-memory.json: deckId=${saved.mochiDeckId} mochiCards=${saved.mochiCards.length} mastered=${saved.masteredChunks.length} weak=${saved.weakChunks.length}`
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
