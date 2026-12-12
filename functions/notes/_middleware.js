/* =========================================================================
   /notes/ (기록 목록 · 글 · 그림) 은 비밀번호를 알아야 열린다. 2026-12-13 부터.

   - 비밀번호는 코드에 적지 않는다 (이 저장소는 공개다).
     Cloudflare 대시보드 → Workers & Pages → gangmini-branding → 설정 →
     변수 및 비밀(Variables and Secrets) 의 비밀(Secret) NOTES_PASSWORD 에만 있다.
     바꾸면 새 배포가 있어야 먹는다 (빈 커밋을 push 하거나 대시보드에서 다시 배포).
   - NOTES_PASSWORD 가 없으면 예전처럼 그냥 열린다.
   - 브라우저 기본 로그인 창(Basic 인증)을 쓴다. 사용자 이름 칸은 아무거나 넣어도 되고
     비밀번호만 본다. 한 번 맞으면 브라우저를 닫을 때까지 다시 안 묻는다.
   - /learn/ 등 다른 주소는 이 파일과 상관없다 (functions/notes/ 아래만).
   ========================================================================= */

export async function onRequest({ request, env, next }) {
  const secret = env.NOTES_PASSWORD;
  if (!secret) return next();
  // /learn/ 글들도 이 스타일 파일을 같이 쓴다 — 글 내용이 없으니 잠그지 않는다
  if (new URL(request.url).pathname === "/notes/note.css") return next();

  const auth = request.headers.get("Authorization") || "";
  if (auth.startsWith("Basic ")) {
    let decoded = "";
    try {
      // 한글 비밀번호도 되게 UTF-8 로 푼다
      const bin = atob(auth.slice(6).trim());
      decoded = new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
    } catch (e) { decoded = ""; }
    const given = decoded.slice(decoded.indexOf(":") + 1);
    if (await sameText(given, secret)) {
      const res = await next();
      const out = new Response(res.body, res);
      out.headers.set("Cache-Control", "private, no-store");
      out.headers.set("X-Robots-Tag", "noindex, nofollow");
      return out;
    }
  }

  return new Response("기록은 비밀번호가 있어야 볼 수 있어요.", {
    status: 401,
    headers: {
      "WWW-Authenticate": 'Basic realm="gangmin notes", charset="UTF-8"',
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Robots-Tag": "noindex, nofollow",
    },
  });
}

// 글자 길이 · 내용에 따라 걸리는 시간이 달라지지 않게 해시를 비교한다
async function sameText(a, b) {
  const enc = new TextEncoder();
  const [x, y] = await Promise.all([a, b].map((s) => crypto.subtle.digest("SHA-256", enc.encode(s))));
  const u = new Uint8Array(x), v = new Uint8Array(y);
  let diff = 0;
  for (let i = 0; i < u.length; i++) diff |= u[i] ^ v[i];
  return diff === 0;
}
