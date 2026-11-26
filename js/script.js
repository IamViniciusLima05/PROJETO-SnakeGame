/* SnakeGame — passo fixo no tempo, fila de direções, frutas bônus e recordes por dificuldade */

const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
const banco = {
  ler(k, padrao) { try { const v = JSON.parse(localStorage.getItem(k)); return v ?? padrao; } catch { return padrao; } },
  salvar(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* sem storage */ } }
};

const N = 20, CEL = 24; // grade 20×20
const cv = $('#tela'), ctx = cv.getContext('2d');
const DIRS = { cima: [0, -1], baixo: [0, 1], esq: [-1, 0], dir: [1, 0] };
const DIFS = { facil: { atravessa: true, base: 160, obst: 0 }, normal: { atravessa: false, base: 135, obst: 0 }, dificil: { atravessa: false, base: 115, obst: 10 } };
const COR = { fundo: '#9bbc0f', escuro: '#0f380f', medio: '#306230', claro: '#8bac0f' };
let recordes = banco.ler('sg_recordes', { facil: 0, normal: 0, dificil: 0 });
let j = null, raf = null, ultimo = 0, acum = 0;

function novoJogo() {
  const dif = document.querySelector('[name=dif]:checked').value;
  banco.salvar('sg_dif', dif);
  j = { dif, cfg: DIFS[dif], cobra: [[8, 10], [7, 10], [6, 10]], dir: 'dir', fila: [], fruta: null, bonus: null, obst: [], pontos: 0, comidas: 0, nivel: 1, estado: 'jogando', cresce: 0 };
  // obstáculos longe do começo
  while (j.obst.length < j.cfg.obst) { const p = [rnd(N), rnd(N)]; if (Math.abs(p[1] - 10) > 2 && !ocupado(p)) j.obst.push(p); }
  novaFruta(); $('#overlay').hidden = true; atualizarHud(); $('#recorde').textContent = recordes[dif];
  ultimo = performance.now(); acum = 0; cancelAnimationFrame(raf); raf = requestAnimationFrame(loop);
}
const rnd = (n) => Math.floor(Math.random() * n);
const igual = (a, b) => a[0] === b[0] && a[1] === b[1];
const ocupado = (p) => j.cobra.some((c) => igual(c, p)) || j.obst.some((o) => igual(o, p)) || (j.fruta && igual(j.fruta, p));
function novaFruta() { let p; do p = [rnd(N), rnd(N)]; while (ocupado(p)); j.fruta = p; }
const velocidade = () => Math.max(55, j.cfg.base - (j.nivel - 1) * 10); // ms por passo

/* ---------- Lógica ---------- */
function passo() {
  if (j.fila.length) j.dir = j.fila.shift();
  const [dx, dy] = DIRS[j.dir], cab = j.cobra[0];
  let nova = [cab[0] + dx, cab[1] + dy];
  if (j.cfg.atravessa) nova = [(nova[0] + N) % N, (nova[1] + N) % N];
  else if (nova[0] < 0 || nova[0] >= N || nova[1] < 0 || nova[1] >= N) return fim('Bateu na parede!');
  // a ponta do rabo sai neste passo, então pode encostar nela
  const corpo = j.cresce ? j.cobra : j.cobra.slice(0, -1);
  if (corpo.some((c) => igual(c, nova))) return fim('Mordeu o próprio rabo!');
  if (j.obst.some((o) => igual(o, nova))) return fim('Bateu num obstáculo!');
  j.cobra.unshift(nova);
  if (j.cresce) j.cresce--; else j.cobra.pop();
  if (igual(nova, j.fruta)) {
    j.pontos += 10 * j.nivel; j.comidas++; j.cresce += 1; vibrar(15);
    if (j.comidas % 5 === 0) { j.nivel++; }
    if (j.comidas % 4 === 0 && !j.bonus) { let p; do p = [rnd(N), rnd(N)]; while (ocupado(p)); j.bonus = { p, ate: performance.now() + 6000 }; }
    novaFruta(); atualizarHud();
  }
  if (j.bonus && igual(nova, j.bonus.p)) { j.pontos += 50 * j.nivel; j.cresce += 2; j.bonus = null; vibrar(40); atualizarHud(); }
  if (j.bonus && performance.now() > j.bonus.ate) j.bonus = null;
}
function fim(msg) {
  j.estado = 'fim'; vibrar([60, 40, 60]);
  const recorde = j.pontos > recordes[j.dif];
  if (recorde) { recordes[j.dif] = j.pontos; banco.salvar('sg_recordes', recordes); }
  desenhar();
  setTimeout(() => {
    $('#ov-titulo').textContent = recorde && j.pontos ? 'NOVO RECORDE!' : 'FIM DE JOGO';
    $('#ov-texto').textContent = `${msg} Você fez ${j.pontos} pontos (tamanho ${j.cobra.length}).`;
    $('#jogar').textContent = '↻ Jogar de novo';
    $('#overlay').hidden = false; $('#jogar').focus(); atualizarHud(); desenharRecordes();
  }, 450);
}
function loop(t) {
  raf = requestAnimationFrame(loop);
  if (!j || j.estado !== 'jogando') { desenhar(); return; }
  acum += Math.min(250, t - ultimo); ultimo = t;
  while (acum >= velocidade() && j.estado === 'jogando') { passo(); acum -= velocidade(); }
  desenhar();
}

/* ---------- Desenho ---------- */
function desenhar() {
  ctx.fillStyle = COR.fundo; ctx.fillRect(0, 0, cv.width, cv.height);
  ctx.fillStyle = COR.claro;
  for (let x = 0; x < N; x++) for (let y = 0; y < N; y++) if ((x + y) % 2) ctx.fillRect(x * CEL, y * CEL, CEL, CEL);
  if (!j) return;
  if (!j.cfg.atravessa) { ctx.strokeStyle = COR.escuro; ctx.lineWidth = 4; ctx.strokeRect(2, 2, cv.width - 4, cv.height - 4); }
  ctx.fillStyle = COR.medio; j.obst.forEach(([x, y]) => { ctx.fillRect(x * CEL + 2, y * CEL + 2, CEL - 4, CEL - 4); ctx.fillStyle = COR.escuro; ctx.fillRect(x * CEL + 6, y * CEL + 6, CEL - 12, CEL - 12); ctx.fillStyle = COR.medio; });
  // fruta pulsando
  const pulso = 1 + Math.sin(performance.now() / 150) * 0.12;
  const [fx, fy] = j.fruta; ctx.fillStyle = COR.escuro;
  ctx.beginPath(); ctx.arc(fx * CEL + CEL / 2, fy * CEL + CEL / 2 + 1, (CEL / 2 - 4) * pulso, 0, Math.PI * 2); ctx.fill();
  ctx.fillRect(fx * CEL + CEL / 2 - 1, fy * CEL + 2, 3, 6);
  if (j.bonus) {
    const resta = (j.bonus.ate - performance.now()) / 6000, [bx, by] = j.bonus.p;
    if (resta > 0.3 || Math.floor(performance.now() / 120) % 2) { ctx.font = `${CEL - 2}px sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('⭐', bx * CEL + CEL / 2, by * CEL + CEL / 2 + 1); }
  }
  j.cobra.forEach(([x, y], i) => {
    ctx.fillStyle = i === 0 ? COR.escuro : i % 2 ? COR.medio : COR.escuro;
    const m = i === 0 ? 1 : 2;
    ctx.beginPath(); ctx.roundRect(x * CEL + m, y * CEL + m, CEL - m * 2, CEL - m * 2, i === 0 ? 7 : 4); ctx.fill();
  });
  // olhos
  const [hx, hy] = j.cobra[0], [dx, dy] = DIRS[j.dir]; ctx.fillStyle = COR.fundo;
  [[-1, 1]].flat().forEach((s) => { const ex = hx * CEL + CEL / 2 + dx * 5 + dy * 5 * s, ey = hy * CEL + CEL / 2 + dy * 5 + dx * 5 * s; ctx.fillRect(ex - 2, ey - 2, 4, 4); });
  if (j.estado === 'pausa') {
    ctx.fillStyle = 'rgba(15,56,15,.55)'; ctx.fillRect(0, 0, cv.width, cv.height);
    ctx.fillStyle = COR.fundo; ctx.font = '22px "Press Start 2P", monospace'; ctx.textAlign = 'center'; ctx.fillText('PAUSA', cv.width / 2, cv.height / 2);
  }
}
function atualizarHud() { $('#pontos').textContent = j?.pontos ?? 0; $('#nivel-txt').textContent = j?.nivel ?? 1; }
function desenharRecordes() { $('#recordes').innerHTML = Object.entries(recordes).map(([k, v]) => `<li>${{ facil: 'Fácil', normal: 'Normal', dificil: 'Difícil' }[k]}: <b>${v}</b></li>`).join(''); }
const vibrar = (p) => { try { navigator.vibrate?.(p); } catch { /* sem vibração */ } };

/* ---------- Controles ---------- */
const OPOSTO = { cima: 'baixo', baixo: 'cima', esq: 'dir', dir: 'esq' };
function virar(d) {
  if (!j || j.estado !== 'jogando') return;
  const ultimaDir = j.fila.at(-1) ?? j.dir;
  if (d === ultimaDir || d === OPOSTO[ultimaDir] || j.fila.length >= 3) return; // fila evita perder toques rápidos
  j.fila.push(d);
}
function pausar() {
  if (!j || j.estado === 'fim') return;
  j.estado = j.estado === 'pausa' ? 'jogando' : 'pausa'; ultimo = performance.now();
  $('#pausa').textContent = j.estado === 'pausa' ? '▶' : '❚❚';
}
document.addEventListener('keydown', (e) => {
  const mapa = { ArrowUp: 'cima', ArrowDown: 'baixo', ArrowLeft: 'esq', ArrowRight: 'dir', w: 'cima', s: 'baixo', a: 'esq', d: 'dir', W: 'cima', S: 'baixo', A: 'esq', D: 'dir' };
  if (mapa[e.key] && j?.estado === 'jogando') { e.preventDefault(); virar(mapa[e.key]); }
  else if ((e.key === ' ' || e.key === 'p' || e.key === 'P' || e.key === 'Escape') && j && j.estado !== 'fim') { e.preventDefault(); pausar(); }
  else if (e.key === 'Enter' && !$('#overlay').hidden) { e.preventDefault(); novoJogo(); }
});
$$('[data-dir]').forEach((b) => b.addEventListener('pointerdown', (e) => { e.preventDefault(); virar(b.dataset.dir); }));
$('#pausa').addEventListener('click', pausar);
$('#jogar').addEventListener('click', novoJogo);
// deslizar o dedo na tela
let toque = null;
$('.tela-wrap').addEventListener('pointerdown', (e) => { if ($('#overlay').hidden) toque = { x: e.clientX, y: e.clientY }; });
$('.tela-wrap').addEventListener('pointermove', (e) => {
  if (!toque) return;
  const dx = e.clientX - toque.x, dy = e.clientY - toque.y;
  if (Math.hypot(dx, dy) < 24) return;
  virar(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'dir' : 'esq') : (dy > 0 ? 'baixo' : 'cima'));
  toque = { x: e.clientX, y: e.clientY };
});
addEventListener('pointerup', () => { toque = null; });
document.addEventListener('visibilitychange', () => { if (document.hidden && j?.estado === 'jogando') pausar(); });

const dif = banco.ler('sg_dif', 'facil');
(document.querySelector(`[name=dif][value="${dif}"]`) || document.querySelector('[name=dif]')).checked = true;
$('#recorde').textContent = recordes[dif] ?? 0;
desenharRecordes(); desenhar();
