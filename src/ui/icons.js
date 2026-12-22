// Line icons from Lucide (ISC license), rendered as inline SVG strings.
import {
  MousePointer2, RotateCw, RotateCcw, Copy, Trash, Undo2, Focus, Sun, Moon, Camera, Rotate3d, Box, Layers,
  SlidersHorizontal, ListTree, Target, Gift, Users, Globe, Share2, Settings, Search, Sofa, Monitor, Palette, Lamp,
  Sprout, Image, Zap, Video, Code, Ruler, Microscope, KeyboardMusic, PenTool, Mic, Gamepad2, Shirt, Radio, Coins,
  Star, Heart, Trophy, X, Check, Plus, ChevronDown, ChevronRight, Lock, Eye, Download, Link, LogOut, Send, FolderOpen,
  LayoutGrid, House, CircleQuestionMark, Info, Flame, Award, Compass, Move, Lightbulb, Bell, Smartphone, Tv, Moon as Sleep,
  Cat, Handshake, Map, Grid3x3, ArrowUpFromLine, Square, Volume2, Music2, Gauge, Wallet, ThumbsUp, Laugh, PartyPopper,
  Shuffle, Play, Hand, Brush, BookOpen, Package, Crown, Waves, Rocket, Paintbrush, Sparkles, Armchair, Leaf,
} from 'lucide';

const ICONS = {
  select: MousePointer2, rotR: RotateCw, rotL: RotateCcw, copy: Copy, trash: Trash, undo: Undo2, frame: Focus, sun: Sun, moon: Moon,
  camera: Camera, orbit: Rotate3d, box: Box, layers: Layers, sliders: SlidersHorizontal, tree: ListTree, target: Target, gift: Gift,
  users: Users, globe: Globe, share: Share2, settings: Settings, search: Search, sofa: Sofa, monitor: Monitor, palette: Palette,
  lamp: Lamp, sprout: Sprout, image: Image, zap: Zap, video: Video, code: Code, ruler: Ruler, microscope: Microscope,
  music: KeyboardMusic, pen: PenTool, mic: Mic, gamepad: Gamepad2, shirt: Shirt, radio: Radio, coins: Coins, star: Star,
  heart: Heart, trophy: Trophy, x: X, check: Check, plus: Plus, down: ChevronDown, right: ChevronRight, lock: Lock, eye: Eye,
  download: Download, link: Link, logout: LogOut, send: Send, folder: FolderOpen, grid: LayoutGrid, house: House,
  help: CircleQuestionMark, info: Info, flame: Flame, award: Award, compass: Compass, move: Move, bulb: Lightbulb, bell: Bell,
  phone: Smartphone, tv: Tv, sleep: Sleep, cat: Cat, handshake: Handshake, map: Map, grid3: Grid3x3, top: ArrowUpFromLine,
  square: Square, sound: Volume2, music2: Music2, gauge: Gauge, wallet: Wallet, thumbs: ThumbsUp, laugh: Laugh, party: PartyPopper,
  shuffle: Shuffle, play: Play, hand: Hand, brush: Brush, book: BookOpen, package: Package, crown: Crown, waves: Waves,
  rocket: Rocket, paint: Paintbrush, sparkles: Sparkles, armchair: Armchair, leaf: Leaf,
};

const attrs = (o) => Object.entries(o).map(([k, v]) => `${k}="${v}"`).join(' ');

export function ic(name, size = 16, cls = '') {
  const node = ICONS[name] || ICONS.square;
  const inner = node.map(([tag, a]) => `<${tag} ${attrs(a)}/>`).join('');
  return `<svg class="ic ${cls}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${inner}</svg>`;
}
