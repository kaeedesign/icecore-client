// The emoji picker, next to the GIF one in every chat: search, the ones used lately, and categories. Picking one puts it
// where the cursor is in the message, and the picker stays open for more.
import { Apple, Car, Clock, Dog, Flag, Gamepad2, Heart, Lamp, Search, Smile, Hand, X, createElement, type IconNode } from 'lucide';

type Category = { id: string; label: string; icon: IconNode; list: string };
// Each emoji with a few words to find it by, "emoji words" separated by ";".
const CATEGORIES: Category[] = [
  { id: 'smileys', label: 'Smileys', icon: Smile, list: '😀 grin smile happy;😃 smile happy;😄 smile laugh;😁 grin teeth;😆 laugh lol;😅 sweat laugh nervous;🤣 rofl laugh;😂 joy laugh tears lol;🙂 slight smile;🙃 upside down;😉 wink;😊 blush smile;😇 angel innocent;🥰 love hearts;😍 heart eyes love;🤩 star struck wow;😘 kiss;😗 kiss;😚 kiss;😋 yum tasty;😛 tongue;😜 wink tongue crazy;🤪 zany crazy;😝 tongue;🤑 money;🤗 hug;🤭 oops giggle;🤫 shh quiet;🤔 think hmm;🤐 zip mouth;🤨 raised eyebrow sus;😐 neutral meh;😑 expressionless;😶 no mouth;😏 smirk;😒 unamused;🙄 eye roll;😬 grimace awkward;😮‍💨 exhale sigh;🤥 lying;😌 relieved;😔 pensive sad;😪 sleepy;🤤 drool;😴 sleep zzz;😷 mask sick;🤒 sick fever;🤕 hurt;🤢 nausea sick;🤮 vomit;🤧 sneeze;🥵 hot;🥶 cold freezing;🥴 woozy drunk;😵 dizzy;😵‍💫 spiral dizzy;🤯 mind blown;🤠 cowboy;🥳 party celebrate;🥸 disguise;😎 cool sunglasses;🤓 nerd;🧐 monocle;😕 confused;😟 worried;🙁 frown sad;😮 wow open mouth;😯 hushed;😲 astonished shocked;😳 flushed embarrassed;🥺 pleading puppy eyes;🥹 holding tears;😦 frown;😧 anguished;😨 fearful scared;😰 anxious sweat;😥 sad relieved;😢 cry sad tear;😭 sob crying;😱 scream fear;😖 confounded;😣 persevere;😞 disappointed;😓 sweat;😩 weary;😫 tired;🥱 yawn bored;😤 triumph huff;😡 angry rage mad;😠 angry mad;🤬 cursing swear;😈 devil smile;👿 devil angry;💀 skull dead lol;☠️ skull crossbones;💩 poop;🤡 clown;👹 ogre;👺 goblin;👻 ghost;👽 alien;👾 space invader game;🤖 robot;😺 cat smile;😸 cat grin;😹 cat joy;😻 cat love;😼 cat smirk;😽 cat kiss;🙀 cat scared;😿 cat cry;😾 cat angry' },
  { id: 'people', label: 'People', icon: Hand, list: '👋 wave hi hello;🤚 hand;✋ hand stop high five;🖖 vulcan;👌 ok;🤌 pinched italian;🤏 pinch small;✌️ peace victory;🤞 fingers crossed luck;🫰 snap heart;🤟 love you;🤘 rock metal;🤙 call me shaka;👈 left point;👉 right point;👆 up point;👇 down point;☝️ point up;🫵 you point;👍 thumbs up like yes;👎 thumbs down dislike no;✊ fist;👊 punch fist bump;🤛 fist left;🤜 fist right;👏 clap applause;🙌 raise hands hooray;🫶 heart hands love;👐 open hands;🤲 palms;🤝 handshake deal;🙏 pray please thanks;✍️ write;💅 nails sassy;💪 muscle strong flex;🦾 robot arm;🧠 brain smart;👀 eyes look;👁️ eye;👅 tongue;👄 mouth lips;🫦 bite lip;👶 baby;🧒 child;👦 boy;👧 girl;🧑 person;👨 man;👩 woman;🧓 older;👴 old man;👵 old woman;🙋 raise hand;🙇 bow;🤦 facepalm;🤷 shrug idk;💁 tipping hand;🙅 no gesture;🙆 ok gesture;🧏 deaf;💃 dance;🕺 dance man;🏃 run;🚶 walk;🧍 stand;🧎 kneel;🥷 ninja;🦸 superhero;🦹 villain;🧙 wizard mage;🧚 fairy;🧛 vampire;🧜 merperson;🧝 elf;🧞 genie;🧟 zombie;👑 crown king queen;🎩 top hat;🧢 cap;👓 glasses;🕶️ sunglasses' },
  { id: 'nature', label: 'Animals & nature', icon: Dog, list: '🐶 dog puppy;🐱 cat kitty;🐭 mouse;🐹 hamster;🐰 rabbit bunny;🦊 fox;🐻 bear;🐼 panda;🐻‍❄️ polar bear;🐨 koala;🐯 tiger;🦁 lion;🐮 cow;🐷 pig;🐸 frog;🐵 monkey;🙈 see no evil monkey;🙉 hear no evil;🙊 speak no evil;🐔 chicken;🐧 penguin;🐦 bird;🐤 chick;🦆 duck;🦅 eagle;🦉 owl;🦇 bat;🐺 wolf;🐗 boar;🐴 horse;🦄 unicorn;🐝 bee;🐛 bug;🦋 butterfly;🐌 snail;🐞 ladybug;🐜 ant;🕷️ spider;🦂 scorpion;🐢 turtle;🐍 snake;🦎 lizard;🐙 octopus;🦑 squid;🦀 crab;🐠 fish;🐟 fish;🐬 dolphin;🐳 whale;🦈 shark;🐊 crocodile;🐘 elephant;🦒 giraffe;🦘 kangaroo;🐑 sheep;🐐 goat;🐈 cat;🐈‍⬛ black cat;🐕 dog;🐉 dragon;🦖 dinosaur t-rex;🌵 cactus;🎄 christmas tree;🌲 tree pine;🌳 tree;🌴 palm;🌱 sprout plant;🌿 herb;🍀 clover luck;🍁 maple leaf;🍂 leaves autumn;🍄 mushroom;🌷 tulip flower;🌹 rose flower;🌻 sunflower;🌸 blossom sakura;💐 bouquet;🌍 earth world;🌙 moon night;⭐ star;🌟 glowing star;✨ sparkles;⚡ lightning zap;🔥 fire lit;🌈 rainbow;☀️ sun;⛅ cloud sun;☁️ cloud;🌧️ rain;⛈️ storm;❄️ snow snowflake;☃️ snowman;💧 drop water;🌊 wave ocean' },
  { id: 'food', label: 'Food & drink', icon: Apple, list: '🍏 green apple;🍎 apple;🍐 pear;🍊 orange;🍋 lemon;🍌 banana;🍉 watermelon;🍇 grapes;🍓 strawberry;🫐 blueberries;🍒 cherries;🍑 peach;🥭 mango;🍍 pineapple;🥥 coconut;🥝 kiwi;🍅 tomato;🥑 avocado;🥦 broccoli;🥕 carrot;🌽 corn;🌶️ pepper hot;🥔 potato;🍞 bread;🥐 croissant;🥨 pretzel;🧀 cheese;🥚 egg;🍳 cooking egg;🥓 bacon;🥩 steak meat;🍗 chicken leg;🍖 meat bone;🌭 hot dog;🍔 burger;🍟 fries;🍕 pizza;🥪 sandwich;🌮 taco;🌯 burrito;🥗 salad;🍝 spaghetti pasta;🍜 ramen noodles;🍣 sushi;🍤 shrimp;🍙 rice ball;🍚 rice;🍦 ice cream;🍩 donut;🍪 cookie;🎂 cake birthday;🍰 cake;🧁 cupcake;🍫 chocolate;🍬 candy;🍭 lollipop;🍯 honey;🍿 popcorn;🥤 drink soda;🧋 bubble tea;☕ coffee;🍵 tea;🍺 beer;🍻 cheers beers;🥂 cheers;🍷 wine;🥃 whiskey;🍹 cocktail;🧃 juice;🥛 milk;🧊 ice' },
  { id: 'activities', label: 'Games & activities', icon: Gamepad2, list: '🎮 game controller gaming;🕹️ joystick arcade;👾 space invader;🎲 dice;♟️ chess;🧩 puzzle;🎯 target bullseye;🏆 trophy win;🥇 gold first;🥈 silver second;🥉 bronze third;🏅 medal;🎖️ military medal;⚽ soccer football;🏀 basketball;🏈 american football;⚾ baseball;🎾 tennis;🏐 volleyball;🏓 ping pong;🏸 badminton;🥊 boxing;🥋 martial arts;⛳ golf;⛸️ ice skate;🎣 fishing;🎿 ski;🛹 skateboard;🏹 bow arrow;🗡️ dagger sword;⚔️ swords fight;🛡️ shield;🪓 axe;⛏️ pickaxe mine;🔨 hammer;🎨 art paint;🎬 movie clapper;🎤 mic sing;🎧 headphones music;🎼 music score;🎹 piano;🥁 drum;🎸 guitar;🎷 sax;🎺 trumpet;🎻 violin;🎉 party tada;🎊 confetti;🎈 balloon;🎁 gift present;🎀 ribbon;🎃 pumpkin halloween;🎆 fireworks;🎇 sparkler;🪄 magic wand;🃏 joker card' },
  { id: 'travel', label: 'Travel & places', icon: Car, list: '🚗 car;🚕 taxi;🚙 suv;🚌 bus;🏎️ race car;🚓 police;🚑 ambulance;🚒 fire truck;🚚 truck;🚜 tractor;🏍️ motorcycle;🚲 bike;🛴 scooter;🚂 train;🚀 rocket launch;🛸 ufo;✈️ plane;🚁 helicopter;⛵ sailboat;🚢 ship;⚓ anchor;🗺️ map;🧭 compass;🏔️ mountain snow;⛰️ mountain;🌋 volcano;🏕️ camping;🏖️ beach;🏝️ island;🏜️ desert;🏠 house home;🏡 house garden;🏰 castle;🏯 japanese castle;🗼 tower;🗽 statue liberty;⛪ church;🕌 mosque;⛩️ shrine;🌃 night city;🌆 city sunset;🌉 bridge night;🎡 ferris wheel;🎢 roller coaster;🎠 carousel;⛲ fountain;🌅 sunrise;🌄 sunrise mountains;🌌 milky way galaxy;🏳️ white flag;🏁 finish flag race' },
  { id: 'objects', label: 'Objects', icon: Lamp, list: '⌚ watch;📱 phone;💻 laptop;⌨️ keyboard;🖥️ computer pc;🖱️ mouse;💾 save floppy;💿 cd;📷 camera;📸 camera flash photo;🎥 video camera;📺 tv;📻 radio;🔋 battery;🔌 plug;💡 idea bulb;🔦 flashlight;🕯️ candle;🧯 extinguisher;💸 money flying;💵 dollar;💰 money bag;💎 diamond gem;⚖️ scales;🔧 wrench;🪛 screwdriver;⚙️ gear settings;🧱 brick block;⛓️ chains;🧲 magnet;🔫 water gun;💣 bomb;🧨 dynamite tnt;🔪 knife;🔮 crystal ball;🧿 nazar;💈 barber;🔭 telescope;🔬 microscope;💊 pill;💉 syringe;🧬 dna;🦠 microbe;🧹 broom;🧺 basket;🧻 toilet paper;🚽 toilet;🛏️ bed;🛋️ couch;🚪 door;🪟 window;🔑 key;🗝️ old key;🔒 lock;🔓 unlock;📦 package box;📫 mailbox;✉️ envelope mail;📝 memo note;📚 books;📖 book;🔖 bookmark;📎 paperclip;✂️ scissors;📌 pin;📍 pin location;🗑️ trash;📅 calendar;⏰ alarm;⏳ hourglass time' },
  { id: 'symbols', label: 'Symbols', icon: Heart, list: '❤️ red heart love;🧡 orange heart;💛 yellow heart;💚 green heart;💙 blue heart;💜 purple heart;🖤 black heart;🤍 white heart;🤎 brown heart;💔 broken heart;❤️‍🔥 heart fire;💕 two hearts;💞 revolving hearts;💓 beating heart;💗 growing heart;💖 sparkling heart;💘 heart arrow;💝 heart ribbon;💯 hundred 100;💢 anger;💥 boom collision;💫 dizzy star;💦 sweat drops;💨 dash wind;🕳️ hole;💬 speech chat;💭 thought;💤 zzz sleep;✅ check yes done;☑️ check box;✔️ check;❌ x no cross;❎ x box;➕ plus;➖ minus;➗ divide;✖️ multiply;❓ question;❗ exclamation;‼️ double exclamation;⁉️ interrobang;⚠️ warning;🚫 forbidden no;⛔ no entry;🔞 18;♻️ recycle;🔰 beginner;⭕ circle;🔴 red circle;🟠 orange circle;🟡 yellow circle;🟢 green circle;🔵 blue circle;🟣 purple circle;⚫ black circle;⚪ white circle;🟥 red square;🟩 green square;🟦 blue square;🔶 orange diamond;🔷 blue diamond;▶️ play;⏸️ pause;⏹️ stop;⏺️ record;⏭️ next;🔁 repeat;🔀 shuffle;🔊 loud;🔇 mute;🔔 bell;🔕 no bell;🎵 note music;🎶 notes music;➡️ right arrow;⬅️ left arrow;⬆️ up arrow;⬇️ down arrow;🔝 top;🆗 ok;🆕 new;🆒 cool;🆓 free;🆘 sos;™️ tm;©️ copyright;#️⃣ hash;0️⃣ zero;1️⃣ one;2️⃣ two;3️⃣ three' },
  { id: 'flags', label: 'Flags', icon: Flag, list: '🇵🇱 poland polska;🇬🇧 uk britain;🇺🇸 usa america;🇩🇪 germany;🇫🇷 france;🇪🇸 spain;🇮🇹 italy;🇺🇦 ukraine;🇨🇿 czech;🇸🇰 slovakia;🇱🇹 lithuania;🇳🇱 netherlands;🇧🇪 belgium;🇸🇪 sweden;🇳🇴 norway;🇫🇮 finland;🇩🇰 denmark;🇮🇪 ireland;🇵🇹 portugal;🇬🇷 greece;🇹🇷 turkey;🇷🇴 romania;🇭🇺 hungary;🇦🇹 austria;🇨🇭 switzerland;🇨🇦 canada;🇲🇽 mexico;🇧🇷 brazil;🇦🇷 argentina;🇯🇵 japan;🇰🇷 korea;🇨🇳 china;🇮🇳 india;🇦🇺 australia;🇿🇦 south africa;🏳️‍🌈 rainbow pride;🏴‍☠️ pirate;🏁 checkered race;🚩 red flag;🎌 crossed flags' },
];
const RECENT_KEY = 'emojiRecent';
const recent = (): string[] => { try { const list = JSON.parse(localStorage.getItem(RECENT_KEY) ?? '[]'); return Array.isArray(list) ? list.filter((item) => typeof item === 'string').slice(0, 32) : []; } catch { return []; } };
const remember = (emoji: string) => { try { localStorage.setItem(RECENT_KEY, JSON.stringify([emoji, ...recent().filter((item) => item !== emoji)].slice(0, 32))); } catch { /* Not kept. */ } };
const parsed = CATEGORIES.map((category) => ({ ...category, items: category.list.split(';').map((entry) => { const [emoji, ...words] = entry.trim().split(' '); return { emoji, words: words.join(' ') }; }) }));

function make<K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text = '') {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text) element.textContent = text;
  return element;
}
const icon = (node: IconNode, size = 14) => createElement(node, { width: size, height: size, 'aria-hidden': 'true' });

/** Every emoji by category, for the Friends page in the game. */
export const emojiCategories = () => parsed.map((category) => ({ id: category.id, label: category.label, items: category.items }));

let openPicker: { element: HTMLElement; close: () => void } | undefined;

/** Puts text where the cursor is in a message box, as if typed. */
function insert(input: HTMLInputElement | HTMLTextAreaElement, text: string) {
  const start = input.selectionStart ?? input.value.length;
  const end = input.selectionEnd ?? start;
  if (input.maxLength > 0 && input.value.length - (end - start) + text.length > input.maxLength) return;
  input.setRangeText(text, start, end, 'end');
  input.dispatchEvent(new Event('input', { bubbles: true }));
}

/** The picker over `anchor`, putting emoji into `input`. A second press closes it. */
export function emojiPicker(anchor: HTMLElement, input: HTMLInputElement | HTMLTextAreaElement) {
  if (openPicker) { const same = openPicker.element.dataset.for === anchor.dataset.emojiFor; openPicker.close(); if (same) return; }
  const element = make('div', 'gif-picker emoji-picker');
  element.dataset.for = anchor.dataset.emojiFor ?? '';
  element.setAttribute('role', 'dialog');
  element.setAttribute('aria-label', 'Emoji');
  const top = make('div', 'gif-search');
  top.append(icon(Search, 15));
  const search = make('input');
  search.placeholder = 'Search emoji';
  search.maxLength = 40;
  search.setAttribute('aria-label', 'Search emoji');
  const close = make('button', 'gif-close');
  close.type = 'button';
  close.setAttribute('aria-label', 'Close');
  close.append(icon(X, 14));
  top.append(search, close);
  const tabs = make('div', 'emoji-tabs');
  const scroller = make('div', 'gif-scroll emoji-scroll');
  element.append(top, tabs, scroller);

  const sections = new Map<string, HTMLElement>();
  const tabButtons = new Map<string, HTMLButtonElement>();
  const cell = (emoji: string, words = '') => {
    const button = make('button', 'emoji-cell', emoji);
    button.type = 'button';
    button.title = words ? `${emoji} ${words.split(' ')[0]}` : emoji;
    button.addEventListener('click', () => { insert(input, emoji); remember(emoji); });
    return button;
  };
  const section = (id: string, label: string, items: Array<{ emoji: string; words: string }>) => {
    const part = make('section', 'emoji-section');
    part.dataset.id = id;
    const grid = make('div', 'emoji-grid');
    grid.append(...items.map((item) => cell(item.emoji, item.words)));
    part.append(make('div', 'gif-label', label), grid);
    sections.set(id, part);
    return part;
  };
  const tab = (id: string, label: string, node: IconNode) => {
    const button = make('button', 'emoji-tab');
    button.type = 'button';
    button.title = label;
    button.setAttribute('aria-label', label);
    button.append(icon(node, 15));
    button.addEventListener('click', () => { search.value = ''; paint(); sections.get(id)?.scrollIntoView({ block: 'start' }); });
    tabButtons.set(id, button);
    tabs.append(button);
  };
  tab('recent', 'Used lately', Clock);
  for (const category of parsed) tab(category.id, category.label, category.icon);

  const paint = () => {
    const wanted = search.value.trim().toLowerCase();
    scroller.replaceChildren();
    sections.clear();
    if (wanted) {
      const found = parsed.flatMap((category) => category.items).filter((item) => item.words.includes(wanted) || item.emoji === wanted);
      if (found.length) scroller.append(section('found', `Results for “${search.value.trim()}”`, found));
      else scroller.append(make('p', 'gif-status', 'No emoji found.'));
      return;
    }
    const used = recent();
    if (used.length) scroller.append(section('recent', 'Used lately', used.map((emoji) => ({ emoji, words: parsed.flatMap((category) => category.items).find((item) => item.emoji === emoji)?.words ?? '' }))));
    for (const category of parsed) scroller.append(section(category.id, category.label, category.items));
    markTab();
  };
  // The tab of the part being looked at lights up.
  const markTab = () => {
    let current = '';
    for (const [id, part] of sections) if (part.offsetTop - scroller.offsetTop <= scroller.scrollTop + 8) current = id;
    current ||= sections.keys().next().value ?? '';
    for (const [id, button] of tabButtons) button.setAttribute('aria-pressed', String(id === current));
  };
  scroller.addEventListener('scroll', markTab, { passive: true });
  search.addEventListener('input', paint);
  search.addEventListener('keydown', (event) => {
    // Enter puts in the first one found.
    if (event.key === 'Enter') { event.preventDefault(); scroller.querySelector<HTMLButtonElement>('.emoji-cell')?.click(); }
  });

  const outside = (event: MouseEvent) => { if (!element.contains(event.target as Node) && !anchor.contains(event.target as Node)) shut(); };
  const escape = (event: KeyboardEvent) => { if (event.key === 'Escape') { event.stopPropagation(); shut(); } };
  const shut = () => {
    if (openPicker?.element !== element) return;
    openPicker = undefined;
    document.removeEventListener('mousedown', outside, true);
    document.removeEventListener('keydown', escape, true);
    element.classList.remove('open');
    anchor.classList.remove('active');
    setTimeout(() => element.remove(), 200);
  };
  close.addEventListener('click', shut);
  document.addEventListener('mousedown', outside, true);
  document.addEventListener('keydown', escape, true);
  openPicker = { element, close: shut };

  (anchor.closest('.chat-composer') ?? anchor.parentElement)?.append(element);
  anchor.classList.add('active');
  requestAnimationFrame(() => element.classList.add('open'));
  paint();
  search.focus();
}

let made = 0;
/** The smiley button that opens the picker for a message box. */
export function emojiButton(input: HTMLInputElement | HTMLTextAreaElement) {
  const button = make('button', 'chat-emoji');
  button.type = 'button';
  button.title = 'Emoji';
  button.setAttribute('aria-label', 'Emoji');
  button.dataset.emojiFor = String(++made);
  button.append(icon(Smile, 18));
  button.addEventListener('click', () => emojiPicker(button, input));
  return button;
}
