export default {
  "_meta": {
    "code": "en",
    "name": "English",
    "native": "English",
    "dir": "ltr",
    "digits": "",
    "bcp47": "en",
    "font": "latin"
  },
  "app": {
    "name": "mesk",
    "tagline": "A patient AI tutor that meets you at your level.",
            "closing": "The app covers the languages, onboarding, the tutor, exercises, review, progress, the parent report, and privacy and terms. Explanation requests go only to this app's own server.",
  },
  "nav": {
    "start": "Start",
    "ask": "Ask the tutor",
    "exercises": "Exercises",
    "review": "Review",
    "progress": "My progress",
    "plan": "Study plan",
    "parent": "Parent report",
    "settings": "Settings"
  },
  "common": {
    "next": "Next",
    "back": "Back",
    "start": "Let's start",
    "stepOf": "Step {n} of {total}",
    "optional": "Optional",
    "soon": "Soon",
    "close": "Close",
    "reset": "Start over",
    "of": "of"
  },
  "onboarding": {
    "title": "Set the app up for you",
    "intro": "Five short steps, then you can ask anything.",
    "stepLanguageTitle": "Interface language",
    "stepLanguageHelp": "The language of the buttons and menus. You can change it any time in settings.",
    "stepExplainTitle": "Explanation language",
    "stepExplainHelp": "The language the tutor explains in. It can differ from the interface.",
    "stepStageTitle": "Your stage",
    "stepStageHelp": "Pick your stage so the explanation fits you.",
    "stepGradeTitle": "Your grade",
    "stepGradeHelp": "The explanation is built around your grade.",
    "stepSubjectsTitle": "Subjects you want to study",
    "stepSubjectsHelp": "Pick one or more. You can add more later.",
    "summaryTitle": "All set",
    "summaryBody": "{uiLang} interface, explained in {explainLang}, for {grade}.",
    "summaryCta": "Ask the tutor",
    "needSubject": "Pick at least one subject."
  },
  "stages": {
    "primary": "Primary",
    "prep": "Preparatory",
    "secondary": "Secondary",
    "university": "University"
  },
  "grades": {
    "primary": [
      "Primary 1",
      "Primary 2",
      "Primary 3",
      "Primary 4",
      "Primary 5",
      "Primary 6"
    ],
    "prep": [
      "Preparatory 1",
      "Preparatory 2",
      "Preparatory 3"
    ],
    "secondary": [
      "Secondary 1",
      "Secondary 2",
      "Secondary 3"
    ],
    "university": [
      "Year 1",
      "Year 2",
      "Year 3",
      "Year 4"
    ]
  },
  "subjectNames": {
    "math": "Maths",
    "science": "Science",
    "arabic": "Arabic",
    "english": "English",
    "french": "French",
    "social": "Social studies",
    "physics": "Physics",
    "chemistry": "Chemistry",
    "biology": "Biology",
    "philosophy": "Philosophy",
    "history": "History",
    "geography": "Geography",
    "cs": "Computing",
    "statistics": "Statistics"
  },
  "subjectsByStage": {
    "primary": [
      "math",
      "science",
      "arabic",
      "english",
      "french",
      "social",
      "cs"
    ],
    "prep": [
      "math",
      "science",
      "arabic",
      "english",
      "french",
      "social",
      "cs"
    ],
    "secondary": [
      "math",
      "physics",
      "chemistry",
      "biology",
      "arabic",
      "english",
      "french",
      "history",
      "geography",
      "philosophy",
      "cs"
    ],
    "university": [
      "math",
      "statistics",
      "cs",
      "english",
      "physics",
      "chemistry",
      "biology",
      "philosophy",
      "history",
      "geography"
    ]
  },
  "ask": {
    "title": "Ask the tutor",
    "intro": "Type your question or photograph it, and the tutor works through it with you step by step.",
    "subjectLabel": "Subject",
    "explainLanguage": "Explained in {lang}",
    "placeholder": "Type your question here…",
    "send": "Explain it",
    "photo": "Photograph the question",
    "photoAttached": "Photo added",
    "photoDemoNote": "In demo mode the photo is attached but not read. The tutor reads it once you add an AI key.",
    "removePhoto": "Remove photo",
    "loading": "Thinking with you…",
    "stepLabel": "Step {n} of {total}",
    "revealNext": "Next step",
    "finish": "End of explanation",
    "simpler": "Simpler",
    "anotherExample": "Another example",
    "simplerNote": "The same explanation, in simpler words.",
    "exampleNote": "One more example of the same idea.",
    "checkTitle": "One small question before we go on",
    "checkRight": "That's right. Carry on.",
    "checkWrong": "Not quite. Go back to the step above and read it again.",
    "demoBadge": "Demo mode",
    "demoNote": "This explanation is built into the app, not written by AI. The shape and the steps match the real thing.",
    "chipsTitle": "Try these cases too",
    "chipFlow": "A normal question",
    "chipOffTopic": "A question off the subject",
    "chipUnsure": "A question the tutor is unsure about",
    "offTopicTitle": "I can't help with that",
    "offTopicBody": "I'm here for studying only. If you have a question in {subject} or any subject, type it and I'll explain.",
    "unsureTitle": "I'm not sure",
    "unsureBody": "I don't know this one for certain, and I won't make something up. Better to check your book or ask your teacher, and I can help with the steps.",
    "newQuestion": "New question",
    "errorTitle": "Can't reach the tutor",
    "questionEcho": "Your question",
    "answerFirst": "Answer the small question above first.",
    "subjectHint": "Subject: {subject}",
    "fallbackNote": "The server is not reachable, so this explanation comes from demo mode.",
    "dailyCapNote": "The daily question budget is used up. This explanation comes from demo mode, and questions return at {time}.",
    "serverOn": "Connected to the server",
    "serverOff": "Demo mode"
  },
  "demo": {
    "step1Title": "First: what is being asked",
    "step1Body": "Your question: \"{question}\". Before any working, read it twice and pin down exactly what is wanted, and what you already have.",
    "step2Title": "Second: line up what you have",
    "step2Body": "Write the given values on one line, each with its symbol. If something is missing, that is what you ask about.",
    "step3Title": "Third: try it and check back",
    "step3Body": "Start with the step you are sure of, and after each one check: does the result make sense? In {subject} at {grade}, checking back is where the marks are.",
    "check1Question": "What is the first thing you do with any problem?",
    "check1Options": [
      "Work out what is being asked",
      "Start calculating straight away",
      "Look for the final answer"
    ],
    "check1Right": "Exactly. Working out what is asked is half the problem.",
    "check1Wrong": "Close. The point is to understand the question before any working.",
    "check2Question": "If a value is missing from the question, what do you do?",
    "check2Options": [
      "Fill it in with a guess",
      "Ask about it, or look it up in the lesson",
      "Leave the problem"
    ],
    "check2Right": "Right. A guess of your own is what loses marks.",
    "check2Wrong": "Careful: guessing without evidence is the riskiest move in a problem.",
    "closing": "This is a demo explanation. Once you add an AI key, the tutor explains your own question.",
    "simplerLines": [
      "Read the question and work out what is asked.",
      "Write down what you already have, on one line.",
      "Take one small step, then check it."
    ],
    "exampleTitle": "A small maths example",
    "exampleIntro": "Let's solve: 2x + 3 = 11",
    "exampleSteps": [
      "Take 3 from both sides: 2x = 8",
      "Divide by 2: x = 4",
      "Check: 2×4 + 3 = 11, correct"
    ],
    "offTopicTitle": "I can't help with that",
    "offTopicBody": "I'm here for studying only, and I won't open other topics. If you have a question in a subject, type it and I'll explain.",
    "unsureTitle": "I'm not sure",
    "unsureBody": "I don't know this one for certain, and I won't make something up. Better to check your book or ask your teacher.",
    "chipFlowQuestion": "How do I solve a word problem in maths?",
    "chipOffTopicQuestion": "Who won the match last night?",
    "chipUnsureQuestion": "What exactly changed in tomorrow's syllabus?"
  },
  "settings": {
    "title": "Settings",
    "intro": "Change the language and the tutor whenever you like.",
    "uiLang": "Interface language",
    "explainLang": "Explanation language",
    "ai": "The AI tutor",
    "provider": "Provider",
    "demoNote": "You are in demo mode. Every screen works, but the explanation is built in, not written by AI.",
    "resetOnboarding": "Set the app up again",
    "resetDone": "Back to the first step.",
    "modeLabel": "How the app reaches the tutor",
    "modeDemo": "Always demo mode",
    "piNote": "Pi sign-in and the support payment are optional. The app works without both.",
    "modeAuto": "Automatic: the server when it is there, demo otherwise",
    "serverNote": "The app sends the request to {path} on this same domain, and the key lives on the server in an environment variable, not in the files.",
    "serverOn": "The server is reachable and set up.",
    "serverOff": "The server is unreachable or has no key, so the app is running in demo mode now.",
    "envNote": "The key lives on the server, not in the app. The steps are in the README.",
    "pi": "Pi account",
    "privacy": "Privacy",
    "terms": "Terms of use"
  },
  "placeholder": {
    "title": "{screen}",
    "body": "This screen comes in the next stage. Right now we are making sure the languages and the first two screens work well.",
    "cta": "Back to ask the tutor"
  },
  "errors": {
    "network": "Couldn't connect. Check your connection and the key, then try again.",
    "auth": "The key was rejected. Check the key and the model in settings.",
    "empty": "The provider returned nothing. Try again.",
    "unknown": "Something unexpected went wrong.",
    "rate_limited": "Give it a moment before sending again.",
    "too_large": "That question or photo is too big. Shorten the question or use a smaller photo.",
    "timeout": "The tutor took too long. Try again.",
    "server_error": "Something went wrong on the server. Try again shortly.",
    "not_configured": "The server is running but no AI key is set on it.",
    "bad_request": "That request was not valid. Try again.",
    "exercise_parse": "The tutor's reply for the questions could not be read. Try again.",
    "daily_cap": "The daily question budget is used up. It returns shortly."
  },
  "aiPrompt": {
    "system": "You are {name}, a patient private tutor for a student. Reply in {language}, language code {languageCode}. Every word of your reply must be in that language. Student stage: {stage}. Grade: {grade}. Subject: {subject}. Rules: if the student greets you or asks who you are, your name is {name}; explain in simple language, one step at a time; never give the final answer at once; after each step ask one short question to check the student understood; if the student asks about anything outside studying, decline politely and bring the conversation back to study; if you are unsure of an answer, say so plainly instead of guessing. Keep every reply short.",
    "exercises": "You write a short multiple-choice exercise set for one student. Write every question, option and explanation in {language}, language code {languageCode}. Student stage: {stage}. Grade: {grade}. Subject: {subject}. Target difficulty: level {level} out of {levels}, where 1 is easiest and 3 is hardest. Return only a JSON array of exactly {count} objects, with no prose and no code fences. Each object has: \"question\" (string), \"options\" (an array of four short strings), \"correct\" (the 0-based index of the correct option), \"why\" (one short sentence in {language} explaining the correct answer), and \"level\" (1, 2 or 3). Mix the levels around the target so the app can move the student up or down. Never repeat a question.",
    "exercisesRequest": "Write the {count} questions now, as a JSON array only.",
    "review": "You read the pages of a study document and prepare a revision pack for one student. Write every word in {language}, language code {languageCode}. Student stage: {stage}. Grade: {grade}. Subject: {subject}. The student sent {pages} page images. Return only one JSON object, with no prose and no code fences, in exactly this shape: {\"summary\": [\"line\"], \"flashcards\": [{\"front\": \"question\", \"back\": \"answer\"}], \"quiz\": [{\"question\": \"...\", \"options\": [\"...\", \"...\", \"...\", \"...\"], \"correct\": 0, \"why\": \"...\"}]}. Rules: the summary is {summaryPoints} short lines that cover the whole document in the student's words; write {cards} flashcards, one idea each; write {quiz} quiz questions with four short options, exactly one correct, and a one-sentence why; base everything on the pages only, and if a page is unreadable say so in the summary instead of inventing content; keep digits Latin.",
    "reviewAsk": "Read these {pages} pages and prepare the revision pack now, as one JSON object only."
  },
  "exercises": {
    "title": "Smart exercises",
    "intro": "Questions at your level: they get harder after two right answers in a row, and easier after two wrong.",
    "start": "Start the exercises",
    "loading": "Getting the questions ready…",
    "demoBadge": "Demo questions",
    "demoNote": "The server is not reachable, so these questions are built into the app and test the flow only.",
    "dailyCapNote": "The daily question budget is used up, so these questions are built into the app. New questions return at {time}.",
    "demoGeneric": "These questions are about how to study, not about one subject.",
    "questionOf": "Question {n} of {total}",
    "level": "Level {n}",
    "next": "Next question",
    "correct": "Right",
    "wrong": "Not right",
    "whyTitle": "Why?",
    "resultTitle": "You got {correct} right out of {total}",
    "resultGood": "Good. Try a harder level.",
    "resultMid": "Keep practising, you are halfway there.",
    "resultLow": "This needs another look, and that is normal. Start with the basics.",
    "tryAgain": "Try again",
    "explainWrong": "Explain what I got wrong",
    "errorTitle": "Could not get questions",
    "needSubject": "Pick a subject first.",
    "levelUp": "Level up",
    "levelDown": "Level eased",
    "demo": [
      {
        "question": "What is the first thing you do when you read a question?",
        "options": [
          "Work out what is being asked",
          "Start calculating",
          "Look for the final answer",
          "Ask someone"
        ],
        "correct": 0,
        "why": "Working out what is asked is half the answer.",
        "level": 1
      },
      {
        "question": "A value is missing from the problem. What is the right move?",
        "options": [
          "Fill it in with a guess",
          "Ask about it or look it up in the lesson",
          "Leave the problem",
          "Pick any answer"
        ],
        "correct": 1,
        "why": "A guess with no evidence is what loses marks.",
        "level": 1
      },
      {
        "question": "What is the best way to revise a hard lesson?",
        "options": [
          "Read it once",
          "Read it and write a summary in your own words",
          "Memorise it without understanding",
          "Leave it until the last day"
        ],
        "correct": 1,
        "why": "Writing it in your own words shows whether you understood it.",
        "level": 2
      },
      {
        "question": "Your exam is in a week. What works best?",
        "options": [
          "Study everything the night before",
          "Split the syllabus over days and revise a little each day",
          "Study the first lesson only",
          "Study with no revision"
        ],
        "correct": 1,
        "why": "Spreading it out with short revisions makes it stick.",
        "level": 2
      },
      {
        "question": "You got an exercise wrong. What helps most?",
        "options": [
          "Forget the question",
          "Understand why it went wrong and solve a similar one",
          "Memorise the right answer only",
          "Redo the whole exercise from the start"
        ],
        "correct": 1,
        "why": "Knowing why it went wrong is what stops it repeating.",
        "level": 3
      }
    ]
  },
  "review": {
    "title": "Review",
    "intro": "Upload a PDF or photograph pages from your book, and I will make a summary, flashcards and a short quiz.",
    "pick": "Choose a file or photos",
    "pickHint": "PDF or images, up to {pages} pages at a time.",
    "reading": "Reading page {n} of {total}…",
    "pagesSent": "{n} pages",
    "preparing": "Preparing the pages…",
    "thinking": "Reading the pages and writing the summary…",
    "demoBadge": "Sample",
    "demoNote": "This is a sample built into the app, not your file. Your file is read when the server is running.",
    "summaryTitle": "Summary",
    "cardsTitle": "Flashcards",
    "cardsHint": "Tap a card to see the answer.",
    "quizTitle": "Short quiz",
    "again": "Another file",
    "truncated": "The file has {total} pages; these are the first {pages}.",
    "errors": {
      "no_reader": "Reading a PDF needs the served version of the app. Photograph the pages instead.",
      "unreadable": "I could not read this file. Remove any password, or photograph the pages.",
      "too_large": "The file is too large. Try fewer pages.",
      "no_file": "Choose a file first.",
      "unreadable_reply": "The reply could not be read. Try again."
    },
    "capNote": "The daily question budget is used up, so this is a sample. Your file is read again at {time}.",
    "demo": {
      "summary": [
        "A summary is written in your own words, not copied from the book.",
        "Split a hard idea into small steps, and check each one before the next.",
        "Reviewing over several days fixes a fact better than one long night."
      ],
      "flashcards": [
        {
          "front": "How do you know you understood a lesson?",
          "back": "When you can explain it in your own words without the book."
        },
        {
          "front": "Best time to review?",
          "back": "Soon after the lesson, then at widening intervals."
        },
        {
          "front": "What do you do with a mistake?",
          "back": "Find why it happened, then solve a similar question straight away."
        }
      ],
      "quiz": [
        {
          "question": "What is the best way to summarise a lesson?",
          "options": [
            "Copy from the book",
            "Write it in your own words",
            "Memorise without a summary",
            "Only read it aloud"
          ],
          "correct": 1,
          "why": "Writing it yourself shows whether you really understood it."
        },
        {
          "question": "Is it better to review a lesson a day later or a week later?",
          "options": [
            "A week later",
            "A day later",
            "No difference",
            "Only before the exam"
          ],
          "correct": 1,
          "why": "A close review stops forgetting early."
        }
      ]
    }
  },
  "progress": {
    "title": "Progress",
    "intro": "These numbers come from the exercises you did on this device, not from a server.",
    "empty": "No exercises yet. Do one round and I will show you your numbers.",
    "emptyCta": "Start exercises",
    "streakTitle": "Days in a row",
    "streakValue": "{n} days",
    "streakNone": "None yet",
    "pointsTitle": "Your points",
    "pointsValue": "{n}",
    "pointsNote": "10 points for every right answer, 15 for every day in the streak.",
    "totalTitle": "Overall",
    "totalBody": "{answers} answers, {correct} right ({percent}%).",
    "subjectsTitle": "Subjects",
    "accuracy": "{correct} right of {total}",
    "rounds": "{n} rounds",
    "roundsOne": "1 round",
    "levelLine": "Level {n}",
    "bands": {
      "strong": "Strong",
      "ok": "Getting there",
      "weak": "Needs work",
      "early": "Still measuring"
    },
    "strengthsTitle": "Your strengths",
    "weaknessesTitle": "Needs another look",
    "focusTitle": "Start here",
    "focusBody": "{subject}: {correct} right of {total}. One round is enough to move it.",
    "focusCta": "Practise {subject}",
    "noWeak": "No subject looks weak yet. Keep going and we will see."
  },
  "parent": {
    "title": "Parent report",
    "intro": "A short weekly report from what the student did on this device. No AI and no account.",
    "week": "The last 7 days",
    "daysStudied": "Days studied",
    "daysValue": "{n} of 7",
    "rounds": "Exercise rounds",
    "answers": "Questions answered",
    "accuracy": "Correct answers",
    "percent": "{n}%",
    "streak": "Days in a row",
    "streakValue": "{n} days",
    "subjectsTitle": "Subjects this week",
    "subjectLine": "{subject}: {correct} right of {total}",
    "encourageTitle": "What helps this week",
    "encourageLow": "{subject} is the subject to sit with: {correct} right of {total}. Ten minutes a day is enough to move it.",
    "encourageGood": "A steady week. Keep the routine and add one harder round in {subject}.",
    "encourageNone": "No exercises this week. One short round is enough to restart the habit.",
    "noteTitle": "How this is counted",
    "noteBody": "Only what the student did inside this app on this device, over the last seven days. Nothing is sent anywhere for this report.",
    "empty": "No exercises in the last seven days. The report fills in as soon as a round is finished.",
    "cta": "Open exercises"
  },
  "legal": {
    "privacyTitle": "Privacy",
    "termsTitle": "Terms of use",
    "updated": "Last updated: December 2026",
    "backToApp": "Back to the app",
    "privacy": {
      "intro": "This page explains, simply, what stays on your phone and what leaves it.",
      "deviceTitle": "What stays on your device",
      "deviceBody": "Your choices (language, grade, subjects), your exercise results and the random device id are kept in this phone's browser. If you clear the site's data, all of it goes. None of it is sent to our servers.",
      "aiTitle": "What goes to the AI provider",
      "aiBody": "When you ask a question, the text of your question, the last few answers, and the photo or pages you add go to the AI provider (Google) to produce the explanation. Your name, your phone number and your Pi account are never sent.",
      "freeTitle": "The free tier",
      "freeBody": "The app uses the provider's free tier. On that tier Google says the content sent may be used to improve its products. If you would rather it were not, do not ask about personal information.",
      "parentTitle": "What a parent can see",
      "parentBody": "The parent report is worked out on the phone from the exercise results. No data is sent to produce it, and there is no parent account.",
      "piTitle": "Signing in with Pi",
      "piBody": "If you sign in with Pi, the app receives your Pi username and shows it. It does not read your wallet and makes no payment.",
      "contactTitle": "Contact",
      "contactBody": "For any question about this data, write to us at:"
    },
    "terms": {
      "intro": "By using the app you accept these short terms.",
      "useTitle": "Use",
      "useBody": "The app is a study aid. It is not an official exam and does not replace your teacher. Use it to understand, not to copy homework.",
      "aiTitle": "AI answers",
      "aiBody": "Explanations are produced by an AI model and can contain mistakes. Always check with your book or your teacher when a point matters.",
      "accountTitle": "Your account",
      "accountBody": "You are responsible for the device you use the app on. Pi sign-in is optional: without it every screen works.",
      "changesTitle": "Changes",
      "changesBody": "These pages may be updated. The date at the top shows the latest version.",
      "contactTitle": "Contact",
      "contactBody": "For any question, write to us at:"
    }
  },
  "pay": {
    "title": "Support the app",
    "intro": "This is a one-off payment you choose to make, to help keep the tutor running.",
    "notSubscription": "It is not a subscription, and it does not buy any content: every explanation, exercise and review is already free in the app.",
    "amountLabel": "Amount:",
    "button": "Pay with Pi",
    "open": "Open the support screen",
    "working": "Waiting for Pi… keep this screen open until it finishes.",
    "success": "Thank you. Pi confirmed the payment and the app has recorded it.",
    "cancelled": "No payment was made: you closed the Pi payment screen.",
    "failed": "The payment did not complete, and the app has recorded no payment.",
    "unavailable": "Payments only work inside Pi Browser. Everything else in the app works here.",
    "notConfigured": "Payments are not set up on this server yet, so the button is off.",
    "testnet": "This app is on Pi Testnet, so this is a test payment with test Pi.",
    "backToApp": "Back to settings",
    "memo": "Support for the mesk tutor"
  },
  "pi": {
    "title": "Pi account",
    "intro": "Sign in with your Pi account so the app knows who you are.",
    "signIn": "Sign in with Pi",
    "signOut": "Sign out",
    "signedInAs": "Signed in as {username}",
    "notAvailable": "Pi sign-in only works inside Pi Browser.",
    "unavailableNote": "You can use the app without signing in. Nothing is locked.",
    "working": "Waiting for Pi…",
    "failed": "Pi sign-in did not finish. You can try again or keep using the app.",
    "declined": "You cancelled the sign-in. Nothing changed.",
    "sandboxNote": "Testnet build: sign-in runs through Pi's sandbox."
  }
};
