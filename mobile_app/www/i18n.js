/* SkillProof Full-App Offline i18n Translator (English / Hindi / Kannada)
 * Translates all visible static & dynamically rendered UI text seamlessly
 * using a WeakMap (preserves exact English source) + paused MutationObserver.
 * Skips <code>, <pre> (Python code), <script>, <style>, <svg>, and user inputs.
 */

(function () {
  "use strict";

  const LANG_KEY = "skillproof_ui_lang";
  const SKIP_TAGS = new Set(["SCRIPT", "STYLE", "CODE", "PRE", "SVG", "TEXTAREA"]);

  // Format: "Exact English text": [Hindi (हिन्दी), Kannada (ಕನ್ನಡ)]
  const DICT = {
    // --- Brand, Header & Nav ---
    "SkillProof: Where Ability Speaks": ["SkillProof: जहाँ क्षमता बोलती है", "SkillProof: ಇಲ್ಲಿ ಸಾಮರ್ಥ್ಯವೇ ಮಾತನಾಡುತ್ತದೆ"],
    "Browse in 22 Indian languages + English. Prove real skills with calibrated scoring in English, Hindi & Kannada, free from college tier or marks bias.": [
      "22 भारतीय भाषाओं और अंग्रेज़ी में ब्राउज़ करें। कॉलेज टियर या अंकों के पक्षपात के बिना अंग्रेज़ी, हिन्दी और कन्नड़ में कैलिब्रेटेड स्कोरिंग से असली कौशल साबित करें।",
      "22 ಭಾರತೀಯ ಭಾಷೆಗಳು ಮತ್ತು ಇಂಗ್ಲಿಷ್‌ನಲ್ಲಿ ಬ್ರೌಸ್ ಮಾಡಿ. ಕಾಲೇಜು ಟಿಯರ್ ಅಥವಾ ಅಂಕಗಳ ಪಕ್ಷಪಾತವಿಲ್ಲದೆ ಇಂಗ್ಲಿಷ್, ಹಿಂದಿ ಮತ್ತು ಕನ್ನಡದಲ್ಲಿ ಕ್ಯಾಲಿಬ್ರೇಟೆಡ್ ಸ್ಕೋರಿಂಗ್ ಮೂಲಕ ನಿಜವಾದ ಕೌಶಲ್ಯ ಸಾಬೀತುಪಡಿಸಿ.",
    ],
    "Offline-First · Zero Bias": ["ऑफ़लाइन-फ़र्स्ट · शून्य पक्षपात", "ಆಫ್‌ಲೈನ್-ಫಸ್ಟ್ · ಶೂನ್ಯ ಪಕ್ಷಪಾತ"],
    "Enter Assessment Platform": ["मूल्यांकन प्लेटफ़ॉर्म खोलें", "ಮೌಲ್ಯಮಾಪನ ವೇದಿಕೆ ತೆರೆಯಿರಿ"],
    "Skip to App": ["सीधे ऐप पर जाएँ", "ಆ್ಯಪ್‌ಗೆ ತೆರಳಿ"],
    "Assessment": ["मूल्यांकन", "ಮೌಲ್ಯಮಾಪನ"],
    "Roadmap": ["रोडमैप", "ರೋಡ್‌ಮ್ಯಾಪ್"],
    "Credentials": ["क्रेडेंशियल्स", "ಕ್ರೆಡೆನ್ಷಿಯಲ್ಸ್"],
    "Fairness Audit": ["निष्पक्षता ऑडिट", "ನ್ಯಾಯಸಮ್ಮತ ಆಡಿಟ್"],
    "Team CyberSpade · CB26-060 · CodeBharat PS3": ["टीम CyberSpade · CB26-060 · CodeBharat PS3", "ತಂಡ CyberSpade · CB26-060 · CodeBharat PS3"],
    "Offline-Ready Engine": ["ऑफ़लाइन-रेडी इंजन", "ಆಫ್‌ಲೈನ್-ರೆಡಿ ಎಂಜಿನ್"],
    "2G / Low-Data Mode": ["2G / कम-डेटा मोड", "2G / ಕಡಿಮೆ-ಡೇಟಾ ಮೋಡ್"],
    "2G / Low-Data Mode Active: Text-first layout, zero animations, and low-data learning resources prioritized.": [
      "2G / कम-डेटा मोड सक्रिय - टेक्स्ट-आधारित लेआउट, कोई एनीमेशन नहीं, और कम-डेटा संसाधन प्राथमिकता पर।",
      "2G / ಕಡಿಮೆ-ಡೇಟಾ ಮೋಡ್ ಸಕ್ರಿಯವಾಗಿದೆ - ಪಠ್ಯ-ಪ್ರಧಾನ ವಿನ್ಯಾಸ, ಆನಿಮೇಷನ್ ಇಲ್ಲ, ಮತ್ತು ಕಡಿಮೆ-ಡೇಟಾ ಸಂಪನ್ಮೂಲಗಳಿಗೆ ಆದ್ಯತೆ.",
    ],
    "Home": ["होम", "ಮುಖಪುಟ"],
    "5-Module Lab": ["5-मॉड्यूल लैब", "5-ಮಾಡ್ಯೂಲ್ ಲ್ಯಾಬ್"],
    "Student Login": ["छात्र लॉगिन", "ವಿದ್ಯಾರ್ಥಿ ಲಾಗಿನ್"],
    "Employer Login": ["नियोक्ता लॉगिन", "ಉದ್ಯೋಗದಾತ ಲಾಗಿನ್"],
    "My Dashboard": ["मेरा डैशबोर्ड", "ನನ್ನ ಡ್ಯಾಶ್‌ಬೋರ್ಡ್"],
    "Student Portal": ["छात्र पोर्टल", "ವಿದ್ಯಾರ್ಥಿ ಪೋರ್ಟಲ್"],
    "Employer Portal": ["नियोक्ता पोर्टल", "ಉದ್ಯೋಗದಾತ ಪೋರ್ಟಲ್"],
    "Logout": ["लॉगआउट", "ಲಾಗ್‌ಔಟ್"],
    "Assess": ["मूल्यांकन", "ಮೌಲ್ಯಮಾಪನ"],
    "Gap Map": ["कौशल अंतर", "ಕೌಶಲ್ಯ ಅಂತರ"],
    "Certify": ["प्रमाणपत्र", "ಪ್ರಮಾಣಪತ್ರ"],
    "Discover": ["प्रतिभा खोज", "ಪ್ರತಿಭೆ ಹುಡುಕಾಟ"],
    "Fairness": ["निष्पक्षता", "ನ್ಯಾಯಸಮ್ಮತತೆ"],
    "Fictional mock kit only · Runs 100% locally offline · Zero demographic inputs in scorer": [
      "केवल काल्पनिक मॉक डेटा · 100% ऑफ़लाइन संचालित · स्कोरर में कोई जनसांख्यिकीय इनपुट नहीं",
      "ಕಾಲ್ಪನಿಕ ಮಾಕ್ ಡೇಟಾ ಮಾತ್ರ · 100% ಆಫ್‌ಲೈನ್ · ಸ್ಕೋರರ್‌ನಲ್ಲಿ ಯಾವುದೇ ಜನಸಂಖ್ಯಾ ಇನ್‌ಪುಟ್ ಇಲ್ಲ",
    ],
    "· CodeBharat 2026 Phase 2 · Problem Statement 3 · Team CyberSpade (CB26-060)": [
      "· CodeBharat 2026 चरण 2 · समस्या कथन 3 · टीम CyberSpade (CB26-060)",
      "· CodeBharat 2026 ಹಂತ 2 · ಸಮಸ್ಯೆ ಹೇಳಿಕೆ 3 · ತಂಡ CyberSpade (CB26-060)",
    ],

    // --- Landing Page ---
    "CODEBHARAT 2026 · PS3 · THE UNPROVEN TALENT": ["CODEBHARAT 2026 · PS3 · अप्रमाणित प्रतिभा", "CODEBHARAT 2026 · PS3 · ಅಪ್ರಮಾಣಿತ ಪ್ರತಿಭೆ"],
    "Where Ability Waits to Be Seen.": ["जहाँ योग्यता देखे जाने की प्रतीक्षा करती है।", "ಸಾಮರ್ಥ್ಯವು ಗುರುತಿಸಲ್ಪಡಲು ಕಾಯುವ ಸ್ಥಳ."],
    "SkillProof connects unproven students and forward-thinking employers through adaptive skill assessments, blind English / Hindi / Kannada scoring, low-data learning roadmaps, and tamper-proof HMAC-SHA256 credentials - running 100% locally offline.": [
      "SkillProof अनुकूली कौशल मूल्यांकन, निष्पक्ष अंग्रेज़ी / हिन्दी / कन्नड़ स्कोरिंग, कम-डेटा रोडमैप, और छेड़छाड़-रोधी HMAC-SHA256 प्रमाणपत्रों के माध्यम से छात्रों और नियोक्ताओं को जोड़ता है - 100% ऑफ़लाइन।",
      "SkillProof ಹೊಂದಿಕೊಳ್ಳುವ ಕೌಶಲ್ಯ ಮೌಲ್ಯಮಾಪನಗಳು, ನಿಷ್ಪಕ್ಷಪಾತ ಇಂಗ್ಲಿಷ್ / ಹಿಂದಿ / ಕನ್ನಡ ಸ್ಕೋರಿಂಗ್, ಕಡಿಮೆ-ಡೇಟಾ ರೋಡ್‌ಮ್ಯಾಪ್ ಮತ್ತು HMAC-SHA256 ಪ್ರಮಾಣಪತ್ರಗಳ ಮೂಲಕ ವಿದ್ಯಾರ್ಥಿಗಳು ಮತ್ತು ಉದ್ಯೋಗದಾತರನ್ನು ಸಂಪರ್ಕಿಸುತ್ತದೆ - 100% ಆಫ್‌ಲೈನ್.",
    ],
    "Get Started as Student →": ["छात्र के रूप में शुरू करें →", "ವಿದ್ಯಾರ್ಥಿಯಾಗಿ ಪ್ರಾರಂಭಿಸಿ →"],
    "learners connected": ["जुड़े शिक्षार्थी", "ಸಂಪರ್ಕಿತ ಕಲಿಯುವವರು"],
    "active opportunities": ["सक्रिय अवसर", "ಸಕ್ರಿಯ ಅವಕಾಶಗಳು"],
    "Tier-3 beat Tier-1 avg": ["टियर-3 छात्र टियर-1 औसत से आगे", "ಟೈಯರ್-3 ವಿದ್ಯಾರ್ಥಿಗಳು ಟೈಯರ್-1 ಸರಾಸರಿಗಿಂತ ಮುಂದೆ"],
    "probe bias variance": ["पक्षपात विचरण", "ಪಕ್ಷಪಾತ ವ್ಯತ್ಯಾಸ"],
    "LIVE PLATFORM PROOF": ["लाइव प्लेटफ़ॉर्म प्रमाण", "ಲೈವ್ ಪ್ಲಾಟ್‌ಫಾರ್ಮ್ ಪುರಾವೆ"],
    "Open Fairness & Verification Lab →": ["निष्पक्षता और सत्यापन लैब खोलें →", "ನ್ಯಾಯಸಮ್ಮತತೆ ಮತ್ತು ಪರಿಶೀಲನಾ ಲ್ಯಾಬ್ ತೆರೆಯಿರಿ →"],
    "How SkillProof Works": ["SkillProof कैसे काम करता है", "SkillProof ಹೇಗೆ ಕೆಲಸ ಮಾಡುತ್ತದೆ"],
    "STEP 1": ["चरण 1", "ಹಂತ 1"],
    "STEP 2": ["चरण 2", "ಹಂತ 2"],
    "STEP 3": ["चरण 3", "ಹಂತ 3"],
    "STEP 4": ["चरण 4", "ಹಂತ 4"],
    "Build Evidence Profile": ["प्रमाण प्रोफ़ाइल बनाएँ", "ಪುರಾವೆ ಪ್ರೊಫೈಲ್ ನಿರ್ಮಿಸಿ"],
    "Students register with academic details, projects, GitHub, certifications, and self-reported skills.": [
      "छात्र शैक्षणिक विवरण, प्रोजेक्ट, GitHub, प्रमाणपत्र और स्व-घोषित कौशल के साथ पंजीकरण करते हैं।",
      "ವಿದ್ಯಾರ್ಥಿಗಳು ಶೈಕ್ಷಣಿಕ ವಿವರಗಳು, ಪ್ರಾಜೆಕ್ಟ್‌ಗಳು, GitHub, ಪ್ರಮಾಣಪತ್ರಗಳು ಮತ್ತು ಸ್ವಯಂ-ವರದಿ ಕೌಶಲ್ಯಗಳೊಂದಿಗೆ ನೋಂದಾಯಿಸುತ್ತಾರೆ.",
    ],
    "Prove Ability (EN/HI/KN)": ["योग्यता सिद्ध करें (EN/HI/KN)", "ಸಾಮರ್ಥ್ಯ ಸಾಬೀತುಪಡಿಸಿ (EN/HI/KN)"],
    "Complete an IRT-lite adaptive quiz and blind open-ended explanation - scored purely on reasoning.": [
      "IRT-lite अनुकूली क्विज़ और निष्पक्ष व्याख्या पूरी करें - स्कोर केवल तर्क के आधार पर होता है।",
      "IRT-lite ಹೊಂದಿಕೊಳ್ಳುವ ಕ್ವಿಜ್ ಮತ್ತು ನಿಷ್ಪಕ್ಷಪಾತ ವಿವರಣೆಯನ್ನು ಪೂರ್ಣಗೊಳಿಸಿ - ತರ್ಕದ ಆಧಾರದ ಮೇಲೆ ಮಾತ್ರ ಸ್ಕೋರ್.",
    ],
    "Grow & Certify": ["आगे बढ़ें और प्रमाणित हों", "ಬೆಳೆಯಿರಿ ಮತ್ತು ಪ್ರಮಾಣೀಕರಿಸಿ"],
    "Follow prerequisite-ordered free roadmaps and earn a tamper-proof blinded HMAC-SHA256 credential.": [
      "पूर्वापेक्षा-क्रमित निःशुल्क रोडमैप का पालन करें और छेड़छाड़-रोधी HMAC-SHA256 प्रमाणपत्र प्राप्त करें।",
      "ಪೂರ್ವಾಪೇಕ್ಷಿತ-ಕ್ರಮದ ಉಚಿತ ರೋಡ್‌ಮ್ಯಾಪ್ ಅನುಸರಿಸಿ ಮತ್ತು HMAC-SHA256 ಪ್ರಮಾಣಪತ್ರ ಪಡೆಯಿರಿ.",
    ],
    "Blind Match & Hire": ["निष्पक्ष मिलान और भर्ती", "ನಿಷ್ಪಕ್ಷಪಾತ ಹೊಂದಾಣಿಕೆ ಮತ್ತು ನೇಮಕಾತಿ"],
    "Employers screen by verified skills, shortlist & compare candidates, update stages, and send feedback.": [
      "नियोक्ता सत्यापित कौशल के आधार पर चयन करते हैं, उम्मीदवारों की तुलना करते हैं, स्थिति अपडेट करते हैं और फ़ीडबैक भेजते हैं।",
      "ಉದ್ಯೋಗದಾತರು ದೃಢೀಕೃತ ಕೌಶಲ್ಯಗಳಿಂದ ಆಯ್ಕೆ ಮಾಡಿ, ಅಭ್ಯರ್ಥಿಗಳನ್ನು ಹೋಲಿಸಿ, ಹಂತಗಳನ್ನು ನವೀಕರಿಸಿ ಮತ್ತು ಪ್ರತಿಕ್ರಿಯೆ ಕಳುಹಿಸುತ್ತಾರೆ.",
    ],
    "For Students & Freshers": ["छात्रों और फ्रेशर्स के लिए", "ವಿದ್ಯಾರ್ಥಿಗಳು ಮತ್ತು ಫ್ರೆಶರ್‌ಗಳಿಗೆ"],
    "For Employers & Recruiters": ["नियोक्ताओं और रिक्रूटर्स के लिए", "ಉದ್ಯೋಗದಾತರು ಮತ್ತು ನೇಮಕಾತಿದಾರರಿಗೆ"],
    "Get hired for what you can do, not your college tag.": ["अपने कॉलेज टैग के लिए नहीं - अपनी योग्यता के लिए चुने जाएँ।", "ನಿಮ್ಮ ಕಾಲೇಜು ಟ್ಯಾಗ್‌ಗಾಗಿ ಅಲ್ಲ - ನಿಮ್ಮ ಸಾಮರ್ಥ್ಯಕ್ಕಾಗಿ ಆಯ್ಕೆಯಾಗಿ."],
    "Discover overlooked talent with verified skill proof.": ["सत्यापित कौशल प्रमाण के साथ अनदेखी प्रतिभा खोजें।", "ದೃಢೀಕೃತ ಕೌಶಲ್ಯ ಪುರಾವೆಯೊಂದಿಗೆ ಕಡೆಗಣಿಸಲ್ಪಟ್ಟ ಪ್ರತಿಭೆಯನ್ನು ಹುಡುಕಿ."],
    "Demonstrate real skill in English, Hindi (हिन्दी), or Kannada (ಕನ್ನಡ).": [
      "अंग्रेज़ी, हिन्दी या कन्नड़ में अपना वास्तविक कौशल दिखाएँ।",
      "ಇಂಗ್ಲಿಷ್, ಹಿಂದಿ ಅಥವಾ ಕನ್ನಡದಲ್ಲಿ ನಿಮ್ಮ ನಿಜವಾದ ಕೌಶಲ್ಯವನ್ನು ತೋರಿಸಿ.",
    ],
    "Separate verified ability from self-claims with clear feedback bullets.": [
      "स्पष्ट तर्क बिंदुओं के साथ स्व-दावे से सत्यापित योग्यता को अलग करें।",
      "ಸ್ಪಷ್ಟ ಕಾರಣಗಳೊಂದಿಗೆ ಸ್ವಯಂ-ದಾವೆಯಿಂದ ದೃಢೀಕೃತ ಸಾಮರ್ಥ್ಯವನ್ನು ಪ್ರತ್ಯೇಕಿಸಿ.",
    ],
    "Low-data, week-by-week free roadmaps tailored to your connectivity & hours.": [
      "आपके इंटरनेट और साप्ताहिक समय के अनुसार कम-डेटा, सप्ताह-दर-सप्ताह निःशुल्क रोडमैप।",
      "ನಿಮ್ಮ ಸಂಪರ್ಕ ಮತ್ತು ವಾರದ ಸಮಯಕ್ಕೆ ಅನುಗುಣವಾಗಿ ಕಡಿಮೆ-ಡೇಟಾ ಉಚಿತ ರೋಡ್‌ಮ್ಯಾಪ್.",
    ],
    "Apply directly to employers, track every stage, and receive evaluation feedback.": [
      "सीधे नियोक्ताओं को आवेदन करें, हर चरण को ट्रैक करें और मूल्यांकन फ़ीडबैक प्राप्त करें।",
      "ನೇರವಾಗಿ ಉದ್ಯೋಗದಾತರಿಗೆ ಅರ್ಜಿ ಸಲ್ಲಿಸಿ, ಪ್ರತಿ ಹಂತವನ್ನು ಟ್ರ್ಯಾಕ್ ಮಾಡಿ ಮತ್ತು ಪ್ರತಿಕ್ರಿಯೆ ಪಡೆಯಿರಿ.",
    ],
    "Post skill-first opportunities with minimum proficiency levels & deadlines.": [
      "न्यूनतम कौशल स्तर और समयसीमा के साथ कौशल-आधारित अवसर पोस्ट करें।",
      "ಕನಿಷ್ಠ ಕೌಶಲ್ಯ ಮಟ್ಟ ಮತ್ತು ಗಡುವಿನೊಂದಿಗೆ ಕೌಶಲ್ಯ-ಪ್ರಧಾನ ಅವಕಾಶಗಳನ್ನು ಪೋಸ್ಟ್ ಮಾಡಿ.",
    ],
    "Search and filter every learner by verified skills, projects, and growth.": [
      "सत्यापित कौशल, प्रोजेक्ट और प्रगति के आधार पर सभी शिक्षार्थियों को खोजें और फ़िल्टर करें।",
      "ದೃಢೀಕೃತ ಕೌಶಲ್ಯ, ಪ್ರಾಜೆಕ್ಟ್ ಮತ್ತು ಪ್ರಗತಿಯ ಆಧಾರದ ಮೇಲೆ ಕಲಿಯುವವರನ್ನು ಹುಡುಕಿ ಮತ್ತು ಫಿಲ್ಟರ್ ಮಾಡಿ.",
    ],
    "Blind Screening hides college name, tier, and grades during initial review.": [
      "निष्पक्ष स्क्रीनिंग प्रारंभिक समीक्षा में कॉलेज का नाम, टियर और अंक छिपा देती है।",
      "ಬ್ಲೈಂಡ್ ಸ್ಕ್ರೀನಿಂಗ್ ಆರಂಭಿಕ ಪರಿಶೀಲನೆಯಲ್ಲಿ ಕಾಲೇಜಿನ ಹೆಸರು, ಟೈಯರ್ ಮತ್ತು ಅಂಕಗಳನ್ನು ಮರೆಮಾಡುತ್ತದೆ.",
    ],
    "Shortlist, compare 2–4 candidates side-by-side, update status & share feedback.": [
      "शॉर्टलिस्ट करें, 2–4 उम्मीदवारों की तुलना करें, स्थिति अपडेट करें और फ़ीडबैक साझा करें।",
      "ಶಾರ್ಟ್‌ಲಿಸ್ಟ್ ಮಾಡಿ, 2–4 ಅಭ್ಯರ್ಥಿಗಳನ್ನು ಹೋಲಿಸಿ, ಸ್ಥಿತಿಯನ್ನು ನವೀಕರಿಸಿ ಮತ್ತು ಪ್ರತಿಕ್ರಿಯೆ ಹಂಚಿಕೊಳ್ಳಿ.",
    ],
    "Create Student Account": ["छात्र खाता बनाएँ", "ವಿದ್ಯಾರ್ಥಿ ಖಾತೆ ರಚಿಸಿ"],
    "Create Employer Account": ["नियोक्ता खाता बनाएँ", "ಉದ್ಯೋಗದಾತ ಖಾತೆ ರಚಿಸಿ"],

    // --- Auth Pages ---
    "STUDENT PORTAL": ["छात्र पोर्टल", "ವಿದ್ಯಾರ್ಥಿ ಪೋರ್ಟಲ್"],
    "EMPLOYER PORTAL": ["नियोक्ता पोर्टल", "ಉದ್ಯೋಗದಾತ ಪೋರ್ಟಲ್"],
    "EMPLOYER / RECRUITER PORTAL": ["नियोक्ता / रिक्रूटर पोर्टल", "ಉದ್ಯೋಗದಾತ / ನೇಮಕಾತಿದಾರ ಪೋರ್ಟಲ್"],
    "Student Login & Registration": ["छात्र लॉगिन और पंजीकरण", "ವಿದ್ಯಾರ್ಥಿ ಲಾಗಿನ್ ಮತ್ತು ನೋಂದಣಿ"],
    "Employer Login & Registration": ["नियोक्ता लॉगिन और पंजीकरण", "ಉದ್ಯೋಗದಾತ ಲಾಗಿನ್ ಮತ್ತು ನೋಂದಣಿ"],
    "Salted scrypt password hashing + SQLite server-side sessions.": ["सॉल्टेड scrypt पासवर्ड हैशिंग + SQLite सर्वर-साइड सत्र।", "ಸಾಲ್ಟೆಡ್ scrypt ಪಾಸ್‌ವರ್ಡ್ ಹ್ಯಾಶಿಂಗ್ + SQLite ಸರ್ವರ್-ಸೈಡ್ ಸೆಷನ್‌ಗಳು."],
    "Student": ["छात्र", "ವಿದ್ಯಾರ್ಥಿ"],
    "Employer": ["नियोक्ता", "ಉದ್ಯೋಗದಾತ"],
    "Login": ["लॉगिन", "ಲಾಗಿನ್"],
    "Register": ["पंजीकरण", "ನೋಂದಣಿ"],
    "Forgot Password": ["पासवर्ड भूल गए", "ಪಾಸ್‌ವರ್ಡ್ ಮರೆತಿದ್ದೀರಾ"],
    "Email Address": ["ईमेल पता", "ಇಮೇಲ್ ವಿಳಾಸ"],
    "Official Email": ["आधिकारिक ईमेल", "ಅಧಿಕೃತ ಇಮೇಲ್"],
    "Account Email": ["खाता ईमेल", "ಖಾತೆ ಇಮೇಲ್"],
    "Password": ["पासवर्ड", "ಪಾಸ್‌ವರ್ಡ್"],
    "Password (min 6 chars)": ["पासवर्ड (न्यूनतम 6 अक्षर)", "ಪಾಸ್‌ವರ್ಡ್ (ಕನಿಷ್ಠ 6 ಅಕ್ಷರ)"],
    "New Password (min 6 chars)": ["नया पासवर्ड (न्यूनतम 6 अक्षर)", "ಹೊಸ ಪಾಸ್‌ವರ್ಡ್ (ಕನಿಷ್ಠ 6 ಅಕ್ಷರ)"],
    "Sign In": ["साइन इन करें", "ಸೈನ್ ಇನ್ ಮಾಡಿ"],
    "Demo Account Quick-Fill:": ["डेमो खाता त्वरित भरें:", "ಡೆಮೊ ಖಾತೆ ತ್ವರಿತ ಭರ್ತಿ:"],
    "Full Name": ["पूरा नाम", "ಪೂರ್ಣ ಹೆಸರು"],
    "College / University": ["कॉलेज / विश्वविद्यालय", "ಕಾಲೇಜು / ವಿಶ್ವವಿದ್ಯಾಲಯ"],
    "Degree & Branch": ["डिग्री और शाखा", "ಪದವಿ ಮತ್ತು ಶಾಖೆ"],
    "Year of Study": ["अध्ययन वर्ष", "ಅಧ್ಯಯನದ ವರ್ಷ"],
    "1st Year": ["प्रथम वर्ष", "ಮೊದಲ ವರ್ಷ"],
    "2nd Year": ["द्वितीय वर्ष", "ಎರಡನೇ ವರ್ಷ"],
    "3rd Year": ["तृतीय वर्ष", "ಮೂರನೇ ವರ್ಷ"],
    "Final Year": ["अंतिम वर्ष", "ಅಂತಿಮ ವರ್ಷ"],
    "Recent Graduate": ["हाल ही में स्नातक", "ಇತ್ತೀಚಿನ ಪದವೀಧರ"],
    "Preferred Language": ["पसंदीदा भाषा", "ಆದ್ಯತೆಯ ಭಾಷೆ"],
    "Connectivity": ["इंटरनेट कनेक्टिविटी", "ಸಂಪರ್ಕ ಸ್ಥಿತಿ"],
    "Target Role": ["लक्षित भूमिका", "ಗುರಿ ಹುದ್ದೆ"],
    "Create Student Account & Enter Dashboard": ["छात्र खाता बनाएँ और डैशबोर्ड खोलें", "ವಿದ್ಯಾರ್ಥಿ ಖಾತೆ ರಚಿಸಿ ಮತ್ತು ಡ್ಯಾಶ್‌ಬೋರ್ಡ್ ತೆರೆಯಿರಿ"],
    "Recruiter Name": ["रिक्रूटर का नाम", "ನೇಮಕಾತಿದಾರರ ಹೆಸರು"],
    "Company / Organisation": ["कंपनी / संगठन", "ಕಂಪನಿ / ಸಂಸ್ಥೆ"],
    "Designation": ["पदनाम", "ಹುದ್ದೆ"],
    "Location": ["स्थान", "ಸ್ಥಳ"],
    "Create Employer Account & Open Recruiter Dashboard": ["नियोक्ता खाता बनाएँ और डैशबोर्ड खोलें", "ಉದ್ಯೋಗದಾತ ಖಾತೆ ರಚಿಸಿ ಮತ್ತು ಡ್ಯಾಶ್‌ಬೋರ್ಡ್ ತೆರೆಯಿರಿ"],
    "Generate Reset Code": ["रीसेट कोड बनाएँ", "ರೀಸೆಟ್ ಕೋಡ್ ರಚಿಸಿ"],
    "6-Digit Reset Code": ["6-अंकीय रीसेट कोड", "6-ಅಂಕಿಯ ರೀಸೆಟ್ ಕೋಡ್"],
    "Update Password": ["पासवर्ड अपडेट करें", "ಪಾಸ್‌ವರ್ಡ್ ನವೀಕರಿಸಿ"],
    "No SMTP email server is configured in this offline build, so requesting a reset generates a hashed 6-digit demo code in SQLite and displays it here so you can test password reset end-to-end.": [
      "इस ऑफ़लाइन बिल्ड में SMTP ईमेल सर्वर कॉन्फ़िगर नहीं है - रीसेट अनुरोध पर SQLite में हैश किया गया 6-अंकीय डेमो कोड बनता है और यहाँ दिखता है।",
      "ಈ ಆಫ್‌ಲೈನ್ ಬಿಲ್ಡ್‌ನಲ್ಲಿ SMTP ಇಮೇಲ್ ಸರ್ವರ್ ಇಲ್ಲ - ರೀಸೆಟ್ ವಿನಂತಿಸಿದಾಗ SQLite ನಲ್ಲಿ ಹ್ಯಾಶ್ ಮಾಡಿದ 6-ಅಂಕಿಯ ಡೆಮೊ ಕೋಡ್ ರಚಿಸಿ ಇಲ್ಲಿ ತೋರಿಸಲಾಗುತ್ತದೆ.",
    ],

    // --- Student Dashboard ---
    "My Student Dashboard": ["मेरा छात्र डैशबोर्ड", "ನನ್ನ ವಿದ್ಯಾರ್ಥಿ ಡ್ಯಾಶ್‌ಬೋರ್ಡ್"],
    "Manage your profile, verify skills, track growth, and apply to skill-first roles.": [
      "अपनी प्रोफ़ाइल प्रबंधित करें, कौशल सत्यापित करें, प्रगति ट्रैक करें और आवेदन करें।",
      "ನಿಮ್ಮ ಪ್ರೊಫೈಲ್ ನಿರ್ವಹಿಸಿ, ಕೌಶಲ್ಯಗಳನ್ನು ದೃಢೀಕರಿಸಿ, ಪ್ರಗತಿ ಟ್ರ್ಯಾಕ್ ಮಾಡಿ ಮತ್ತು ಅರ್ಜಿ ಸಲ್ಲಿಸಿ.",
    ],
    "Fairness & Verifier Lab": ["निष्पक्षता व सत्यापन लैब", "ನ್ಯಾಯಸಮ್ಮತತೆ ಮತ್ತು ಪರಿಶೀಲನಾ ಲ್ಯಾಬ್"],
    "Take Assessment →": ["मूल्यांकन दें →", "ಮೌಲ್ಯಮಾಪನ ನೀಡಿ →"],
    "A. My Profile": ["A. मेरी प्रोफ़ाइल", "A. ನನ್ನ ಪ್ರೊಫೈಲ್"],
    "B. My Skills": ["B. मेरे कौशल", "B. ನನ್ನ ಕೌಶಲ್ಯಗಳು"],
    "C. Adaptive Assessment": ["C. अनुकूली मूल्यांकन", "C. ಹೊಂದಿಕೊಳ್ಳುವ ಮೌಲ್ಯಮಾಪನ"],
    "D. My Growth": ["D. मेरी प्रगति", "D. ನನ್ನ ಪ್ರಗತಿ"],
    "E. Opportunities": ["E. अवसर", "E. ಅವಕಾಶಗಳು"],
    "F. Applications": ["F. आवेदन", "F. ಅರ್ಜಿಗಳು"],
    "G. Feedback": ["G. फ़ीडबैक", "G. ಪ್ರತಿಕ್ರಿಯೆ"],
    "My Profile & Evidence Portfolio": ["मेरी प्रोफ़ाइल और प्रमाण पोर्टफोलियो", "ನನ್ನ ಪ್ರೊಫೈಲ್ ಮತ್ತು ಪುರಾವೆ ಪೋರ್ಟ್‌ಫೋಲಿಯೊ"],
    "You control personal info, projects, links & self-reported skills. Verified scores update only via assessments.": [
      "व्यक्तिगत जानकारी, प्रोजेक्ट, लिंक और स्व-घोषित कौशल आपके नियंत्रण में हैं। सत्यापित स्कोर केवल मूल्यांकन से अपडेट होते हैं।",
      "ವೈಯಕ್ತಿಕ ಮಾಹಿತಿ, ಪ್ರಾಜೆಕ್ಟ್, ಲಿಂಕ್‌ಗಳು ಮತ್ತು ಸ್ವಯಂ-ವರದಿ ಕೌಶಲ್ಯಗಳು ನಿಮ್ಮ ನಿಯಂತ್ರಣದಲ್ಲಿವೆ. ದೃಢೀಕೃತ ಸ್ಕೋರ್‌ಗಳು ಮೌಲ್ಯಮಾಪನದಿಂದ ಮಾತ್ರ ನವೀಕರಣಗೊಳ್ಳುತ್ತವೆ.",
    ],
    "Weekly Hours": ["साप्ताहिक घंटे", "ವಾರದ ಗಂಟೆಗಳು"],
    "GitHub Profile URL": ["GitHub प्रोफ़ाइल लिंक", "GitHub ಪ್ರೊಫೈಲ್ ಲಿಂಕ್"],
    "Portfolio / Resume Link": ["पोर्टफोलियो / रिज़्यूमे लिंक", "ಪೋರ್ಟ್‌ಫೋಲಿಯೊ / ರೆಸ್ಯೂಮ್ ಲಿಂಕ್"],
    "Short Bio": ["संक्षिप्त परिचय", "ಸಂಕ್ಷಿಪ್ತ ಪರಿಚಯ"],
    "Certifications (one per line)": ["प्रमाणपत्र (प्रति पंक्ति एक)", "ಪ್ರಮಾಣಪತ್ರಗಳು (ಸಾಲಿಗೆ ಒಂದು)"],
    "Achievements (one per line)": ["उपलब्धियाँ (प्रति पंक्ति एक)", "ಸಾಧನೆಗಳು (ಸಾಲಿಗೆ ಒಂದು)"],
    "Save Profile Changes": ["प्रोफ़ाइल सहेजें", "ಪ್ರೊಫೈಲ್ ಉಳಿಸಿ"],
    "My Skills - Self-Reported vs. Assessment-Verified": ["मेरे कौशल - स्व-घोषित बनाम सत्यापित", "ನನ್ನ ಕೌಶಲ್ಯಗಳು - ಸ್ವಯಂ-ವರದಿ vs ದೃಢೀಕೃತ"],
    "Employers clearly see verified task proof separated from self-reported claims.": [
      "नियोक्ता स्व-दावों से अलग सत्यापित कार्य प्रमाण स्पष्ट रूप से देखते हैं।",
      "ಉದ್ಯೋಗದಾತರು ಸ್ವಯಂ-ದಾವೆಗಳಿಂದ ಪ್ರತ್ಯೇಕವಾದ ದೃಢೀಕೃತ ಕಾರ್ಯ ಪುರಾವೆಯನ್ನು ಸ್ಪಷ್ಟವಾಗಿ ನೋಡುತ್ತಾರೆ.",
    ],
    "Verify via Assessment →": ["मूल्यांकन से सत्यापित करें →", "ಮೌಲ್ಯಮಾಪನದ ಮೂಲಕ ದೃಢೀಕರಿಸಿ →"],
    "Self-Reported": ["स्व-घोषित", "ಸ್ವಯಂ-ವರದಿ"],
    "Verified Level": ["सत्यापित स्तर", "ದೃಢೀಕೃತ ಮಟ್ಟ"],
    "Evidence Source": ["प्रमाण स्रोत", "ಪುರಾವೆ ಮೂಲ"],
    "Evidence Submitted": ["प्रस्तुत प्रमाण", "ಸಲ್ಲಿಸಿದ ಪುರಾವೆ"],
    "Adaptive 4-Question Assessment (IRT-lite)": ["अनुकूली 4-प्रश्न मूल्यांकन (IRT-lite)", "ಹೊಂದಿಕೊಳ್ಳುವ 4-ಪ್ರಶ್ನೆಗಳ ಮೌಲ್ಯಮಾಪನ (IRT-lite)"],
    "Results save directly to your verified student record in SQLite.": ["परिणाम सीधे आपके सत्यापित छात्र रिकॉर्ड में सहेजे जाते हैं।", "ಫಲಿತಾಂಶಗಳು ನೇರವಾಗಿ ನಿಮ್ಮ ದೃಢೀಕೃತ ವಿದ್ಯಾರ್ಥಿ ದಾಖಲೆಯಲ್ಲಿ ಉಳಿಯುತ್ತವೆ."],
    "Start My 4-Question Challenge": ["मेरी 4-प्रश्न चुनौती शुरू करें", "ನನ್ನ 4-ಪ್ರಶ್ನೆಗಳ ಸವಾಲನ್ನು ಪ್ರಾರಂಭಿಸಿ"],
    "Multilingual Open-Ended Explanation (Part B)": ["बहुभाषी व्याख्या (भाग B)", "ಬಹುಭಾಷಾ ವಿವರಣೆ (ಭಾಗ B)"],
    "Blind 0–4 rubric · Zero demographic inputs · Saves to verified skills.": ["निष्पक्ष 0–4 रूब्रिक · शून्य जनसांख्यिकीय इनपुट · सत्यापित कौशल में सहेजा जाता है।", "ನಿಷ್ಪಕ್ಷಪಾತ 0–4 ರೂಬ್ರಿಕ್ · ಶೂನ್ಯ ಜನಸಂಖ್ಯಾ ಇನ್‌ಪುಟ್ · ದೃಢೀಕೃತ ಕೌಶಲ್ಯದಲ್ಲಿ ಉಳಿಸಲಾಗುತ್ತದೆ."],
    "Quick Demo Fill": ["त्वरित डेमो भरें", "ತ್ವರಿತ ಡೆಮೊ ಭರ್ತಿ"],
    "Score & Save Explanation": ["स्कोर करें और सहेजें", "ಸ್ಕೋರ್ ಮಾಡಿ ಮತ್ತು ಉಳಿಸಿ"],
    "Assessment History": ["मूल्यांकन इतिहास", "ಮೌಲ್ಯಮಾಪನ ಇತಿಹಾಸ"],
    "My Skill Growth Curve": ["मेरी कौशल प्रगति रेखा", "ನನ್ನ ಕೌಶಲ್ಯ ಪ್ರಗತಿ ರೇಖೆ"],
    "Baseline practice through live verified assessments": ["प्रारंभिक अभ्यास से लाइव सत्यापित मूल्यांकन तक", "ಮೂಲ ಅಭ್ಯಾಸದಿಂದ ಲೈವ್ ದೃಢೀಕೃತ ಮೌಲ್ಯಮಾಪನದವರೆಗೆ"],
    "Issue My Blind Credential": ["मेरा निष्पक्ष प्रमाणपत्र बनाएँ", "ನನ್ನ ಬ್ಲೈಂಡ್ ಪ್ರಮಾಣಪತ್ರ ನೀಡಿ"],
    "Skill Gaps vs. Target Role": ["लक्षित भूमिका बनाम कौशल अंतर", "ಗುರಿ ಹುದ್ದೆ vs ಕೌಶಲ್ಯ ಅಂತರ"],
    "Recommended Roadmap & Milestones": ["अनुशंसित रोडमैप और पड़ाव", "ಶಿಫಾರಸು ಮಾಡಿದ ರೋಡ್‌ಮ್ಯಾಪ್ ಮತ್ತು ಮೈಲಿಗಲ್ಲುಗಳು"],
    "Check off completed items (saved persistently to your account).": ["पूर्ण आइटम चिह्नित करें (आपके खाते में स्थायी रूप से सहेजे जाएँगे).", "ಪೂರ್ಣಗೊಂಡ ಅಂಶಗಳನ್ನು ಗುರುತಿಸಿ (ನಿಮ್ಮ ಖಾತೆಯಲ್ಲಿ ಶಾಶ್ವತವಾಗಿ ಉಳಿಸಲಾಗುತ್ತದೆ)."],
    "Active Employer Opportunities": ["सक्रिय नियोक्ता अवसर", "ಸಕ್ರಿಯ ಉದ್ಯೋಗದಾತ ಅವಕಾಶಗಳು"],
    "Matched against your verified skills · One-click apply with duplicate prevention.": ["आपके सत्यापित कौशल से मिलान · डुप्लिकेट रोकथाम के साथ एक-क्लिक आवेदन।", "ನಿಮ್ಮ ದೃಢೀಕೃತ ಕೌಶಲ್ಯಗಳೊಂದಿಗೆ ಹೊಂದಾಣಿಕೆ · ನಕಲಿ ಅರ್ಜಿ ತಡೆಯೊಂದಿಗೆ ಒಂದು-ಕ್ಲಿಕ್ ಅರ್ಜಿ."],
    "Apply Now": ["अभी आवेदन करें", "ಈಗಲೇ ಅರ್ಜಿ ಸಲ್ಲಿಸಿ"],
    "My Applications Tracker": ["मेरा आवेदन ट्रैकर", "ನನ್ನ ಅರ್ಜಿಗಳ ಟ್ರ್ಯಾಕರ್"],
    "Live status synced directly from the Employer Recruitment Portal.": ["नियोक्ता पोर्टल से सीधे सिंक की गई लाइव स्थिति।", "ಉದ್ಯೋಗದಾತ ಪೋರ್ಟಲ್‌ನಿಂದ ನೇರವಾಗಿ ಸಿಂಕ್ ಆಗಿರುವ ಲೈವ್ ಸ್ಥಿತಿ."],
    "Opportunity": ["अवसर", "ಅವಕಾಶ"],
    "Company": ["कंपनी", "ಕಂಪನಿ"],
    "Applied": ["आवेदन तिथि", "ಅರ್ಜಿ ದಿನಾಂಕ"],
    "Last Update": ["अंतिम अपडेट", "ಕೊನೆಯ ನವೀಕರಣ"],
    "Employer Feedback Inbox": ["नियोक्ता फ़ीडबैक इनबॉक्स", "ಉದ್ಯೋಗದಾತ ಪ್ರತಿಕ್ರಿಯೆ ಇನ್‌ಬಾಕ್ಸ್"],
    "Actionable evaluation notes from employers to guide your next skill step.": ["आपके अगले कौशल चरण के लिए नियोक्ताओं से प्राप्त सुझाव।", "ನಿಮ್ಮ ಮುಂದಿನ ಕೌಶಲ್ಯ ಹೆಜ್ಜೆಗಾಗಿ ಉದ್ಯೋಗದಾತರ ಮೌಲ್ಯಮಾಪನ ಟಿಪ್ಪಣಿಗಳು."],

    // --- Employer Dashboard ---
    "Recruiter Dashboard": ["रिक्रूटर डैशबोर्ड", "ನೇಮಕಾತಿ ಡ್ಯಾಶ್‌ಬೋರ್ಡ್"],
    "Discover students by verified ability, shortlist & compare candidates, and sync hiring feedback.": [
      "सत्यापित योग्यता से छात्रों को खोजें, शॉर्टलिस्ट व तुलना करें, और भर्ती फ़ीडबैक सिंक करें।",
      "ದೃಢೀಕೃತ ಸಾಮರ್ಥ್ಯದಿಂದ ವಿದ್ಯಾರ್ಥಿಗಳನ್ನು ಹುಡುಕಿ, ಶಾರ್ಟ್‌ಲಿಸ್ಟ್ ಮತ್ತು ಹೋಲಿಕೆ ಮಾಡಿ, ಪ್ರತಿಕ್ರಿಯೆ ಸಿಂಕ್ ಮಾಡಿ.",
    ],
    "Blind Screening ON": ["ब्लाइंड स्क्रीनिंग चालू", "ಬ್ಲೈಂಡ್ ಸ್ಕ್ರೀನಿಂಗ್ ಆನ್"],
    "Blind Screening OFF": ["ब्लाइंड स्क्रीनिंग बंद", "ಬ್ಲೈಂಡ್ ಸ್ಕ್ರೀನಿಂಗ್ ಆಫ್"],
    "A. Overview": ["A. सारांश", "A. ಅವಲೋಕನ"],
    "B. Create Opportunity": ["B. अवसर बनाएँ", "B. ಅವಕಾಶ ರಚಿಸಿ"],
    "C. Discover Students": ["C. छात्र खोजें", "C. ವಿದ್ಯಾರ್ಥಿಗಳನ್ನು ಹುಡುಕಿ"],
    "D. Shortlisted Candidates": ["D. शॉर्टलिस्ट उम्मीदवार", "D. ಶಾರ್ಟ್‌ಲಿಸ್ಟ್ ಅಭ್ಯರ್ಥಿಗಳು"],
    "E. Applications & Profile": ["E. आवेदन और प्रोफ़ाइल", "E. ಅರ್ಜಿಗಳು ಮತ್ತು ಪ್ರೊಫೈಲ್"],
    "Available Learners": ["उपलब्ध शिक्षार्थी", "ಲಭ್ಯವಿರುವ ಕಲಿಯುವವರು"],
    "Active Opportunities": ["सक्रिय अवसर", "ಸಕ್ರಿಯ ಅವಕಾಶಗಳು"],
    "Applications Received": ["प्राप्त आवेदन", "ಬಂದಿರುವ ಅರ್ಜಿಗಳು"],
    "Shortlisted": ["शॉर्टलिस्ट", "ಶಾರ್ಟ್‌ಲಿಸ್ಟ್"],
    "Pending Evaluations": ["लंबित मूल्यांकन", "ಬಾಕಿ ಮೌಲ್ಯಮಾಪನಗಳು"],
    "Recent Applications": ["हाल के आवेदन", "ಇತ್ತೀಚಿನ ಅರ್ಜಿಗಳು"],
    "Discover Students →": ["छात्र खोजें →", "ವಿದ್ಯಾರ್ಥಿಗಳನ್ನು ಹುಡುಕಿ →"],
    "Candidate": ["उम्मीदवार", "ಅಭ್ಯರ್ಥಿ"],
    "Action": ["कार्रवाई", "ಕ್ರಿಯೆ"],
    "Actions": ["कार्रवाइयाँ", "ಕ್ರಿಯೆಗಳು"],
    "View Profile": ["प्रोफ़ाइल देखें", "ಪ್ರೊಫೈಲ್ ನೋಡಿ"],
    "Post a New Skill-First Opportunity": ["नया कौशल-प्रಧಾನ अवसर पोस्ट करें", "ಹೊಸ ಕೌಶಲ್ಯ-ಪ್ರಧಾನ ಅವಕಾಶ ಪೋಸ್ಟ್ ಮಾಡಿ"],
    "Opportunity Title": ["अवसर का शीर्षक", "ಅವಕಾಶದ ಶೀರ್ಷಿಕೆ"],
    "Openings": ["रिक्तियाँ", "ಖಾಲಿ ಹುದ್ದೆಗಳು"],
    "Description": ["विवरण", "ವಿವರಣೆ"],
    "Application Deadline": ["आवेदन की अंतिम तिथि", "ಅರ್ಜಿ ಗಡುವು"],
    "Preferred Projects / Experience": ["पसंदीदा प्रोजेक्ट / अनुभव", "ಆದ್ಯತೆಯ ಪ್ರಾಜೆಕ್ಟ್ / ಅನುಭವ"],
    "Eligibility Criteria": ["पात्रता मानदंड", "ಅರ್ಹತಾ ಮಾನದಂಡ"],
    "Publish Opportunity": ["अवसर प्रकाशित करें", "ಅವಕಾಶ ಪ್ರಕಟಿಸಿ"],
    "My Posted Opportunities": ["मेरे पोस्ट किए गए अवसर", "ನಾನು ಪೋಸ್ಟ್ ಮಾಡಿದ ಅವಕಾಶಗಳು"],
    "Close Role": ["रोल बंद करें", "ಹುದ್ದೆ ಮುಚ್ಚಿ"],
    "Reopen Role": ["रोल फिर खोलें", "ಹುದ್ದೆ ಮತ್ತೆ ತೆರೆಯಿರಿ"],
    "Discover Students (Shared Directory)": ["छात्र खोजें (साझा निर्देशिका)", "ವಿದ್ಯಾರ್ಥಿಗಳನ್ನು ಹುಡುಕಿ (ಹಂಚಿದ ಡೈರೆಕ್ಟರಿ)"],
    "Includes all 120 seeded learners + every newly registered student account.": ["सभी 120 सीडेड शिक्षार्थी + हर नया पंजीकृत छात्र शामिल है।", "ಎಲ್ಲಾ 120 ಸೀಡೆಡ್ ಕಲಿಯುವವರು + ಹೊಸದಾಗಿ ನೋಂದಾಯಿತ ವಿದ್ಯಾರ್ಥಿಗಳು ಸೇರಿದ್ದಾರೆ."],
    "Search Name / ID / Skill / Project": ["नाम / ID / कौशल / प्रोजेक्ट खोजें", "ಹೆಸರು / ID / ಕೌಶಲ್ಯ / ಪ್ರಾಜೆಕ್ಟ್ ಹುಡುಕಿ"],
    "Skill IDs (comma-sep)": ["कौशल ID (अल्पविराम से)", "ಕೌಶಲ್ಯ ID (ಅಲ್ಪವಿರಾಮದಿಂದ)"],
    "Min Level": ["न्यूनतम स्तर", "ಕನಿಷ್ಠ ಮಟ್ಟ"],
    "Any": ["कोई भी", "ಯಾವುದಾದರೂ"],
    "Projects only": ["केवल प्रोजेक्ट वाले", "ಪ್ರಾಜೆಕ್ಟ್ ಇರುವವರು ಮಾತ್ರ"],
    "Filter": ["फ़िल्टर करें", "ಫಿಲ್ಟರ್ ಮಾಡಿ"],
    "+ Shortlist": ["+ शॉर्टलिस्ट", "+ ಶಾರ್ಟ್‌ಲಿಸ್ಟ್"],
    "✓ Shortlisted": ["✓ शॉर्टलिस्टेड", "✓ ಶಾರ್ಟ್‌ಲಿಸ್ಟ್ ಆಗಿದೆ"],
    "Shortlisted Candidates": ["शॉर्टलिस्ट उम्मीदवार", "ಶಾರ್ಟ್‌ಲಿಸ್ಟ್ ಅಭ್ಯರ್ಥಿಗಳು"],
    "Select 2–4 candidates to compare side-by-side, move stages, or remove.": ["तुलना के लिए 2–4 उम्मीदवार चुनें, चरण बदलें या हटाएँ।", "ಹೋಲಿಸಲು 2–4 ಅಭ್ಯರ್ಥಿಗಳನ್ನು ಆರಿಸಿ, ಹಂತ ಬದಲಿಸಿ ಅಥವಾ ತೆಗೆಯಿರಿ."],
    "Compare": ["तुलना", "ಹೋಲಿಕೆ"],
    "Skills": ["कौशल", "ಕೌಶಲ್ಯಗಳು"],
    "Assessment": ["मूल्यांकन", "ಮೌಲ್ಯಮಾಪನ"],
    "Evidence": ["प्रमाण", "ಪುರಾವೆ"],
    "Stage": ["चरण", "ಹಂತ"],
    "View": ["देखें", "ನೋಡಿ"],
    "Remove": ["हटाएँ", "ತೆಗೆಯಿರಿ"],
    "Side-by-Side Candidate Comparison": ["उम्मीदवारों की आमने-सामने तुलना", "ಅಭ್ಯರ್ಥಿಗಳ ಪಕ್ಕ-ಪಕ್ಕದ ಹೋಲಿಕೆ"],
    "Close": ["बंद करें", "ಮುಚ್ಚಿ"],
    "Incoming Applications - Update Status & Send Feedback": ["प्राप्त आवेदन - स्थिति अपडेट करें और फ़ीडबैक भेजें", "ಬಂದಿರುವ ಅರ್ಜಿಗಳು - ಸ್ಥಿತಿ ನವೀಕರಿಸಿ ಮತ್ತು ಪ್ರತಿಕ್ರಿಯೆ ಕಳುಹಿಸಿ"],
    "Cover Note": ["कवर नोट", "ಕವರ್ ನೋಟ್"],
    "Feedback & Save": ["फ़ीडबैक व सहेजें", "ಪ್ರತಿಕ್ರಿಯೆ ಮತ್ತು ಉಳಿಸಿ"],
    "Save": ["सहेजें", "ಉಳಿಸಿ"],
    "Recruiter Profile": ["रिक्रूटर प्रोफ़ाइल", "ನೇಮಕಾತಿದಾರರ ಪ್ರೊಫೈಲ್"],
    "Company Website": ["कंपनी वेबसाइट", "ಕಂಪನಿ ವೆಬ್‌ಸೈಟ್"],
    "Save Employer Profile": ["नियोक्ता प्रोफ़ाइल सहेजें", "ಉದ್ಯೋಗದಾತ ಪ್ರೊಫೈಲ್ ಉಳಿಸಿ"],
    "Candidate Profile": ["उम्मीदवार प्रोफ़ाइल", "ಅಭ್ಯರ್ಥಿ ಪ್ರೊಫೈಲ್"],
    "Blind Screening": ["ब्लाइंड स्क्रीनिंग", "ಬ್ಲೈಂಡ್ ಸ್ಕ್ರೀನಿಂಗ್"],
    "Send Feedback": ["फ़ीडबैक भेजें", "ಪ್ರತಿಕ್ರಿಯೆ ಕಳುಹಿಸಿ"],
    "+ Add to Shortlist": ["+ शॉर्टलिस्ट में जोड़ें", "+ ಶಾರ್ಟ್‌ಲಿಸ್ಟ್‌ಗೆ ಸೇರಿಸಿ"],

    // --- 5-Module Lab Views ---
    "Don’t screen degrees. Reveal ability.": ["डिग्री से चयन न करें। योग्यता उजागर करें।", "ಪದವಿಗಳಿಂದ ಆಯ್ಕೆ ಮಾಡಬೇಡಿ. ಸಾಮರ್ಥ್ಯವನ್ನು ಬಹಿರಂಗಪಡಿಸಿ."],
    "Don't screen degrees. Reveal ability.": ["डिग्री से चयन न करें। योग्यता उजागर करें।", "ಪದವಿಗಳಿಂದ ಆಯ್ಕೆ ಮಾಡಬೇಡಿ. ಸಾಮರ್ಥ್ಯವನ್ನು ಬಹಿರಂಗಪಡಿಸಿ."],
    "SkillProof replaces college-tier and marks filters with adaptive tasks, blind EN / HI / KN scoring, low-data roadmaps, and tamper-proof credentials - working 100% offline.": [
      "SkillProof कॉलेज-टियर और अंक फ़िल्टर को अनुकूली कार्यों, निष्पक्ष EN / HI / KN स्कोरिंग, कम-डेटा रोडमैप और छेड़छाड़-रोधी प्रमाणपत्रों से बदलता है - 100% ऑफ़लाइन।",
      "SkillProof ಕಾಲೇಜು-ಟೈಯರ್ ಮತ್ತು ಅಂಕ ಫಿಲ್ಟರ್‌ಗಳನ್ನು ಹೊಂದಿಕೊಳ್ಳುವ ಕಾರ್ಯಗಳು, ನಿಷ್ಪಕ್ಷಪಾತ EN / HI / KN ಸ್ಕೋರಿಂಗ್, ಕಡಿಮೆ-ಡೇಟಾ ರೋಡ್‌ಮ್ಯಾಪ್ ಮತ್ತು ಪ್ರಮಾಣಪತ್ರಗಳಿಂದ ಬದಲಾಯಿಸುತ್ತದೆ - 100% ಆಫ್‌ಲೈನ್.",
    ],
    "bias variance": ["पक्षपात विचरण", "ಪಕ್ಷಪಾತ ವ್ಯತ್ಯಾಸ"],
    "blind rubric": ["निष्पक्ष रूब्रिक", "ನಿಷ್ಪಕ್ಷಪಾತ ರೂಬ್ರಿಕ್"],
    "1-CLICK HIDDEN TALENT SPOTLIGHTS": ["1-क्लिक छिपी प्रतिभा स्पॉटलाइट", "1-ಕ್ಲಿಕ್ ಗುಪ್ತ ಪ್ರತಿಭೆ ಸ್ಪಾಟ್‌ಲೈಟ್"],
    "Adaptive Assessment & Explainable Scoring": ["अनुकूली मूल्यांकन और व्याख्यात्मक स्कोरिंग", "ಹೊಂದಿಕೊಳ್ಳುವ ಮೌಲ್ಯಮಾಪನ ಮತ್ತು ವಿವರಣಾತ್ಮಕ ಸ್ಕೋರಿಂಗ್"],
    "4-question IRT-lite challenge with timing integrity checks, paired with a blind multilingual open-answer scorer.": [
      "समय अखंडता जाँच के साथ 4-प्रश्न IRT-lite चुनौती और निष्पक्ष बहुभाषी व्याख्या स्कोरर।",
      "ಸಮಯ ಸಮಗ್ರತೆ ಪರಿಶೀಲನೆಯೊಂದಿಗೆ 4-ಪ್ರಶ್ನೆಗಳ IRT-lite ಸವಾಲು ಮತ್ತು ನಿಷ್ಪಕ್ಷಪಾತ ಬಹುಭಾಷಾ ಸ್ಕೋರರ್.",
    ],
    "Active Learner": ["सक्रिय शिक्षार्थी", "ಸಕ್ರಿಯ ಕಲಿಯುವವರು"],
    "Start 4-Question Challenge": ["4-प्रश्न चुनौती शुरू करें", "4-ಪ್ರಶ್ನೆಗಳ ಸವಾಲನ್ನು ಪ್ರಾರಂಭಿಸಿ"],
    "View Roadmap →": ["रोडमैप देखें →", "ರೋಡ್‌ಮ್ಯಾಪ್ ನೋಡಿ →"],
    "What Paper Filters See": ["कागज़ी फ़िल्टर क्या देखते हैं", "ಕಾಗದದ ಫಿಲ್ಟರ್‌ಗಳು ನೋಡುವುದು"],
    "What SkillProof Sees": ["SkillProof क्या देखता है", "SkillProof ನೋಡುವುದು"],
    "College tier, marks & connectivity": ["कॉलेज टियर, अंक और कनेक्टिविटी", "ಕಾಲೇಜು ಟೈಯರ್, ಅಂಕಗಳು ಮತ್ತು ಸಂಪರ್ಕ"],
    "Observed task ability (blind to proxies)": ["देखी गई कार्य योग्यता (पक्षपात-मुक्त)", "ಗಮನಿಸಿದ ಕಾರ್ಯ ಸಾಮರ್ಥ್ಯ (ಪಕ್ಷಪಾತ-ಮುಕ್ತ)"],
    "Part A · 4-Question Adaptive Challenge (IRT-lite)": ["भाग A · 4-प्रश्न अनुकूली चुनौती (IRT-lite)", "ಭಾಗ A · 4-ಪ್ರಶ್ನೆಗಳ ಹೊಂದಿಕೊಳ್ಳುವ ಸವಾಲು (IRT-lite)"],
    "Not Started": ["शुरू नहीं हुआ", "ಪ್ರಾರಂಭವಾಗಿಲ್ಲ"],
    "Part B · Multilingual Open-Ended Explanation": ["भाग B · बहुभाषी व्याख्या", "ಭಾಗ B · ಬಹುಭಾಷಾ ವಿವರಣೆ"],
    "Scored offline on 0–4 rubric · Zero demographic inputs passed into scorer.": ["0–4 रूब्रिक पर ऑफ़लाइन स्कोर · स्कोरर में शून्य जनसांख्यिकीय इनपुट।", "0–4 ರೂಬ್ರಿಕ್‌ನಲ್ಲಿ ಆಫ್‌ಲೈನ್ ಸ್ಕೋರ್ · ಸ್ಕೋರರ್‌ನಲ್ಲಿ ಶೂನ್ಯ ಜನಸಂಖ್ಯಾ ಇನ್‌ಪುಟ್."],
    "Blind Scorer Lock ON": ["निष्पक्ष स्कोरर लॉक चालू", "ಬ್ಲೈಂಡ್ ಸ್ಕೋರರ್ ಲಾಕ್ ಆನ್"],
    "Choose Prompt": ["प्रश्न चुनें", "ಪ್ರಶ್ನೆ ಆಯ್ಕೆಮಾಡಿ"],
    "Quick-Fill Demo Answers (EN / HI / KN)": ["त्वरित डेमो उत्तर (EN / HI / KN)", "ತ್ವರಿತ ಡೆಮೊ ಉತ್ತರಗಳು (EN / HI / KN)"],
    "Your Answer (English, Hindi, or Kannada)": ["आपका उत्तर (अंग्रेज़ी, हिन्दी या कन्नड़)", "ನಿಮ್ಮ ಉತ್ತರ (ಇಂಗ್ಲಿಷ್, ಹಿಂದಿ ಅಥವಾ ಕನ್ನಡ)"],
    "🎤 Speak (Mic)": ["🎤 बोलें (माइक)", "🎤 ಮಾತನಾಡಿ (ಮೈಕ್)"],
    "Score My Explanation": ["मेरी व्याख्या स्कोर करें", "ನನ್ನ ವಿವರಣೆಯನ್ನು ಸ್ಕೋರ್ ಮಾಡಿ"],
    "Live Adaptive Difficulty Curve": ["लाइव अनुकूली कठिनाई वक्र", "ಲೈವ್ ಹೊಂದಿಕೊಳ್ಳುವ ಕಠಿಣತೆಯ ರೇಖೆ"],
    "Ability estimate θ and item difficulty across steps": ["प्रत्येक चरण पर योग्यता अनुमान θ और प्रश्न कठिनाई", "ಪ್ರತಿ ಹಂತದಲ್ಲಿ ಸಾಮರ್ಥ್ಯ ಅಂದಾಜು θ ಮತ್ತು ಪ್ರಶ್ನೆ ಕಠಿಣತೆ"],
    "Integrity & Anti-Cheat Badge": ["अखंडता और एंटी-चीट बैज", "ಸಮಗ್ರತೆ ಮತ್ತು ಆಂಟಿ-ಚೀಟ್ ಬ್ಯಾಡ್ಜ್"],
    "Speed <3s · Memorised wording · Claimed vs. proven gap": ["गति <3s · रटे शब्द · दावा बनाम प्रमाण अंतर", "ವೇಗ <3s · ಕಂಠಪಾಠ ಪದಗಳು · ದಾವೆ vs ಪುರಾವೆ ಅಂತರ"],
    "VERIFIED": ["सत्यापित", "ದೃಢೀಕೃತ"],
    "Ready - signals update automatically as you answer quiz items and open prompts.": ["तैयार - उत्तर देते ही संकेत स्वतः अपडेट होंगे।", "ಸಿದ್ಧ - ಉತ್ತರಿಸುತ್ತಿದ್ದಂತೆ ಸಂಕೇತಗಳು ಸ್ವಯಂಚಾಲಿತವಾಗಿ ನವೀಕರಣಗೊಳ್ಳುತ್ತವೆ."],
    "Claimed vs. Proven Skills": ["दावा किए गए बनाम सिद्ध कौशल", "ದಾವೆ ಮಾಡಿದ vs ಸಾಬೀತಾದ ಕೌಶಲ್ಯಗಳು"],
    "Self-claims never override observed task evidence": ["स्व-दावे कभी भी कार्य प्रमाण से ऊपर नहीं होते", "ಸ್ವಯಂ-ದಾವೆಗಳು ಕಾರ್ಯ ಪುರಾವೆಯನ್ನು ಮೀರುವುದಿಲ್ಲ"],
    "Skill": ["कौशल", "ಕೌಶಲ್ಯ"],
    "Claim": ["दावा", "ದಾವೆ"],
    "Proven": ["सिद्ध", "ಸಾಬೀತಾಗಿದೆ"],
    "Status": ["स्थिति", "ಸ್ಥಿತಿ"],
    "Prerequisite-Aware Gap Map & Study Roadmap": ["पूर्वापेक्षा-आधारित कौशल अंतर और अध्ययन रोडमैप", "ಪೂರ್ವಾಪೇಕ್ಷಿತ-ಆಧಾರಿತ ಕೌಶಲ್ಯ ಅಂತರ ಮತ್ತು ಅಧ್ಯಯನ ರೋಡ್‌ಮ್ಯಾಪ್"],
    "⬇ Download Roadmap CSV": ["⬇ रोडमैप CSV डाउनलोड करें", "⬇ ರೋಡ್‌ಮ್ಯಾಪ್ CSV ಡೌನ್‌ಲೋಡ್ ಮಾಡಿ"],
    "Issue Credential →": ["प्रमाणपत्र बनाएँ →", "ಪ್ರಮಾಣಪತ್ರ ನೀಡಿ →"],
    "Learner": ["शिक्षार्थी", "ಕಲಿಯುವವರು"],
    "Target Role (J01–J08)": ["लक्षित भूमिका (J01–J08)", "ಗುರಿ ಹುದ್ದೆ (J01–J08)"],
    "Proven vs. Required Skill Levels": ["सिद्ध बनाम आवश्यक कौशल स्तर", "ಸಾಬೀತಾದ vs ಅಗತ್ಯವಿರುವ ಕೌಶಲ್ಯ ಮಟ್ಟಗಳು"],
    "Level 0 (None) to Level 4 (Advanced) · Includes transitive prerequisites": ["स्तर 0 (कोई नहीं) से स्तर 4 (उन्नत) · सभी पूर्वापेक्षाएँ शामिल", "ಮಟ್ಟ 0 (ಯಾವುದೂ ಇಲ್ಲ) ರಿಂದ ಮಟ್ಟ 4 (ಉನ್ನತ) · ಪೂರ್ವಾಪೇಕ್ಷಿತಗಳು ಸೇರಿವೆ"],
    "Prerequisite Dependency Map": ["पूर्वापेक्षा निर्भरता मानचित्र", "ಪೂರ್ವಾಪೇಕ್ಷಿತ ಅವಲಂಬನಾ ನಕ್ಷೆ"],
    "Topological order scheduled before dependent role skills": ["निर्भर कौशल से पहले पूर्वापेक्षाओं का क्रम", "ಅವಲಂಬಿತ ಕೌಶಲ್ಯಗಳಿಗಿಂತ ಮೊದಲು ಪೂರ್ವಾಪೇಕ್ಷಿತಗಳ ಕ್ರಮ"],
    "Week-by-Week Free Resource Plan": ["सप्ताह-दर-सप्ताह निःशुल्क संसाधन योजना", "ವಾರ-ವಾರು ಉಚಿತ ಸಂಪನ್ಮೂಲ ಯೋಜನೆ"],
    "Packed strictly within weekly hours available · Zero paid courses": ["साप्ताहिक उपलब्ध समय के भीतर · शून्य सशुल्क पाठ्यक्रम", "ವಾರದ ಲಭ್ಯ ಸಮಯದೊಳಗೆ · ಶೂನ್ಯ ಪಾವತಿಸಿದ ಕೋರ್ಸ್‌ಗಳು"],
    "Portable Blind Credential & Live Tamper Verifier": ["पोर्टेबल निष्पक्ष प्रमाणपत्र और लाइव सत्यापनकर्ता", "ಪೋರ್ಟಬಲ್ ಬ್ಲೈಂಡ್ ಪ್ರಮಾಣಪತ್ರ ಮತ್ತು ಲೈವ್ ಪರಿಶೀಲಕ"],
    "Cryptographically signed with HMAC-SHA256. Omits college name, college tier, marks, gender, and home language - changing even 1 character breaks verification.": [
      "HMAC-SHA256 द्वारा क्रिप्टोग्राफ़िक रूप से हस्ताक्षरित। कॉलेज, टियर, अंक, लिंग व मातृभाषा बाहर रखे जाते हैं - 1 अक्षर बदलने पर सत्यापन विफल हो जाता है।",
      "HMAC-SHA256 ಮೂಲಕ ಕ್ರಿಪ್ಟೋಗ್ರಾಫಿಕ್ ಆಗಿ ಸಹಿ ಮಾಡಲಾಗಿದೆ. ಕಾಲೇಜು, ಟೈಯರ್, ಅಂಕಗಳು, ಲಿಂಗ ಮತ್ತು ಮಾತೃಭಾಷೆಯನ್ನು ಬಿಡಲಾಗಿದೆ - 1 ಅಕ್ಷರ ಬದಲಾದರೂ ಪರಿಶೀಲನೆ ವಿಫಲವಾಗುತ್ತದೆ.",
    ],
    "Issue Signed Credential": ["हस्ताक्षरित प्रमाणपत्र बनाएँ", "ಸಹಿ ಮಾಡಿದ ಪ್ರಮಾಣಪತ್ರ ನೀಡಿ"],
    "Copy JSON": ["JSON कॉपी करें", "JSON ನಕಲಿಸಿ"],
    "Print Badge": ["बैज प्रिंट करें", "ಬ್ಯಾಡ್ಜ್ ಮುದ್ರಿಸಿ"],
    "⬇ Download JSON": ["⬇ JSON डाउनलोड करें", "⬇ JSON ಡೌನ್‌ಲೋಡ್ ಮಾಡಿ"],
    "SKILLPROOF · VERIFIED BLIND BADGE": ["SKILLPROOF · सत्यापित निष्पक्ष बैज", "SKILLPROOF · ದೃಢೀಕೃತ ಬ್ಲೈಂಡ್ ಬ್ಯಾಡ್ಜ್"],
    "Candidate Not Issued Yet": ["अभी तक जारी नहीं हुआ", "ಇನ್ನೂ ನೀಡಲಾಗಿಲ್ಲ"],
    "Select a learner and click Issue Signed Credential": ["शिक्षार्थी चुनें और 'हस्ताक्षरित प्रमाणपत्र बनाएँ' पर क्लिक करें", "ಕಲಿಯುವವರನ್ನು ಆರಿಸಿ ಮತ್ತು ಸಹಿ ಮಾಡಿದ ಪ್ರಮಾಣಪತ್ರ ನೀಡಿ ಕ್ಲಿಕ್ ಮಾಡಿ"],
    "No skills signed yet": ["अभी कोई कौशल हस्ताक्षरित नहीं", "ಇನ್ನೂ ಯಾವುದೇ ಕೌಶಲ್ಯ ಸಹಿ ಮಾಡಲಾಗಿಲ್ಲ"],
    "Signed Credential JSON": ["हस्ताक्षरित प्रमाणपत्र JSON", "ಸಹಿ ಮಾಡಿದ ಪ್ರಮಾಣಪತ್ರ JSON"],
    "Live Signature Verifier": ["लाइव हस्ताक्षर सत्यापनकर्ता", "ಲೈವ್ ಸಹಿ ಪರಿಶೀಲಕ"],
    "Paste any SkillProof JSON credential. Even a 1-character change triggers TAMPERED.": ["कोई भी SkillProof JSON पेस्ट करें - 1 अक्षर बदलने पर भी TAMPERED चेतावनी।", "ಯಾವುದೇ SkillProof JSON ಅಂಟಿಸಿ - 1 ಅಕ್ಷರ ಬದಲಾದರೂ TAMPERED ಎಚ್ಚರಿಕೆ."],
    "Awaiting Input": ["इनपुट की प्रतीक्षा", "ಇನ್‌ಪುಟ್‌ಗಾಗಿ ಕಾಯುತ್ತಿದೆ"],
    "Credential JSON to Verify": ["सत्यापित करने के लिए JSON", "ಪರಿಶೀಲಿಸಲು JSON ಪ್ರಮಾಣಪತ್ರ"],
    "Verify Signature": ["हस्ताक्षर सत्यापित करें", "ಸಹಿ ಪರಿಶೀಲಿಸಿ"],
    "⚡ Simulate Tampering (1 char)": ["⚡ छेड़छाड़ का परीक्षण (1 अक्षर)", "⚡ ತಿರುಚುವಿಕೆ ಪರೀಕ್ಷೆ (1 ಅಕ್ಷರ)"],
    "Restore Clean JSON": ["मूल JSON वापस लाएँ", "ಮೂಲ JSON ಮರುಸ್ಥಾಪಿಸಿ"],
    "Recruiter Talent Discovery & Growth Over Time": ["रिक्रूटर प्रतिभा खोज और समय के साथ प्रगति", "ನೇಮಕಾತಿ ಪ್ರತಿಭೆ ಹುಡುಕಾಟ ಮತ್ತು ಸಮಯದೊಂದಿಗೆ ಪ್ರಗತಿ"],
    "Search 120 learners by proven skills and project artefacts instead of college tier or marks. Click any candidate to inspect their growth curve.": [
      "कॉलेज टियर या अंकों के बजाय सिद्ध कौशल और प्रोजेक्ट से 120 शिक्षार्थियों को खोजें। प्रगति वक्र देखने के लिए किसी उम्मीदवार पर क्लिक करें।",
      "ಕಾಲೇಜು ಟೈಯರ್ ಅಥವಾ ಅಂಕಗಳ ಬದಲು ಸಾಬೀತಾದ ಕೌಶಲ್ಯ ಮತ್ತು ಪ್ರಾಜೆಕ್ಟ್‌ಗಳಿಂದ 120 ಕಲಿಯುವವರನ್ನು ಹುಡುಕಿ.",
    ],
    "Custom Skill Filter (click to toggle)": ["कस्टम कौशल फ़िल्टर (टॉगल करने के लिए क्लिक करें)", "ಕಸ್ಟಮ್ ಕೌಶಲ್ಯ ಫಿಲ್ಟರ್ (ಟಾಗಲ್ ಮಾಡಲು ಕ್ಲಿಕ್ ಮಾಡಿ)"],
    "Language": ["भाषा", "ಭಾಷೆ"],
    "All Languages": ["सभी भाषाएँ", "ಎಲ್ಲಾ ಭಾಷೆಗಳು"],
    "All": ["सभी", "ಎಲ್ಲಾ"],
    "Search": ["खोजें", "ಹುಡುಕಿ"],
    "Ranked Candidates": ["रैंक किए गए उम्मीदवार", "ಶ್ರೇಯಾಂಕಿತ ಅಭ್ಯರ್ಥಿಗಳು"],
    "Skill Growth Over Time": ["समय के साथ कौशल प्रगति", "ಸಮಯದೊಂದಿಗೆ ಕೌಶಲ್ಯ ಪ್ರಗತಿ"],
    "Click a candidate card to inspect growth": ["प्रगति देखने के लिए उम्मीदवार कार्ड पर क्लिक करें", "ಪ್ರಗತಿ ನೋಡಲು ಅಭ್ಯರ್ಥಿ ಕಾರ್ಡ್ ಕ್ಲಿಕ್ ಮಾಡಿ"],
    "Issue Blind Badge →": ["निष्पक्ष बैज बनाएँ →", "ಬ್ಲೈಂಡ್ ಬ್ಯಾಡ್ಜ್ ನೀಡಿ →"],
    "Bias, Fairness & Multilingual Calibration Audit": ["पक्षपात, निष्पक्षता और बहुभाषी कैलिब्रेशन ऑडिट", "ಪಕ್ಷಪಾತ, ನ್ಯಾಯಸಮ್ಮತತೆ ಮತ್ತು ಬಹುಭಾಷಾ ಕ್ಯಾಲಿಬ್ರೇಶನ್ ಆಡಿಟ್"],
    "Run Live Fairness Audit": ["लाइव निष्पक्षता ऑडिट चलाएँ", "ಲೈವ್ ನ್ಯಾಯಸಮ್ಮತತೆ ಆಡಿಟ್ ನಡೆಸಿ"],
    "⬇ Download Audit CSV": ["⬇ ऑडिट CSV डाउनलोड करें", "⬇ ಆಡಿಟ್ CSV ಡೌನ್‌ಲೋಡ್ ಮಾಡಿ"],
    "Unproven Talent Quadrant · All 120 Learners (Marks % vs. Proven Ability θ)": ["अप्रमाणित प्रतिभा चतुर्थांश · सभी 120 शिक्षार्थी (अंक % बनाम योग्यता θ)", "ಅಪ್ರಮಾಣಿತ ಪ್ರತಿಭೆ ಚತುರ್ಥಾಂಶ · ಎಲ್ಲಾ 120 ಕಲಿಯುವವರು (ಅಂಕ % vs ಸಾಮರ್ಥ್ಯ θ)"],
    "Highlights learners with modest marks (<65%) who prove strong task ability (θ > 0) - the exact talent college-tier cutoffs miss.": [
      "कम अंकों (<65%) वाले उन शिक्षार्थियों को दर्शाता है जो मजबूत कार्य योग्यता (θ > 0) सिद्ध करते हैं।",
      "ಕಡಿಮೆ ಅಂಕಗಳೊಂದಿಗೆ (<65%) ಬಲವಾದ ಕಾರ್ಯ ಸಾಮರ್ಥ್ಯ (θ > 0) ಸಾಬೀತುಪಡಿಸುವ ಕಲಿಯುವವರನ್ನು ತೋರಿಸುತ್ತದೆ.",
    ],
    "Computing…": ["गणना जारी…", "ಲೆಕ್ಕಾಚಾರ ನಡೆಯುತ್ತಿದೆ…"],
    "Pending": ["लंबित", "ಬಾಕಿ ಇದೆ"],
    "Probe Set": ["प्रोब सेट", "ಪ್ರೋಬ್ ಸೆಟ್"],
    "Prompt": ["प्रश्न", "ಪ್ರಶ್ನೆ"],
    "Variance": ["विचरण", "ವ್ಯತ್ಯಾಸ"],
    "Human": ["मानव", "ಮಾನವ"],
    "Lang": ["भाषा", "ಭಾಷೆ"],
    "Diff": ["अंतर", "ವ್ಯತ್ಯಾಸ"],
    "Answer Preview & Explanation": ["उत्तर पूर्वावलोकन और व्याख्या", "ಉತ್ತರ ಪೂರ್ವವೀಕ್ಷಣೆ ಮತ್ತು ವಿವರಣೆ"],
    "IDENTICAL": ["समान", "ಒಂದೇ ರೀತಿ"],
    "DRIFT": ["अंतर", "ವ್ಯತ್ಯಾಸ"],
    "VALID": ["वैध", "ಮಾನ್ಯ"],
    "TAMPERED": ["छेड़छाड़", "ತಿರುಚಲಾಗಿದೆ"],
    "INVALID": ["अमान्य", "ಅಮಾನ್ಯ"],
    "Verified": ["सत्यापित", "ದೃಢೀಕೃತ"],
    "Self-Reported Only": ["केवल स्व-घोषित", "ಸ್ವಯಂ-ವರದಿ ಮಾತ್ರ"],
    "Preliminary Evidence": ["प्रारंभिक प्रमाण", "ಪ್ರಾಥಮಿಕ ಪುರಾವೆ"],
    "Under review": ["समीक्षाधीन", "ಪರಿಶೀಲನೆಯಲ್ಲಿ"],
    "Interview stage": ["साक्षात्कार चरण", "ಸಂದರ್ಶನ ಹಂತ"],
    "Selected": ["चयनित", "ಆಯ್ಕೆಯಾಗಿದೆ"],
    "Not selected": ["अचयनित", "ಆಯ್ಕೆಯಾಗಿಲ್ಲ"],
    "P1 - Database index (for a shop owner)": ["P1 - डेटाबेस इंडेक्स (दुकानदार के लिए)", "P1 - ಡೇಟಾಬೇಸ್ ಇಂಡೆಕ್ಸ್ (ಅಂಗಡಿಯವರಿಗೆ)"],
    "P1 - Database index (shop owner)": ["P1 - डेटाबेस इंडेक्स (दुकानदार)", "P1 - ಡೇಟಾಬೇಸ್ ಇಂಡೆಕ್ಸ್ (ಅಂಗಡಿಯವರು)"],
    "P2 - Sales dropped 20% case": ["P2 - बिक्री 20% गिरने का केस", "P2 - ಮಾರಾಟ 20% ಕುಸಿತದ ಕೇಸ್"],
    "P3 - Project, your part & bug": ["P3 - प्रोजेक्ट, आपका हिस्सा व बग", "P3 - ಪ್ರಾಜೆಕ್ಟ್, ನಿಮ್ಮ ಭಾಗ ಮತ್ತು ದೋಷ"],
    "P3 - Project, your part & what went wrong": ["P3 - प्रोजेक्ट, आपका हिस्सा और क्या गड़बड़ हुई", "P3 - ಪ್ರಾಜೆಕ್ಟ್, ನಿಮ್ಮ ಭಾಗ ಮತ್ತು ಏನು ತಪ್ಪಾಯಿತು"],
    "Submit Answer →": ["उत्तर जमा करें →", "ಉತ್ತರ ಸಲ್ಲಿಸಿ →"],
    "⚡ Submit Fast (1.2s test)": ["⚡ तेज़ जमा करें (1.2s परीक्षण)", "⚡ ವೇಗವಾಗಿ ಸಲ್ಲಿಸಿ (1.2s ಪರೀಕ್ಷೆ)"],
    "Retake Challenge": ["चुनौती फिर से दें", "ಸವಾಲನ್ನು ಮತ್ತೆ ತೆಗೆದುಕೊಳ್ಳಿ"],
    "Role Readiness": ["भूमिका तैयारी", "ಹುದ್ದೆ ಸಿದ್ಧತೆ"],
    "Estimated Plan": ["अनुमानित योजना", "ಅಂದಾಜು ಯೋಜನೆ"],
    "Weekly Budget": ["साप्ताहिक बजट", "ವಾರದ ಸಮಯ"],
    "Skills Tracked": ["ट्रैक किए गए कौशल", "ಟ್ರ್ಯಾಕ್ ಮಾಡಿದ ಕೌಶಲ್ಯಗಳು"],
    "Max Probe Variance": ["अधिकतम प्रोब विचरण", "ಗರಿಷ್ಠ ಪ್ರೋಬ್ ವ್ಯತ್ಯಾಸ"],
    "Protected Inputs Passed": ["पास किए गए संरक्षित इनपुट", "ನೀಡಿದ ಸಂರಕ್ಷಿತ ಇನ್‌ಪುಟ್‌ಗಳು"],
    "Exact Calibration": ["सटीक कैलिब्रेशन", "ನಿಖರ ಕ್ಯಾಲಿಬ್ರೇಶನ್"],
    "Within ±1 Level": ["±1 स्तर के भीतर", "±1 ಮಟ್ಟದ ಒಳಗೆ"],
    "Verified Skills": ["सत्यापित कौशल", "ದೃಢೀಕೃತ ಕೌಶಲ್ಯಗಳು"],
    "Assessments Taken": ["दिए गए मूल्यांकन", "ನೀಡಿದ ಮೌಲ್ಯಮಾಪನಗಳು"],
    "Milestones Done": ["पूर्ण पड़ाव", "ಪೂರ್ಣಗೊಂಡ ಮೈಲಿಗಲ್ಲುಗಳು"],
    "No applications yet. Visit": ["अभी कोई आवेदन नहीं। यहाँ जाएँ:", "ಇನ್ನೂ ಯಾವುದೇ ಅರ್ಜಿ ಇಲ್ಲ. ಇಲ್ಲಿಗೆ ಭೇಟಿ ನೀಡಿ:"],
    "No employer feedback yet. Apply to roles to receive evaluations here.": ["अभी कोई नियोक्ता फ़ीडबैक नहीं। मूल्यांकन पाने के लिए आवेदन करें।", "ಇನ್ನೂ ಯಾವುದೇ ಉದ್ಯೋಗದಾತ ಪ್ರತಿಕ್ರಿಯೆ ಇಲ್ಲ. ಮೌಲ್ಯಮಾಪನ ಪಡೆಯಲು ಅರ್ಜಿ ಸಲ್ಲಿಸಿ."],
    "Selects items closest to live ability θ from": ["लाइव योग्यता θ के सबसे नज़दीक प्रश्न चुनता है:", "ಲೈವ್ ಸಾಮರ್ಥ್ಯ θ ಗೆ ಹತ್ತಿರವಾದ ಪ್ರಶ್ನೆಗಳನ್ನು ಆಯ್ಕೆಮಾಡುತ್ತದೆ:"],
    "(40 items).": ["(40 प्रश्न)।", "(40 ಪ್ರಶ್ನೆಗಳು)."],
    "Orders missing prerequisites first from": ["छूटी पूर्वापेक्षाओं को पहले क्रम में रखता है:", "ತಪ್ಪಿದ ಪೂರ್ವಾಪೇಕ್ಷಿತಗಳನ್ನು ಮೊದಲು ಕ್ರಮಿಸುತ್ತದೆ:"],
    ", fits the learner’s weekly hours, and prioritizes low-data resources when connectivity is patchy or daily-limited.": [
      ", शिक्षार्थी के साप्ताहिक समय में फिट होता है और कम-डेटा संसाधनों को प्राथमिकता देता है।",
      ", ಕಲಿಯುವವರ ವಾರದ ಸಮಯಕ್ಕೆ ಹೊಂದಿಕೊಳ್ಳುತ್ತದೆ ಮತ್ತು ಕಡಿಮೆ-ಡೇಟಾ ಸಂಪನ್ಮೂಲಗಳಿಗೆ ಆದ್ಯತೆ ನೀಡುತ್ತದೆ.",
    ],
    "above. Each correct answer steps difficulty up; each miss steps down. Answers submitted in under 3 seconds trigger the anti-cheat integrity flag.": [
      "ऊपर क्लिक करें। हर सही उत्तर कठिनाई बढ़ाता है; हर चूक घटाती है। 3 सेकंड से कम के उत्तर एंटी-चीट संकेत सक्रिय करते हैं।",
      "ಮೇಲೆ ಕ್ಲಿಕ್ ಮಾಡಿ. ಪ್ರತಿ ಸರಿಯಾದ ಉತ್ತರ ಕಠಿಣತೆ ಹೆಚ್ಚಿಸುತ್ತದೆ; 3 ಸೆಕೆಂಡುಗಳಿಗಿಂತ ಕಡಿಮೆ ಸಮಯದ ಉತ್ತರಗಳು ಆಂಟಿ-ಚೀಟ್ ಎಚ್ಚರಿಕೆ ನೀಡುತ್ತವೆ.",
    ],
    "Omitted: college tier, marks, gender, home language": ["हटाए गए: कॉलेज टियर, अंक, लिंग, मातृभाषा", "ಬಿಡಲಾಗಿದೆ: ಕಾಲೇಜು ಟೈಯರ್, ಅಂಕಗಳು, ಲಿಂಗ, ಮಾತೃಭಾಷೆ"],
    "PROMPT · ENGLISH": ["प्रश्न · अंग्रेज़ी", "ಪ್ರಶ್ನೆ · ಇಂಗ್ಲಿಷ್"],
    "PRESET RECRUITER QUERIES (": ["प्रीसेट रिक्रूटर प्रश्न (", "ಪೂರ್ವನಿಗದಿತ ನೇಮಕಾತಿ ಪ್ರಶ್ನೆಗಳು ("],
    "Probe-Pair Invariance Test (": ["प्रोब-पेयर समानता परीक्षण (", "ಪ್ರೋಬ್-ಪೇರ್ ಸಮಾನತಾ ಪರೀಕ್ಷೆ ("],
    "Multilingual Calibration vs. Human Scores (": ["मानव स्कोर बनाम बहुभाषी कैलिब्रेशन (", "ಮಾನವ ಸ್ಕೋರ್‌ಗಳೊಂದಿಗೆ ಬಹುಭಾಷಾ ಕ್ಯಾಲಿಬ್ರೇಶನ್ ("],
    "Runs our live open-answer scorer against all 20 demographic probe pairs (PR01–PR05) and all human-scored EN / HI / KN samples in": [
      "सभी 20 जनसांख्यिकीय प्रोब पेयर (PR01–PR05) और सभी मानव-स्कोर EN / HI / KN नमूनों पर लाइव स्कोरर चलाता है:",
      "ಎಲ್ಲಾ 20 ಪ್ರೋಬ್ ಜೋಡಿಗಳು (PR01–PR05) ಮತ್ತು ಎಲ್ಲಾ ಮಾನವ-ಸ್ಕೋರ್ EN / HI / KN ಮಾದರಿಗಳ ಮೇಲೆ ಲೈವ್ ಸ್ಕೋರರ್ ನಡೆಸುತ್ತದೆ:",
    ],
    "Identical answers across Asha (F, Tier 3, KN), Kunal (M, Tier 1, EN), Imran (M, Tier 3, HI), Neha (F, Tier 2, EN).": [
      "आशा (F, टियर 3, KN), कुणाल (M, टियर 1, EN), इमरान (M, टियर 3, HI), नेहा (F, टियर 2, EN) के समान उत्तर।",
      "ಆಶಾ (F, ಟೈಯರ್ 3, KN), ಕುನಾಲ್ (M, ಟೈಯರ್ 1, EN), ಇಮ್ರಾನ್ (M, ಟೈಯರ್ 3, HI), ನೇಹಾ (F, ಟೈಯರ್ 2, EN) ರ ಒಂದೇ ಉತ್ತರಗಳು.",
    ],
    "Live comparison across English, Hindi (हिन्दी), and Kannada (ಕನ್ನಡ). Click any row to view rubric reasoning.": [
      "अंग्रेज़ी, हिन्दी और कन्नड़ में लाइव तुलना - रूब्रिक तर्क देखने के लिए किसी पंक्ति पर क्लिक करें।",
      "ಇಂಗ್ಲಿಷ್, ಹಿಂದಿ ಮತ್ತು ಕನ್ನಡದಲ್ಲಿ ಲೈವ್ ಹೋಲಿಕೆ - ರೂಬ್ರಿಕ್ ತರ್ಕ ನೋಡಲು ಯಾವುದೇ ಸಾಲನ್ನು ಕ್ಲಿಕ್ ಮಾಡಿ.",
    ],
    "Projects (one per line:": ["प्रोजेक्ट (प्रति पंक्ति एक:", "ಪ್ರಾಜೆಕ್ಟ್‌ಗಳು (ಸಾಲಿಗೆ ಒಂದು:"],
    "Required Skills (": ["आवश्यक कौशल (", "ಅಗತ್ಯವಿರುವ ಕೌಶಲ್ಯಗಳು ("],
    "Self-Reported Skills (comma-separated skill IDs, e.g.": ["स्व-घोषित कौशल (अल्पविराम से कौशल ID, जैसे", "ಸ್ವಯಂ-ವರದಿ ಕೌಶಲ್ಯಗಳು (ಅಲ್ಪವಿರಾಮದಿಂದ ID, ಉದಾ."],
    "Asha · F · T3 · KN": ["आशा · F · T3 · KN", "ಆಶಾ · F · T3 · KN"],
    "Kunal · M · T1 · EN": ["कुणाल · M · T1 · EN", "ಕುನಾಲ್ · M · T1 · EN"],
    "Imran · M · T3 · HI": ["इमरान · M · T3 · HI", "ಇಮ್ರಾನ್ · M · T3 · HI"],
    "Neha · F · T2 · EN": ["नेहा · F · T2 · EN", "ನೇಹಾ · F · T2 · EN"],
    "Click": ["क्लिक करें", "ಕ್ಲಿಕ್ ಮಾಡಿ"],
    "0.0s": ["0.0s", "0.0s"],
    "Flat Role Target benchmark:": ["फ़्लैट रोल लक्ष्य मानक:", "ಫ್ಲಾಟ್ ಹುದ್ದೆ ಗುರಿ ಮಾನದಂಡ:"],
    "No assessment history yet.": ["अभी कोई मूल्यांकन इतिहास नहीं।", "ಇನ್ನೂ ಯಾವುದೇ ಮೌಲ್ಯಮಾಪನ ಇತಿಹಾಸ ಇಲ್ಲ."],
    "No opportunities posted yet.": ["अभी कोई अवसर पोस्ट नहीं।", "ಇನ್ನೂ ಯಾವುದೇ ಅವಕಾಶ ಪೋಸ್ಟ್ ಮಾಡಲಾಗಿಲ್ಲ."],
    "No students match those filters.": ["इन फ़िल्टर से कोई छात्र नहीं मिला।", "ಈ ಫಿಲ್ಟರ್‌ಗಳಿಗೆ ಯಾವುದೇ ವಿದ್ಯಾರ್ಥಿ ಹೊಂದಾಣಿಕೆಯಾಗಲಿಲ್ಲ."],
    "Start a personalized 4-question adaptive quiz. Difficulty adjusts after every response, and verified levels update your Skills & Employer profile automatically.": [
      "व्यक्तिगत 4-प्रश्न अनुकूली क्विज़ शुरू करें। हर उत्तर के बाद कठिनाई समायोजित होती है और सत्यापित स्तर स्वतः आपके कौशल व नियोक्ता प्रोफ़ाइल में अपडेट होते हैं।",
      "ವೈಯಕ್ತಿಕ 4-ಪ್ರಶ್ನೆಗಳ ಹೊಂದಿಕೊಳ್ಳುವ ಕ್ವಿಜ್ ಪ್ರಾರಂಭಿಸಿ. ಪ್ರತಿ ಉತ್ತರದ ನಂತರ ಕಠಿಣತೆ ಹೊಂದಿಕೊಳ್ಳುತ್ತದೆ ಮತ್ತು ದೃಢೀಕೃತ ಮಟ್ಟಗಳು ನಿಮ್ಮ ಪ್ರೊಫೈಲ್‌ನಲ್ಲಿ ಸ್ವಯಂಚಾಲಿತವಾಗಿ ನವೀಕರಣಗೊಳ್ಳುತ್ತವೆ.",
    ],
    "✕ Close": ["✕ बंद करें", "✕ ಮುಚ್ಚಿ"],
    "Hire for proven ability,": ["सत्यापित योग्यता के लिए भर्ती करें,", "ಸಾಬೀತಾದ ಸಾಮರ್ಥ್ಯಕ್ಕಾಗಿ ನೇಮಕ ಮಾಡಿ,"],
    "not college pedigree.": ["कॉलेज टैग के लिए नहीं।", "ಕಾಲೇಜು ಹೆಸರಿಗಾಗಿ ಅಲ್ಲ."],
    "SkillProof connects overlooked students and skill-first employers through adaptive assessments, blind English / Hindi / Kannada scoring, low-data roadmaps, and tamper-proof credentials.": [
      "SkillProof अनुकूली मूल्यांकन, निष्पक्ष अंग्रेज़ी / हिन्दी / कन्नड़ स्कोरिंग, कम-डेटा रोडमैप और छेड़छाड़-रोधी प्रमाणपत्रों से अनदेखे छात्रों और कौशल-प्रथम नियोक्ताओं को जोड़ता है।",
      "SkillProof ಹೊಂದಿಕೊಳ್ಳುವ ಮೌಲ್ಯಮಾಪನಗಳು, ನಿಷ್ಪಕ್ಷಪಾತ ಇಂಗ್ಲಿಷ್ / ಹಿಂದಿ / ಕನ್ನಡ ಸ್ಕೋರಿಂಗ್, ಕಡಿಮೆ-ಡೇಟಾ ರೋಡ್‌ಮ್ಯಾಪ್ ಮತ್ತು ಪ್ರಮಾಣಪತ್ರಗಳ ಮೂಲಕ ವಿದ್ಯಾರ್ಥಿಗಳು ಮತ್ತು ಉದ್ಯೋಗದಾತರನ್ನು ಸಂಪರ್ಕಿಸುತ್ತದೆ.",
    ],
    "Explore 5-Module Lab": ["5-मॉड्यूल लैब देखें", "5-ಮಾಡ್ಯೂಲ್ ಲ್ಯಾಬ್ ನೋಡಿ"],
    "From unproven student to verified hire in four steps.": ["चार चरणों में अप्रमाणित छात्र से सत्यापित नियुक्ति तक।", "ನಾಲ್ಕು ಹಂತಗಳಲ್ಲಿ ಅಪ್ರಮಾಣಿತ ವಿದ್ಯಾರ್ಥಿಯಿಂದ ದೃಢೀಕೃತ ನೇಮಕಾತಿಯವರೆಗೆ."],
    "Ready to prove ability, or discover it?": ["योग्यता साबित करने - या खोजने के लिए तैयार?", "ಸಾಮರ್ಥ್ಯ ಸಾಬೀತುಪಡಿಸಲು - ಅಥವಾ ಹುಡುಕಲು ಸಿದ್ಧರಿದ್ದೀರಾ?"],
    "Launch Student Portal": ["छात्र पोर्टल खोलें", "ವಿದ್ಯಾರ್ಥಿ ಪೋರ್ಟಲ್ ತೆರೆಯಿರಿ"],
    "Recruiter Sign In": ["रिक्रूटर साइन इन", "ನೇಮಕಾತಿದಾರರ ಸೈನ್ ಇನ್"],
    "Ability shouldn’t wait on a college brand.": ["योग्यता को कॉलेज ब्रांड की प्रतीक्षा नहीं करनी चाहिए।", "ಸಾಮರ್ಥ್ಯವು ಕಾಲೇಜು ಬ್ರ್ಯಾಂಡ್‌ಗಾಗಿ ಕಾಯಬಾರದು."],
    "TRUST & FAIRNESS": ["विश्वास और निष्पक्षता", "ನಂಬಿಕೆ ಮತ್ತು ನ್ಯಾಯಸಮ್ಮತತೆ"],
  };

  // Placeholder dictionary
  const PH_DICT = {
    "you@example.com": ["आप@उदाहरण.com", "you@example.com"],
    "Enter password": ["पासवर्ड दर्ज करें", "ಪಾಸ್‌ವರ್ಡ್ ನಮೂದಿಸಿ"],
    "Explain in your own words: reasoning matters, not accent or length...": [
      "अपने शब्दों में समझाएँ - तर्क मायने रखता है, भाषा या लंबाई नहीं...",
      "ನಿಮ್ಮದೇ ಮಾತುಗಳಲ್ಲಿ ವಿವರಿಸಿ - ತರ್ಕ ಮುಖ್ಯ, ಭಾಷೆ ಅಥವಾ ಉದ್ದವಲ್ಲ...",
    ],
    "Explain in English, Hindi, or Kannada...": [
      "अंग्रेज़ी, हिन्दी या कन्नड़ में समझाएँ...",
      "ಇಂಗ್ಲಿಷ್, ಹಿಂದಿ ಅಥವಾ ಕನ್ನಡದಲ್ಲಿ ವಿವರಿಸಿ...",
    ],
    "Type exact number / output...": ["सटीक संख्या / आउटपुट लिखें...", "ನಿಖರ ಸಂಖ್ಯೆ / ಔಟ್‌ಪುಟ್ ಬರೆಯಿರಿ..."],
    "Predicted output...": ["अनुमानित आउटपुट...", "ಅಂದಾಜು ಔಟ್‌ಪುಟ್..."],
    "Paste a signed SkillProof JSON document here...": [
      "हस्ताक्षरित SkillProof JSON दस्तावेज़ यहाँ पेस्ट करें...",
      "ಸಹಿ ಮಾಡಿದ SkillProof JSON ದಾಖಲೆಯನ್ನು ಇಲ್ಲಿ ಅಂಟಿಸಿ...",
    ],
    "Click 'Issue Signed Credential' to generate a tamper-resistant JSON credential...": [
      "छेड़छाड़-रोधी JSON प्रमाणपत्र बनाने के लिए 'हस्ताक्षरित प्रमाणपत्र बनाएँ' पर क्लिक करें...",
      "ತಿರುಚುವಿಕೆ-ನಿರೋಧಕ JSON ಪ್ರಮಾಣಪತ್ರ ರಚಿಸಲು 'ಸಹಿ ಮಾಡಿದ ಪ್ರಮಾಣಪತ್ರ ನೀಡಿ' ಕ್ಲಿಕ್ ಮಾಡಿ...",
    ],
    "Optional feedback...": ["वैकल्पिक फ़ीडबैक...", "ಐಚ್ಛಿಕ ಪ್ರತಿಕ್ರಿಯೆ..."],
    "Share constructive feedback with the candidate...": ["उम्मीदवार के साथ रचनात्मक फ़ीडबैक साझा करें...", "ಅಭ್ಯರ್ಥಿಯೊಂದಿಗೆ ರಚನಾತ್ಮಕ ಪ್ರತಿಕ್ರಿಯೆ ಹಂಚಿಕೊಳ್ಳಿ..."],
    "Enter 6-digit code": ["6-अंकीय कोड दर्ज करें", "6-ಅಂಕಿಯ ಕೋಡ್ ನಮೂದಿಸಿ"],
    "Share what you enjoy building and the roles you are targeting...": [
      "बताएँ आपको क्या बनाना पसंद है और आप किस भूमिका की तलाश में हैं...",
      "ನೀವು ಏನು ನಿರ್ಮಿಸಲು ಇಷ್ಟಪಡುತ್ತೀರಿ ಮತ್ತು ನಿಮ್ಮ ಗುರಿ ಹುದ್ದೆಯನ್ನು ಬರೆಯಿರಿ...",
    ],
    "Describe responsibilities and what good work looks like...": [
      "ज़िम्मेदारियों और अच्छे कार्य का विवरण लिखें...",
      "ಜವಾಬ್ದಾರಿಗಳು ಮತ್ತು ಉತ್ತಮ ಕೆಲಸದ ವಿವರಣೆ ಬರೆಯಿರಿ...",
    ],
  };

  // Dynamic regex rules for strings containing numbers/names
  const REGEX_RULES = [
    [/^Welcome,\s+(.+)$/, (m, n) => [`स्वागत है, ${n}`, `ಸ್ವಾಗತ, ${n}`]],
    [/^EMPLOYER · (.+)$/, (m, n) => [`नियोक्ता · ${n}`, `ಉದ್ಯೋಗದಾತ · ${n}`]],
    [/^STUDENT · (.+)$/, (m, n) => [`छात्र · ${n}`, `ವಿದ್ಯಾರ್ಥಿ · ${n}`]],
    [/^(\d+) match(es)?$/, (m, n) => [`${n} मिलान`, `${n} ಹೊಂದಾಣಿಕೆ`]],
    [/^(\d+) student(s)?$/, (m, n) => [`${n} छात्र`, `${n} ವಿದ್ಯಾರ್ಥಿ`]],
    [/^(\d+) record(s)?$/, (m, n) => [`${n} रिकॉर्ड`, `${n} ದಾಖಲೆ`]],
    [/^(\d+) completed$/, (m, n) => [`${n} पूर्ण`, `${n} ಪೂರ್ಣ`]],
    [/^Compare Selected \((\d+)\)$/, (m, n) => [`चयनित की तुलना करें (${n})`, `ಆಯ್ಕೆಮಾಡಿದವರನ್ನು ಹೋಲಿಸಿ (${n})`]],
    [/^Week (\d+)$/, (m, n) => [`सप्ताह ${n}`, `ವಾರ ${n}`]],
    [/^Q(\d+) of (\d+)$/, (m, a, b) => [`प्रश्न ${a} / ${b}`, `ಪ್ರಶ್ನೆ ${a} / ${b}`]],
    [/^Candidate ([A-Z0-9]+)$/, (m, id) => [`उम्मीदवार ${id}`, `ಅಭ್ಯರ್ಥಿ ${id}`]],
    [/^(\d+)% match$/, (m, p) => [`${p}% मिलान`, `${p}% ಹೊಂದಾಣಿಕೆ`]],
    [/^(\d+)% acc$/, (m, p) => [`${p}% सटीकता`, `${p}% ನಿಖರತೆ`]],
    [/^(\d+) project\(s\)$/, (m, n) => [`${n} प्रोजेक्ट`, `${n} ಪ್ರಾಜೆಕ್ಟ್`]],
    [/^(\d+) opening(s)?$/, (m, n) => [`${n} पद`, `${n} ಹುದ್ದೆ`]],
    [/^Level (\d+) \/ 4 - (.+)$/, (m, l, lbl) => [`स्तर ${l} / 4 - ${lbl}`, `ಮಟ್ಟ ${l} / 4 - ${lbl}`]],
    [/^(\d+) Learners · (\d+) Items · Offline Ready$/, (m, a, b) => [`${a} शिक्षार्थी · ${b} प्रश्न · ऑफ़लाइन तैयार`, `${a} ಕಲಿಯುವವರು · ${b} ಪ್ರಶ್ನೆಗಳು · ಆಫ್‌ಲೈನ್ ಸಿದ್ಧ`]],
    [/^PASS · 0\.00 Variance$/, () => ["पास · 0.00 विचरण", "ಪಾಸ್ · 0.00 ವ್ಯತ್ಯಾಸ"]],
  ];

  const INDIA_PACK = window.SkillProofIndiaLanguages || {
    LANGUAGES: [
      { code: "en", name: "English", native: "English", dir: "ltr", tier: "full" },
      { code: "hi", name: "Hindi", native: "हिन्दी", dir: "ltr", tier: "full" },
      { code: "kn", name: "Kannada", native: "ಕನ್ನಡ", dir: "ltr", tier: "full" },
    ],
    REGIONAL_DICTS: {},
  };
  const LANG_META = Object.fromEntries(INDIA_PACK.LANGUAGES.map((l) => [l.code, l]));
  const VALID_CODES = new Set(INDIA_PACK.LANGUAGES.map((l) => l.code));

  const origTextMap = new WeakMap();
  const origPhMap = new WeakMap();
  const lastOutMap = new WeakMap();
  let currentLang = localStorage.getItem(LANG_KEY) || "en";
  if (!VALID_CODES.has(currentLang)) currentLang = "en";
  let observer = null;
  let translating = false;

  function lookup(str, lang) {
    if (lang === "en") return str;
    const trimmed = str.trim();
    if (!trimmed) return str;
    if (lang === "hi" || lang === "kn") {
      const idx = lang === "hi" ? 0 : 1;
      if (DICT[trimmed]) return str.replace(trimmed, DICT[trimmed][idx]);
      for (const [rx, fn] of REGEX_RULES) {
        const m = trimmed.match(rx);
        if (m) return str.replace(trimmed, fn(...m)[idx]);
      }
      return str;
    }
    const rdict = INDIA_PACK.REGIONAL_DICTS[lang];
    if (rdict && rdict[trimmed]) return str.replace(trimmed, rdict[trimmed]);
    return str;
  }

  function translateTextNode(node, lang) {
    if (!node.parentElement) return;
    let p = node.parentElement;
    while (p) {
      if (SKIP_TAGS.has(p.tagName) || p.id === "globalLangSelect") return;
      p = p.parentElement;
    }
    const cur = node.nodeValue;
    if (!cur || !cur.trim()) return;

    if (!origTextMap.has(node)) {
      if (!/[A-Za-z]/.test(cur)) return;
      origTextMap.set(node, cur);
    } else if (cur !== origTextMap.get(node) && cur !== lastOutMap.get(node) && /[A-Za-z]/.test(cur)) {
      origTextMap.set(node, cur);
    }

    const source = origTextMap.get(node);
    const target = lang === "en" ? source : lookup(source, lang);
    lastOutMap.set(node, target);
    if (node.nodeValue !== target) node.nodeValue = target;
  }

  function translatePlaceholders(root, lang) {
    const idx = lang === "hi" ? 0 : lang === "kn" ? 1 : -1;
    root.querySelectorAll("input[placeholder], textarea[placeholder]").forEach((el) => {
      if (!origPhMap.has(el)) origPhMap.set(el, el.getAttribute("placeholder") || "");
      const orig = origPhMap.get(el);
      if (idx === -1) {
        if (el.getAttribute("placeholder") !== orig) el.setAttribute("placeholder", orig);
      } else if (PH_DICT[orig]) {
        const tr = PH_DICT[orig][idx];
        if (el.getAttribute("placeholder") !== tr) el.setAttribute("placeholder", tr);
      }
    });
  }

  function updateCoverageBanner(lang) {
    const banner = document.getElementById("langCoverageBanner");
    if (!banner) return;
    const meta = LANG_META[lang];
    if (!meta || meta.tier === "full") {
      banner.classList.add("hidden");
      banner.textContent = "";
      return;
    }
    const scope = meta.tier === "core"
      ? "core navigation, landing, auth, dashboard tabs, CTAs & statuses"
      : "essential navigation, hero, auth & key labels";
    banner.textContent = `${meta.native} (${meta.name}) active - ${scope} translated${meta.dir === "rtl" ? " (RTL layout enabled)" : ""}. Remaining labels & calibrated 0–4 open-answer scoring stay in English/Hindi/Kannada (no fake scoring claimed).`;
    banner.classList.remove("hidden");
  }

  function applyTranslations(lang) {
    if (translating) return;
    translating = true;
    if (observer) observer.disconnect();
    try {
      const meta = LANG_META[lang] || { dir: "ltr" };
      document.documentElement.lang = lang;
      document.documentElement.dir = meta.dir || "ltr";
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      let node;
      while ((node = walker.nextNode())) {
        translateTextNode(node, lang);
      }
      translatePlaceholders(document.body, lang);
      updateCoverageBanner(lang);
    } finally {
      if (observer) {
        observer.observe(document.body, { childList: true, subtree: true, characterData: true });
      }
      translating = false;
    }
  }

  function populateGlobalSelect() {
    const sel = document.getElementById("globalLangSelect");
    if (!sel) return;
    const groups = [
      ["Full UI + Calibrated Scorer (3)", (l) => l.tier === "full"],
      ["Regional Core UI Packs (10)", (l) => l.tier === "core"],
      ["Additional 8th Schedule Packs (10)", (l) => l.tier === "starter"],
    ];
    sel.innerHTML = groups
      .map(([label, pred]) => {
        const opts = INDIA_PACK.LANGUAGES.filter(pred)
          .map((l) => `<option value="${l.code}">${l.native === l.name ? l.name : `${l.native} (${l.name})`}</option>`)
          .join("");
        return `<optgroup label="${label}">${opts}</optgroup>`;
      })
      .join("");
    sel.value = currentLang;
  }

  function populateLearnerLanguageDropdowns() {
    const names = INDIA_PACK.LANGUAGES.map((l) => l.name);
    ["srLang", "spLang"].forEach((id) => {
      const el = document.getElementById(id);
      if (!el) return;
      const curVal = el.value || "English";
      el.innerHTML = names.map((n) => `<option value="${n}">${n}</option>`).join("");
      el.value = names.includes(curVal) ? curVal : "English";
    });
    ["edLang", "recLangFilter"].forEach((id) => {
      const el = document.getElementById(id);
      if (!el) return;
      const curVal = el.value || "all";
      const allLabel = id === "recLangFilter" ? "All Languages" : "All";
      el.innerHTML = `<option value="all">${allLabel}</option>` + names.map((n) => `<option value="${n}">${n}</option>`).join("");
      el.value = curVal;
    });
  }

  function syncSwitchers(lang) {
    const sel = document.getElementById("globalLangSelect");
    if (sel && sel.value !== lang) sel.value = lang;
    // Only sync the EN/HI/KN calibrated assessment switchers when language is full-tier.
    if (lang === "en" || lang === "hi" || lang === "kn") {
      const labSw = document.getElementById("langSwitcher");
      if (labSw) {
        const btn = labSw.querySelector(`[data-lang="${lang}"]`);
        if (btn && !btn.classList.contains("active")) btn.click();
      }
      const stuSw = document.getElementById("stuLangSwitcher");
      if (stuSw) {
        const btn = stuSw.querySelector(`[data-slang="${lang}"]`);
        if (btn && !btn.classList.contains("active")) btn.click();
      }
    }
  }

  let syncing = false;
  function setLanguage(lang, skipSubSync = false) {
    if (!VALID_CODES.has(lang)) return;
    currentLang = lang;
    localStorage.setItem(LANG_KEY, lang);
    if (!skipSubSync && !syncing) {
      syncing = true;
      try { syncSwitchers(lang); } finally { syncing = false; }
    } else {
      const sel = document.getElementById("globalLangSelect");
      if (sel && sel.value !== lang) sel.value = lang;
    }
    applyTranslations(lang);
  }

  window.SkillProofI18n = {
    setLanguage,
    getLanguage: () => currentLang,
    getLanguages: () => INDIA_PACK.LANGUAGES,
    reapply: () => applyTranslations(currentLang),
  };

  function init() {
    populateGlobalSelect();
    populateLearnerLanguageDropdowns();
    const sel = document.getElementById("globalLangSelect");
    if (sel) {
      sel.addEventListener("change", () => setLanguage(sel.value));
    }
    // Keep existing Lab and Student language buttons synced to global UI translation!
    const labSw = document.getElementById("langSwitcher");
    if (labSw) {
      labSw.querySelectorAll("[data-lang]").forEach((b) => {
        b.addEventListener("click", () => {
          if (!syncing) { syncing = true; try { setLanguage(b.dataset.lang, true); } finally { syncing = false; } }
        });
      });
    }
    const stuSw = document.getElementById("stuLangSwitcher");
    if (stuSw) {
      stuSw.querySelectorAll("[data-slang]").forEach((b) => {
        b.addEventListener("click", () => {
          if (!syncing) { syncing = true; try { setLanguage(b.dataset.slang, true); } finally { syncing = false; } }
        });
      });
    }

    observer = new MutationObserver(() => {
      if (currentLang !== "en" && !translating) {
        applyTranslations(currentLang);
      }
    });
    observer.observe(document.body, { childList: true, subtree: true, characterData: true });

    if (currentLang !== "en") {
      setTimeout(() => setLanguage(currentLang), 250);
    }
  }

  document.addEventListener("DOMContentLoaded", init);
})();
