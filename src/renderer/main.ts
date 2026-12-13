import { friendlyError } from '../shared/errors';
import { Server } from 'lucide';
import { installColorPicker } from './color-picker';
import { showServers } from './servers';
import { Maximize2, Megaphone } from 'lucide';
import { ArrowLeft, ArrowRight, Boxes, Check, ChevronDown, Crown, Download, Eye, EyeOff, FolderOpen, Globe, LayoutGrid, IdCard, Image as ImageIcon, List, MoreHorizontal, Package, Pause, Pencil, Play, Plus, Search, Settings, Shirt, Trash, Users, X, createElement } from 'lucide';
import { SkinViewer, WalkingAnimation } from 'skinview3d';
import { askChoice, askConfirm, showMessage } from './dialog';
import { dropFiles, showFiles } from './instance-files';
import { applyAppearance, renderAppearance } from './appearance';
import { startDock } from './dock';
import { ago, communityHighlights, faceOf, myPlus, openCommunityPost, plusIcon, setCommunityVisible, shareToCommunity } from './community';
import { startUpdateGate } from './update';
import { renderSpaceCleaner, showRecap, showShaderDoctor } from './extras';
import { renderFpsHistory } from './fps';
import { askBisectRound, showBisect } from './bisect-ui';
import { mediaGrid, newsComposer, renderDevlog } from './news-extras';
import { pickInstanceImage } from './instance-look';
import { renderWorldMap } from './world-map';
import { openSimilarMods, sparkleIcon } from './similar-mods';
import { announceAchievements, faceOf as skinFace, renderProfile } from './profile';
import { startFriends } from './friends';
import { startUiPolish } from './ui-polish';
import { startNotifications } from './notify';
import { showIsland, startIsland } from './island';
import { setIslandActions } from './island-actions';
import { renderSoulSettings, soulLaunched, soulProgress, soulSkin, startIslandSoul } from './island-soul';
import { SOUND_THEMES, onMelody, playUiClick, setSoundTheme, soundChoices, soundOn, soundTheme } from './island-sound';
import { startDevPanel } from './devpanel';
import { startSettingsUi } from './settings-ui';
import { joinHostedWorld, renderHostPage, type HostTools } from './hosting';
import { renderShop, startEconomy } from './economy';
import { renderSharedSettings } from './shared-settings';
import { startScreenshotEditor, type ScreenshotEditor } from './screenshot-editor';
import { startClipsUi } from './clips-ui';
import { startMic } from './mic';
import { animateAvatar, crashOnIsland, startSmartTools, tuneAfterSession } from './smart-tools';
import { startSocialExtras } from './social-extras';
import type { IconNode } from 'lucide';
import type { AccountSummary, CapeOption, GameScreenshot, InstanceDetails, InstanceSection, LauncherBootstrap, LauncherInstance, LauncherSettings, MarketplaceCategory, MarketplaceLoader, ModFile, ModProblem, ModpackPreview, PerformanceProfile, CrashNotice, WorldWithBackups, ModrinthProject, ModrinthVersion, NewsPost, SkinAsset, VersionChoice } from '../shared/types';
applyAppearance();
type IconName = 'servers' | 'play' | 'instances' | 'versions' | 'skins' | 'settings' | 'gallery' | 'community' | 'mods' | 'chevron-down' | 'plus' | 'close' | 'folder' | 'search' | 'arrow-left' | 'arrow-right' | 'check' | 'download' | 'pause' | 'tiles' | 'eye' | 'eye-off' | 'list' | 'more-horizontal' | 'trash' | 'pencil' | 'crown' | 'id-card' | 'host' | 'expand';

const byId = <T extends HTMLElement = HTMLElement>(id: string) => {
  const element = document.getElementById(id);
  if (!element) throw new Error(`Missing launcher element: ${id}`);
  return element as T;
};

const UI_SOUNDS_KEY = 'icecore.interfaceSounds';
const UI_CLICK_SOUND_URLS = [
  new URL('./assets/click-high.mp3', import.meta.url).href,
  new URL('./assets/click-low.mp3', import.meta.url).href,
];
const UI_ACTION_SOUND_URLS = [
  new URL('./assets/mixkit-fairy-water-spell-863.wav', import.meta.url).href,
  new URL('./assets/export_success.mp3', import.meta.url).href,
];
const UI_CLICK_SOURCE_OFFSETS = [.125, .245] as const;
let uiAudioContext: AudioContext | undefined;
let uiClickStep = 0;
const uiClickAudioLoading: Array<Promise<AudioBuffer> | undefined> = [];
const uiClickAudioData: Array<Promise<ArrayBuffer> | undefined> = [];
const uiActionAudioLoading: Array<Promise<AudioBuffer> | undefined> = [];
const uiActionAudioData: Array<Promise<ArrayBuffer> | undefined> = [];

function getInterfaceAudioContext() {
  if (typeof window.AudioContext !== 'function') return undefined;
  return uiAudioContext ?? (uiAudioContext = new AudioContext());
}

function loadInterfaceClickData(index: number) {
  const cached = uiClickAudioData[index];
  if (cached) return cached;
  const loading = fetch(UI_CLICK_SOUND_URLS[index])
    .then((response) => {
      if (!response.ok) throw new Error('Interface click sound is unavailable.');
      return response.arrayBuffer();
    });
  uiClickAudioData[index] = loading;
  void loading.catch(() => {
    if (uiClickAudioData[index] === loading) uiClickAudioData[index] = undefined;
  });
  return loading;
}

function loadInterfaceClick(index: number, context: AudioContext) {
  const cached = uiClickAudioLoading[index];
  if (cached) return cached;
  const loading = loadInterfaceClickData(index).then((audio) => context.decodeAudioData(audio.slice(0)));
  uiClickAudioLoading[index] = loading;
  void loading.catch(() => {
    if (uiClickAudioLoading[index] === loading) uiClickAudioLoading[index] = undefined;
  });
  return loading;
}

function loadInterfaceActionData(index: number) {
  const cached = uiActionAudioData[index];
  if (cached) return cached;
  const loading = fetch(UI_ACTION_SOUND_URLS[index]).then((response) => {
    if (!response.ok) throw new Error('Interface action sound is unavailable.');
    return response.arrayBuffer();
  });
  uiActionAudioData[index] = loading;
  void loading.catch(() => {
    if (uiActionAudioData[index] === loading) uiActionAudioData[index] = undefined;
  });
  return loading;
}

function loadInterfaceAction(index: number, context: AudioContext) {
  const cached = uiActionAudioLoading[index];
  if (cached) return cached;
  const loading = loadInterfaceActionData(index).then((audio) => context.decodeAudioData(audio.slice(0)));
  uiActionAudioLoading[index] = loading;
  void loading.catch(() => {
    if (uiActionAudioLoading[index] === loading) uiActionAudioLoading[index] = undefined;
  });
  return loading;
}

function playInterfaceAction(index: number, volume: number) {
  const context = getInterfaceAudioContext();
  if (!context) return;
  const ready = context.state === 'running' ? Promise.resolve() : context.resume();
  void Promise.all([loadInterfaceAction(index, context), ready]).then(([buffer]) => {
    if (context.state !== 'running') return;
    const source = context.createBufferSource();
    const gain = context.createGain();
    const startAt = context.currentTime;
    source.buffer = buffer;
    gain.gain.setValueAtTime(volume, startAt);
    source.connect(gain);
    gain.connect(context.destination);
    source.start(startAt);
  }).catch(() => undefined);
}

function playClickLayer(index: number, delay: number, volume: number, playbackRate: number) {
  const context = getInterfaceAudioContext();
  if (!context) return;
  const ready = context.state === 'running' ? Promise.resolve() : context.resume();
  void Promise.all([loadInterfaceClick(index, context), ready]).then(([buffer]) => {
    if (context.state !== 'running') return;
    const source = context.createBufferSource();
    const highpass = context.createBiquadFilter();
    const lowpass = context.createBiquadFilter();
    const gain = context.createGain();
    const startAt = context.currentTime + delay;
    const sourceOffset = Math.min(UI_CLICK_SOURCE_OFFSETS[index], buffer.duration * .6);
    const duration = Math.min(.18, buffer.duration - sourceOffset);
    source.buffer = buffer;
    source.playbackRate.setValueAtTime(playbackRate, startAt);
    highpass.type = 'highpass';
    highpass.frequency.setValueAtTime(170, startAt);
    highpass.Q.setValueAtTime(.5, startAt);
    lowpass.type = 'lowpass';
    lowpass.frequency.setValueAtTime(7200, startAt);
    lowpass.Q.setValueAtTime(.45, startAt);
    gain.gain.setValueAtTime(.0001, startAt);
    gain.gain.exponentialRampToValueAtTime(volume, startAt + .014);
    gain.gain.setValueAtTime(volume, startAt + Math.min(.045, duration * .35));
    gain.gain.exponentialRampToValueAtTime(.0001, startAt + duration);
    source.connect(highpass);
    highpass.connect(lowpass);
    lowpass.connect(gain);
    gain.connect(context.destination);
    source.start(startAt, sourceOffset, duration);
  }).catch(() => undefined);
}

/** Ordinary clicks use the synth click that matches the island and the friends panel. */
function playButtonClickSound() {
  playUiClick();
}
// The secret "Composer" achievement: a long run of clicks turns into a melody.
onMelody(() => achieve('melody'));

function playGameLaunchSound() {
  playInterfaceAction(0, .28);
}

function playInterfaceSuccessSound() {
  if (!soundOn('success')) return;
  playInterfaceAction(1, .42);
}

function playInterfaceSound(isLaunch = false) {
  const toggle = document.getElementById('uiSoundsToggle') as HTMLInputElement | null;
  if (!toggle?.checked) return;
  if (isLaunch) { if (soundOn('launch')) playGameLaunchSound(); }
  else playButtonClickSound();
}

function initializeInterfaceSounds() {
  const toggle = byId<HTMLInputElement>('uiSoundsToggle');
  document.getElementById('soundChoicesRow')?.querySelector('.setting-control')?.append(soundChoices());
  // The sound theme: the same moments in another family of sounds.
  const themeRow = document.getElementById('soundChoicesRow');
  if (themeRow) {
    const row = document.createElement('div');
    row.className = 'setting-row';
    row.innerHTML = '<div><div class="setting-label">Sound theme</div><div class="setting-help">The kind of sounds the launcher makes.</div></div><div class="setting-control"><div class="soul-chips" id="soundThemeChips"></div></div>';
    const chipsBox = row.querySelector<HTMLElement>('#soundThemeChips')!;
    for (const theme of SOUND_THEMES) {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = theme.label;
      button.dataset.value = theme.id;
      button.classList.toggle('active', soundTheme() === theme.id);
      button.addEventListener('click', () => {
        setSoundTheme(theme.id);
        chipsBox.querySelectorAll('button').forEach((other) => other.classList.toggle('active', other === button));
        playUiClick();
      });
      chipsBox.append(button);
    }
    themeRow.before(row);
  }
  try {
    toggle.checked = localStorage.getItem(UI_SOUNDS_KEY) !== 'false';
  } catch {
    toggle.checked = false;
  }
  const preloadSounds = () => {
    UI_CLICK_SOUND_URLS.forEach((_, index) => void loadInterfaceClickData(index).catch(() => undefined));
    UI_ACTION_SOUND_URLS.forEach((_, index) => void loadInterfaceActionData(index).catch(() => undefined));
  };
  if (toggle.checked) preloadSounds();
  toggle.addEventListener('change', () => {
    try {
      localStorage.setItem(UI_SOUNDS_KEY, String(toggle.checked));
    } catch {}
    if (toggle.checked) {
      preloadSounds();
      playInterfaceSound();
    }
  });
  document.addEventListener('click', (event) => {
    const target = event.target;
    if (!(target instanceof Element)) return;
    const button = target.closest<HTMLButtonElement>('button');
    if (!button || button.disabled) return;
    // These have their own sounds.
    if (button.id === 'playButton' || button.classList.contains('friends-tab') || button.classList.contains('friends-add-button')) return;
    const launchesGame = button.id === 'instanceDetailPlay' || button.classList.contains('instance-play');
    playInterfaceSound(launchesGame);
  });
}

const icons: Record<IconName, IconNode> = {
  servers: Server,
  host: Globe,
  expand: Maximize2,
  play: Play,
  instances: Boxes,
  versions: Package,
  list: List,
  'more-horizontal': MoreHorizontal,
  skins: Shirt,
  settings: Settings,
  gallery: ImageIcon,
  community: Users,
  mods: Package,
  'chevron-down': ChevronDown,
  plus: Plus,
  close: X,
  folder: FolderOpen,
  search: Search,
  'arrow-left': ArrowLeft,
  'arrow-right': ArrowRight,
  check: Check,
  download: Download,
  eye: Eye,
  'eye-off': EyeOff,
  trash: Trash,
  pencil: Pencil,
  crown: Crown,
  'id-card': IdCard,
  pause: Pause,
  tiles: LayoutGrid,
};
const navigationIcons: Record<string, IconName> = { play: 'play', instances: 'instances', mods: 'mods', versions: 'list', skins: 'skins', gallery: 'gallery', servers: 'servers', community: 'community', profile: 'id-card', settings: 'settings' };

/** Counts something toward an achievement and shows what it unlocked. */
function achieve(event: 'crashFixed' | 'bisectFound' | 'worldRestored' | 'sharedScreenshot' | 'serverJoined' | 'packFromLink' | 'melody' | 'easterEgg' | 'clip' | 'gift') {
  void window.launcher.achievementEvent(event).then((fresh) => announceAchievements(fresh, showToast)).catch(() => undefined);
}

function checkAchievements() {
  void window.launcher.playerProfile().then((profile) => announceAchievements(profile.fresh, showToast)).catch(() => undefined);
}

function makeIcon(icon: IconName, className = 'ui-icon', size = 16) {
  return createElement(icons[icon], { class: className, width: size, height: size, strokeWidth: 2, 'aria-hidden': 'true', focusable: 'false' });
}

function setButtonLabel(button: HTMLButtonElement, icon: IconName, label: string, iconClass = 'ui-icon') {
  button.classList.add('has-icon');
  button.replaceChildren(makeIcon(icon, iconClass), document.createTextNode(label));
}

function renderProfileName(name: string) {
  byId('profileName').textContent = name;
  byId('adminCrown').hidden = bootstrap?.isAdmin !== true;
}

function initializeIcons() {
  document.querySelectorAll<HTMLElement>('.nav-button[data-page]').forEach((button) => {
    const icon = navigationIcons[button.dataset.page as keyof typeof navigationIcons];
    if (icon) button.querySelector('.nav-icon')?.replaceChildren(makeIcon(icon, 'ui-icon', 17));
  });
  document.querySelectorAll<HTMLElement>('.profile-caret, .down-arrow').forEach((element) => element.replaceChildren(makeIcon('chevron-down', 'ui-icon', 14)));
  document.querySelectorAll<HTMLElement>('.account-add-icon, .plus').forEach((element) => element.replaceChildren(makeIcon('plus', 'ui-icon', 15)));
  document.querySelectorAll<HTMLElement>('.logout-icon').forEach((element) => element.replaceChildren(makeIcon('close', 'ui-icon', 15)));
  document.querySelectorAll<HTMLElement>('.play-symbol').forEach((element) => element.replaceChildren(makeIcon('play', 'ui-icon', 15)));
  byId('skinMotionToggle').replaceChildren(makeIcon('pause', 'ui-icon', 17));
  byId('adminCrown').replaceChildren(makeIcon('crown', 'ui-icon', 17));

  setButtonLabel(byId('instanceDetailPlay'), 'play', 'Play');
  setButtonLabel(byId('backToInstances'), 'arrow-left', 'All instances');
  setButtonLabel(byId('backToInstance'), 'arrow-left', 'Back to instance');
  setButtonLabel(byId('showModsFolder'), 'folder', 'Show folder');
  setButtonLabel(byId('showModsFolderBrowse'), 'folder', 'Show mods folder');
  setButtonLabel(byId('browseMarketplace'), 'search', 'Browse mods');
  setButtonLabel(byId('addModsFromPlay'), 'versions', 'Browse mods');
  setButtonLabel(byId('communityFromPlay'), 'community', 'Community');
  setButtonLabel(byId('hostFromPlay'), 'host', 'Host your world!');
  setButtonLabel(byId('importInstanceMod'), 'plus', 'Add .jar');
  setButtonLabel(byId('newPost'), 'plus', 'New post');
  setButtonLabel(byId('modrinthSearchButton'), 'search', 'Search');
  setButtonLabel(byId('modsSearchButton'), 'search', 'Search');
  setButtonLabel(byId('modsSearchButton'), 'search', 'Search');
  setButtonLabel(byId('marketplacePrevious'), 'arrow-left', '');
  setButtonLabel(byId('marketplaceNext'), 'arrow-right', '');
  setButtonLabel(byId('applySkinButton'), 'download', 'Apply to Minecraft');
  setButtonLabel(byId('chooseGameDirectory'), 'folder', 'Change');
  setButtonLabel(byId('chooseJava'), 'folder', 'Browse');
  setButtonLabel(byId('openGameDirectory'), 'folder', 'Open');
  setButtonLabel(byId('capePrevious'), 'arrow-left', '');
  setButtonLabel(byId('capeNext'), 'arrow-right', '');
  document.querySelectorAll<HTMLElement>('.add-skin-plus').forEach((element) => element.replaceChildren(makeIcon('plus', 'ui-icon', 22)));
  document.querySelectorAll<HTMLButtonElement>('.modal-close').forEach((button) => button.replaceChildren(makeIcon('close', 'ui-icon', 15)));
  document.querySelectorAll<HTMLElement>('.instance-image-edit-icon').forEach((element) => element.replaceChildren(makeIcon('pencil', 'ui-icon', 17)));
  byId('instanceSearchIcon').replaceChildren(makeIcon('search', 'ui-icon', 17));
  setButtonLabel(byId('addInstanceButton'), 'plus', 'Add instance');
  byId('modVersionBackdrop').addEventListener('click', (event) => {
    if (event.target === byId('modVersionBackdrop')) closeModVersionDrawer();
  });
  byId('modVersionBackdrop').addEventListener('wheel', (event) => {
    if (!byId('modVersionBackdrop').classList.contains('open')) return;
    event.preventDefault();
    const list = byId('modVersionList');
    const multiplier = event.deltaMode === WheelEvent.DOM_DELTA_LINE ? 16 : event.deltaMode === WheelEvent.DOM_DELTA_PAGE ? list.clientHeight : 1;
    smoothScrollModVersions(event.deltaY * multiplier);
  }, { passive: false });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && byId('modVersionBackdrop').classList.contains('open')) closeModVersionDrawer();
  });
}

let bootstrap: LauncherBootstrap | undefined;
let galleryRequest = 0;
let galleryScreenshots: GameScreenshot[] = [];
let screenshotObserver: IntersectionObserver | undefined;
const screenshotDataCache = new Map<string, Promise<string>>();
let screenshotViewerRequest = 0;
let screenshotViewerReturnFocus: HTMLElement | null = null;
let screenshotEditor: ScreenshotEditor | undefined;
/** True from the moment Minecraft starts until it closes. */
let gameIsRunning = false;
let skinAssets: SkinAsset[] = [];
let selectedSkinVariant: 'classic' | 'slim' = 'classic';
let skinViewer: SkinViewer | undefined;
let skinThumbViewer: SkinViewer | undefined;
let skinThumbCanvas: HTMLCanvasElement | undefined;
let skinThumbObserver: IntersectionObserver | undefined;
let skinInteractionViewer: SkinViewer | undefined;
let skinInteractionCanvas: HTMLCanvasElement | undefined;
let skinInteractionQueue: Promise<void> = Promise.resolve();
let skinInteractionRequest = 0;
let skinInteractionCapeUrl: string | null | undefined;
let activeSkinInteraction: { host: HTMLElement; thumbnail?: HTMLImageElement } | undefined;
let skinResizeObserver: ResizeObserver | undefined;
let skinLoadQueue: Promise<void> = Promise.resolve();
let skinThumbQueue: Promise<void> = Promise.resolve();
const skinThumbCache = new Map<string, Promise<string>>();
const capeThumbCache = new Map<string, Promise<string>>();
let skinPreviewRequest = 0;
let skinMotionEnabled = true;
let selectedInstanceVersion = '';
let selectedInstanceId = '';
let selectedInstanceLoader: LauncherSettings['loader'] = 'fabric';
let editingInstance: LauncherInstance | undefined;
let editedInstanceAvatar: string | null = null;
let editedInstanceBanner: string | null = null;
let instanceEditorDirty = false;
let selectedModpackFile: File | undefined;
let selectedModpackPreview: ModpackPreview | undefined;
let pendingInstanceDelete: LauncherInstance | undefined;
let instanceEditorReturnFocus: HTMLElement | null = null;
let instanceDeleteReturnFocus: HTMLElement | null = null;
let currentInstanceSection: InstanceSection = 'mods';
let instanceSectionRequest = 0;
let modVersionRequest = 0;
let modVersionReturnFocus: HTMLElement | null = null;
let modVersionScrollFrame = 0;
let modVersionScrollTarget = 0;
let marketplaceCategory: MarketplaceCategory = 'mod';
let marketplaceContext: { version: string; loader: LauncherSettings['loader']; instanceId: string } | undefined;
let marketplaceInstalledMods: ModFile[] = [];
let marketplaceRequest = 0;
let marketplacePage = 1;
let marketplaceQuery = '';
let modsCategory: 'mod' | 'modpack' = 'mod';
let modsLoader: MarketplaceLoader = 'fabric';
let modsVersion = '';
let modsInstalled: ModFile[] = [];
let modsQuery = '';
let modsPage = 1;
let modsRequest = 0;
let newsPosts: NewsPost[] = [];
/** News shows the team's posts; Updates shows the dev log. */
let newsTab: 'news' | 'updates' = 'news';
let newsMedia: ReturnType<typeof newsComposer> | undefined;
let editingPostId: string | undefined;
let toastTimer: ReturnType<typeof setTimeout>;

function showToast(message: string) {
  // Messages show in the island at the top; the old corner box stays only for a page without it.
  if (document.querySelector('.island')) { showIsland({ kind: 'info', title: message }); return; }
  const toast = byId('toast');
  toast.textContent = message;
  toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove('show'), 3800);
}

function errorMessage(error: unknown) {
  return friendlyError(error);
}

/**
 * Smooth wheel scrolling for every scrolling box in the launcher (pages, chats, lists, menus, the GIF library):
 * the box under the mouse that can still move that way glides there instead of jumping.
 */
function enableSmoothScrolling() {
  type Glide = { target: number; frame: number; previousTime: number; stuck: number };
  const glides = new WeakMap<HTMLElement, Glide>();
  const stop = (box: HTMLElement) => {
    const glide = glides.get(box);
    if (!glide?.frame) return;
    cancelAnimationFrame(glide.frame);
    glide.frame = 0;
    box.classList.remove('smooth-scroll-active');
  };
  const step = (box: HTMLElement, glide: Glide, time: number) => {
    const maximum = Math.max(0, box.scrollHeight - box.clientHeight);
    glide.target = Math.max(0, Math.min(maximum, glide.target));
    const elapsed = Math.min(64, Math.max(0, time - glide.previousTime));
    glide.previousTime = time;
    const remaining = glide.target - box.scrollTop;
    if (Math.abs(remaining) < .5 || !box.isConnected) {
      box.scrollTop = glide.target;
      stop(box);
      return;
    }
    const before = box.scrollTop;
    const movement = remaining * (1 - Math.exp(-elapsed / 110));
    box.scrollTop += Math.abs(movement) < 1 ? Math.sign(remaining) : movement;
    // The box did not move (content changed under it): stop instead of trying forever.
    glide.stuck = box.scrollTop === before ? glide.stuck + 1 : 0;
    if (glide.stuck > 4) { stop(box); return; }
    glide.frame = requestAnimationFrame((next) => step(box, glide, next));
  };
  /** The nearest box under the mouse that can scroll further in that direction. */
  const scrollerFor = (start: Element | null, delta: number) => {
    for (let element = start; element && element !== document.documentElement; element = element.parentElement) {
      if (!(element instanceof HTMLElement)) continue;
      if (element.scrollHeight <= element.clientHeight + 1) continue;
      if (!/(auto|scroll|overlay)/.test(getComputedStyle(element).overflowY)) continue;
      const glide = glides.get(element);
      const from = glide?.frame ? glide.target : element.scrollTop;
      const maximum = element.scrollHeight - element.clientHeight;
      if ((delta < 0 && from > .5) || (delta > 0 && from < maximum - .5)) return element;
      // A box that is at its end keeps the wheel when it should not pass it on (chats, the GIF list).
      if (getComputedStyle(element).overscrollBehaviorY !== 'auto') return element;
    }
    return null;
  };
  window.addEventListener('wheel', (event) => {
    if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.shiftKey || !event.deltaY || Math.abs(event.deltaX) > Math.abs(event.deltaY)) return;
    const origin = event.target instanceof Element ? event.target : null;
    // Text boxes scroll smoothly too (their own text first, then the page); only a focused number field keeps the wheel to change its value.
    if (origin?.closest('input[type="number"]:focus, [data-native-scroll]')) return;
    const box = scrollerFor(origin, event.deltaY);
    if (!box) return;
    event.preventDefault();
    let glide = glides.get(box);
    if (!glide) { glide = { target: box.scrollTop, frame: 0, previousTime: 0, stuck: 0 }; glides.set(box, glide); }
    const scale = event.deltaMode === WheelEvent.DOM_DELTA_LINE ? 16 : event.deltaMode === WheelEvent.DOM_DELTA_PAGE ? box.clientHeight : 1;
    const delta = event.deltaY * scale;
    const reversing = glide.frame !== 0 && (glide.target - box.scrollTop) * delta < 0;
    const start = glide.frame && !reversing ? glide.target : box.scrollTop;
    const maximum = Math.max(0, box.scrollHeight - box.clientHeight);
    const next = Math.max(0, Math.min(maximum, start + delta));
    if (!Number.isFinite(next)) return;
    glide.target = next;
    if (!glide.frame) {
      box.classList.add('smooth-scroll-active');
      glide.previousTime = performance.now();
      const current = glide;
      glide.frame = requestAnimationFrame((time) => step(box, current, time));
    }
  }, { passive: false });
  // Dragging the scrollbar, touching or using keys takes over at once.
  const stopUnder = (event: Event) => {
    for (let element = event.target instanceof Element ? event.target : null; element; element = element.parentElement) if (element instanceof HTMLElement) stop(element);
  };
  window.addEventListener('pointerdown', stopUnder, { passive: true });
  window.addEventListener('touchstart', stopUnder, { passive: true });
  window.addEventListener('keydown', stopUnder);
}

function initializeWallpaper() {
  const canvas = byId<HTMLCanvasElement>('frostfallFoliage');
  // The picture behind the window is hidden, so nothing has to be animated.
  if (canvas.closest('[hidden]')) return;
  const context = canvas.getContext('2d');
  if (!context) return;
  const tips: Array<[number, number, number]> = [
    [.145, .235, -1], [.300, .235, 1], [.105, .315, -1], [.355, .315, 1], [.055, .535, -1], [.375, .535, 1],
    [.645, .235, -1], [.800, .235, 1], [.605, .315, -1], [.855, .315, 1], [.595, .535, -1], [.915, .535, 1],
  ];
  const grass: Array<[number, number, number]> = [
    [.025, .735, 25], [.385, .715, 27], [.415, .712, 22], [.575, .715, 24], [.625, .710, 28], [.875, .708, 24], [.945, .735, 21],
  ];
  let width = 0;
  let height = 0;
  const draw = (time: number) => {
    context.clearRect(0, 0, width, height);
    tips.forEach(([x, y, direction], index) => {
      const pixel = Math.max(3, Math.min(5, Math.round(Math.min(width / 280, height / 160))));
      const sway = Math.sin(time * .0011 + index * .63) * pixel * 2.45;
      const baseX = x * width + sway;
      const baseY = y * height + Math.cos(time * .00075 + index) * pixel * .6;
      context.fillStyle = '#17485a';
      context.fillRect(Math.round(baseX), Math.round(baseY), pixel * 2, pixel * 2);
      context.fillRect(Math.round(baseX + direction * pixel), Math.round(baseY - pixel), pixel * 2, pixel * 2);
      context.fillStyle = '#54aab8';
      context.fillRect(Math.round(baseX + direction * pixel * 2), Math.round(baseY - pixel * 2), pixel * 2, pixel);
      context.fillStyle = '#8bdce2';
      context.globalAlpha = .62;
      context.fillRect(Math.round(baseX + direction * pixel), Math.round(baseY - pixel * 2), pixel, pixel);
      context.globalAlpha = 1;
    });
    grass.forEach(([x, y, grassHeight], index) => {
      const pixel = Math.max(2, Math.min(4, Math.round(Math.min(width / 350, height / 180))));
      const colors = ['#173b4b', '#215665', '#2b6b79', '#418793'];
      for (let blade = 0; blade < 5; blade++) {
        const direction = blade - 2;
        const tall = grassHeight * Math.min(1, height / 600) * (.52 + ((blade * 7 + index * 3) % 6) / 12);
        const sway = Math.sin(time * .0011 + index * .9 + blade * .42);
        const steps = Math.max(3, Math.round(tall / pixel));
        for (let step = 0; step < steps; step++) {
          const progress = step / steps;
          const drift = sway * progress * progress * (blade % 2 ? 1 : -1) * pixel * 4.1 + direction * pixel * .8 * progress;
          context.fillStyle = colors[(blade + step + index) % colors.length];
          context.fillRect(Math.round(x * width + drift), Math.round(y * height - step * pixel), pixel + (blade % 2), pixel + 1);
        }
      }
    });
  };
  const resize = () => {
    width = window.innerWidth;
    height = window.innerHeight;
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    draw(0);
  };
  window.addEventListener('resize', resize, { passive: true });
  resize();
}

function loaderLabel(loader: LauncherSettings['loader']) {
  return loader === 'forge' ? 'Forge' : loader === 'neoforge' ? 'NeoForge' : 'Fabric';
}

type Loader = LauncherSettings['loader'];
const pickerLoaders: Array<{ id: Loader; icon: string }> = [
  { id: 'fabric', icon: '<path d="M4 8.5 12 4l8 4.5-8 4.5z"/><path d="m4 12.5 8 4.5 8-4.5"/><path d="m4 16.5 8 4.5 8-4.5"/>' },
  { id: 'forge', icon: '<path d="M3 8h18l-2 4h-5v4l2 4H8l2-4v-4H7C5 12 3.500 10.500 3 8z"/>' },
  { id: 'neoforge', icon: '<path d="m5 4 4 4h6l4-4v9l-7 8-7-8z"/><path d="M9.500 13h.01M14.500 13h.01"/>' },
];
let picker: { version: string; loader: Loader; family: string } | undefined;

/** 1.21.8 belongs to 1.21 and 26.1.2 to 26. */
function versionFamily(version: string) {
  const parts = version.split('.');
  return parts[0] === '1' ? parts.slice(0, 2).join('.') : parts[0];
}

function loaderAvailable(loader: Loader, version: string) {
  if (loader === 'fabric') return true;
  if (loader === 'forge') return version !== '1.7.10'; // The launcher cannot run its installer.
  const [major, minor] = version.split('.').map(Number);
  return version !== '1.20.1' && (major > 1 || minor >= 20);
}

function hasIcecoreClient(loader: Loader, version: string) {
  if (loader === 'fabric') return true;
  return ['1.21.1', '1.21.11', '26.2', '26.3'].includes(version) || (loader === 'forge' && version === '1.8.9');
}

function openVersionPicker(focus: 'version' | 'loader' = 'version') {
  const settings = bootstrap?.settings;
  if (!settings) return;
  picker = { version: settings.version, loader: settings.loader, family: versionFamily(settings.version) };
  renderVersionPicker();
  byId('versionPicker').classList.add('open');
  byId(focus === 'loader' ? 'pickerLoaders' : 'pickerVersions').querySelector<HTMLButtonElement>('[aria-pressed="true"]')?.focus();
}

function closeVersionPicker() {
  if (!byId('versionPicker').classList.contains('open')) return;
  byId('versionPicker').classList.remove('open');
  byId('versionTrigger').focus();
}

function pickerButton(className: string, pressed: boolean, choose: () => void) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = className;
  button.setAttribute('aria-pressed', String(pressed));
  button.addEventListener('click', () => {
    choose();
    const group = button.parentElement;
    renderVersionPicker();
    group?.querySelector<HTMLButtonElement>('[aria-pressed="true"]')?.focus();
  });
  return button;
}

function renderVersionPicker() {
  const draft = picker;
  if (!draft) return;
  const versions = bootstrap?.versions ?? [];
  const families = [...new Set(versions.map((version) => versionFamily(version.id)))];
  byId('pickerFamilies').replaceChildren(...families.map((family) => {
    const button = pickerButton('picker-family', family === draft.family, () => { draft.family = family; });
    const name = document.createElement('span');
    name.textContent = family;
    const count = document.createElement('small');
    count.textContent = String(versions.filter((version) => versionFamily(version.id) === family).length);
    button.append(name, count);
    return button;
  }));
  byId('pickerVersions').replaceChildren(...versions.filter((version) => versionFamily(version.id) === draft.family).map((version) => {
    const button = pickerButton('picker-version', version.id === draft.version, () => {
      draft.version = version.id;
      if (!loaderAvailable(draft.loader, version.id)) draft.loader = 'fabric';
    });
    button.disabled = !version.minecraftAvailable;
    const name = document.createElement('strong');
    name.textContent = version.id;
    const note = document.createElement('small');
    note.textContent = !version.minecraftAvailable ? 'Not ready' : `${version.id === bootstrap?.settings.version ? 'Current · ' : ''}${version.installed ? 'Installed' : 'Not installed'}`;
    button.append(name, note);
    return button;
  }));
  byId('pickerLoaders').replaceChildren(...pickerLoaders.map(({ id, icon }) => {
    const available = loaderAvailable(id, draft.version);
    const button = pickerButton(`picker-loader ${id}`, id === draft.loader, () => { draft.loader = id; });
    button.disabled = !available;
    button.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${icon}</svg>`;
    const text = document.createElement('span');
    const name = document.createElement('strong');
    name.textContent = loaderLabel(id);
    const note = document.createElement('small');
    note.textContent = !available ? 'Not available' : hasIcecoreClient(id, draft.version) ? 'With ICECORE client' : 'Without ICECORE client';
    text.append(name, note);
    button.append(text);
    return button;
  }));
  byId('pickerSummary').textContent = `Minecraft ${draft.version} · ${loaderLabel(draft.loader)}`;
}

async function applyVersionPicker() {
  const draft = picker;
  if (!draft) return;
  const apply = byId<HTMLButtonElement>('pickerApply');
  apply.disabled = true;
  try {
    if (draft.version !== bootstrap?.settings.version && !await selectVersion(draft.version)) return;
    if (draft.loader !== bootstrap?.settings.loader && !await selectLoader(draft.loader)) return;
    closeVersionPicker();
  } finally {
    apply.disabled = false;
  }
}

function renderAvatar(element: HTMLElement, name: string, skinUrl?: string) {
  let textureUrl = '';
  if (skinUrl) {
    try {
      const parsed = new URL(skinUrl);
      if ((parsed.protocol === 'http:' || parsed.protocol === 'https:') && parsed.hostname === 'textures.minecraft.net') {
        parsed.protocol = 'https:';
        textureUrl = parsed.href;
      }
    } catch {
      textureUrl = '';
    }
  }
  element.classList.remove('skin-avatar');
  element.dataset.skinUrl = textureUrl;
  element.textContent = textureUrl ? '' : name.slice(0, 1).toUpperCase();
  if (!textureUrl) return;
  const image = new Image();
  image.onload = () => {
    if (element.dataset.skinUrl !== textureUrl) return;
    const canvas = document.createElement('canvas');
    canvas.width = 32;
    canvas.height = 32;
    const context = canvas.getContext('2d');
    if (!context) return;
    context.imageSmoothingEnabled = false;
    context.drawImage(image, 8, 8, 8, 8, 0, 0, 32, 32);
    context.drawImage(image, 40, 8, 8, 8, 0, 0, 32, 32);
    const editOverlay = element.querySelector('.instance-profile-avatar-overlay');
    element.replaceChildren(canvas);
    if (editOverlay) element.append(editOverlay);
    if (element.id === 'profileAvatar') animateAvatar(element, canvas, image);
  };
  image.onerror = () => {
    if (element.dataset.skinUrl === textureUrl) {
      const editOverlay = element.querySelector('.instance-profile-avatar-overlay');
      element.textContent = name.slice(0, 1).toUpperCase();
      if (editOverlay) element.append(editOverlay);
    }
  };
  image.src = textureUrl;
}

/** What hosting and joining worlds need from the rest of the launcher. */
function hostTools(): HostTools {
  return {
    instances: () => bootstrap?.instances ?? [],
    selectedId: () => bootstrap?.settings.instanceId,
    account: () => bootstrap?.accounts.find((entry) => entry.selected),
    launch: async (instance, address) => {
      if (!await modsReadyToPlay(instance.version, instance.loader, instance.id)) return;
      byId('runtimeStatus').textContent = 'Joining a hosted world';
      await window.launcher.launchVersion(instance.version, instance.loader, instance.id, address);
      await refreshBootstrap();
    },
    install: async (code, name) => {
      const before = new Set((bootstrap?.instances ?? []).map((entry) => entry.id));
      const instances = await window.launcher.installIcepackCode(code, name);
      await refreshBootstrap();
      return instances.find((entry) => !before.has(entry.id)) ?? instances.find((entry) => entry.name === name);
    },
    toast: showToast,
    errorText: errorMessage,
  };
}

/** A skin viewer with the selected skin, for trying on shop items. */
async function shopViewer(canvas: HTMLCanvasElement, width: number, height: number) {
  const skin = skinAssets.find((entry) => entry.selected);
  if (!skin) return undefined;
  // The same walk and turning as in the Skins tab.
  const viewer = new SkinViewer({ canvas, width, height, pixelRatio: 2, fov: SKIN_PREVIEW_FOV, zoom: 0.78, enableControls: true, animation: createSkinAnimation() });
  configureSkinViewer(viewer);
  viewer.controls.enableRotate = true;
  viewer.controls.minPolarAngle = Math.PI / 2;
  viewer.controls.maxPolarAngle = Math.PI / 2;
  viewer.controls.enableZoom = false;
  viewer.controls.enablePan = false;
  await viewer.loadSkin(skin.previewUrl, { model: skin.variant === 'slim' ? 'slim' : 'default' });
  if (skin.capeUrl) await viewer.loadCape(skin.capeUrl).catch(() => viewer.loadCape(null));
  viewer.playerObject.ears.visible = false;
  viewer.autoRotate = false;
  viewer.playerObject.rotation.set(0, SKIN_PREVIEW_YAW, 0);
  return viewer;
}

function setPage(name: string) {
  if (name === 'instances') {
    byId('instanceGrid').hidden = false;
    byId('instanceDetail').hidden = true;
    selectedInstanceVersion = '';
    selectedInstanceId = '';
    byId<HTMLInputElement>('instanceSearch').value = '';
    if (bootstrap) renderInstances(bootstrap.instances);
    marketplaceContext = undefined;
    marketplaceRequest++;
    instanceSectionRequest++;
  }
  document.querySelectorAll<HTMLElement>('.page').forEach((page) => {
    page.classList.toggle('active', page.id === `page-${name}`);
  });
  document.querySelectorAll<HTMLButtonElement>('.nav-button').forEach((button) => {
    if (button.dataset.page === name) button.setAttribute('aria-current', 'page');
    else button.removeAttribute('aria-current');
  });
  if (name === 'skins') renderSkinPreview(skinAssets.find((skin) => skin.selected));
  if (name === 'gallery') void refreshScreenshotGallery();
  if (name === 'profile') void renderProfile(byId('profileRoot'), {
    player: () => {
      const account = bootstrap?.accounts.find((entry) => entry.selected);
      const skin = skinAssets.find((entry) => entry.selected)?.previewUrl;
      return { name: account?.minecraftName || account?.displayName || 'Player', ...(skin?.startsWith('data:') ? { skinUrl: skin } : {}) };
    },
    plus: () => myPlus(),
    figure: () => {
      const skin = skinAssets.find((entry) => entry.selected);
      return skin ? renderSkinFigure(skin) : Promise.resolve(undefined);
    },
    photo: (instanceName) => {
      const instance = bootstrap?.instances.find((entry) => entry.name === instanceName) ?? bootstrap?.instances.find((entry) => entry.id === bootstrap?.settings.instanceId);
      return instance ? instance.bannerDataUrl ?? versionArt[instance.version] : undefined;
    },
    share: async (file, title) => {
      const id = await shareToCommunity(file, title);
      achieve('sharedScreenshot');
      openCommunityPost(id);
      setPage('community');
      showToast('Your card is in Community.');
    },
    toast: showToast,
  });
  if (name === 'settings') {
    void renderSpaceCleaner(byId('spaceCleaner'), showToast);
    void renderSharedSettings(byId('sharedSettings'), bootstrap?.instances ?? [], showToast);
  }
  if (name === 'servers') void showServers(byId('serversRoot'), {
    instances: () => bootstrap?.instances ?? [],
    selectedId: () => bootstrap?.settings.instanceId,
    join: async (instance, address) => {
      if (!await serverModsReady(instance, address)) return;
      if (!await modsReadyToPlay(instance.version, instance.loader, instance.id)) return;
      byId('runtimeStatus').textContent = `Joining ${address}`;
      await window.launcher.launchVersion(instance.version, instance.loader, instance.id, address);
      showToast(localStorage.getItem('hideServerAddresses') === '1' ? 'Minecraft is starting and joins the server' : `Minecraft is starting and joins ${address}`);
      achieve('serverJoined');
      await refreshBootstrap();
    },
    toast: showToast,
    errorText: errorMessage,
  });
  if (name === 'host') void renderHostPage(byId('hostRoot'), hostTools());
  if (name === 'shop') void renderShop(byId('shopRoot'));
  setCommunityVisible(name === 'community', bootstrap?.isAdmin === true);
  if (name === 'play') void renderPlayCommunity();
  if (name === 'mods') void openModsPage();
  if (name === 'mods') void openModsPage();
  if (skinViewer) {
    syncSkinMotion();
    if (name === 'skins') requestAnimationFrame(() => resizeSkinViewer());
  }
  byId('profileMenu').classList.remove('open');
  byId('profileTrigger').setAttribute('aria-expanded', 'false');
}

let playCommunityLoaded = 0;

/** The lively discussions on the Play page, loaded at most once a minute. */
async function renderPlayCommunity(force = false) {
  if (!force && Date.now() - playCommunityLoaded < 60000) return;
  playCommunityLoaded = Date.now();
  const list = byId('playCommunityList');
  const welcome = () => {
    const card = document.createElement('div');
    card.className = 'play-welcome';
    const text = document.createElement('div');
    const title = document.createElement('strong');
    title.textContent = 'Say hi to other ICECORE players';
    const about = document.createElement('p');
    about.textContent = 'Join a group, show your builds with #builds or ask anything with #help.';
    text.append(title, about);
    const open = document.createElement('button');
    open.className = 'tiny-action';
    open.type = 'button';
    open.textContent = 'Go to Community';
    open.addEventListener('click', () => setPage('community'));
    card.append(makeIcon('community', 'ui-icon', 18), text, open);
    return card;
  };
  try {
    const posts = await communityHighlights(4);
    if (!posts.length) { list.replaceChildren(welcome()); return; }
    list.replaceChildren(...posts.map((post) => {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'play-card';
      const top = document.createElement('span');
      top.className = 'play-card-top';
      const name = document.createElement('b');
      name.textContent = post.name;
      const where = document.createElement('span');
      where.textContent = `· ${post.groupName ?? 'Everyone'} · ${ago(post.created)}`;
      const plus = plusIcon(post.plusYears);
      top.append(faceOf(post.uuid, post.name), ...(plus ? [plus] : []), name, where);
      const title = document.createElement('span');
      title.className = 'play-card-title';
      title.textContent = post.title;
      const foot = document.createElement('span');
      foot.className = 'play-card-foot';
      const stats = document.createElement('span');
      stats.textContent = `▲ ${post.score} · ${post.replies} comment${post.replies === 1 ? '' : 's'}`;
      foot.append(stats, ...(post.tags ?? []).slice(0, 3).map((tag) => {
        const chip = document.createElement('span');
        chip.className = 'tag';
        chip.textContent = `#${tag}`;
        return chip;
      }));
      card.append(top, title, foot);
      card.addEventListener('click', () => {
        openCommunityPost(post.id);
        setPage('community');
      });
      return card;
    }));
  } catch {
    list.replaceChildren(welcome());
  }
}

function readScreenshotData(screenshot: GameScreenshot) {
  const cached = screenshotDataCache.get(screenshot.id);
  if (cached) return cached;
  const request = window.launcher.readGameScreenshot(screenshot.id);
  screenshotDataCache.set(screenshot.id, request);
  void request.catch(() => screenshotDataCache.delete(screenshot.id));
  return request;
}

function loadScreenshotThumb(image: HTMLImageElement, screenshot: GameScreenshot) {
  void readScreenshotData(screenshot).then((source) => {
    if (image.isConnected) image.src = source;
  }).catch(() => {
    if (image.isConnected) image.alt = `Could not load ${screenshot.name}`;
  });
}

function observeScreenshot(image: HTMLImageElement, screenshot: GameScreenshot) {
  if (!('IntersectionObserver' in window)) {
    loadScreenshotThumb(image, screenshot);
    return;
  }
  if (!screenshotObserver) {
    screenshotObserver = new IntersectionObserver((entries, observer) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        observer.unobserve(entry.target);
        const target = entry.target as HTMLImageElement;
        const item = galleryScreenshots.find((candidate) => candidate.id === target.dataset.screenshot);
        if (item) loadScreenshotThumb(target as HTMLImageElement, item);
      });
    }, { root: document.querySelector('.main'), rootMargin: '220px' });
  }
  image.dataset.screenshot = screenshot.id;
  screenshotObserver.observe(image);
}

function renderScreenshotGallery(screenshots: GameScreenshot[]) {
  galleryScreenshots = screenshots;
  screenshotObserver?.disconnect();
  screenshotObserver = undefined;
  const grid = byId('screenshotGrid');
  grid.replaceChildren();
  if (!screenshots.length) {
    const empty = document.createElement('div');
    empty.className = 'screenshot-empty';
    empty.textContent = 'No screenshots yet. Press F2 in the game to take one.';
    grid.append(empty);
    return;
  }
  screenshots.forEach((screenshot) => {
    // Not a <button>: the name inside can turn into a text field.
    const card = document.createElement('div');
    card.tabIndex = 0;
    card.setAttribute('role', 'button');
    card.className = 'screenshot-card';
    card.setAttribute('aria-label', `Open screenshot ${screenshot.name}`);
    const image = document.createElement('img');
    image.className = 'screenshot-thumb';
    image.alt = '';
    image.loading = 'lazy';
    image.decoding = 'async';
    observeScreenshot(image, screenshot);
    const caption = document.createElement('span');
    caption.className = 'screenshot-caption';
    const title = document.createElement('strong');
    title.className = 'screenshot-name';
    title.textContent = screenshot.name;
    title.title = 'Click to rename';
    title.addEventListener('click', (event) => {
      event.stopPropagation();
      renameScreenshotInPlace(screenshot, title);
    });
    const date = document.createElement('small');
    date.textContent = screenshotDetails(screenshot);
    caption.append(title, date);
    const zoom = document.createElement('span');
    zoom.className = 'screenshot-zoom';
    zoom.setAttribute('aria-hidden', 'true');
    zoom.append(makeIcon('expand', 'ui-icon', 15));
    card.style.setProperty('--order', String(Math.min(grid.childElementCount, 16)));
    card.append(image, zoom, caption);
    card.addEventListener('click', (event) => {
      if ((event.target as HTMLElement).closest('.screenshot-rename')) return;
      void openScreenshotViewer(screenshot);
    });
    card.addEventListener('keydown', (event) => {
      if ((event.target as HTMLElement).closest('.screenshot-rename') || (event.key !== 'Enter' && event.key !== ' ')) return;
      event.preventDefault();
      void openScreenshotViewer(screenshot);
    });
    grid.append(card);
  });
}

/** The name turns into a text field: Enter keeps the new name, Escape or clicking away leaves it as it was. */
function renameScreenshotInPlace(screenshot: GameScreenshot, title: HTMLElement, onRenamed?: (renamed: GameScreenshot) => void) {
  const extension = screenshot.name.slice(screenshot.name.lastIndexOf('.'));
  const input = document.createElement('input');
  input.className = 'screenshot-rename';
  input.value = screenshot.name.slice(0, -extension.length);
  input.maxLength = 100;
  input.setAttribute('aria-label', 'New name');
  title.replaceWith(input);
  input.focus();
  input.select();
  let done = false;
  const finish = async (save: boolean) => {
    if (done) return;
    done = true;
    const wanted = input.value.trim();
    if (!save || !wanted || `${wanted}${extension}` === screenshot.name) {
      input.replaceWith(title);
      return;
    }
    input.disabled = true;
    try {
      const id = await window.launcher.renameGameScreenshot(screenshot.id, wanted);
      const name = id.slice(id.indexOf('/') + 1);
      title.textContent = name;
      input.replaceWith(title);
      onRenamed?.({ ...screenshot, id, name });
      showToast('Screenshot renamed.');
      await refreshScreenshotGallery();
    } catch (error) {
      showToast(errorMessage(error));
      input.replaceWith(title);
    }
  };
  input.addEventListener('click', (event) => event.stopPropagation());
  input.addEventListener('keydown', (event) => {
    event.stopPropagation();
    if (event.key === 'Enter') void finish(true);
    if (event.key === 'Escape') void finish(false);
  });
  input.addEventListener('blur', () => void finish(true));
}

function screenshotDetails(screenshot: GameScreenshot) {
  const date = new Date(screenshot.modifiedAt).toLocaleString();
  // Where it was taken (a server name or Singleplayer) says more than the instance.
  const where = screenshot.place ?? screenshot.instance;
  return where ? `${where} · ${date}` : date;
}

/** While the gallery is open, picks up screenshots taken in the game without pressing Refresh. */
async function pollScreenshotGallery() {
  if (document.hidden || !byId('page-gallery').classList.contains('active')) return;
  const request = galleryRequest;
  const screenshots = await window.launcher.listGameScreenshots().catch(() => undefined);
  if (!screenshots || request !== galleryRequest) return;
  const signature = (list: GameScreenshot[]) => list.map((item) => `${item.id}:${item.modifiedAt}:${item.size}`).join('|');
  if (signature(screenshots) === signature(galleryScreenshots)) return;
  // A file seen while the game was still writing it may have been cached half finished.
  const previous = new Map(galleryScreenshots.map((item) => [item.id, item.size]));
  screenshots.forEach((item) => {
    if (previous.get(item.id) !== item.size) screenshotDataCache.delete(item.id);
  });
  renderScreenshotGallery(screenshots);
  byId('screenshotStatus').textContent = screenshots.length ? `${screenshots.length} screenshot${screenshots.length === 1 ? '' : 's'}` : '';
}

async function openScreenshotFromGame(id: string) {
  closeScreenshotViewer();
  setPage('gallery');
  const screenshot = (await window.launcher.listGameScreenshots()).find((item) => item.id === id);
  if (screenshot) await openScreenshotViewer(screenshot);
}

async function refreshScreenshotGallery() {
  const grid = byId('screenshotGrid');
  const request = ++galleryRequest;
  if (!window.launcher) {
    renderScreenshotGallery([]);
    byId('screenshotStatus').textContent = 'Open the ICECORE desktop app to view screenshots.';
    return;
  }
  byId('screenshotStatus').textContent = 'Loading screenshots…';
  try {
    const screenshots = await window.launcher.listGameScreenshots();
    if (request !== galleryRequest) return;
    renderScreenshotGallery(screenshots);
    byId('screenshotStatus').textContent = screenshots.length ? `${screenshots.length} screenshot${screenshots.length === 1 ? '' : 's'}` : '';
  } catch (error) {
    if (request !== galleryRequest) return;
    renderScreenshotGallery([]);
    byId('screenshotStatus').textContent = errorMessage(error);
  }
}

let viewedScreenshot: GameScreenshot | undefined;

/** Shares the screenshot in the viewer with everyone in Community, in one step. */
async function shareViewedScreenshot() {
  const screenshot = viewedScreenshot;
  const button = byId<HTMLButtonElement>('screenshotShareButton');
  const title = byId<HTMLInputElement>('screenshotShareTitle');
  if (!screenshot || button.disabled) return;
  if (title.value.trim().length < 3) {
    showToast('Write at least 3 letters about it.');
    title.focus();
    return;
  }
  button.disabled = true;
  button.textContent = 'Sharing…';
  try {
    // What was drawn on it goes to Community too.
    const blob = await screenshotEditor?.editedPng() ?? await (await fetch(await readScreenshotData(screenshot))).blob();
    const id = await shareToCommunity(new File([blob], screenshot.name, { type: blob.type || 'image/png' }), title.value.trim());
    title.value = '';
    closeScreenshotViewer();
    openCommunityPost(id);
    setPage('community');
    showToast('Shared with everyone in Community.');
    achieve('sharedScreenshot');
  } catch (error) {
    showToast(errorMessage(error));
  } finally {
    button.disabled = false;
    button.textContent = 'Share to Community';
  }
}

async function openScreenshotViewer(screenshot: GameScreenshot) {
  viewedScreenshot = screenshot;
  const backdrop = byId('screenshotViewerBackdrop');
  const image = byId<HTMLImageElement>('screenshotViewerImage');
  const request = ++screenshotViewerRequest;
  screenshotViewerReturnFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  byId('screenshotViewerTitle').textContent = screenshot.name;
  byId('screenshotViewerDetails').textContent = screenshotDetails(screenshot);
  image.removeAttribute('src');
  screenshotEditor?.reset();
  backdrop.classList.add('open');
  requestAnimationFrame(() => byId<HTMLButtonElement>('screenshotViewerClose').focus());
  try {
    const source = await readScreenshotData(screenshot);
    if (request === screenshotViewerRequest && backdrop.classList.contains('open')) image.src = source;
  } catch (error) {
    if (request !== screenshotViewerRequest) return;
    closeScreenshotViewer();
    showToast(errorMessage(error));
  }
}

function closeScreenshotViewer() {
  const backdrop = byId('screenshotViewerBackdrop');
  if (!backdrop.classList.contains('open')) return;
  backdrop.classList.remove('open');
  byId<HTMLImageElement>('screenshotViewerImage').removeAttribute('src');
  screenshotViewerRequest++;
  const returnFocus = screenshotViewerReturnFocus;
  screenshotViewerReturnFocus = null;
  if (returnFocus?.isConnected) returnFocus.focus();
}

function renderMemory(value: number) {
  const range = byId<HTMLInputElement>('memoryRange');
  // The slider covers the usual sizes (up to 32 GB); a bigger typed amount just fills it.
  const top = Math.min(32, bootstrap?.maxMemoryGb ?? 16);
  range.max = String(top);
  range.value = String(Math.min(value, top));
  range.style.setProperty('--range-progress', `${Math.min(100, ((value - 2) / (top - 2)) * 100)}%`);
  const typed = byId<HTMLInputElement>('memoryCustom');
  typed.max = String(bootstrap?.maxMemoryGb ?? 16);
  if (document.activeElement !== typed) typed.value = String(value);
}

function renderSettings(settings: LauncherSettings) {
  renderMemory(settings.memory);
  byId<HTMLInputElement>('launchArgsInput').value = settings.launchArgs ?? '';
  byId<HTMLInputElement>('discordImageHostUrl').value = settings.discordImageHostUrl ?? '';
  byId<HTMLInputElement>('showSkinUsername').checked = settings.showSkinUsername !== false;
  byId('gameDirectoryValue').textContent = settings.gameDirectory;
  byId('javaPathValue').textContent = settings.javaPath || 'Automatic';
}

function renderAccounts(accounts: AccountSummary[]) {
  const selected = accounts.find((account) => account.selected);
  const accountList = byId('accountList');
  accountList.replaceChildren();
  accounts.forEach((account) => {
    const button = document.createElement('button');
    button.className = 'menu-item profile-account';
    button.type = 'button';
    button.setAttribute('role', 'menuitem');
    button.setAttribute('aria-current', String(account.selected));
    const avatar = document.createElement('span');
    avatar.className = 'avatar';
    renderAvatar(avatar, account.minecraftName || account.displayName || 'M', account.skinUrl);
    const label = document.createElement('span');
    label.className = 'profile-account-name';
    label.textContent = account.minecraftName || account.displayName;
    button.append(avatar, label);
    if (account.selected) {
      const check = makeIcon('check', 'check', 15);
      button.append(check);
    }
    button.addEventListener('click', async () => {
      try {
        await window.launcher.selectAccount(account.id);
        await refreshBootstrap();
        byId('profileMenu').classList.remove('open');
        byId('profileTrigger').setAttribute('aria-expanded', 'false');
      } catch (error) {
        showToast(errorMessage(error));
      }
    });
    accountList.append(button);
  });

  const name = selected?.minecraftName || selected?.displayName || 'Player';
  renderProfileName(name);
  byId('profileType').textContent = selected?.minecraftName ? 'MINECRAFT JAVA' : selected ? 'MICROSOFT ACCOUNT' : 'NO ACCOUNT CONNECTED';
  renderAvatar(byId('profileAvatar'), name, selected?.skinUrl);
  byId<HTMLButtonElement>('removeAccountButton').disabled = !selected;

}

const SKIN_PREVIEW_FOV = 36;
const SKIN_PREVIEW_ZOOM = 0.9;
const SKIN_LIBRARY_ZOOM = 1.3;
const SKIN_LIBRARY_Y = -5.2;
const SKIN_LIBRARY_YAW = 0.52;
const SKIN_LIBRARY_PITCH = 0.09;
const SKIN_PREVIEW_YAW = Math.PI / 10;
const SKIN_ANIMATION_PHASE = 0.125;
const SKIN_ANIMATION_SPEED = 0.35;

function configureSkinViewer(viewer: SkinViewer) {
  viewer.globalLight.intensity = 1.5;
  const keyLight = viewer.cameraLight.clone();
  keyLight.position.set(45, 35, 30);
  keyLight.intensity = 6500;
  viewer.scene.add(keyLight);
  const fillLight = viewer.cameraLight.clone();
  fillLight.position.set(-35, 10, 25);
  fillLight.intensity = 1800;
  viewer.scene.add(fillLight);
  viewer.playerObject.rotation.set(0, SKIN_PREVIEW_YAW, 0);
}

function createSkinAnimation() {
  const animation = new WalkingAnimation();
  animation.headBobbing = false;
  animation.speed = SKIN_ANIMATION_SPEED;
  animation.progress = SKIN_ANIMATION_PHASE;
  return animation;
}

function applySkinPose(viewer: SkinViewer) {
  if (viewer.animation) {
    const wasPaused = viewer.animation.paused;
    viewer.animation.paused = false;
    viewer.animation.progress = SKIN_ANIMATION_PHASE;
    viewer.animation.update(viewer.playerObject, 0);
    viewer.animation.paused = wasPaused;
  } else {
    createSkinAnimation().update(viewer.playerObject, 0);
  }
  viewer.playerObject.rotation.set(0, SKIN_PREVIEW_YAW, 0);
}

// Library cards: standing still, turned to the side and seen a little from above, cropped at the knees.
function applySkinLibraryPose(viewer: SkinViewer) {
  viewer.globalLight.intensity = 1.5;
  viewer.zoom = SKIN_LIBRARY_ZOOM;
  viewer.playerWrapper.position.y = SKIN_LIBRARY_Y;
  viewer.playerObject.resetJoints();
  const { skin } = viewer.playerObject;
  skin.leftArm.rotation.set(-0.12, 0, 0.07);
  skin.rightArm.rotation.set(0.12, 0, -0.07);
  skin.leftLeg.rotation.x = 0.1;
  skin.rightLeg.rotation.x = -0.1;
  viewer.playerObject.rotation.set(SKIN_LIBRARY_PITCH, SKIN_LIBRARY_YAW, 0);
}

function resizeSkinViewer() {
  if (!skinViewer) return;
  const container = byId('skinCanvasWrap');
  const bounds = container.getBoundingClientRect();
  if (bounds.width > 0 && bounds.height > 0) {
    skinViewer.setSize(Math.round(bounds.width), Math.max(1, Math.round(bounds.height - 52)));
    skinViewer.canvas.style.width = '100%';
    skinViewer.canvas.style.height = '100%';
  }
}

function syncSkinMotion() {
  if (!skinViewer) return;
  skinViewer.autoRotate = false;
  if (skinViewer.animation) skinViewer.animation.paused = !skinMotionEnabled;
  if (skinInteractionViewer?.animation) skinInteractionViewer.animation.paused = !skinMotionEnabled;
  skinViewer.renderPaused = !byId('page-skins').classList.contains('active') || document.visibilityState !== 'visible' || !document.hasFocus();
}

function getSkinViewer() {
  if (skinViewer) return skinViewer;
  const container = byId('skinCanvasWrap');
  const canvas = byId<HTMLCanvasElement>('skinCanvas');
  try {
    skinViewer = new SkinViewer({
      canvas,
      width: Math.max(1, Math.round(container.clientWidth || 320)),
      height: Math.max(1, Math.round((container.clientHeight || 412) - 52)),
      fov: SKIN_PREVIEW_FOV,
      zoom: SKIN_PREVIEW_ZOOM,
      pixelRatio: 'match-device',
      enableControls: true,
      animation: createSkinAnimation(),
    });
    skinViewer.canvas.style.width = '100%';
    skinViewer.canvas.style.height = '100%';
    configureSkinViewer(skinViewer);
    skinViewer.autoRotate = false;
    skinViewer.controls.enableRotate = true;
    skinViewer.controls.minPolarAngle = Math.PI / 2;
    skinViewer.controls.maxPolarAngle = Math.PI / 2;
    skinViewer.controls.enableZoom = false;
    skinViewer.controls.enablePan = false;
    syncSkinMotion();
    skinResizeObserver = new ResizeObserver(() => resizeSkinViewer());
    skinResizeObserver.observe(container);
    window.addEventListener('beforeunload', () => {
      skinResizeObserver?.disconnect();
      skinThumbObserver?.disconnect();
      skinViewer?.dispose();
      skinThumbViewer?.dispose();
      skinInteractionViewer?.dispose();
    }, { once: true });
  } catch (error) {
    byId('skinViewerEmpty').textContent = '3D preview is unavailable in this window.';
    console.error('Could not initialize the skin preview:', error);
  }
  return skinViewer;
}


/** The player as on the Skins page (same light, pose and cape), drawn once into a picture for the player card. */
async function renderSkinFigure(skin: SkinAsset) {
  const canvas = document.createElement('canvas');
  const viewer = new SkinViewer({ canvas, width: 460, height: 620, pixelRatio: 2, fov: SKIN_PREVIEW_FOV, zoom: 0.7, enableControls: false, preserveDrawingBuffer: true });
  try {
    configureSkinViewer(viewer);
    viewer.autoRotate = false;
    viewer.renderPaused = true;
    await viewer.loadSkin(skin.previewUrl, { model: skin.variant === 'slim' ? 'slim' : 'default' });
    if (skin.capeUrl) await viewer.loadCape(skin.capeUrl).catch(() => viewer.loadCape(null));
    viewer.playerObject.ears.visible = false;
    createSkinAnimation().update(viewer.playerObject, 0);
    viewer.playerObject.rotation.set(0, SKIN_PREVIEW_YAW, 0);
    viewer.render();
    const picture = document.createElement('canvas');
    picture.width = canvas.width;
    picture.height = canvas.height;
    picture.getContext('2d')?.drawImage(canvas, 0, 0);
    return picture;
  } finally {
    viewer.dispose();
  }
}

function getSkinThumbnailViewer() {
  if (!skinThumbViewer) {
    skinThumbCanvas = document.createElement('canvas');
    skinThumbViewer = new SkinViewer({ canvas: skinThumbCanvas, width: 560, height: 420, pixelRatio: 1, fov: SKIN_PREVIEW_FOV, zoom: SKIN_LIBRARY_ZOOM, enableControls: false, preserveDrawingBuffer: true });
    configureSkinViewer(skinThumbViewer);
    skinThumbViewer.autoRotate = false;
    skinThumbViewer.renderPaused = true;
  }
  return skinThumbViewer;
}

function queueSkinThumbnail(skin: SkinAsset, capeUrl?: string, capeOnly = false) {
  const viewer = getSkinThumbnailViewer();
  const canvas = skinThumbCanvas!;
  const thumbnail = skinThumbQueue.then(async () => {
    await viewer.loadSkin(skin.previewUrl, { model: skin.variant === 'slim' ? 'slim' : 'default' });
    if (capeUrl) await viewer.loadCape(capeUrl);
    else viewer.loadCape(null);
    viewer.setSize(capeOnly ? 96 : 560, capeOnly ? 148 : 420);
    if (capeOnly) {
      viewer.globalLight.intensity = 1.5;
      viewer.zoom = 1.35;
      viewer.playerWrapper.position.y = 0;
      applySkinPose(viewer);
      viewer.playerObject.skin.visible = false;
      viewer.playerObject.cape.visible = Boolean(capeUrl);
      viewer.playerObject.elytra.visible = false;
      viewer.playerObject.ears.visible = false;
      viewer.playerObject.rotation.set(0, SKIN_PREVIEW_YAW + Math.PI, 0);
    } else {
      viewer.playerObject.skin.visible = true;
      viewer.playerObject.ears.visible = false;
      applySkinLibraryPose(viewer);
    }
    viewer.render();
    return canvas.toDataURL('image/png');
  });
  skinThumbQueue = thumbnail.then(() => undefined, () => undefined);
  return thumbnail;
}

function getSkinThumbnail(skin: SkinAsset) {
  const cached = skinThumbCache.get(skin.id);
  if (cached) return cached;
  const thumbnail = queueSkinThumbnail(skin, skin.capeUrl);
  skinThumbCache.set(skin.id, thumbnail);
  return thumbnail;
}

function getCapeThumbnail(skin: SkinAsset, capeUrl: string | undefined, capeKey: string) {
  const key = `${capeKey}:${capeUrl ?? ''}`;
  const cached = capeThumbCache.get(key);
  if (cached) return cached;
  const thumbnail = queueSkinThumbnail(skin, capeUrl, true);
  capeThumbCache.set(key, thumbnail);
  return thumbnail;
}

function loadSkinThumbnail(skin: SkinAsset, thumbnail: HTMLImageElement) {
  void getSkinThumbnail(skin).then((source) => {
    if (thumbnail.isConnected) thumbnail.src = source;
  }).catch(() => {
    if (thumbnail.isConnected) thumbnail.title = 'Skin preview unavailable';
  });
}

function observeSkinThumbnail(skin: SkinAsset, thumbnail: HTMLImageElement) {
  if (!('IntersectionObserver' in window)) {
    loadSkinThumbnail(skin, thumbnail);
    return;
  }
  if (!skinThumbObserver) {
    skinThumbObserver = new IntersectionObserver((entries, observer) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        observer.unobserve(entry.target);
        const image = entry.target as HTMLImageElement;
        const asset = skinAssets.find((item) => item.id === image.dataset.skinId);
        if (asset) loadSkinThumbnail(asset, image);
      });
    }, { root: document.querySelector('.main'), rootMargin: '180px' });
  }
  thumbnail.dataset.skinId = skin.id;
  skinThumbObserver.observe(thumbnail);
}

function stopSkinInteraction(host?: HTMLElement) {
  if (!activeSkinInteraction || (host && activeSkinInteraction.host !== host)) return;
  skinInteractionRequest++;
  if (skinInteractionViewer) skinInteractionViewer.renderPaused = true;
  if (skinInteractionCanvas?.parentElement === activeSkinInteraction.host) skinInteractionCanvas.remove();
  if (activeSkinInteraction.thumbnail) activeSkinInteraction.thumbnail.style.visibility = '';
  activeSkinInteraction = undefined;
}

function getSkinInteractionViewer() {
  if (skinInteractionViewer) return skinInteractionViewer;
  skinInteractionCanvas = document.createElement('canvas');
  skinInteractionCanvas.className = 'skin-hover-canvas';
  skinInteractionViewer = new SkinViewer({
    canvas: skinInteractionCanvas,
    width: 168,
    height: 166,
    fov: SKIN_PREVIEW_FOV,
    zoom: SKIN_LIBRARY_ZOOM,
    pixelRatio: 'match-device',
    enableControls: true,
    animation: createSkinAnimation(),
  });
  configureSkinViewer(skinInteractionViewer);
  skinInteractionViewer.autoRotate = false;
  skinInteractionViewer.controls.enableRotate = true;
  skinInteractionViewer.controls.minPolarAngle = Math.PI / 2;
  skinInteractionViewer.controls.maxPolarAngle = Math.PI / 2;
  skinInteractionViewer.controls.enableZoom = false;
  skinInteractionViewer.controls.enablePan = false;
  skinInteractionViewer.canvas.style.width = '100%';
  skinInteractionViewer.canvas.style.height = '100%';
  skinInteractionViewer.renderPaused = true;
  return skinInteractionViewer;
}

async function loadInteractionCape(viewer: SkinViewer, capeUrl?: string | null) {
  const nextUrl = capeUrl ?? null;
  if (skinInteractionCapeUrl === nextUrl) return;
  if (nextUrl) await viewer.loadCape(nextUrl);
  else viewer.loadCape(null);
  skinInteractionCapeUrl = nextUrl;
}

function startSkinInteraction(skin: SkinAsset, select: HTMLButtonElement, thumbnail: HTMLImageElement) {
  if (activeSkinInteraction?.host === select) return;
  stopSkinInteraction();
  const viewer = getSkinInteractionViewer();
  viewer.animation = null;
  viewer.controls.reset();
  const request = ++skinInteractionRequest;
  activeSkinInteraction = { host: select, thumbnail };
  thumbnail.style.visibility = 'hidden';
  select.append(viewer.canvas);
  const bounds = select.getBoundingClientRect();
  viewer.setSize(Math.max(1, Math.round(bounds.width)), Math.max(1, Math.round(bounds.height)));
  viewer.renderPaused = true;
  skinInteractionQueue = skinInteractionQueue.catch(() => undefined).then(async () => {
    if (request !== skinInteractionRequest) return;
    try {
      await viewer.loadSkin(skin.previewUrl, { model: skin.variant === 'slim' ? 'slim' : 'default' });
      await loadInteractionCape(viewer, skin.capeUrl);
      if (request !== skinInteractionRequest || !select.isConnected) return;
      applySkinLibraryPose(viewer);
      viewer.renderPaused = false;
      viewer.render();
    } catch {
      stopSkinInteraction(select);
    }
  });
}

function updateSkinEditorPreview() {
  const viewport = byId('skinEditorPreviewViewport');
  const empty = byId('skinEditorPreviewEmpty');
  const previewUrl = editingSkin?.previewUrl;
  if (!previewUrl) {
    empty.hidden = false;
    empty.textContent = 'Add a skin to preview it here.';
    stopSkinInteraction(viewport);
    return;
  }

  const selectedCape = selectedCapeChoice.startsWith('cape:')
    ? skinCapeOptions.find((cape) => cape.id === selectedCapeChoice.slice(5))
    : selectedCapeChoice === 'keep'
      ? skinCapeOptions.find((cape) => cape.active)
      : undefined;
  const capeUrl = selectedCape?.url ?? (selectedCapeChoice === 'keep' ? editingSkin?.capeUrl : undefined);
  const viewer = getSkinInteractionViewer();
  stopSkinInteraction();
  viewer.globalLight.intensity = 1.5;
  viewer.zoom = SKIN_PREVIEW_ZOOM;
  viewer.playerWrapper.position.y = -0.15;
  viewer.animation ??= createSkinAnimation();
  const request = ++skinInteractionRequest;
  activeSkinInteraction = { host: viewport };
  viewport.append(viewer.canvas);
  const bounds = viewport.getBoundingClientRect();
  viewer.setSize(Math.max(1, Math.round(bounds.width)), Math.max(1, Math.round(bounds.height)));
  viewer.renderPaused = true;
  empty.hidden = true;
  skinInteractionQueue = skinInteractionQueue.catch(() => undefined).then(async () => {
    if (request !== skinInteractionRequest) return;
    try {
      await viewer.loadSkin(previewUrl!, { model: selectedSkinVariant === 'slim' ? 'slim' : 'default' });
      await loadInteractionCape(viewer, capeUrl);
      if (request !== skinInteractionRequest || !viewport.isConnected) return;
      applySkinPose(viewer);
      if (viewer.animation) viewer.animation.paused = !skinMotionEnabled;
      viewer.renderPaused = false;
      viewer.render();
    } catch (error) {
      if (request !== skinInteractionRequest) return;
      viewer.renderPaused = true;
      empty.hidden = false;
      empty.textContent = 'This preview could not be loaded.';
      console.warn('Could not render the skin editor preview:', error);
    }
  });
}

function closeSkinEditor() {
  byId('skinModalBackdrop').classList.remove('open');
  skinCapeRequest++;
  stopSkinInteraction(byId('skinEditorPreviewViewport'));
  capeThumbCache.clear();
  editingSkin = undefined;
}

function renderSkinPreview(skin?: SkinAsset) {
  const skinName = skin?.name ?? 'No skin selected';
  byId('skinPreviewName').textContent = skinName;
  byId('skinPreviewVariant').textContent = skin ? `${skin.variant.toUpperCase()} MODEL` : 'Add a PNG skin to get started';
  byId<HTMLButtonElement>('applySkinButton').disabled = !skin || !bootstrap?.accounts.some((account) => account.selected);
  const username = bootstrap?.settings.showSkinUsername === false ? undefined : bootstrap?.accounts.find((account) => account.selected)?.minecraftName;
  const nameTag = byId('skinUsername');
  nameTag.textContent = username ?? '';
  nameTag.hidden = !skin || !username;
  if (!byId('page-skins').classList.contains('active')) return;
  const viewer = getSkinViewer();
  if (!viewer) return;
  const empty = byId('skinViewerEmpty');
  const request = ++skinPreviewRequest;
  if (!skin) {
    viewer.loadSkin(null);
    viewer.loadCape(null);
    empty.hidden = false;
    return;
  }
  empty.hidden = true;
  skinLoadQueue = skinLoadQueue.catch(() => undefined).then(async () => {
    if (request !== skinPreviewRequest) return;
    try {
      await viewer.loadSkin(skin.previewUrl, { model: skin.variant === 'slim' ? 'slim' : 'default' });
      if (request !== skinPreviewRequest) return;
      applySkinPose(viewer);
      viewer.loadCape(null);
      if (skin.capeUrl) {
        try { await viewer.loadCape(skin.capeUrl); }
        catch { if (request === skinPreviewRequest) showToast('Cape preview could not be loaded.'); }
        if (request !== skinPreviewRequest) viewer.loadCape(null);
      }
      if (request === skinPreviewRequest) resizeSkinViewer();
    } catch (error) {
      if (request === skinPreviewRequest) {
        empty.hidden = false;
        empty.textContent = 'This skin could not be loaded.';
        showToast(errorMessage(error));
      }
    }
  });
}

function renderSkinLibrary(skins: SkinAsset[]) {
  skinAssets = skins;
  stopSkinInteraction();
  skinThumbObserver?.disconnect();
  skinThumbObserver = undefined;
  const list = byId('skinList');
  list.replaceChildren();
  const addTile = document.createElement('button');
  addTile.type = 'button';
  addTile.id = 'addSkinButton';
  addTile.className = 'add-skin-tile';
  addTile.setAttribute('aria-label', 'Add skin or drop a PNG');
  const addIcon = document.createElement('span');
  addIcon.className = 'add-skin-plus';
  addIcon.append(makeIcon('plus', 'ui-icon', 26));
  const addLabel = document.createElement('strong');
  addLabel.textContent = 'Add skin';
  const addHint = document.createElement('small');
  addHint.className = 'skin-tile-variant';
  addHint.textContent = 'Choose or drop a PNG';
  addTile.append(addIcon, addLabel, addHint);
  addTile.addEventListener('click', () => byId<HTMLInputElement>('skinEditorFileInput').click());
  addTile.addEventListener('dragover', (event) => {
    if (!event.dataTransfer?.types.includes('Files')) return;
    event.preventDefault();
    event.stopPropagation();
    event.dataTransfer.dropEffect = 'copy';
    addTile.classList.add('drag-over');
  });
  addTile.addEventListener('dragleave', (event) => {
    if (!addTile.contains(event.relatedTarget as Node | null)) addTile.classList.remove('drag-over');
  });
  addTile.addEventListener('drop', (event) => {
    if (!event.dataTransfer?.files.length) return;
    event.preventDefault();
    event.stopPropagation();
    addTile.classList.remove('drag-over');
    const files = Array.from(event.dataTransfer.files);
    if (files.length !== 1 || !files[0].name.toLowerCase().endsWith('.png')) {
      showToast('Drop one PNG skin file.');
      return;
    }
    void importSkinAsset(files[0]);
  });
  list.append(addTile);
  if (!skins.length) {
    const empty = document.createElement('div');
    empty.className = 'file-entry';
    empty.textContent = 'Your saved skins will appear here.';
    list.append(empty);
  }
  skins.forEach((skin) => {
    const tile = document.createElement('article');
    tile.className = 'skin-tile';
    tile.draggable = false;
    tile.addEventListener('dragstart', (event) => event.preventDefault());
    tile.setAttribute('aria-current', String(skin.selected));
    const select = document.createElement('button');
    select.type = 'button';
    select.className = 'skin-select';
    select.draggable = false;
    select.setAttribute('aria-label', `Select ${skin.name}`);
    if (skin.selected) {
      const selectedCheck = document.createElement('span');
      selectedCheck.className = 'skin-selected-check';
      selectedCheck.setAttribute('aria-hidden', 'true');
      selectedCheck.append(makeIcon('check', 'ui-icon', 13));
      tile.append(selectedCheck);
    }
    const thumbnail = document.createElement('img');
    thumbnail.className = 'skin-thumb';
    thumbnail.alt = '';
    thumbnail.loading = 'lazy';
    thumbnail.decoding = 'async';
    thumbnail.draggable = false;
    observeSkinThumbnail(skin, thumbnail);
    select.append(thumbnail);
    const details = document.createElement('div');
    details.className = 'skin-tile-name';
    const name = document.createElement('button');
    name.type = 'button';
    name.className = 'skin-name-edit';
    name.textContent = skin.name;
    name.title = 'Rename skin';
    name.setAttribute('aria-label', `Rename ${skin.name}`);
    name.addEventListener('click', () => {
      const input = document.createElement('input');
      input.className = 'skin-name-input';
      input.value = skin.name;
      input.maxLength = 64;
      input.setAttribute('aria-label', 'Skin name');
      name.replaceWith(input);
      input.focus();
      input.select();
      let canceled = false;
      input.addEventListener('keydown', (event) => {
        if (event.key === 'Enter') input.blur();
        if (event.key === 'Escape') { canceled = true; input.blur(); }
      });
      input.addEventListener('blur', async () => {
        if (canceled || input.value.trim() === skin.name) { input.replaceWith(name); return; }
        try { renderSkinLibrary(await window.launcher.renameSkin(skin.id, input.value)); }
        catch (error) { showToast(errorMessage(error)); input.replaceWith(name); }
      }, { once: true });
    });
    const variant = document.createElement('small');
    variant.className = 'skin-tile-variant';
    variant.textContent = `${skin.variant.toUpperCase()} MODEL`;
    details.append(name, variant);
    tile.append(select, details);
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'skin-remove';
    remove.title = `Remove ${skin.name}`;
    remove.setAttribute('aria-label', `Remove ${skin.name}`);
    remove.append(makeIcon('trash', 'ui-icon', 15));
    remove.addEventListener('click', async () => {
      if (!await askConfirm(`Remove ${skin.name} from your skin library?`, 'Remove', true)) return;
      remove.disabled = true;
      try {
        skinThumbCache.delete(skin.id);
        renderSkinLibrary(await window.launcher.removeSkin(skin.id));
      } catch (error) {
        remove.disabled = false;
        showToast(errorMessage(error));
      }
    });
    const edit = document.createElement('button');
    edit.type = 'button';
    edit.className = 'skin-edit';
    edit.title = `Edit ${skin.name}`;
    edit.setAttribute('aria-label', `Edit ${skin.name}`);
    edit.append(makeIcon('pencil', 'ui-icon', 15));
    edit.addEventListener('click', () => openSkinModal(skin));
    tile.append(edit, remove);
    select.addEventListener('click', async () => {
      try {
        renderSkinLibrary(await window.launcher.selectSkin(skin.id));
      } catch (error) {
        showToast(errorMessage(error));
      }
    });
    list.append(tile);
  });
  renderSkinPreview(skins.find((skin) => skin.selected));
}

async function refreshSkinLibrary() {
  renderSkinLibrary(await window.launcher.listSkins());
}

async function detectSkinVariant(file: File): Promise<'classic' | 'slim'> {
  const canvas = document.createElement('canvas');
  const detector = new SkinViewer({ canvas, width: 64, height: 64, renderPaused: true });
  const imageUrl = URL.createObjectURL(file);
  try {
    await detector.loadSkin(imageUrl, { model: 'auto-detect', makeVisible: false });
    return detector.playerObject.skin.modelType === 'slim' ? 'slim' : 'classic';
  } finally {
    detector.dispose();
    URL.revokeObjectURL(imageUrl);
  }
}

async function importSkinAsset(file: File) {
  if (!file.name.toLowerCase().endsWith('.png')) {
    showToast('Choose a PNG skin file.');
    return;
  }
  if (!window.launcher) {
    showToast('Import skins in the ICECORE desktop app.');
    return;
  }
  try {
    const variant = await detectSkinVariant(file);
    renderSkinLibrary(await window.launcher.importSkinFile(file, variant, null));
    showToast(`Skin added as ${variant === 'slim' ? 'slim-arm' : 'classic-arm'}. Use the edit pen to change its model or cape.`);
  } catch (error) {
    showToast(errorMessage(error));
  }
}

function renderModrinthProjects(projects: ModrinthProject[], category: MarketplaceCategory, context: { version: string; loader: LauncherSettings['loader']; instanceId?: string }) {
  const results = byId('modrinthResults');
  results.replaceChildren();
  if (!projects.length) {
    const empty = document.createElement('div');
    empty.className = 'file-entry';
    empty.textContent = 'No projects found.';
    results.append(empty);
    return;
  }
  projects.forEach((project) => {
    const row = document.createElement('article');
    row.className = 'modrinth-result';
    if (project.iconUrl && /^https:\/\/cdn\.modrinth\.com\//.test(project.iconUrl)) {
      const icon = document.createElement('img');
      icon.className = 'modrinth-icon';
      icon.src = project.iconUrl;
      icon.alt = '';
      icon.loading = 'lazy';
      row.append(icon);
    } else {
      const icon = document.createElement('span');
      icon.className = 'modrinth-icon modrinth-icon-fallback';
      icon.textContent = project.title.slice(0, 1).toUpperCase();
      row.append(icon);
    }
    const details = document.createElement('div');
    const title = document.createElement('div');
    title.className = 'modrinth-title';
    title.textContent = project.title;
    const description = document.createElement('div');
    description.className = 'modrinth-description';
    description.textContent = project.description;
    const downloads = document.createElement('small');
    downloads.className = 'skin-tile-variant';
    downloads.textContent = `${project.downloads.toLocaleString()} downloads`;
    details.append(title, description, downloads);
    if (category === 'mod') {
      const controls = document.createElement('div');
      controls.className = 'modrinth-version-controls';
      const versions = document.createElement('button');
      versions.className = 'tiny-action';
      versions.type = 'button';
      const installed = marketplaceInstalledMods.some((mod) => mod.projectId === project.projectId);
      versions.textContent = installed ? 'Installed' : 'Install';
      versions.setAttribute('aria-label', installed ? `Show installed versions of ${project.title}` : `Install ${project.title} for Minecraft ${context.version}`);
      versions.addEventListener('click', () => {
        if (installed) void openCatalogModVersions(project, versions, context);
        else void installMarketplaceMod(project, context, versions, () => searchModrinth(marketplacePage, false));
      });
      controls.append(versions);
      row.append(details, controls);
      results.append(row);
      return;
    }
    const add = document.createElement('button');
    add.className = 'tiny-action';
    add.type = 'button';
    add.textContent = 'Install';
    add.disabled = category === 'datapack' && !byId<HTMLSelectElement>('marketplaceWorldSelect').value;
    add.title = add.disabled ? 'Choose a world first' : `Install ${project.title}`;
    add.addEventListener('click', async () => {
      add.disabled = true;
      add.dataset.installing = 'true';
      add.textContent = 'Installing…';
      try {
        const world = category === 'datapack' ? byId<HTMLSelectElement>('marketplaceWorldSelect').value : undefined;
        const result = await window.launcher.addModrinth(project.projectId, category, context.version, context.loader, world, undefined, context.instanceId);
        add.dataset.installed = 'true';
        if (world) add.dataset.installedWorld = world;
        add.textContent = 'Installed';
        showToast(`${project.title} installed.${result.installedDependencies ? ` ${result.installedDependencies} required ${result.installedDependencies === 1 ? 'dependency was' : 'dependencies were'} installed too.` : ''}`);
      } catch (error) {
        showToast(errorMessage(error));
      } finally {
        delete add.dataset.installing;
        if (add.dataset.installed !== 'true') {
          add.disabled = category === 'datapack' && !byId<HTMLSelectElement>('marketplaceWorldSelect').value;
          add.textContent = 'Install';
        }
      }
    });
    row.append(details, add);
    results.append(row);
  });
}

async function installMarketplaceMod(
  project: ModrinthProject,
  context: { version: string; loader: LauncherSettings['loader']; instanceId?: string },
  button: HTMLButtonElement,
  refresh: () => Promise<void>,
) {
  button.disabled = true;
  button.textContent = 'Installing…';
  try {
    const result = await window.launcher.addModrinth(project.projectId, 'mod', context.version, context.loader, undefined, undefined, context.instanceId);
    const dependencyNotice = result.installedDependencies
      ? ` Installed ${result.installedDependencies} required ${result.installedDependencies === 1 ? 'dependency' : 'dependencies'}.`
      : '';
    showToast(`${project.title} installed for Minecraft ${context.version} (${loaderLabel(context.loader)}).${dependencyNotice}`);
    await refresh();
  } catch (error) {
    button.disabled = false;
    button.textContent = 'Install';
    showToast(errorMessage(error));
  }
}

async function searchModrinth(page = 1, useCurrentQuery = true) {
  const context = marketplaceContext;
  if (!context) return;
  const category = marketplaceCategory;
  const request = ++marketplaceRequest;
  if (useCurrentQuery) marketplaceQuery = byId<HTMLInputElement>('modrinthSearchInput').value.trim();
  const query = marketplaceQuery;
  const button = byId<HTMLButtonElement>('modrinthSearchButton');
  button.disabled = true;
  byId<HTMLButtonElement>('marketplacePrevious').disabled = true;
  byId<HTMLButtonElement>('marketplaceNext').disabled = true;
  byId('modrinthResults').replaceChildren();
  byId('modrinthStatus').textContent = 'Searching Modrinth…';
  try {
    const result = await window.launcher.searchModrinth(query, category, context.version, context.loader, page);
    if (request !== marketplaceRequest || context !== marketplaceContext) return;
    if (!result || !Array.isArray(result.items) || !Number.isFinite(result.total) || !Number.isInteger(result.page) || !Number.isInteger(result.pageSize) || result.pageSize < 1) {
      throw new Error('The launcher connection is outdated. Close ICECORE and reopen the desktop app.');
    }
    marketplaceInstalledMods = category === 'mod'
      ? (await window.launcher.getInstanceDetails(context.version, 'mods', context.loader, context.instanceId).catch(() => undefined))?.mods ?? []
      : [];
    if (request !== marketplaceRequest || context !== marketplaceContext) return;
    marketplacePage = result.page;
    renderModrinthProjects(result.items, category, context);
    byId('modrinthStatus').textContent = `${result.total.toLocaleString()} results · Minecraft ${context.version}${category === 'mod' ? ` · ${loaderLabel(context.loader)}` : ''}`;
    const pageCount = Math.max(1, Math.ceil(result.total / result.pageSize));
    byId('marketplacePagination').hidden = result.total === 0;
    byId('marketplacePageLabel').textContent = `Page ${result.page} / ${pageCount}`;
    byId<HTMLButtonElement>('marketplacePrevious').disabled = result.page <= 1;
    byId<HTMLButtonElement>('marketplaceNext').disabled = result.page >= pageCount || result.page >= 100000;
  } catch (error) {
    if (request !== marketplaceRequest || context !== marketplaceContext) return;
    byId('marketplacePagination').hidden = true;
    byId('modrinthStatus').textContent = errorMessage(error);
  } finally {
    if (request === marketplaceRequest) button.disabled = false;
  }
}


function renderModsFilters() {
  document.querySelectorAll<HTMLButtonElement>('[data-library-category]').forEach((button) => {
    button.setAttribute('aria-selected', String(button.dataset.libraryCategory === modsCategory));
  });
  document.querySelectorAll<HTMLButtonElement>('[data-library-loader]').forEach((button) => {
    button.setAttribute('aria-pressed', String(button.dataset.libraryLoader === modsLoader));
  });
  byId<HTMLInputElement>('modsSearchInput').placeholder = `Search ${modsCategory === 'modpack' ? 'modpacks' : 'mods'}...`;
}

function renderModsProjects(projects: ModrinthProject[]) {
  const list = byId('modsResultList');
  list.replaceChildren();
  if (!projects.length) {
    const empty = document.createElement('div');
    empty.className = 'mods-empty';
    empty.textContent = 'No projects found for these filters.';
    list.append(empty);
    return;
  }
  projects.forEach((project) => {
    const row = document.createElement('article');
    row.className = 'mods-result-row';
    const icon = document.createElement('div');
    icon.className = 'mods-result-icon';
    let safeIconUrl = false;
    try {
      const iconUrl = project.iconUrl ? new URL(project.iconUrl) : undefined;
      safeIconUrl = iconUrl?.protocol === 'https:' && iconUrl.hostname === 'cdn.modrinth.com';
    } catch {
      safeIconUrl = false;
    }
    if (safeIconUrl && project.iconUrl) {
      const image = document.createElement('img');
      image.src = project.iconUrl;
      image.alt = '';
      image.loading = 'lazy';
      image.decoding = 'async';
      icon.append(image);
    } else {
      icon.textContent = project.title.slice(0, 1).toUpperCase();
    }
    const details = document.createElement('div');
    details.className = 'mods-result-main';
    const canChooseVersion = modsCategory === 'mod' && modsLoader !== 'quilt';
    const title = document.createElement('div');
    title.className = 'mods-result-title';
    title.textContent = project.title;
    const description = document.createElement('div');
    description.className = 'mods-result-description';
    description.textContent = project.description || 'No description provided.';
    const meta = document.createElement('div');
    meta.className = 'mods-result-meta';
    const downloads = document.createElement('span');
    downloads.textContent = `${project.downloads.toLocaleString()} downloads`;
    const type = document.createElement('span');
    type.textContent = modsCategory === 'modpack' ? 'MODPACK' : `${modsLoader.toUpperCase()} MOD`;
    meta.append(downloads, type);
    details.append(title, description, meta);
    row.append(icon, details);
    const installed = modsInstalled.find((mod) => mod.projectId === project.projectId
      || (!mod.projectId && mod.projectTitle?.toLocaleLowerCase() === project.title.toLocaleLowerCase()));
    if (canChooseVersion) {
      const open = document.createElement('button');
      open.type = 'button';
      open.className = 'mods-result-open-action';
      open.setAttribute('aria-label', `Show versions for ${project.title}`);
      open.addEventListener('click', () => void openCatalogModVersions(project, open));
      row.append(open);
    }

    const action = document.createElement('button');
    action.type = 'button';
    action.className = 'tiny-action mods-result-action';
    if (!canChooseVersion) {
      action.textContent = modsCategory === 'modpack' ? 'View pack' : 'View';
      action.setAttribute('aria-label', `Open ${project.title} on Modrinth`);
      action.addEventListener('click', () => void window.launcher.openMarketplaceProject('modrinth', modsCategory, project.slug).catch((error: unknown) => showToast(errorMessage(error))));
      if (modsCategory === 'modpack') {
        const install = document.createElement('button');
        install.type = 'button';
        install.className = 'tiny-action mods-result-action';
        install.textContent = 'Install pack';
        install.addEventListener('click', async () => {
          if (!await askConfirm(`Install ${project.title} as a new instance? Its mods download by themselves.`, 'Install')) return;
          install.disabled = true;
          install.textContent = 'Installing…';
          try {
            await window.launcher.installModpackLink(`https://modrinth.com/modpack/${project.slug}`);
            await refreshBootstrap();
            playInterfaceSuccessSound();
            showToast(`${project.title} is installed. Find it in Instances.`);
            achieve('packFromLink');
            install.textContent = 'Installed';
          } catch (error) {
            showToast(errorMessage(error));
            install.disabled = false;
            install.textContent = 'Install pack';
          }
        });
        row.append(install);
      }
      row.append(action);
      list.append(row);
      return;
    }

    const choose = document.createElement('button');
    choose.type = 'button';
    choose.className = 'tiny-action mods-result-action';
    choose.textContent = installed ? 'Installed' : 'Install';
    const controls = document.createElement('div');
    controls.className = 'mods-result-controls';
    choose.addEventListener('click', () => {
      const context = { version: modsVersion, loader: modsLoader as LauncherSettings['loader'], instanceId: getModsInstanceId() };
      if (installed) void openCatalogModVersions(project, choose, context);
      else void installMarketplaceMod(project, context, choose, () => searchModsMarketplace(modsPage));
    });
    controls.append(choose);
    row.append(controls);
    list.append(row);
  });
}

async function searchModsMarketplace(page = 1) {
  if (!bootstrap || !window.launcher) {
    byId('modsCatalogStatus').textContent = 'Open ICECORE from the desktop app to search the marketplace.';
    return;
  }
  const request = ++modsRequest;
  modsPage = page;
  modsQuery = byId<HTMLInputElement>('modsSearchInput').value.trim();
  const button = byId<HTMLButtonElement>('modsSearchButton');
  button.disabled = true;
  byId('modsResultList').replaceChildren();
  byId('modsCatalogStatus').textContent = 'Searching Modrinth...';
  byId('modsPagination').hidden = true;
  try {
    const result = await window.launcher.searchModrinth(modsQuery, modsCategory, modsVersion, modsLoader, page);
    if (request !== modsRequest) return;
    if (!result || !Array.isArray(result.items) || !Number.isFinite(result.total)) throw new Error('The launcher returned an invalid marketplace response.');
    modsInstalled = modsCategory === 'mod' && modsLoader !== 'quilt'
      ? (await window.launcher.getInstanceDetails(modsVersion, 'mods', modsLoader, getModsInstanceId()).catch(() => undefined))?.mods ?? []
      : [];
    if (request !== modsRequest) return;
    renderModsProjects(result.items);
    const pageCount = Math.max(1, Math.ceil(result.total / result.pageSize));
    byId('modsCatalogStatus').textContent = `${result.total.toLocaleString()} results · Minecraft ${modsVersion} · ${modsCategory === 'modpack' ? 'Modpacks' : modsLoader === 'quilt' ? 'Quilt' : loaderLabel(modsLoader)}`;
    byId('modsPagination').hidden = result.total === 0;
    byId('modsPageLabel').textContent = `Page ${result.page} / ${pageCount}`;
    byId<HTMLButtonElement>('modsPreviousPage').disabled = result.page <= 1;
    byId<HTMLButtonElement>('modsNextPage').disabled = result.page >= pageCount;
  } catch (error) {
    if (request !== modsRequest) return;
    byId('modsCatalogStatus').textContent = errorMessage(error);
    renderModsProjects([]);
  } finally {
    if (request === modsRequest) button.disabled = false;
  }
}

function getModsInstanceId() {
  const profiles = bootstrap?.instances.filter((instance) => instance.version === modsVersion && instance.loader === modsLoader) ?? [];
  return profiles.find((instance) => instance.id === bootstrap?.settings.instanceId)?.id ?? profiles[0]?.id;
}

async function openModsPage() {
  if (!bootstrap || !window.launcher) {
    byId('modsCatalogStatus').textContent = 'Open ICECORE from the desktop app to search the marketplace.';
    return;
  }
  const versionSelect = byId<HTMLSelectElement>('modsVersionSelect');
  versionSelect.replaceChildren(...bootstrap.versions.map((version) => new Option(version.id, version.id)));
  modsVersion = bootstrap.versions.some((version) => version.id === modsVersion) ? modsVersion : bootstrap.settings.version;
  if (!bootstrap.versions.some((version) => version.id === modsVersion)) modsVersion = bootstrap.versions[0]?.id ?? '';
  versionSelect.value = modsVersion;
  renderModsFilters();
  await searchModsMarketplace(1);
}

async function setMarketplaceCategory(category: MarketplaceCategory) {
  const context = marketplaceContext;
  if (!context) return;
  marketplaceRequest++;
  byId<HTMLButtonElement>('modrinthSearchButton').disabled = false;
  byId('marketplacePagination').hidden = true;
  byId('modrinthResults').replaceChildren();
  byId('modrinthStatus').textContent = 'Loading…';
  marketplaceCategory = category;
  document.querySelectorAll<HTMLButtonElement>('[data-marketplace-category]').forEach((button) => {
    button.setAttribute('aria-selected', String(button.dataset.marketplaceCategory === category));
  });
  byId('marketplaceWorld').hidden = category !== 'datapack';
  const worldSelect = byId<HTMLSelectElement>('marketplaceWorldSelect');
  worldSelect.replaceChildren(new Option('Choose a world', ''));
  if (category === 'datapack') {
    try {
      const worlds = await window.launcher.getInstanceDetails(context.version, 'worlds', context.loader, context.instanceId);
      if (marketplaceContext !== context || marketplaceCategory !== category) return;
      worlds.entries.filter((entry) => entry.kind === 'FOLDER').forEach((entry) => worldSelect.add(new Option(entry.name, entry.name)));
      if (worldSelect.options.length === 1) worldSelect.options[0].text = 'No worlds found';
    } catch (error) {
      if (marketplaceContext !== context || marketplaceCategory !== category) return;
      showToast(errorMessage(error));
    }
  }
  if (marketplaceContext === context && marketplaceCategory === category) await searchModrinth();
}

function openMarketplace() {
  if (!selectedInstanceVersion || !bootstrap) return;
  marketplaceContext = { version: selectedInstanceVersion, loader: selectedInstanceLoader, instanceId: selectedInstanceId };
  byId('instanceManager').hidden = true;
  byId('instanceMarketplace').hidden = false;
  byId<HTMLInputElement>('modrinthSearchInput').value = '';
  void setMarketplaceCategory('mod');
}

function closeMarketplace() {
  marketplaceRequest++;
  marketplaceContext = undefined;
  byId<HTMLButtonElement>('modrinthSearchButton').disabled = false;
  byId('instanceMarketplace').hidden = true;
  byId('instanceManager').hidden = false;
  if (selectedInstanceVersion) void loadInstanceSection(selectedInstanceVersion, currentInstanceSection);
  void refreshBootstrap().catch((error: unknown) => showToast(errorMessage(error)));
}

async function selectVersion(version: string) {
  try {
    const settings = await window.launcher.selectVersion(version);
    if (bootstrap) bootstrap.settings = settings;
    await refreshBootstrap();
    return true;
  } catch (error) {
    showToast(errorMessage(error));
    return false;
  }
}

async function selectLoader(loader: LauncherSettings['loader']) {
  try {
    const settings = await window.launcher.saveSettings({ loader });
    if (bootstrap) bootstrap.settings = settings;
    await refreshBootstrap();
    return true;
  } catch (error) {
    showToast(errorMessage(error));
    return false;
  }
}

function renderVersions(versions: VersionChoice[], selectedVersion: string) {
  const selectedLoader = bootstrap?.settings.loader ?? 'fabric';
  byId('versionValue').textContent = selectedVersion;
  byId('heroVersionDetail').textContent = selectedVersion;
  byId('loaderValue').textContent = loaderLabel(selectedLoader);
  const families = [...new Set(versions.map((version) => versionFamily(version.id)))];
  byId('versionCards').replaceChildren(...families.flatMap((family) => {
    const list = versions.filter((version) => versionFamily(version.id) === family);
    const heading = textElement('div', 'ver-family', `Minecraft ${family}`);
    heading.append(textElement('small', '', `${list.filter((version) => version.installed).length} of ${list.length} installed`));
    const grid = textElement('div', 'ver-grid', '');
    grid.append(...list.map((version) => versionTile(version, version.id === selectedVersion)));
    return [heading, grid];
  }));
}

function versionTile(version: VersionChoice, selected: boolean) {
  const tile = textElement('button', `ver${version.installed ? ' installed' : ''}`, '');
  tile.type = 'button';
  tile.disabled = !version.minecraftAvailable;
  tile.setAttribute('aria-pressed', String(selected));
  const state = textElement('span', 'ver-state', '');
  state.append(makeIcon(version.installed ? 'check' : 'download', 'ui-icon', 12), version.installed ? 'Installed' : 'Not installed');
  tile.append(...versionPhoto(versionArt[version.id], 'ver-photo'), state, textElement('strong', '', version.id),
    textElement('span', '', !version.minecraftAvailable ? 'Not available' : selected ? 'Selected' : 'Click to select'));
  tile.addEventListener('click', async () => {
    if (!selected && !await selectVersion(version.id)) return;
    setPage('play');
    openVersionPicker('loader');
  });
  return tile;
}

function openNewsEditor(post?: NewsPost) {
  editingPostId = post?.id;
  byId<HTMLInputElement>('newsPostTitle').value = post?.title ?? '';
  byId<HTMLTextAreaElement>('newsPostBody').value = post?.body ?? '';
  newsMedia ??= newsComposer(byId('newsEditorTools'), byId('newsMediaPreview'), byId<HTMLTextAreaElement>('newsPostBody'), showToast);
  newsMedia.set(post?.media);
  byId('savePost').textContent = post ? 'Save changes' : 'Publish post';
  byId('newsEditor').hidden = false;
  byId<HTMLInputElement>('newsPostTitle').focus();
}

function renderNews() {
  const list = byId('newsList');
  list.replaceChildren();
  for (const tab of document.querySelectorAll<HTMLElement>('[data-news-tab]')) tab.setAttribute('aria-selected', String(tab.dataset.newsTab === newsTab));
  byId('newPost').hidden = newsTab !== 'news';
  if (newsTab === 'updates') {
    byId('newsEditor').hidden = true;
    void renderDevlog(list, bootstrap?.appVersion ?? '0.0.0', () => newsTab === 'updates');
    return;
  }
  const visible = newsPosts.filter((post) => post.category === 'news')
    .sort((first, second) => Date.parse(second.createdAt) - Date.parse(first.createdAt));
  if (!visible.length) {
    const empty = document.createElement('div');
    empty.className = 'news-empty';
    empty.textContent = 'No news right now. New updates and events show up here.';
    list.append(empty);
    return;
  }
  visible.forEach((post, index) => {
    // The newest post is bigger; posts from the last week say NEW.
    const created = Date.parse(post.createdAt);
    const days = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(created).setHours(0, 0, 0, 0)) / 86_400_000);
    const article = document.createElement('article');
    article.className = `news-post news-card${index === 0 ? ' featured' : ''}`;
    article.style.setProperty('--order', String(Math.min(index, 10)));
    const badge = document.createElement('span');
    badge.className = 'news-card-icon';
    badge.append(createElement(Megaphone, { width: index === 0 ? 22 : 18, height: index === 0 ? 22 : 18, 'stroke-width': 2, 'aria-hidden': 'true' }));
    const top = document.createElement('div');
    top.className = 'news-post-top';
    const meta = document.createElement('span');
    meta.className = 'news-post-meta';
    if (days < 7) {
      const fresh = document.createElement('b');
      fresh.className = 'news-new';
      fresh.textContent = 'NEW';
      meta.append(fresh);
    }
    meta.append(document.createTextNode(`${new Date(created).toLocaleDateString([], { day: 'numeric', month: 'long', year: 'numeric' })} · ${days < 1 ? 'today' : days === 1 ? 'yesterday' : `${days} days ago`}`));
    const actions = document.createElement('div');
    actions.className = 'news-post-actions';
    const edit = document.createElement('button');
    edit.className = 'news-icon-button';
    edit.type = 'button';
    edit.title = 'Edit';
    edit.setAttribute('aria-label', `Edit "${post.title}"`);
    edit.append(makeIcon('pencil', 'ui-icon', 15));
    edit.addEventListener('click', () => openNewsEditor(post));
    const remove = document.createElement('button');
    remove.className = 'news-icon-button danger';
    remove.type = 'button';
    remove.title = 'Delete';
    remove.setAttribute('aria-label', `Delete "${post.title}"`);
    remove.append(makeIcon('trash', 'ui-icon', 15));
    remove.addEventListener('click', async () => {
      if (!await askConfirm(`Delete "${post.title}"?`, 'Delete', true)) return;
      try {
        newsPosts = await window.launcher.removeNewsPost(post.id);
        if (editingPostId === post.id) byId('newsEditor').hidden = true;
        renderNews();
      } catch (error) { showToast(errorMessage(error)); }
    });
    actions.append(edit, remove);
    top.append(meta, actions);
    const title = document.createElement('h3');
    title.textContent = post.title;
    const body = document.createElement('p');
    body.textContent = post.body;
    const main = document.createElement('div');
    main.className = 'news-card-main';
    main.append(top, title, body);
    const pictures = mediaGrid(post.media);
    if (pictures) main.append(pictures);
    // Long posts open with "Read more".
    if (post.body.length > (index === 0 ? 420 : 220)) {
      body.classList.add('clamped');
      const more = document.createElement('button');
      more.className = 'news-more';
      more.type = 'button';
      more.textContent = 'Read more';
      more.addEventListener('click', () => {
        const open = body.classList.toggle('clamped');
        more.textContent = open ? 'Read more' : 'Show less';
      });
      main.append(more);
    }
    article.append(badge, main);
    list.append(article);
  });
}

function formatPlaytime(elapsedMs: number) {
  const minutes = Math.floor(Math.max(0, elapsedMs || 0) / 60000);
  return `${Math.floor(minutes / 60)}h ${String(minutes % 60).padStart(2, '0')}m`;
}

function setInstanceEditorTab(tab: 'game' | 'profile' | 'import') {
  byId('instanceGamePanel').hidden = tab !== 'game';
  byId('instanceProfilePanel').hidden = tab !== 'profile';
  byId('instanceImportPanel').hidden = tab !== 'import';
  byId<HTMLButtonElement>('instanceEditorSave').hidden = tab === 'import';
  document.querySelectorAll<HTMLButtonElement>('[data-instance-editor-tab]').forEach((button) => {
    button.setAttribute('aria-selected', String(button.dataset.instanceEditorTab === tab));
  });
}

/** The version picker of the instance editor: a panel of version tiles grouped by series, filtered by what is typed. */
function versionSeries(id: string) {
  const parts = id.split('.');
  return parts[0] === '1' ? `${parts[0]}.${parts[1] ?? ''}` : parts[0];
}
function renderVersionPop() {
  const pop = byId('instanceVersionPop');
  if (pop.hidden) return;
  const input = byId<HTMLInputElement>('instanceVersionSearch');
  const available = bootstrap?.versions ?? [];
  const query = input.value.trim().toLocaleLowerCase();
  // A version that is chosen already shows everything; typing narrows it down.
  const exact = available.some((version) => version.id === input.value);
  const matches = exact ? available : available.filter((version) => version.id.toLocaleLowerCase().includes(query));
  if (!matches.length) {
    const empty = document.createElement('p');
    empty.className = 'version-pop-empty';
    empty.textContent = available.length ? 'No version matches that search.' : 'No versions are free for this mod loader.';
    pop.replaceChildren(empty);
    return;
  }
  const groups = new Map<string, string[]>();
  for (const version of matches) {
    const series = versionSeries(version.id);
    groups.set(series, [...(groups.get(series) ?? []), version.id]);
  }
  const sections = [...groups].map(([series, ids]) => {
    const section = document.createElement('div');
    section.className = 'version-pop-group';
    const heading = document.createElement('div');
    heading.className = 'version-pop-heading';
    heading.textContent = series.startsWith('1.') ? `Minecraft ${series}` : `Minecraft ${series}.x`;
    const grid = document.createElement('div');
    grid.className = 'version-pop-grid';
    for (const id of ids) {
      const tile = document.createElement('button');
      tile.type = 'button';
      tile.className = 'version-pop-tile';
      tile.textContent = id;
      tile.setAttribute('aria-pressed', String(id === input.value));
      tile.addEventListener('mousedown', (event) => event.preventDefault());
      tile.addEventListener('click', () => {
        input.value = id;
        input.dispatchEvent(new Event('input', { bubbles: true }));
        closeVersionPop();
      });
      grid.append(tile);
    }
    section.append(heading, grid);
    return section;
  });
  pop.replaceChildren(...sections);
  pop.querySelector<HTMLElement>('[aria-pressed="true"]')?.scrollIntoView({ block: 'nearest' });
}
function openVersionPop() {
  const input = byId<HTMLInputElement>('instanceVersionSearch');
  if (input.disabled) return;
  const pop = byId('instanceVersionPop');
  if (!pop.hidden) return;
  pop.hidden = false;
  input.setAttribute('aria-expanded', 'true');
  renderVersionPop();
}
function closeVersionPop() {
  byId('instanceVersionPop').hidden = true;
  byId('instanceVersionSearch').setAttribute('aria-expanded', 'false');
}

function filterInstanceVersions(selectFirstAvailable = false) {
  const input = byId<HTMLInputElement>('instanceVersionSearch');
  const query = input.value.trim().toLocaleLowerCase();
  const datalist = byId<HTMLDataListElement>('instanceVersionOptions');
  const available = bootstrap?.versions ?? [];
  const matches = available.filter((version) => version.id.toLocaleLowerCase().includes(query));
  datalist.replaceChildren(...matches.map((version) => new Option(version.id, version.id)));
  renderVersionPop();
  if (selectFirstAvailable && (!available.some((version) => version.id === input.value) || !input.value)) input.value = available[0]?.id ?? '';
  input.disabled = Boolean(editingInstance);
  input.setCustomValidity(input.value && !available.some((version) => version.id === input.value) ? 'Choose a supported version from the list.' : '');
  if (!editingInstance && !available.length) byId('instanceEditorHint').textContent = `No unused Minecraft versions for ${loaderLabel(byId<HTMLSelectElement>('instanceLoaderSelect').value as LauncherSettings['loader'])}. Choose another mod loader.`;
  else if (!editingInstance && query && !matches.length) byId('instanceEditorHint').textContent = 'No supported versions match that search.';
  else if (!editingInstance) byId('instanceEditorHint').textContent = 'Choose a version from this searchable field.';
}

function renderInstanceProfilePreview() {
  const name = byId<HTMLInputElement>('instanceNameInput').value.trim() || 'Minecraft';
  byId('instanceProfileNamePreview').textContent = name;
  byId('instanceProfileMetaPreview').textContent = `${byId<HTMLInputElement>('instanceVersionSearch').value || 'Minecraft'} · ${loaderLabel(byId<HTMLSelectElement>('instanceLoaderSelect').value as LauncherSettings['loader'])}`;
  const avatar = byId<HTMLImageElement>('instanceAvatarPreview');
  const fallback = byId('instanceAvatarFallback');
  avatar.hidden = !editedInstanceAvatar;
  avatar.src = editedInstanceAvatar ?? '';
  fallback.hidden = Boolean(editedInstanceAvatar);
  fallback.textContent = name.slice(0, 1).toUpperCase();
  byId('removeInstanceAvatar').hidden = !editedInstanceAvatar;
  byId('removeInstanceBanner').hidden = !editedInstanceBanner;
  const banner = byId('instanceBannerPreview');
  banner.style.backgroundImage = editedInstanceBanner
    ? `linear-gradient(0deg, #06131ccc, transparent 70%), url("${editedInstanceBanner}")`
    : 'linear-gradient(140deg, #1a5864, #234b65 55%, #193c54)';
}

function openInstanceEditor(instance?: LauncherInstance, profileTab = false) {
  instanceEditorReturnFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  editingInstance = instance;
  instanceEditorDirty = false;
  editedInstanceAvatar = instance?.avatarDataUrl ?? null;
  editedInstanceBanner = instance?.bannerDataUrl ?? null;
  byId('instanceEditorTitle').textContent = instance ? 'Edit instance profile' : 'Add instance';
  byId('instanceEditorSave').textContent = instance ? 'Save changes' : 'Create instance';
  byId<HTMLInputElement>('instanceNameInput').value = instance?.name ?? '';
  selectedModpackFile = undefined;
  selectedModpackPreview = undefined;
  byId<HTMLInputElement>('instancePackFileInput').value = '';
  byId<HTMLInputElement>('instancePackNameInput').value = '';
  byId('instancePackStatus').textContent = 'Choose a supported modpack export.';
  byId<HTMLInputElement>('instanceCodeInput').value = '';
  byId('instanceCodeStatus').textContent = 'Somebody gave you a code? Type it here. The mods download by themselves.';
  byId<HTMLButtonElement>('installInstanceCode').disabled = true;
  byId<HTMLInputElement>('instanceLinkInput').value = '';
  byId('instanceLinkStatus').textContent = 'Paste a modpack page from Modrinth or CurseForge. The launcher picks the newest version it can run.';
  byId<HTMLButtonElement>('installInstanceLink').disabled = true;
  byId<HTMLButtonElement>('instanceImportTab').disabled = Boolean(instance);
  const versionInput = byId<HTMLInputElement>('instanceVersionSearch');
  versionInput.value = instance?.version ?? '';
  const loaderSelect = byId<HTMLSelectElement>('instanceLoaderSelect');
  loaderSelect.value = instance?.loader ?? bootstrap?.settings.loader ?? 'fabric';
  loaderSelect.disabled = Boolean(instance && !instance.canChangeLoader);
  Array.from(loaderSelect.options).forEach((option) => { option.disabled = false; });
  versionInput.disabled = Boolean(instance);
  if (!instance) {
    const preferred = bootstrap?.settings.version;
    if (preferred && bootstrap?.versions.some((entry) => entry.id === preferred)) versionInput.value = preferred;
  }
  byId('instanceEditorHint').textContent = instance
    ? instance.canChangeLoader
      ? 'This instance is empty, so its mod loader can be changed. Adding files will lock the loader.'
      : 'This instance contains files. Its mod loader is locked to protect them.'
    : 'Choose a name, version, and loader for this instance.';
  filterInstanceVersions(!instance);
  byId('instanceEditorBackdrop').classList.add('open');
  setInstanceEditorTab(profileTab ? 'profile' : 'game');
  renderInstanceProfilePreview();
  requestAnimationFrame(() => byId<HTMLInputElement>(profileTab ? 'chooseInstanceAvatar' : 'instanceNameInput').focus());
}

function closeInstanceEditor() {
  if (instanceEditorDirty) {
    byId('unsavedInstanceBackdrop').classList.add('open');
    requestAnimationFrame(() => byId<HTMLButtonElement>('unsavedInstanceStay').focus());
    return;
  }
  finishClosingInstanceEditor();
}

function finishClosingInstanceEditor() {
  byId('instanceEditorBackdrop').classList.remove('open');
  byId('unsavedInstanceBackdrop').classList.remove('open');
  editingInstance = undefined;
  instanceEditorDirty = false;
  const returnFocus = instanceEditorReturnFocus;
  instanceEditorReturnFocus = null;
  if (returnFocus?.isConnected) returnFocus.focus();
  else byId('addInstanceButton').focus();
}

function discardUnsavedInstanceChanges() {
  finishClosingInstanceEditor();
}

function continueEditingInstance() {
  byId('unsavedInstanceBackdrop').classList.remove('open');
  requestAnimationFrame(() => byId<HTMLButtonElement>('instanceEditorSave').focus());
}

async function normalizeProfileImage(file: File, width: number, height: number) {
  if (file.size > 20 * 1024 * 1024) throw new Error('Choose an image smaller than 20 MB.');
  const bitmap = await createImageBitmap(file);
  try {
    if (!bitmap.width || !bitmap.height || bitmap.width > 12000 || bitmap.height > 12000) throw new Error('Image dimensions are too large.');
    const scale = Math.max(width / bitmap.width, height / bitmap.height);
    const cropWidth = width / scale;
    const cropHeight = height / scale;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Could not process this image.');
    context.imageSmoothingEnabled = true;
    context.imageSmoothingQuality = 'high';
    context.drawImage(bitmap, (bitmap.width - cropWidth) / 2, (bitmap.height - cropHeight) / 2, cropWidth, cropHeight, 0, 0, width, height);
    return canvas.toDataURL('image/png');
  } finally {
    bitmap.close();
  }
}

function openDeleteInstance(instance: LauncherInstance) {
  instanceDeleteReturnFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  pendingInstanceDelete = instance;
  byId('deleteInstanceTitle').textContent = `Delete ${instance.name}?`;
  byId('deleteInstanceMessage').textContent = `Minecraft ${instance.version} · ${loaderLabel(instance.loader)}. This permanently deletes its mods, worlds, and local files.`;
  const confirm = byId<HTMLButtonElement>('deleteInstanceConfirm');
  confirm.disabled = false;
  byId('deleteInstanceBackdrop').classList.add('open');
  requestAnimationFrame(() => byId<HTMLButtonElement>('deleteInstanceCancel').focus());
}

function closeDeleteInstance() {
  byId('deleteInstanceBackdrop').classList.remove('open');
  pendingInstanceDelete = undefined;
  const returnFocus = instanceDeleteReturnFocus;
  instanceDeleteReturnFocus = null;
  if (returnFocus?.isConnected) returnFocus.focus();
  else byId<HTMLInputElement>('instanceSearch').focus();
}

async function confirmDeleteInstance() {
  const instance = pendingInstanceDelete;
  if (!instance || !window.launcher) return;
  const button = byId<HTMLButtonElement>('deleteInstanceConfirm');
  button.disabled = true;
  try {
    await window.launcher.deleteInstance(instance.id);
    if (selectedInstanceId === instance.id) {
      selectedInstanceId = '';
      selectedInstanceVersion = '';
      byId('instanceDetail').hidden = true;
      byId('instanceGrid').hidden = false;
    }
    closeDeleteInstance();
    await refreshBootstrap();
    byId<HTMLInputElement>('instanceSearch').focus();
    showToast(`${instance.name} deleted.`);
  } catch (error) {
    showToast(errorMessage(error));
  } finally {
    button.disabled = false;
  }
}

const ART_KEY = 'versionArt';
let versionArt: Record<string, string> = {};
try {
  versionArt = JSON.parse(localStorage.getItem(ART_KEY) ?? '{}') as Record<string, string>;
} catch { /* Loaded again below. */ }

/** The pictures of the versions. The addresses are kept, so they are there at once the next time. */
async function loadVersionArt() {
  const art = await window.launcher.getVersionArt().catch(() => ({}));
  if (!Object.keys(art).length || JSON.stringify(art) === JSON.stringify(versionArt)) return;
  versionArt = art;
  localStorage.setItem(ART_KEY, JSON.stringify(art));
  if (!bootstrap) return;
  renderInstances(bootstrap.instances);
  renderVersions(bootstrap.versions, bootstrap.settings.version);
}

function versionPhoto(source: string | undefined, className: string) {
  if (!source) return [];
  const image = document.createElement('img');
  image.className = className;
  image.alt = '';
  image.decoding = 'async';
  image.draggable = false;
  image.addEventListener('error', () => image.remove());
  image.src = source;
  return [image];
}

function textElement<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text: string) {
  const element = document.createElement(tag);
  element.className = className;
  element.textContent = text;
  return element;
}

function lastPlayedLabel(time: number | undefined) {
  if (!time) return 'Never played';
  const day = (value: number) => new Date(value).setHours(0, 0, 0, 0);
  const days = Math.round((day(Date.now()) - day(time)) / 86_400_000);
  return days <= 0 ? 'Played today' : days === 1 ? 'Played yesterday' : days < 30 ? `Played ${days} days ago` : `Played ${new Date(time).toLocaleDateString()}`;
}

function renderInstances(instances: LauncherInstance[]) {
  const grid = byId('instanceGrid');
  const noInstances = !instances.length;
  grid.toggleAttribute('data-empty', noInstances);
  document.querySelector<HTMLElement>('.instance-toolbar')!.hidden = noInstances;
  setButtonLabel(byId('playButton'), noInstances ? 'plus' : 'play', noInstances ? 'Create an instance' : 'Play');
  if (noInstances) {
    const empty = textElement('div', 'inst-first', '');
    const create = textElement('button', 'play-button', '');
    create.type = 'button';
    setButtonLabel(create, 'plus', 'Create an instance');
    create.addEventListener('click', () => openInstanceEditor());
    empty.append(create, textElement('p', '', 'An instance is your own Minecraft: one version with its own mods, worlds and settings.'));
    grid.replaceChildren(empty);
    return;
  }
  const query = byId<HTMLInputElement>('instanceSearch').value.trim().toLocaleLowerCase();
  const visible = instances.filter((instance) => [instance.name, instance.version, loaderLabel(instance.loader)].some((value) => value.toLocaleLowerCase().includes(query)));
  grid.replaceChildren(...visible.map(instanceTile));
  if (!visible.length) grid.append(textElement('div', 'instance-empty', 'No instances match your search.'));
  else if (!query) {
    const add = textElement('button', 'inst-new', '');
    add.type = 'button';
    add.append(makeIcon('plus', 'ui-icon', 28), textElement('span', '', 'New instance'));
    add.addEventListener('click', () => openInstanceEditor());
    grid.append(add);
  }
}

function instanceTile(instance: LauncherInstance) {
  const card = textElement('article', `inst instance-card-data${instance.selected ? ' selected' : ''}`, '');
  card.dataset.instanceId = instance.id;
  card.dataset.instanceVersion = instance.version;
  card.dataset.instanceLoader = instance.loader;
  card.tabIndex = 0;
  card.setAttribute('role', 'button');
  card.setAttribute('aria-label', `Open ${instance.name}, Minecraft ${instance.version}, ${loaderLabel(instance.loader)}`);
  const compatible = instance.minecraftAvailable && instance.loaderAvailable;

  const top = textElement('div', 'inst-top', '');
  const badges = textElement('div', 'inst-badges', '');
  badges.append(textElement('span', 'inst-badge', instance.version));
  if (instance.selected) badges.append(textElement('span', 'inst-badge on', 'Selected'));
  if (!compatible) badges.append(textElement('span', 'inst-badge bad', 'Not ready'));
  const tools = textElement('div', 'inst-tools', '');
  const tool = (icon: IconName, label: string, className: string, action: () => void) => {
    const button = textElement('button', className, '');
    button.type = 'button';
    button.title = label;
    button.setAttribute('aria-label', `${label}: ${instance.name}`);
    button.append(makeIcon(icon, 'ui-icon', 17));
    button.addEventListener('click', action);
    tools.append(button);
  };
  tool('pencil', 'Edit', '', () => openInstanceEditor(instance));
  tool('trash', 'Delete', 'danger', () => openDeleteInstance(instance));
  top.append(badges, tools);

  const body = textElement('div', 'inst-body', '');
  const head = textElement('div', 'inst-head', '');
  head.append(...versionPhoto(instance.avatarDataUrl, 'inst-avatar'));
  const name = textElement('div', 'inst-name', '');
  name.append(textElement('strong', '', instance.name), textElement('span', '', `${loaderLabel(instance.loader)} · ${lastPlayedLabel(instance.lastPlayed)}`));
  head.append(name);

  const facts = textElement('div', 'inst-facts', '');
  const playtime = textElement('span', '', '');
  playtime.append(textElement('b', 'instance-playtime-value', formatPlaytime(instance.playtimeMs)), ' played');
  const mods = textElement('span', '', '');
  mods.append(textElement('b', '', String(instance.mods.length)), instance.mods.length === 1 ? ' mod' : ' mods');
  const icons = textElement('div', 'inst-icons', '');
  for (const mod of instance.mods.filter((entry) => entry.iconUrl || entry.iconDataUrl).slice(0, 4)) {
    const [icon] = versionPhoto(mod.iconUrl || mod.iconDataUrl, '');
    icon.title = mod.projectTitle || mod.name;
    icons.append(icon);
  }
  facts.append(playtime, mods, icons);

  const play = textElement('button', 'play-button instance-play inst-play', '');
  play.type = 'button';
  setButtonLabel(play, 'play', 'Play');
  play.disabled = !compatible;
  play.addEventListener('click', async () => {
    if (!await modsReadyToPlay(instance.version, instance.loader, instance.id)) return;
    play.disabled = true;
    play.replaceChildren(document.createTextNode('Preparing…'));
    byId('runtimeStatus').textContent = `Preparing Minecraft ${instance.version}`;
    try {
      await window.launcher.launchVersion(instance.version, instance.loader, instance.id);
      await refreshBootstrap();
    } catch (error) {
      byId('runtimeStatus').textContent = 'Ready';
      showToast(errorMessage(error));
    } finally {
      play.disabled = false;
      setButtonLabel(play, 'play', 'Play');
    }
  });
  body.append(head, facts, play);
  card.append(...versionPhoto(instance.bannerDataUrl ?? versionArt[instance.version], 'inst-photo'), top, body);
  const open = () => void openInstanceDetails(instance.version, 'mods', instance.loader, instance.id);
  card.addEventListener('click', (event) => {
    if (!(event.target instanceof Element && event.target.closest('button'))) open();
  });
  card.addEventListener('keydown', (event) => {
    if (event.target !== card || (event.key !== 'Enter' && event.key !== ' ')) return;
    event.preventDefault();
    open();
  });
  return card;
}

function closeModVersionDrawer() {
  byId('modVersionBackdrop').classList.remove('open');
  cancelAnimationFrame(modVersionScrollFrame);
  modVersionScrollFrame = 0;
  const returnFocus = modVersionReturnFocus;
  modVersionReturnFocus = null;
  if (returnFocus?.isConnected) returnFocus.focus();
}

function smoothScrollModVersions(delta: number) {
  const list = byId('modVersionList');
  if (!modVersionScrollFrame) modVersionScrollTarget = list.scrollTop;
  modVersionScrollTarget = Math.max(0, Math.min(list.scrollHeight - list.clientHeight, modVersionScrollTarget + delta));
  if (modVersionScrollFrame) return;
  const animate = () => {
    const remaining = modVersionScrollTarget - list.scrollTop;
    if (Math.abs(remaining) < 1) {
      list.scrollTop = modVersionScrollTarget;
      modVersionScrollFrame = 0;
      return;
    }
    list.scrollTop += remaining * 0.24;
    modVersionScrollFrame = requestAnimationFrame(animate);
  };
  modVersionScrollFrame = requestAnimationFrame(animate);
}

function renderModVersions(mod: ModFile, versions: ModrinthVersion[], context: { version: string; loader: LauncherSettings['loader']; instanceId?: string }) {
  const list = byId('modVersionList');
  list.replaceChildren();
  if (mod.versionId && !versions.some((version) => version.id === mod.versionId)) {
    versions.unshift({ id: mod.versionId, name: 'Installed version', versionNumber: mod.versionId, versionType: 'installed', datePublished: '' });
  }
  versions.forEach((version) => {
    const installed = mod.versionId === version.id;
    const button = document.createElement('button');
    button.className = `mod-version-option${installed ? ' installed' : ''}`;
    button.type = 'button';
    button.disabled = installed;
    const title = document.createElement('strong');
    title.textContent = version.name || version.versionNumber;
    const details = document.createElement('small');
    details.textContent = [version.versionNumber, version.versionType, new Date(version.datePublished).toLocaleDateString()].filter(Boolean).join(' · ');
    const status = document.createElement('span');
    status.className = 'mod-version-badge';
    if (installed) status.classList.add('installed');
    status.textContent = installed ? 'INSTALLED' : mod.name ? 'CHANGE' : 'INSTALL';
    button.append(title, details, status);
    button.addEventListener('click', async () => {
      if (!mod.projectId) return;
      button.disabled = true;
      byId('modVersionStatus').textContent = `Downloading ${version.versionNumber} and verifying the file…`;
      try {
        const result = mod.name
          ? await window.launcher.replaceModrinthMod(mod.projectId, context.version, context.loader, mod.name, version.id, context.instanceId)
          : await window.launcher.addModrinth(mod.projectId, 'mod', context.version, context.loader, undefined, version.id, context.instanceId);
        if (selectedInstanceVersion === context.version && selectedInstanceLoader === context.loader && currentInstanceSection === 'mods') {
          await loadInstanceSection(context.version, 'mods');
        }
        await refreshBootstrap();
        closeModVersionDrawer();
        const dependencyNotice = result.installedDependencies ? ` ${result.installedDependencies} required ${result.installedDependencies === 1 ? 'dependency was' : 'dependencies were'} installed too.` : '';
        showToast(`${mod.projectTitle || mod.name} ${mod.name ? 'updated' : 'installed'} at ${version.versionNumber}.${dependencyNotice}`);
      } catch (error) {
        button.disabled = false;
        byId('modVersionStatus').textContent = errorMessage(error);
      }
    });
    list.append(button);
  });
}

function renderModrinthProjectDetails(project: ModrinthProject | undefined, mod: ModFile) {
  const panel = byId('modVersionProject');
  const image = byId<HTMLImageElement>('modVersionProjectImage');
  const title = project?.title || mod.projectTitle || mod.name;
  panel.hidden = !title;
  byId('modVersionTitle').textContent = title || 'Mod versions';
  byId('modVersionDescription').textContent = project?.description || 'Project details are unavailable from Modrinth.';
  image.hidden = true;
  image.removeAttribute('src');
  const iconUrl = project?.iconUrl || mod.iconUrl;
  if (!iconUrl) return;
  try {
    const icon = new URL(iconUrl);
    if (icon.protocol !== 'https:' || icon.hostname !== 'cdn.modrinth.com') return;
    image.src = icon.href;
    image.alt = `${title} icon`;
    image.hidden = false;
  } catch {
    image.hidden = true;
  }
}

async function openModVersionDrawer(mod: ModFile, returnFocus?: HTMLElement, context: { version: string; loader: LauncherSettings['loader']; instanceId?: string } = { version: selectedInstanceVersion, loader: selectedInstanceLoader, instanceId: selectedInstanceId }, initialProject?: ModrinthProject) {
  const request = ++modVersionRequest;
  modVersionReturnFocus = returnFocus ?? (document.activeElement instanceof HTMLElement ? document.activeElement : null);
  let project = initialProject;
  renderModrinthProjectDetails(project, mod);
  byId('modVersionStatus').textContent = project ? 'Loading compatible versions…' : 'Loading project details…';
  byId('modVersionList').replaceChildren();
  cancelAnimationFrame(modVersionScrollFrame);
  modVersionScrollFrame = 0;
  modVersionScrollTarget = 0;
  byId('modVersionBackdrop').classList.add('open');
  requestAnimationFrame(() => byId('modVersionDrawer').focus());
  if (!mod.projectId) {
    if (!mod.projectTitle) {
      byId('modVersionStatus').textContent = 'Version switching is available for mods installed through Modrinth. This file has no Modrinth project record.';
      return;
    }
    byId('modVersionStatus').textContent = 'Finding this existing Modrinth project…';
    try {
      const result = await window.launcher.searchModrinth(mod.projectTitle, 'mod', context.version, context.loader, 1);
      if (request !== modVersionRequest) return;
      const matches = result.items.filter((project) => project.title.toLocaleLowerCase() === mod.projectTitle?.toLocaleLowerCase());
      if (matches.length !== 1) {
        byId('modVersionStatus').textContent = matches.length ? 'More than one Modrinth project has this title, so version switching is unavailable.' : 'Could not identify this existing Modrinth project.';
        return;
      }
      mod.projectId = matches[0].projectId;
      project = matches[0];
      renderModrinthProjectDetails(project, mod);
    } catch (error) {
      if (request === modVersionRequest) byId('modVersionStatus').textContent = errorMessage(error);
      return;
    }
  } else if (!project) {
    const query = mod.projectTitle || mod.name.replace(/\.jar$/i, '').replace(/[-_]+/g, ' ');
    try {
      const result = await window.launcher.searchModrinth(query, 'mod', context.version, context.loader, 1);
      if (request !== modVersionRequest) return;
      project = result.items.find((candidate) => candidate.projectId === mod.projectId);
    } catch {
      if (request !== modVersionRequest) return;
    }
    renderModrinthProjectDetails(project, mod);
  }
  byId('modVersionStatus').textContent = 'Loading compatible versions…';
  try {
    const versions = await window.launcher.getModrinthVersions(mod.projectId, context.version, context.loader);
    if (request !== modVersionRequest) return;
    byId('modVersionStatus').textContent = versions.length ? '' : 'No compatible versions are available for this instance.';
    renderModVersions(mod, versions, context);
  } catch (error) {
    if (request === modVersionRequest) byId('modVersionStatus').textContent = errorMessage(error);
  }
}

async function openCatalogModVersions(
  project: ModrinthProject,
  returnFocus: HTMLElement,
  context: { version: string; loader: LauncherSettings['loader']; instanceId?: string } = { version: modsVersion, loader: modsLoader as LauncherSettings['loader'], instanceId: getModsInstanceId() },
) {
  if (!window.launcher) return;
  let mod: ModFile = { name: '', size: 0, enabled: true, projectId: project.projectId, projectTitle: project.title };
  try {
    const details = await window.launcher.getInstanceDetails(context.version, 'mods', context.loader, context.instanceId);
    const installed = details.mods.find((entry) => entry.projectId === project.projectId)
      ?? details.mods.find((entry) => !entry.projectId && entry.projectTitle?.toLocaleLowerCase() === project.title.toLocaleLowerCase());
    if (installed) mod = { ...installed, projectId: project.projectId };
  } catch {
    // Keep the catalog flow available if installed-mod metadata cannot be loaded.
  }
  void openModVersionDrawer(mod, returnFocus, context);
  void openModVersionDrawer(mod, returnFocus, context, project);
}

function renderInstalledItem(name: string, subtitle: string, iconUrl: string | undefined, iconDataUrl: string | undefined, onRemove: () => Promise<void>, onOpen?: (button: HTMLButtonElement) => void, toggle?: { on: boolean; change: (on: boolean) => Promise<void> }) {
  const item = textElement('article', 'owned-item', '');
  if (toggle && !toggle.on) item.classList.add('switched-off');
  item.dataset.search = `${name} ${subtitle}`.toLocaleLowerCase();
  const letter = textElement('span', 'owned-icon', name.slice(0, 1).toUpperCase());
  const [image] = versionPhoto(iconUrl || iconDataUrl, '');
  if (image) {
    image.loading = 'lazy';
    letter.append(image);
  }
  const title = textElement('div', 'owned-name', '');
  const file = textElement('small', '', subtitle);
  file.title = subtitle;
  const label = textElement('b', '', name);
  label.title = name;
  title.append(label, file);
  const actions = textElement('div', 'owned-actions', '');
  if (toggle) {
    const box = textElement('label', 'owned-switch', '');
    box.title = toggle.on ? 'On: the game loads this mod' : 'Off: the game skips this mod, the file stays';
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.checked = toggle.on;
    input.setAttribute('role', 'switch');
    input.setAttribute('aria-label', `${name} on`);
    input.addEventListener('change', async () => {
      input.disabled = true;
      try {
        await toggle.change(input.checked);
      } catch (error) {
        input.checked = !input.checked;
        showToast(errorMessage(error));
      } finally {
        input.disabled = false;
      }
    });
    box.append(input, textElement('span', 'owned-switch-track', ''));
    actions.append(box);
  }
  if (onOpen) {
    const open = textElement('button', 'owned-version', '');
    open.title = 'Change version';
    open.append(textElement('span', 'owned-version-long', 'Change version'), textElement('span', 'owned-version-short', 'Version'));
    open.type = 'button';
    open.setAttribute('aria-label', `Change ${name} version`);
    open.addEventListener('click', () => onOpen(open));
    actions.append(open);
  }
  const remove = textElement('button', 'owned-remove', '');
  remove.type = 'button';
  remove.title = 'Remove';
  remove.setAttribute('aria-label', `Remove ${name}`);
  remove.append(makeIcon('trash', 'ui-icon', 16));
  remove.addEventListener('click', async () => {
    remove.disabled = true;
    try {
      await onRemove();
    } catch (error) {
      showToast(errorMessage(error));
    } finally {
      remove.disabled = false;
    }
  });
  actions.append(remove);
  item.append(letter, title, actions);
  return item;
}

let ownedSearch = '';
let ownedSearchFor = '';

/** The mods or packs of an instance, as tiles or as a list, with a search. */
function renderInstalled(content: HTMLElement, items: HTMLElement[], section: InstanceSection, one: string, many: string) {
  const key = `${selectedInstanceId}/${section}`;
  if (ownedSearchFor !== key) ownedSearch = '';
  ownedSearchFor = key;
  const bar = textElement('div', 'owned-bar', '');
  const box = textElement('label', 'files-search', '');
  const input = document.createElement('input');
  input.type = 'search';
  input.placeholder = `Search ${many}`;
  input.setAttribute('aria-label', input.placeholder);
  input.value = ownedSearch;
  box.append(makeIcon('search', 'ui-icon', 15), input);
  const count = textElement('span', 'owned-count', '');
  const list = textElement('div', 'owned', '');
  const nothing = textElement('div', 'files-empty', 'Nothing found.');
  const views = textElement('div', 'owned-views', '');
  const buttons = (['tiles', 'list'] as const).map((view) => {
    const button = textElement('button', 'files-button', '');
    button.type = 'button';
    button.title = view === 'tiles' ? 'Tiles' : 'List';
    button.setAttribute('aria-label', button.title);
    button.append(makeIcon(view === 'tiles' ? 'tiles' : 'list', 'ui-icon', 17));
    button.addEventListener('click', () => {
      localStorage.setItem('installedView', view);
      showView();
    });
    return button;
  });
  const showView = () => {
    const view = localStorage.getItem('installedView') === 'list' ? 'list' : 'tiles';
    list.dataset.view = view;
    buttons.forEach((button, index) => button.setAttribute('aria-pressed', String((index === 0) === (view === 'tiles'))));
  };
  const filter = () => {
    const words = ownedSearch.toLocaleLowerCase().split(/\s+/).filter(Boolean);
    let shown = 0;
    for (const item of items) {
      item.hidden = !words.every((word) => item.dataset.search?.includes(word));
      if (!item.hidden) shown++;
    }
    count.textContent = words.length ? `${shown} of ${items.length}` : `${items.length} ${items.length === 1 ? one : many}`;
    nothing.hidden = shown > 0;
  };
  input.addEventListener('input', () => {
    ownedSearch = input.value;
    filter();
  });
  views.append(...buttons);
  bar.append(box, count, views);
  list.append(...items);
  content.append(bar, list, nothing);
  showView();
  filter();
}

/** Mods whose authors don't allow them to be shipped with a launcher, so they come from Modrinth with one click. */
const replayMods = [
  { id: '4das1Fjq', title: 'Flashback', text: 'Record the game and make cinematic videos from it', versions: ['1.21.1', '1.21.11', '26.2', '26.3'] },
  { id: 'qT8iWyUR', title: 'Flashback Studio', text: 'Add actors to a Flashback recording afterwards', versions: ['1.21.11', '26.2'] },
];

/** The logo stays long enough to be seen, but never blocks the launcher. */
function hideBootScreen() {
  setTimeout(() => byId('bootScreen').classList.add('done'), Math.max(0, 1800 - performance.now()));
}

function renderReplayMods(details: InstanceDetails, content: HTMLElement) {
  if (selectedInstanceLoader !== 'fabric') return;
  for (const mod of replayMods) {
    if (!mod.versions.includes(details.version) || details.mods.some((entry) => entry.projectId === mod.id || entry.projectTitle === mod.title)) continue;
    // A jar added by hand has no Modrinth details, only its file name.
    const byHand = mod.title === 'Flashback' ? /^flashback-(?!studio)/i : /^flashback[-_ ]?studio/i;
    if (details.mods.some((entry) => !entry.projectId && byHand.test(entry.name))) continue;
    const row = document.createElement('div');
    row.className = 'file-entry';
    const label = document.createElement('span');
    label.textContent = `${mod.title} — ${mod.text}`;
    const install = document.createElement('button');
    install.className = 'tiny-action';
    install.type = 'button';
    install.textContent = 'Install';
    const { version } = details;
    const loader = selectedInstanceLoader;
    const instanceId = selectedInstanceId;
    install.addEventListener('click', async () => {
      install.disabled = true;
      install.textContent = 'Installing…';
      try {
        await window.launcher.addModrinth(mod.id, 'mod', version, loader, undefined, undefined, instanceId);
        showToast(`${mod.title} installed.`);
        if (selectedInstanceId === instanceId && currentInstanceSection === 'mods') await loadInstanceSection(version, 'mods');
        await refreshBootstrap();
      } catch (error) {
        showToast(errorMessage(error));
        install.disabled = false;
        install.textContent = 'Install';
      }
    });
    row.append(label, install);
    content.append(row);
  }
}

const profileText: Record<PerformanceProfile, [string, string]> = {
  competitive: ['Competitive', 'Most FPS: short view, fast graphics, no shadows or clouds'],
  balanced: ['Balanced', 'Good looks and smooth play for most PCs'],
  cinematic: ['Cinematic', 'Far view and every effect, for videos and screenshots'],
};

/** One-click video settings for the open instance; they go into the game's options, so its menus show them. */
async function renderPerformanceProfiles(version: string) {
  const box = byId('instanceProfiles');
  const place = { version, loader: selectedInstanceLoader, instanceId: selectedInstanceId };
  const current = await window.launcher.getPerformanceProfile(place).catch(() => null);
  if (place.instanceId !== selectedInstanceId) return;
  box.replaceChildren(textElement('span', 'perf-label', 'Performance'));
  for (const profile of ['competitive', 'balanced', 'cinematic'] as PerformanceProfile[]) {
    const [label, about] = profileText[profile];
    const choice = textElement('button', 'perf-choice', '');
    choice.type = 'button';
    choice.title = about;
    choice.setAttribute('aria-pressed', String(current === profile));
    choice.append(textElement('b', '', label), textElement('small', '', about));
    choice.addEventListener('click', async () => {
      try {
        await window.launcher.setPerformanceProfile(place, profile);
        showToast(`${label} settings are set. You can still change each one in the game.`);
        await renderPerformanceProfiles(version);
      } catch (error) {
        showToast(errorMessage(error));
      }
    });
    box.append(choice);
  }
}

function renderInstanceDetails(details: InstanceDetails) {
  const content = byId('instanceDetailContent');
  void renderPerformanceProfiles(details.version);
  content.replaceChildren();
  byId('instanceDetailTitle').textContent = bootstrap?.instances.find((instance) => instance.id === selectedInstanceId)?.name ?? `Minecraft ${details.version}`;
  byId('instanceDetailEyebrow').textContent = `ICECORE / ${details.version} / ${details.section.toUpperCase()}`;
  // Map lives under Worlds and Logs under Files, so the tab row stays short.
  const tabOf: Partial<Record<InstanceSection, InstanceSection>> = { map: 'worlds', logs: 'files' };
  const tab = tabOf[details.section] ?? details.section;
  document.querySelectorAll<HTMLButtonElement>('[data-instance-section]').forEach((button) => {
    button.setAttribute('aria-selected', String(button.dataset.instanceSection === tab));
  });
  const subSwitch = (choices: Array<[InstanceSection, string]>) => {
    const box = document.createElement('div');
    box.className = 'sub-switch';
    for (const [section, label] of choices) {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = label;
      button.setAttribute('aria-pressed', String(section === details.section));
      button.addEventListener('click', () => {
        if (section !== details.section) void loadInstanceSection(details.version, section);
      });
      box.append(button);
    }
    content.append(box);
  };
  if (tab === 'worlds') subSwitch([['worlds', 'Backups'], ['map', 'Map']]);
  if (tab === 'files') subSwitch([['files', 'Files'], ['logs', 'Logs']]);

  if (details.section === 'mods') {
    renderReplayMods(details, content);
    if (!details.mods.length) {
      const empty = document.createElement('div');
      empty.className = 'file-entry';
      empty.textContent = 'No mods installed for this instance yet.';
      content.append(empty);
      return;
    }
    const modName = (mod: ModFile) => mod.projectTitle || mod.title || mod.name;
    const items = [...details.mods].sort((left, right) => modName(left).localeCompare(modName(right), undefined, { sensitivity: 'base' })).map((mod) =>
      renderInstalledItem(modName(mod), mod.name, mod.iconUrl, mod.iconDataUrl, async () => {
        const needing = await window.launcher.modsNeeding(mod.name, { version: details.version, loader: selectedInstanceLoader, instanceId: selectedInstanceId }).catch(() => [] as string[]);
        if (!await askConfirm(needing.length ? `Remove ${modName(mod)}? ${neededText(needing)}` : `Remove ${modName(mod)}?`, 'Remove', true)) return;
        await window.launcher.removeMod(mod.name, details.version, selectedInstanceLoader, selectedInstanceId);
        await loadInstanceSection(details.version, 'mods');
        await refreshBootstrap();
      }, mod.enabled ? (button) => { void openModVersionDrawer(mod, button); } : undefined, {
        on: mod.enabled,
        change: async (on) => {
          if (!on) {
            const needing = await window.launcher.modsNeeding(mod.name, { version: details.version, loader: selectedInstanceLoader, instanceId: selectedInstanceId }).catch(() => [] as string[]);
            if (needing.length && !await askConfirm(`Switch off ${modName(mod)}? ${neededText(needing)}`, 'Switch off', true)) {
              await loadInstanceSection(details.version, 'mods');
              return;
            }
          }
          await window.launcher.setModEnabled(mod.name, on, details.version, selectedInstanceLoader, selectedInstanceId);
          await loadInstanceSection(details.version, 'mods');
        },
      }));
    void showModProblems(content, details.version, selectedInstanceLoader, selectedInstanceId);
    void showLastWorking(content, details.version);
    {
      const place = { version: details.version, loader: selectedInstanceLoader, instanceId: selectedInstanceId };
      void showBisect(content, place, details.mods.filter((mod) => mod.enabled).length, {
        toast: showToast,
        reload: () => loadInstanceSection(place.version, 'mods'),
        play: (target) => playInstance(target.version, target.loader, target.instanceId),
        stillShowing: () => currentInstanceSection === 'mods' && selectedInstanceId === place.instanceId,
      });
    }
    renderInstalled(content, items, 'mods', 'mod', 'mods');
    return;
  }

  if (details.section === 'files') {
    const filesHost = document.createElement('div');
    content.append(filesHost);
    void showFiles(filesHost, { version: details.version, loader: selectedInstanceLoader, instanceId: selectedInstanceId }, { toast: showToast, errorText: errorMessage });
    return;
  }

  if (details.section === 'logs') {
    const log = document.createElement('pre');
    log.className = 'instance-log';
    log.textContent = details.logText || 'No game log exists for this instance yet.';
    content.append(log);
    return;
  }

  if (details.section === 'worlds') {
    void renderWorldTimeMachine(content, details.version);
    return;
  }

  if (details.section === 'map') {
    const place = { version: details.version, loader: selectedInstanceLoader, instanceId: selectedInstanceId };
    const skin = skinAssets.find((entry) => entry.selected)?.previewUrl;
    void skinFace(skin?.startsWith('data:') ? skin : undefined).catch(() => undefined).then((face) =>
      renderWorldMap(content, place, () => currentInstanceSection === 'map' && selectedInstanceId === place.instanceId, face ? { face } : {}));
    return;
  }

  if (details.section === 'fps') {
    const place = { version: details.version, loader: selectedInstanceLoader, instanceId: selectedInstanceId };
    void renderFpsHistory(content, place, () => currentInstanceSection === 'fps' && selectedInstanceId === place.instanceId);
    return;
  }

  if (details.section === 'shaders') {
    const place = { version: details.version, loader: selectedInstanceLoader, instanceId: selectedInstanceId };
    void showShaderDoctor(content, place, {
      toast: showToast,
      installMod: async (project) => {
        await window.launcher.addModrinth(project, 'mod', place.version, place.loader, undefined, undefined, place.instanceId);
        await refreshBootstrap();
      },
      reload: () => loadInstanceSection(place.version, 'shaders'),
      stillShowing: () => currentInstanceSection === 'shaders' && selectedInstanceId === place.instanceId,
    });
  }

  if (!details.entries.length) {
    const empty = document.createElement('div');
    empty.className = 'file-entry';
    empty.textContent = `No ${details.section === 'resourcepacks' ? 'resource packs' : details.section === 'datapacks' ? 'data packs' : details.section === 'shaders' ? 'shader packs' : 'files'} found for this instance.`;
    content.append(empty);
    return;
  }
  if (details.section === 'shaders' || details.section === 'resourcepacks' || details.section === 'datapacks') {
    const section = details.section;
    const loader = selectedInstanceLoader;
    const items = details.entries.map((entry) => {
      const fileName = entry.fileName ?? entry.name;
      const name = entry.projectTitle || fileName;
      const subtitle = entry.world ? `${entry.world} / ${fileName}` : fileName;
      return renderInstalledItem(name, subtitle, entry.iconUrl, entry.iconDataUrl, async () => {
        if (!await askConfirm(`Remove ${name}${entry.world ? ` from ${entry.world}` : ''}?`, 'Remove', true)) return;
        await window.launcher.removeInstancePack(details.version, loader, section, fileName, entry.world, selectedInstanceId);
        await loadInstanceSection(details.version, section);
      });
    });
    renderInstalled(content, items, section, 'pack', 'packs');
    return;
  }
  details.entries.forEach((entry) => {
    const row = document.createElement('div');
    row.className = 'file-entry';
    const name = document.createElement('span');
    name.textContent = entry.name;
    const metadata = document.createElement('small');
    metadata.textContent = entry.kind === 'FOLDER' ? 'FOLDER' : `${(entry.size / 1024).toFixed(0)} KB`;
    row.append(name, metadata);
    content.append(row);
  });
}

async function loadInstanceSection(version: string, section: InstanceSection) {
  currentInstanceSection = section;
  const request = ++instanceSectionRequest;
  const worldSelect = byId<HTMLSelectElement>('instanceDropWorld');
  worldSelect.hidden = section !== 'datapacks';
  if (section !== 'datapacks') worldSelect.replaceChildren();
  try {
    const details = await window.launcher.getInstanceDetails(version, section, selectedInstanceLoader, selectedInstanceId);
    if (request === instanceSectionRequest && selectedInstanceVersion === version) {
      renderInstanceDetails(details);
      if (section === 'datapacks') {
        const worlds = await window.launcher.getInstanceDetails(version, 'worlds', selectedInstanceLoader, selectedInstanceId);
        if (request !== instanceSectionRequest || selectedInstanceVersion !== version) return;
        const previous = worldSelect.value;
        worldSelect.replaceChildren(new Option('Choose world', ''), ...worlds.entries.filter((entry) => entry.kind === 'FOLDER').map((entry) => new Option(entry.name, entry.name)));
        if (Array.from(worldSelect.options).some((option) => option.value === previous)) worldSelect.value = previous;
      }
    }
  } catch (error) {
    showToast(errorMessage(error));
  }
}

async function openInstanceDetails(version: string, section: InstanceSection, loader = bootstrap?.settings.loader ?? 'fabric', profileId?: string) {
  try {
    const instanceId = profileId ?? bootstrap?.instances.find((instance) => instance.version === version && instance.loader === loader)?.id ?? `${version}-${loader}`;
    const settings = await window.launcher.saveSettings({ version, loader, instanceId });
    if (bootstrap) bootstrap.settings = settings;
    selectedInstanceVersion = version;
    selectedInstanceLoader = loader;
    selectedInstanceId = instanceId;
    await refreshBootstrap();
    byId('instanceGrid').hidden = true;
    byId('instanceDetail').hidden = false;
    const photo = bootstrap?.instances.find((instance) => instance.id === instanceId)?.bannerDataUrl ?? versionArt[version];
    byId('instanceDetail').style.setProperty('--photo', photo ? `url("${photo}")` : 'none');
    byId('instanceManager').hidden = false;
    byId('instanceMarketplace').hidden = true;
    marketplaceContext = undefined;
    marketplaceRequest++;
    await loadInstanceSection(version, section);
  } catch (error) {
    showToast(errorMessage(error));
  }
}

async function playInstance(version: string, loader = selectedInstanceLoader, instanceId = selectedInstanceId) {
  if (!window.launcher) {
    showToast('Launch Minecraft from the ICECORE desktop app.');
    return;
  }
  const button = byId<HTMLButtonElement>('instanceDetailPlay');
  if (!await modsReadyToPlay(version, loader, instanceId)) return;
  button.disabled = true;
  button.textContent = 'Preparing…';
  try {
    await window.launcher.launchVersion(version, loader, instanceId);
    byId('runtimeStatus').textContent = `Minecraft ${version} is starting`;
  } catch (error) {
    showToast(errorMessage(error));
  } finally {
    button.disabled = false;
    setButtonLabel(button, 'play', `Play ${version}`);
  }
}

const PLUS_OFFER_EVERY_MS = 24 * 60 * 60_000;
const PLUS_OFFER_DELAY_MS = 15_000;
let plusOfferTimer: ReturnType<typeof setTimeout> | undefined;

/** The IceCore + offer: on the main page, at most once a day, never for members. */
function planPlusOffer(wanted: boolean) {
  clearTimeout(plusOfferTimer);
  if (!wanted) {
    byId('plusOffer').hidden = true;
    return;
  }
  const wait = Number(localStorage.getItem('plusOfferAt') ?? 0) + PLUS_OFFER_EVERY_MS - Date.now();
  plusOfferTimer = setTimeout(() => {
    // Another page is open: try again soon.
    if (document.hidden || !byId('page-play').classList.contains('active') || document.querySelector('.modal-backdrop.open, .mod-version-backdrop.open, #updateGate.open')) return planPlusOffer(true);
    localStorage.setItem('plusOfferAt', String(Date.now()));
    byId('plusOffer').hidden = false;
    // The launcher may stay open for days.
    planPlusOffer(true);
  }, Math.max(PLUS_OFFER_DELAY_MS, wait));
}

function closePlusOffer() {
  byId('plusOffer').hidden = true;
}

let plusShownFor: string | undefined;
let plusCheckedAt = 0;

/** Things of the signed-in account that come from the network: the skin it wears and IceCore +. */
async function syncAccount(accountId: string | undefined) {
  const isSelected = () => bootstrap?.accounts.find((account) => account.selected)?.id === accountId;
  if (plusShownFor !== accountId) {
    byId('profilePlus').hidden = true;
    planPlusOffer(false);
  }
  if (!accountId) return;
  void window.launcher.syncCurrentSkin().then((skins) => { if (skins && isSelected()) renderSkinLibrary(skins); }, () => undefined);
  if (plusShownFor === accountId && Date.now() - plusCheckedAt < 300000) return;
  plusShownFor = accountId;
  plusCheckedAt = Date.now();
  try {
    const me = await window.launcher.communityRequest('GET', '/v1/me') as { plus?: boolean; plusYears?: number | null };
    if (isSelected()) {
      const icon = byId<HTMLImageElement>('profilePlus');
      icon.hidden = me.plus !== true;
      if (me.plus) {
        const years = Math.max(0, Math.min(6, Math.floor(Number(me.plusYears) || 0)));
        icon.src = `./plus/icecore-plus-${years}.png`;
        icon.title = years ? `IceCore + for ${years}+ year${years > 1 ? 's' : ''}` : 'IceCore +';
      }
      planPlusOffer(me.plus === false);
    }
  } catch {
    // Without the server there is simply no IceCore + label.
    plusCheckedAt = 0;
  }
}

async function refreshBootstrap() {
  bootstrap = await window.launcher.getBootstrap();
  byId<HTMLDetailsElement>('discordImageHostSettings').hidden = !bootstrap.isAdmin;
  newsPosts = bootstrap.newsPosts;
  renderNews();
  // A new account sees other discussions, so it loads again.
  void renderPlayCommunity(true);
  renderSettings(bootstrap.settings);
  if (bootstrap.isAdmin) {
    const imageTokenSaved = await window.launcher.hasDiscordImageUploadToken();
    byId('discordImageHostStatus').textContent = imageTokenSaved ? 'Upload token is saved securely.' : 'Enter the upload token from Cloudflare to enable automatic image sync.';
  }
  renderAccounts(bootstrap.accounts);
  renderVersions(bootstrap.versions, bootstrap.settings.version);
  renderInstances(bootstrap.instances);
  if (byId('page-mods').classList.contains('active')) void openModsPage();
  await refreshSkinLibrary();
  void syncAccount(bootstrap.accounts.find((account) => account.selected)?.id);
  byId('runtimeStatus').textContent = bootstrap.versionError ? 'Fabric catalog unavailable' : 'Fabric catalog connected';
  if (bootstrap.authError) showToast(bootstrap.authError);
  if (bootstrap.versionError) showToast(errorMessage(bootstrap.versionError));
}

function openAccountDialog() {
  byId('profileMenu').classList.remove('open');
  byId('profileTrigger').setAttribute('aria-expanded', 'false');
  byId('modalBackdrop').classList.add('open');
  byId('authProgress').setAttribute('hidden', '');
  byId<HTMLButtonElement>('modalSignIn').focus();
}

let skinCapeRequest = 0;
let editingSkin: SkinAsset | undefined;
let skinCapeOptions: CapeOption[] = [];
let selectedCapeChoice = 'keep';

function renderOwnedCapeLibrary() {
  const list = byId('skinCapeLibrary');
  list.replaceChildren();
  const activeCape = skinCapeOptions.find((cape) => cape.active);
  const editorSkin: SkinAsset | undefined = editingSkin ? { ...editingSkin, variant: selectedSkinVariant } : undefined;
  const options: Array<{ value: string; label: string; capeUrl?: string; key: string }> = [
    { value: 'keep', label: activeCape ? `Active: ${activeCape.name}` : 'Keep current', capeUrl: activeCape?.url ?? editingSkin?.capeUrl, key: `keep:${activeCape?.id ?? editingSkin?.capeId ?? 'none'}` },
    { value: 'none', label: 'No cape', key: 'none' },
    ...skinCapeOptions.map((cape) => ({ value: `cape:${cape.id}`, label: cape.name, capeUrl: cape.url, key: cape.id })),
  ];
  options.forEach(({ value, label, capeUrl, key }) => {
    const option = document.createElement('button');
    option.type = 'button';
    option.className = 'cape-option';
    option.setAttribute('aria-pressed', String(selectedCapeChoice === value));
    if (editorSkin && capeUrl) {
      const image = document.createElement('img');
      image.className = 'cape-option-model';
      image.alt = '';
      image.loading = 'lazy';
      void getCapeThumbnail(editorSkin, capeUrl, key).then((source) => {
        if (image.isConnected) image.src = source;
      }).catch(() => {
        if (image.isConnected) image.title = 'Cape preview unavailable';
      });
      option.append(image);
    } else {
      const swatch = document.createElement('span');
      swatch.className = 'cape-option-swatch';
      swatch.append(makeIcon(value === 'none' ? 'close' : 'check', 'ui-icon', 18));
      option.append(swatch);
    }
    const text = document.createElement('span');
    text.className = 'cape-option-name';
    text.textContent = label;
    option.append(text);
    option.addEventListener('click', () => {
      selectedCapeChoice = value;
      list.querySelectorAll<HTMLButtonElement>('.cape-option').forEach((entry) => {
        entry.setAttribute('aria-pressed', String(entry === option));
      });
      updateSkinEditorPreview();
    });
    list.append(option);
  });
  syncCapeSliderButtons();
}

function syncCapeSliderButtons() {
  const list = byId('skinCapeLibrary');
  const maximum = Math.max(0, list.scrollHeight - list.clientHeight);
  byId<HTMLButtonElement>('capePrevious').disabled = list.scrollTop <= 1;
  byId<HTMLButtonElement>('capeNext').disabled = list.scrollTop >= maximum - 1;
}

function openSkinModal(skin: SkinAsset) {
  capeThumbCache.clear();
  editingSkin = skin;
  selectedCapeChoice = skin.capeId ? `cape:${skin.capeId}` : 'none';
  byId('skinModalTitle').textContent = `Edit ${skin.name}`;
  byId<HTMLInputElement>('skinNameInput').value = skin.name;
  byId('skinModalDescription').textContent = 'Change the model or choose a cape from your owned Minecraft capes.';
  byId('chooseSkinFile').textContent = 'Save changes';
  selectedSkinVariant = skin.variant;
  document.querySelectorAll<HTMLButtonElement>('[data-skin-variant]').forEach((button) => {
    button.setAttribute('aria-pressed', String(button.dataset.skinVariant === selectedSkinVariant));
  });
  byId('skinModalBackdrop').classList.add('open');
  const request = ++skinCapeRequest;
  skinCapeOptions = [];
  updateSkinEditorPreview();
  renderOwnedCapeLibrary();
  const status = byId('skinCapeStatus');
  const account = bootstrap?.accounts.find((entry) => entry.selected);
  if (!account) {
    status.textContent = 'Sign in to choose an owned cape.';
    return;
  }
  if (!window.launcher || typeof window.launcher.getOwnedCapes !== 'function') {
    status.textContent = 'Restart ICECORE to load capes.';
    return;
  }
  status.textContent = 'Loading owned capes...';
  void window.launcher.getOwnedCapes().then((capes) => {
    if (request !== skinCapeRequest || !byId('skinModalBackdrop').classList.contains('open') || bootstrap?.accounts.find((entry) => entry.selected)?.id !== account.id) return;
    skinCapeOptions = capes;
    if (skin?.capeId && capes.some((cape) => cape.id === skin.capeId)) selectedCapeChoice = `cape:${skin.capeId}`;
    else selectedCapeChoice = 'none';
    updateSkinEditorPreview();
    renderOwnedCapeLibrary();
    status.textContent = capes.length ? '' : 'No owned capes found.';
  }).catch((error: unknown) => {
    if (request === skinCapeRequest && byId('skinModalBackdrop').classList.contains('open')) status.textContent = errorMessage(error);
  });
}

async function chooseMods() {
  try {
    await window.launcher.chooseMods(selectedInstanceVersion || bootstrap?.settings.version, selectedInstanceLoader, selectedInstanceId || bootstrap?.settings.instanceId);
    await refreshBootstrap();
    if (selectedInstanceVersion) await loadInstanceSection(selectedInstanceVersion, 'mods');
    showToast('Mods added to this version profile.');
  } catch (error) {
    showToast(errorMessage(error));
  }
}

function describeProblems(problems: ModProblem[]) {
  return problems.map((problem) => problem.kind === 'duplicate'
    ? `"${problem.id}" is installed twice: ${problem.files.join(', ')}`
    : `${problem.files.join(', ')} need${problem.files.length === 1 ? 's' : ''} "${problem.id}", which is not installed`);
}

/** Switches off every double except the newest version of each mod. */
async function switchOffDoubles(problems: ModProblem[], version: string, loader: LauncherSettings['loader'], instanceId?: string) {
  const mods = (await window.launcher.getInstanceDetails(version, 'mods', loader, instanceId)).mods;
  for (const problem of problems.filter((entry) => entry.kind === 'duplicate')) {
    const doubles = mods.filter((mod) => problem.files.includes(mod.name))
      .sort((left, right) => (right.modVersion ?? '').localeCompare(left.modVersion ?? '', undefined, { numeric: true }));
    for (const mod of doubles.slice(1)) await window.launcher.setModEnabled(mod.name, false, version, loader, instanceId);
  }
}

/** Downloads missing mods from Modrinth; a mod id is very often its Modrinth name too. Returns the ones not found. */
async function installMissing(problems: ModProblem[], version: string, loader: LauncherSettings['loader'], instanceId?: string) {
  const failed: string[] = [];
  for (const problem of problems.filter((entry) => entry.kind === 'missing')) {
    try {
      await window.launcher.addModrinth(problem.id.replace(/_/g, '-'), 'mod', version, loader, undefined, undefined, instanceId);
    } catch {
      failed.push(problem.id);
    }
  }
  return failed;
}

const sizeText = (bytes: number) => (bytes >= 1024 ** 3 ? `${(bytes / 1024 ** 3).toFixed(1)} GB` : `${Math.max(1, Math.round(bytes / 1024 ** 2))} MB`);
const whenText = (time: number) => new Date(time).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });

/** Every world with its automatic copies: one is made after each session the world was played in. */
async function renderWorldTimeMachine(content: HTMLElement, version: string) {
  const place = { version, loader: selectedInstanceLoader, instanceId: selectedInstanceId };
  const intro = textElement('div', 'time-machine-intro', '');
  intro.append(textElement('strong', '', 'World time machine'), textElement('p', '', 'After every session the launcher copies the worlds you played (the last 5 copies of each). If a world breaks, gets griefed or a mod ruins it, put an older copy back here.'));
  const list = textElement('div', 'time-machine-list', '');
  list.append(textElement('div', 'file-entry', 'Loading…'));
  content.append(intro, list);
  let worlds: WorldWithBackups[];
  try {
    worlds = await window.launcher.listWorldBackups(place);
  } catch (error) {
    list.replaceChildren(textElement('div', 'file-entry', errorMessage(error)));
    return;
  }
  if (currentInstanceSection !== 'worlds' || place.instanceId !== selectedInstanceId) return;
  if (!worlds.length) {
    list.replaceChildren(textElement('div', 'file-entry', 'No worlds yet. Play a world and its first copy appears here when you close the game.'));
    return;
  }
  list.replaceChildren(...worlds.map(({ world, backups }) => {
    const card = textElement('article', 'world-card', '');
    const text = textElement('div', 'world-text', '');
    text.append(textElement('b', '', world), textElement('small', '', backups.length ? `${backups.length} cop${backups.length === 1 ? 'y' : 'ies'} · newest ${whenText(backups[0].time)}` : 'No copies yet'));
    const actions = textElement('div', 'world-actions', '');
    if (backups.length) {
      const picker = document.createElement('select');
      picker.className = 'text-input world-picker';
      picker.setAttribute('aria-label', `Copies of ${world}`);
      for (const backup of backups) picker.append(new Option(`${whenText(backup.time)} · ${sizeText(backup.size)}${backup.beforeRestore ? ' · before a restore' : ''}`, backup.id));
      const restore = textElement('button', 'tiny-action', 'Restore');
      restore.addEventListener('click', async () => {
        const chosen = backups.find((backup) => backup.id === picker.value);
        if (!chosen || !await askConfirm(`Put ${world} back to ${whenText(chosen.time)}? The world as it is now is kept as a copy too.`, 'Restore')) return;
        restore.disabled = true;
        try {
          await window.launcher.restoreWorldBackup(place, world, chosen.id);
          showToast(`${world} is back to ${whenText(chosen.time)}.`);
          achieve('worldRestored');
          await loadInstanceSection(version, 'worlds');
        } catch (error) {
          showToast(errorMessage(error));
          restore.disabled = false;
        }
      });
      actions.append(picker, restore);
    }
    const now = textElement('button', 'tiny-action', 'Copy now');
    now.addEventListener('click', async () => {
      now.disabled = true;
      now.textContent = 'Copying…';
      try {
        await window.launcher.backUpWorldNow(place, world);
        await loadInstanceSection(version, 'worlds');
      } catch (error) {
        showToast(errorMessage(error));
        now.disabled = false;
        now.textContent = 'Copy now';
      }
    });
    actions.append(now);
    card.append(makeIcon('gallery', 'ui-icon', 18), text, actions);
    return card;
  }));
}

/** Above the mods: what changed since the instance last ran well, with the way back. */
async function showLastWorking(content: HTMLElement, version: string) {
  const place = { version, loader: selectedInstanceLoader, instanceId: selectedInstanceId };
  const changes = await window.launcher.modsSinceWorking(place).catch(() => null);
  if (!changes || (!changes.added.length && !changes.switchedOff.length) || !content.isConnected || currentInstanceSection !== 'mods') return;
  const box = textElement('div', 'last-working', '');
  const parts = [
    changes.added.length ? `${changes.added.length} mod${changes.added.length === 1 ? '' : 's'} added or switched on` : '',
    changes.switchedOff.length ? `${changes.switchedOff.length} switched off` : '',
  ].filter(Boolean).join(', ');
  const text = textElement('div', '', '');
  text.append(textElement('strong', '', 'Last working setup'), textElement('small', '', `Since this instance last ran well (${whenText(changes.time)}): ${parts}.`));
  const back = textElement('button', 'tiny-action', 'Go back to it');
  back.title = [...changes.added.map((name) => `off: ${name}`), ...changes.switchedOff.map((name) => `on: ${name}`)].join('\n');
  back.addEventListener('click', async () => {
    if (!await askConfirm(`Switch off the ${changes.added.length} newer mods and switch on the ${changes.switchedOff.length} that were on? Nothing is deleted.`, 'Go back')) return;
    try {
      await window.launcher.restoreWorkingMods(place);
      showToast('The mods are back to the last working setup.');
      await loadInstanceSection(version, 'mods');
    } catch (error) {
      showToast(errorMessage(error));
    }
  });
  box.append(makeIcon('check', 'ui-icon', 18), text, back);
  content.prepend(box);
}

/** Before joining a modded server: installs the mods it needs that this instance lacks, or warns. */
async function serverModsReady(instance: LauncherInstance, address: string) {
  const place = { version: instance.version, loader: instance.loader, instanceId: instance.id };
  byId('runtimeStatus').textContent = `Checking the mods of ${address}`;
  const check = await window.launcher.checkServerMods(address, place).catch(() => ({ modded: false as const }));
  byId('runtimeStatus').textContent = 'Ready';
  if (!check.modded) return true;
  const serverLoader = check.loader === 'neoforge' ? 'NeoForge' : check.loader === 'forge' ? 'Forge' : 'a mod loader';
  if (check.loaderMismatch) {
    const answer = await askChoice(`${address} runs ${serverLoader} mods, but ${instance.name} is a Fabric instance.`, 'The server will most likely refuse you. Use a NeoForge or Forge instance with the same mods.', [
      { label: 'Join anyway', value: 'join' },
      { label: 'Cancel', value: '', main: true },
    ]);
    return answer === 'join';
  }
  if (!check.missing.length) return true;
  const shown = check.missing.slice(0, 8).join(', ') + (check.missing.length > 8 ? ` and ${check.missing.length - 8} more` : '');
  const answer = await askChoice(`${address} needs ${check.missing.length} mod${check.missing.length === 1 ? '' : 's'} that ${instance.name} does not have.`, `Missing: ${shown}. Without them the server sends you back with a "mod mismatch" message.`, [
    { label: 'Install them and join', value: 'install', main: true },
    { label: 'Join anyway', value: 'join' },
    { label: 'Cancel', value: '' },
  ]);
  if (answer === 'join') return true;
  if (answer !== 'install') return false;
  byId('runtimeStatus').textContent = `Installing ${check.missing.length} mods for ${address}`;
  const failed = await installMissing(check.missing.map((id) => ({ kind: 'missing' as const, id, files: [] })), instance.version, instance.loader, instance.id);
  byId('runtimeStatus').textContent = 'Ready';
  await refreshBootstrap();
  if (failed.length) {
    return (await askChoice(`${failed.length} mod${failed.length === 1 ? ' was' : 's were'} not found on Modrinth.`, `Get these by hand: ${failed.join(', ')}.`, [
      { label: 'Join anyway', value: 'join' },
      { label: 'Cancel', value: '', main: true },
    ])) === 'join';
  }
  showToast(`Installed ${check.missing.length} mods for ${address}.`);
  return true;
}

/** "Sodium, Iris and 3 more need it and will not load without it." */
function neededText(names: string[]) {
  const shown = names.slice(0, 3).join(', ');
  const more = names.length > 3 ? ` and ${names.length - 3} more` : '';
  return `${shown}${more} need${names.length === 1 ? 's' : ''} it and will not load without it.`;
}

/** Above the mod list: what will probably stop the game, with a fix. */
async function showModProblems(content: HTMLElement, version: string, loader: LauncherSettings['loader'], instanceId?: string) {
  const problems = await window.launcher.checkMods(version, loader, instanceId).catch(() => [] as ModProblem[]);
  if (!problems.length || !content.isConnected || currentInstanceSection !== 'mods') return;
  const box = textElement('div', 'mod-problems', '');
  const text = textElement('div', '', '');
  text.append(textElement('strong', '', problems.length === 1 ? 'One thing will probably stop the game' : `${problems.length} things will probably stop the game`));
  const list = document.createElement('ul');
  for (const line of describeProblems(problems)) list.append(textElement('li', '', line));
  text.append(list);
  const actions = textElement('div', 'mod-problems-actions', '');
  const fix = async (button: HTMLButtonElement, work: () => Promise<unknown>) => {
    button.disabled = true;
    try {
      await work();
      await loadInstanceSection(version, 'mods');
    } catch (error) {
      showToast(errorMessage(error));
      button.disabled = false;
    }
  };
  if (problems.some((problem) => problem.kind === 'duplicate')) {
    const button = textElement('button', 'tiny-action', 'Keep the newest, switch off the rest');
    button.addEventListener('click', () => void fix(button, () => switchOffDoubles(problems, version, loader, instanceId)));
    actions.append(button);
  }
  if (problems.some((problem) => problem.kind === 'missing')) {
    const button = textElement('button', 'tiny-action', 'Download missing mods');
    button.addEventListener('click', () => void fix(button, async () => {
      const failed = await installMissing(problems, version, loader, instanceId);
      showToast(failed.length ? `Not found on Modrinth: ${failed.join(', ')}. Get them from the mod's page.` : 'Missing mods downloaded.');
    }));
    actions.append(button);
  }
  box.append(makeIcon('eye', 'ui-icon', 18), text, actions);
  content.prepend(box);
}

/** Before a start: warns about doubles and missing mods, and can fix them. False when the player cancels. */
async function modsReadyToPlay(version: string, loader: LauncherSettings['loader'], instanceId?: string) {
  // The first check after new mods reads every jar, which can take a few seconds with a big pack.
  byId('runtimeStatus').textContent = 'Checking mods';
  const problems = await window.launcher.checkMods(version, loader, instanceId).catch(() => [] as ModProblem[]);
  byId('runtimeStatus').textContent = 'Ready';
  if (!problems.length) return true;
  const choices = [
    ...(problems.some((problem) => problem.kind === 'duplicate') ? [{ label: 'Fix doubles and play', value: 'doubles', main: true }] : []),
    ...(problems.some((problem) => problem.kind === 'missing') ? [{ label: 'Download missing and play', value: 'missing', main: !problems.some((problem) => problem.kind === 'duplicate') }] : []),
    { label: 'Play anyway', value: 'play' },
  ];
  const answer = await askChoice('Some mods will probably stop the game', describeProblems(problems).join('\n'), choices);
  if (!answer) return false;
  if (answer === 'doubles') await switchOffDoubles(problems, version, loader, instanceId);
  if (answer === 'missing') {
    const failed = await installMissing(problems, version, loader, instanceId);
    if (failed.length) showToast(`Not found on Modrinth: ${failed.join(', ')}`);
  }
  return true;
}

/** The last crash this session, for "fix that mod" said to the island. */
let lastCrash: { notice: CrashNotice; time: number } | undefined;

/** "Fix my mods", "can you fix it?", "the game doesn't work", said to the island: it looks for what is wrong and fixes
 * what it can by itself (the mod that crashed the game, double mods, missing mods, mods added since it last worked,
 * Java), then says what it did and what is left. Nothing is deleted; switched-off mods can be turned on again in Mods. */
async function islandFixMods(polish = false, crashed = false): Promise<string> {
  const t = (en: string, pl: string) => (polish ? pl : en);
  if (gameIsRunning) return t('Close Minecraft first, then ask me again. I can’t change mods while the game is running.', 'Najpierw zamknij Minecrafta i zapytaj mnie jeszcze raz. Nie mogę zmieniać modów, gdy gra jest włączona.');
  const settings = bootstrap?.settings;
  const crash = lastCrash && Date.now() - lastCrash.time < 2 * 3_600_000 ? lastCrash.notice : undefined;
  const version = crash?.version ?? settings?.version;
  const loader = crash?.loader ?? settings?.loader;
  const instanceId = crash ? crash.instanceId : settings?.instanceId;
  if (!version || !loader) return t('I can’t see your instances yet. Try again in a second.', 'Jeszcze nie widzę twoich instancji. Spróbuj za sekundę.');
  const name = bootstrap?.instances.find((instance) => instance.id === instanceId)?.name ?? `Minecraft ${version}`;
  const done: string[] = [];
  const left: string[] = [];
  // 1. The mod that crashed the game last time, or back to the mods that last worked.
  if (crash?.mod) {
    await window.launcher.setModEnabled(crash.mod.file, false, version, loader, instanceId);
    done.push(t(`switched off ${crash.mod.title}, it crashed your game`, `wyłączyłem ${crash.mod.title}, to on wywalił grę`));
    achieve('crashFixed');
  } else if (crash?.sinceWorking) {
    await window.launcher.restoreWorkingMods({ version, loader, instanceId });
    done.push(t('put your mods back to the last setup that worked', 'przywróciłem mody do ostatniego zestawu, który działał'));
  }
  if (crash) lastCrash = undefined;
  // 2. Double mods and mods that other mods need.
  const problems = await window.launcher.checkMods(version, loader, instanceId).catch(() => [] as ModProblem[]);
  const doubles = problems.filter((problem) => problem.kind === 'duplicate');
  if (doubles.length) {
    await switchOffDoubles(problems, version, loader, instanceId);
    done.push(t(`switched off ${doubles.length} double mod${doubles.length === 1 ? '' : 's'} (${doubles.slice(0, 3).map((p) => p.id).join(', ')})`, `wyłączyłem zdublowane mody (${doubles.slice(0, 3).map((p) => p.id).join(', ')})`));
  }
  if (problems.some((problem) => problem.kind === 'missing')) {
    const wanted = problems.filter((problem) => problem.kind === 'missing').map((problem) => problem.id);
    const failed = await installMissing(problems, version, loader, instanceId);
    const got = wanted.filter((id) => !failed.includes(id));
    if (got.length) done.push(t(`downloaded missing mods: ${got.slice(0, 4).join(', ')}`, `pobrałem brakujące mody: ${got.slice(0, 4).join(', ')}`));
    if (failed.length) left.push(t(`I couldn’t find ${failed.slice(0, 3).join(', ')} on Modrinth, get ${failed.length === 1 ? 'it' : 'them'} by hand or switch off the mods that need ${failed.length === 1 ? 'it' : 'them'}`, `nie znalazłem na Modrinth: ${failed.slice(0, 3).join(', ')}, pobierz to ręcznie albo wyłącz mody, które tego potrzebują`));
  }
  // 3. It "doesn't work" but nothing above was wrong: mods added since it last worked are the usual reason.
  if (!done.length && crashed) {
    const changes = await window.launcher.modsSinceWorking({ version, loader, instanceId }).catch(() => null);
    const changed = changes?.added.length ?? 0;
    if (changed) {
      await window.launcher.restoreWorkingMods({ version, loader, instanceId });
      done.push(t(`switched off the ${changed} mod${changed === 1 ? '' : 's'} added since the game last worked`, `wyłączyłem ${changed} mod(y) dodane od czasu, gdy gra ostatnio działała`));
    }
  }
  // 4. Java: the wrong or a broken Java stops modded games too.
  const java = await window.launcher.javaReport().catch(() => undefined);
  const javaFix = java?.problems.find((problem) => problem.level === 'bad' && problem.fix);
  if (javaFix?.fix) {
    const after = await window.launcher.javaFix(javaFix.fix).catch(() => undefined);
    if (after && !after.problems.some((problem) => problem.level === 'bad')) done.push(t(`fixed Java (${javaFix.title.toLowerCase()})`, `naprawiłem Javę (${javaFix.title.toLowerCase()})`));
    else left.push(t(`Java has a problem I couldn’t fix: ${javaFix.title}. Open Settings → Java doctor`, `Java ma problem, którego nie naprawiłem: ${javaFix.title}. Otwórz Ustawienia → Java doctor`));
  } else if (java?.problems.some((problem) => problem.level === 'bad')) {
    left.push(t(`Java: ${java.problems.find((problem) => problem.level === 'bad')!.title}`, `Java: ${java.problems.find((problem) => problem.level === 'bad')!.title}`));
  }
  await refreshBootstrap();
  if (done.length) {
    const list = done.join(t('; ', '; '));
    return t(`Fixed! In ${name} I ${list}.`, `Naprawione! W ${name} ${list}.`)
      + (left.length ? ' ' + t(`Still: ${left.join('; ')}.`, `Zostało: ${left.join('; ')}.`) : '')
      + ' ' + t('Press Play to try it. Nothing was deleted, it can all be switched back on in Mods.', 'Kliknij Graj i sprawdź. Nic nie usunąłem, wszystko da się włączyć z powrotem w Mods.');
  }
  if (left.length) return t(`I checked ${name}. ${left.join('. ')}.`, `Sprawdziłem ${name}. ${left.join('. ')}.`);
  return t(`I checked every mod in ${name} and Java: nothing looks broken. If it still crashes, play once so I can read the crash, then ask me again, or use “Find the broken mod” in the instance.`,
    `Sprawdziłem każdy mod w ${name} i Javę: nic nie wygląda na zepsute. Jeśli dalej się wywala, odpal grę raz, żebym przeczytał crash, i zapytaj mnie znowu, albo użyj „Find the broken mod” w instancji.`);
}

/** What the crash check found, with a fix in one click when it knows the mod. */
async function showCrash(notice: CrashNotice) {
  lastCrash = { notice, time: Date.now() };
  byId('runtimeStatus').textContent = 'Ready';
  crashOnIsland(notice);
  const since = notice.sinceWorking ? `Since it last ran well (${whenText(notice.sinceWorking.time)}), ${notice.sinceWorking.added} mod(s) were added and ${notice.sinceWorking.switchedOff} switched off.` : '';
  const note = [notice.text, ...(since ? ['', since] : []), ...(notice.evidence.length ? ['', ...notice.evidence] : [])].join('\n');
  const choices = [
    ...(notice.mod ? [{ label: `Switch off ${notice.mod.title} and play`, value: 'fix', main: true }] : []),
    ...(notice.sinceWorking ? [{ label: 'Go back to the mods that last worked', value: 'working', main: !notice.mod }] : []),
    ...(notice.reportPath ? [{ label: 'Open crash report', value: 'report' }] : []),
  ];
  const answer = await askChoice(notice.title, note, choices);
  if (answer === 'report' && notice.reportPath) {
    await window.launcher.openCrashReport(notice.reportPath).catch((error: unknown) => showToast(errorMessage(error)));
  }
  if (answer === 'working') {
    try {
      await window.launcher.restoreWorkingMods({ version: notice.version, loader: notice.loader, instanceId: notice.instanceId });
      showToast('The mods are back to the last working setup. Press Play to try again.');
    } catch (error) {
      showToast(errorMessage(error));
    }
  }
  if (answer === 'fix' && notice.mod) {
    try {
      await window.launcher.setModEnabled(notice.mod.file, false, notice.version, notice.loader, notice.instanceId);
      showToast(`${notice.mod.title} is off. You can switch it on again in the instance's Mods.`);
      achieve('crashFixed');
      byId('runtimeStatus').textContent = `Preparing Minecraft ${notice.version}`;
      await window.launcher.launchVersion(notice.version, notice.loader, notice.instanceId);
      await refreshBootstrap();
    } catch (error) {
      byId('runtimeStatus').textContent = 'Ready';
      showToast(errorMessage(error));
    }
  }
}

async function launchGame() {
  playInterfaceSound(true);
  if (!window.launcher) {
    showToast('Launch Minecraft from the ICECORE desktop app.');
    return;
  }
  if (bootstrap && !bootstrap.instances.length) {
    openInstanceEditor();
    return;
  }
  const button = byId<HTMLButtonElement>('playButton');
  if (bootstrap && !await modsReadyToPlay(bootstrap.settings.version, bootstrap.settings.loader, bootstrap.settings.instanceId)) return;
  button.disabled = true;
  byId('runtimeStatus').textContent = 'Preparing Minecraft';
  try {
    await window.launcher.launchGame();
    byId('runtimeStatus').textContent = 'Minecraft is starting';
    const played = bootstrap?.instances.find((instance) => instance.id === bootstrap?.settings.instanceId);
    if (played?.name) soulLaunched(played.name);
  } catch (error) {
    byId('runtimeStatus').textContent = 'Ready';
    showToast(errorMessage(error));
  } finally {
    button.disabled = false;
  }
}

function bindEvents() {
  window.addEventListener('focus', syncSkinMotion);
  window.addEventListener('blur', syncSkinMotion);
  document.addEventListener('visibilitychange', syncSkinMotion);
  window.addEventListener('dragover', (event) => { if (event.dataTransfer?.types.includes('Files')) event.preventDefault(); });
  window.addEventListener('drop', (event) => { if (event.dataTransfer?.types.includes('Files')) event.preventDefault(); });
  const addDropTarget = (target: HTMLElement, onFiles: (files: File[]) => void) => {
    target.addEventListener('dragover', (event) => {
      if (!event.dataTransfer?.types.includes('Files')) return;
      event.preventDefault();
      event.dataTransfer.dropEffect = 'copy';
      target.classList.add('file-drag-over');
    });
    target.addEventListener('dragleave', (event) => {
      if (!(event.relatedTarget instanceof Node) || !target.contains(event.relatedTarget)) target.classList.remove('file-drag-over');
    });
    target.addEventListener('drop', (event) => {
      if (!event.dataTransfer?.types.includes('Files')) return;
      event.preventDefault();
      target.classList.remove('file-drag-over');
      onFiles(Array.from(event.dataTransfer.files));
    });
  };
  addDropTarget(byId('page-skins'), (files) => {
    if (files.length !== 1 || !files[0].name.toLowerCase().endsWith('.png')) { showToast('Drop one PNG skin file.'); return; }
    void importSkinAsset(files[0]);
  });
  addDropTarget(byId('instanceManager'), (files) => {
    if (!window.launcher || !bootstrap || !selectedInstanceVersion) { showToast('Open an instance in the ICECORE desktop app first.'); return; }
    if (currentInstanceSection === 'files') { void dropFiles(files); return; }
    if (currentInstanceSection !== 'mods' && currentInstanceSection !== 'shaders' && currentInstanceSection !== 'resourcepacks' && currentInstanceSection !== 'datapacks') {
      showToast('Select the mods or pack section first.');
      return;
    }
    const section = currentInstanceSection;
    const version = selectedInstanceVersion;
    const world = section === 'datapacks' ? byId<HTMLSelectElement>('instanceDropWorld').value : undefined;
    if (section === 'datapacks' && !world) { showToast('Choose a world for this data pack.'); return; }
    void (async () => {
      try {
        await window.launcher.importInstanceFiles(files, version, selectedInstanceLoader, section, world, selectedInstanceId);
        await refreshBootstrap();
        if (selectedInstanceVersion === version && currentInstanceSection === section) await loadInstanceSection(version, section);
        showToast('Files added to this instance.');
      } catch (error) { showToast(errorMessage(error)); }
    })();
  });
  document.querySelectorAll<HTMLButtonElement>('.nav-button').forEach((button) => {
    button.addEventListener('click', () => setPage(button.dataset.page ?? 'play'));
  });
  document.querySelectorAll<HTMLButtonElement>('[data-library-category]').forEach((button) => {
    button.addEventListener('click', () => {
      modsCategory = button.dataset.libraryCategory as typeof modsCategory;
      renderModsFilters();
      void searchModsMarketplace(1);
    });
  });
  document.querySelectorAll<HTMLButtonElement>('[data-library-loader]').forEach((button) => {
    button.addEventListener('click', () => {
      modsLoader = button.dataset.libraryLoader as MarketplaceLoader;
      renderModsFilters();
      void searchModsMarketplace(1);
    });
  });
  byId<HTMLSelectElement>('modsVersionSelect').addEventListener('change', (event) => {
    modsVersion = (event.currentTarget as HTMLSelectElement).value;
    void searchModsMarketplace(1);
  });
  byId<HTMLFormElement>('modsSearchForm').addEventListener('submit', (event) => {
    event.preventDefault();
    void searchModsMarketplace(1);
  });
  byId('modsPreviousPage').addEventListener('click', () => void searchModsMarketplace(Math.max(1, modsPage - 1)));
  byId('modsNextPage').addEventListener('click', () => void searchModsMarketplace(modsPage + 1));
  byId<HTMLInputElement>('instanceSearch').addEventListener('input', () => renderInstances(bootstrap?.instances ?? []));
  byId('addInstanceButton').addEventListener('click', () => openInstanceEditor());
  byId<HTMLInputElement>('instanceVersionSearch').addEventListener('input', () => { instanceEditorDirty = true; openVersionPop(); filterInstanceVersions(); renderInstanceProfilePreview(); });
  byId<HTMLInputElement>('instanceVersionSearch').addEventListener('focus', openVersionPop);
  byId<HTMLInputElement>('instanceVersionSearch').addEventListener('click', openVersionPop);
  byId<HTMLInputElement>('instanceVersionSearch').addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !byId('instanceVersionPop').hidden) { event.preventDefault(); event.stopPropagation(); closeVersionPop(); }
    if (event.key === 'Enter') {
      // Enter takes the first version that matches.
      event.preventDefault();
      const first = byId('instanceVersionPop').querySelector<HTMLButtonElement>('.version-pop-tile');
      first?.click();
    }
  });
  document.addEventListener('pointerdown', (event) => {
    if (byId('instanceVersionPop').hidden || !(event.target instanceof Node)) return;
    if (!byId('instanceVersionField').contains(event.target)) closeVersionPop();
  });
  byId<HTMLInputElement>('instanceNameInput').addEventListener('input', () => { instanceEditorDirty = true; renderInstanceProfilePreview(); });
  byId<HTMLSelectElement>('instanceLoaderSelect').addEventListener('change', () => { instanceEditorDirty = true; filterInstanceVersions(true); renderInstanceProfilePreview(); });
  document.querySelectorAll<HTMLButtonElement>('[data-instance-editor-tab]').forEach((button) => {
    button.addEventListener('click', () => setInstanceEditorTab(button.dataset.instanceEditorTab as 'game' | 'profile' | 'import'));
  });
  // Pictures come from screenshots, Minecraft's art, a made one or a file, and can be moved and zoomed.
  const pickLook = async (kind: 'avatar' | 'banner') => {
    const image = await pickInstanceImage(kind, { name: byId<HTMLInputElement>('instanceNameInput').value, art: Object.values(versionArt), readScreenshot: readScreenshotData });
    if (!image) return;
    if (kind === 'avatar') editedInstanceAvatar = image; else editedInstanceBanner = image;
    instanceEditorDirty = true;
    renderInstanceProfilePreview();
  };
  byId<HTMLButtonElement>('chooseInstanceAvatar').addEventListener('click', () => void pickLook('avatar'));
  byId('chooseInstanceBanner').addEventListener('click', () => void pickLook('banner'));
  byId('chooseInstanceAvatarBig').addEventListener('click', () => void pickLook('avatar'));
  byId('chooseInstanceBannerBig').addEventListener('click', () => void pickLook('banner'));
  byId('removeInstanceAvatar').addEventListener('click', () => { editedInstanceAvatar = null; instanceEditorDirty = true; renderInstanceProfilePreview(); });
  byId('removeInstanceBanner').addEventListener('click', () => { editedInstanceBanner = null; instanceEditorDirty = true; renderInstanceProfilePreview(); });
  byId<HTMLInputElement>('instanceAvatarInput').addEventListener('change', (event) => {
    const input = event.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    void normalizeProfileImage(file, 520, 520).then((image) => { editedInstanceAvatar = image; instanceEditorDirty = true; renderInstanceProfilePreview(); }).catch((error: unknown) => showToast(errorMessage(error))).finally(() => { input.value = ''; });
  });
  byId<HTMLInputElement>('instanceBannerInput').addEventListener('change', (event) => {
    const input = event.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    void normalizeProfileImage(file, 1040, 360).then((image) => { editedInstanceBanner = image; instanceEditorDirty = true; renderInstanceProfilePreview(); }).catch((error: unknown) => showToast(errorMessage(error))).finally(() => { input.value = ''; });
  });
  byId('instanceEditorClose').addEventListener('click', closeInstanceEditor);
  byId('instanceEditorCancel').addEventListener('click', closeInstanceEditor);
  byId('instanceEditorBackdrop').addEventListener('click', (event) => {
    if (event.target === byId('instanceEditorBackdrop')) closeInstanceEditor();
  });
  byId<HTMLFormElement>('instanceEditorForm').addEventListener('submit', async (event) => {
    event.preventDefault();
    if (!byId('instanceImportPanel').hidden) return;
    if (!window.launcher) { showToast('Create instances in the ICECORE desktop app.'); return; }
    const save = byId<HTMLButtonElement>('instanceEditorSave');
    const isEditing = Boolean(editingInstance);
    const name = byId<HTMLInputElement>('instanceNameInput').value.trim();
    const version = byId<HTMLInputElement>('instanceVersionSearch').value.trim();
    const loader = byId<HTMLSelectElement>('instanceLoaderSelect').value as LauncherSettings['loader'];
    if (!name || !bootstrap?.versions.some((entry) => entry.id === version)) { showToast('Enter a name and choose a supported Minecraft version from the list.'); return; }
    save.disabled = true;
    try {
      if (editingInstance) {
        await window.launcher.updateInstanceProfile(editingInstance.id, { name, avatarDataUrl: editedInstanceAvatar, bannerDataUrl: editedInstanceBanner, loader: loader === editingInstance.loader ? undefined : loader });
      } else {
        const existingIds = new Set((bootstrap?.instances ?? []).map((instance) => instance.id));
        const instances = await window.launcher.createInstance(version, loader, name);
        const created = instances.find((instance) => !existingIds.has(instance.id));
        if (created) await window.launcher.updateInstanceProfile(created.id, { avatarDataUrl: editedInstanceAvatar, bannerDataUrl: editedInstanceBanner });
      }
      instanceEditorDirty = false;
      finishClosingInstanceEditor();
      await refreshBootstrap();
      if (!isEditing) playInterfaceSuccessSound();
      showToast(isEditing ? 'Instance profile saved.' : 'Instance created.');
    } catch (error) {
      showToast(errorMessage(error));
    } finally {
      save.disabled = false;
    }
  });
  byId('chooseInstancePack').addEventListener('click', () => byId<HTMLInputElement>('instancePackFileInput').click());
  byId<HTMLInputElement>('instancePackFileInput').addEventListener('change', async (event) => {
    const file = (event.currentTarget as HTMLInputElement).files?.[0];
    selectedModpackFile = file;
    selectedModpackPreview = undefined;
    byId<HTMLButtonElement>('importInstancePack').disabled = true;
    if (!file) {
      byId('instancePackStatus').textContent = 'Choose a supported modpack export.';
      return;
    }
    byId('instancePackStatus').textContent = `Inspecting ${file.name}…`;
    try {
      selectedModpackPreview = await window.launcher.inspectModpack(file);
      if (selectedModpackFile !== file) return;
      byId<HTMLInputElement>('instancePackNameInput').value = selectedModpackPreview.name;
      byId('instancePackStatus').textContent = `${selectedModpackPreview.format} · Minecraft ${selectedModpackPreview.version} · ${loaderLabel(selectedModpackPreview.loader)}`;
      byId<HTMLButtonElement>('importInstancePack').disabled = false;
    } catch (error) {
      selectedModpackFile = undefined;
      byId('instancePackStatus').textContent = errorMessage(error);
    }
  });
  byId<HTMLButtonElement>('importInstancePack').addEventListener('click', async () => {
    if (!selectedModpackFile || !selectedModpackPreview || !window.launcher) return;
    const button = byId<HTMLButtonElement>('importInstancePack');
    button.disabled = true;
    byId('instancePackStatus').textContent = `Importing Minecraft ${selectedModpackPreview.version}…`;
    try {
      await window.launcher.importModpack(selectedModpackFile, byId<HTMLInputElement>('instancePackNameInput').value.trim());
      instanceEditorDirty = false;
      finishClosingInstanceEditor();
      await refreshBootstrap();
      playInterfaceSuccessSound();
      showToast(`${selectedModpackPreview.name} imported.`);
    } catch (error) {
      button.disabled = false;
      byId('instancePackStatus').textContent = errorMessage(error);
    }
  });
  // Install codes: check what a code installs, then install it like a pack file.
  let checkedCode = '';
  const codeInput = byId<HTMLInputElement>('instanceCodeInput');
  const codeStatus = byId('instanceCodeStatus');
  const installCode = byId<HTMLButtonElement>('installInstanceCode');
  codeInput.addEventListener('input', () => {
    checkedCode = '';
    installCode.disabled = true;
  });
  const checkCode = async () => {
    const code = codeInput.value.trim();
    if (!code) return;
    codeStatus.textContent = 'Checking the code…';
    try {
      const info = await window.launcher.inspectIcepackCode(code);
      if (codeInput.value.trim() !== code) return;
      checkedCode = info.code;
      codeStatus.textContent = `${info.name} by ${info.author} · Minecraft ${info.minecraft} · ${loaderLabel(info.loader)} · ${info.mods} mod${info.mods === 1 ? '' : 's'}`;
      installCode.disabled = false;
    } catch (error) {
      codeStatus.textContent = errorMessage(error);
    }
  };
  byId('checkInstanceCode').addEventListener('click', () => void checkCode());
  codeInput.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter') return;
    event.preventDefault();
    void checkCode();
  });
  installCode.addEventListener('click', async () => {
    if (!checkedCode) return;
    installCode.disabled = true;
    codeStatus.textContent = 'Downloading the mods… This can take a minute.';
    try {
      await window.launcher.installIcepackCode(checkedCode, byId<HTMLInputElement>('instancePackNameInput').value.trim() || undefined);
      instanceEditorDirty = false;
      finishClosingInstanceEditor();
      await refreshBootstrap();
      playInterfaceSuccessSound();
      showToast('The pack is installed.');
    } catch (error) {
      installCode.disabled = false;
      codeStatus.textContent = errorMessage(error);
    }
  });
  // A modpack from a link.
  const linkInput = byId<HTMLInputElement>('instanceLinkInput');
  const linkStatus = byId('instanceLinkStatus');
  const installLink = byId<HTMLButtonElement>('installInstanceLink');
  let checkedLink = '';
  linkInput.addEventListener('input', () => {
    checkedLink = '';
    installLink.disabled = true;
  });
  const checkLink = async () => {
    const text = linkInput.value.trim();
    if (!text) return;
    linkStatus.textContent = 'Looking the pack up…';
    try {
      const pack = await window.launcher.inspectModpackLink(text);
      if (linkInput.value.trim() !== text) return;
      checkedLink = text;
      linkStatus.textContent = `${pack.title} ${pack.packVersion} · Minecraft ${pack.minecraft} · ${loaderLabel(pack.loader as LauncherSettings['loader'])} · ${Math.max(1, Math.round(pack.size / 1024 / 1024))} MB`;
      installLink.disabled = false;
    } catch (error) {
      linkStatus.textContent = errorMessage(error);
    }
  };
  byId('checkInstanceLink').addEventListener('click', () => void checkLink());
  linkInput.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter') return;
    event.preventDefault();
    void checkLink();
  });
  installLink.addEventListener('click', async () => {
    if (!checkedLink) return;
    installLink.disabled = true;
    linkStatus.textContent = 'Downloading the pack and its mods… This can take a few minutes.';
    try {
      await window.launcher.installModpackLink(checkedLink, byId<HTMLInputElement>('instancePackNameInput').value.trim() || undefined);
      instanceEditorDirty = false;
      finishClosingInstanceEditor();
      await refreshBootstrap();
      playInterfaceSuccessSound();
      showToast('The modpack is installed as a new instance.');
      achieve('packFromLink');
    } catch (error) {
      installLink.disabled = false;
      linkStatus.textContent = errorMessage(error);
    }
  });
  byId('unsavedInstanceLeave').addEventListener('click', discardUnsavedInstanceChanges);
  byId('unsavedInstanceStay').addEventListener('click', continueEditingInstance);
  byId('unsavedInstanceBackdrop').addEventListener('click', (event) => {
    if (event.target === byId('unsavedInstanceBackdrop')) continueEditingInstance();
  });
  byId('deleteInstanceCancel').addEventListener('click', closeDeleteInstance);
  byId('deleteInstanceBackdrop').addEventListener('click', (event) => {
    if (event.target === byId('deleteInstanceBackdrop')) closeDeleteInstance();
  });
  byId('deleteInstanceConfirm').addEventListener('click', () => void confirmDeleteInstance());
  byId('screenshotRefresh').addEventListener('click', () => void refreshScreenshotGallery());
  byId('screenshotViewerClose').addEventListener('click', closeScreenshotViewer);
  screenshotEditor = startScreenshotEditor(byId<HTMLImageElement>('screenshotViewerImage'), {
    toast: showToast,
    save: async (png) => {
      const screenshot = viewedScreenshot;
      if (!screenshot) return;
      try {
        await window.launcher.saveEditedScreenshot(screenshot.id, new Uint8Array(await png.arrayBuffer()));
        showToast('Saved a copy with your drawing next to the original.');
        void refreshScreenshotGallery();
      } catch (error) {
        showToast(errorMessage(error));
      }
    },
  });
  // The name in the big view can be changed too, by clicking it.
  const viewerTitle = byId('screenshotViewerTitle');
  viewerTitle.classList.add('screenshot-name');
  viewerTitle.title = 'Click to rename';
  viewerTitle.addEventListener('click', () => {
    if (viewedScreenshot) renameScreenshotInPlace(viewedScreenshot, viewerTitle, (renamed) => { viewedScreenshot = renamed; });
  });
  byId('screenshotViewerBackdrop').addEventListener('click', (event) => {
    if (event.target === byId('screenshotViewerBackdrop')) closeScreenshotViewer();
  });
  document.querySelectorAll<HTMLButtonElement>('[data-go]').forEach((button) => {
    button.addEventListener('click', () => setPage(button.dataset.go ?? 'play'));
  });
  document.querySelectorAll<HTMLButtonElement>('[data-instance-section]').forEach((button) => {
    button.addEventListener('click', () => {
      if (selectedInstanceVersion) void loadInstanceSection(selectedInstanceVersion, button.dataset.instanceSection as InstanceSection);
    });
  });
  byId('backToInstances').addEventListener('click', () => {
    byId('instanceDetail').hidden = true;
    byId('instanceGrid').hidden = false;
    selectedInstanceVersion = '';
    selectedInstanceId = '';
    byId<HTMLInputElement>('instanceSearch').value = '';
    if (bootstrap) renderInstances(bootstrap.instances);
    marketplaceContext = undefined;
    marketplaceRequest++;
    instanceSectionRequest++;
  });
  byId('browseMarketplace').addEventListener('click', openMarketplace);
  byId('similarModsButton').replaceChildren(sparkleIcon(), document.createTextNode('Mods you might like'));
  byId('similarModsButton').addEventListener('click', () => {
    if (!selectedInstanceVersion) return;
    const place = { version: selectedInstanceVersion, loader: selectedInstanceLoader, instanceId: selectedInstanceId };
    void openSimilarMods(place, {
      toast: showToast,
      install: async (slug) => {
        await window.launcher.addModrinth(slug, 'mod', place.version, place.loader, undefined, undefined, place.instanceId);
        await refreshBootstrap();
      },
      reload: async () => {
        if (currentInstanceSection === 'mods' && selectedInstanceId === place.instanceId) await loadInstanceSection(place.version, 'mods');
      },
    });
  });
  byId('backToInstance').addEventListener('click', closeMarketplace);
  byId('importInstanceMod').addEventListener('click', () => void chooseMods());
  const showModsFolder = async () => {
    if (!selectedInstanceVersion || !bootstrap) return;
    try {
      await window.launcher.openModsFolder(selectedInstanceVersion, selectedInstanceLoader, selectedInstanceId);
    } catch (error) {
      showToast(errorMessage(error));
    }
  };
  byId('showModsFolder').addEventListener('click', showModsFolder);
  // Share: the whole instance as an .icepack file, or an install code for friends.
  byId('shareInstance').addEventListener('click', async () => {
    if (!selectedInstanceVersion || !bootstrap) return;
    const way = await askChoice('Share this instance', 'A file holds everything. An install code is easier to send, but it only takes mods from Modrinth and settings.', [
      { label: 'Save file', value: 'file' },
      { label: 'Get a code', value: 'code', main: true },
    ]);
    if (!way) return;
    const button = byId<HTMLButtonElement>('shareInstance');
    button.disabled = true;
    showToast(way === 'code' ? 'Making an install code…' : 'Making the .icepack…');
    try {
      const skippedNote = (skipped: string[]) => skipped.length
        ? [`Left out, because they are not on Modrinth (${skipped.length}): ${skipped.map((path) => path.split('/').pop()).slice(0, 12).join(', ')}${skipped.length > 12 ? ', …' : ''}`]
        : [];
      if (way === 'code') {
        const shared = await window.launcher.shareIcepackCode(selectedInstanceVersion, selectedInstanceLoader, selectedInstanceId);
        await showMessage('Your install code', [
          `${shared.linked} mods and packs from Modrinth, ${shared.included} settings files.`,
          'Anyone with this code can install the pack in ICECORE: Add instance › Import.',
          ...skippedNote(shared.skipped),
        ], shared.code);
      } else {
        const saved = await window.launcher.saveIcepack(selectedInstanceVersion, selectedInstanceLoader, selectedInstanceId);
        if (saved) {
          await showMessage('The .icepack is saved', [saved.path, `${saved.linked} mods from Modrinth (downloaded on install), ${saved.included} files inside.`]);
        }
      }
    } catch (error) {
      showToast(errorMessage(error));
    } finally {
      button.disabled = false;
    }
  });
  byId('showModsFolderBrowse').addEventListener('click', showModsFolder);
  document.querySelectorAll<HTMLButtonElement>('[data-marketplace-category]').forEach((button) => {
    button.addEventListener('click', () => void setMarketplaceCategory(button.dataset.marketplaceCategory as MarketplaceCategory));
  });
  byId<HTMLSelectElement>('marketplaceWorldSelect').addEventListener('change', (event) => {
    const world = (event.currentTarget as HTMLSelectElement).value;
    document.querySelectorAll<HTMLButtonElement>('#modrinthResults .modrinth-result > button').forEach((button) => {
      if (button.dataset.installedWorld && button.dataset.installedWorld !== world) {
        delete button.dataset.installed;
        button.textContent = 'Install';
      }
      if (button.dataset.installed !== 'true' && button.dataset.installing !== 'true') {
        button.disabled = !world;
        button.title = world ? 'Install data pack' : 'Choose a world first';
      }
    });
  });
  byId('instanceDetailPlay').addEventListener('click', () => {
    if (selectedInstanceVersion) void playInstance(selectedInstanceVersion);
  });
  byId('modrinthSearchButton').addEventListener('click', () => void searchModrinth());
  byId('marketplacePrevious').addEventListener('click', () => void searchModrinth(marketplacePage - 1, false));
  byId('marketplaceNext').addEventListener('click', () => void searchModrinth(marketplacePage + 1, false));
  byId<HTMLInputElement>('modrinthSearchInput').addEventListener('keydown', (event) => {
    if (event.key === 'Enter') void searchModrinth();
  });
  byId('versionTrigger').addEventListener('click', () => openVersionPicker());
  byId('loaderTrigger').addEventListener('click', () => openVersionPicker('loader'));
  byId('pickerClose').addEventListener('click', closeVersionPicker);
  byId('pickerCancel').addEventListener('click', closeVersionPicker);
  byId('pickerApply').addEventListener('click', () => void applyVersionPicker());
  byId('versionPicker').addEventListener('mousedown', (event) => {
    if (event.target === event.currentTarget) closeVersionPicker();
  });
  byId('profileTrigger').addEventListener('click', () => {
    const menu = byId('profileMenu');
    const open = menu.classList.toggle('open');
    byId('profileTrigger').setAttribute('aria-expanded', String(open));
  });
  byId('addAccount').addEventListener('click', openAccountDialog);
  byId('removeAccountButton').addEventListener('click', async () => {
    const account = bootstrap?.accounts.find((item) => item.selected);
    if (!account || !await askConfirm(`Remove ${account.minecraftName || account.displayName} from this launcher?`, 'Remove', true)) return;
    try {
      await window.launcher.removeAccount(account.id);
      await refreshBootstrap();
      byId('profileMenu').classList.remove('open');
      byId('profileTrigger').setAttribute('aria-expanded', 'false');
    } catch (error) {
      showToast(errorMessage(error));
    }
  });
  byId('playButton').addEventListener('click', () => void launchGame());
  byId('modalClose').addEventListener('click', () => byId('modalBackdrop').classList.remove('open'));
  byId('modalDone').addEventListener('click', () => byId('modalBackdrop').classList.remove('open'));
  byId('modalBackdrop').addEventListener('click', (event) => {
    if (event.target === byId('modalBackdrop')) byId('modalBackdrop').classList.remove('open');
  });
  byId('modalSignIn').addEventListener('click', async () => {
    const button = byId<HTMLButtonElement>('modalSignIn');
    button.disabled = true;
    button.textContent = 'Waiting for Microsoft';
    byId('authProgress').removeAttribute('hidden');
    byId('authProgress').textContent = 'Opening Microsoft sign-in';
    try {
      await window.launcher.signInMicrosoft();
      byId('modalBackdrop').classList.remove('open');
      await refreshBootstrap();
      showToast('Minecraft account connected.');
    } catch (error) {
      const message = errorMessage(error);
      await refreshBootstrap().catch(() => undefined);
      byId('authProgress').textContent = message;
      showToast(message);
    } finally {
      button.disabled = false;
      button.textContent = 'Continue to Microsoft';
    }
  });
  byId('addModsFromPlay').addEventListener('click', async () => {
    if (!bootstrap) { showToast('Open the ICECORE desktop app to browse mods.'); return; }
    const version = bootstrap.settings.version;
    setPage('instances');
    await openInstanceDetails(version, 'mods');
    if (selectedInstanceVersion === version) openMarketplace();
  });
  byId('newPost').addEventListener('click', () => openNewsEditor());
  for (const tab of document.querySelectorAll<HTMLElement>('[data-news-tab]')) tab.addEventListener('click', () => { newsTab = tab.dataset.newsTab === 'updates' ? 'updates' : 'news'; renderNews(); });
  byId<HTMLButtonElement>('screenshotWallpaper').addEventListener('click', async (event) => {
    const button = event.currentTarget as HTMLButtonElement;
    if (!viewedScreenshot) return;
    button.disabled = true;
    try {
      await window.launcher.setWallpaper(viewedScreenshot.id);
      showToast('Your desktop now shows this screenshot.');
    } catch (error) {
      showToast(errorMessage(error));
    } finally {
      button.disabled = false;
    }
  });
  byId<HTMLFormElement>('screenshotShare').addEventListener('submit', (event) => {
    event.preventDefault();
    void shareViewedScreenshot();
  });
  byId('communityFromPlay').addEventListener('click', () => setPage('community'));
  // Hosting opens from Play or from Servers; its back button goes to where it came from.
  let hostFrom: 'play' | 'servers' = 'play';
  const openHost = (from: 'play' | 'servers') => {
    hostFrom = from;
    byId('hostBack').textContent = from === 'servers' ? '← Servers' : '← Play';
    setPage('host');
  };
  byId('hostFromPlay').addEventListener('click', () => openHost('play'));
  byId('hostFromServers').addEventListener('click', () => openHost('servers'));
  byId('hostBack').addEventListener('click', () => setPage(hostFrom));
  byId('playCommunityOpen').addEventListener('click', () => setPage('community'));
  byId<HTMLFormElement>('discordImageHostForm').addEventListener('submit', async (event) => {
    event.preventDefault();
    const save = byId<HTMLButtonElement>('saveDiscordImageHost');
    const tokenInput = byId<HTMLInputElement>('discordImageUploadToken');
    save.disabled = true;
    byId('discordImageHostStatus').textContent = 'Saving and syncing instance pictures…';
    try {
      const token = tokenInput.value.trim();
      if (token) await window.launcher.saveDiscordImageUploadToken(token);
      const settings = await window.launcher.saveSettings({ discordImageHostUrl: byId<HTMLInputElement>('discordImageHostUrl').value.trim() });
      if (bootstrap) bootstrap.settings = settings;
      tokenInput.value = '';
      await refreshBootstrap();
      const tokenSaved = await window.launcher.hasDiscordImageUploadToken();
      byId('discordImageHostStatus').textContent = tokenSaved
        ? 'Hosting is configured. Instance pictures will sync automatically.'
        : 'Save a Worker upload token to enable automatic picture sync.';
      showToast('Discord image hosting settings saved.');
    } catch (error) {
      byId('discordImageHostStatus').textContent = errorMessage(error);
    } finally {
      save.disabled = false;
    }
  });
  byId('cancelPost').addEventListener('click', () => { byId('newsEditor').hidden = true; editingPostId = undefined; });
  byId<HTMLFormElement>('newsEditor').addEventListener('submit', async (event) => {
    event.preventDefault();
    const button = byId<HTMLButtonElement>('savePost');
    button.disabled = true;
    try {
      newsPosts = await window.launcher.saveNewsPost({ id: editingPostId, title: byId<HTMLInputElement>('newsPostTitle').value, body: byId<HTMLTextAreaElement>('newsPostBody').value, category: 'news', media: newsMedia?.get() ?? [] });
      byId('newsEditor').hidden = true;
      editingPostId = undefined;
      renderNews();
    } catch (error) { showToast(errorMessage(error)); }
    finally { button.disabled = false; }
  });
  const capeLibrary = byId('skinCapeLibrary');
  const scrollCapeLibrary = (direction: -1 | 1) => {
    const card = capeLibrary.querySelector<HTMLElement>('.cape-option');
    capeLibrary.scrollBy({ top: direction * ((card?.getBoundingClientRect().height ?? 88) + 10), behavior: 'smooth' });
  };
  byId('capePrevious').addEventListener('click', () => scrollCapeLibrary(-1));
  byId('capeNext').addEventListener('click', () => scrollCapeLibrary(1));
  capeLibrary.addEventListener('scroll', syncCapeSliderButtons, { passive: true });
  window.addEventListener('resize', syncCapeSliderButtons);
  byId<HTMLInputElement>('skinEditorFileInput').addEventListener('change', (event) => {
    const input = event.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    void importSkinAsset(file).finally(() => { input.value = ''; });
  });
  byId('skinMotionToggle').addEventListener('click', () => {
    skinMotionEnabled = !skinMotionEnabled;
    syncSkinMotion();
    const button = byId<HTMLButtonElement>('skinMotionToggle');
    button.setAttribute('aria-pressed', String(skinMotionEnabled));
    button.setAttribute('aria-label', skinMotionEnabled ? 'Pause skin animation' : 'Play skin animation');
    button.title = skinMotionEnabled ? 'Pause animation' : 'Play animation';
    button.replaceChildren(makeIcon(skinMotionEnabled ? 'pause' : 'play', 'ui-icon', 17));
  });
  byId('skinModalClose').addEventListener('click', closeSkinEditor);
  byId('skinModalCancel').addEventListener('click', closeSkinEditor);
  byId('skinModalBackdrop').addEventListener('click', (event) => {
    if (event.target === byId('skinModalBackdrop')) closeSkinEditor();
  });
  document.querySelectorAll<HTMLButtonElement>('[data-skin-variant]').forEach((button) => {
    button.addEventListener('click', () => {
      selectedSkinVariant = button.dataset.skinVariant as 'classic' | 'slim';
      document.querySelectorAll<HTMLButtonElement>('[data-skin-variant]').forEach((option) => {
        option.setAttribute('aria-pressed', String(option === button));
      });
      updateSkinEditorPreview();
    });
  });
  byId<HTMLInputElement>('skinNameInput').addEventListener('input', (event) => {
    const value = (event.target as HTMLInputElement).value.trim();
    if (editingSkin) byId('skinModalTitle').textContent = `Edit ${value || editingSkin.name}`;
  });
  byId('skinNameInput').addEventListener('keydown', (event) => { if (event.key === 'Enter') byId('chooseSkinFile').click(); });
  byId('chooseSkinFile').addEventListener('click', async () => {
    const button = byId<HTMLButtonElement>('chooseSkinFile');
    if (!editingSkin) return;
    const capeId = selectedCapeChoice === 'none'
      ? null
      : selectedCapeChoice === 'keep'
        ? skinCapeOptions.find((cape) => cape.active)?.id ?? editingSkin?.capeId ?? null
        : selectedCapeChoice.slice(5);
    button.disabled = true;
    try {
      const editedSkinId = editingSkin.id;
      const newName = byId<HTMLInputElement>('skinNameInput').value.trim();
      if (newName && newName !== editingSkin.name) await window.launcher.renameSkin(editedSkinId, newName);
      const skins = await window.launcher.updateSkin(editedSkinId, selectedSkinVariant, capeId);
      skinThumbCache.delete(editedSkinId);
      renderSkinLibrary(skins);
      const wasEditing = Boolean(editingSkin);
      closeSkinEditor();
      showToast(wasEditing ? 'Skin updated.' : `${selectedSkinVariant === 'slim' ? 'Slim' : 'Classic'} skin added to your library.`);
    } catch (error) {
      showToast(errorMessage(error));
    } finally {
      button.disabled = false;
    }
  });
  byId('applySkinButton').addEventListener('click', async () => {
    const selected = skinAssets.find((skin) => skin.selected);
    if (!selected) return;
    const button = byId<HTMLButtonElement>('applySkinButton');
    button.disabled = true;
    button.textContent = 'Uploading skin';
    try {
      const result = await window.launcher.applySkin(selected.id);
      renderSkinLibrary(result.skins);
      soulSkin(selected.name);
      await refreshBootstrap();
      playInterfaceSuccessSound();
      showToast('Skin applied to your Minecraft account.');
    } catch (error) {
      showToast(errorMessage(error));
    } finally {
      button.textContent = 'Apply to Minecraft';
      button.disabled = !bootstrap?.accounts.some((account) => account.selected);
    }
  });
  byId<HTMLInputElement>('memoryRange').addEventListener('input', (event) => {
    const value = Number((event.currentTarget as HTMLInputElement).value);
    renderMemory(value);
  });
  const saveMemory = async (memory: number) => {
    try {
      const settings = await window.launcher.saveSettings({ memory });
      if (bootstrap) bootstrap.settings = settings;
      renderMemory(settings.memory);
    } catch (error) {
      showToast(errorMessage(error));
      if (bootstrap) renderMemory(bootstrap.settings.memory);
    }
  };
  byId<HTMLInputElement>('memoryRange').addEventListener('change', (event) => void saveMemory(Number((event.currentTarget as HTMLInputElement).value)));
  // Any amount typed in: rounded to a quarter GB and kept between 2 GB and what this computer can give.
  const typedMemory = byId<HTMLInputElement>('memoryCustom');
  const takeTyped = () => {
    const raw = Number(typedMemory.value.replace(',', '.'));
    const top = bootstrap?.maxMemoryGb ?? 16;
    if (!Number.isFinite(raw) || typedMemory.value.trim() === '') { if (bootstrap) renderMemory(bootstrap.settings.memory); return; }
    const memory = Math.min(top, Math.max(2, Math.round(raw * 4) / 4));
    typedMemory.value = String(memory);
    if (memory !== bootstrap?.settings.memory) void saveMemory(memory);
    else renderMemory(memory);
  };
  typedMemory.addEventListener('change', takeTyped);
  typedMemory.addEventListener('keydown', (event) => { if (event.key === 'Enter') typedMemory.blur(); });
  const saveLaunchArgs = async () => {
    const input = byId<HTMLInputElement>('launchArgsInput');
    try {
      const settings = await window.launcher.saveSettings({ launchArgs: input.value });
      if (bootstrap) bootstrap.settings = settings;
      input.value = settings.launchArgs;
      showToast(settings.launchArgs ? 'Launch arguments saved. They are used from the next start.' : 'Launch arguments cleared.');
    } catch (error) {
      showToast(errorMessage(error));
    }
  };
  byId('saveLaunchArgs').addEventListener('click', () => { void saveLaunchArgs(); });
  byId<HTMLInputElement>('launchArgsInput').addEventListener('keydown', (event) => { if (event.key === 'Enter') void saveLaunchArgs(); });
  byId<HTMLInputElement>('showSkinUsername').addEventListener('change', async (event) => {
    const input = event.currentTarget as HTMLInputElement;
    try {
      const settings = await window.launcher.saveSettings({ showSkinUsername: input.checked });
      if (bootstrap) bootstrap.settings = settings;
      renderSkinPreview(skinAssets.find((skin) => skin.selected));
    } catch (error) {
      input.checked = bootstrap?.settings.showSkinUsername !== false;
      showToast(errorMessage(error));
    }
  });
  byId('chooseGameDirectory').addEventListener('click', async () => {
    try {
      const settings = await window.launcher.chooseGameDirectory();
      if (bootstrap) bootstrap.settings = settings;
      renderSettings(settings);
    } catch (error) {
      showToast(errorMessage(error));
    }
  });
  byId('chooseJava').addEventListener('click', async () => {
    try {
      const settings = await window.launcher.chooseJava();
      if (bootstrap) bootstrap.settings = settings;
      renderSettings(settings);
    } catch (error) {
      showToast(errorMessage(error));
    }
  });
  byId('openGameDirectory').addEventListener('click', () => void window.launcher.openGameDirectory());
  byId('plusOfferClose').addEventListener('click', closePlusOffer);
  byId('plusOfferLater').addEventListener('click', closePlusOffer);
  byId('plusOfferGet').addEventListener('click', async () => {
    try {
      await window.launcher.openCommunityBilling('checkout');
      closePlusOffer();
      // Look again after the payment in the browser.
      plusCheckedAt = 0;
      showToast('Finish the payment in your browser.');
    } catch (error) {
      showToast(errorMessage(error));
    }
  });
  byId('openLicenseFile').addEventListener('click', async () => {
    const text = byId('licenseText');
    try {
      if (!text.textContent) text.textContent = await window.launcher.readLicense();
      text.hidden = !text.hidden;
      byId('openLicenseFile').textContent = text.hidden ? 'View full license' : 'Hide license';
      if (!text.hidden) text.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    } catch (error) {
      showToast(errorMessage(error));
    }
  });
  document.addEventListener('click', (event) => {
    const target = event.target;
    if (!(target instanceof Element)) return;
    if (!target.closest('.profile-wrap')) {
      byId('profileMenu').classList.remove('open');
      byId('profileTrigger').setAttribute('aria-expanded', 'false');
    }
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      if (byId('unsavedInstanceBackdrop').classList.contains('open')) continueEditingInstance();
      else if (byId('instanceEditorBackdrop').classList.contains('open')) closeInstanceEditor();
      if (byId('deleteInstanceBackdrop').classList.contains('open')) closeDeleteInstance();
      closeScreenshotViewer();
      byId('modalBackdrop').classList.remove('open');
      closeVersionPicker();
      byId('profileMenu').classList.remove('open');
    }
  });
}

if (navigator.userAgent.includes('Electron/') && navigator.userAgent.includes('Windows')) {
  document.documentElement.classList.add('windows-titlebar');
}
initializeWallpaper();
initializeInterfaceSounds();
// Every colour field opens the launcher's own picker (color-picker.ts).
installColorPicker();
enableSmoothScrolling();
renderProfileName(byId('profileName').textContent || 'Player');
initializeIcons();
bindEvents();
// When the launcher cannot be seen on any screen (minimized, in the tray, or covered by the game or other windows)
// its endless animations stand still, so it takes no graphics time from the game. Seen on another screen, it keeps
// them even without focus.
let windowSeen = true;
const rest = () => document.body.classList.toggle('resting', !windowSeen || document.hidden);
document.addEventListener('visibilitychange', rest);
void window.launcher?.windowSeen().then((seen) => { windowSeen = seen; rest(); }).catch(() => undefined);
window.launcher?.onWindowSeen((seen) => { windowSeen = seen; rest(); });
rest();
  if (window.launcher) {
    window.launcher.onAuthProgress((message) => {
      byId('authProgress').removeAttribute('hidden');
      byId('authProgress').textContent = message;
      byId<HTMLButtonElement>('modalSignIn').textContent = message;
    });
    window.launcher.onProgress((message) => {
      byId('runtimeStatus').textContent = message;
      soulProgress(message);
      if (/^starting minecraft/i.test(message)) gameIsRunning = true;
    });
    window.launcher.onOpenScreenshot?.((id) => void openScreenshotFromGame(id).catch((error) => showToast(errorMessage(error))));
    window.setInterval(() => void pollScreenshotGallery(), 3000);
    checkAchievements();
    startUiPolish();
    startIsland(() => { const account = bootstrap?.accounts.find((entry) => entry.selected); return account?.minecraftName ?? account?.displayName; });
    startIslandSoul({
      name: () => { const account = bootstrap?.accounts.find((entry) => entry.selected); return account?.minecraftName ?? account?.displayName; },
      hours: () => (bootstrap?.instances ?? []).reduce((sum, instance) => sum + (instance.playtimeMs ?? 0), 0) / 3_600_000,
      gameRunning: () => gameIsRunning,
      onEgg: () => achieve('easterEgg'),
    });
    void startClipsUi({ toast: showToast, setPage, play: () => void launchGame(), achieve: () => achieve('clip') });
    setIslandActions({ setPage, play: () => void launchGame(), fixMods: islandFixMods });
    startMic();
    startSmartTools({ toast: showToast, instances: () => bootstrap?.instances ?? [] });
    const islandNameRow = byId('islandNameInput').closest<HTMLElement>('.setting-row');
    if (islandNameRow) renderSoulSettings(islandNameRow);
    startSettingsUi();
    startDevPanel({ toast: showToast, errorText: errorMessage, openShop: () => setPage('shop'), openCommunity: () => setPage('community') });
    startSocialExtras({ toast: showToast, errorText: errorMessage, achieve: (event) => achieve(event) });
    startNotifications({
      toast: showToast, errorText: errorMessage, join: (host) => void joinHostedWorld({ host }, hostTools()),
      sharePack: async () => {
        const instance = bootstrap?.instances.find((entry) => entry.selected) ?? bootstrap?.instances[0];
        if (!instance) throw new Error('Make an instance first.');
        const shared = await window.launcher.shareIcepackCode(instance.version, instance.loader, instance.id);
        return { code: shared.code, name: instance.name, version: instance.version, loader: instance.loader };
      },
      installPack: async (code, name) => {
        const made = await hostTools().install(code, name);
        showToast(made ? `${made.name} is ready in Instances.` : 'Installed.');
      },
    });
    startFriends({ toast: showToast, openCommunity: () => setPage('community'), join: (host) => void joinHostedWorld({ host }, hostTools()) });
    startEconomy({ toast: showToast, errorText: errorMessage, openShop: () => setPage('shop'), viewer: shopViewer });
    window.launcher.onGameExit((code) => {
      gameIsRunning = false;
      soulProgress('Ready');
      byId('runtimeStatus').textContent = 'Ready';
      window.setTimeout(checkAchievements, 4000);
      if (code !== 0 && code !== null) showToast(`Minecraft exited with code ${code}.`);
    });
    window.launcher.onGameAdvice((message) => void showMessage('Minecraft needs more memory', [message]));
    window.launcher.onGameCrash((notice) => void showCrash(notice));
    window.launcher.onBisectRound((round) => void askBisectRound(round, {
      toast: showToast,
      reload: async () => {
        if (selectedInstanceId === round.instanceId && currentInstanceSection === 'mods') await loadInstanceSection(round.version, 'mods');
      },
    }));
    window.launcher.onGameRecap((recap) => void tuneAfterSession(recap).catch(() => undefined));
    window.launcher.onGameRecap((recap) => showRecap(recap, {
      gallery: () => setPage('gallery'),
      worlds: (place) => {
        setPage('instances');
        void openInstanceDetails(place.version, 'worlds', place.loader, place.instanceId);
      },
      fps: (place) => {
        setPage('instances');
        void openInstanceDetails(place.version, 'fps', place.loader, place.instanceId);
      },
    }));
    window.launcher.onGameError((message) => {
      byId('runtimeStatus').textContent = 'Ready';
      showToast(errorMessage(message));
    });
    window.launcher.onPlaytime(({ version, loader, instanceId, elapsedMs }) => {
      if (!bootstrap) return;
      const instance = bootstrap.instances.find((entry) => entry.id === instanceId && entry.version === version && entry.loader === loader);
      if (instance) instance.playtimeMs = elapsedMs;
      document.querySelectorAll<HTMLElement>('.instance-card-data').forEach((card) => {
        if (card.dataset.instanceId === instanceId && card.dataset.instanceVersion === version && card.dataset.instanceLoader === loader) {
          const label = card.querySelector<HTMLElement>('.instance-playtime-value');
          if (label) label.textContent = formatPlaytime(elapsedMs);
        }
      });
    });
    void loadVersionArt();
    void refreshBootstrap().catch((error: unknown) => {
      byId('runtimeStatus').textContent = 'Launcher state unavailable';
      showToast(errorMessage(error));
    }).finally(hideBootScreen);
  } else {
    byId('runtimeStatus').textContent = 'Launcher bridge unavailable. Restart ICECORE from the desktop app.';
    hideBootScreen();
  }
renderAppearance(byId('appearanceSettings'), showToast);
startDock((page) => setPage(page as Parameters<typeof setPage>[0]));
startUpdateGate();
