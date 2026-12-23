/* MolKet hero: a helium wave packet scattering off CO2, solved live in the browser.
   Simplified 2D model: time-dependent Schrodinger equation (hbar = m = 1) on a grid,
   finite differences + staggered (Visscher) leapfrog, absorbing edges.
   Clicking the hero launches a new packet from that point towards the molecule. */
(function () {
  'use strict';
  var hero = document.getElementById('home');
  var canvas = document.getElementById('hero-canvas');
  if (!hero || !canvas) return;
  var gl = canvas.getContext('webgl2', { antialias: false, alpha: false });
  var controls = document.getElementById('hero-sim');
  if (!gl) { if (controls) controls.hidden = true; return; }   // CSS background stays

  var K = 0.78, DT = 0.2, STEPS_PER_SEC = 210, SIGMA = 11, BOND = 19;
  var nx, ny, re, im, V, damp, data, tex, mol, atoms, launchNo = 0;
  var tilt = -0.42;                                             // molecule orientation (rad)

  /* ---------- drawing ---------- */
  var VS = '#version 300 es\nin vec2 p;out vec2 uv;void main(){uv=vec2(p.x*.5+.5,.5-p.y*.5);gl_Position=vec4(p,0,1);}';
  var FS = '#version 300 es\nprecision highp float;in vec2 uv;out vec4 o;uniform sampler2D t;uniform vec2 g;uniform vec2 a[3];uniform float narrow;' +
    'vec2 cub(vec2 u){vec2 s=u*g-.5,f=fract(s),i=s-f;vec2 w0=(1.-f)*(1.-f)*(1.-f)/6.,w1=(4.-6.*f*f+3.*f*f*f)/6.,w3=f*f*f/6.,w2=1.-w0-w1-w3;' +
    'vec2 g0=w0+w1,g1=w2+w3,h0=(i-.5+w1/g0)/g,h1=(i+1.5+w3/g1)/g;' +
    'return g0.y*(g0.x*texture(t,vec2(h0.x,h0.y)).rg+g1.x*texture(t,vec2(h1.x,h0.y)).rg)+g1.y*(g0.x*texture(t,vec2(h0.x,h1.y)).rg+g1.x*texture(t,vec2(h1.x,h1.y)).rg);}' +
    'float seg(vec2 p,vec2 q,vec2 r){vec2 d=r-q;return length(p-q-d*clamp(dot(p-q,d)/dot(d,d),0.,1.));}' +
    'void main(){vec2 c=uv*g;vec2 w=cub(uv);float n=length(w);float s=w.x/(n+1e-4);' +
    'vec3 bg=mix(vec3(.031,.082,.165),vec3(.043,.129,.251),smoothstep(0.,1.,uv.x*.6+uv.y*.4));' +
    'float amp=1.-exp(-3.4*n);' +
    // positive lobes in logo blue, negative lobes in coral: the usual two-colour orbital convention
    'vec3 pos=vec3(.30,.66,.96),neg=vec3(.93,.42,.44);' +
    'float pv=smoothstep(.05,.95,s),nv=smoothstep(.05,.95,-s);' +
    'vec3 wave=(pos*pv*1.0+neg*nv*.72)*amp;' +
    'float txt=narrow>.5?smoothstep(.50,.72,uv.y):smoothstep(.30,.66,uv.x);' +
    'float vis=mix(.13,1.,txt);' +
    'vec3 col=bg+wave*vis;' +
    'float px=fwidth(c.x);float bond=min(seg(c,a[0],a[1]),seg(c,a[1],a[2]));' +
    'float dO=min(length(c-a[0]),length(c-a[2])),dC=length(c-a[1]);' +
    'float in_=max(1.-smoothstep(7.2-px,7.2,dO),1.-smoothstep(5.6-px,5.6,dC));' +
    'col=mix(col,vec3(.90,.95,1.),(1.-smoothstep(.55,.55+px,bond))*(1.-in_)*.95);' +
    'col=mix(col,mix(vec3(.035,.10,.20),vec3(.08,.19,.34),smoothstep(8.,0.,min(dO,dC))),in_);' +
    'float ring=max(1.-smoothstep(.42,.42+px,abs(dO-7.2)),1.-smoothstep(.42,.42+px,abs(dC-5.6)));' +
    'col=mix(col,vec3(.90,.95,1.),ring);' +
    'o=vec4(col,1.);}';
  function sh(type, src) { var s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; }
  var prog = gl.createProgram();
  gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { if (controls) controls.hidden = true; canvas.style.display = 'none'; return; }
  gl.useProgram(prog);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  var loc = gl.getAttribLocation(prog, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  var U = function (n) { return gl.getUniformLocation(prog, n); };
  tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex);
  [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]
    .forEach(function (x) { gl.texParameteri(gl.TEXTURE_2D, x[0], x[1]); });

  function setup() {
    var w = hero.clientWidth, h = hero.clientHeight, narrow = w < 900;
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    var cell = narrow ? Math.max(3, w / 170) : Math.max(4.2, w / 330);
    nx = Math.round(w / cell); ny = Math.round(h / cell);
    re = new Float32Array(nx * ny); im = new Float32Array(nx * ny);
    V = new Float32Array(nx * ny); damp = new Float32Array(nx * ny); data = new Float32Array(nx * ny * 2);
    mol = narrow ? [nx * 0.5, ny * 0.80] : [nx * 0.745, ny * 0.47];
    var c = Math.cos(tilt) * BOND, s = Math.sin(tilt) * BOND;
    atoms = [mol[0] - c, mol[1] - s, mol[0], mol[1], mol[0] + c, mol[1] + s];
    var edge = 16;
    for (var y = 0; y < ny; y++) for (var x = 0; x < nx; x++) {
      var i = y * nx + x, v = 0;
      for (var a = 0; a < 3; a++) {
        var dx = x + 0.5 - atoms[2 * a], dy = y + 0.5 - atoms[2 * a + 1], r2 = dx * dx + dy * dy;
        v += (a === 1 ? 1.1 : 1.5) * Math.exp(-r2 / 26) - 0.10 * Math.exp(-r2 / 150);   // hard core + shallow well
      }
      V[i] = v;
      var d = Math.min(x, y, nx - 1 - x, ny - 1 - y);
      damp[i] = d < edge ? 1 - 0.055 * Math.pow(1 - d / edge, 2) : 1;
    }
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform2f(U('g'), nx, ny); gl.uniform2fv(U('a'), new Float32Array(atoms)); gl.uniform1f(U('narrow'), narrow ? 1 : 0);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG16F, nx, ny, 0, gl.RG, gl.FLOAT, null);
  }

  /* add a Gaussian packet at (x0, y0) moving towards the molecule */
  function launch(x0, y0, replace) {
    if (replace) { re.fill(0); im.fill(0); }
    var ax = mol[0] - x0, ay = mol[1] - y0, l = Math.hypot(ax, ay) || 1, kx = K * ax / l, ky = K * ay / l;
    for (var y = 1; y < ny - 1; y++) for (var x = 1; x < nx - 1; x++) {
      var dx = x - x0, dy = y - y0, r2 = dx * dx + dy * dy;
      if (r2 > SIGMA * SIGMA * 20) continue;
      var g = 0.95 * Math.exp(-r2 / (4 * SIGMA * SIGMA)), ph = kx * dx + ky * dy, i = y * nx + x;
      re[i] += g * Math.cos(ph); im[i] += g * Math.sin(ph - K * K / 2 * DT / 2);
    }
  }
  var ANGLES = [-0.75, 0.55, 2.35, -2.2];
  function autoLaunch() {
    var a = ANGLES[launchNo++ % ANGLES.length], R = Math.min(78, Math.min(nx, ny * 1.4) * 0.42);
    var x = Math.min(nx - 24, Math.max(24, mol[0] + Math.cos(a) * R)), y = Math.min(ny - 24, Math.max(24, mol[1] + Math.sin(a) * R));
    launch(x, y, true);
  }
  function half(dst, src, sign) {            // dst += sign * dt * H src
    for (var y = 1; y < ny - 1; y++) for (var i = y * nx + 1, e = y * nx + nx - 1; i < e; i++)
      dst[i] = (dst[i] + sign * DT * (-0.5 * (src[i - 1] + src[i + 1] + src[i - nx] + src[i + nx] - 4 * src[i]) + V[i] * src[i])) * damp[i];
  }
  function step(n) { while (n-- > 0) { half(re, im, 1); half(im, re, -1); } }
  function norm() { var s = 0; for (var i = 0; i < re.length; i += 3) s += re[i] * re[i] + im[i] * im[i]; return s; }
  function draw() {
    for (var i = 0, j = 0; i < re.length; i++) { data[j++] = re[i]; data[j++] = im[i]; }
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, nx, ny, gl.RG, gl.FLOAT, data);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  /* ---------- running ---------- */
  var still = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  var paused = still, visible = true, last = 0, acc = 0, n0 = 1, frames = 0, raf = 0;
  function begin() { setup(); launchNo = 0; autoLaunch(); n0 = norm(); if (paused) step(560); draw(); }
  function tick(t) {
    raf = 0; if (paused || !visible) return;
    var dt = Math.min(0.05, (t - last) / 1000 || 0.016); last = t; acc += dt * STEPS_PER_SEC;
    var n = Math.floor(acc); acc -= n; step(n); draw();
    if (++frames % 20 === 0 && norm() < 0.07 * n0) { autoLaunch(); n0 = norm(); }
    raf = requestAnimationFrame(tick);
  }
  function play() { if (!raf && !paused && visible) { last = performance.now(); raf = requestAnimationFrame(tick); } }

  var btn = document.getElementById('hero-toggle');
  function label() {
    if (!btn) return;
    btn.querySelector('.is-pause').hidden = paused; btn.querySelector('.is-play').hidden = !paused;
  }
  if (btn) btn.addEventListener('click', function () { paused = !paused; label(); play(); });
  hero.addEventListener('click', function (e) {
    if (e.target.closest('a,button')) return;
    var r = hero.getBoundingClientRect(), x = (e.clientX - r.left) / r.width * nx, y = (e.clientY - r.top) / r.height * ny;
    if (Math.hypot(x - mol[0], y - mol[1]) < 34) return;       // too close to the molecule
    if (paused) { paused = false; label(); }
    launch(Math.min(nx - 20, Math.max(20, x)), Math.min(ny - 20, Math.max(20, y)), false); n0 = Math.max(n0, norm()); play();
  });
  if ('IntersectionObserver' in window) new IntersectionObserver(function (es) { visible = es[0].isIntersecting; play(); }).observe(hero);
  var size = '', timer;
  if ('ResizeObserver' in window) new ResizeObserver(function () {
    var s = hero.clientWidth + 'x' + hero.clientHeight; if (s === size) return;
    clearTimeout(timer); timer = setTimeout(function () { size = hero.clientWidth + 'x' + hero.clientHeight; begin(); play(); }, size ? 200 : 0);
  }).observe(hero); else { begin(); play(); }
  label();
})();
