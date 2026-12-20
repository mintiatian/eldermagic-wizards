// 3D モデルの表示とポーズの切り替え。動きは 5 つを全キャラで共有し、骨の回転だけを名前で写す（骨の長さはキャラのまま）
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";

const POSES = [["Idle", "立つ"], ["Attack_01", "魔法を撃つ"], ["Jog_Loop_F", "走る"], ["Jump_Begin_01", "跳ぶ"], ["Hurt_Light_F", "ひるむ"]];
const $ = id => document.getElementById(id);
const canvas = $("stage"), statusEl = $("stageStatus"), slider = $("poseTime"), playBtn = $("posePlay"), poseBox = $("poseButtons");
const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(30, 1, 0.05, 100);
const controls = new OrbitControls(camera, canvas);
controls.enablePan = false; controls.enableDamping = true;
scene.add(new THREE.HemisphereLight(0xffffff, 0x3a4050, 2.2));
const sun = new THREE.DirectionalLight(0xffffff, 2.4); sun.position.set(2, 4, 3); scene.add(sun);
const rim = new THREE.DirectionalLight(0x9fc0ff, 1.2); rim.position.set(-3, 2, -3); scene.add(rim);
const floor = new THREE.Mesh(new THREE.CircleGeometry(0.75, 48), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.28 }));
floor.rotation.x = -Math.PI / 2; scene.add(floor);

const loader = new GLTFLoader();
const texLoader = new THREE.TextureLoader();
// モデルは { gltf: 本体の JSON, bin: base64 の中身 } の JSON で置いてある。ここで GLB に組み立てて読む
async function loadModelFile(url) {
  const r = await fetch(url); if (!r.ok) throw new Error(url + " " + r.status);
  const d = await r.json(), raw = atob(d.bin), enc = new TextEncoder();
  let js = enc.encode(JSON.stringify(d.gltf));
  const jl = Math.ceil(js.length / 4) * 4, bl = Math.ceil(raw.length / 4) * 4;
  const out = new Uint8Array(12 + 8 + jl + 8 + bl), dv = new DataView(out.buffer);
  dv.setUint32(0, 0x46546C67, true); dv.setUint32(4, 2, true); dv.setUint32(8, out.length, true);
  dv.setUint32(12, jl, true); dv.setUint32(16, 0x4E4F534A, true); out.fill(0x20, 20, 20 + jl); out.set(js, 20);
  dv.setUint32(20 + jl, bl, true); dv.setUint32(24 + jl, 0x004E4942, true);
  const o = 28 + jl; for (let i = 0; i < raw.length; i++) out[o + i] = raw.charCodeAt(i);
  return await loader.parseAsync(out.buffer, "");
}
const anims = {};          // 名前 → { clip, pelvisRest }
let loadedId = null, model = null, mixer = null, action = null, playing = !reduce, wantId = null, poseKey = "Idle", clips = {};

function resize() {
  const w = canvas.clientWidth, h = canvas.clientHeight;
  if (!w || !h) return;
  if (canvas.width !== Math.round(w * renderer.getPixelRatio()) || canvas.height !== Math.round(h * renderer.getPixelRatio())) {
    renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
  }
}
async function loadAnims() {
  await Promise.all(POSES.map(async ([key]) => {
    const g = await loadModelFile("anim/" + key + ".model.json");
    const pelvis = g.scene.getObjectByName("pelvis");
    anims[key] = { clip: g.animations[0], pelvisRest: pelvis ? pelvis.position.clone() : null };
  }));
}
// 動きをこのキャラの骨へ写す: 回転だけを骨の名前で当て、腰の高さだけは体の大きさの比で当てる
function retarget(src, bones) {
  const tracks = [];
  for (const t of src.clip.tracks) {
    const dot = t.name.lastIndexOf("."), node = t.name.slice(0, dot), prop = t.name.slice(dot + 1);
    if (node.startsWith("root")) continue;
    const bone = bones[node];
    if (!bone) continue;
    if (prop === "quaternion") { const c = t.clone(); c.name = bone.uuid + ".quaternion"; tracks.push(c); }
    else if (prop === "position" && node === "pelvis" && src.pelvisRest) {
      const rest = bone.userData.rest, k = rest.length() / src.pelvisRest.length(), v = Float32Array.from(t.values);
      for (let i = 0; i < v.length; i += 3) {
        v[i] = rest.x + (v[i] - src.pelvisRest.x) * k; v[i + 1] = rest.y + (v[i + 1] - src.pelvisRest.y) * k; v[i + 2] = rest.z + (v[i + 2] - src.pelvisRest.z) * k;
      }
      tracks.push(new THREE.VectorKeyframeTrack(bone.uuid + ".position", t.times, v));
    }
  }
  return new THREE.AnimationClip(src.clip.name, src.clip.duration, tracks);
}
function setPose(key) {
  poseKey = key;
  for (const b of poseBox.children) b.setAttribute("aria-pressed", b.dataset.key === key ? "true" : "false");
  if (!mixer || !clips[key]) return;
  if (action) action.stop();
  action = mixer.clipAction(clips[key]); action.play();
  mixer.setTime(0); slider.value = 0;
}
function setPlaying(p) { playing = p; playBtn.textContent = p ? "止める" : "動かす"; }

async function show(id) {
  if (id === loadedId && wantId === id) return;
  wantId = id; statusEl.textContent = "3D モデルを読み込んでいます"; statusEl.hidden = false;
  try {
    if (!Object.keys(anims).length) await loadAnims();
    const [g, tex] = await Promise.all([loadModelFile("model/" + id + ".model.json"), texLoader.loadAsync("tex/" + id + ".jpg")]);
    tex.flipY = false; tex.colorSpace = THREE.SRGBColorSpace;
    g.scene.traverse(o => { if (o.isMesh) [].concat(o.material).forEach(m => { m.map = tex; m.needsUpdate = true; }); });
    if (wantId !== id) return;
    if (model) { scene.remove(model); model.traverse(o => { if (o.isMesh) { o.geometry.dispose(); [].concat(o.material).forEach(m => { m.map?.dispose(); m.dispose(); }); } }); }
    model = g.scene; scene.add(model); loadedId = id;
    const bones = {};
    model.traverse(o => { if (o.isSkinnedMesh) { o.frustumCulled = false; for (const b of o.skeleton.bones) { bones[b.name] = b; b.userData.rest = b.position.clone(); } } });
    model.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(model), size = box.getSize(new THREE.Vector3()), mid = box.getCenter(new THREE.Vector3());
    model.position.x -= mid.x; model.position.z -= mid.z; model.position.y -= box.min.y;
    const h = size.y; floor.scale.setScalar(h * 0.6);
    controls.target.set(0, h * 0.52, 0);
    camera.position.set(h * 0.7, h * 0.6, h * 2.5);
    controls.minDistance = h * 1.2; controls.maxDistance = h * 6; controls.update();
    mixer = new THREE.AnimationMixer(model); action = null; clips = {};
    for (const [key] of POSES) clips[key] = retarget(anims[key], bones);
    setPose(poseKey);
    statusEl.hidden = true;
  } catch (e) {
    if (wantId === id) statusEl.textContent = "3D モデルを読み込めませんでした。ページを開き直してください。";
    console.error(e); if (wantId === id) statusEl.textContent += "（" + String(e.message || e).slice(0, 80) + "）";
  }
}

for (const [key, label] of POSES) {
  const b = document.createElement("button"); b.type = "button"; b.textContent = label; b.dataset.key = key; b.setAttribute("aria-pressed", "false");
  b.onclick = () => setPose(key); poseBox.append(b);
}
playBtn.onclick = () => setPlaying(!playing);
slider.oninput = () => { setPlaying(false); if (mixer && action) mixer.setTime(slider.value * action.getClip().duration * 0.999); };
setPlaying(playing);

const clock = new THREE.Clock();
function frame() {
  requestAnimationFrame(frame);
  resize();
  const dt = clock.getDelta();
  if (mixer && action && playing) { mixer.update(dt); const d = action.getClip().duration; slider.value = d ? (action.time % d) / d : 0; }
  controls.update(); renderer.render(scene, camera);
}
frame();
window.showModel = show;
if (window.currentCharId) show(window.currentCharId);
