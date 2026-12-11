// 키보드. e.code 를 써서 한글 입력 상태여도 똑같이 동작
const MAP = {
  ArrowLeft: "left", ArrowRight: "right", ArrowUp: "up", ArrowDown: "down",
  KeyA: "A", KeyS: "S", KeyZ: "Z", KeyX: "X", KeyD: "D", KeyC: "C", Space: "T",
  Escape: "esc", Enter: "enter", KeyM: "M",
};
const held = new Set();
let pressed = new Set();
const listeners = [];

addEventListener("keydown", (e) => {
  const k = MAP[e.code];
  if (!k) return;
  e.preventDefault();
  if (!e.repeat) { pressed.add(k); for (const f of listeners) f(k); }
  held.add(k);
});
addEventListener("keyup", (e) => { const k = MAP[e.code]; if (k) held.delete(k); });
addEventListener("blur", () => held.clear());

export const onKey = (f) => listeners.push(f);

// 한 프레임 동안 쓸 입력 (fighter 가 읽는 모양 — 컴퓨터 AI 도 같은 모양을 만든다)
export function readPlayer() {
  const p = pressed;
  pressed = new Set();
  return {
    left: held.has("left"), right: held.has("right"), up: held.has("up"), down: held.has("down"),
    pressed: { A: p.has("A"), S: p.has("S"), Z: p.has("Z"), X: p.has("X"), D: p.has("D"), C: p.has("C"), T: p.has("T"), up: p.has("up"), left: p.has("left"), right: p.has("right") },
  };
}
export function clearPressed() { pressed = new Set(); }
export const emptyInput = () => ({ left: false, right: false, up: false, down: false, pressed: {} });
