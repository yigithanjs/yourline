"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from "react";
import { usePathname, useRouter } from "next/navigation";
import { BookOpen, Check, ChevronDown, Lock, LockOpen, Star, Trophy } from "lucide-react";
import {
  TRAINING_PATH_LAUNCH_UNITS,
  type TrainingPathLesson,
  type TrainingPathLessonStatus,
  type TrainingPathUnit,
} from "@/lib/training-path-lessons";
import {
  readTrainingPathProgress,
  type TrainingPathProgress,
} from "@/lib/training-path-progress";
import {
  closeUnlockedAudioContext,
  getUnlockedAudioContext,
  startAudioUnlockTracking,
} from "@/lib/audio-unlock";
import {
  defaultMasteryPathConnectorStyle,
  type MasteryPathConnectorStyle,
} from "@/lib/mastery-path-display";
import { DASHBOARD_TRAINING_DATA_REFRESH_EVENT } from "@/lib/dashboard-data-events";
import { emitNavigationLoadingStart } from "@/lib/navigation-loading-event";
import { useDashboardTrainingData } from "@/components/dashboard/training-data-provider";
import { useUiLocale } from "@/components/ui-locale-provider";
import type { UiLocale } from "@/lib/ui-locale";

type ResolvedLesson = TrainingPathLesson & {
  status: TrainingPathLessonStatus;
  stars: 0 | 1 | 2 | 3;
};

type ResolvedUnit = Omit<TrainingPathUnit, "lessons"> & {
  lessons: ResolvedLesson[];
  completedCount: number;
  unlocked: boolean;
  completed: boolean;
};

type UnlockTimerEntry = {
  scroll: number;
  toNode: number;
  toJustUnlocked: number;
  finish: number;
};

type LessonStatusSnapshot = {
  version: 1;
  lessonStatuses: Record<string, TrainingPathLessonStatus>;
  unitCompletion: Record<string, boolean>;
  unitUnlocked: Record<string, boolean>;
};

type UnitPathCopy = {
  passRequirements: string;
  expandUnitDetails: string;
  collapseUnitDetails: string;
  passThresholdHint: string;
  start: string;
  lessonsLabel: string;
  statusCompleted: string;
  statusInProgress: string;
  statusUnlocked: string;
  statusLocked: string;
  comingSoonUnits: string;
  comingSoon: string;
  jumpToCurrentLesson: string;
  devUnlockOn: string;
  devUnlockOff: string;
};

const CONNECTOR_DURATION_MS = 1600;
const NODE_SHAKE_DURATION_MS = 350;
const NODE_FLASH_DURATION_MS = 450;
const TOTAL_UNLOCK_DURATION_MS =
  CONNECTOR_DURATION_MS + NODE_SHAKE_DURATION_MS + NODE_FLASH_DURATION_MS;
const VIEWPORT_SAFE_MARGIN = 96;
const DEFAULT_JUMP_BUTTON_BOTTOM_OFFSET = 24;
const HOW_IT_WORKS_LAYOUT_CHANGE_EVENT = "dashboard:how-it-works-layout-change";
const DASHBOARD_SCROLL_POSITION_KEY = "yourline.dashboard.training-path.scrollY.v1";
const DASHBOARD_LESSON_STATUS_SNAPSHOT_KEY = "yourline.dashboard.training-path.lesson-statuses.v1";
const DEV_UNLOCK_ALL_LESSONS_KEY = "yourline.dev.unlock-all-lessons.v1";
const ENABLE_DASHBOARD_SCROLL_DEBUG = false;

const TURKISH_UNIT_STORY_BY_ID: Partial<Record<string, string>> = {
  "origins-of-modern-chess":
    "Modern satrancin kokenlerine don. Bu unite kronolojik bir yol izler: once Greco'nun Avrupa'ya yayilan taktik manuskriptleri, sonra Philidor'un yapi ve piyon oyunu anlayisi. Bu cizgi, bugun bildigimiz karar verme temelini atti.",
  "romantic-era":
    "Büyük bir savurganligin oldugu 19. yüzyila hos geldiniz; satranç bir centilmen düellosudur ve savunma akla en son gelen seydir. Romantik Dönem’de sahlar merkeze sürüklenir, taslar gözünü kirpmadan feda edilir ve tek hedef güzel bir mat yapmaktir. Dumanli bir Londra kafesinde 1851’de oturdugunuzu hayal edin. Küçük bir avantaji ezerek kazanmak için degil, san ve söhret için oynarsiniz. Bu bölüm saldiri sezginizi, kaotik konumlarda sogukkanliliginizi ve her sey sallanirken parlak mat aglarini bulabilme yeteneginizi sinayacak.",
  "scientific-era":
    "Steinitz satranci titiz bir bilime dönüstürerek erkenden yapilan saldirilarin saglam savunmaya karsi basarisiz oldugunu kanitladi. Bu modern satranç stratejisinin dogusudur. Asilsiz fedalarin günleri geride kaldi. Bunun yerine kirilmaz piyon yapilari kurmayi, rakibinizin taslarini yavas yavas kisitlamayi ve baski altinda çatlayana kadar küçük üstünlükler biriktirmeyi ögreneceksiniz. Konumsal ustaligin safagina hos geldiniz.",
  "hypermodern-era":
    "Klasik satranç kurallari tas gibi sabit görünürken, bir grup satranç asi her seyi tersine çevirdi. Neden piyonlarinizi ortada savunmasiz birakasiniz ki, taslarinizla uzaktan kontrol edebilecekken? Hiper-modern Dönemde rakibinizi kocaman bir piyon merkezi kurmaya davet etmeyi ve sonra onu kanatlardan parçalamayi ögreneceksiniz. Bu tarz provokasyon, esneklik ve gerilim üzerine kurulu. Kurallari egmeye hazirlanin.",
  "the-modern-era":
    "Satranç evrim geçirdi. Romantiklerin vahsi saldirilari, Bilimcilerin kati kurallari ve Hiper-modernlerin esnek hileleri tek bir yüksek standartta birlesti: Evrensel Oyun. Modern Dönem her seyi yapabilmekle ilgilidir. Artik sadece iyi bir saldirgan ya da iyi bir savunmaci olamazsiniz. Burada savas sonrasi dünya sampiyonlarinin zihinlerine gireceksiniz. Bu oyuncular tastan kan çikardi, acimasizca hazirlandi ve rakiplerini ezici bir bütünlükle yok etti.",
  "legendary-tournaments":
    "Satrancin en görkemli sahnelerine hos geldiniz. Isiklar göz kamastiricidir, ödül havuzu devasa ve karsilastiginiz her rakip süper büyükustadir. Burasi alistirma satrancinin acimasizca sinandigi yerdir. Linares’in kapali kapilar ardindaki siddetinden Tata Steel ve Norway Chess’in modern seyir sölenlerine kadar, turnuva zaferini belirleyen kritik anlarin içine düseceksiniz. Sinirlerinizi sinama ve turnuva baskisi altinda hesap yapma zamani.",
  "world-championship-battles":
    "Her sey buna bagli. Aylarca süren yogun açilis hazirligi, yorucu psikolojik savas ve bogucu gerilim. Dünya Satranç Sampiyonasi nihai sinavdir. Taç için savasirken tek bir hataya bile yer yok. Bu bölüm sizi tarihin en ünlü unvan maçlarinin kritik orta oyunlarina yerlestiriyor. Sinirlerinizi kontrol etmeniz, riski kusursuzca yönetmeniz ve an geldiginde vurmaniz gerekecek. Taci alabilecek misiniz?",
  "facing-the-champion":
    "Bir dünya sampiyonunun karsisinda oturmak nasil bir duygu? Korkutucu. En ufak bir hataniz cezalandirilir, baski sürekli hissedilir ve hayatta kalmak imkânsiz görünür. Bu birimde kahraman siz degilsiniz. Siz eziksiniz. Bakis açinizi degistirecek ve sampiyonlara karsi oynayacaksiniz. Savunma dayanikliliginin hayati sanatini ögreneceksiniz: Fischer’in hassasiyetini savusturmak, Tal’in saldirilarindan sag çikmak ve Karpov’un bogucu kavrayisindan kurtulmak. En çok ihtiyaç duydugunuzda savunma kaynaklarini bulun.",
  "engine-battles":
    "Insan sezgisini unutun. Psikolojik savasi unutun. Motorlar dünyasinda tek önemli olan sey mutlak, acimasiz nesnel gerçektir. Stockfish, AlphaZero ve Leela oyunu sandigimiz kadar iyi anlamadigimizi bize gösterdi. Uzun vadeli inisiyatif için piyonlar feda ediyor, kanat piyonlarini korkusuzca sürüyor ve uzaylivari bir hassasiyetle savunuyorlar. Silikon canavarlardan ögrenin ve hesaplama yeteneginizi makine hassasiyetine yükseltin.",
  "from-opening-to-battle":
    "Açilis hamlelerini ezberlemek sizi ancak bir yere kadar götürür. Asil oyun açilis bittiginde, piyon yapiniza bakip “Simdi ne yapmaliyim?” dediginiz anda baslar. Bu ünite açilis teorisiyle orta oyun icrasi arasindaki boslugu doldurur. Fransiz Savunmasi’nin gerginligi, Sicilya’nin jilet gibi keskin saldirilari veya Ruy Lopez’in yavas manevralariyla ugrasirken kontrolü ele geçirmek için tipik planlari ve piyon kirilmalarini ögreneceksiniz.",
  "unique-chess-minds":
    "Ölümsüz bir miras birakmak için Dünya Sampiyonu olmaniz gerekmez. Bazi oyuncular yalnizca zihinsel özgünlükleriyle oyunu anlama biçimimizi degistirdiler. Akiba Rubinstein’in kusursuz oyunsonu ustaligindan, Levon Aronian’in neseli kaosuna, Viktor Korchnoi’nun hirçin ve parlak savunmasina kadar bu ustalar tamamen özgün kimlikler yarattilar. Onlarin uçlarda gezinen oyun tarzlarina adim atarak kendi yaratici ufuklarinizi çok genisleteceksiniz.",
  "endgames-from-real-battles":
    "Oyunsonlari yalnizca tablo veritabanlari ve kusursuz matematikten ibaret degildir. Kaybedilmis bir konumda beraberligi nasil kurtaracaginizi veya berabere bir konumdan nasil galibiyet çikaracaginizi ögrenin.",
  "pawn-storms":
    "Sahlar karsi taraflara rok yapmisken bu tam anlamiyla bir ölüm yarisi haline gelir. Piyonlarinizi ne zaman sürmeniz ve merkezi ne zaman açmaniz gerektigini tam olarak ögrenin.",
  "opposite-side-castling":
    "Satrançtaki en heyecan verici oyunlar. Her iki tarafin da taslari düsman sahinin üzerine firlattigi pozisyonlara dalin. Hesaplama ve hiz tek dostunuz olacak.",
  "calculation-heavy-games":
    "Sezgilerle oynamayi birakin. Beyninizi derin, zorlayici varyantlari dogru sekilde hesaplamaya ve hamlenizi yapmadan önce rakibinizin savunma kaynaklarini öngörmeye egitin.",
  prophylaxis:
    "Rakibiniz ne yapmaya çalisiyor? Proflaksi ustalari her hamlede bu soruyu sorar, her türlü karsi oyunu daha baslamadan engelleyerek rakiplerini yavas yavas bogar.",
  "conversion-technique":
    "Bir piyon öndesiniz. Peki simdi? Satrançta en zor sey kazanilmis bir oyunu kazanmaktir. Tas degiserek ve rakibin tüm umutlarini yok ederek bu kuru, teknik süreci ustaca ögrenin.",
  "initiative-vs-material":
    "Bazen güçlü bir saldiri, kösede duran bir kaleden daha degerlidir. Aktif taslariniza güvenmeyi ve ham materyal degerinin ötesinde dinamik telafiyi degerlendirmeyi ögrenin.",
  "time-trouble-decisions":
    "Saatte 30 saniyeniz kaldi. Dagilip gidecek misiniz yoksa kritik savunmayi bulabilecek misiniz? Zaman neredeyse bittiginde saglam, pratik kararlar vermeyi pratige dökün.",
  "positional-sacrifices":
    "Fedalar her zaman mat yapmakla ilgili degildir. Sadece bir piyon yapisini düzeltmek veya sonsuza dek baskin bir kareyi ele geçirmek için kalite fedasi yapmanin derin güzelligini kesfedin.",
};

const UNIT_PATH_COPY: Record<UiLocale, UnitPathCopy> = {
  en: {
    passRequirements: "Pass Requirements",
    expandUnitDetails: "Expand unit details",
    collapseUnitDetails: "Collapse unit details",
    passThresholdHint: "Get at least 60% avg accuracy to pass this block.",
    start: "Start",
    lessonsLabel: "lessons",
    statusCompleted: "Completed",
    statusInProgress: "In Progress",
    statusUnlocked: "Unlocked",
    statusLocked: "Locked",
    comingSoonUnits: "Coming Soon Units",
    comingSoon: "Coming Soon",
    jumpToCurrentLesson: "Jump to current lesson",
    devUnlockOn: "Dev: Unlock All Lessons ON",
    devUnlockOff: "Dev: Unlock All Lessons OFF",
  },
  tr: {
    passRequirements: "Gecis Kosullari",
    expandUnitDetails: "Unite detaylarini ac",
    collapseUnitDetails: "Unite detaylarini kapat",
    passThresholdHint: "Bu blogu gecmek icin en az %60 ortalama dogruluk elde et.",
    start: "Basla",
    lessonsLabel: "ders",
    statusCompleted: "Tamamlandi",
    statusInProgress: "Devam Ediyor",
    statusUnlocked: "Acik",
    statusLocked: "Kilitli",
    comingSoonUnits: "Yakinda Gelecek Uniteler",
    comingSoon: "Yakinda",
    jumpToCurrentLesson: "Mevcut derse git",
    devUnlockOn: "Gelistirici: Tum Dersler ACIK",
    devUnlockOff: "Gelistirici: Tum Dersler KAPALI",
  },
  fr: {
    passRequirements: "Conditions de Reussite",
    expandUnitDetails: "Afficher les details de l'unite",
    collapseUnitDetails: "Masquer les details de l'unite",
    passThresholdHint: "Obtenez au moins 60 % de precision moyenne pour valider ce bloc.",
    start: "Commencer",
    lessonsLabel: "lecons",
    statusCompleted: "Termine",
    statusInProgress: "En Cours",
    statusUnlocked: "Debloque",
    statusLocked: "Verrouille",
    comingSoonUnits: "Unites Bientot Disponibles",
    comingSoon: "Bientot",
    jumpToCurrentLesson: "Aller a la lecon actuelle",
    devUnlockOn: "Dev : Tous les cours DEVERROUILLES",
    devUnlockOff: "Dev : Tous les cours VERROUILLES",
  },
  hi: {
    passRequirements: "Pass karne ki sharten",
    expandUnitDetails: "Unit details kholen",
    collapseUnitDetails: "Unit details band karen",
    passThresholdHint: "Is block ko pass karne ke liye kam se kam 60% average accuracy hasil karein.",
    start: "Shuru karein",
    lessonsLabel: "path",
    statusCompleted: "Purn",
    statusInProgress: "Jari",
    statusUnlocked: "Unlock",
    statusLocked: "Lock",
    comingSoonUnits: "Jald aane wali units",
    comingSoon: "Jald",
    jumpToCurrentLesson: "Maujuda path par jaen",
    devUnlockOn: "Dev: sabhi path ON",
    devUnlockOff: "Dev: sabhi path OFF",
  },
};

const UNIT_TITLE_TRANSLATIONS: Record<Exclude<UiLocale, "en">, Partial<Record<string, string>>> = {
  tr: {
    "origins-of-modern-chess": "Modern Satrancin Kokenleri",
    "romantic-era": "Romantik Cag",
    "scientific-era": "Bilimsel Cag",
    "hypermodern-era": "Hipermodern Cag",
    "the-modern-era": "Modern Cag",
    "facing-the-champion": "Sampiyona Karsi",
    "legendary-tournaments": "Efsane Turnuvalar",
    "world-championship-battles": "Dunya Sampiyonlugu Savasi",
    "engine-battles": "Motor Savasi",
    "from-opening-to-battle": "Acilistan Savasa",
    "unique-chess-minds": "Ozgun Satranc Zihinleri",
    "endgames-from-real-battles": "Gercek Maclardan Oyunsonlari",
    "pawn-storms": "Piyon Firtinalari",
    "opposite-side-castling": "Ters Kanat Roklar",
    "calculation-heavy-games": "Hesap Agir Oyunlar",
    prophylaxis: "Proflaksi",
    "conversion-technique": "Ceviri Teknigi",
    "initiative-vs-material": "Inisiyatif ve Materyal",
    "time-trouble-decisions": "Zaman Sikisiginda Kararlar",
    "positional-sacrifices": "Konumsal Fedalar",
  },
  fr: {
    "origins-of-modern-chess": "Origines des Echecs Modernes",
    "romantic-era": "Ere Romantique",
    "scientific-era": "Ere Scientifique",
    "hypermodern-era": "Ere Hypermoderne",
    "the-modern-era": "Ere Moderne",
    "facing-the-champion": "Face au Champion",
    "legendary-tournaments": "Tournois Legendaires",
    "world-championship-battles": "Batailles du Championnat du Monde",
    "engine-battles": "Duels d'Engines",
    "from-opening-to-battle": "De l'Ouverture au Combat",
    "unique-chess-minds": "Esprits Echecs Uniques",
    "endgames-from-real-battles": "Finales de Vraies Batailles",
    "pawn-storms": "Tempetes de Pions",
    "opposite-side-castling": "Roques Opposes",
    "calculation-heavy-games": "Parties Tres Calculatoires",
    prophylaxis: "Prophylaxie",
    "conversion-technique": "Technique de Conversion",
    "initiative-vs-material": "Initiative vs Materiel",
    "time-trouble-decisions": "Decisions en Zeitnot",
    "positional-sacrifices": "Sacrifices Positionnels",
  },
  hi: {
    "origins-of-modern-chess": "Modern Chess ki Shuruaat",
    "romantic-era": "Romantic Yug",
    "scientific-era": "Scientific Yug",
    "hypermodern-era": "Hypermodern Yug",
    "the-modern-era": "Modern Yug",
    "facing-the-champion": "Champion ke Khilaf",
    "legendary-tournaments": "Legendary Tournament",
    "world-championship-battles": "World Championship Ladaiyan",
    "engine-battles": "Engine Battles",
    "from-opening-to-battle": "Opening se Battle",
    "unique-chess-minds": "Unique Chess Minds",
    "endgames-from-real-battles": "Real Battles ke Endgames",
    "pawn-storms": "Pawn Storms",
    "opposite-side-castling": "Opposite Side Castling",
    "calculation-heavy-games": "Calculation Heavy Games",
    prophylaxis: "Prophylaxis",
    "conversion-technique": "Conversion Technique",
    "initiative-vs-material": "Initiative vs Material",
    "time-trouble-decisions": "Time Trouble Decisions",
    "positional-sacrifices": "Positional Sacrifices",
  },
};

function resolveLocalizedUnitTitle(unit: TrainingPathUnit | ResolvedUnit, locale: UiLocale): string {
  if (locale === "en") return unit.title;
  return UNIT_TITLE_TRANSLATIONS[locale][unit.id] ?? unit.title;
}

function resolveLocalizedUnitSubtitle(subtitle: string, locale: UiLocale): string {
  if (locale === "en") return subtitle;
  const launchMatch = subtitle.match(/^Launch Unit\s+(\d+)$/i);
  if (launchMatch?.[1]) {
    if (locale === "tr") return `Lans Unite ${launchMatch[1]}`;
    if (locale === "fr") return `Unite de lancement ${launchMatch[1]}`;
    return `Launch unit ${launchMatch[1]}`;
  }
  const soonMatch = subtitle.match(/^Coming Soon Unit\s+(\d+)$/i);
  if (soonMatch?.[1]) {
    if (locale === "tr") return `Yakinda Unite ${soonMatch[1]}`;
    if (locale === "fr") return `Unite bientot ${soonMatch[1]}`;
    return `Coming soon unit ${soonMatch[1]}`;
  }
  return subtitle;
}

function resolveLocalizedUnitDescription(
  unit: TrainingPathUnit | ResolvedUnit,
  locale: UiLocale,
): string {
  if (locale === "en") return unit.description;
  const localizedUnitTitle = resolveLocalizedUnitTitle(unit, locale);
  if (locale === "tr") {
    return `${localizedUnitTitle} temasinda secilmis konumlarda dogru plani bulup oyunu ilerlet.`;
  }
  if (locale === "fr") {
    return `Travaillez des positions du theme ${localizedUnitTitle} et trouvez le bon plan au bon moment.`;
  }
  return `${localizedUnitTitle} positions par practice karke sahi waqt par sahi plan chunein.`;
}

function resolveLocalizedUnitStory(unit: TrainingPathUnit | ResolvedUnit, locale: UiLocale): string[] {
  if (locale === "en") {
    const story = unit.details?.story?.trim();
    if (!story) return [];
    return story.split("\n\n");
  }
  const localizedUnitTitle = resolveLocalizedUnitTitle(unit, locale);
  if (locale === "tr") {
    const story = TURKISH_UNIT_STORY_BY_ID[unit.id];
    if (story) return [story];
    return [`${localizedUnitTitle} ünitesinde bu dönemin tipik orta oyun kararlarini çalisacaksin.`];
  }
  if (locale === "fr") {
    return [
      `Dans l'unite ${localizedUnitTitle}, vous allez travailler les decisions typiques du milieu de jeu.`,
      "L'objectif est de choisir le bon plan positionnel puis de calculer proprement les moments critiques.",
    ];
  }
  return [
    `${localizedUnitTitle} unit me aap is yug ke typical middlegame decisions par kaam karte hain.`,
    "Lakshya hai sahi strategic plan chunna aur critical moments par clean calculation karna.",
  ];
}

function resolveLocalizedLessonSummary(lesson: ResolvedLesson, locale: UiLocale): string {
  if (locale === "en") return lesson.summary;
  if (locale === "tr") {
    return `${lesson.title} oyunlarindan secilen konumlarda en iyi devami bul.`;
  }
  if (locale === "fr") {
    return `Trouvez la meilleure suite dans des positions selectionnees des parties de ${lesson.title}.`;
  }
  return `Find the best continuation in selected ${lesson.title} game positions.`;
}

function resolveUnits(progress: TrainingPathProgress): ResolvedUnit[] {
  const units: ResolvedUnit[] = [];
  let previousUnitCompleted = true;

  TRAINING_PATH_LAUNCH_UNITS.forEach((unit, unitIndex) => {
    const unlocked = unitIndex === 0 || previousUnitCompleted;
    const resolvedLessons: ResolvedLesson[] = [];

    unit.lessons.forEach((lesson, lessonIndex) => {
      const stored = progress.lessons[lesson.id];
      const stars = (stored?.bestStars ?? lesson.defaultStars ?? 0) as 0 | 1 | 2 | 3;
      const completed = lesson.defaultStatus === "completed" || stars > 0;

      let status: TrainingPathLessonStatus = "locked";
      if (completed) {
        status = "completed";
      } else if (unlocked) {
        if (lesson.defaultStatus === "available") {
          status = "available";
        } else if (lessonIndex === 0) {
          status = "available";
        } else {
          const previous = resolvedLessons[lessonIndex - 1];
          status = previous?.status === "completed" ? "available" : "locked";
        }
      }

      resolvedLessons.push({
        ...lesson,
        status,
        stars,
      });
    });

    const completedCount = resolvedLessons.filter((lesson) => lesson.status === "completed").length;
    const completed = completedCount === resolvedLessons.length;
    previousUnitCompleted = completed;

    units.push({
      ...unit,
      lessons: resolvedLessons,
      completedCount,
      unlocked,
      completed,
    });
  });

  return units;
}

function getNodePosition(index: number): { x: number; y: number } {
  const y = index * 120;
  const pattern = index % 4;
  if (pattern === 1) return { x: -100, y };
  if (pattern === 3) return { x: 100, y };
  return { x: 0, y };
}

function getConnectorGeometry(
  idx1: number,
  idx2: number,
  connectorStyle: MasteryPathConnectorStyle,
  lessonType1?: TrainingPathLesson["type"],
  lessonType2?: TrainingPathLesson["type"],
) {
  const pos1 = getNodePosition(idx1);
  const pos2 = getNodePosition(idx2);
  const centerX = 180;
  const nodeRadius1 = lessonType1 === "boss" ? 44 : 36;
  const nodeRadius2 = lessonType2 === "boss" ? 44 : 36;
  const dx = pos2.x - pos1.x;
  const dy = pos2.y - pos1.y;
  const angle = Math.atan2(dy, dx);

  const x1 = Math.round((centerX + pos1.x + Math.cos(angle) * nodeRadius1) * 10) / 10;
  const y1 = Math.round((pos1.y + nodeRadius1 + Math.sin(angle) * nodeRadius1) * 10) / 10;
  const x2 = Math.round((centerX + pos2.x - Math.cos(angle) * nodeRadius2) * 10) / 10;
  const y2 = Math.round((pos2.y + nodeRadius2 - Math.sin(angle) * nodeRadius2) * 10) / 10;
  const standardPath = `M ${x1} ${y1} L ${x2} ${y2}`;

  if (connectorStyle === "standard") {
    return { x1, y1, x2, y2, path: standardPath };
  }

  const dxCurve = x2 - x1;
  const dyCurve = y2 - y1;
  const controlOffsetY = Math.min(84, Math.max(34, Math.abs(dyCurve) * 0.22));
  const controlOffsetX = Math.min(44, Math.max(18, Math.abs(dxCurve) * 0.18));
  const c1x = x1 + dxCurve * 0.18 + (dxCurve === 0 ? controlOffsetX : 0);
  const c1y = y1 + controlOffsetY;
  const c2x = x2 - dxCurve * 0.18 - (dxCurve === 0 ? controlOffsetX : 0);
  const c2y = y2 - controlOffsetY;

  return {
    x1: Math.round((centerX + pos1.x + Math.cos(angle) * nodeRadius1) * 10) / 10,
    y1: Math.round((pos1.y + nodeRadius1 + Math.sin(angle) * nodeRadius1) * 10) / 10,
    x2: Math.round((centerX + pos2.x - Math.cos(angle) * nodeRadius2) * 10) / 10,
    y2: Math.round((pos2.y + nodeRadius2 - Math.sin(angle) * nodeRadius2) * 10) / 10,
    path: `M ${x1} ${y1} C ${Math.round(c1x * 10) / 10} ${Math.round(c1y * 10) / 10}, ${Math.round(c2x * 10) / 10} ${Math.round(c2y * 10) / 10}, ${x2} ${y2}`,
  };
}

function withHexAlpha(color: string, alphaHex: string): string {
  if (!/^#[0-9a-f]{6}$/i.test(color)) return color;
  return `${color}${alphaHex}`;
}

function hexToRgb(color: string): { r: number; g: number; b: number } | null {
  const match = color.match(/^#([0-9a-f]{6})$/i);
  if (!match) return null;
  const value = match[1];
  return {
    r: Number.parseInt(value.slice(0, 2), 16),
    g: Number.parseInt(value.slice(2, 4), 16),
    b: Number.parseInt(value.slice(4, 6), 16),
  };
}

function getReadableTextColor(background: string): string {
  const rgb = hexToRgb(background);
  if (!rgb) return "#FFFFFF";

  const luminance = (0.2126 * rgb.r + 0.7152 * rgb.g + 0.0722 * rgb.b) / 255;
  return luminance > 0.56 ? "#111827" : "#FFFFFF";
}

function isOutsideViewport(
  rect: DOMRect,
  topMargin = VIEWPORT_SAFE_MARGIN,
  bottomMargin = VIEWPORT_SAFE_MARGIN,
): boolean {
  const viewportHeight = window.innerHeight || document.documentElement.clientHeight;
  return rect.top < topMargin || rect.bottom > viewportHeight - bottomMargin;
}

function getScrollableParent(node: Element | null): HTMLElement | null {
  if (typeof window === "undefined" || !node) return null;

  let parent = node.parentElement;
  while (parent) {
    if (parent === document.body || parent === document.documentElement) {
      return null;
    }

    const style = window.getComputedStyle(parent);
    const overflowY = style.overflowY;
    const canScroll =
      (overflowY === "auto" || overflowY === "scroll" || overflowY === "overlay") &&
      parent.scrollHeight > parent.clientHeight + 1;

    if (canScroll) return parent;
    parent = parent.parentElement;
  }

  return null;
}

function isOutsideVisibleArea(
  node: Element,
  topMargin = VIEWPORT_SAFE_MARGIN,
  bottomMargin = VIEWPORT_SAFE_MARGIN,
): boolean {
  const scrollParent = getScrollableParent(node);
  const nodeRect = node.getBoundingClientRect();

  if (!scrollParent) {
    return isOutsideViewport(nodeRect, topMargin, bottomMargin);
  }

  const parentRect = scrollParent.getBoundingClientRect();
  const topLimit = parentRect.top + topMargin;
  const bottomLimit = parentRect.bottom - bottomMargin;
  return nodeRect.top < topLimit || nodeRect.bottom > bottomLimit;
}

function dashboardScrollDebug(label: string, payload?: Record<string, unknown>): void {
  if (!ENABLE_DASHBOARD_SCROLL_DEBUG) return;
  if (payload) {
    console.info(`[dashboard-scroll] ${label}`, payload);
    return;
  }
  console.info(`[dashboard-scroll] ${label}`);
}

function setWindowScrollTopInstant(top: number): void {
  const nextTop = Math.max(0, Math.round(top));
  const scrollingElement = document.scrollingElement ?? document.documentElement;
  scrollingElement.scrollTop = nextTop;
  if (document.body && document.body !== scrollingElement) {
    document.body.scrollTop = nextTop;
  }
}

function setElementScrollTopInstant(element: HTMLElement, top: number): void {
  element.scrollTop = Math.max(0, Math.round(top));
}

function UnitDetailsRows({
  unit,
  copy,
  locale,
}: {
  unit: TrainingPathUnit | ResolvedUnit;
  copy: UnitPathCopy;
  locale: UiLocale;
}) {
  const details = unit.details;
  const starRule = details?.starRule;
  const storyRows = resolveLocalizedUnitStory(unit, locale);
  if (storyRows.length === 0 && !starRule) return null;

  return (
    <div className="mt-4 rounded-xl border border-white/15 bg-black/15 p-4 space-y-4">
      {storyRows.map((para, i) => (
        <p key={i} className="text-white/90 text-sm leading-relaxed">
          {para}
        </p>
      ))}
      {starRule && (
        <div className="pt-3 mt-4 border-t border-white/10">
          <p className="text-white/50 text-xs font-semibold uppercase tracking-wider mb-1">
            {copy.passRequirements}
          </p>
          <p className="text-white/80 text-sm">{starRule}</p>
        </div>
      )}
    </div>
  );
}

function UnitCard({
  unit,
  expanded,
  onToggle,
  statusLabel,
  progressLabel,
  locked,
  comingSoon,
  copy,
  locale,
}: {
  unit: TrainingPathUnit | ResolvedUnit;
  expanded: boolean;
  onToggle: () => void;
  statusLabel: string;
  progressLabel?: string;
  locked?: boolean;
  comingSoon?: boolean;
  copy: UnitPathCopy;
  locale: UiLocale;
}) {
  const icon = unit.iconEmoji || "\u265F\uFE0F";
  const showLockIcon = Boolean(locked || comingSoon);
  const cardStyle = comingSoon
    ? {
        background:
          "linear-gradient(145deg, rgba(42,45,50,0.94), rgba(18,20,24,0.98))",
      }
    : {
        background: `linear-gradient(145deg, ${unit.color}, rgba(9,14,18,0.98))`,
        boxShadow: "0 18px 55px rgba(0, 0, 0, 0.24)",
      };

  return (
    <div
      className={`relative mx-auto w-full max-w-xl overflow-hidden rounded-[32px] border p-6 transition-opacity ${
        comingSoon
          ? "opacity-80 border-white/9"
          : locked
            ? "opacity-65 border-white/9"
            : "opacity-95 border-white/10"
      }`}
      style={cardStyle}
    >
      <div className="pointer-events-none absolute inset-x-6 top-0 h-24 bg-[radial-gradient(circle_at_top,rgba(255,255,255,0.12),transparent_74%)]" />
      <div className="flex items-start justify-between gap-4">
        <div className="flex-1 min-w-0">
          <span className="text-white/62 text-[11px] font-bold uppercase tracking-[0.16em]">
            {resolveLocalizedUnitSubtitle(unit.subtitle, locale)}
          </span>
          <h4 className="text-white text-2xl font-bold mt-2 leading-tight">
            {resolveLocalizedUnitTitle(unit, locale)}
          </h4>
          <p className={`text-white/78 text-sm mt-3 leading-6 ${expanded ? "" : "line-clamp-2"}`}>
            {resolveLocalizedUnitDescription(unit, locale)}
          </p>
          <div className="mt-4 flex flex-wrap gap-2 text-[11px] uppercase tracking-[0.12em]">
            <span className="rounded-full border border-white/14 bg-black/20 px-3 py-1 text-white/86">
              {statusLabel}
            </span>
            {progressLabel ? (
              <span className="rounded-full border border-white/14 bg-white/[0.08] px-3 py-1 text-white/72">
                {progressLabel}
              </span>
            ) : null}
          </div>
        </div>

        <div className="flex flex-col items-center gap-2 flex-shrink-0">
          <div
            className={`h-20 w-20 rounded-[28px] flex items-center justify-center ${
              comingSoon ? "border border-white/8 bg-black/26" : "border border-white/10 bg-white/12"
            }`}
          >
            {showLockIcon ? (
              <Lock size={30} className="text-white/70" />
            ) : (
              <span className="text-white text-3xl">{icon}</span>
            )}
          </div>
          <button
            type="button"
            onClick={onToggle}
            className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-white/24 bg-black/18 text-white/90 hover:bg-black/28"
            aria-label={expanded ? copy.collapseUnitDetails : copy.expandUnitDetails}
            aria-expanded={expanded}
          >
            <ChevronDown className={`h-4 w-4 transition-transform ${expanded ? "rotate-180" : ""}`} />
          </button>
        </div>
      </div>

      <div
        className={`grid transition-[grid-template-rows,opacity,margin-top] duration-300 ease-out ${
          expanded ? "mt-3 opacity-100" : "mt-0 opacity-0"
        }`}
        style={{ gridTemplateRows: expanded ? "1fr" : "0fr" }}
        aria-hidden={!expanded}
      >
        <div className="overflow-hidden">
          <UnitDetailsRows unit={unit} copy={copy} locale={locale} />
        </div>
      </div>
    </div>
  );
}

function LessonNode({
  lesson,
  unitColor,
  isCurrent,
  isConnectorUnlocking,
  isNodeUnlocking,
  isNodeJustUnlocked,
  onSelect,
}: {
  lesson: ResolvedLesson;
  unitColor: string;
  isCurrent: boolean;
  isConnectorUnlocking: boolean;
  isNodeUnlocking: boolean;
  isNodeJustUnlocked: boolean;
  onSelect: (lesson: ResolvedLesson) => void;
}) {
  const isUnlocking = isConnectorUnlocking || isNodeUnlocking || isNodeJustUnlocked;
  const isLocked = lesson.status === "locked" || isUnlocking;
  const isCompleted = lesson.status === "completed";
  const isDisplayedCurrent = isCurrent && !isUnlocking;
  const size = lesson.type === "boss" ? 88 : 72;
  const Icon = lesson.type === "story" ? BookOpen : lesson.type === "boss" ? Trophy : Check;
  let unlockState = "available";
  if (lesson.status === "locked") unlockState = "locked";
  if (isConnectorUnlocking) unlockState = "connector_unlocking";
  if (isNodeUnlocking) unlockState = "node_unlocking";
  if (isNodeJustUnlocked) unlockState = "node_just_unlocked";
  if (isCompleted) unlockState = "completed";

  return (
    <button
      type="button"
      onClick={() => {
        if (!isLocked) onSelect(lesson);
      }}
      data-path-lesson-node="true"
      data-lesson-id={lesson.id}
      data-unlock-state={unlockState}
      data-current-lesson={isDisplayedCurrent ? "true" : "false"}
      className={`relative flex items-center justify-center z-10 transition-transform duration-200 ${
        isLocked ? "cursor-not-allowed" : "cursor-pointer hover:scale-110"
      }`}
      style={{ width: size, height: size }}
      disabled={isLocked}
      title={lesson.title}
    >
      {isDisplayedCurrent && (
        <div className="absolute inset-0 rounded-full animate-ping border border-white/45 bg-white/20" />
      )}

      <div
        className={`w-full h-full rounded-full flex items-center justify-center border-4 transition-all ${
          isNodeUnlocking ? "path-node-lock-shake" : ""
        } ${
          isNodeJustUnlocked ? "path-node-unlock-flash" : ""
        }`}
        style={{
          backgroundColor: isCompleted ? unitColor : isDisplayedCurrent ? unitColor : "#374151",
          borderColor:
            isCompleted || isDisplayedCurrent || isNodeUnlocking || isNodeJustUnlocked
              ? "#ffffff"
              : "#4b5563",
          boxShadow: isDisplayedCurrent ? `0 0 28px ${withHexAlpha(unitColor, "90")}` : "none",
        }}
      >
        {isCompleted ? (
          <Check size={36} className="text-white" strokeWidth={4} />
        ) : isNodeUnlocking ? (
          <span className="relative inline-flex items-center justify-center">
            <Lock size={26} className="text-white/90" />
            <span className="absolute -right-4 -top-3 text-lg path-node-key-pop" aria-hidden>
              ??
            </span>
          </span>
        ) : isNodeJustUnlocked ? (
          <LockOpen size={28} className="text-white" />
        ) : isLocked ? (
          <Lock size={28} className="text-gray-500" />
        ) : (
          <Icon size={32} className="text-white" />
        )}
      </div>

      {isCompleted && lesson.stars > 0 && (
        <div className="absolute -bottom-6 flex gap-1">
          {[1, 2, 3].map((star) => (
            <Star
              key={`lesson-star-${lesson.id}-${star}`}
              size={16}
              className={star <= lesson.stars ? "text-yellow-400 fill-yellow-400" : "text-gray-600"}
            />
          ))}
        </div>
      )}

      {isDisplayedCurrent && (
        <div className="absolute -top-20 animate-bounce" data-current-pawn="true">
          <div className="w-16 h-16 rounded-full border border-white/70 bg-white/90 shadow-lg flex items-center justify-center text-3xl text-slate-900">
            {"\u265F\uFE0F"}
          </div>
        </div>
      )}
    </button>
  );
}

function UnitPath({
  unit,
  expandedLessonId,
  connectorUnlockingLessonIds,
  nodeUnlockingLessonIds,
  nodeJustUnlockedLessonIds,
  previewCardRef,
  onRegisterLessonNode,
  onSelectLesson,
  onStartLesson,
  copy,
  locale,
  connectorStyle,
}: {
  unit: ResolvedUnit;
  expandedLessonId: string | null;
  connectorUnlockingLessonIds: Record<string, true>;
  nodeUnlockingLessonIds: Record<string, true>;
  nodeJustUnlockedLessonIds: Record<string, true>;
  previewCardRef: RefObject<HTMLDivElement | null>;
  onRegisterLessonNode: (lessonId: string, node: HTMLElement | null) => void;
  onSelectLesson: (lesson: ResolvedLesson) => void;
  onStartLesson: (lessonId: string) => void;
  copy: UnitPathCopy;
  locale: UiLocale;
  connectorStyle: MasteryPathConnectorStyle;
}) {
  const currentIndex = unit.lessons.findIndex((lesson) => lesson.status === "available");
  const expandedIndex = expandedLessonId
    ? unit.lessons.findIndex((lesson) => lesson.id === expandedLessonId)
    : -1;
  const expandedLesson = expandedIndex >= 0 ? unit.lessons[expandedIndex] : null;
  const baseHeight = unit.lessons.length * 120;
  const previewWidth = 322;
  const expandedPosition = expandedIndex >= 0 ? getNodePosition(expandedIndex) : null;
  const expandedNodeSize = expandedLesson?.type === "boss" ? 88 : 72;
  const previewTop = expandedPosition ? expandedPosition.y + expandedNodeSize + 30 : 0;
  const previewLeft = expandedPosition
    ? Math.max(14, Math.min(360 - previewWidth - 14, 180 + expandedPosition.x - previewWidth / 2))
    : 0;
  const previewPointerLeft = expandedPosition
    ? Math.max(18, Math.min(previewWidth - 18, 180 + expandedPosition.x - previewLeft))
    : previewWidth / 2;
  const containerHeight = baseHeight;
  const startButtonTextColor = getReadableTextColor(unit.color);

  return (
    <div className="flex flex-col items-center">
      <div className="relative" style={{ width: "360px", height: `${containerHeight}px` }}>
        <svg
          className="absolute top-0 left-0 pointer-events-none overflow-visible"
          style={{ zIndex: 0, width: "360px", height: `${baseHeight}px` }}
          data-connector-style={connectorStyle}
        >
          {unit.lessons.map((lesson, index) => {
            if (index >= unit.lessons.length - 1) return null;
            const nextLesson = unit.lessons[index + 1];
            if (!nextLesson) return null;

            const { path } = getConnectorGeometry(
              index,
              index + 1,
              connectorStyle,
              lesson.type,
              nextLesson.type,
            );
            const nextConnectorUnlocking = Boolean(connectorUnlockingLessonIds[nextLesson.id]);
            const nextNodeUnlocking = Boolean(nodeUnlockingLessonIds[nextLesson.id]);
            const nextNodeJustUnlocked = Boolean(nodeJustUnlockedLessonIds[nextLesson.id]);
            const nextAnimating = nextConnectorUnlocking || nextNodeUnlocking || nextNodeJustUnlocked;
            const isActivePath =
              lesson.status === "completed" &&
              (nextLesson.status === "completed" ||
                (nextLesson.status === "available" && !nextAnimating));
            const keepLineLitDuringNodeUnlock =
              lesson.status === "completed" && (nextNodeUnlocking || nextNodeJustUnlocked);

            return (
              <g key={`line-${lesson.id}`}>
                <path
                  d={path}
                  stroke={isActivePath || keepLineLitDuringNodeUnlock ? unit.color : "#374151"}
                  strokeWidth="10"
                  strokeLinecap="round"
                  fill="none"
                />
                {lesson.status === "completed" && nextConnectorUnlocking && (
                  <path
                    key={`unlock-line-${lesson.id}-${nextLesson.id}`}
                    d={path}
                    stroke={unit.color}
                    strokeWidth="10"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeDasharray="100"
                    strokeDashoffset="100"
                    pathLength="100"
                    fill="none"
                  >
                    <animate
                      attributeName="stroke-dashoffset"
                      from="100"
                      to="0"
                      dur={`${CONNECTOR_DURATION_MS}ms`}
                      fill="freeze"
                    />
                  </path>
                )}
              </g>
            );
          })}
        </svg>

        <div className="absolute inset-0">
          {unit.lessons.map((lesson, index) => {
            const position = getNodePosition(index);
            const isBoss = lesson.type === "boss";
            const nodeOffset = isBoss ? 44 : 36;
            const isConnectorUnlocking = Boolean(connectorUnlockingLessonIds[lesson.id]);
            const isNodeUnlocking = Boolean(nodeUnlockingLessonIds[lesson.id]);
            const isNodeJustUnlocked = Boolean(nodeJustUnlockedLessonIds[lesson.id]);

            return (
              <div
                key={lesson.id}
                ref={(node) => {
                  onRegisterLessonNode(lesson.id, node);
                }}
                data-lesson-id={lesson.id}
                className="absolute"
                style={{
                  left: `${180 + position.x - nodeOffset}px`,
                  top: `${position.y}px`,
                }}
              >
                <LessonNode
                  lesson={lesson}
                  unitColor={unit.color}
                  isCurrent={index === currentIndex}
                  isConnectorUnlocking={isConnectorUnlocking}
                  isNodeUnlocking={isNodeUnlocking}
                  isNodeJustUnlocked={isNodeJustUnlocked}
                  onSelect={onSelectLesson}
                />
              </div>
            );
          })}

          {expandedLesson && (
            <div
              ref={previewCardRef}
              data-path-lesson-preview="true"
              className="absolute z-30 rounded-2xl border border-white/20 bg-[#121212] shadow-2xl px-4 py-4 animate-in fade-in zoom-in-95 slide-in-from-top-2 duration-200"
              style={{
                width: `${previewWidth}px`,
                left: `${previewLeft}px`,
                top: `${previewTop}px`,
              }}
            >
              <div
                className="absolute -top-2 z-30 h-3 w-3 -translate-x-1/2 rotate-45 border-l border-t border-white/20 bg-[#121212]"
                style={{ left: `${previewPointerLeft}px` }}
              />
              <h4 className="text-white text-xl font-semibold leading-tight">{expandedLesson.title}</h4>
              <p className="text-white/80 text-sm mt-2">
                {resolveLocalizedLessonSummary(expandedLesson, locale)}
              </p>
              <p className="text-white/60 text-xs mt-3">
                {copy.passThresholdHint}
              </p>
              <button
                type="button"
                onClick={() => onStartLesson(expandedLesson.id)}
                className="mt-4 w-full rounded-lg border px-4 py-2.5 text-sm font-semibold transition-colors"
                style={{
                  backgroundColor: withHexAlpha(unit.color, "2B"),
                  borderColor: withHexAlpha(unit.color, "B3"),
                  color: startButtonTextColor,
                }}
              >
                {copy.start}
              </button>
            </div>
          )}
        </div>
      </div>

      <div className="w-full max-w-sm mt-4">
        <div className="h-4 bg-gray-800 rounded-full overflow-hidden">
          <div
            className="h-full rounded-full transition-all"
            style={{
              width: `${(unit.completedCount / unit.lessons.length) * 100}%`,
              backgroundColor: unit.color,
            }}
          />
        </div>
        <p className="text-center text-sm text-gray-500 mt-2 font-medium">
          {unit.completedCount} / {unit.lessons.length} {copy.lessonsLabel}
        </p>
      </div>
    </div>
  );
}

function getResolvedUnitLabel(unit: ResolvedUnit, copy: UnitPathCopy): string {
  if (unit.completed) return copy.statusCompleted;
  if (unit.lessons.some((lesson) => lesson.status === "available")) return copy.statusInProgress;
  return unit.unlocked ? copy.statusUnlocked : copy.statusLocked;
}

function getCurrentAvailableLessonId(units: ResolvedUnit[]): string | null {
  for (const unit of units) {
    for (const lesson of unit.lessons) {
      if (lesson.status === "available") return lesson.id;
    }
  }
  return units[0]?.lessons[0]?.id ?? null;
}

export function UnitPathContainer() {
  const router = useRouter();
  const { authResolved, isAuthenticated } = useDashboardTrainingData();
  const { locale } = useUiLocale();
  const copy = useMemo(() => UNIT_PATH_COPY[locale] ?? UNIT_PATH_COPY.en, [locale]);
  const connectorStyle: MasteryPathConnectorStyle = defaultMasteryPathConnectorStyle;
  const [progress, setProgress] = useState<TrainingPathProgress>({ lessons: {} });
  const [progressLoaded, setProgressLoaded] = useState(false);
  const [forceUnlockAllLessons, setForceUnlockAllLessons] = useState(false);
  const [expandedLessonId, setExpandedLessonId] = useState<string | null>(null);
  const [expandedUnitId, setExpandedUnitId] = useState<string | null>(null);
  const [connectorUnlockingLessonIds, setConnectorUnlockingLessonIds] = useState<Record<string, true>>(
    {},
  );
  const [nodeUnlockingLessonIds, setNodeUnlockingLessonIds] = useState<Record<string, true>>({});
  const [nodeJustUnlockedLessonIds, setNodeJustUnlockedLessonIds] = useState<Record<string, true>>(
    {},
  );
  const [showJumpToCurrent, setShowJumpToCurrent] = useState(false);
  const [isInitialPathPlacementDone, setIsInitialPathPlacementDone] = useState(true);
  const [jumpButtonBottomOffset, setJumpButtonBottomOffset] = useState(
    DEFAULT_JUMP_BUTTON_BOTTOM_OFFSET,
  );

  const pathContainerRef = useRef<HTMLDivElement | null>(null);
  const previewCardRef = useRef<HTMLDivElement | null>(null);
  const unitSectionRefs = useRef<Record<string, HTMLElement | null>>({});
  const lessonNodeRefs = useRef<Record<string, HTMLElement | null>>({});
  const launchUnitsRef = useRef<ResolvedUnit[]>([]);
  const currentLessonIdRef = useRef<string | null>(null);
  const previousLessonStatusesRef = useRef<Record<string, TrainingPathLessonStatus>>({});
  const previousUnitCompletionRef = useRef<Record<string, boolean>>({});
  const previousUnitUnlockedRef = useRef<Record<string, boolean>>({});
  const unlockTimersRef = useRef<Record<string, UnlockTimerEntry>>({});
  const jumpMeasureRafRef = useRef<number | null>(null);
  const deferredScrollTimerRef = useRef<number | null>(null);
  const autoJumpCancelledByUserRef = useRef(false);
  const unlockAudioContextRef = useRef<AudioContext | null>(null);
  const scrollPersistRafRef = useRef<number | null>(null);
  const hasRestoredScrollRef = useRef(false);
  const isRestoringScrollRef = useRef(false);
  const hasInitializedStatusesRef = useRef(false);
  const lastDashboardScrollYRef = useRef(0);
  const dashboardEntryTimestampRef = useRef(0);
  const pathname = usePathname();
  const pathnameRef = useRef(pathname);
  const isDevelopmentBuild = process.env.NODE_ENV !== "production";

  useEffect(() => {
    startAudioUnlockTracking();
  }, []);

  const launchUnits = useMemo(() => {
    const resolved = resolveUnits(progress);
    if (!forceUnlockAllLessons) return resolved;

    return resolved.map((unit) => ({
      ...unit,
      unlocked: true,
      lessons: unit.lessons.map((lesson) => ({
        ...lesson,
        status: (lesson.status === "completed" ? "completed" : "available") as TrainingPathLessonStatus,
      })),
    }));
  }, [forceUnlockAllLessons, progress]);
  const currentLessonId = useMemo(() => getCurrentAvailableLessonId(launchUnits), [launchUnits]);

  useEffect(() => {
    launchUnitsRef.current = launchUnits;
  }, [launchUnits]);

  useEffect(() => {
    if (!isDevelopmentBuild) return;
    try {
      const stored = window.localStorage.getItem(DEV_UNLOCK_ALL_LESSONS_KEY);
      if (stored === "1") {
        setForceUnlockAllLessons(true);
      }
    } catch {
      // Ignore storage failures.
    }
  }, [isDevelopmentBuild]);

  useEffect(() => {
    currentLessonIdRef.current = currentLessonId;
    dashboardScrollDebug("current-lesson-id-updated", {
      currentLessonId,
      pathname,
      progressLoaded,
    });
  }, [currentLessonId, pathname, progressLoaded]);

  const registerUnitSectionRef = useCallback((unitId: string, node: HTMLElement | null) => {
    unitSectionRefs.current[unitId] = node;
  }, []);

  const registerLessonNodeRef = useCallback((lessonId: string, node: HTMLElement | null) => {
    lessonNodeRefs.current[lessonId] = node;
  }, []);

  const readCurrentDashboardScrollTop = useCallback(() => {
    if (typeof window === "undefined") return 0;
    const scrollParent = getScrollableParent(pathContainerRef.current);
    if (scrollParent) {
      const top = Math.max(0, Math.round(scrollParent.scrollTop));
      return top;
    }
    return Math.max(0, Math.round(window.scrollY));
  }, []);

  const scrollDashboardTo = useCallback((top: number, behavior: ScrollBehavior = "auto") => {
    if (typeof window === "undefined") return;
    const nextTop = Math.max(0, Math.round(top));
    const scrollParent = getScrollableParent(pathContainerRef.current);
    dashboardScrollDebug("scrollDashboardTo", {
      nextTop,
      behavior,
      scrollRoot: scrollParent ? "container" : "window",
    });
    if (scrollParent) {
      if (behavior === "auto") {
        setElementScrollTopInstant(scrollParent, nextTop);
        return;
      }
      scrollParent.scrollTo({ top: nextTop, behavior });
      return;
    }
    if (behavior === "auto") {
      setWindowScrollTopInstant(nextTop);
      return;
    }
    window.scrollTo({ top: nextTop, behavior });
  }, []);

  const scrollElementIntoViewIfNeeded = useCallback(
    (
      node: Element,
      topMargin = VIEWPORT_SAFE_MARGIN,
      bottomMargin = VIEWPORT_SAFE_MARGIN,
      behavior: ScrollBehavior = "smooth",
    ) => {
      const scrollParent = getScrollableParent(node);
      const nodeRect = node.getBoundingClientRect();

      if (!scrollParent) {
        if (!isOutsideViewport(nodeRect, topMargin, bottomMargin)) return;

        const viewportHeight = window.innerHeight || document.documentElement.clientHeight;
        let nextTop = window.scrollY;

        if (nodeRect.top < topMargin) {
          nextTop = window.scrollY + nodeRect.top - topMargin;
        } else if (nodeRect.bottom > viewportHeight - bottomMargin) {
          nextTop = window.scrollY + nodeRect.bottom - viewportHeight + bottomMargin;
        }

        if (behavior === "auto") {
          setWindowScrollTopInstant(nextTop);
        } else {
          window.scrollTo({
            top: Math.max(0, nextTop),
            behavior,
          });
        }
        return;
      }

      const parentRect = scrollParent.getBoundingClientRect();
      const topLimit = parentRect.top + topMargin;
      const bottomLimit = parentRect.bottom - bottomMargin;
      const isOutside = nodeRect.top < topLimit || nodeRect.bottom > bottomLimit;
      if (!isOutside) return;

      let nextTop = scrollParent.scrollTop;
      if (nodeRect.top < topLimit) {
        nextTop = scrollParent.scrollTop + (nodeRect.top - topLimit);
      } else if (nodeRect.bottom > bottomLimit) {
        nextTop = scrollParent.scrollTop + (nodeRect.bottom - bottomLimit);
      }

      if (behavior === "auto") {
        setElementScrollTopInstant(scrollParent, nextTop);
      } else {
        scrollParent.scrollTo({
          top: Math.max(0, nextTop),
          behavior,
        });
      }
    },
    [],
  );

  const jumpToCurrentLesson = useCallback(
    (behavior: ScrollBehavior = "smooth") => {
      const lessonId = currentLessonIdRef.current;
      if (!lessonId) return;

      const unitsSnapshot = launchUnitsRef.current;
      const lessonNode = lessonNodeRefs.current[lessonId];
      const fallbackUnit = unitsSnapshot.find((unit) =>
        unit.lessons.some((lesson) => lesson.id === lessonId),
      );
      const fallbackSection = fallbackUnit ? unitSectionRefs.current[fallbackUnit.id] : null;
      const target = lessonNode ?? fallbackSection;
      if (!target) return;

      scrollElementIntoViewIfNeeded(target, 120, 120, behavior);

      if (behavior === "auto") {
        lastDashboardScrollYRef.current = readCurrentDashboardScrollTop();
      }
    },
    [readCurrentDashboardScrollTop, scrollElementIntoViewIfNeeded],
  );

  const getCurrentLessonTarget = useCallback((): Element | null => {
    const lessonId = currentLessonIdRef.current;
    if (!lessonId) return null;

    const unitsSnapshot = launchUnitsRef.current;
    const lessonNode = lessonNodeRefs.current[lessonId];
    const fallbackUnit = unitsSnapshot.find((unit) =>
      unit.lessons.some((lesson) => lesson.id === lessonId),
    );
    const fallbackSection = fallbackUnit ? unitSectionRefs.current[fallbackUnit.id] : null;
    return lessonNode ?? fallbackSection ?? null;
  }, []);

  const alignCurrentLessonIntoView = useCallback(
    (behavior: ScrollBehavior = "auto") => {
      const lessonId = currentLessonIdRef.current;
      if (!lessonId) {
        dashboardScrollDebug("alignCurrentLessonIntoView:no-lesson-id");
        return false;
      }

      const target = getCurrentLessonTarget();
      if (!target) {
        dashboardScrollDebug("alignCurrentLessonIntoView:no-target", {
          lessonId,
          hasLessonNode: Boolean(lessonNodeRefs.current[lessonId]),
        });
        return false;
      }

      const beforeOutside = isOutsideVisibleArea(target, 120, 120);
      scrollElementIntoViewIfNeeded(target, 120, 120, behavior);
      const afterOutside = isOutsideVisibleArea(target, 120, 120);
      const scrollParent = getScrollableParent(target);
      dashboardScrollDebug("alignCurrentLessonIntoView:result", {
        lessonId,
        behavior,
        scrollRoot: scrollParent ? "container" : "window",
        beforeOutside,
        afterOutside,
      });
      return !afterOutside;
    },
    [getCurrentLessonTarget, scrollElementIntoViewIfNeeded],
  );

  const playUnlockChime = useCallback((kind: "lesson" | "unit") => {
    try {
      const context = getUnlockedAudioContext(unlockAudioContextRef);
      if (!context) return;

      const now = context.currentTime;
      const notes =
        kind === "unit"
          ? [
              { hz: 261.63, duration: 0.15, offset: 0 },
              { hz: 329.63, duration: 0.16, offset: 0.11 },
              { hz: 392, duration: 0.22, offset: 0.24 },
            ]
          : [
              { hz: 523.25, duration: 0.08, offset: 0 },
              { hz: 659.25, duration: 0.1, offset: 0.08 },
            ];

      notes.forEach((note) => {
        const oscillator = context.createOscillator();
        const gain = context.createGain();
        oscillator.type = "sine";
        oscillator.frequency.value = note.hz;
        gain.gain.setValueAtTime(0.0001, now + note.offset);
        gain.gain.exponentialRampToValueAtTime(0.08, now + note.offset + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + note.offset + note.duration);
        oscillator.connect(gain);
        gain.connect(context.destination);
        oscillator.start(now + note.offset);
        oscillator.stop(now + note.offset + note.duration + 0.02);
      });
    } catch {
      // Best effort only. Browser can block before user gesture.
    }
  }, []);

  useEffect(() => {
    if (!authResolved) return;
    const sync = () => {
      if (isAuthenticated) {
        setProgress(readTrainingPathProgress());
      } else {
        setProgress({ lessons: {} });
      }
      setProgressLoaded(true);
    };
    sync();

    window.addEventListener("storage", sync);
    window.addEventListener(DASHBOARD_TRAINING_DATA_REFRESH_EVENT, sync);

    return () => {
      window.removeEventListener("storage", sync);
      window.removeEventListener(DASHBOARD_TRAINING_DATA_REFRESH_EVENT, sync);
    };
  }, [authResolved, isAuthenticated]);

  useEffect(() => {
    if (!expandedLessonId) return;

    const closeIfOutside = (event: MouseEvent | TouchEvent) => {
      const target = event.target;
      if (!(target instanceof Node)) return;
      if (!pathContainerRef.current?.contains(target)) {
        setExpandedLessonId(null);
      }
    };

    document.addEventListener("mousedown", closeIfOutside);
    document.addEventListener("touchstart", closeIfOutside);
    return () => {
      document.removeEventListener("mousedown", closeIfOutside);
      document.removeEventListener("touchstart", closeIfOutside);
    };
  }, [expandedLessonId]);

  useEffect(() => {
    return () => {
      Object.values(unlockTimersRef.current).forEach((entry) => {
        window.clearTimeout(entry.scroll);
        window.clearTimeout(entry.toNode);
        window.clearTimeout(entry.toJustUnlocked);
        window.clearTimeout(entry.finish);
      });
      unlockTimersRef.current = {};

      if (jumpMeasureRafRef.current !== null) {
        window.cancelAnimationFrame(jumpMeasureRafRef.current);
      }

      if (deferredScrollTimerRef.current !== null) {
        window.clearTimeout(deferredScrollTimerRef.current);
      }

      closeUnlockedAudioContext(unlockAudioContextRef);
    };
  }, []);

  useEffect(() => {
    const nextStatuses: Record<string, TrainingPathLessonStatus> = {};
    launchUnits.forEach((unit) => {
      unit.lessons.forEach((lesson) => {
        nextStatuses[lesson.id] = lesson.status;
      });
    });

    const nextUnitCompletion: Record<string, boolean> = {};
    const nextUnitUnlocked: Record<string, boolean> = {};
    launchUnits.forEach((unit) => {
      nextUnitCompletion[unit.id] = unit.completed;
      nextUnitUnlocked[unit.id] = unit.unlocked;
    });

    const persistSnapshot = () => {
      if (typeof window === "undefined") return;
      try {
        const snapshot: LessonStatusSnapshot = {
          version: 1,
          lessonStatuses: nextStatuses,
          unitCompletion: nextUnitCompletion,
          unitUnlocked: nextUnitUnlocked,
        };
        window.sessionStorage.setItem(
          DASHBOARD_LESSON_STATUS_SNAPSHOT_KEY,
          JSON.stringify(snapshot),
        );
      } catch {
        // Ignore storage failures.
      }
    };

    if (!progressLoaded) return;

    if (!hasInitializedStatusesRef.current) {
      let hydratedFromSnapshot = false;

      if (typeof window !== "undefined") {
        try {
          const rawSnapshot = window.sessionStorage.getItem(DASHBOARD_LESSON_STATUS_SNAPSHOT_KEY);
          if (rawSnapshot) {
            const parsed = JSON.parse(rawSnapshot) as LessonStatusSnapshot;
            if (parsed?.version === 1) {
              previousLessonStatusesRef.current = parsed.lessonStatuses ?? {};
              previousUnitCompletionRef.current = parsed.unitCompletion ?? {};
              previousUnitUnlockedRef.current = parsed.unitUnlocked ?? {};
              hydratedFromSnapshot = true;
            }
          }
        } catch {
          // Ignore invalid snapshot payloads.
        }
      }

      if (!hydratedFromSnapshot) {
        previousLessonStatusesRef.current = nextStatuses;
        previousUnitCompletionRef.current = nextUnitCompletion;
        previousUnitUnlockedRef.current = nextUnitUnlocked;
        hasInitializedStatusesRef.current = true;
        persistSnapshot();
      return;
    }

    if (forceUnlockAllLessons) {
      previousLessonStatusesRef.current = nextStatuses;
      previousUnitCompletionRef.current = nextUnitCompletion;
      previousUnitUnlockedRef.current = nextUnitUnlocked;
      persistSnapshot();
      return;
    }

      hasInitializedStatusesRef.current = true;
    }

    const previousStatuses = previousLessonStatusesRef.current;
    const previousUnitCompletion = previousUnitCompletionRef.current;
    const previousUnitUnlocked = previousUnitUnlockedRef.current;

    const newlyUnlockedLessonIds = Object.entries(nextStatuses)
      .filter(([lessonId, status]) => previousStatuses[lessonId] === "locked" && status === "available")
      .map(([lessonId]) => lessonId);

    const newlyUnlockedUnits = launchUnits.filter((unit, index) => {
      const previouslyUnlocked = previousUnitUnlocked[unit.id] ?? index === 0;
      return !previouslyUnlocked && unit.unlocked;
    });

    const newlyCompletedUnits = launchUnits
      .map((unit, index) => ({ unit, index }))
      .filter(({ unit }) => (previousUnitCompletion[unit.id] ?? false) === false && unit.completed);

    previousLessonStatusesRef.current = nextStatuses;
    previousUnitCompletionRef.current = nextUnitCompletion;
    previousUnitUnlockedRef.current = nextUnitUnlocked;
    persistSnapshot();

    if (newlyUnlockedUnits.length > 0) {
      playUnlockChime("unit");
    }

    if (newlyCompletedUnits.length > 0) {
      const firstCompleted = newlyCompletedUnits[0];
      const nextUnit = launchUnits[firstCompleted.index + 1];
      if (nextUnit) {
        if (deferredScrollTimerRef.current !== null) {
          window.clearTimeout(deferredScrollTimerRef.current);
        }
        deferredScrollTimerRef.current = window.setTimeout(() => {
          const nextSection = unitSectionRefs.current[nextUnit.id];
          if (nextSection) {
            scrollElementIntoViewIfNeeded(nextSection, VIEWPORT_SAFE_MARGIN, VIEWPORT_SAFE_MARGIN);
          }
        }, 120);
      }
    }

    if (newlyUnlockedLessonIds.length === 0) return;

    setExpandedLessonId(null);

    newlyUnlockedLessonIds.forEach((lessonId) => {
      const existingTimers = unlockTimersRef.current[lessonId];
      if (existingTimers) {
        window.clearTimeout(existingTimers.scroll);
        window.clearTimeout(existingTimers.toNode);
        window.clearTimeout(existingTimers.toJustUnlocked);
        window.clearTimeout(existingTimers.finish);
      }

      setConnectorUnlockingLessonIds((previous) => ({
        ...previous,
        [lessonId]: true,
      }));
      setNodeUnlockingLessonIds((previous) => {
        if (!(lessonId in previous)) return previous;
        const next = { ...previous };
        delete next[lessonId];
        return next;
      });
      setNodeJustUnlockedLessonIds((previous) => {
        if (!(lessonId in previous)) return previous;
        const next = { ...previous };
        delete next[lessonId];
        return next;
      });

      const scrollTimer = window.setTimeout(() => {
        const node = lessonNodeRefs.current[lessonId];
        if (node) {
          scrollElementIntoViewIfNeeded(node, 120, 120);
        }
      }, 220);

      const toNodeTimer = window.setTimeout(() => {
        setConnectorUnlockingLessonIds((previous) => {
          if (!(lessonId in previous)) return previous;
          const next = { ...previous };
          delete next[lessonId];
          return next;
        });
        setNodeUnlockingLessonIds((previous) => ({
          ...previous,
          [lessonId]: true,
        }));
        playUnlockChime("lesson");
      }, CONNECTOR_DURATION_MS);

      const toJustUnlockedTimer = window.setTimeout(() => {
        setNodeUnlockingLessonIds((previous) => {
          if (!(lessonId in previous)) return previous;
          const next = { ...previous };
          delete next[lessonId];
          return next;
        });
        setNodeJustUnlockedLessonIds((previous) => ({
          ...previous,
          [lessonId]: true,
        }));
      }, CONNECTOR_DURATION_MS + NODE_SHAKE_DURATION_MS);

      const finishTimer = window.setTimeout(() => {
        setNodeJustUnlockedLessonIds((previous) => {
          if (!(lessonId in previous)) return previous;
          const next = { ...previous };
          delete next[lessonId];
          return next;
        });
        delete unlockTimersRef.current[lessonId];
      }, TOTAL_UNLOCK_DURATION_MS);

      unlockTimersRef.current[lessonId] = {
        scroll: scrollTimer,
        toNode: toNodeTimer,
        toJustUnlocked: toJustUnlockedTimer,
        finish: finishTimer,
      };
    });
  }, [forceUnlockAllLessons, launchUnits, playUnlockChime, progressLoaded, scrollElementIntoViewIfNeeded]);

  useEffect(() => {
    if (!forceUnlockAllLessons) return;

    Object.values(unlockTimersRef.current).forEach((entry) => {
      window.clearTimeout(entry.scroll);
      window.clearTimeout(entry.toNode);
      window.clearTimeout(entry.toJustUnlocked);
      window.clearTimeout(entry.finish);
    });
    unlockTimersRef.current = {};
    setConnectorUnlockingLessonIds({});
    setNodeUnlockingLessonIds({});
    setNodeJustUnlockedLessonIds({});
  }, [forceUnlockAllLessons]);

  useEffect(() => {
    if (!expandedLessonId) return;
    const timer = window.setTimeout(() => {
      const preview = previewCardRef.current;
      if (preview) {
        scrollElementIntoViewIfNeeded(preview, VIEWPORT_SAFE_MARGIN, VIEWPORT_SAFE_MARGIN);
      }
    }, 60);
    return () => {
      window.clearTimeout(timer);
    };
  }, [expandedLessonId, scrollElementIntoViewIfNeeded]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (!("scrollRestoration" in window.history)) return;
    const previous = window.history.scrollRestoration;
    window.history.scrollRestoration = "manual";
    return () => {
      window.history.scrollRestoration = previous;
    };
  }, []);

  useEffect(() => {
    pathnameRef.current = pathname;
  }, [pathname]);

  useEffect(() => {
    if (pathname === "/dashboard") return;
    try {
      const currentTop = readCurrentDashboardScrollTop();
      lastDashboardScrollYRef.current = Math.max(lastDashboardScrollYRef.current, currentTop);
      window.sessionStorage.setItem(
        DASHBOARD_SCROLL_POSITION_KEY,
        String(lastDashboardScrollYRef.current),
      );
      dashboardScrollDebug("route-left-dashboard:persist-scroll", {
        pathname,
        currentTop,
        persistedTop: lastDashboardScrollYRef.current,
      });
    } catch {
      // Ignore storage failures.
    }

    dashboardScrollDebug("route-left-dashboard:reset-restore-flags", {
      pathname,
      lastDashboardScrollY: lastDashboardScrollYRef.current,
    });
    dashboardEntryTimestampRef.current = 0;
    hasRestoredScrollRef.current = false;
    isRestoringScrollRef.current = false;
  }, [pathname, readCurrentDashboardScrollTop]);

  useEffect(() => {
    if (pathname !== "/dashboard") return;

    dashboardEntryTimestampRef.current = Date.now();
    autoJumpCancelledByUserRef.current = false;
    dashboardScrollDebug("route-enter-dashboard:enable-auto-jump-cancel-listeners");

    const cancelPendingAutoJumps = () => {
      if (!hasRestoredScrollRef.current) return;
      autoJumpCancelledByUserRef.current = true;
      isRestoringScrollRef.current = false;
      setIsInitialPathPlacementDone(true);
      dashboardScrollDebug("auto-jump-cancelled-by-user");
    };

    const onKeyDown = (event: KeyboardEvent) => {
      if (
        event.key === "ArrowUp" ||
        event.key === "ArrowDown" ||
        event.key === "PageUp" ||
        event.key === "PageDown" ||
        event.key === "Home" ||
        event.key === "End" ||
        event.key === " " ||
        event.key === "Spacebar"
      ) {
        cancelPendingAutoJumps();
      }
    };

    window.addEventListener("wheel", cancelPendingAutoJumps, { passive: true });
    window.addEventListener("touchstart", cancelPendingAutoJumps, { passive: true });
    window.addEventListener("keydown", onKeyDown);

    return () => {
      window.removeEventListener("wheel", cancelPendingAutoJumps);
      window.removeEventListener("touchstart", cancelPendingAutoJumps);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [pathname]);

  useEffect(() => {
    if (typeof window === "undefined") return;

    const persistScrollPosition = (force = false) => {
      const onDashboardRoute = pathnameRef.current === "/dashboard";
      if (!onDashboardRoute && !force) return;
      if (!force && isRestoringScrollRef.current) return;
      try {
        const currentTop = readCurrentDashboardScrollTop();
        const shouldProtectExistingDashboardTop =
          force &&
          !onDashboardRoute &&
          currentTop <= 2 &&
          lastDashboardScrollYRef.current > 2;
        const nextValue = Math.max(
          0,
          Math.round(
            shouldProtectExistingDashboardTop
              ? lastDashboardScrollYRef.current
              : force
                ? Math.max(lastDashboardScrollYRef.current, currentTop)
                : lastDashboardScrollYRef.current,
          ),
        );
        window.sessionStorage.setItem(
          DASHBOARD_SCROLL_POSITION_KEY,
          String(nextValue),
        );
      } catch {
        // Ignore storage failures.
      }
    };

    const onScroll = () => {
      if (pathnameRef.current !== "/dashboard") return;
      if (isRestoringScrollRef.current) return;
      lastDashboardScrollYRef.current = readCurrentDashboardScrollTop();
      if (scrollPersistRafRef.current !== null) return;
      scrollPersistRafRef.current = window.requestAnimationFrame(() => {
        scrollPersistRafRef.current = null;
        persistScrollPosition();
      });
    };

    const onVisibilityChange = () => {
      if (document.visibilityState === "hidden") {
        persistScrollPosition(true);
      }
    };
    const onPageHide = () => persistScrollPosition(true);
    const onBeforeUnload = () => persistScrollPosition(true);

    if (pathnameRef.current === "/dashboard") {
      lastDashboardScrollYRef.current = readCurrentDashboardScrollTop();
    }

    window.addEventListener("scroll", onScroll, { passive: true });
    document.addEventListener("scroll", onScroll, { passive: true, capture: true });
    window.addEventListener("pagehide", onPageHide);
    window.addEventListener("beforeunload", onBeforeUnload);
    document.addEventListener("visibilitychange", onVisibilityChange);

    return () => {
      persistScrollPosition(true);
      window.removeEventListener("scroll", onScroll);
      document.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("pagehide", onPageHide);
      window.removeEventListener("beforeunload", onBeforeUnload);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      if (scrollPersistRafRef.current !== null) {
        window.cancelAnimationFrame(scrollPersistRafRef.current);
        scrollPersistRafRef.current = null;
      }
    };
  }, [readCurrentDashboardScrollTop]);

  useEffect(() => {
    dashboardScrollDebug("restore-gate-state", {
      pathname,
      progressLoaded,
      launchUnitsCount: launchUnits.length,
      currentLessonId,
      hasRestored: hasRestoredScrollRef.current,
      isRestoring: isRestoringScrollRef.current,
      initialPlacementDone: isInitialPathPlacementDone,
      currentScrollTop: readCurrentDashboardScrollTop(),
      storedScrollTop:
        typeof window !== "undefined"
          ? window.sessionStorage.getItem(DASHBOARD_SCROLL_POSITION_KEY)
          : null,
    });
  }, [
    currentLessonId,
    isInitialPathPlacementDone,
    launchUnits.length,
    pathname,
    progressLoaded,
    readCurrentDashboardScrollTop,
  ]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (pathname !== "/dashboard") return;
    if (!progressLoaded) {
      dashboardScrollDebug("restore-skip:progress-not-loaded");
      return;
    }
    if (!launchUnits.length) {
      dashboardScrollDebug("restore-skip:no-launch-units");
      return;
    }

    if (hasRestoredScrollRef.current) {
      const withinRecoveryWindow =
        dashboardEntryTimestampRef.current > 0 &&
        Date.now() - dashboardEntryTimestampRef.current < 3000;
      const nearTop = readCurrentDashboardScrollTop() <= 24;
      const target = getCurrentLessonTarget();
      const stillOutside = target ? isOutsideVisibleArea(target, 120, 120) : true;

      if (!(withinRecoveryWindow && nearTop && stillOutside)) {
        dashboardScrollDebug("restore-skip:already-restored", {
          withinRecoveryWindow,
          nearTop,
          stillOutside,
        });
        return;
      }

      dashboardScrollDebug("restore-recover-from-top-race", {
        withinRecoveryWindow,
        nearTop,
        stillOutside,
      });
      hasRestoredScrollRef.current = false;
    }

    isRestoringScrollRef.current = true;
    hasRestoredScrollRef.current = false;
    dashboardScrollDebug("restore-start", {
      currentLessonId,
      currentScrollTop: readCurrentDashboardScrollTop(),
    });

    let followUpTimer: number | null = null;
    let settleTimer: number | null = null;
    let retryRaf: number | null = null;
    let retryCount = 0;
    const MAX_RETRY_FRAMES = 48;

    const finishRestore = () => {
      hasRestoredScrollRef.current = true;
      settleTimer = window.setTimeout(() => {
        isRestoringScrollRef.current = false;
        setIsInitialPathPlacementDone(true);
        dashboardScrollDebug("restore-finished", {
          currentScrollTop: readCurrentDashboardScrollTop(),
          currentLessonId: currentLessonIdRef.current,
        });
      }, 20);
    };

    const cancelRetry = () => {
      if (retryRaf !== null) {
        window.cancelAnimationFrame(retryRaf);
        retryRaf = null;
      }
    };

    let restoredFromStorage = false;
    try {
      const stored = window.sessionStorage.getItem(DASHBOARD_SCROLL_POSITION_KEY);
      const parsed = stored === null ? Number.NaN : Number(stored);
      if (Number.isFinite(parsed) && parsed > 0) {
        restoredFromStorage = true;
        const targetTop = Math.max(0, parsed);
        dashboardScrollDebug("restore-using-stored-scroll", {
          stored,
          targetTop,
        });
        lastDashboardScrollYRef.current = targetTop;
        window.requestAnimationFrame(() => {
          scrollDashboardTo(targetTop, "auto");
          followUpTimer = window.setTimeout(() => {
            const currentTop = readCurrentDashboardScrollTop();
            if (Math.abs(currentTop - targetTop) > 2) {
              scrollDashboardTo(targetTop, "auto");
            }
            followUpTimer = window.setTimeout(() => {
              const secondPassTop = readCurrentDashboardScrollTop();
              if (Math.abs(secondPassTop - targetTop) > 2) {
                scrollDashboardTo(targetTop, "auto");
              }
              finishRestore();
            }, 180);
          }, 120);
        });
      }
    } catch {
      // Ignore storage failures.
    }

    if (!restoredFromStorage && currentLessonId) {
      dashboardScrollDebug("restore-using-current-lesson", {
        currentLessonId,
      });
      const retryAlignCurrentLesson = () => {
        if (autoJumpCancelledByUserRef.current) {
          dashboardScrollDebug("restore-retry-cancelled-by-user");
          finishRestore();
          return;
        }

        const aligned = alignCurrentLessonIntoView("auto");
        if (aligned) {
          followUpTimer = window.setTimeout(() => {
            alignCurrentLessonIntoView("auto");
            finishRestore();
          }, 180);
          return;
        }

        if (retryCount >= MAX_RETRY_FRAMES) {
          dashboardScrollDebug("restore-retry-maxed-fallback-jump", {
            retryCount,
            currentLessonId,
          });
          jumpToCurrentLesson("auto");
          finishRestore();
          return;
        }

        retryCount += 1;
        retryRaf = window.requestAnimationFrame(retryAlignCurrentLesson);
      };

      retryRaf = window.requestAnimationFrame(retryAlignCurrentLesson);
    }

    if (!restoredFromStorage && !currentLessonId) {
      dashboardScrollDebug("restore-no-stored-and-no-current-lesson");
      finishRestore();
    }

    return () => {
      cancelRetry();
      if (followUpTimer !== null) {
        window.clearTimeout(followUpTimer);
      }
      if (settleTimer !== null) {
        window.clearTimeout(settleTimer);
      }
    };
  }, [
    alignCurrentLessonIntoView,
    currentLessonId,
    jumpToCurrentLesson,
    launchUnits,
    pathname,
    progressLoaded,
    getCurrentLessonTarget,
    readCurrentDashboardScrollTop,
    scrollDashboardTo,
  ]);

  useEffect(() => {
    const measureVisibility = () => {
      jumpMeasureRafRef.current = null;

      if (!currentLessonId) {
        setShowJumpToCurrent(false);
        setJumpButtonBottomOffset(DEFAULT_JUMP_BUTTON_BOTTOM_OFFSET);
        return;
      }

      const lessonNode = lessonNodeRefs.current[currentLessonId];
      const fallbackUnit = launchUnits.find((unit) =>
        unit.lessons.some((lesson) => lesson.id === currentLessonId),
      );
      const fallbackSection = fallbackUnit ? unitSectionRefs.current[fallbackUnit.id] : null;
      const target = lessonNode ?? fallbackSection;

      if (!target) {
        setShowJumpToCurrent(false);
        setJumpButtonBottomOffset(DEFAULT_JUMP_BUTTON_BOTTOM_OFFSET);
        return;
      }

      setShowJumpToCurrent(isOutsideVisibleArea(target, 120, 120));

      const howItWorksFloat = document.querySelector<HTMLElement>("[data-how-it-works-float='true']");
      let nextBottomOffset = DEFAULT_JUMP_BUTTON_BOTTOM_OFFSET;
      if (howItWorksFloat) {
        const rect = howItWorksFloat.getBoundingClientRect();
        const isVisible = rect.width > 0 && rect.height > 0 && rect.bottom > 0 && rect.top < window.innerHeight;
        if (isVisible) {
          nextBottomOffset = Math.max(
            DEFAULT_JUMP_BUTTON_BOTTOM_OFFSET,
            window.innerHeight - rect.top + 12,
          );
        }
      }
      setJumpButtonBottomOffset((previous) =>
        Math.abs(previous - nextBottomOffset) < 1 ? previous : nextBottomOffset,
      );
    };

    const onScrollOrResize = () => {
      if (jumpMeasureRafRef.current !== null) return;
      jumpMeasureRafRef.current = window.requestAnimationFrame(measureVisibility);
    };

    measureVisibility();
    window.addEventListener("scroll", onScrollOrResize, { passive: true });
    window.addEventListener("resize", onScrollOrResize);
    window.addEventListener(HOW_IT_WORKS_LAYOUT_CHANGE_EVENT, onScrollOrResize);

    return () => {
      window.removeEventListener("scroll", onScrollOrResize);
      window.removeEventListener("resize", onScrollOrResize);
      window.removeEventListener(HOW_IT_WORKS_LAYOUT_CHANGE_EVENT, onScrollOrResize);
      if (jumpMeasureRafRef.current !== null) {
        window.cancelAnimationFrame(jumpMeasureRafRef.current);
        jumpMeasureRafRef.current = null;
      }
    };
  }, [currentLessonId, launchUnits]);

  if (launchUnits.length === 0) return null;

  return (
    <div className="relative w-full max-w-2xl mx-auto pt-4">
      {isDevelopmentBuild && (
        <div className="mb-4 flex justify-end">
          <button
            type="button"
            onClick={() => {
              setForceUnlockAllLessons((previous) => {
                const next = !previous;
                try {
                  if (next) {
                    window.localStorage.setItem(DEV_UNLOCK_ALL_LESSONS_KEY, "1");
                  } else {
                    window.localStorage.removeItem(DEV_UNLOCK_ALL_LESSONS_KEY);
                  }
                } catch {
                  // Ignore storage failures.
                }
                return next;
              });
            }}
            className={`rounded-lg border px-3 py-2 text-xs font-semibold transition ${
              forceUnlockAllLessons
                ? "border-emerald-300/60 bg-emerald-500/20 text-emerald-100"
                : "border-white/20 bg-white/5 text-white/80 hover:bg-white/10"
            }`}
          >
            {forceUnlockAllLessons ? copy.devUnlockOn : copy.devUnlockOff}
          </button>
        </div>
      )}
      <div
        ref={pathContainerRef}
        data-path-container="true"
        onMouseDown={(event) => {
          if (!expandedLessonId) return;
          const target = event.target;
          if (!(target instanceof HTMLElement)) return;
          if (target.closest("[data-path-lesson-node='true']")) return;
          if (target.closest("[data-path-lesson-preview='true']")) return;
          setExpandedLessonId(null);
        }}
        onTouchStart={(event) => {
          if (!expandedLessonId) return;
          const target = event.target;
          if (!(target instanceof HTMLElement)) return;
          if (target.closest("[data-path-lesson-node='true']")) return;
          if (target.closest("[data-path-lesson-preview='true']")) return;
          setExpandedLessonId(null);
        }}
      >
        <div className="space-y-16">
          {launchUnits.map((unit) => (
            <section
              key={unit.id}
              ref={(node) => {
                registerUnitSectionRef(unit.id, node);
              }}
              data-unit-section={unit.id}
            >
              <UnitCard
                unit={unit}
                expanded={expandedUnitId === unit.id}
                onToggle={() => {
                  setExpandedUnitId((previous) => (previous === unit.id ? null : unit.id));
                }}
                statusLabel={getResolvedUnitLabel(unit, copy)}
                progressLabel={`${unit.completedCount}/${unit.lessons.length} ${copy.lessonsLabel}`}
                locked={!unit.unlocked}
                copy={copy}
                locale={locale}
              />

              <div className="mt-6">
                <UnitPath
                  unit={unit}
                  expandedLessonId={expandedLessonId}
                  connectorUnlockingLessonIds={connectorUnlockingLessonIds}
                  nodeUnlockingLessonIds={nodeUnlockingLessonIds}
                  nodeJustUnlockedLessonIds={nodeJustUnlockedLessonIds}
                  previewCardRef={previewCardRef}
                  onRegisterLessonNode={registerLessonNodeRef}
                  onSelectLesson={(lesson) => {
                    if (lesson.status === "locked") return;
                    if (connectorUnlockingLessonIds[lesson.id]) return;
                    if (nodeUnlockingLessonIds[lesson.id]) return;
                    if (nodeJustUnlockedLessonIds[lesson.id]) return;
                    setExpandedLessonId((previous) => (previous === lesson.id ? null : lesson.id));
                  }}
                  onStartLesson={(lessonId) => {
                    const lessonHref = `/train/lesson/${lessonId}`;
                    emitNavigationLoadingStart();
                    router.push(lessonHref);
                  }}
                  copy={copy}
                  locale={locale}
                  connectorStyle={connectorStyle}
                />
              </div>
            </section>
          ))}
        </div>

      </div>

      {showJumpToCurrent && (
        <button
          type="button"
          onClick={() => {
            jumpToCurrentLesson("smooth");
          }}
          className="fixed right-6 z-40 rounded-full border border-red-400/50 bg-red-500/20 px-4 py-2 text-sm font-semibold text-red-100 shadow-lg backdrop-blur transition-[bottom] duration-200 hover:bg-red-500/30"
          style={{ bottom: `${jumpButtonBottomOffset}px` }}
        >
          {copy.jumpToCurrentLesson}
        </button>
      )}
    </div>
  );
}
