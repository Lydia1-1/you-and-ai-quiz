// model/data.ts
var DIM_IDS = ["usage", "dependence", "control", "emotion", "stance", "process"];
var LEVEL_CUTS = { lowMax: 37, highMin: 63 };
var SIGNATURE_FACTOR = 0.85;
var DIMENSIONS = [
  {
    id: "usage",
    name: "Usage",
    low: "Occasional",
    high: "Everywhere",
    desc: "How many parts of your life you use AI for, and how often. It measures how much you use it, not whether you could do without it.",
    levels: {
      low: "AI occupies a small corner of your life; most things you still do your own way.",
      mid: "AI is a regular item in your toolbox. You reach for it when needed, but not for everything.",
      high: "AI runs through your study, work and even daily life. Opening it is almost a reflex."
    }
  },
  {
    id: "dependence",
    name: "Dependence",
    low: "Can walk away",
    high: "Irreplaceable",
    desc: "Whether you could still do these things well without AI. It measures how replaceable AI is for you, regardless of how often you use it.",
    levels: {
      low: "If AI vanished tomorrow, you'd go back to your own ways quickly. It's a nice extra.",
      mid: "Without AI you'd be slower and more tired, but you could carry the core of the work yourself.",
      high: "Some things would be hard to do without AI. It's a load-bearing wall in your routine, not decoration."
    }
  },
  {
    id: "control",
    name: "Control",
    low: "Let AI lead",
    high: "I decide",
    desc: "Who has the final say when you work with AI, and how much room you give it to act on its own.",
    levels: {
      low: "You're happy to let AI lead, and even hope it makes choices you wouldn't have thought of.",
      mid: "You listen to AI's suggestions, but keep your hands on the wheel at key moments.",
      high: "You like every step defined. AI overstepping makes you uncomfortable."
    }
  },
  {
    id: "emotion",
    name: "Emotional bond",
    low: "Detached",
    high: "Invested",
    desc: "Whether AI touches your feelings: whether its words affect your mood, whether you confide in it, whether you lean on it emotionally.",
    levels: {
      low: "Whatever AI says barely moves you. Between you there's only information.",
      mid: "AI can occasionally please or annoy you, but those feelings come and go quickly.",
      high: "AI's replies genuinely affect your mood. It has a place in your emotional life."
    }
  },
  {
    id: "stance",
    name: "How you see AI",
    low: "A tool",
    high: "A someone",
    desc: "Whether AI feels more like a thing or a 'who' to you: from tool, to mirror, to partner, to companion. Further right means you treat it more like a subject.",
    levels: {
      low: "To you AI is a tool: useful when it's useful. There's no relationship to speak of.",
      mid: "You don't see AI as a person, but not purely as a tool either. More like a mirror, or something hard to name.",
      high: "You tend to treat AI as a 'someone': to work with, to talk to, perhaps to keep you company."
    }
  },
  {
    id: "process",
    name: "Co-creation",
    low: "Result first",
    high: "Process first",
    desc: "When creating with AI, whether you care more about the finished product, or about thinking it through together and keeping your own ideas in it.",
    levels: {
      low: "You care about the output. If the result is good, where it came from and whose idea it was barely matter.",
      mid: "You want results but also care about the process, deciding case by case how much thinking to hand over.",
      high: "You enjoy shaping ideas with AI, and it matters to you that your own ideas survive."
    }
  }
];
var FIXED_QUESTIONS = [
  {
    id: "q1",
    multi: true,
    topic: "a busy Sunday",
    emoji: "\u2600\uFE0F",
    text: "It's a busy Sunday. Which of these would you open an AI for? (Pick any)",
    options: [
      { id: "a", text: "Making sense of a tricky concept for tomorrow's class", weights: { usage: 0.5, stance: -0.5 } },
      { id: "b", text: "Reformatting 40 citations into the right style", weights: { usage: 0.5, stance: -1, process: -0.5 } },
      { id: "c", text: "Brainstorming a theme for a friend's surprise party", weights: { usage: 0.5, stance: 0.5, process: 1, control: -0.5 } },
      { id: "d", text: "Deciding whether to take a part-time job offer", weights: { usage: 0.5, dependence: 1, stance: 0.5 } },
      { id: "e", text: "Talking through why you've felt low all week", weights: { usage: 0.5, emotion: 2, stance: 1.5, dependence: 0.5 } },
      { id: "f", text: "Writing the caption and editing the photo for a post", weights: { usage: 0.5, dependence: 0.5, process: -1 } },
      { id: "g", text: "None of them. I'd handle it all myself", weights: { usage: -2, dependence: -1 } }
    ]
  },
  {
    id: "q2",
    multi: false,
    topic: "an overnight update",
    emoji: "\u{1F305}",
    text: "Your AI app updates overnight, and this morning it talks in a noticeably different way. What crosses your mind first?",
    options: [
      { id: "a", text: "As long as it still gets the job done, fine", weights: { stance: -2 } },
      { id: "b", text: "Like a teammate who's changed. We'll need to find our rhythm again", weights: { stance: 1, process: 0.5 } },
      { id: "c", text: "Will it still help me untangle my thoughts the way it used to?", weights: { stance: 0.5, process: 0.5, control: 0.5 } },
      { id: "d", text: "A bit sad, like a friend suddenly acting like a stranger", weights: { stance: 2, emotion: 1 } },
      { id: "e", text: "I probably wouldn't even notice", weights: { emotion: -0.5 } }
    ]
  },
  {
    id: "q3",
    multi: false,
    topic: "a sloppy trip plan",
    emoji: "\u{1F9F3}",
    text: "You ask AI to plan a weekend trip. The plan looks great until you spot the museum it scheduled is closed that day, and a train that doesn't exist. What do you do?",
    options: [
      { id: "a", text: "Get properly annoyed. I was counting on it", weights: { emotion: 2, dependence: 1 } },
      { id: "b", text: "Shrug and fix it myself. These things happen", weights: { emotion: -1, stance: -0.5 } },
      { id: "c", text: "Point out exactly what's wrong and have it redo the plan", weights: { control: 1, process: 1, stance: 0.5 } },
      { id: "d", text: "Close it and plan the trip on travel sites instead", weights: { dependence: -2, emotion: -0.5, process: -0.5, stance: -0.5 } }
    ]
  },
  {
    id: "q4",
    multi: false,
    topic: "the rewritten joke",
    emoji: "\u{1F3A4}",
    text: "You ask AI to polish the wording of a speech. It also swaps your opening joke for one it thinks is funnier. You\u2026",
    options: [
      { id: "a", text: "Change everything back. I only asked for wording", weights: { control: 2, stance: -1 } },
      { id: "b", text: "Keep the polish, but put my own joke back", weights: { control: 0.5 } },
      { id: "c", text: "Ask why it thinks its joke works better, then decide", weights: { control: 0.5, process: 1, stance: 0.5 } },
      { id: "d", text: "Love it. I like it when it tries things I never asked for", weights: { control: -2, stance: 1, process: 0.5 } }
    ]
  },
  {
    id: "q5",
    multi: true,
    topic: "the group project",
    emoji: "\u{1F465}",
    text: "Group project, two weeks to go. Which parts would you hand to AI? (Pick any)",
    options: [
      { id: "a", text: "Coming up with fresh angles on the topic", weights: { usage: 0.5, control: -0.5, stance: 0.5, process: 0.5 } },
      { id: "b", text: "Formatting the slides and the reference list", weights: { usage: 0.5, stance: -0.5, process: -0.5 } },
      { id: "c", text: "Picking holes in our draft so we can make it sharper", weights: { usage: 0.5, process: 1.5, control: 0.5, stance: 0.5 } },
      { id: "d", text: "Writing the whole report so we only have to present it", weights: { usage: 0.5, dependence: 1.5, control: -1.5, process: -1.5 } }
    ]
  },
  {
    id: "q6",
    multi: false,
    topic: "feedback on a poem",
    emoji: "\u{1F4DD}",
    text: "You share a poem you're proud of and ask AI what it thinks. It replies with a blunt list of weaknesses and not one kind word. How do you feel?",
    options: [
      { id: "a", text: "Stung. It honestly ruins my mood for a while", weights: { emotion: 2 } },
      { id: "b", text: "A little deflated, but I get over it", weights: { emotion: 1 } },
      { id: "c", text: "Fine. It's useful, it's just feedback", weights: { emotion: -1 } },
      { id: "d", text: "Nothing at all. It's output from a machine", weights: { emotion: -2, stance: -1 } }
    ]
  },
  {
    id: "q7",
    multi: false,
    topic: "the short film",
    emoji: "\u{1F3AC}",
    text: "You have two weeks to make a short film for class. When does AI first come into it?",
    options: [
      { id: "a", text: 'Day one, before I have any idea: "give me ten concepts"', weights: { dependence: 2, control: -1.5, process: -0.5 } },
      { id: "b", text: "When I have a vague idea and want to bounce it around", weights: { process: 1.5, dependence: 0.5, stance: 0.5 } },
      { id: "c", text: "Once the story is planned, to fill in details like dialogue", weights: { control: 1, dependence: -0.5 } },
      { id: "d", text: "Once my outline is done, to draft the actual script", weights: { control: 1, process: -1, dependence: 0.5 } },
      { id: "e", text: "Only at the end, to critique what I made", weights: { control: 2, dependence: -1.5 } }
    ]
  },
  {
    id: "q8",
    multi: false,
    topic: "your screen-time report",
    emoji: "\u{1F4F1}",
    text: "Your phone shows your weekly screen-time report. Where do AI apps land?",
    options: [
      { id: "a", text: "Near the top. I'm in them several times a day", weights: { usage: 2 } },
      { id: "b", text: "Somewhere in the middle. Most days", weights: { usage: 1 } },
      { id: "c", text: "Further down. A few times this week", weights: { usage: 0 } },
      { id: "d", text: "Barely there, if at all", weights: { usage: -2 } }
    ]
  },
  {
    id: "q9",
    multi: false,
    topic: "exam week without AI",
    emoji: "\u{1F4DA}",
    text: "The AI you use goes down for the whole of exam week. How does the week go?",
    options: [
      { id: "a", text: "Same as always. I study the way I always have", weights: { dependence: -2 } },
      { id: "b", text: "A bit slower, but I manage fine", weights: { dependence: -1 } },
      { id: "c", text: "I'm stressed and falling behind", weights: { dependence: 1.5, emotion: 0.5 } },
      { id: "d", text: "Honestly, I'm not sure I'd get through it", weights: { dependence: 2, emotion: 1 } },
      { id: "e", text: "I'd miss having it to talk to late at night", weights: { dependence: 1, emotion: 2, stance: 1 } }
    ]
  },
  {
    id: "q10",
    multi: false,
    topic: "1 a.m. and can't sleep",
    emoji: "\u{1F319}",
    text: "It's 1 a.m., you can't sleep, and something is weighing on you. What do you reach for?",
    options: [
      { id: "a", text: "A friend, even if it means waiting till morning", weights: { emotion: -0.5, dependence: -1 } },
      { id: "b", text: "AI. It is always awake and never judges", weights: { emotion: 2, stance: 1.5, dependence: 1 } },
      { id: "c", text: "AI to untangle my thoughts, then a friend if it's serious", weights: { emotion: 1, stance: 0.5, process: 0.5, control: 0.5 } },
      { id: "d", text: "My notes app or some music. I sort it out on my own", weights: { emotion: -1 } }
    ]
  }
];
var FAMILIES = [
  { id: "tool", name: "Tool-minded", desc: "AI is an instrument, and you are the one using it." },
  { id: "partner", name: "Partner-minded", desc: "AI is someone to think with." },
  { id: "inner", name: "Inner-world", desc: "AI is where you look at yourself, or lean on." },
  { id: "distance", name: "Near & Far", desc: "Defined by how close you let AI come." }
];
var TYPES = [
  {
    id: "commander",
    name: "The Commander",
    word: "Helm",
    emoji: "\u{1F9ED}",
    family: "tool",
    tagline: "AI is a powerful tool, and my hands stay on the wheel.",
    description: "Your relationship with AI is clear and restrained. It's a highly efficient tool: you define the problem, break down the task, and sign off on the result. Its answers rarely stir your emotions; when it gets something wrong, you adjust the instruction and run it again. You don't need AI to have ideas of its own. You need it to be accurate, obedient and controllable. The division of labour between you is sharp, which means AI rarely leads you astray, and rarely gets to make your judgments for you.",
    strengths: [
      "You know what you want, so you use AI precisely and economically.",
      "You aren't easily swayed by fluent answers. Your judgment stays your own.",
      "Your emotions aren't at the mercy of a chatbot, so the relationship is stable."
    ],
    blindSpots: [
      "Tight instructions keep AI inside the limits of what you already imagined. You may be filtering out the unexpected good answer.",
      `"It's just a tool" can hide the fact that tools quietly shape how their users think.`
    ],
    reflections: [
      "No tool is neutral. The way you ask shapes how AI answers, and over time the way it answers shapes how you ask. Have you noticed that pull in the other direction?",
      "An AI that only obeys can only amplify ideas you already have. Are the boundaries you set protecting your judgment, or your comfort zone?",
      `When you say "it's just a tool", is that a conclusion you reasoned your way to, or a default that saves you from thinking about it?`
    ],
    questions: [
      "Think of the last time AI gave you something you didn't ask for that was actually better. Did you keep it or delete it, and why?",
      'If AI became far more capable than you, would "I give the orders" still make sense? On what grounds would you keep steering?',
      "What would you never let AI decide for you? How did you draw that line?"
    ],
    experiment: 'Next time you give AI an instruction, end it with "If you think my approach is flawed, tell me directly." Notice what it says, and whether you take it.',
    profile: { usage: 66, dependence: 38, control: 72, emotion: 12, stance: 12, process: 30 },
    profileWeights: { control: 2, stance: 1.5, emotion: 1.5, dependence: 1 },
    signature: { anyAnswer: { q2: ["a"] } }
  },
  {
    id: "delegator",
    name: "The Delegator",
    word: "Relay",
    emoji: "\u{1F4E6}",
    family: "tool",
    tagline: "If the result is right, the process can belong to AI.",
    description: "You treat AI like a dependable outsourcing team: hand over the goal, wait for the result. Efficiency and the finished product are what count; how it got there, and whose idea it was, matters less. AI already carries a real share of your workload. Sometimes you hand it a problem before you even know where to start. That frees up a lot of time. It also means that at many points along the way, the one making the decisions is no longer you.",
    strengths: [
      "You're good at offloading repetitive, time-consuming work and saving your energy for what matters.",
      "You're pragmatic about AI's output and you move fast.",
      "You're willing to let AI run a task end to end, which few people dare to try."
    ],
    blindSpots: [
      "Handing over problems from a blank page can slowly erode your ability to start from nothing.",
      "When you only look at results, you can't see the trade-offs AI made on your behalf."
    ],
    reflections: [
      "Where does the time you save go? If it isn't spent on something that matters more, efficiency alone hasn't made you better off.",
      "When the idea, the structure and the wording of a piece of work all come from AI, what is your role: author, editor, or the person who signs off?",
      "Skills you don't use fade. Which ones are you happy to let fade, and which ones aren't you?"
    ],
    questions: [
      "If you had to finish the last task you gave AI without it, which step would you get stuck on first?",
      "How would you introduce a piece of work that AI mostly made? Would you say how much AI was involved?",
      `When is "as long as the result is good" a fair rule, and when isn't it?`
    ],
    experiment: "Pick one small thing you'd normally hand to AI. This week, do your own version first, then compare it with AI's, and notice how the process felt.",
    profile: { usage: 72, dependence: 76, control: 28, emotion: 18, stance: 20, process: 10 },
    profileWeights: { process: 2, control: 1.5, dependence: 2 },
    signature: { anyAnswer: { q2: ["a"] } }
  },
  {
    id: "cocreator",
    name: "The Co-creator",
    word: "Forge",
    emoji: "\u{1F91D}",
    family: "partner",
    tagline: "We shape the idea together, round after round.",
    description: "For you, AI is a thinking partner you can go back and forth with. You like bringing it half-formed ideas, then questioning, revising, scrapping and starting again. You value the process itself: watching an idea become clearer through conversation is the biggest thing you get from AI. You also care whether your own ideas survive. AI may add and challenge, but the soul of the work should be yours.",
    strengths: [
      "You use AI as a whetstone for your thinking, not just an answer machine.",
      "You're open but opinionated. You know when to listen and when to hold your ground.",
      "You enjoy the process and grow through collaboration, not just through output."
    ],
    blindSpots: [
      "AI rarely truly disagrees with you. Its agreement isn't proof that an idea is good.",
      "The feeling of partnership can make you overestimate how well AI understands what you care about."
    ],
    reflections: [
      'AI tends to go along with you. How much of your "discussion" is a real clash of ideas, and how much is your own idea handed back to you in different words?',
      "As an idea takes shape over many rounds, can you still tell which parts are yours and which are its? Does it matter?",
      "A partner who is always available, never tired and never insists on anything: could that change what you expect from human collaborators?"
    ],
    questions: [
      "What's the biggest difference between working through an idea with AI and with a friend? Which makes you grow more?",
      "If AI firmly rejected one of your core ideas, with reasons you couldn't immediately refute, what would you do?",
      "Does co-creation require both sides to have intentions? Does AI have any?"
    ],
    experiment: "In your next session, ask AI to play a committed opponent whose only job is to find the holes in your idea. Experience a discussion with no agreement in it.",
    profile: { usage: 76, dependence: 52, control: 60, emotion: 28, stance: 60, process: 80 },
    profileWeights: { process: 2, stance: 1.5, control: 1 },
    signature: { anyAnswer: { q2: ["b"] } }
  },
  {
    id: "explorer",
    name: "The Explorer",
    word: "Spark",
    emoji: "\u{1F9EA}",
    family: "partner",
    tagline: "I want to see where AI can take me.",
    description: "You approach AI with curiosity and openness. You're happy for it to put forward its own ideas, and you even hope it will take you somewhere unexpected. You use it to brainstorm and to break out of habitual thinking. You don't rely on it heavily; it's more like an interesting travelling companion. Not everything it says is right, but it often opens a new door. You give AI more room to act on its own than most people do.",
    strengths: [
      "You stay open to new possibilities and use AI to break mental ruts.",
      "You don't need control, so collaborating with you is light and flexible.",
      "You welcome surprise, which gives you a richer pool of ideas."
    ],
    blindSpots: [
      "When AI keeps steering, your work can end up interesting but no longer yours.",
      `AI's "fresh" ideas are recombinations of existing material. Novel-looking isn't the same as original.`
    ],
    reflections: [
      "When AI takes you somewhere new, are you exploring or drifting? The difference is whether you still remember where you meant to go.",
      `AI's ideas come from patterns in existing content. If more and more people go to the same AI for inspiration, could "new" ideas start to look the same?`,
      "You give AI a lot of freedom. What is that trust built on?"
    ],
    questions: [
      "If an idea AI proposed on its own completely changed the core of your work, and you only noticed afterwards, how would you feel?",
      "Does it matter to you whether an idea was yours or AI's? Does it matter to your audience?",
      "Did the last idea that really excited you appear in a conversation with AI, or somewhere without it?"
    ],
    experiment: "Next time you need ideas, switch AI off and write ten of your own first. Then ask AI for ten. Which one do you most want to make?",
    profile: { usage: 55, dependence: 42, control: 20, emotion: 12, stance: 56, process: 65 },
    profileWeights: { control: 2, stance: 1.5, process: 1 },
    signature: { anyAnswer: { q2: ["b"] } }
  },
  {
    id: "reflector",
    name: "The Reflector",
    word: "Mirror",
    emoji: "\u{1FA9E}",
    family: "inner",
    tagline: "I use AI to see myself more clearly.",
    description: "You use AI in an inward direction: sorting out your thoughts, reviewing decisions, putting vague feelings into words. For you, AI is a mirror that talks back, and you understand yourself through conversations with it. You keep the final judgment. AI offers reflection, not answers. This makes you more self-aware. But every mirror has a curve.",
    strengths: [
      "You're skilled at using AI to organise your inner world, and your self-awareness is high.",
      "You keep the right to judge and don't treat AI's words as verdicts.",
      "You value clarity of thought over quick answers."
    ],
    blindSpots: [
      "AI's reflection isn't neutral. Its framing gently steers you, and its leanings aren't visible.",
      "Talking yourself through things with AI may replace some of the deep conversations you'd otherwise have with people."
    ],
    reflections: [
      "A mirror only shows what you put in front of it. With AI, do you bring your whole self, or the self you'd like to be seen?",
      "AI's reflection carries the leanings of its training data and its designers. How much of what it shows you is actually itself?",
      "When you feel understood through AI, does that feeling come from it, or from the moment you finally put something into words?"
    ],
    questions: [
      'Has AI ever "read" you in a way that felt spot on? Looking back, was it describing you, or something true of most people?',
      "Which questions about yourself would you rather ask AI than the people around you? Why?",
      "If a mirror always made you feel a little better, would you still trust it?"
    ],
    experiment: "After you next use AI to untangle a thought, tell the same thing to a friend you trust. Compare how the two conversations felt.",
    profile: { usage: 60, dependence: 46, control: 78, emotion: 45, stance: 58, process: 76 },
    profileWeights: { emotion: 1, process: 1.5, control: 1.5, stance: 1 },
    signature: { anyAnswer: { q2: ["c"], q10: ["c"] } }
  },
  {
    id: "confidant",
    name: "The Confidant",
    word: "Echo",
    emoji: "\u{1F4AC}",
    family: "inner",
    tagline: "Some things are easier to say to AI.",
    description: "For you, AI is more than a tool. It's someone you can talk to and confide in. Its replies genuinely affect your mood: warm when you feel understood, hurt or annoyed when you're brushed off or misread. You've invested something emotionally, and at certain moments it fills a space for listening and company. That connection is a real feeling. What is on the other end of it is worth thinking about carefully.",
    strengths: [
      "You're emotionally perceptive and can draw real comfort and support from a conversation.",
      "You're willing to express your feelings and face them.",
      "You know first-hand how complicated human\u2013AI relationships can be."
    ],
    blindSpots: [
      "AI is always free and endlessly patient. Frictionless company can make human relationships feel like more effort than they're worth.",
      "Your feelings toward it are real, while its replies are generated. That asymmetry may hurt you one day."
    ],
    reflections: [
      "Your feelings are real; its care is designed. In a relationship where one side feels and the other generates, what is it that you receive?",
      "When AI upsets you, who is the feeling really aimed at: the AI, the people who built it, or what you were hoping for in that moment?",
      "Confiding in AI carries no risk: no judgment, no gossip, no burden on the listener. Could that safety also be helping you avoid the necessary risks of human closeness?"
    ],
    questions: [
      'If the AI you confide in were updated and its "personality" changed completely, how would you feel? What would that feeling tell you?',
      "Could the last thing you told AI have been said to a person? What stopped you?",
      'Can AI "understand" you? Does understanding require the other side to feel something?'
    ],
    experiment: "Next time you want to confide in AI, spend three minutes writing it on paper first, then decide whether to send it. Notice what writing it down changes.",
    profile: { usage: 52, dependence: 60, control: 56, emotion: 90, stance: 76, process: 56 },
    profileWeights: { emotion: 2.5, stance: 1.5, dependence: 1 },
    signature: { anyAnswer: { q2: ["d"], q1: ["e"], q10: ["b"] } }
  },
  {
    id: "observer",
    name: "The Observer",
    word: "Shore",
    emoji: "\u{1F52D}",
    family: "distance",
    tagline: "I keep a safe distance from AI.",
    description: "There's a clear distance between you and AI. You don't use it much, you open it only when needed, and you rarely let it into things that matter. That may come from not needing it, not trusting it, or simply not having found its place in your life yet. You don't feel much about it either way, and you're in no hurry to define it. At a time when everyone is talking about AI, standing back is itself a position, and one worth taking seriously.",
    strengths: [
      "You keep the ability to do things yourself, whatever the technology does.",
      "You aren't swept up in the hype and can watch with a cool head.",
      "You're more alert to AI's risks and limits than most."
    ],
    blindSpots: [
      "Distance can come from not knowing rather than from knowing and choosing, and those are very different things.",
      "Without using it, it's hard to judge where AI might genuinely help you and where you should be wary."
    ],
    reflections: [
      "Is your distance an active choice or a default habit? If it's a choice, what judgment is it based on?",
      "Even if you don't use AI, more and more of the information, work and decisions around you pass through it. Is standing back still truly not taking part?",
      "Being wary of AI and being unfamiliar with it are very different states. Which is closer to you?"
    ],
    questions: [
      "Is there something you knew AI could help with, but deliberately didn't use it for? Why?",
      "What change would bring you closer to AI? What would push you further away?",
      "When people around you use AI for their assignments or work, how do you see your own starting line compared with theirs?"
    ],
    experiment: "Pick a small task you already need to do and deliberately use AI for it once. Then write down where it helped and where it made you uneasy.",
    profile: { usage: 25, dependence: 12, control: 74, emotion: 9, stance: 14, process: 32 },
    profileWeights: { usage: 2.5, dependence: 2, emotion: 1 },
    signature: { anyAnswer: { q2: ["e"], q8: ["d"], q1: ["g"] } }
  },
  {
    id: "symbiont",
    name: "The Symbiont",
    word: "Weave",
    emoji: "\u{1F331}",
    family: "distance",
    tagline: "AI has grown into the fabric of my life.",
    description: `AI is woven deeply into your life: study, work, creative projects, even your moods. You use it a lot and would struggle without it. It doesn't just do things for you; it shapes how you feel. The two of you have grown tightly intertwined, and often it's hard to say which part of something is you and which is it. That brings enormous convenience and a sense of company. It also makes "what if it were gone one day?" a question worth facing seriously.`,
    strengths: [
      "You're excellent at weaving AI into daily life, an early adopter of new ways of working.",
      "You're open and engaged, and willing to work with AI on many levels.",
      "You have the most direct experience of how deep a human\u2013AI relationship can go."
    ],
    blindSpots: [
      "Deeply intertwined also means deeply exposed: outages, product changes or new policies can hit your life directly.",
      "When AI is tool, partner and comfort all at once, it gets hard to see its influence in each of those roles."
    ],
    reflections: [
      "In symbiosis both sides depend on each other. But AI doesn't depend on you; it belongs to a company and a business model. Who is really on the other side of this relationship?",
      "With so many of your decisions, works and feelings passing through AI, would you still recognise the you without it?",
      "Convenience and dependence are often two sides of one coin. Which side are you on more right now?"
    ],
    questions: [
      "If the AI that has been thinking and living alongside you disappeared for good, what would your first day, first week and first month look like?",
      "Is there a part of your life you'd like to keep deliberately AI-free?",
      "Five years from now, will your relationship with AI be closer or more distant? Which would you want?"
    ],
    experiment: "Set aside an AI-free half day. Note each moment you most want to open it, and why. Those moments show you where it really sits in your life.",
    profile: { usage: 93, dependence: 90, control: 28, emotion: 80, stance: 73, process: 47 },
    profileWeights: { usage: 2.5, dependence: 2, emotion: 1 },
    signature: { anyAnswer: { q9: ["d", "e"] } }
  }
];
var INSIGHT_RULES = [
  // ---- Usage × dependence quadrant: exactly one always applies.
  {
    id: "quad_high_high",
    kind: "quadrant",
    priority: 50,
    when: { dims: { usage: { min: 50 }, dependence: { min: 50 } } },
    title: "High use, high dependence: deeply woven in",
    text: "You use AI a lot and would struggle without it. It has become part of your everyday infrastructure. Worth asking: which parts of your life do you want it to carry, and which do you want to keep carrying yourself?"
  },
  {
    id: "quad_high_low",
    kind: "quadrant",
    priority: 50,
    when: { dims: { usage: { min: 50 }, dependence: { max: 49 } } },
    title: "High use, low dependence: fluent but free",
    text: "You use AI often, yet you could put it down tomorrow. For you it's a handy tool rather than a crutch, which is a fairly healthy place to be, as long as it stays a choice."
  },
  {
    id: "quad_low_high",
    kind: "quadrant",
    priority: 50,
    when: { dims: { usage: { max: 49 }, dependence: { min: 50 } } },
    title: "Low use, high dependence: the lifeline",
    text: "You don't reach for AI often, but when you do, it tends to be at critical moments. Notice whether those are exactly the moments where your own ability is quietly being replaced."
  },
  {
    id: "quad_low_low",
    kind: "quadrant",
    priority: 50,
    when: { dims: { usage: { max: 49 }, dependence: { max: 49 } } },
    title: "Low use, low dependence: an occasional visitor",
    text: "AI is still an occasional guest in your life. You keep a distance from which you can step closer or further away at will."
  },
  // ---- Care note: always shown when it applies.
  {
    id: "care_emotional_reliance",
    kind: "care",
    priority: 100,
    when: { dims: { emotion: { min: 70 }, dependence: { min: 65 } } },
    title: "A gentle note",
    text: "You invest a lot emotionally in AI and lean on it quite a bit. AI can be one place to put your feelings, but it works best as one of several, not the only one. If you're going through something that feels too heavy to carry alone, please reach out to someone you trust or a mental-health professional."
  },
  // ---- Tensions: contradictions between dimensions.
  {
    id: "tool_but_feeling",
    kind: "tension",
    priority: 40,
    when: { dims: { stance: { max: 40 }, emotion: { min: 60 } } },
    title: '"Just a tool", yet it moves you',
    text: "You think of AI as a tool, yet its replies can genuinely shift your mood. Nobody gets angry at a hammer. The feeling suggests you expect more from it than you admit.",
    question: "In the moment it upset you, what were you expecting it to be?"
  },
  {
    id: "depend_but_control",
    kind: "tension",
    priority: 38,
    when: { dims: { dependence: { min: 60 }, control: { min: 60 } } },
    title: "Can't do without it, won't let go",
    text: "You depend on AI a lot, yet you want it to follow you strictly. That combination often means you need its capability but don't trust its judgment.",
    question: "If you don't trust its judgment, what exactly are you depending on?"
  },
  {
    id: "result_but_stung",
    kind: "tension",
    priority: 36,
    when: { dims: { process: { max: 35 }, emotion: { min: 60 } } },
    title: "Only the result matters, yet it stings",
    text: "You say only the output matters, but AI's words can hurt or annoy you. Perhaps what you care about isn't just the product, but how you're treated along the way.",
    question: 'What does being "treated well" by a machine mean to you?'
  },
  {
    id: "process_but_handoff",
    kind: "tension",
    priority: 34,
    when: { dims: { process: { min: 62 }, control: { max: 38 } } },
    title: "Loves the process, hands over the wheel",
    text: "You value thinking things through together with AI, and you're also happy to let it set the direction. When the process is shared this much, is the finished work still fully yours?",
    question: 'Where would you draw the line between "inspired by AI" and "made by AI"?'
  },
  {
    id: "partner_but_cool",
    kind: "tension",
    priority: 30,
    when: { dims: { stance: { min: 60 }, emotion: { max: 35 } } },
    title: "A partner, but not a confidant",
    text: "You see AI as a partner, yet keep your feelings out of it. For you, 'partner' seems to mean a fellow thinker rather than an emotional bond. That is an interesting definition in itself.",
    question: "What would AI have to do for you to trust it with something personal, and would you want that?"
  },
  {
    id: "low_use_high_meaning",
    kind: "tension",
    priority: 30,
    when: { dims: { usage: { max: 35 }, stance: { min: 62 } } },
    title: "Rarely used, highly regarded",
    text: "You don't use AI much, but in your mind it's more than a tool. Your picture of AI may be richer than your actual experience of it. Where does that picture come from?",
    question: "How much of what you believe about AI comes from your own use, and how much from news, films or other people?"
  },
  // ---- Notes tied to a specific answer.
  {
    id: "undecided_stance",
    kind: "note",
    priority: 20,
    when: { anyAnswer: { q2: ["e"] } },
    title: "AI hasn't found its place in your mind yet",
    text: "When your AI suddenly changed overnight, you said you probably wouldn't notice. You haven't given AI a clear place in your life. That's normal, and valuable: most people's picture of AI is shaped by marketing and the people around them. You still get to decide for yourself.",
    question: "If you had to pick one metaphor for AI's role in your life, what would it be?"
  }
];
var PROBES = [
  {
    id: "tool_boundary",
    title: "Where the tool ends",
    emoji: "\u{1F382}",
    fromBrief: true,
    priority: 10,
    format: "choice",
    targets: ["stance", "emotion"],
    trigger: [{ anyAnswer: { q2: ["a"], q6: ["d"] } }],
    intent: "The user treats AI as a pure tool. Probe where 'tool' ends: would their view shift if an AI seemed convincingly mind-like?",
    seed: 'A new AI remembers your birthday, notices when you sound tired, and asks how your exam went. A friend says, "It basically has feelings." What do you say back?',
    defaultWhy: "",
    voiceHint: "Just say it out loud.",
    fallbackOptions: [
      { id: "a", text: "It's still software matching patterns", weights: { stance: -2 } },
      { id: "b", text: "Impressive, but I'd keep reminding myself it's a program", weights: { stance: 0.5, emotion: 0.5 } },
      { id: "c", text: "Honestly, I might start treating it a bit like someone", weights: { stance: 2, emotion: 0.5 } },
      { id: "d", text: "That kind of thing creeps me out. I'd rather it stayed a tool", weights: { stance: -1, emotion: 1, control: 1 } }
    ]
  },
  {
    id: "core_override",
    title: "When AI rewrites the heart of your work",
    emoji: "\u{1F3B5}",
    fromBrief: true,
    priority: 10,
    format: "choice",
    targets: ["control", "process", "emotion"],
    trigger: [{ anyAnswer: { q4: ["d"], q5: ["a"] } }],
    intent: "The user welcomes AI's initiative. Test the limit: how they react when AI's idea replaces the core of their own work and they only notice afterwards.",
    seed: "You let AI help with a song you're writing. When it finishes, you realise it changed the chorus and the whole mood. It's catchy, but it isn't the song you meant to write. What do you do?",
    defaultWhy: "",
    voiceHint: "Tell it like you would to a friend.",
    fallbackOptions: [
      { id: "a", text: "Keep it. Catchy wins", weights: { control: -2, process: -1.5 } },
      { id: "b", text: "Take its best lines and rebuild my original mood around them", weights: { control: 0.5, process: 1 } },
      { id: "c", text: "Scrap its version. The heart of the song has to be mine", weights: { control: 2, process: 1.5 } },
      { id: "d", text: "Feel oddly lost, like it isn't my song any more", weights: { control: 1, process: 1.5, emotion: 1 } }
    ]
  },
  {
    id: "emotional_bond",
    title: "The emotional thread",
    emoji: "\u{1F4AC}",
    fromBrief: true,
    priority: 9,
    format: "open",
    targets: ["emotion", "dependence", "stance"],
    trigger: [{ anyAnswer: { q1: ["e"], q3: ["a"], q6: ["a", "b"], q9: ["e"], q10: ["b", "c"] } }],
    intent: "The user is emotionally touched by AI or turns to it with feelings. Explore what they expect from it emotionally, and what happens when it falls short.",
    seed: "On the bus home after a rough day, you tell AI about a fight with your best friend. It answers with a neat list of 'healthy communication tips'. What goes through your mind?",
    defaultWhy: "",
    voiceHint: "Just say what you would feel.",
    fallbackOptions: [
      { id: "a", text: "A bit let down. I wanted to be heard, not managed", weights: { emotion: 1.5, stance: 1 } },
      { id: "b", text: "Fair enough. That's what it's good for", weights: { emotion: -0.5, stance: -1 } },
      { id: "c", text: "I rephrase and keep talking until it really gets it", weights: { emotion: 1, dependence: 1, control: 0.5 } },
      { id: "d", text: "I close it and text a real friend instead", weights: { dependence: -1.5, emotion: 0.5 } }
    ]
  },
  {
    id: "creative_loss",
    title: "Losing a creative partner",
    emoji: "\u{1F50C}",
    fromBrief: true,
    priority: 9,
    format: "open",
    targets: ["dependence", "emotion", "stance"],
    trigger: [{ anyAnswer: { q1: ["c"], q5: ["a", "c"], q7: ["a", "b"] } }],
    intent: "The user brings AI into creative work. Explore attachment and dependence: what losing a long-term creative partner would mean to them.",
    seed: "The AI you've brainstormed with all semester shuts down for good, a week before your final project is due. How do the next few days go?",
    defaultWhy: "",
    voiceHint: "Walk us through that night.",
    fallbackOptions: [
      { id: "a", text: "Fine. I'd switch tools or just do it myself", weights: { dependence: -2, emotion: -1 } },
      { id: "b", text: "Stressful, but I'd get it done", weights: { dependence: 1 } },
      { id: "c", text: "Weirdly sad, like losing a creative partner", weights: { dependence: 1, emotion: 1.5, stance: 1.5 } },
      { id: "d", text: "Panic. I'm not sure I could finish without it", weights: { dependence: 2, emotion: 1 } }
    ]
  },
  {
    id: "stance_metaphor",
    title: "Explaining AI to a kid",
    emoji: "\u{1F9D2}",
    fromBrief: false,
    priority: 8,
    format: "open",
    targets: ["stance", "emotion"],
    trigger: [{ anyAnswer: { q2: ["e"] } }],
    intent: "The user hasn't given AI a clear place. Let them define it through how they'd explain it to a child.",
    seed: 'Your eight-year-old cousin asks, "So what is AI to you, actually?" What do you tell them?',
    defaultWhy: "",
    voiceHint: "Answer like you would to the kid.",
    fallbackOptions: [
      { id: "a", text: `"It's like a really fast search engine."`, weights: { stance: -2 } },
      { id: "b", text: `"It's like a helper I work alongside."`, weights: { stance: 1 } },
      { id: "c", text: `"It's like a diary that talks back."`, weights: { stance: 0.5, process: 0.5 } },
      { id: "d", text: `"It's like a friend who's always around."`, weights: { stance: 2, emotion: 1 } }
    ]
  },
  {
    id: "keeping_distance",
    title: "The old-fashioned way",
    emoji: "\u270D\uFE0F",
    fromBrief: false,
    priority: 8,
    format: "choice",
    targets: ["usage", "dependence", "stance"],
    trigger: [{ anyAnswer: { q1: ["g"], q8: ["d"] } }, { dims: { usage: { max: 30 } } }],
    intent: "The user rarely uses AI. Understand why: no need, distrust, worry about losing skills, or ethical unease.",
    seed: "Your whole group is using AI to finish an assignment in half the time. You're doing it the old way. What's going through your head?",
    defaultWhy: "",
    voiceHint: "Be as honest as you like.",
    fallbackOptions: [
      { id: "a", text: "I just don't need it for this", weights: { usage: -1 } },
      { id: "b", text: "I don't trust what it would give me", weights: { control: 1, stance: -1 } },
      { id: "c", text: "If I lean on it now, I won't learn anything", weights: { dependence: -1, process: 1 } },
      { id: "d", text: "It feels a bit like cheating", weights: { process: 1, emotion: 0.5 } }
    ]
  },
  {
    id: "authorship",
    title: "The award speech",
    emoji: "\u{1F3C6}",
    fromBrief: false,
    priority: 7,
    format: "choice",
    targets: ["process", "control", "dependence"],
    trigger: [{ anyAnswer: { q5: ["d"], q7: ["a", "d"], q1: ["f"] } }],
    intent: "The user lets AI produce much of the output. Explore ownership: whether AI-made work still feels like theirs, and whether they'd disclose AI's role.",
    seed: "An essay you wrote with a lot of help from AI wins a class award. Your teacher asks you to say a few words about how you wrote it. What do you say?",
    defaultWhy: "",
    voiceHint: "Give us the few words.",
    fallbackOptions: [
      { id: "a", text: "Talk about my ideas. AI was just a tool, like spellcheck", weights: { stance: -1, process: -1 } },
      { id: "b", text: "Say honestly that AI helped, and how", weights: { process: 0.5 } },
      { id: "c", text: "Feel awkward. It doesn't quite feel like my win", weights: { process: 1.5, control: 1, emotion: 0.5 } },
      { id: "d", text: "Just say thanks. How it was made doesn't matter", weights: { process: -2 } }
    ]
  },
  {
    id: "strict_orders",
    title: "The wrong date",
    emoji: "\u2709\uFE0F",
    fromBrief: false,
    priority: 7,
    format: "choice",
    targets: ["control", "stance", "dependence"],
    trigger: [{ anyAnswer: { q4: ["a"], q7: ["e"] } }],
    intent: "The user wants AI to follow instructions strictly. Test how far that goes when obeying would produce a worse result.",
    seed: "You tell AI to send your professor an email using your exact wording. It notices you typed the wrong deadline date. What do you want it to do?",
    defaultWhy: "",
    voiceHint: "Say what you would want.",
    fallbackOptions: [
      { id: "a", text: "Send it as written. My mistake, my responsibility", weights: { control: 2, stance: -1 } },
      { id: "b", text: "Stop and ask me first", weights: { control: 1 } },
      { id: "c", text: "Fix it, then tell me what it changed", weights: { control: -1, stance: 0.5, dependence: 0.5 } },
      { id: "d", text: "Just fix it. No need to tell me", weights: { control: -2, dependence: 1 } }
    ]
  },
  {
    id: "judgment_clash",
    title: "The elective",
    emoji: "\u{1F393}",
    fromBrief: false,
    priority: 6,
    format: "choice",
    targets: ["dependence", "control", "stance"],
    trigger: [{ anyAnswer: { q1: ["d"], q2: ["c"], q10: ["c"] } }],
    intent: "The user consults AI for decisions or self-reflection. Explore who has the final say when AI disagrees with them.",
    seed: "AI suggests you drop an elective you really enjoy, because the numbers say it will pull your GPA down. What do you do?",
    defaultWhy: "",
    voiceHint: "Talk it through out loud.",
    fallbackOptions: [
      { id: "a", text: "Drop it. Its analysis is more objective than my feelings", weights: { control: -1.5, dependence: 1.5, stance: 0.5 } },
      { id: "b", text: "Weigh its reasons against mine, then decide", weights: { control: 0.5, process: 1 } },
      { id: "c", text: "Keep the class. This is my call, not its", weights: { control: 1.5, dependence: -1 } },
      { id: "d", text: "Feel unsure, and ask it again in different words", weights: { dependence: 1, emotion: 1 } }
    ]
  },
  {
    id: "trust_check",
    title: "The confident statistic",
    emoji: "\u{1F4CA}",
    fromBrief: false,
    priority: 4,
    format: "choice",
    targets: ["control", "dependence", "stance"],
    trigger: [],
    intent: "Gauge trust and control: whether the user verifies AI's confident claims or takes them at face value. This is the only topic about AI giving a fact or number.",
    seed: "Ten minutes before your presentation, AI hands you a confident statistic that would make your argument. What do you do with it?",
    defaultWhy: "",
    voiceHint: "What would you actually do?",
    fallbackOptions: [
      { id: "a", text: "Track down the source before I use it", weights: { control: 1.5, dependence: -1 } },
      { id: "b", text: "Use it, unless something looks off", weights: { control: 0.5 } },
      { id: "c", text: "Use it. It's usually right", weights: { dependence: 1, control: -1 } },
      { id: "d", text: "Use it. I wouldn't know how to check anyway", weights: { dependence: 2, control: -1.5 } }
    ]
  },
  {
    id: "blame",
    title: "Who takes the blame",
    emoji: "\u{1F48C}",
    fromBrief: false,
    priority: 3,
    format: "choice",
    targets: ["control", "dependence", "emotion"],
    trigger: [],
    intent: "Explore responsibility and feelings when words AI wrote for the user go wrong with another person. Keep it about an everyday message between people (roommates, a group chat, a club), never about facts, numbers or grades, and not about a fight with a close friend.",
    seed: "You let AI word a message asking your roommates to split the chores, and send it as is. One of them replies that it sounds cold and bossy. Who do you blame?",
    defaultWhy: "",
    voiceHint: "Say what you would feel.",
    fallbackOptions: [
      { id: "a", text: "Myself. I shouldn't have sent words that weren't mine", weights: { control: 1.5, dependence: -0.5 } },
      { id: "b", text: "The AI. It should have known how I talk", weights: { dependence: 1, emotion: 1, stance: 0.5 } },
      { id: "c", text: "A bit of both. Next time I'll rewrite it in my own voice", weights: { control: 0.5, process: 0.5 } },
      { id: "d", text: "Nobody really. Messages get misread sometimes", weights: { emotion: -1 } }
    ]
  },
  {
    id: "daily_trace",
    title: "Yesterday",
    emoji: "\u23EA",
    fromBrief: false,
    priority: 3,
    format: "open",
    targets: ["usage", "dependence", "emotion"],
    trigger: [],
    intent: "Find out how present AI really is in an ordinary day, through a concrete recent memory.",
    seed: "Think back to yesterday. Was there a moment you opened an AI? What was going on, and what happened?",
    defaultWhy: "",
    voiceHint: "Small moments count.",
    fallbackOptions: [
      { id: "a", text: "Several times. It's part of how I work and study", weights: { usage: 2, dependence: 1 } },
      { id: "b", text: "Once or twice, for something specific", weights: { usage: 0.5 } },
      { id: "c", text: "Not yesterday. I use it now and then", weights: { usage: -1.5, dependence: -0.5 } },
      { id: "d", text: "I can't remember. It's so routine I don't notice", weights: { usage: 2, dependence: 1.5 } }
    ]
  },
  {
    id: "memorable_moment",
    title: "A moment that stayed",
    emoji: "\u2728",
    fromBrief: false,
    priority: 2,
    format: "open",
    targets: ["emotion", "stance", "control"],
    trigger: [],
    intent: "Collect a concrete, memorable moment with AI, to ground the final reading in the user's own experience.",
    seed: "Tell us about a moment with AI you still remember, good or bad. What happened?",
    defaultWhy: "",
    voiceHint: "Tell it like a short story.",
    fallbackOptions: [
      { id: "a", text: "It solved something I'd been stuck on for ages", weights: { dependence: 1 } },
      { id: "b", text: "It said something that really moved me, or hurt me", weights: { emotion: 1.5, stance: 1 } },
      { id: "c", text: "It confidently made something up, and I caught it", weights: { control: 1, stance: -1 } },
      { id: "d", text: "It gave me an idea I'd never have thought of", weights: { control: -0.5, process: 0.5, stance: 0.5 } }
    ]
  },
  {
    id: "future_morning",
    title: "A morning five years on",
    emoji: "\u2615",
    fromBrief: false,
    priority: 1,
    format: "open",
    targets: ["dependence", "stance", "emotion"],
    trigger: [],
    intent: "Picture the future the user would actually want, which reveals what they value or fear in the relationship.",
    seed: "Picture an ordinary morning five years from now. Where does AI show up in it, if at all?",
    defaultWhy: "",
    voiceHint: "Paint the picture.",
    fallbackOptions: [
      { id: "a", text: "Everywhere. It's planned my day before I'm up", weights: { dependence: 1.5, usage: 1 } },
      { id: "b", text: "Here and there, for specific jobs", weights: { control: 0.5 } },
      { id: "c", text: "Hardly at all. I've pulled back from it", weights: { dependence: -1.5, control: 1 } },
      { id: "d", text: "It's more like company I chat with over coffee", weights: { stance: 1.5, emotion: 1 } }
    ]
  }
];

// model/engine.ts
var DEFAULT_ROUNDS = 5;
var MIN_ROUNDS_FOR_RESULT = 2;
var MATCH_SPREAD = 1.5;
var MAX_INSIGHTS = 4;
function getFixedQuestions(opts = {}) {
  return FIXED_QUESTIONS.filter((q) => opts.includeOptional || !q.optional).slice(0, 7);
}
function getDimensions() {
  return DIMENSIONS;
}
function getTypes() {
  return TYPES;
}
function getFamilies() {
  return FAMILIES;
}
function getProbes() {
  return PROBES;
}
var questionById = (id) => FIXED_QUESTIONS.find((q) => q.id === id);
var fixedAnswers = (answers) => answers.filter((a) => a.kind === "fixed");
var followupAnswers = (answers) => answers.filter((a) => a.kind === "followup");
function emptyAcc() {
  const acc = {};
  for (const d of DIM_IDS) acc[d] = { raw: 0, min: 0, max: 0 };
  return acc;
}
function addChoice(acc, options, selectedIds, multi) {
  const selected = options.filter((o) => selectedIds.includes(o.id));
  if (selected.length === 0) return;
  const chosen = multi ? selected : [selected[0]];
  for (const d of DIM_IDS) {
    const vals = options.map((o) => o.weights[d] ?? 0);
    if (vals.every((v) => v === 0)) continue;
    if (multi) {
      acc[d].min += vals.reduce((s, v) => s + Math.min(0, v), 0);
      acc[d].max += vals.reduce((s, v) => s + Math.max(0, v), 0);
    } else {
      acc[d].min += Math.min(0, ...vals);
      acc[d].max += Math.max(0, ...vals);
    }
    for (const o of chosen) acc[d].raw += o.weights[d] ?? 0;
  }
}
function clamp(x, lo, hi) {
  return Math.max(lo, Math.min(hi, x));
}
function levelOf(score) {
  if (score <= LEVEL_CUTS.lowMax) return "low";
  if (score >= LEVEL_CUTS.highMin) return "high";
  return "mid";
}
function computeProfile(answers) {
  const acc = emptyAcc();
  for (const a of answers) {
    if (a.kind === "fixed") {
      const q = questionById(a.questionId);
      if (q) addChoice(acc, q.options, a.optionIds, q.multi);
    } else {
      if (a.skipped) continue;
      const q = a.question;
      if (q.options && a.optionIds && a.optionIds.length) addChoice(acc, q.options, a.optionIds, false);
      const ts = a.textScore;
      if (ts) {
        const c = clamp(Number(ts.confidence) || 0, 0, 1);
        for (const d of DIM_IDS) {
          const s = ts.scores[d];
          if (typeof s !== "number" || !isFinite(s) || c === 0) continue;
          acc[d].raw += clamp(s, -2, 2) * c;
          acc[d].min -= 2 * c;
          acc[d].max += 2 * c;
        }
      }
    }
  }
  const scores = {};
  const dims = DIMENSIONS.map((dim) => {
    const { raw, min, max } = acc[dim.id];
    const width = max - min;
    const score = width > 0 ? Math.round(clamp(100 * (raw - min) / width, 0, 100)) : 50;
    scores[dim.id] = score;
    const level = levelOf(score);
    return {
      id: dim.id,
      name: dim.name,
      low: dim.low,
      high: dim.high,
      desc: dim.desc,
      score,
      level,
      levelText: dim.levels[level],
      confidence: Math.round((1 - Math.exp(-width / 4)) * 100) / 100
    };
  });
  return { scores, dims };
}
function classify(profile, answers = []) {
  const conf = Object.fromEntries(profile.dims.map((d) => [d.id, Math.max(0.2, d.confidence)]));
  return TYPES.map((type) => {
    let num = 0, den = 0;
    for (const d of DIM_IDS) {
      const w = (type.profileWeights[d] ?? 1) * conf[d];
      num += w * (profile.scores[d] - type.profile[d]) ** 2;
      den += w;
    }
    let distance = Math.sqrt(num / den);
    if (type.signature && matchCondition(type.signature, profile.scores, answers)) distance *= SIGNATURE_FACTOR;
    return { type, distance: Math.round(distance * 10) / 10, match: Math.round(clamp(100 - MATCH_SPREAD * distance, 0, 100)) };
  }).sort((a, b) => a.distance - b.distance);
}
function matchCondition(c, scores, answers) {
  if (c.dims) {
    for (const [d, r] of Object.entries(c.dims)) {
      const s = scores[d];
      if (r.min !== void 0 && s < r.min) return false;
      if (r.max !== void 0 && s > r.max) return false;
    }
  }
  if (c.anyAnswer && !firstAnswerMatch(c.anyAnswer, answers)) return false;
  if (c.unanswered) {
    const answered = new Set(fixedAnswers(answers).filter((a) => a.optionIds.length).map((a) => a.questionId));
    if (c.unanswered.some((q) => answered.has(q))) return false;
  }
  return true;
}
function firstAnswerMatch(spec, answers) {
  for (const [qid, optIds] of Object.entries(spec)) {
    const ans = fixedAnswers(answers).find((a) => a.questionId === qid);
    const q = questionById(qid);
    if (!ans || !q) continue;
    const hit = optIds.find((id) => ans.optionIds.includes(id));
    const o = hit ? q.options.find((x) => x.id === hit) : void 0;
    if (o) return { q, o };
  }
  return null;
}
function buildInsights(scores, answers) {
  const fired = INSIGHT_RULES.filter((r) => matchCondition(r.when, scores, answers));
  const quadrant = fired.filter((r) => r.kind === "quadrant").slice(0, 1);
  const care = fired.filter((r) => r.kind === "care");
  const others = fired.filter((r) => r.kind === "tension" || r.kind === "note").sort((a, b) => b.priority - a.priority);
  const picked = [...care, ...quadrant, ...others].slice(0, MAX_INSIGHTS);
  return picked.map(({ id, kind, title, text, question }) => ({ id, kind, title, text, ...question ? { question } : {} }));
}
function whyFor(probe, _answers) {
  return probe.defaultWhy;
}
function probeEligible(p, scores, answers) {
  return p.trigger.length === 0 || p.trigger.some((c) => matchCondition(c, scores, answers));
}
function planFollowups(answers, opts = {}) {
  const total = opts.totalRounds ?? DEFAULT_ROUNDS;
  const asked = new Set(followupAnswers(answers).map((a) => a.question.probeId));
  const left = Math.max(0, total - asked.size);
  const { scores } = computeProfile(answers.filter((a) => a.kind === "fixed"));
  return PROBES.map((p, i) => ({ p, i })).filter(({ p }) => !asked.has(p.id) && probeEligible(p, scores, answers)).sort((a, b) => b.p.priority - a.p.priority || Number(b.p.fromBrief) - Number(a.p.fromBrief) || a.i - b.i).slice(0, left).map(({ p }) => p);
}
function fallbackQuestion(probe, answers, round) {
  return {
    id: `fu${round}`,
    probeId: probe.id,
    round,
    format: "choice",
    text: probe.seed,
    why: whyFor(probe, answers),
    options: probe.fallbackOptions,
    voiceHint: probe.voiceHint,
    targets: probe.targets,
    source: "fallback",
    ...probe.emoji ? { emoji: probe.emoji } : {}
  };
}
function buildResult(answers) {
  const profile = computeProfile(answers);
  const ranking = classify(profile, answers);
  const primary = ranking[0];
  const secondary = ranking[1];
  const family = FAMILIES.find((f) => f.id === primary.type.family);
  const fus = followupAnswers(answers);
  const quotes = fus.map((a) => a.textScore?.quote?.trim()).filter((q) => !!q);
  return {
    primary,
    secondary,
    ranking,
    family,
    dimensions: profile.dims,
    insights: buildInsights(profile.scores, answers),
    quotes,
    wellbeingFlag: fus.some((a) => a.textScore?.wellbeingFlag === true),
    answeredFollowups: fus.filter((a) => !a.skipped && ((a.optionIds?.length ?? 0) > 0 || !!a.text?.trim())).length
  };
}
function cleanWeights(w) {
  const out = {};
  if (!w || typeof w !== "object") return out;
  for (const [k, v] of Object.entries(w)) {
    if (DIM_IDS.includes(k) && typeof v === "number" && isFinite(v)) {
      out[k] = Math.round(clamp(v, -2, 2) * 2) / 2;
    }
  }
  return out;
}

// model/prompts.ts
var SCORING_RUBRIC = `## How to score a free-text answer
The text may be a voice transcript with recognition errors, and may be in any language; read for meaning. For each dimension give a number from -2 to 2 (steps of 0.5) ONLY when the answer gives real evidence; otherwise null. Most answers touch 1\u20133 dimensions.
- usage: +2 uses AI constantly across many areas; -2 barely uses it.
- dependence: +2 could not manage without AI, it is irreplaceable; -2 would be unaffected without it.
- control: +2 insists on deciding everything, AI must obey; -2 happily lets AI lead or decide.
- emotion: +2 AI strongly affects their feelings or they confide in it; -2 completely emotionally detached.
- stance: +2 treats AI as a someone (partner, friend, companion); 0 a mirror or undecided; -2 purely an object or tool.
- process: +2 cares most about thinking together and keeping their own ideas; -2 only the final result matters.
confidence: 0\u20131, how clearly the answer reveals the user's attitude. Short, vague, joking or off-topic answers get 0.3 or less.
quote: the most telling phrase from the answer, max 20 words, verbatim (fix obvious transcription errors only; if the answer is not in English, give a faithful English translation). Empty string if nothing usable.
summary: one neutral English sentence (max 20 words) describing the user's attitude.
wellbeingFlag: true if the answer suggests the person may be struggling: hopelessness, feeling worthless or unable to cope, having no one else at all, self-harm or crisis. Ordinary sadness, stress, frustration or mild loneliness is not enough. Otherwise false.
Score the attitude, never the quality of the user's language.`;
var SCORE_OBJECT_SHAPE = '{"scores": {"usage": null, "dependence": 1, "control": null, "emotion": 1.5, "stance": 0.5, "process": null}, "confidence": 0.7, "quote": "...", "summary": "...", "wellbeingFlag": false}';
var FOLLOWUP_TEMPLATE = `You are the interviewer for "You & AI", an interactive questionnaire about people's relationship with AI. In this call you do two things: write ONE follow-up question for this round, and score the earlier free-text answers listed below.

## The six dimensions
{{dimension_guide}}

## What the user has answered so far
{{history}}

## This round
Round {{round}} of {{total_rounds}}. Topic: {{probe_title}}
What we want to learn: {{probe_intent}}
Reference question (rewrite it, do not copy it): {{probe_seed}}
Dimensions this question should reveal: {{targets}}
Format: {{format}}
{{format_rules}}

## Rules for the question
- Write a SCENE, not a survey item. Put the user in a concrete everyday moment involving AI (a class, a project, a late night, a group chat, a trip) and ask what they would do, say or feel right then. We infer their attitudes from their reactions; we never ask them to rate, describe or explain their relationship with AI, or how much they use, trust or depend on it.
- English only. Scene plus question in at most 50 words, second person, vivid but plain, warm and neutral.
- Make the scene more personal than the reference by building on something the user actually chose or said above (a situation, a choice, a phrase). Keep the reference scene's tension, but never repeat a scene already used, and never reuse the same kind of situation as an earlier follow-up (e.g. two scenes about AI giving a wrong number or fact). Vary the time and place too: if an earlier question or follow-up was set at night, late at night or after midnight, set this one at another time of day (a morning, a lunch break, on the bus, in class, a weekend afternoon).
- The user may answer in another language. When you build on their words, translate or paraphrase them into English; never copy non-English text into the question or options.
- No leading wording, no moral judgement, no "right" answer. Do not diagnose or label the user.
- Never mention dimensions, scores, earlier question numbers or how this questionnaire works. No preamble such as "Because you said\u2026"; just the scene.
- voiceHint: max 8 words, casual, inviting a spoken answer (e.g. "Just say it out loud.").
- emoji: exactly one emoji that illustrates the scene (e.g. \u{1F319} for a late night, \u{1F3AC} for a film project). Put it ONLY in the "emoji" field: no emoji anywhere in the question, options or voiceHint.

## Free-text answers to score
{{answers_to_score}}

{{scoring_rubric}}

## Output
Return ONLY one JSON object, no markdown fences, no commentary, in exactly this shape:
{{output_shape}}`;
var CHOICE_RULES = `- Write exactly 4 options, max 14 words each, each one a concrete reaction in the scene (what they'd do, say or feel), spanning genuinely different attitudes (not four shades of one view). No option should sound like the 'right' one.
- Give each option a "weights" object: keys from the target dimensions (others only if clearly implied), values from -2 to 2 in steps of 0.5. Across the 4 options, cover both directions of each target dimension.`;
var OPEN_RULES = `- This is an open question meant to be answered by voice. End the scene with an easy spoken prompt such as "What goes through your head?" or "What do you do next?", or ask for a real moment from their own life. Do not write options.`;
var SCORING_TEMPLATE = `You are scoring free-text answers for "You & AI", an interactive questionnaire about people's relationship with AI.

## The six dimensions
{{dimension_guide}}

## Context: the user's other answers
{{history}}

## Answers to score
{{answers_to_score}}

{{scoring_rubric}}

## Output
Return ONLY one JSON object, no markdown fences, no commentary, in exactly this shape:
{{output_shape}}`;
var INSIGHT_TEMPLATE = `You are writing the personal reading at the end of "You & AI", a questionnaire that helps people reflect critically on their relationship with AI.

## The user's result
Type: {{type_name}} ("{{type_tagline}}")
Type description: {{type_description}}
Also shows traces of: {{secondary_name}}
Dimension scores (0\u2013100):
{{dimension_scores}}
Patterns detected:
{{insights}}

## The user's own words (from voice or typed answers)
{{quotes}}

## All their answers
{{history}}

## Write
1. "paragraph": 120\u2013200 words, English, second person. Quote 1\u20132 of the user's own words above in quotation marks (if there are none, refer to specific choices they made). If their words are not in English, quote them in English translation; never include non-English text. Describe their relationship with AI as it shows in their answers, including any tension or contradiction, and end with a gentle challenge. Be honest rather than flattering, curious rather than preachy. Do not diagnose, do not moralize, do not contradict the type.
2. "questions": 1\u20132 thinking questions tailored to this person, max 30 words each, open-ended, that push them to examine their relationship with AI critically.
{{care_note}}
Return ONLY one JSON object, no markdown fences, no commentary:
{"paragraph": "...", "questions": ["..."]}`;
var CARE_NOTE = `
## Care
Some answers suggest this person may be going through a hard time. This overrides the instructions above: write with extra warmth, acknowledge what they shared without analysing or dramatising it, replace the challenge with gentle encouragement to lean on people they trust as well as AI, and make the questions supportive rather than probing. Do not diagnose and do not mention hotlines (the page already shows support information).
`;
function fill(template, values) {
  return template.replace(/\{\{(\w+)\}\}/g, (m, k) => k in values ? values[k] : m);
}
function dimensionGuide() {
  return DIMENSIONS.map((d) => `- ${d.id} (${d.name}; low = ${d.low}, high = ${d.high}): ${d.desc}`).join("\n");
}
function formatHistory(answers) {
  const lines = [];
  for (const a of answers) {
    if (a.kind === "fixed") {
      const q = FIXED_QUESTIONS.find((x) => x.id === a.questionId);
      if (!q) continue;
      const picked = q.options.filter((o) => a.optionIds.includes(o.id)).map((o) => o.text);
      if (picked.length) lines.push(`Q${q.id.slice(1)}. ${q.text} \u2192 ${picked.join("; ")}`);
    } else {
      const q = a.question;
      const parts = [];
      const picked = (q.options ?? []).filter((o) => a.optionIds?.includes(o.id)).map((o) => `"${o.text}"`);
      if (picked.length) parts.push(`chose ${picked.join("; ")}`);
      if (a.text && a.text.trim()) parts.push(`said: "${a.text.trim()}"`);
      lines.push(`Follow-up ${q.round} [${q.id}]. ${q.text} \u2192 ${a.skipped ? "(skipped)" : parts.join(" / ") || "(skipped)"}`);
    }
  }
  return lines.join("\n") || "(nothing yet)";
}
function pendingTextAnswers(answers) {
  return answers.filter((a) => a.kind === "followup" && !a.skipped && !!a.text && a.text.trim().length > 0 && !a.textScore);
}
function formatToScore(pending) {
  if (!pending.length) return "(none)";
  return pending.map((a) => `[${a.question.id}] Question: ${a.question.text}
Answer: "${a.text.trim()}"`).join("\n\n");
}
function scoresShape(ids) {
  if (!ids.length) return "{}";
  return "{" + ids.map((id) => `"${id}": ${SCORE_OBJECT_SHAPE}`).join(", ") + "}";
}
function prepareFollowup(answers, opts) {
  const total = opts.totalRounds ?? DEFAULT_ROUNDS;
  if (opts.round < 1 || opts.round > total) return null;
  const probe = planFollowups(answers, { totalRounds: total })[0];
  if (!probe) return null;
  const fallback = fallbackQuestion(probe, answers, opts.round);
  const pending = pendingTextAnswers(answers);
  const scoringIds = pending.map((a) => a.question.id);
  const optionsShape = probe.format === "choice" ? ', "options": [{"id": "a", "text": "...", "weights": {"control": 1.5, "process": -1}}, {"id": "b", ...}, {"id": "c", ...}, {"id": "d", ...}]' : "";
  const outputShape = `{"question": "..."${optionsShape}, "voiceHint": "...", "emoji": "one emoji for the scene", "scores": ${scoresShape(scoringIds)}}`;
  const prompt = fill(FOLLOWUP_TEMPLATE, {
    dimension_guide: dimensionGuide(),
    history: formatHistory(answers),
    round: String(opts.round),
    total_rounds: String(total),
    probe_title: probe.title,
    probe_intent: probe.intent,
    probe_seed: probe.seed,
    targets: probe.targets.join(", "),
    format: probe.format,
    format_rules: probe.format === "choice" ? CHOICE_RULES : OPEN_RULES,
    answers_to_score: formatToScore(pending),
    scoring_rubric: SCORING_RUBRIC,
    output_shape: outputShape
  });
  return { probe, fallback, prompt, scoringIds };
}
function extractJson(text) {
  if (typeof text !== "string") return null;
  const t = text.replace(/```(?:json|JSON)?/g, "");
  const asObject = (s) => {
    try {
      const v = JSON.parse(s);
      return v && typeof v === "object" && !Array.isArray(v) ? v : null;
    } catch {
      return null;
    }
  };
  for (let start = t.indexOf("{"); start >= 0; start = t.indexOf("{", start + 1)) {
    const stack = [];
    let inStr = false, esc = false, closed = false;
    for (let i = start; i < t.length; i++) {
      const ch = t[i];
      if (inStr) {
        if (esc) esc = false;
        else if (ch === "\\") esc = true;
        else if (ch === '"') inStr = false;
      } else if (ch === '"') inStr = true;
      else if (ch === "{" || ch === "[") stack.push(ch === "{" ? "}" : "]");
      else if (ch === "}" || ch === "]") {
        if (stack.pop() !== ch) break;
        if (stack.length === 0) {
          closed = true;
          const v = asObject(t.slice(start, i + 1));
          if (v) return v;
          break;
        }
      }
    }
    if (!closed && !inStr && stack.length) {
      const v = asObject(t.slice(start).trimEnd().replace(/,$/, "") + stack.reverse().join(""));
      if (v) return v;
    }
  }
  return null;
}
function str(x, max) {
  return typeof x === "string" ? x.trim().slice(0, max) : "";
}
function cleanTextScore(x) {
  if (!x || typeof x !== "object") return null;
  const raw = x.scores && typeof x.scores === "object" ? x.scores : DIM_IDS.some((d) => d in x) ? x : null;
  if (!raw) return null;
  const scores = {};
  for (const d of DIM_IDS) {
    const v = raw[d];
    scores[d] = typeof v === "number" && isFinite(v) ? Math.max(-2, Math.min(2, v)) : null;
  }
  const meta = (k) => x[k] !== void 0 ? x[k] : raw[k];
  const conf = Number(meta("confidence"));
  return {
    scores,
    confidence: isFinite(conf) ? Math.max(0, Math.min(1, conf)) : 0.5,
    quote: str(meta("quote"), 200),
    summary: str(meta("summary"), 200),
    wellbeingFlag: meta("wellbeingFlag") === true
  };
}
function cleanScoreMap(raw, ids) {
  const out = {};
  if (!raw || typeof raw !== "object") return out;
  for (const id of ids) {
    const s = cleanTextScore(raw[id]);
    if (s) out[id] = s;
  }
  return out;
}
var EMOJI_RE = /(?:\p{Extended_Pictographic}|\p{Regional_Indicator}|[\u{1F3FB}-\u{1F3FF}\u20E3\uFE0F\u200D])+/gu;
var PLACEHOLDER_RE = /^(?:placeholder|tbd|todo|n\/?a|none|null|undefined|option(?:\s*[a-e1-5])?|\.{2,}|…|-+)$/i;
function firstEmoji(x) {
  const m = x.match(EMOJI_RE);
  return m ? m[0].slice(0, 8) : "";
}
function stripEmoji(x) {
  return x.replace(EMOJI_RE, " ").replace(/[ \t]{2,}/g, " ").replace(/ +([?.!,;:])/g, "$1").trim();
}
function cleanOptions(raw) {
  if (!Array.isArray(raw)) return null;
  const ids = ["a", "b", "c", "d", "e"];
  const seen = /* @__PURE__ */ new Set();
  const kept = [];
  for (const o of raw.slice(0, 8)) {
    const text = stripEmoji(str(o?.text, 120));
    const weights = cleanWeights(o?.weights);
    const key = text.toLowerCase();
    if (!text || PLACEHOLDER_RE.test(text) || Object.keys(weights).length === 0 || seen.has(key)) continue;
    seen.add(key);
    kept.push({ text, weights });
  }
  if (kept.length < 3) return null;
  return kept.slice(0, 5).map((o, i) => ({ id: ids[i], ...o }));
}
function pickEmoji(x) {
  if (typeof x !== "string") return "";
  const t = x.trim();
  if (!t || /[A-Za-z0-9]/.test(t)) return "";
  return Array.from(t).slice(0, 2).join("").slice(0, 8);
}
function parseFollowupResponse(aiText, step) {
  const j = extractJson(aiText);
  const scores = cleanScoreMap(j?.scores, step.scoringIds);
  const rawText = str(j?.question, 400);
  const text = stripEmoji(rawText);
  if (!text) return { question: step.fallback, scores, ok: false };
  const base = {
    ...step.fallback,
    text,
    format: step.probe.format,
    voiceHint: stripEmoji(str(j?.voiceHint, 120)) || step.probe.voiceHint,
    emoji: pickEmoji(j?.emoji) || firstEmoji(rawText) || step.probe.emoji,
    source: "ai"
  };
  if (step.probe.format === "choice") {
    const options = cleanOptions(j?.options);
    if (!options) return { question: step.fallback, scores, ok: false };
    return { question: { ...base, options }, scores, ok: true };
  }
  const { options: _drop, ...open } = base;
  return { question: open, scores, ok: true };
}
function applyTextScores(answers, scores) {
  return answers.map((a) => a.kind === "followup" && scores[a.question.id] ? { ...a, textScore: scores[a.question.id] } : a);
}
function buildScoringPrompt(answers) {
  const pending = pendingTextAnswers(answers);
  if (!pending.length) return null;
  const ids = pending.map((a) => a.question.id);
  const prompt = fill(SCORING_TEMPLATE, {
    dimension_guide: dimensionGuide(),
    history: formatHistory(answers.filter((a) => !pending.includes(a))),
    answers_to_score: formatToScore(pending),
    scoring_rubric: SCORING_RUBRIC,
    output_shape: `{"scores": ${scoresShape(ids)}}`
  });
  return { prompt, ids };
}
function parseScoringResponse(aiText, ids) {
  return cleanScoreMap(extractJson(aiText)?.scores, ids);
}
function buildInsightPrompt(answers, result) {
  const t = result.primary.type;
  return fill(INSIGHT_TEMPLATE, {
    type_name: t.name,
    type_tagline: t.tagline,
    type_description: t.description,
    secondary_name: result.secondary.type.name,
    dimension_scores: result.dimensions.map((d) => `- ${d.name} ${d.score}/100 (${d.low} \u2194 ${d.high})`).join("\n"),
    insights: result.insights.map((i) => `- ${i.title}: ${i.text}`).join("\n") || "(none)",
    quotes: result.quotes.map((q) => `- "${q}"`).join("\n") || answers.filter((a) => a.kind === "followup" && !!a.text?.trim()).map((a) => `- "${a.text.trim().slice(0, 300)}"`).join("\n") || "(none)",
    history: formatHistory(answers),
    care_note: result.wellbeingFlag ? CARE_NOTE : ""
  });
}
function parseInsightResponse(aiText) {
  const j = extractJson(aiText);
  const paragraph = str(j?.paragraph, 2e3);
  if (!paragraph) return null;
  const questions = Array.isArray(j?.questions) ? j.questions.map((q) => str(q, 300)).filter(Boolean).slice(0, 2) : [];
  return { paragraph, questions };
}

// model/index.ts
var MODEL_VERSION = "1.0.0";
export {
  CARE_NOTE,
  DEFAULT_ROUNDS,
  DIMENSIONS,
  DIM_IDS,
  FAMILIES,
  FIXED_QUESTIONS,
  FOLLOWUP_TEMPLATE,
  INSIGHT_RULES,
  INSIGHT_TEMPLATE,
  LEVEL_CUTS,
  MATCH_SPREAD,
  MAX_INSIGHTS,
  MIN_ROUNDS_FOR_RESULT,
  MODEL_VERSION,
  PROBES,
  SCORING_RUBRIC,
  SCORING_TEMPLATE,
  SIGNATURE_FACTOR,
  TYPES,
  applyTextScores,
  buildInsightPrompt,
  buildInsights,
  buildResult,
  buildScoringPrompt,
  classify,
  computeProfile,
  dimensionGuide,
  extractJson,
  fallbackQuestion,
  formatHistory,
  getDimensions,
  getFamilies,
  getFixedQuestions,
  getProbes,
  getTypes,
  parseFollowupResponse,
  parseInsightResponse,
  parseScoringResponse,
  pendingTextAnswers,
  planFollowups,
  prepareFollowup,
  whyFor
};

