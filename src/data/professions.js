// Creative professions. "keys" are the items that make a studio feel right for that job.
export const PROFESSIONS = [
  { id: 'yt', name: 'YouTuber', emoji: '🎬', color: '#ff5e5b', desc: 'Film, edit and grow your channel', screen: 'video', neon: 'ON AIR',
    keys: ['ringlight', 'camera_tripod', 'mic_desk', 'softbox', 'greenscreen', 'monitor', 'neon', 'allinone'], ideas: ['🎬', '💡', '📹', '✨', '🎞️'], starterKey: 'ringlight' },
  { id: 'dev', name: 'Software Engineer', emoji: '💻', color: '#4cc9f0', desc: 'Code apps, games and big ideas', screen: 'code', neon: 'CODE',
    keys: ['monitor_dual', 'laptop', 'keyboard', 'server', 'whiteboard', 'desk_stand', 'mug', 'monitor'], ideas: ['💡', '🐛', '⚙️', '🚀', '🧩'], starterKey: 'laptop' },
  { id: 'arch', name: 'Architect', emoji: '📐', color: '#ffb703', desc: 'Design buildings and spaces', screen: 'cad', neon: 'BUILD',
    keys: ['drafting', 'arch_model', 'allinone', 'printer3d', 'desk_l', 'moodboard', 'lamp_desk', 'printer'], ideas: ['📐', '🏛️', '💡', '✏️', '🏗️'], starterKey: 'drafting' },
  { id: 'sci', name: 'Researcher', emoji: '🔬', color: '#06d6a0', desc: 'Explore, test and discover', screen: 'chart', neon: 'EUREKA',
    keys: ['microscope', 'flasks', 'bookshelf', 'whiteboard', 'laptop', 'globe', 'telescope', 'books'], ideas: ['🔬', '🧪', '💡', '📊', '🧬'], starterKey: 'flasks' },
  { id: 'music', name: 'Music Producer', emoji: '🎹', color: '#c77dff', desc: 'Make beats, songs and sounds', screen: 'wave', neon: 'BEATS',
    keys: ['synth', 'speakers', 'mixer', 'mic_stand', 'guitar', 'acoustic', 'headphones', 'drums'], ideas: ['🎵', '🎶', '🥁', '🎸', '💡'], starterKey: 'headphones' },
  { id: 'art', name: 'Artist', emoji: '🎨', color: '#ff70a6', desc: 'Paint, draw and dream in color', screen: 'paint', neon: 'DREAM',
    keys: ['easel', 'paint_set', 'tablet', 'frame', 'lamp_floor', 'moodboard', 'drafting', 'poster'], ideas: ['🎨', '🖌️', '💡', '🌈', '✨'], starterKey: 'easel' },
  { id: 'write', name: 'Writer', emoji: '✍️', color: '#e9c46a', desc: 'Tell stories that stick', screen: 'doc', neon: 'WRITE',
    keys: ['typewriter', 'bookshelf', 'books', 'armchair', 'lamp_desk', 'coffee', 'laptop', 'mug'], ideas: ['✍️', '📖', '💡', '☕', '💭'], starterKey: 'books' },
  { id: 'pod', name: 'Podcaster', emoji: '🎙️', color: '#ef476f', desc: 'Talk, interview, inspire', screen: 'wave', neon: 'ON AIR',
    keys: ['mic_desk', 'mic_stand', 'mixer', 'acoustic', 'headphones', 'neon', 'laptop', 'clock'], ideas: ['🎙️', '💬', '💡', '🎧', '⭐'], starterKey: 'mic_desk' },
  { id: 'photo', name: 'Photographer', emoji: '📷', color: '#118ab2', desc: 'Capture moments and light', screen: 'photo', neon: 'SMILE',
    keys: ['camera_tripod', 'softbox', 'camera_desk', 'allinone', 'frame', 'ringlight', 'printer', 'greenscreen'], ideas: ['📷', '🌅', '💡', '🖼️', '✨'], starterKey: 'camera_desk' },
  { id: 'game', name: 'Game Developer', emoji: '🎮', color: '#7b2cbf', desc: 'Build worlds people play', screen: 'game', neon: 'PLAY',
    keys: ['monitor_dual', 'pc_tower', 'console', 'vr', 'tv', 'chair_gaming', 'tablet', 'whiteboard'], ideas: ['🎮', '👾', '💡', '🕹️', '⭐'], starterKey: 'console' },
  { id: 'fashion', name: 'Fashion Designer', emoji: '👗', color: '#f15bb5', desc: 'Sketch, sew and style', screen: 'paint', neon: 'STYLE',
    keys: ['mannequin', 'sewing', 'clothes_rack', 'moodboard', 'rug_round', 'lamp_floor', 'tablet', 'frame'], ideas: ['👗', '🧵', '💡', '✂️', '✨'], starterKey: 'sewing' },
  { id: 'stream', name: 'Streamer', emoji: '🕹️', color: '#00bbf9', desc: 'Go live and hang with your crowd', screen: 'game', neon: 'LIVE',
    keys: ['pc_tower', 'chair_gaming', 'monitor_dual', 'mic_desk', 'ringlight', 'led_strip', 'neon', 'headphones'], ideas: ['🕹️', '💜', '💡', '🔥', '🎉'], starterKey: 'mic_desk' },
];

export const PROF = Object.fromEntries(PROFESSIONS.map((p) => [p.id, p]));

export function isGoodFor(def, profId) {
  const p = PROF[profId];
  return !!p && (p.keys.includes(def.id) || def.tags.includes(profId));
}

export const ROOM_SIZES = [
  { id: 'cozy', name: 'Cozy Corner', emoji: '🏠', w: 3.5, d: 3.5, h: 2.7, desc: 'Small & snug' },
  { id: 'bedroom', name: 'Bedroom Studio', emoji: '🛏️', w: 4.5, d: 4, h: 2.8, desc: 'Just right' },
  { id: 'pro', name: 'Pro Studio', emoji: '🏢', w: 6, d: 5, h: 3, desc: 'Room to grow' },
  { id: 'loft', name: 'Big Loft', emoji: '🏭', w: 8, d: 7, h: 3.4, desc: 'Dream big' },
];

export const THEMES = [
  { id: 'scandi', name: 'Bright & Airy', wall: '#f3efe7', wallStyle: 'paint', floor: 'oak' },
  { id: 'industrial', name: 'Industrial', wall: '#d9a38f', wallStyle: 'brick', floor: 'concrete' },
  { id: 'night', name: 'Neon Night', wall: '#2c2f5a', wallStyle: 'paint', floor: 'carpet' },
  { id: 'warm', name: 'Warm & Cozy', wall: '#e9c9a8', wallStyle: 'panels', floor: 'walnut' },
  { id: 'pastel', name: 'Pastel Dream', wall: '#ffd6e0', wallStyle: 'stripes', floor: 'tiles' },
  { id: 'jungle', name: 'Green Calm', wall: '#a7c4a0', wallStyle: 'paint', floor: 'herring' },
];

export const WALL_COLORS = ['#f3efe7', '#ffffff', '#e9c9a8', '#d9a38f', '#ffd6e0', '#cdb4db', '#a7c4a0', '#a8dadc', '#8ecae6', '#2c2f5a', '#3d405b', '#264653', '#f6bd60', '#ff8fab', '#1d1d24', '#b5838d'];

// Line-icon names per profession (see src/ui/icons.js)
export const PROF_ICON = { yt: 'video', dev: 'code', arch: 'ruler', sci: 'microscope', music: 'music', art: 'palette', write: 'pen', pod: 'mic', photo: 'camera', game: 'gamepad', fashion: 'shirt', stream: 'radio' };
PROFESSIONS.forEach((p) => (p.icon = PROF_ICON[p.id]));
// Muted, professional accent per profession
const MUTED = { yt: '#e5534b', dev: '#539bf5', arch: '#c69026', sci: '#57ab5a', music: '#b083f0', art: '#dc6d9a', write: '#c4a35a', pod: '#e0823d', photo: '#4fa3c7', game: '#8a7cf0', fashion: '#d66fb2', stream: '#3fb6c6' };
PROFESSIONS.forEach((p) => (p.color = MUTED[p.id]));
