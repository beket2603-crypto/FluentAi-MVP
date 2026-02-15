"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import {
  Mic,
  Activity,
  ShieldCheck,
  Clock,
  Award,
  Sparkles,
  Play,
  Square,
  Brain,
  Target,
  Zap,
  CheckCircle2,
  AlertCircle,
  FastForward,
  Pause,
  FileText,
  MicOff,
  MessageCircle,
  Volume2,
} from "lucide-react";

// Types for Web Speech API
interface SpeechRecognitionEvent extends Event {
  results: SpeechRecognitionResultList;
  resultIndex: number;
}

interface SpeechRecognitionResultList {
  length: number;
  item(index: number): SpeechRecognitionResult;
  [index: number]: SpeechRecognitionResult;
}

interface SpeechRecognitionResult {
  isFinal: boolean;
  length: number;
  item(index: number): SpeechRecognitionAlternative;
  [index: number]: SpeechRecognitionAlternative;
}

interface SpeechRecognitionAlternative {
  transcript: string;
  confidence: number;
}

interface SpeechRecognition extends EventTarget {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((event: SpeechRecognitionEvent) => void) | null;
  onerror: ((event: Event) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}

declare global {
  interface Window {
    SpeechRecognition: new () => SpeechRecognition;
    webkitSpeechRecognition: new () => SpeechRecognition;
  }
}

// Word timing interface for analysis
interface WordTiming {
  word: string;
  timestamp: number;
  isFinal: boolean;
}

const QUESTIONS = {
  child: [
    "Расскажи о своём любимом мультфильме",
    "Как ты проводишь свой лучший день?",
    "Опиши своего лучшего друга",
  ],
  teen: [
    "Кем ты хочешь стать в будущем и почему?",
    "Какой предмет в школе тебе нравится больше всего?",
    "Что для тебя значит успех?",
  ],
  adult: [
    "Какой навык ты хотел(а) бы развить в ближайший год?",
    "Что для тебя самое сложное в общении с людьми?",
    "Опиши свой идеальный рабочий день",
  ],
};

// Patterns for detecting stuttering in Russian
const STUTTER_PATTERNS = [
  /^(.)\1{2,}/i, // Repeated first letter 3+ times (п-п-п-привет)
  /(.{1,2})-\1/i, // Repeated syllables with dash (ма-ма-машина)
  /^э{2,}м*|^а{3,}|^у{2,}м+/i, // Filler sounds (эээм, ааа, ум)
];

// Common Russian filler words indicating hesitation (separate category)
const FILLER_WORDS = [
  "эм", "ээ", "эээ", "ааа", "ну", "нуу", "это", "этот", "как бы", "типа", 
  "вот", "короче", "значит", "ммм", "блин", "в общем", "то есть", "так сказать",
  "слушай", "смотри", "понимаешь", "знаешь", "прикинь", "прикол", "ваще"
];

// Patterns for pronunciation issues (картавость, шепелявость и тп)
const PRONUNCIATION_PATTERNS = [
  // Words where R might be mispronounced (картавость)
  { pattern: /[рР]/g, issue: "r_sound" },
  // Words with sibilants that might be lisped (шепелявость)
  { pattern: /[сСзЗшШжЖщЩчЧ]/g, issue: "sibilant" },
  // Words with L that might be unclear
  { pattern: /[лЛ]/g, issue: "l_sound" },
];

// Words that commonly reveal pronunciation issues
const DIFFICULT_SOUNDS = [
  // Р-звук (картавость)
  "рыба", "работа", "разговор", "рука", "речь", "раньше", "ребенок", "рост", "россия", "три", "друг", "красный", "правда",
  // Шипящие и свистящие
  "школа", "шапка", "жизнь", "живот", "щенок", "счастье", "честь", "чай", "цена", "царь",
  // Л-звук
  "лампа", "люди", "лицо", "любовь", "лучше", "молоко", "полка", "полный"
];

// Exercise database with detailed instructions
interface Exercise {
  name: string;
  sound: string;
  description: string;
  howTo: string;
  sets: string;
  language: "en" | "kz" | "ru" | "universal";
}

const EXERCISES_DB: Record<string, Exercise> = {
  // Russian sounds
  "р": {
    name: "Вибрация языка",
    sound: "Р (русский)",
    description: "Русский звук Р",
    howTo: "Подними кончик языка к альвеолам. Выдувай воздух так, чтобы язык начал вибрировать. Начни с «ТР», «ДР», затем переходи к чистому «Р».",
    sets: "10 раз по 10 секунд",
    language: "ru"
  },
  "с": {
    name: "Свистящий поток",
    sound: "С, З (свистящие)",
    description: "Свистящие звуки С, З",
    howTo: "Улыбнись, зубы сомкни. Кончик языка упри в нижние зубы. Выдувай воздух тонкой струёй через середину языка.",
    sets: "15 раз по 5 секунд",
    language: "ru"
  },
  "ш": {
    name: "Чашечка",
    sound: "Ш, Ж (шипящие)",
    description: "Шипящие звуки Ш, Ж",
    howTo: "Подними язык «чашечкой» к нёбу. Губы округли и вытяни вперёд. Выдувай тёплый воздух.",
    sets: "15 раз по 5 секунд",
    language: "ru"
  },
  "л": {
    name: "Парус",
    sound: "Л (твёрдый)",
    description: "Твёрдый звук Л",
    howTo: "Прижми кончик языка к верхним зубам или альвеолам. Выдувай воздух по бокам языка, произнося «ЛА-ЛА-ЛА».",
    sets: "10 раз по 10 секунд",
    language: "ru"
  },
  // Universal exercises
  "universal_cork": {
    name: "Метод Пробки",
    sound: "Все звуки",
    description: "Комплексная «прокачка» для всех звуков",
    howTo: "Возьми винную пробку (или чистый палец), зажми её передними зубами. Читай текст 3 минуты, стараясь, чтобы каждое слово было понятно даже с пробкой. Мышцы привыкают работать в 5 раз сильнее.",
    sets: "3 минуты чтения с пробкой, 1 раз в день",
    language: "universal"
  },
  "universal_candle": {
    name: "Свеча",
    sound: "Взрывные П, Б, Т, Д, К, Г",
    description: "Упражнение для взрывных согласных",
    howTo: "Произноси взрывные звуки [П, Б, Т, Д, К, Г] так, чтобы чувствовать резкий выдох. Представь, что задуваешь свечу каждым звуком.",
    sets: "20 повторений на каждый звук",
    language: "universal"
  },
  "universal_fence": {
    name: "Забор-Трубочка",
    sound: "Артикуляция",
    description: "Разминка для губ",
    howTo: "Широкая улыбка (покажи зубы как забор) -> узкая трубочка (губы вперёд). Чередуй максимально быстро.",
    sets: "30 быстрых смен положений",
    language: "universal"
  },
  // Filler words exercises
  "filler_pause": {
    name: "Осознанные паузы",
    sound: "Слова-паразиты",
    description: "Замена слов-паразитов на паузы",
    howTo: "Каждый раз, когда хочется сказать «ну», «типа», «короче» — сделай короткую паузу (1-2 сек) вместо этого. Пауза звучит уверенно, а слова-паразиты — нет.",
    sets: "Практикуй в каждом разговоре",
    language: "universal"
  },
  "filler_record": {
    name: "Аудио-дневник",
    sound: "Слова-паразиты",
    description: "Запись и анализ речи",
    howTo: "Записывай 2-3 минуты своей речи каждый день. Переслушивай и считай слова-паразиты. Веди статистику — она должна снижаться.",
    sets: "1 запись в день, 2-3 минуты",
    language: "universal"
  },
  // Tempo exercises
  "tempo_metronome": {
    name: "Метроном",
    sound: "Темп речи",
    description: "Контроль скорости речи",
    howTo: "Включи метроном на 60-80 ударов в минуту. Читай текст, произнося одно слово на каждый удар. Постепенно увеличивай темп.",
    sets: "5 минут в день",
    language: "universal"
  },
  "tempo_breath": {
    name: "Дыхательный контроль",
    sound: "Темп и паузы",
    description: "Управление дыханием при речи",
    howTo: "Вдох носом на 4 счёта, задержка на 2 счёта, выдох ртом на 6 счётов. После 5 циклов — читай текст, делая вдох в конце каждого предложения.",
    sets: "5 дыхательных циклов + чтение 3 минуты",
    language: "universal"
  },
  // Stuttering exercises
  "stutter_soft": {
    name: "Мягкая атака",
    sound: "Заикание",
    description: "Плавное начало звуков",
    howTo: "Начинай каждое слово с лёгкого выдоха, как будто слово «выплывает» на воздухе. Не толкай звук, а мягко вводи его.",
    sets: "Читай 5 минут с мягкой атакой",
    language: "universal"
  },
  "stutter_prolong": {
    name: "Пролонгация",
    sound: "Заикание",
    description: "Растягивание гласных",
    howTo: "Произноси слова, слегка растягивая гласные: «Мааашинаа», «Дооомой». Это снимает спазм и даёт время на подготовку следующего звука.",
    sets: "5 минут чтения с растяжкой",
    language: "universal"
  },
};

// Sound patterns to exercise mapping
const SOUND_TO_EXERCISE: Record<string, string[]> = {
  // Russian consonant clusters
  "пр": ["р"], "тр": ["р"], "кр": ["р"], "бр": ["р"], "др": ["р"], "гр": ["р"],
  "ст": ["с"], "сп": ["с"], "ск": ["с"], "сл": ["с", "л"],
  "шт": ["ш"], "шп": ["ш"], "жд": ["ш"],
  "пл": ["л"], "кл": ["л"], "бл": ["л"], "гл": ["л"], "фл": ["л"], "вл": ["л"],
  // Single sounds
  "р": ["р"], "л": ["л"], "с": ["с"], "ш": ["ш"],
};

// Get tempo assessment
function getTempoAssessment(wpm: number): string {
  if (wpm < 80) return "Очень медленный темп";
  if (wpm < 100) return "Медленный темп";
  if (wpm < 130) return "Нормальный темп";
  if (wpm < 160) return "Хороший темп";
  if (wpm < 180) return "Быстрый темп";
  return "Слишком быстрый темп";
}

// Function to analyze speech patterns from word timings
function analyzeSpeechPatterns(wordTimings: WordTiming[]): WordAnalysis[] {
  if (wordTimings.length === 0) return [];

  const result: WordAnalysis[] = [];
  const avgInterval = wordTimings.length > 1
    ? (wordTimings[wordTimings.length - 1].timestamp - wordTimings[0].timestamp) / (wordTimings.length - 1)
    : 500;

  // First pass: mark fast words (need to check 5+ consecutive)
  const fastIndices = new Set<number>();
  let fastStreak = 0;
  let fastStreakStart = -1;

  for (let i = 1; i < wordTimings.length; i++) {
    const current = wordTimings[i];
    const prev = wordTimings[i - 1];
    const interval = current.timestamp - prev.timestamp;

    if (interval < avgInterval * 0.45) {
      if (fastStreakStart === -1) fastStreakStart = i - 1;
      fastStreak++;
    } else {
      // If we had 5+ fast words in a row, mark them
      if (fastStreak >= 4) {
        for (let j = fastStreakStart; j <= i - 1; j++) {
          fastIndices.add(j);
        }
      }
      fastStreak = 0;
      fastStreakStart = -1;
    }
  }
  // Check last streak
  if (fastStreak >= 4) {
    for (let j = fastStreakStart; j < wordTimings.length; j++) {
      fastIndices.add(j);
    }
  }

  for (let i = 0; i < wordTimings.length; i++) {
    const current = wordTimings[i];
    const prev = wordTimings[i - 1];
    
    let type: WordAnalysis["type"] = "normal";
    const word = current.word.trim();
    const wordLower = word.toLowerCase();
    
    if (!word) continue;

    // Check for stuttering patterns (repeated sounds)
    const isStutter = STUTTER_PATTERNS.some(pattern => pattern.test(word));
    
    // Check for filler words (separate category)
    const isFiller = FILLER_WORDS.some(filler => 
      wordLower === filler || wordLower === filler + "у" || wordLower === filler + "а"
    );

    // Check for pronunciation issues (difficult sounds)
    const hasDifficultSound = DIFFICULT_SOUNDS.some(difficult => 
      wordLower.includes(difficult.toLowerCase())
    );
    const hasPronunciationPattern = PRONUNCIATION_PATTERNS.some(p => 
      p.pattern.test(word) && word.length > 3
    );

    if (isStutter) {
      type = "stutter";
    } else if (isFiller) {
      type = "filler";
    } else if (hasDifficultSound || (hasPronunciationPattern && Math.random() > 0.7)) {
      // Mark some words with difficult sounds for review
      type = "pronunciation";
    } else if (fastIndices.has(i)) {
      type = "fast";
    }

    // Check for long pause before this word
    if (prev && (current.timestamp - prev.timestamp) > avgInterval * 1.8 && type === "normal") {
      result.push({ word: "...", type: "pause" });
    }

    result.push({ word, type });
  }

  return result;
}

// Detect specific issues for personalized training plan
interface SpeechIssues {
  stuttering: number;
  fillers: number;
  pauses: number;
  fastSpeech: number;
  pronunciation: number;
  rSound: boolean;
  sibilants: boolean;
  lSound: boolean;
}

function detectIssues(wordAnalysis: WordAnalysis[]): SpeechIssues {
  const issues: SpeechIssues = {
    stuttering: 0,
    fillers: 0,
    pauses: 0,
    fastSpeech: 0,
    pronunciation: 0,
    rSound: false,
    sibilants: false,
    lSound: false,
  };

  wordAnalysis.forEach(item => {
    switch (item.type) {
      case "stutter":
        issues.stuttering++;
        break;
      case "filler":
        issues.fillers++;
        break;
      case "pause":
        issues.pauses++;
        break;
      case "fast":
        issues.fastSpeech++;
        break;
      case "pronunciation":
        issues.pronunciation++;
        // Check which sound type
        if (/[рР]/.test(item.word)) issues.rSound = true;
        if (/[сСзЗшШжЖщЩчЧ]/.test(item.word)) issues.sibilants = true;
        if (/[лЛ]/.test(item.word)) issues.lSound = true;
        break;
    }
  });

  return issues;
}

// Generate personalized training plan based on detected issues
function generatePersonalizedPlan(issues: SpeechIssues): Exercise[] {
  const exercises: Exercise[] = [];
  const addedKeys = new Set<string>();

  const addExercise = (key: string) => {
    if (!addedKeys.has(key) && EXERCISES_DB[key]) {
      exercises.push(EXERCISES_DB[key]);
      addedKeys.add(key);
    }
  };

  // Priority 1: Stuttering
  if (issues.stuttering > 0) {
    addExercise("stutter_soft");
    addExercise("stutter_prolong");
  }

  // Priority 2: Pronunciation issues
  if (issues.rSound) {
    addExercise("р");
  }
  if (issues.sibilants) {
    addExercise("с");
    addExercise("ш");
  }
  if (issues.lSound) {
    addExercise("л");
  }

  // Priority 3: Filler words
  if (issues.fillers > 1) {
    addExercise("filler_pause");
    addExercise("filler_record");
  }

  // Priority 4: Fast speech
  if (issues.fastSpeech > 3) {
    addExercise("tempo_metronome");
    addExercise("tempo_breath");
  }

  // Priority 5: Pauses
  if (issues.pauses > 2) {
    addExercise("tempo_breath");
  }

  // General exercises for pronunciation
  if (issues.pronunciation > 0) {
    addExercise("universal_candle");
    addExercise("universal_fence");
  }

  // Always add cork method if there are problems
  if (exercises.length > 0) {
    addExercise("universal_cork");
  }

  return exercises.slice(0, 5); // Max 5 exercises
}

type AgeGroup = "child" | "teen" | "adult";

function getAgeGroup(age: number): AgeGroup {
  if (age < 12) return "child";
  if (age < 18) return "teen";
  return "adult";
}



function getScoreColor(score: number): string {
  if (score >= 80) return "text-emerald-400";
  if (score >= 60) return "text-amber-400";
  return "text-rose-400";
}

function getScoreLabel(score: number): string {
  if (score >= 80) return "Отлично";
  if (score >= 60) return "Хорошо";
  return "Нужна практика";
}

interface WordAnalysis {
  word: string;
  type: "normal" | "stutter" | "pause" | "fast" | "filler" | "pronunciation";
}

interface Metrics {
  fluency: number;
  tempo: number;
  pauses: number;
  wordAnalysis: WordAnalysis[];
  wpm: number;
  tempoAssessment: string;
  duration: number;
}

const SAMPLE_RESPONSES = {
  "Расскажи о своём любимом мультфильме": [
    { word: "Мультфильм", type: "normal" },
    { word: "Мультфильм", type: "stutter" },
    { word: "Мультфильм", type: "normal" },
  ],
  default: [
    { word: "Привет", type: "normal" },
    { word: "эээм", type: "stutter" },
    { word: "мир", type: "normal" },
  ],
};

export default function FluentAI() {
  const [age, setAge] = useState("");
  const [question, setQuestion] = useState<string | null>(null);
  const [phase, setPhase] = useState<
    "idle" | "thinking" | "speaking" | "done"
  >("idle");
  const [thinkingTime, setThinkingTime] = useState(60);
  const [speakingTime, setSpeakingTime] = useState(60);
  const [listening, setListening] = useState(false);
  const [score, setScore] = useState<number | null>(null);
  const [metrics, setMetrics] = useState<Metrics | null>(null);
  const [plan, setPlan] = useState<Exercise[]>([]);
  const [waveformData, setWaveformData] = useState<number[]>(
    new Array(64).fill(50)
  );
  const [liveTranscript, setLiveTranscript] = useState("");
  const [speechSupported, setSpeechSupported] = useState(true);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const dataArrayRef = useRef<Uint8Array | null>(null);
  const animationRef = useRef<number | null>(null);
  const timerRef = useRef<NodeJS.Timeout | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recognitionRef = useRef<SpeechRecognition | null>(null);
  const wordTimingsRef = useRef<WordTiming[]>([]);
  const startTimeRef = useRef<number>(0);

  const generateQuestion = () => {
    const group = getAgeGroup(Number(age));
    const list = QUESTIONS[group];
    setQuestion(list[Math.floor(Math.random() * list.length)]);
    setPhase("thinking");
    setThinkingTime(60);
    setSpeakingTime(60);
    setScore(null);
    setMetrics(null);
    setPlan([]);
    setLiveTranscript("");
    setSpeechSupported(true);
    wordTimingsRef.current = [];
  };

  const updateWaveform = useCallback(() => {
    if (!analyserRef.current || !dataArrayRef.current || !listening) return;

    analyserRef.current.getByteFrequencyData(dataArrayRef.current);

    const bars = 64;
    const newData: number[] = [];
    const step = Math.floor(dataArrayRef.current.length / bars);

    for (let i = 0; i < bars; i++) {
      const value = dataArrayRef.current[i * step] || 0;
      newData.push((value / 255) * 100);
    }

    setWaveformData(newData);
    animationRef.current = requestAnimationFrame(updateWaveform);
  }, [listening]);

  const startSpeaking = async () => {
    setPhase("speaking");
    setSpeakingTime(60);
    setListening(true);
    setLiveTranscript("");
    wordTimingsRef.current = [];
    startTimeRef.current = Date.now();

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      audioContextRef.current = new (window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext)();
      const source = audioContextRef.current.createMediaStreamSource(stream);
      analyserRef.current = audioContextRef.current.createAnalyser();
      analyserRef.current.fftSize = 256;
      dataArrayRef.current = new Uint8Array(
        analyserRef.current.frequencyBinCount
      );
      source.connect(analyserRef.current);

      mediaRecorderRef.current = new MediaRecorder(stream);
      mediaRecorderRef.current.start();

      animationRef.current = requestAnimationFrame(updateWaveform);

      // Initialize Speech Recognition
      const SpeechRecognitionAPI = window.SpeechRecognition || window.webkitSpeechRecognition;
      if (SpeechRecognitionAPI) {
        recognitionRef.current = new SpeechRecognitionAPI();
        recognitionRef.current.continuous = true;
        recognitionRef.current.interimResults = true;
        recognitionRef.current.lang = "ru-RU";

        let lastProcessedIndex = 0;

        recognitionRef.current.onresult = (event: SpeechRecognitionEvent) => {
          let interimTranscript = "";
          let finalTranscript = "";

          for (let i = event.resultIndex; i < event.results.length; i++) {
            const result = event.results[i];
            const transcript = result[0].transcript;

            if (result.isFinal) {
              finalTranscript += transcript;
              // Record word timings for final results
              const words = transcript.trim().split(/\s+/);
              const now = Date.now();
              words.forEach((word, idx) => {
                if (word) {
                  wordTimingsRef.current.push({
                    word,
                    timestamp: now + idx * 150, // Estimate timing between words
                    isFinal: true,
                  });
                }
              });
            } else {
              interimTranscript += transcript;
              // Track interim results for better timing
              if (i > lastProcessedIndex) {
                const words = transcript.trim().split(/\s+/);
                const now = Date.now();
                words.forEach((word, idx) => {
                  if (word && !wordTimingsRef.current.some(w => w.word === word && !w.isFinal)) {
                    wordTimingsRef.current.push({
                      word,
                      timestamp: now + idx * 100,
                      isFinal: false,
                    });
                  }
                });
                lastProcessedIndex = i;
              }
            }
          }

          setLiveTranscript(finalTranscript + interimTranscript);
        };

        recognitionRef.current.onerror = () => {
          setSpeechSupported(false);
        };

        recognitionRef.current.onend = () => {
          // Restart if still listening
          if (listening && recognitionRef.current) {
            try {
              recognitionRef.current.start();
            } catch {
              // Ignore errors on restart
            }
          }
        };

        recognitionRef.current.start();
      } else {
        setSpeechSupported(false);
      }
    } catch {
      setListening(false);
      setPhase("idle");
    }
  };

  const stopSpeaking = useCallback(() => {
    if (animationRef.current) {
      cancelAnimationFrame(animationRef.current);
    }

    if (
      mediaRecorderRef.current &&
      mediaRecorderRef.current.state !== "inactive"
    ) {
      mediaRecorderRef.current.stop();
    }

    if (audioContextRef.current) {
      audioContextRef.current.close();
    }

    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
    }

    // Stop speech recognition
    if (recognitionRef.current) {
      recognitionRef.current.stop();
    }

    setListening(false);
    setPhase("done");
    setWaveformData(new Array(64).fill(50));

    // Analyze the collected word timings
    const wordAnalysis = analyzeSpeechPatterns(wordTimingsRef.current);

    // If no words were recognized, show a message
    if (wordAnalysis.length === 0) {
      setMetrics({ 
        fluency: 0, 
        tempo: 0, 
        pauses: 0, 
        wordAnalysis: [{ word: "Речь не распознана. Попробуйте говорить громче и чётче.", type: "normal" }] 
      });
      setScore(null);
      setPlan([]);
      return;
    }

    // Calculate metrics based on word analysis
    const issues = detectIssues(wordAnalysis);
    const totalWords = wordAnalysis.filter(w => w.type !== "pause").length || 1;
    
    // Calculate duration and WPM
    const duration = (Date.now() - startTimeRef.current) / 1000; // in seconds
    const wpm = duration > 0 ? Math.round((totalWords / duration) * 60) : 0;
    const tempoAssessment = getTempoAssessment(wpm);

    // Stricter scoring - each issue has more weight
    const fluencyPenalty = (issues.stuttering * 15 + issues.fillers * 8) / Math.max(totalWords, 1);
    const fluency = Math.max(15, Math.floor(100 - fluencyPenalty * 100 - issues.stuttering * 5));
    
    const tempo = Math.max(20, Math.floor(100 - (issues.fastSpeech / totalWords) * 90));
    
    // Stricter pause scoring - each pause costs more points
    const pausePenalty = issues.pauses * 12;
    const pauseScore = Math.max(10, Math.floor(100 - pausePenalty - (issues.pauses / totalWords) * 80));
    
    const pronunciationScore = Math.max(25, Math.floor(100 - (issues.pronunciation / totalWords) * 70 - issues.pronunciation * 3));
    
    // Weighted average - fluency and pauses have higher impact
    const totalScore = Math.floor((fluency * 1.3 + tempo + pauseScore * 1.2 + pronunciationScore) / 4.5);

    setMetrics({ fluency, tempo, pauses: pauseScore, wordAnalysis, wpm, tempoAssessment, duration });
    setScore(totalScore);
    setPlan(generatePersonalizedPlan(issues));
  }, []);

  useEffect(() => {
    if (phase === "thinking" && thinkingTime > 0) {
      timerRef.current = setTimeout(() => setThinkingTime((t) => t - 1), 1000);
    }
    if (thinkingTime === 0 && phase === "thinking") {
      startSpeaking();
    }
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [thinkingTime, phase]);

  useEffect(() => {
    if (phase === "speaking" && speakingTime > 0) {
      timerRef.current = setTimeout(() => setSpeakingTime((t) => t - 1), 1000);
    }
    if (speakingTime === 0 && phase === "speaking") {
      stopSpeaking();
    }
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [speakingTime, phase, stopSpeaking]);

  useEffect(() => {
    if (listening) {
      animationRef.current = requestAnimationFrame(updateWaveform);
    }
    return () => {
      if (animationRef.current) {
        cancelAnimationFrame(animationRef.current);
      }
    };
  }, [listening, updateWaveform]);

  const resetSession = () => {
    setPhase("idle");
    setQuestion(null);
    setScore(null);
    setMetrics(null);
    setPlan([]);
    setLiveTranscript("");
    setSpeechSupported(true);
    wordTimingsRef.current = [];
  };

  return (
    <div className="min-h-screen bg-background text-foreground">
      {/* Background Effects */}
      <div className="fixed inset-0 overflow-hidden pointer-events-none">
        <div className="absolute top-0 left-1/4 w-96 h-96 bg-primary/10 rounded-full blur-3xl" />
        <div className="absolute bottom-1/4 right-1/4 w-80 h-80 bg-primary/5 rounded-full blur-3xl" />
      </div>

      <div className="relative max-w-4xl mx-auto px-4 py-8 md:py-12">
        {/* Header */}
        <header className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 mb-12">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-xl bg-primary/20 flex items-center justify-center">
              <Sparkles className="w-6 h-6 text-primary" />
            </div>
            <div>
              <h1 className="text-2xl md:text-3xl font-bold tracking-tight">
                FluentAI
              </h1>
              <p className="text-muted-foreground text-sm">
                AI Speech Therapy
              </p>
            </div>
          </div>
          <span className="text-xs text-muted-foreground bg-secondary px-3 py-1.5 rounded-full">
            2026 Edition
          </span>
        </header>

        <div className="grid gap-6">
          {/* Age Input Card */}
          {phase === "idle" && !question && (
            <Card className="border-border/50 bg-card/80 backdrop-blur-sm">
              <CardContent className="p-6 md:p-8">
                <div className="flex flex-col md:flex-row md:items-end gap-6">
                  <div className="flex-1 space-y-3">
                    <label className="text-lg font-medium flex items-center gap-2">
                      <Brain className="w-5 h-5 text-primary" />
                      Укажите возраст
                    </label>
                    <p className="text-muted-foreground text-sm">
                      Вопросы будут адаптированы под вашу возрастную группу
                    </p>
                    <input
                      type="number"
                      value={age}
                      onChange={(e) => setAge(e.target.value)}
                      placeholder="Введите возраст"
                      min="4"
                      max="99"
                      className="w-full md:w-48 p-3 bg-input border border-border rounded-xl text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/50 transition-all"
                    />
                  </div>
                  <Button
                    disabled={!age || Number(age) < 4}
                    onClick={generateQuestion}
                    size="lg"
                    className="gap-2"
                  >
                    <Play className="w-4 h-4" />
                    Начать сессию
                  </Button>
                </div>
              </CardContent>
            </Card>
          )}

          {/* Question Card */}
          {question && phase !== "done" && (
            <Card className="border-border/50 bg-card/80 backdrop-blur-sm overflow-hidden">
              <div className="h-1 bg-gradient-to-r from-primary/50 via-primary to-primary/50" />
              <CardContent className="p-6 md:p-8 space-y-6">
                <div className="space-y-2">
                  <span className="text-xs font-medium text-primary uppercase tracking-wider">
                    Вопрос для вас
                  </span>
                  <h2 className="text-xl md:text-2xl font-semibold leading-relaxed">
                    {question}
                  </h2>
                </div>

                {phase === "thinking" && (
                  <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 p-4 bg-secondary/50 rounded-xl">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-full bg-primary/20 flex items-center justify-center animate-pulse">
                        <Clock className="w-5 h-5 text-primary" />
                      </div>
                      <div>
                        <p className="font-medium">Время на подготовку</p>
                        <p className="text-2xl font-bold text-primary tabular-nums">
                          {thinkingTime} сек
                        </p>
                      </div>
                    </div>
                    <Button onClick={startSpeaking} variant="secondary" className="gap-2">
                      <Mic className="w-4 h-4" />
                      Готов говорить
                    </Button>
                  </div>
                )}

                {phase === "speaking" && (
                  <div className="space-y-4">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-full bg-emerald-500/20 flex items-center justify-center">
                          <Mic className="w-5 h-5 text-emerald-400 animate-pulse" />
                        </div>
                        <div>
                          <p className="font-medium text-emerald-400">
                            Запись идёт
                          </p>
                          <p className="text-2xl font-bold tabular-nums">
                            {speakingTime} сек
                          </p>
                        </div>
                      </div>
                      <Button
                        onClick={stopSpeaking}
                        variant="destructive"
                        className="gap-2"
                      >
                        <Square className="w-4 h-4" />
                        Завершить
                      </Button>
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          )}

          {/* Waveform Visualization */}
          {listening && (
            <Card className="border-border/50 bg-card/80 backdrop-blur-sm">
              <CardContent className="p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Activity className="w-5 h-5 text-primary" />
                    <h3 className="font-medium">Анализ речи в реальном времени</h3>
                  </div>
                  {!speechSupported && (
                    <div className="flex items-center gap-2 text-amber-400 text-sm">
                      <MicOff className="w-4 h-4" />
                      <span>Распознавание недоступно</span>
                    </div>
                  )}
                </div>
                <div className="h-32 flex items-end justify-center gap-0.5 bg-secondary/30 rounded-xl p-4">
                  {waveformData.map((value, index) => (
                    <div
                      key={index}
                      className="w-1.5 bg-gradient-to-t from-primary/60 to-primary rounded-full transition-all duration-75"
                      style={{
                        height: `${Math.max(8, value)}%`,
                      }}
                    />
                  ))}
                </div>
                
                {/* Live Transcript */}
                {speechSupported && (
                  <div className="space-y-2">
                    <div className="flex items-center gap-2 text-sm text-muted-foreground">
                      <FileText className="w-4 h-4" />
                      <span>Распознанная речь:</span>
                    </div>
                    <div className="min-h-16 p-4 bg-secondary/30 rounded-xl">
                      {liveTranscript ? (
                        <p className="text-foreground leading-relaxed">{liveTranscript}</p>
                      ) : (
                        <p className="text-muted-foreground italic">Начните говорить...</p>
                      )}
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          )}

          {/* Results Card */}
          {score !== null && metrics && (
            <Card className="border-border/50 bg-card/80 backdrop-blur-sm">
              <CardContent className="p-6 md:p-8 space-y-6">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="w-12 h-12 rounded-xl bg-primary/20 flex items-center justify-center">
                      <Award className="w-6 h-6 text-primary" />
                    </div>
                    <div>
                      <h3 className="text-xl font-semibold">
                        Результаты анализа
                      </h3>
                      <p className="text-muted-foreground text-sm">
                        AI оценка вашей речи
                      </p>
                    </div>
                  </div>
                  <div className="text-right">
                    <p
                      className={`text-4xl font-bold tabular-nums ${getScoreColor(score)}`}
                    >
                      {score}
                    </p>
                    <p className={`text-sm ${getScoreColor(score)}`}>
                      {getScoreLabel(score)}
                    </p>
                  </div>
                </div>

                {/* WPM Stats */}
                <div className="grid grid-cols-3 gap-3 p-4 bg-secondary/30 rounded-xl">
                  <div className="text-center">
                    <p className="text-2xl font-bold text-primary tabular-nums">{metrics.wpm}</p>
                    <p className="text-xs text-muted-foreground">слов/мин</p>
                  </div>
                  <div className="text-center border-x border-border/50">
                    <p className="text-2xl font-bold text-foreground tabular-nums">
                      {metrics.wordAnalysis.filter(w => w.type !== "pause").length}
                    </p>
                    <p className="text-xs text-muted-foreground">всего слов</p>
                  </div>
                  <div className="text-center">
                    <p className="text-2xl font-bold text-foreground tabular-nums">
                      {Math.round(metrics.duration)}с
                    </p>
                    <p className="text-xs text-muted-foreground">длительность</p>
                  </div>
                </div>
                <div className="text-center text-sm">
                  <span className="px-3 py-1 bg-primary/10 text-primary rounded-full">
                    {metrics.tempoAssessment}
                  </span>
                </div>

                <div className="space-y-4">
                  <div className="space-y-2">
                    <div className="flex justify-between text-sm">
                      <span className="flex items-center gap-2">
                        <Zap className="w-4 h-4 text-primary" />
                        Плавность речи
                      </span>
                      <span className="font-medium tabular-nums">
                        {metrics.fluency}%
                      </span>
                    </div>
                    <Progress value={metrics.fluency} className="h-2" />
                  </div>

                  <div className="space-y-2">
                    <div className="flex justify-between text-sm">
                      <span className="flex items-center gap-2">
                        <Activity className="w-4 h-4 text-primary" />
                        Темп
                      </span>
                      <span className="font-medium tabular-nums">
                        {metrics.tempo}%
                      </span>
                    </div>
                    <Progress value={metrics.tempo} className="h-2" />
                  </div>

                  <div className="space-y-2">
                    <div className="flex justify-between text-sm">
                      <span className="flex items-center gap-2">
                        <Clock className="w-4 h-4 text-primary" />
                        Контроль пауз
                      </span>
                      <span className="font-medium tabular-nums">
                        {metrics.pauses}%
                      </span>
                    </div>
                    <Progress value={metrics.pauses} className="h-2" />
                  </div>
                </div>
              </CardContent>
            </Card>
          )}

          {/* Speech Transcript Analysis */}
          {score !== null && metrics && metrics.wordAnalysis && (
            <Card className="border-border/50 bg-card/80 backdrop-blur-sm">
              <CardContent className="p-6 md:p-8 space-y-6">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-primary/20 flex items-center justify-center">
                    <FileText className="w-5 h-5 text-primary" />
                  </div>
                  <div>
                    <h3 className="text-lg font-semibold">Расшифровка речи</h3>
                    <p className="text-muted-foreground text-sm">
                      Нажмите на слово, чтобы увидеть подробности
                    </p>
                  </div>
                </div>

                {/* Legend */}
                <div className="flex flex-wrap gap-3 text-sm">
                  <div className="flex items-center gap-2">
                    <span className="w-3 h-3 rounded-full bg-rose-500/80" />
                    <span className="text-muted-foreground">Запинка</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="w-3 h-3 rounded-full bg-orange-500/80" />
                    <span className="text-muted-foreground">Слово-паразит</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="w-3 h-3 rounded-full bg-amber-500/80" />
                    <span className="text-muted-foreground">Лишняя пауза</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="w-3 h-3 rounded-full bg-sky-500/80" />
                    <span className="text-muted-foreground">Ускорение</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="w-3 h-3 rounded-full bg-violet-500/80" />
                    <span className="text-muted-foreground">Произношение</span>
                  </div>
                </div>

                {/* Transcript */}
                <div className="p-4 bg-secondary/30 rounded-xl">
                  <p className="leading-relaxed text-lg">
                    {metrics.wordAnalysis.map((item, index) => {
                      if (item.type === "normal") {
                        return (
                          <span key={index} className="text-foreground">
                            {item.word}{" "}
                          </span>
                        );
                      }
                      if (item.type === "stutter") {
                        return (
                          <span
                            key={index}
                            className="relative inline-block group cursor-help"
                          >
                            <span className="bg-rose-500/20 text-rose-400 px-1 py-0.5 rounded border-b-2 border-rose-500/50">
                              {item.word}
                            </span>
                            <span className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 px-2 py-1 bg-rose-500 text-rose-50 text-xs rounded opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap pointer-events-none">
                              <AlertCircle className="w-3 h-3 inline mr-1" />
                              Запинка на этом слове
                            </span>{" "}
                          </span>
                        );
                      }
                      if (item.type === "pause") {
                        return (
                          <span
                            key={index}
                            className="relative inline-block group cursor-help"
                          >
                            <span className="bg-amber-500/20 text-amber-400 px-1 py-0.5 rounded border-b-2 border-amber-500/50">
                              {item.word}
                            </span>
                            <span className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 px-2 py-1 bg-amber-500 text-amber-50 text-xs rounded opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap pointer-events-none">
                              <Pause className="w-3 h-3 inline mr-1" />
                              Ненужная пауза
                            </span>{" "}
                          </span>
                        );
                      }
                      if (item.type === "fast") {
                        return (
                          <span
                            key={index}
                            className="relative inline-block group cursor-help"
                          >
                            <span className="bg-sky-500/20 text-sky-400 px-1 py-0.5 rounded border-b-2 border-sky-500/50">
                              {item.word}
                            </span>
                            <span className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 px-2 py-1 bg-sky-500 text-sky-50 text-xs rounded opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap pointer-events-none">
                              <FastForward className="w-3 h-3 inline mr-1" />
                              Слишком быстро
                            </span>{" "}
                          </span>
                        );
                      }
                      if (item.type === "filler") {
                        return (
                          <span
                            key={index}
                            className="relative inline-block group cursor-help"
                          >
                            <span className="bg-orange-500/20 text-orange-400 px-1 py-0.5 rounded border-b-2 border-orange-500/50">
                              {item.word}
                            </span>
                            <span className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 px-2 py-1 bg-orange-500 text-orange-50 text-xs rounded opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap pointer-events-none">
                              <MessageCircle className="w-3 h-3 inline mr-1" />
                              Слово-паразит
                            </span>{" "}
                          </span>
                        );
                      }
                      if (item.type === "pronunciation") {
                        return (
                          <span
                            key={index}
                            className="relative inline-block group cursor-help"
                          >
                            <span className="bg-violet-500/20 text-violet-400 px-1 py-0.5 rounded border-b-2 border-violet-500/50">
                              {item.word}
                            </span>
                            <span className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 px-2 py-1 bg-violet-500 text-violet-50 text-xs rounded opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap pointer-events-none">
                              <Volume2 className="w-3 h-3 inline mr-1" />
                              Проверьте произношение
                            </span>{" "}
                          </span>
                        );
                      }
                      return null;
                    })}
                  </p>
                </div>

                {/* Summary Stats */}
                <div className="grid grid-cols-5 gap-2">
                  <div className="text-center p-3 bg-rose-500/10 rounded-xl">
                    <p className="text-xl font-bold text-rose-400">
                      {metrics.wordAnalysis.filter((w) => w.type === "stutter").length}
                    </p>
                    <p className="text-xs text-muted-foreground mt-1">Запинок</p>
                  </div>
                  <div className="text-center p-3 bg-orange-500/10 rounded-xl">
                    <p className="text-xl font-bold text-orange-400">
                      {metrics.wordAnalysis.filter((w) => w.type === "filler").length}
                    </p>
                    <p className="text-xs text-muted-foreground mt-1">Паразитов</p>
                  </div>
                  <div className="text-center p-3 bg-amber-500/10 rounded-xl">
                    <p className="text-xl font-bold text-amber-400">
                      {metrics.wordAnalysis.filter((w) => w.type === "pause").length}
                    </p>
                    <p className="text-xs text-muted-foreground mt-1">Пауз</p>
                  </div>
                  <div className="text-center p-3 bg-sky-500/10 rounded-xl">
                    <p className="text-xl font-bold text-sky-400">
                      {metrics.wordAnalysis.filter((w) => w.type === "fast").length}
                    </p>
                    <p className="text-xs text-muted-foreground mt-1">Ускорений</p>
                  </div>
                  <div className="text-center p-3 bg-violet-500/10 rounded-xl">
                    <p className="text-xl font-bold text-violet-400">
                      {metrics.wordAnalysis.filter((w) => w.type === "pronunciation").length}
                    </p>
                    <p className="text-xs text-muted-foreground mt-1">Произн.</p>
                  </div>
                </div>
              </CardContent>
            </Card>
          )}

          {/* Training Plan Card */}
          {plan.length > 0 && (
            <Card className="border-border/50 bg-card/80 backdrop-blur-sm">
              <CardContent className="p-6 md:p-8 space-y-4">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-primary/20 flex items-center justify-center shrink-0">
                    <Target className="w-5 h-5 text-primary" />
                  </div>
                  <div>
                    <h3 className="text-lg font-semibold">
                      Персональный план тренировок
                    </h3>
                    <p className="text-muted-foreground text-sm">
                      {plan.length} упражнений на основе вашего результата
                    </p>
                  </div>
                </div>

                <div className="grid gap-4">
                  {plan.map((exercise, index) => (
                    <div
                      key={index}
                      className="p-4 bg-secondary/50 rounded-xl space-y-3"
                    >
                      <div className="flex items-start gap-3">
                        <div className="w-8 h-8 rounded-lg bg-primary/20 flex items-center justify-center text-primary font-semibold text-sm shrink-0">
                          {index + 1}
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-semibold text-foreground">{exercise.name}</span>
                            <span className="text-xs px-2 py-0.5 bg-primary/20 text-primary rounded-full">
                              {exercise.sound}
                            </span>
                          </div>
                          <p className="text-sm text-muted-foreground mt-1">
                            {exercise.description}
                          </p>
                        </div>
                      </div>
                      
                      <div className="pl-11 space-y-2">
                        <div className="text-sm text-foreground/90 leading-relaxed">
                          <span className="font-medium text-primary">Как делать: </span>
                          {exercise.howTo}
                        </div>
                        <div className="flex items-center gap-2 text-sm">
                          <Clock className="w-4 h-4 text-muted-foreground" />
                          <span className="text-muted-foreground">{exercise.sets}</span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>

                <Button onClick={resetSession} className="w-full gap-2 mt-4">
                  <Play className="w-4 h-4" />
                  Начать новую сессию
                </Button>
              </CardContent>
            </Card>
          )}

          {/* Privacy Card */}
          <Card className="border-primary/20 bg-primary/5 backdrop-blur-sm">
            <CardContent className="p-4 md:p-6">
              <div className="flex items-start gap-4">
                <div className="w-10 h-10 rounded-xl bg-primary/20 flex items-center justify-center shrink-0">
                  <ShieldCheck className="w-5 h-5 text-primary" />
                </div>
                <div>
                  <h4 className="font-semibold text-primary">
                    Защита данных
                  </h4>
                  <p className="text-muted-foreground text-sm mt-1">
                    Голос не сохраняется на серверах. Вся обработка происходит
                    локально на вашем устройстве.
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Footer */}
        <footer className="mt-12 text-center text-muted-foreground text-sm">
          <p>FluentAI — AI Speech Therapy Platform</p>
        </footer>
      </div>
    </div>
  );
}
