// Showcase studios in the Community Gallery (hand-made examples to visit and remix).
const P = Math.PI;
const mk = (id, name, owner, avatar, profession, room, items) => ({
  id, name, owner, avatar, profession, room, showcase: true,
  items: items.map(([iid, x, y, z, rot = 0, wall, c], i) => ({ uid: `${id}_${i}`, id: iid, x, y, z, rot, ...(wall ? { wall } : {}), ...(c != null ? { c } : {}) })),
});

export const GALLERY = [
  mk('g_yt', "Maya's Video Lab", 'Maya', '🦊', 'yt', { w: 5, d: 4.5, h: 2.9, wall: '#ffd6e0', wallStyle: 'stripes', floor: 'oak' }, [
    ['rug_round', 1.2, 0, -0.9], ['desk_l', -1.65, 0, -1.5, 0, 0, 0xffffff], ['allinone', -1.6, 0.76, -1.85], ['mic_desk', -2.15, 0.76, -1.6],
    ['chair_office', -1.4, 0, -1.0, 0, 0, 0xff8fab], ['greenscreen', 1.2, 0, -2.05], ['stool', 1.2, 0, -1.2], ['camera_tripod', 1.2, 0, 0.7, P],
    ['ringlight', 0.35, 0, 0.3, P * 0.85], ['softbox', 2.05, 0, 0.15, P * 1.15], ['neon', -2.5, 1.9, -0.2, P / 2, 'left', 0xff4fd8],
    ['poster', -0.3, 1.6, -2.25, 0, 'back', 0xffd166], ['monstera', 2.15, 0, 1.8], ['window', 2.5, 1.5, -0.9, -P / 2, 'right'],
    ['beanbag', -1.6, 0, 1.4, 0, 0, 0xffafcc], ['lamp_floor', -2.2, 0, 1.9], ['cat', -0.6, 0, 1.0],
  ]),
  mk('g_dev', "Leo's Code Cave", 'Leo', '🐼', 'dev', { w: 5, d: 4.5, h: 2.9, wall: '#2c2f5a', wallStyle: 'paint', floor: 'carpet' }, [
    ['rug_rect', 0.3, 0, 0.7, 0, 0, 0x3a3f5c], ['desk_stand', 0, 0, -1.85], ['monitor_dual', 0, 1.04, -1.98], ['keyboard', 0, 1.04, -1.65],
    ['mug', 0.55, 1.04, -1.68, 0, 0, 0x48cae4], ['chair_gaming', 0, 0, -1.05, 0, 0, 0x3a3f5c], ['server', 2.05, 0, -1.8],
    ['whiteboard', -2.15, 0, -0.1, P / 2], ['bookshelf', -1.85, 0, -2.05], ['led_strip', 0, 2.4, -2.25, 0, 'back', 0x00f5d4],
    ['neon', 2.5, 1.9, 0.5, -P / 2, 'right', 0x48cae4], ['sofa', 0.4, 0, 1.75, 0, 0, 0x457b9d], ['coffee_table', 0.4, 0, 0.75],
    ['lamp_lava', 0.7, 0.41, 0.75], ['tree', -2.0, 0, 1.75], ['cat', 1.2, 0, 0.1, 0, 0, 0x2b2d33], ['plant_hanging', -2.5, 1.9, 1.2, P / 2, 'left'],
  ]),
  mk('g_arch', "Sofia's Design Atelier", 'Sofia', '🦉', 'arch', { w: 5, d: 4.5, h: 3, wall: '#f3efe7', wallStyle: 'paint', floor: 'herring' }, [
    ['rug_round', 0, 0, 0.5, 0, 0, 0x90be6d], ['drafting', -1.5, 0, -1.65], ['stool', -1.5, 0, -0.95], ['desk_l', 1.65, 0, -1.5, 0, 0, 0xc49a6c],
    ['allinone', 1.75, 0.76, -1.88], ['arch_model', 1.1, 0.76, -1.8], ['lamp_desk', 2.25, 0.76, -1.7, -0.5], ['chair_office', 1.5, 0, -0.95, 0, 0, 0x2b2d33],
    ['cabinet', 0, 0, -2.0], ['printer3d', 0, 0.66, -2.0], ['moodboard', -1.5, 1.95, -2.25, 0, 'back'], ['frame', -2.5, 1.6, 0.2, P / 2, 'left'],
    ['window', 2.5, 1.5, 0.6, -P / 2, 'right'], ['armchair', -1.55, 0, 1.3, 0.6, 0, 0x90be6d], ['monstera', -2.1, 0, 1.9],
    ['side_table', -0.75, 0, 1.6], ['mug', -0.75, 0.57, 1.6], ['plant_pot', 2.2, 0, 1.9], ['lamp_floor', -2.2, 0, 0.6],
  ]),
  mk('g_music', "Kai's Beat Room", 'Kai', '🐸', 'music', { w: 5, d: 4.5, h: 2.9, wall: '#264653', wallStyle: 'panels', floor: 'walnut' }, [
    ['rug_rect', 0, 0, 0.3, 0, 0, 0xe76f51], ['desk_basic', 0, 0, -1.9, 0, 0, 0x2b2d33], ['speakers', 0, 0.76, -2.06], ['mixer', 0, 0.76, -1.72],
    ['headphones', 0.5, 0.76, -1.62], ['chair_office', 0, 0, -1.2], ['synth', -1.55, 0, -1.9], ['mic_stand', 1.3, 0, -0.1, -0.6],
    ['guitar', 2.1, 0, -1.85], ['drums', 1.55, 0, 1.4], ['acoustic', 0, 1.95, -2.25, 0, 'back', 0xe76f51], ['acoustic', -2.5, 1.6, 0.5, P / 2, 'left'],
    ['cabinet', -2.1, 0, 0.9, P / 2], ['vinyl', -2.1, 0.66, 0.9, P / 2], ['neon', 2.5, 2.0, 0.0, -P / 2, 'right', 0xffd166],
    ['beanbag', -1.0, 0, 1.6, 0, 0, 0xffd166], ['lamp_floor', -2.15, 0, -0.5], ['plant_pot', 2.2, 0, 0.6],
  ]),
];
