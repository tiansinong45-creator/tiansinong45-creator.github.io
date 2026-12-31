"use strict";(self.webpackChunk_N_E=self.webpackChunk_N_E||[]).push([[317],{1317:(e,a,t)=>{t.r(a),t.d(a,{default:()=>R});var i=t(4568),l=t(7620),r=t(9255),s=t(6339),o=t(1572),n=t(1664);let u=`
  varying vec2 vUv;

  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`,c=`
  precision highp float;

  #define MAX_PLANES 32
  #define MAX_LINKS 32

  varying vec2 vUv;

  uniform vec2  uResolution;   // canvas size in px
  uniform vec2  uSize;         // resting plane size in px
  uniform float uRadius;       // resting corner radius in px

  // per-plane state, driven from JS
  uniform float uCount;
  uniform vec2  uPos[MAX_PLANES];    // centre in px, origin at screen centre
  uniform float uRot[MAX_PLANES];    // radians
  // xy = 0..1 per axis, z = brightness (1 = lit, 0 = black), w = which atlas
  // cell this plane wears. All three ride in here rather than in arrays of
  // their own because GLSL ES gives every element of a uniform array a full
  // vec4 row whatever it is declared as — zw were already being paid for and
  // thrown away. The cell is resolved on the CPU because it depends on where
  // the plane sits on the ring, not on its index, and working that out per
  // pixel in the loop below would be absurd.
  uniform vec4  uScale[MAX_PLANES];

  // honey threads between neighbours, driven from JS
  uniform float uLinkCount;
  uniform vec2  uLinkA[MAX_LINKS];
  uniform vec2  uLinkB[MAX_LINKS];
  // (radius at the ends, radius at the pinch, droop, fillet)
  uniform vec4  uLinkPar[MAX_LINKS];

  uniform float uK;            // smin blend strength in px
  uniform float uWobble;       // surface tension noise amount, px
  uniform float uTime;
  uniform vec3  uColor;
  uniform vec3  uPage;         // what is behind the ring, for the tag to read

  // All the artwork lives in one atlas: ESSL 1.00 cannot index an array of
  // samplers with a varying index, so a per-plane texture is not an option.
  uniform sampler2D uAtlas;
  uniform vec2  uGrid;         // atlas cells across, down
  uniform float uBlend;        // px over which neighbouring art crossfades
  uniform float uTextured;

  // --- ASCII particle opening ---------------------------------------------
  // Real glyphs rasterised into a tiny atlas for the intro assembly.
  uniform sampler2D uAsciiTex;
  uniform vec4 uIntro; // gather progress, cloud expansion, cell px, opacity
  uniform vec4 uCardParticles; // launch, reach px, cell px, opacity
  uniform vec2 uFocusParticlePos;
  uniform vec4 uFocusParticleBox; // half size, radius, rotation
  uniform vec4 uFocusParticles; // amount, reach px, cell px, opacity
  uniform vec2 uFocusParticleMotion; // flow phase, motion multiplier

  // --- pointer -------------------------------------------------------------
  // Nothing is ever drawn at the cursor. It only changes how the ring behaves
  // around it: the field goes soft, and a wake runs out through the surface.
  // Packed into vec4s for the same reason the link parameters are.
  uniform vec4 uMouse;  // cursor.xy px, presence 0..1, blend px added at it
  uniform vec4 uMelt;   // reach px, wake px, wake frequency, wake speed

  // --- the cursor tag ------------------------------------------------------
  // Drawn in this pass with everything else rather than as an element over the
  // canvas. That is what lets its label inspect the pixels it is sitting on and
  // invert against them, and it means the glass refracts the ring the same way
  // the lip does instead of having to sample it back out of a backdrop.
  uniform sampler2D uTagTex;  // the label; only its alpha is used, as a mask
  uniform vec4 uTag;   // centre.xy px, scale.xy — scale 0 is simply absent
  uniform vec4 uTagP;  // half width, half height, corner radius, refract px
  uniform vec4 uTagQ;  // frost, rim gain, unused, unused

  vec2 atlasUV(vec2 uv, float idx) {
    float col = mod(idx, uGrid.x);
    float row = floor(idx / uGrid.x);
    return (vec2(col, row) + uv) / uGrid;
  }

  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  // --- glass lip -----------------------------------------------------------
  // A band along the top and bottom of the screen behaving like the rounded
  // edge of a thick glass sheet. Because the whole scene is evaluated from p,
  // warping p here refracts the planes and the honey together, with no second
  // pass and no render target.
  uniform float uBandTop;     // px
  uniform float uBandBottom;  // px
  uniform vec4  uGlass;       // refract px, squeeze, ripple px, ripple freq
  uniform float uFringe;      // px of chromatic split inside the band
  uniform float uSheen;       // lift applied across the lip

  // Warps p in place and returns how deep into the lip this pixel sits, 0..1.
  float glassBend(inout vec2 p) {
    float band = p.y > 0.0 ? uBandTop : uBandBottom;
    if (band <= 0.5) return 0.0;

    float dy = abs(p.y) - (uResolution.y * 0.5 - band);
    if (dy <= 0.0) return 0.0;

    float t = clamp(dy / band, 0.0, 1.0);
    // Circular profile: barely bends at the inner edge, falls away sharply at
    // the very edge, which is what reads as thickness rather than a gradient.
    float bend = 1.0 - sqrt(max(0.0, 1.0 - t * t));

    float s = sign(p.y);
    // Sampling back toward centre throws content outward, so the image
    // stretches forward into the lip and swells as it reaches the edge.
    // Both terms are signed: negatives invert the lip and compress instead.
    p.y -= s * bend * (uGlass.x + sin(p.x * uGlass.w) * uGlass.z);
    p.x *= 1.0 - bend * uGlass.y;

    return bend;
  }

  // --- simplex noise -------------------------------------------------------
  // Copyright (C) 2011 Ashima Arts. All rights reserved.
  // Copyright (C) 2011-2016 by Stefan Gustavson (Classic noise and others)
  // Distributed under the MIT License. https://github.com/ashima/webgl-noise
  vec3 mod289(vec3 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
  vec2 mod289(vec2 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
  vec3 permute(vec3 x) { return mod289(((x * 34.0) + 1.0) * x); }

  float snoise(vec2 v) {
    const vec4 C = vec4(0.211324865405187, 0.366025403784439,
                       -0.577350269189626, 0.024390243902439);
    vec2 i  = floor(v + dot(v, C.yy));
    vec2 x0 = v - i + dot(i, C.xx);
    vec2 i1 = (x0.x > x0.y) ? vec2(1.0, 0.0) : vec2(0.0, 1.0);
    vec4 x12 = x0.xyxy + C.xxzz;
    x12.xy -= i1;
    i = mod289(i);
    vec3 p = permute(permute(i.y + vec3(0.0, i1.y, 1.0))
                            + i.x + vec3(0.0, i1.x, 1.0));
    vec3 m = max(0.5 - vec3(dot(x0, x0), dot(x12.xy, x12.xy),
                            dot(x12.zw, x12.zw)), 0.0);
    m = m * m; m = m * m;
    vec3 x = 2.0 * fract(p * C.www) - 1.0;
    vec3 h = abs(x) - 0.5;
    vec3 ox = floor(x + 0.5);
    vec3 a0 = x - ox;
    m *= 1.79284291400159 - 0.85373472095314 * (a0 * a0 + h * h);
    vec3 g;
    g.x  = a0.x  * x0.x  + h.x  * x0.y;
    g.yz = a0.yz * x12.xz + h.yz * x12.yw;
    return 130.0 * dot(m, g);
  }

  // --- sdf helpers ---------------------------------------------------------
  float sdRoundBox(vec2 p, vec2 b, float r) {
    vec2 q = abs(p) - b + r;
    return min(max(q.x, q.y), 0.0) + length(max(q, 0.0)) - r;
  }

  // The honey between two planes: a flat slab spanning centre to centre, as
  // wide as the edges it comes off and pinched in the middle, drooping under
  // its own weight.
  //
  // Deliberately not a capsule. A capsule has a round cross-section, so at
  // full merge it bulges out past the flat sides of the planes themselves.
  // This is swept as a box, so while the planes overlap it stays entirely
  // inside them and the silhouette reads as one flat card.
  float sdBridge(vec2 p, vec2 a, vec2 b, float rEnd, float rMid, float sag) {
    vec2 ba = b - a;
    float len = length(ba);
    if (len < 0.001) return 1e6;

    vec2 dir = ba / len;
    vec2 nrm = vec2(-dir.y, dir.x);

    vec2 q = p - (a + b) * 0.5;
    float along = dot(q, dir);
    float across = dot(q, nrm);

    float h = clamp(along / len + 0.5, 0.0, 1.0);
    float bell = sin(3.14159265 * h);           // 0 at the ends, 1 in the middle

    // droop, world -Y, resolved onto the across axis
    across += sag * bell * nrm.y;

    float taper = pow(1.0 - bell, 1.7);         // 1 at the ends, 0 in the middle
    float r = mix(rMid, rEnd, taper);

    // Ends are square and buried inside the planes, so they never show.
    return max(abs(along) - len * 0.5, abs(across) - r);
  }

  // The tag's own outline, scaled by whatever the pop animation is doing.
  float sdTag(vec2 p) {
    vec2 hs = uTagP.xy * abs(uTag.zw);
    return sdRoundBox(p - uTag.xy, hs, min(uTagP.z, min(hs.x, hs.y)));
  }

  // Its surface normal, by difference. A pill's normal is vertical along the
  // flat edges and radial round the ends, so nothing simpler than this gets the
  // refraction pointing the right way the whole way round.
  vec2 tagNormal(vec2 p) {
    vec2 e = vec2(1.0, 0.0);
    vec2 g = vec2(
      sdTag(p + e.xy) - sdTag(p - e.xy),
      sdTag(p + e.yx) - sdTag(p - e.yx)
    );
    float l = length(g);
    return l > 0.0001 ? g / l : vec2(0.0);
  }

  // smooth minimum — this is what makes the shapes read as liquid.
  // Note it also behaves as a plain min() when a is the 1e6 sentinel.
  float smin(float a, float b, float k) {
    if (k <= 0.0001) return min(a, b);
    float h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0);
    return mix(b, a, h) - k * h * (1.0 - h);
  }

  vec4 introParticles(vec2 p) {
    float t = clamp(uIntro.x, 0.0, 1.0);
    float gather = t * t * (3.0 - 2.0 * t);
    float cloudScale = mix(max(1.0, uIntro.y), 1.0, gather);

    // Work in the seed card's local frame so the opening follows the image as
    // the centre card begins its launch onto the ring.
    vec2 q = p - uPos[0];
    float a = uRot[0];
    float ca = cos(a), sa = sin(a);
    q = vec2(q.x * ca + q.y * sa, -q.x * sa + q.y * ca);

    vec2 target = q / cloudScale;
    vec2 halfSize = max(uSize * 0.5, vec2(1.0));
    vec2 normalised = target / halfSize;
    float diamondD = abs(normalised.x) + abs(normalised.y) - 1.0;
    float boxD = max(abs(normalised.x), abs(normalised.y)) - 1.0;
    float shapeMorph = smoothstep(0.35, 0.92, gather);
    float shapeD = mix(diamondD, boxD, shapeMorph);
    if (shapeD > 0.0) return vec4(0.0);

    float cell = max(uIntro.z, 5.0);
    float radius = max(length(q), 1.0);
    float ripple = sin(
      uTime * 1.4 + (abs(q.x) + abs(q.y)) * 0.018
    );
    vec2 current = q +
      (q / radius) * ripple * cell * 0.38 * (1.0 - gather);
    vec2 gridP = current / cell;
    vec2 mirrored = abs(gridP);
    vec2 tile = floor(mirrored);
    vec2 glyphUv = fract(mirrored);
    float seed = hash21(tile + 71.19);

    vec2 imageUv = target / uSize + 0.5;
    imageUv.y = 1.0 - imageUv.y;
    imageUv = clamp(imageUv, 0.004, 0.996);
    vec3 art = uTextured > 0.5
      ? texture2D(uAtlas, atlasUV(imageUv, uScale[0].w)).rgb
      : uColor;
    float luminance = dot(art, vec3(0.2126, 0.7152, 0.0722));

    float imageInfluence = smoothstep(0.28, 0.88, gather);
    float density = mix(0.30, 0.90, gather);
    float present = step(seed, density);
    float glyphBase = 3.0 + seed * 2.0;
    float glyphImage =
      (1.0 - luminance) * 4.8 + gather * 1.35 + seed * 0.8;
    float glyph = floor(clamp(
      mix(glyphBase, glyphImage, imageInfluence),
      0.0, 6.0
    ));
    vec2 atlasP = vec2((glyph + glyphUv.x) / 7.0, glyphUv.y);
    float mask = texture2D(uAsciiTex, atlasP).a;

    float born = smoothstep(0.0, 0.09, t);
    float handoff = 1.0 - smoothstep(0.58, 0.96, t);
    float pulse = 0.82 + 0.18 * sin(uTime * 3.2 + seed * 6.2831853);
    float cloudEdge = 1.0 - smoothstep(-0.16, 0.0, shapeD);
    float alpha =
      mask * present * born * handoff * pulse * cloudEdge * uIntro.w;

    // Keep pale source pixels legible on the paper field without flattening
    // the image back to monochrome.
    vec3 particle = mix(uColor, mix(uColor, art, 0.68), imageInfluence);
    return vec4(particle, alpha);
  }

  vec4 singleCardParticles(vec2 p) {
    float gather = clamp(uIntro.x, 0.0, 1.0);
    float launch = clamp(uCardParticles.x, 0.0, 1.0);
    float enter = smoothstep(0.52, 0.94, gather);
    float leave = smoothstep(0.04, 0.76, launch);
    float life = enter * (1.0 - leave);
    if (life <= 0.001) return vec4(0.0);

    // The field belongs only to the seed card. It rotates and contracts with
    // that card, then dies before the fan starts opening into a ring.
    vec2 q = p - uPos[0];
    float a = uRot[0];
    float ca = cos(a), sa = sin(a);
    q = vec2(q.x * ca + q.y * sa, -q.x * sa + q.y * ca);

    vec2 seedScale = max(uScale[0].xy, vec2(0.08));
    vec2 halfSize = max(uSize * 0.5 * seedScale, vec2(1.0));
    float cardD = sdRoundBox(q, halfSize, min(uRadius, halfSize.y));
    float reach = max(uCardParticles.y, 8.0);

    // A four-axis diamond holds the particles behind the card instead of
    // allowing a circular fog. The inner cutout keeps the photograph crisp.
    vec2 outerHalf = halfSize + vec2(reach * 1.35, reach);
    float diamondD =
      abs(q.x / outerHalf.x) + abs(q.y / outerHalf.y) - 1.0;
    float envelope = 1.0 - smoothstep(-0.10, 0.0, diamondD);
    float outside = smoothstep(1.5, 5.0, cardD);
    float falloff = 1.0 - smoothstep(0.0, reach, cardD);
    float field = envelope * outside * pow(max(falloff, 0.0), 0.72);
    if (field <= 0.001) return vec4(0.0);

    float cell = max(uCardParticles.z, 5.0);
    float radius = max(length(q), 1.0);
    vec2 direction = q / radius;

    // Positive travel pulls mirrored rows inward. The sign reverses on exit,
    // so the same glyphs visibly peel back out through the four diamond tips.
    float travel = enter * 2.2 - leave * 5.0 + uTime * 0.16 * life;
    vec2 particleP = q + direction * cell * travel;
    vec2 gridP = abs(particleP / cell);
    vec2 tile = floor(gridP);
    vec2 glyphUv = fract(gridP);
    float seed = hash21(tile + 143.57);

    float density = mix(0.12, 0.66, enter) *
                    mix(0.62, 1.0, pow(max(falloff, 0.0), 0.55));
    float present = step(seed, density);
    float glyph = floor(clamp(
      falloff * 5.2 + seed * 1.45,
      0.0, 6.0
    ));
    vec2 atlasP = vec2((glyph + glyphUv.x) / 7.0, glyphUv.y);
    float mask = texture2D(uAsciiTex, atlasP).a;

    float phase = hash21(tile + 29.31) * 6.2831853;
    float pulse = 0.76 + 0.24 * sin(uTime * 3.0 + phase);
    float alpha =
      mask * present * field * life * pulse * uCardParticles.w;
    return vec4(uColor, alpha);
  }

  vec4 hoveredCardParticles(vec2 p) {
    float amount = clamp(uFocusParticles.x, 0.0, 1.0);
    if (amount <= 0.001) return vec4(0.0);

    vec2 q = p - uFocusParticlePos;
    float a = uFocusParticleBox.w;
    float ca = cos(a), sa = sin(a);
    q = vec2(q.x * ca + q.y * sa, -q.x * sa + q.y * ca);

    vec2 halfSize = max(uFocusParticleBox.xy, vec2(1.0));
    float cardD = sdRoundBox(q, halfSize, uFocusParticleBox.z);
    float reach = max(uFocusParticles.y, 8.0);

    // Restore the original loose shadow field: distance from the rounded card
    // controls density, with no geometric envelope and no mirrored quadrants.
    float outside = smoothstep(1.5, 5.0, cardD);
    float falloff = 1.0 - smoothstep(0.0, reach, cardD);
    float field = outside * pow(max(falloff, 0.0), 1.25);
    if (field <= 0.001) return vec4(0.0);

    float cell = max(uFocusParticles.z, 5.0);
    float radius = max(length(q), 1.0);
    vec2 direction = q / radius;
    float travel =
      (uFocusParticleMotion.x + amount * 3.6) * uFocusParticleMotion.y;
    vec2 drift = vec2(
      uTime * 0.45 * cell,
      sin(uTime * 1.7 + q.x * 0.013) * cell * 0.34
    ) * uFocusParticleMotion.y;
    vec2 particleP = q + direction * cell * travel + drift;
    vec2 gridP = particleP / cell;
    vec2 tile = floor(gridP);
    vec2 glyphUv = fract(gridP);
    float seed = hash21(tile + 223.41);

    float density = mix(0.10, 0.76, pow(max(falloff, 0.0), 0.72)) *
                    mix(0.28, 1.0, amount);
    float present = step(seed, density);
    float glyph = floor(clamp(
      falloff * 6.35 + (seed - 0.5) * 1.35,
      0.0, 6.0
    ));
    vec2 atlasP = vec2((glyph + glyphUv.x) / 7.0, glyphUv.y);
    float mask = texture2D(uAsciiTex, atlasP).a;

    float phase = hash21(tile + 47.13) * 6.2831853;
    float movingPulse = 0.74 + 0.26 * sin(uTime * 3.2 + phase);
    float pulse = mix(1.0, movingPulse, uFocusParticleMotion.y);
    float alpha =
      mask * present * field * amount * pulse * uFocusParticles.w;
    return vec4(uColor, alpha);
  }

  void main() {
    // Screen position, kept unbent: the tag is pinned to the cursor, so it is
    // placed and drawn here rather than in the lip's warped space.
    vec2 ps = (vUv - 0.5) * uResolution;

    vec2 p = ps;
    float bend = glassBend(p);

    // The tag refracts whatever is under it, so its warp has to be applied to
    // the sampling position before the field is read — the same order the lip
    // works in. Flat through the middle, bending hard at the rim, which is what
    // reads as a thickness of glass rather than a smear.
    float dTag = sdTag(ps);
    float tagOn = min(abs(uTag.z), abs(uTag.w));
    if (tagOn > 0.001 && dTag < 0.0 && uTagP.w > 0.0) {
      float depth = clamp(-dTag / max(uTagP.y * abs(uTag.w), 1.0), 0.0, 1.0);
      float t = 1.0 - depth;
      p += tagNormal(ps) * (1.0 - sqrt(max(0.0, 1.0 - t * t))) * uTagP.w;
    }

    // Read after the bend, so the cursor acts in the same warped space as the
    // ring: dragged into the lip, its influence is refracted with everything
    // else rather than sitting flat on top of it.
    float toMouse = length(p - uMouse.xy);

    // Blend strength is lifted in a halo around the cursor, so the ring goes
    // soft exactly where it is being touched and stays crisp everywhere else.
    // Resolved once per pixel rather than per plane: it costs one length().
    float k = uK;
    if (uMouse.z > 0.001) {
      float t = 1.0 - smoothstep(0.0, max(uMelt.x, 1.0), toMouse);
      k += uMouse.w * uMouse.z * t * t;
    }

    float d = 1e6;

    // The two planes nearest this pixel, tracked alongside the field so the
    // colour can be resolved without a second pass. In the goo between two
    // planes both are close, which is exactly where the crossfade belongs.
    float d0 = 1e6, d1 = 1e6;
    vec2 uv0 = vec2(0.5), uv1 = vec2(0.5);
    float im0 = 0.0, im1 = 0.0;
    float dm0 = 1.0, dm1 = 1.0;

    float halfSpan = length(uSize) * 0.5;

    for (int i = 0; i < MAX_PLANES; i++) {
      if (float(i) >= uCount) break;

      vec4 st = uScale[i];
      vec2 sc = st.xy;
      float grown = max(sc.x, sc.y);
      if (grown <= 0.0001) continue;

      vec2 q = p - uPos[i];
      // Anything further out than this cannot affect the surface, so it can be
      // skipped outright — this is what keeps 32 planes affordable. Scaled by
      // the plane rather than fixed, because a plane swollen under the cursor
      // reaches further than its resting size, as does the melt around it.
      float cull = halfSpan * grown + k + uWobble + 8.0;
      if (dot(q, q) > cull * cull) continue;

      // into the plane's local frame
      float a  = uRot[i];
      float ca = cos(a), sa = sin(a);
      q = vec2(q.x * ca + q.y * sa, -q.x * sa + q.y * ca);

      vec2 halfSize = max(uSize * 0.5 * sc, vec2(0.0001));

      // starts as a circle (r = half extent), relaxes into the rounded rect
      float rMax = min(halfSize.x, halfSize.y);
      float r = min(rMax, mix(rMax, uRadius, smoothstep(0.30, 1.0, min(sc.x, sc.y))));

      float di = sdRoundBox(q, halfSize, r);
      d = smin(d, di, k);

      // Local UV. Clamped, so the goo outside a plane carries that plane's
      // edge colour rather than repeating or sampling the next atlas cell.
      vec2 luv = q / (2.0 * halfSize) + 0.5;
      luv.y = 1.0 - luv.y;
      luv = clamp(luv, 0.004, 0.996);

      if (di < d0) {
        d1 = d0; uv1 = uv0; im1 = im0; dm1 = dm0;
        d0 = di; uv0 = luv; im0 = st.w; dm0 = st.z;
      } else if (di < d1) {
        d1 = di; uv1 = luv; im1 = st.w; dm1 = st.z;
      }
    }

    // Threads strung between neighbours as they pull apart.
    for (int i = 0; i < MAX_LINKS; i++) {
      if (float(i) >= uLinkCount) break;

      vec4 par = uLinkPar[i];
      // Radii are allowed to go negative: that lifts the bridge's field clear
      // of the surface so it fades out, rather than bottoming out at zero as a
      // half-covered hairline. Only cull once it is further out than the
      // antialiasing can reach.
      if (par.x <= -3.0) continue;

      vec2 a = uLinkA[i];
      vec2 b = uLinkB[i];
      vec2 mid = (a + b) * 0.5;
      float reach = length(b - a) * 0.5 + par.x + par.w + 8.0;
      if (dot(p - mid, p - mid) > reach * reach) continue;

      d = smin(d, sdBridge(p, a, b, par.x, par.y, par.z), par.w);
    }

    // Surface tension wobble, decays to zero so resting planes are dead flat.
    if (uWobble > 0.001) {
      float n = snoise(p * 0.012 + vec2(uTime * 0.22, uTime * -0.17));
      d += n * uWobble;
    }

    // A capillary wake off the cursor, amplitude driven by how fast it is
    // moving. Rings out from it and dies over the same reach the softening
    // uses, so a flick leaves a ripple in the surface that outlives the
    // movement that made it.
    if (uMelt.y > 0.001) {
      d += sin(toMouse * uMelt.z - uTime * uMelt.w)
         * uMelt.y * exp(-toMouse / max(uMelt.x, 1.0));
    }

    // Clamped, not just floored: the distance cull above leaves a step in the
    // field, and an unclamped fwidth across that step paints a half-opaque
    // outline along every cull boundary.
    float aa = clamp(fwidth(d), 0.5, 2.0);
    float alpha = 1.0 - smoothstep(-aa, aa, d);

    vec4 intro = vec4(0.0);
    if (uIntro.w > 0.001 && uIntro.x < 0.999) {
      intro = introParticles(p);
    }
    vec4 cardParticles = vec4(0.0);
    if (
      uCardParticles.w > 0.001 &&
      uIntro.x > 0.48 &&
      uCardParticles.x < 0.80
    ) {
      cardParticles = singleCardParticles(p);
    }
    vec4 focusParticles = vec4(0.0);
    if (uFocusParticles.x > 0.001) {
      focusParticles = hoveredCardParticles(p);
    }

    // The tag has to survive this: it can overhang the edge of a card, and
    // those pixels are its own even though the ring has nothing there.
    float taa = clamp(fwidth(dTag), 0.5, 2.0);
    float ta = tagOn > 0.001 ? 1.0 - smoothstep(-taa, taa, dTag) : 0.0;

    if (
      alpha <= 0.001 &&
      ta <= 0.001 &&
      focusParticles.a <= 0.001 &&
      cardParticles.a <= 0.001 &&
      intro.a <= 0.001
    ) discard;

    // Even mix where the two nearest planes are equidistant, resolving to
    // whichever is clearly nearer beyond uBlend. Both the art and the dim are
    // carried across on it, so neither can put a seam down the goo.
    float nearest = smoothstep(-uBlend, uBlend, d1 - d0);

    vec3 col = uColor;
    if (uTextured > 0.5) {
      vec3 c0, c1;

      // Uniform branch, so the derivatives the mip selection needs stay
      // defined. The offset is scaled by bend, so outside the lip the three
      // taps land on the same texel and there is no fringe.
      if (uFringe > 0.0) {
        vec2 fr = vec2(uFringe * bend / max(uSize.x, 1.0), 0.0);
        c0 = vec3(
          texture2D(uAtlas, atlasUV(uv0 + fr, im0)).r,
          texture2D(uAtlas, atlasUV(uv0, im0)).g,
          texture2D(uAtlas, atlasUV(uv0 - fr, im0)).b
        );
        c1 = vec3(
          texture2D(uAtlas, atlasUV(uv1 + fr, im1)).r,
          texture2D(uAtlas, atlasUV(uv1, im1)).g,
          texture2D(uAtlas, atlasUV(uv1 - fr, im1)).b
        );
      } else {
        c0 = texture2D(uAtlas, atlasUV(uv0, im0)).rgb;
        c1 = texture2D(uAtlas, atlasUV(uv1, im1)).rgb;
      }

      col = mix(c1, c0, nearest);
    }

    // Cards standing off the one being pointed at are turned down, so the
    // hovered card reads as the lit one. Untextured, uColor is already almost
    // black and there is nothing here to see — which is fine, that mode exists
    // to read the goo's silhouette.
    col *= mix(dm1, dm0, nearest);

    // A touch of lift where the lip is steepest, so the band reads as a
    // surface catching light rather than only a warp.
    col += bend * uSheen;

    // Composite both particle phases behind the photographic surface. This
    // keeps antialiased card edges clean instead of tinting them like an
    // outline, and prevents the field from following the completed ring.
    if (cardParticles.a > 0.001) {
      float combined = alpha + cardParticles.a * (1.0 - alpha);
      col = (col * alpha +
             cardParticles.rgb * cardParticles.a * (1.0 - alpha)) /
            max(combined, 0.0001);
      alpha = combined;
    }
    if (focusParticles.a > 0.001) {
      float combined = alpha + focusParticles.a * (1.0 - alpha);
      col = (col * alpha +
             focusParticles.rgb * focusParticles.a * (1.0 - alpha)) /
            max(combined, 0.0001);
      alpha = combined;
    }
    if (intro.a > 0.001) {
      float combined = alpha + intro.a * (1.0 - alpha);
      col = (col * alpha + intro.rgb * intro.a * (1.0 - alpha)) /
            max(combined, 0.0001);
      alpha = combined;
    }
    // --- the tag -------------------------------------------------------------
    if (ta > 0.001) {
        // Where the ring does not reach, the page is what shows through the
        // glass, so the label has something real to read there too.
        vec3 under = mix(uPage, col, alpha);
        vec3 glass = mix(under, vec3(1.0), uTagQ.x);

        // Rim: lit where it faces the light, dark where it turns away. Signing
        // it is what gives an edge that reads as thickness rather than as an
        // outline drawn on.
        float band = clamp(1.0 + dTag / max(uTagP.z, 1.0), 0.0, 1.0);
        glass += band * band * uTagQ.y *
                 dot(tagNormal(ps), vec2(-0.7071, 0.7071));

        // The label. Pure black or pure white, decided per pixel from what that
        // pixel is sitting on, so a glyph crossing a light edge onto a dark one
        // changes colour halfway across. A blend cannot do this — inverting a
        // mid grey returns a mid grey — and picking one colour for the whole
        // label cannot either.
        vec2 tuv = (ps - uTag.xy) / (uTagP.xy * 2.0 * abs(uTag.zw)) + 0.5;
        float m = texture2D(uTagTex, clamp(tuv, 0.0, 1.0)).a;
        float l = dot(glass, vec3(0.2126, 0.7152, 0.0722));
        // Narrow, not hard: a step here would alias along the boundary.
        glass = mix(glass, vec3(1.0 - smoothstep(0.46, 0.54, l)), m);

      col = mix(col, glass, ta);
      alpha = max(alpha, ta);
    }

    // Written straight through. The atlas is tagged NoColorSpace so sampling
    // returns the authored sRGB values, and this shader adds no output
    // encoding of its own — decoding on read without encoding on write is
    // what darkens everything.
    gl_FragColor = vec4(col, alpha);
  }
`,d=[{file:"/library/previews/a8ccfd5c8134f2b1850a5af4.webp",name:"高级人物手机壁纸 \xb7 不死川实弥",type:"ai-image",year:"2026",slug:"archive-a8ccfd5c8134f2b1850a5af4"},{file:"/library/previews/53c091c2c7160334c899e230.webp",name:"像素头像 \xb7 不死川实弥",type:"ai-image",year:"2026",slug:"archive-53c091c2c7160334c899e230"},{file:"/library/previews/e4231ebabe53b498aa5e55fe.webp",name:"杂志海报 \xb7 不死川玄弥",type:"poster",year:"2026",slug:"archive-e4231ebabe53b498aa5e55fe"},{file:"/library/previews/bbda261c76dee30a243204fe.webp",name:"杂志海报 \xb7 伊之助",type:"poster",year:"2026",slug:"archive-bbda261c76dee30a243204fe"},{file:"/library/previews/08ed06723ed3dfeff276ea83.webp",name:"复古海报 \xb7 不死川实弥",type:"poster",year:"2026",slug:"archive-08ed06723ed3dfeff276ea83"},{file:"/library/previews/1f5788b5ae55cd39cf599838.webp",name:"竖版守护海报 \xb7 001",type:"poster",year:"2026",slug:"archive-1f5788b5ae55cd39cf599838"},{file:"/library/previews/8fecb095ec9334aca06daead.webp",name:"春日角色壁纸 \xb7 001",type:"ai-image",year:"2026",slug:"archive-8fecb095ec9334aca06daead"},{file:"/library/previews/61b428ff951c8076ff750775.webp",name:"人格测试 \xb7 不死川实弥",type:"ai-image",year:"2026",slug:"archive-61b428ff951c8076ff750775"},{file:"/library/previews/836aae39f8c855ab31de2fad.webp",name:"春意手机壁纸 \xb7 不死川实弥",type:"ai-image",year:"2026",slug:"archive-836aae39f8c855ab31de2fad"},{file:"/library/previews/308c1c0424ec0a603384c980.webp",name:"角色战斗壁纸 \xb7 001",type:"ai-image",year:"2026",slug:"archive-308c1c0424ec0a603384c980"},{file:"/library/previews/e188749b191453141777f17a.webp",name:"潮流角色插画 \xb7 不死川实弥",type:"ai-image",year:"2026",slug:"archive-e188749b191453141777f17a"},{file:"/library/previews/1173fb24daa60823a100440b.webp",name:"角色战斗壁纸 \xb7 001",type:"ai-image",year:"2026",slug:"archive-1173fb24daa60823a100440b"},{file:"/library/previews/db813be540d65efa62920f1c.webp",name:"黑豹与暗色场景 \xb7 001",type:"ai-image",year:"2026",slug:"archive-db813be540d65efa62920f1c"},{file:"/library/previews/9defa578efcccc1b0ab811d0.webp",name:"拔刀壁纸 \xb7 冨冈义勇",type:"ai-image",year:"2026",slug:"archive-9defa578efcccc1b0ab811d0"},{file:"/library/previews/d593693c2488d00969e7a025.webp",name:"可爱睡觉壁纸 \xb7 不死川实弥",type:"ai-image",year:"2026",slug:"archive-d593693c2488d00969e7a025"},{file:"/library/previews/197765326d56899c48295962.webp",name:"视觉图像实验 \xb7 001",type:"ai-image",year:"2026",slug:"archive-197765326d56899c48295962"},{file:"/library/previews/7ac35526b2c761dba78a1891.webp",name:"电影质感电脑壁纸 \xb7 不死川实弥",type:"ai-image",year:"2026",slug:"archive-7ac35526b2c761dba78a1891"},{file:"/library/previews/511c9ce326bdd2fcdb287ce0.webp",name:"马卡龙壁纸 \xb7 不死川实弥",type:"ai-image",year:"2026",slug:"archive-511c9ce326bdd2fcdb287ce0"}],h=d.map(e=>e.file),f=Math.round(512/1.5),p=["left","right"],m=e=>e?.firstElementChild?.children;function g(e,a,t){e&&(a>=1?(e.style.filter="none",e.style.opacity="1"):a<=0?(e.style.filter="none",e.style.opacity="0"):(e.style.filter=`blur(${Math.min(t/a-t,100)}px)`,e.style.opacity=`${Math.pow(a,.4)}`))}function v(e,a,t){let i={t:1},l=["",""],r=[!1,!1],s=()=>{let l=a[e];if(!l)return;let s=m(l.layers[0]),o=m(l.layers[1]),n=m(l.plain),u=i.t;for(let e=0;e<2;e++)r[e]?(g(s?.[e],1-u,t.nameBlur),g(o?.[e],u,t.nameBlur),n?.[e]&&(n[e].style.opacity="0")):(s?.[e]&&(s[e].style.opacity="0"),o?.[e]&&(o[e].style.opacity="0"),n?.[e]&&(n[e].style.opacity="1"));l.goo&&(l.goo.style.filter=u>=1?"none":`url(#name-goo) blur(${t.nameSoften}px)`)};return{m:i,set:o=>{let u=a[e];if(!u?.layers[0]||!u.layers[1]||!u.plain)return;n.Ay.killTweensOf(i),i.t=1,s();let c=[o[0]??"",o[1]??""];r=[c[0]!==l[0],c[1]!==l[1]];let d=m(u.layers[0]),h=m(u.layers[1]),f=m(u.plain);for(let e=0;e<2;e++)d?.[e]&&(d[e].textContent=l[e]),h?.[e]&&(h[e].textContent=c[e]),f?.[e]&&(f[e].textContent=c[e]);if(l=c,!r[0]&&!r[1]){i.t=1,s();return}i.t=0,s(),n.Ay.to(i,{t:1,duration:t.nameMorphTime,ease:t.nameEase,onUpdate:s})}}}let x=`
  varying vec2 vUv;

  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`,y=`
  precision highp float;

  varying vec2 vUv;

  uniform sampler2D uTex;
  uniform float uReveal;
  uniform vec3  uColor;
  uniform float uOpacity;

  void main() {
    float gy = vUv.y + 1.0 - uReveal;
    if (gy > 1.0 || gy < 0.0) discard;

    float a = texture2D(uTex, vec2(vUv.x, gy)).a;
    if (a <= 0.001) discard;

    gl_FragColor = vec4(uColor, a * uOpacity);
  }
`,w=".:+x*#@",b=2*Math.PI,M=Math.PI/2,P=Math.PI/180,T=e=>e<0?0:e>1?1:e,S=e=>1-Math.pow(1-e,3),A=(e,a,t)=>{let i=T((t-e)/(a-e));return i*i*(3-2*i)},k=e=>0===e?0:e%2==1?(e+1)/2:-e/2,C=(e,a)=>1-Math.pow(1-a,60*e);function R({activeProjects:e,quiet:a=!1,onUnavailable:t}){let m=(0,r.rd)(),g=(0,l.useRef)(null),F=(0,l.useRef)(null),q=(0,l.useRef)(null),z=(0,l.useRef)(null),E=(0,l.useRef)({left:{box:null,goo:null,layers:[],plain:null},right:{box:null,goo:null,layers:[],plain:null}});return(0,l.useEffect)(()=>{let i,l,r,R,I,B,U,L,O,D;if(!e.length)return;let G=g.current,N=F.current,$=!1,W={refWidth:1512,refHeight:870,fitHeight:0,minScale:.5,maxScale:1.75,pixelRatio:2,mobilePixelRatio:1,mobileIdleFPS:12,narrowAt:1024,narrowPlane:1.25,narrowRadius:1.3,narrowText:1.5,narrowPosX:-2.5,narrowEndScale:4.22,tightAt:640,tightRadius:.82,tightPosX:-3.5,tightSplit:.8,tightName:1.5,tightNameBottom:16,tightNameRight:16,tightMetaWidth:70,planeSize:90,count:d.length,ringRadius:340,seed:0,radial:!0,radius:6,textured:!0,blend:14,imageOffset:0,holdAfter:0,loaderChase:.18,loaderBottom:1,loaderOut:.45,stagger:.34,launchTime:1.95,spreadEase:"power2.out",spreadTime:3.6,stageAt:.7,spinTurns:1,spinTime:2.6,spinEase:"power2.inOut",spinDelay:0,posX:-2,posY:0,endScale:4.46,moveTime:2.2,moveEase:"power2.inOut",moveDelay:.2,scrollSpeed:.0022,damping:.94,maxSpeed:12,dragSpeed:1,snap:!0,snapTime:.8,snapFrom:1,pickTime:.55,pickEase:"power3.inOut",text:"MY WORKS",textSize:41,textFont:"PP Neue Montreal",textWeight:400,textTracking:0,textColor:"#0a0a0a",textAt:.42,textTime:.95,textStagger:.015,textEase:"power4.out",textOut:!0,textOutAt:-.5,textOutTime:.7,textOutEase:"power2.in",metaLeft:5.5,metaRight:5.5,metaGapL:4.7,metaGapR:3.6,metaWidth:34,nameSize:24/1440*100,nameFont:"Satoshi",nameWeight:500,idxSize:16/1440*100,idxFont:"Geist",idxWeight:400,listSize:.9,nameMorphTime:1.2,nameEase:"circ.out",nameBlur:8.5,nameEdge:400,nameCut:.33,nameSoften:.35,glass:!0,bandTop:.08,bandBottom:.08,refract:60,squeeze:.05,ripple:5,rippleFreq:.02,fringe:1.5,sheen:.05,hover:!0,touchHold:.16,touchSlop:10,lag:.3,melt:34,meltReach:260,reach:1.7,swell:.09,pull:26,grab:.14,release:.06,web:.2,webReach:1.15,wave:4,waveFreq:.05,waveSpeed:7,sideScale:.035,sidePush:17,sideDim:.15,sideReach:2.4,focusParticles:!0,focusParticleFrom:760,focusParticleReach:82,focusParticleCell:11,focusParticleOpacity:.58,focusParticleEnter:.16,focusParticleExit:.11,focusParticleDrift:.7,focusParticleOut:3.2,assemble:!0,assembleFrom:1024,assembleTime:1.55,assembleEase:"power3.inOut",assembleSpread:3.8,assembleCardScale:2.6,assembleCell:13,assembleOpacity:.96,assembleHaloReach:148,assembleHaloOpacity:.72,tagFrom:1024,tagText:"View",tagSize:14,tagWeight:500,tagArrow:14,tagGap:6,tagX:64,tagY:-38,tagFrost:.16,tagRim:.02,tagRefract:39.5,thread:1,thin:.4,pinch:.35,sag:6,dissolve:2.9,fillet:14,wobble:3,goo:35};W.textFont="Satoshi",W.count=e.length,a&&(W.text="");let j={progress:0,launch:0,spread:0,spin:0,shift:0},Y={restingGap:0,window:"",scale:1,band:"wide"};try{i=new o.JeP({antialias:!0,alpha:!0})}catch(e){t?t(!0):console.error("[ring] could not create a WebGL context:",e);return}let X=window.matchMedia("(pointer: coarse)").matches;i.setPixelRatio(Math.min(window.devicePixelRatio,X?W.mobilePixelRatio:W.pixelRatio)),G.appendChild(i.domElement);let Q=new s.Z58,_=new s.qUd(-1,1,1,-1,-100,100),H=function(){let e=document.createElement("canvas");e.width=128*w.length,e.height=128;let a=e.getContext("2d");a.clearRect(0,0,e.width,e.height),a.fillStyle="#ffffff",a.font="700 84px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace",a.textAlign="center",a.textBaseline="middle";for(let e=0;e<w.length;e++)a.fillText(w[e],128*e+64,65.28);let t=new s.GOR(e);return t.colorSpace=s.jf0,t.minFilter=s.k6q,t.magFilter=s.k6q,t.generateMipmaps=!1,t.needsUpdate=!0,t}(),V=window.matchMedia("(prefers-reduced-motion: reduce)"),K={uResolution:{value:new s.I9Y(1,1)},uSize:{value:new s.I9Y(150,100)},uRadius:{value:W.radius},uCount:{value:W.count},uPos:{value:Array.from({length:32},()=>new s.I9Y)},uRot:{value:new Float32Array(32)},uScale:{value:Array.from({length:32},()=>new s.IUQ(0,0,1,0))},uLinkCount:{value:0},uLinkA:{value:Array.from({length:32},()=>new s.I9Y)},uLinkB:{value:Array.from({length:32},()=>new s.I9Y)},uLinkPar:{value:Array.from({length:32},()=>new s.IUQ)},uK:{value:W.goo},uWobble:{value:W.wobble},uTime:{value:0},uColor:{value:new s.Q1f("#0a0a0a")},uAtlas:{value:((r=new s.GYF(new Uint8Array([255,255,255,255]),1,1)).needsUpdate=!0,r)},uGrid:{value:new s.I9Y(1,1)},uBlend:{value:W.blend},uTextured:{value:0},uBandTop:{value:0},uBandBottom:{value:0},uGlass:{value:new s.IUQ},uFringe:{value:0},uSheen:{value:0},uMouse:{value:new s.IUQ},uMelt:{value:new s.IUQ},uAsciiTex:{value:H},uIntro:{value:new s.IUQ(1,1,12,0)},uCardParticles:{value:new s.IUQ(1,0,12,0)},uFocusParticlePos:{value:new s.I9Y},uFocusParticleBox:{value:new s.IUQ},uFocusParticles:{value:new s.IUQ},uFocusParticleMotion:{value:new s.I9Y},uTagTex:{value:new s.GYF(new Uint8Array([0,0,0,0]),1,1)},uTag:{value:new s.IUQ},uTagP:{value:new s.IUQ},uTagQ:{value:new s.IUQ},uPage:{value:new s.Q1f("#fafafa")}},J=new s.eaF(new s.bdM(1,1),new s.BKk({vertexShader:u,fragmentShader:c,uniforms:K,transparent:!0,depthWrite:!1}));J.renderOrder=10,Q.add(J);let Z=new s.YJl;Q.add(Z);let ee=(R=[],I=[],{build:()=>{B();let e=W.textSize,a=2*Math.min(window.devicePixelRatio,2),t=`${W.textWeight} ${e}px "${W.textFont}", ui-sans-serif, system-ui, sans-serif`,i=document.createElement("canvas").getContext("2d");i.font=t;let l=[...W.text],r=l.map(e=>i.measureText(e).width),o=W.textTracking*e,n=r.reduce((e,a)=>e+a,0)+o*(l.length-1),u=.25*e,c=1.3*e+2*u,d=-n/2;l.forEach((i,l)=>{let n=r[l];if(i.trim()){let l=n+2*u,r=document.createElement("canvas");r.width=Math.max(1,Math.ceil(l*a)),r.height=Math.max(1,Math.ceil(c*a));let o=r.getContext("2d");o.scale(a,a),o.font=t,o.textBaseline="alphabetic",o.fillStyle="#000",o.fillText(i,u,u+e);let h=new s.GOR(r);h.colorSpace=s.jf0,h.minFilter=s.k6q,h.magFilter=s.k6q,h.generateMipmaps=!1;let f=new s.BKk({vertexShader:x,fragmentShader:y,uniforms:{uTex:{value:h},uReveal:{value:0},uColor:{value:new s.Q1f(W.textColor)},uOpacity:{value:1}},transparent:!0,depthTest:!1,depthWrite:!1}),p=new s.eaF(new s.bdM(1,1),f);p.scale.set(l,c,1),p.position.set(d+n/2,0,0),p.renderOrder=0,Z.add(p),R.push(f.uniforms.uReveal),I.push(f.uniforms.uOpacity)}d+=n+o})},dispose:B=()=>{for(let e of[...Z.children])Z.remove(e),e.geometry.dispose(),e.material.uniforms.uTex.value?.dispose(),e.material.dispose();R=[],I=[]},get chars(){return R},get fades(){return I}}),ea=(U={sx:.5,sy:0},L=new Image,O=!1,D=null,{box:U,build:()=>{let e=2*Math.min(window.devicePixelRatio,2),a=document.createElement("canvas");a.width=Math.ceil(104*e),a.height=Math.ceil(40*e);let t=a.getContext("2d");t.scale(e,e),t.font=`${W.tagWeight} ${W.tagSize}px "${W.textFont}", ui-sans-serif, system-ui, sans-serif`,t.textBaseline="middle",t.fillStyle="#fff";let i=t.measureText(W.tagText).width,l=(104-(W.tagArrow+W.tagGap+i))*.5;if(t.fillText(W.tagText,l+W.tagArrow+W.tagGap,20),O){let e=(40-W.tagArrow)*.5;t.drawImage(L,l,e,W.tagArrow,W.tagArrow)}D?.dispose(),(D=new s.GOR(a)).colorSpace=s.jf0,D.minFilter=s.k6q,D.magFilter=s.k6q,D.generateMipmaps=!1,K.uTagTex.value=D},show:e=>{n.Ay.killTweensOf(U),e?(n.Ay.to(U,{sx:1,duration:.62,ease:"elastic.out(1, 0.5)"}),n.Ay.to(U,{sy:1,duration:.74,ease:"elastic.out(1, 0.42)"})):n.Ay.to(U,{sx:.5,sy:0,duration:.28,ease:"power3.in"})},load:e=>{L.onload=()=>{O=!0,e?.()},L.src="/arrow-top-right-svgrepo-com.svg"},dispose:()=>{n.Ay.killTweensOf(U),D?.dispose()}}),et=function(e,a,t=d){let{groups:i,list:l,loader:r,cut:s,live:o}=e,u=v("left",i,a),c=v("right",i,a),h=()=>{s?.setAttribute("values",`1 0 0 0 0
       0 1 0 0 0
       0 0 1 0 0
       0 0 0 ${a.nameEdge} ${-a.nameEdge*a.nameCut}`)};return{show:e=>{let a=t[e];a&&(u.set([String(e+1).padStart(2,"0"),a.name]),c.set([a.type,a.year]),o&&(o.textContent=`${a.name}. ${a.type}, ${a.year}.`))},style:({textK:e,tight:t,viewW:s})=>{let o=a.nameSize*e*(t?a.tightName:1),n=`${o}vw`,u=`${a.idxSize*e}vw`,c=`"${a.nameFont}", ui-sans-serif, system-ui, sans-serif`,d=`"${a.idxFont}", ui-sans-serif, system-ui, sans-serif`,f=`${a.nameWeight}`,m=`${a.idxWeight}`,g=3*o;for(let e of p){let l=i[e];if(!l?.box)continue;let r="right"===e,h=t&&!r;if(t&&r){l.box.style.display="none";continue}if(l.box.style.display="",l.box.style.width=`${h?a.tightMetaWidth:a.metaWidth}vw`,l.box.style.height=`${g}vw`,h){let e=g*s/100,t=o*s/100;l.box.style.top="auto",l.box.style.left="auto",l.box.style.right=`${a.tightNameRight}px`,l.box.style.bottom=`${a.tightNameBottom+.5*t-.5*e}px`,l.box.style.transform="none"}else l.box.style.top="",l.box.style.bottom="",l.box.style.transform="",l.box.style.left=r?"auto":`${a.metaLeft}vw`,l.box.style.right=r?`${a.metaRight}vw`:"auto";for(let e of[...l.layers,l.plain]){if(!e)continue;e.style.justifyContent=h||r?"flex-end":"flex-start";let t=e.firstElementChild;t.style.gap=`${r?a.metaGapR:a.metaGapL}vw`;let[i,l]=t.children;i.style.display=h?"none":"",i.style.fontFamily=r?c:d,i.style.fontSize=r?n:u,i.style.fontWeight=r?f:m,l.style.fontFamily=r?d:c,l.style.fontSize=r?u:n,l.style.fontWeight=r?m:f}}l&&(l.style.fontSize=`${a.listSize*e}vw`),r&&(r.style.bottom=`${a.loaderBottom}vh`,r.style.fontFamily=d,r.style.fontSize=u,r.style.fontWeight=m),h()},setThreshold:h,dispose:()=>{n.Ay.killTweensOf(u.m),n.Ay.killTweensOf(c.m)}}}({groups:E.current,list:null,loader:N,cut:z.current,live:q.current},W,e),ei=!1,el=0,er=!1,es=[],eo=function(e=h,a){let t=Math.ceil(Math.sqrt(e.length)),i=Math.ceil(e.length/t),l=document.createElement("canvas");l.width=512*t,l.height=i*f;let r=l.getContext("2d"),o=new s.GOR(l);o.flipY=!1,o.colorSpace=s.jf0,o.wrapS=s.ghU,o.wrapT=s.ghU,o.minFilter=s.$_I,o.magFilter=s.k6q,o.generateMipmaps=!0;let n=0,u=()=>a?.(n/e.length),c=(a,i)=>{let l,s;return(l=e[a],s=/^(data:|https?:\/\/|\/)/.test(l)?l:`/${l}`,new Promise((e,a)=>{let t=new Image;i&&(t.fetchPriority=i),t.onload=()=>e(t),t.onerror=()=>a(Error(`failed to load ${s}`)),t.src=s})).then(e=>{let i,l,s,o,n;return i=a%t*512,l=Math.floor(a/t)*f,s=Math.max(512/e.width,f/e.height),o=e.width*s,n=e.height*s,void(r.save(),r.beginPath(),r.rect(i,l,512,f),r.clip(),r.drawImage(e,i+(512-o)/2,l+(f-n)/2,o,n),r.restore())}).catch(e=>console.warn("[atlas]",e.message)).finally(()=>{n++,u()})},d=c(0,"high").then(()=>{o.needsUpdate=!0}),p=Promise.all([d,...e.slice(1).map((e,a)=>c(a+1,"low"))]).then(()=>{o.needsUpdate=!0});return u(),{texture:o,grid:[t,i],count:e.length,first:d,ready:p}}(e.map(e=>e.file),e=>{$||(el=e)});K.uAtlas.value.dispose(),eo.texture.anisotropy=i.capabilities.getMaxAnisotropy(),K.uAtlas.value=eo.texture,K.uGrid.value.set(eo.grid[0],eo.grid[1]);let en=eo.count,eu=(e,a=Math.round(W.imageOffset))=>en>0?((a-e)%en+en)%en:0;eo.first.then(()=>{$||(ei=!0)}),eo.ready.then(()=>{$||(el=1)});let ec=1,ed=1,eh={left:0,top:0},ef=1,ep=1,em=1,eg=1,ev=!1,ex=!1,ey=()=>et.style({textK:eg,tight:ex,viewW:ec}),ew=()=>{let e,a,t,l,r,s;ec=G.clientWidth,ed=G.clientHeight,i.setPixelRatio(Math.min(window.devicePixelRatio,X||ec<=W.tightAt?W.mobilePixelRatio:W.pixelRatio)),e=ec/Math.max(1,W.refWidth),a=ed/Math.max(1,W.refHeight),t=e*(1-W.fitHeight)+Math.min(e,a)*W.fitHeight,ef=Math.min(W.maxScale,Math.max(W.minScale,t)),l=ec<=W.narrowAt,r=ec<=W.tightAt,ev=l,ex=r,ep=l?W.narrowPlane:1,em=(l?W.narrowRadius:1)*(r?W.tightRadius:1),eg=l?W.narrowText:1,Y.window=`${Math.round(ec)} x ${Math.round(ed)}`,Y.scale=Math.round(1e3*ef)/1e3,Y.band=r?"tight":l?"narrow":"wide",s=ef*eg*(r?W.tightSplit:1),Z.scale.set(s,s,1),i.setSize(ec,ed),_.left=-ec/2,_.right=ec/2,_.top=ed/2,_.bottom=-ed/2,_.updateProjectionMatrix(),J.scale.set(ec,ed,1),K.uResolution.value.set(ec,ed);let o=i.domElement.getBoundingClientRect();eh.left=o.left,eh.top=o.top},eb=()=>{ew(),ey()};ew(),window.addEventListener("resize",eb);let eM={x:0,y:0},eP=0,eT=!1,eS=0,eA=!1,ek=0,eC=0,eR=!1,eF=0,eq=0,ez=!1,eE=0,eI=0,eB=0,eU=e=>{let a=e.clientX-eh.left-eM.x;return Math.atan2(-(e.clientY-eh.top-eM.y),a)},eL=()=>{ez&&(n.Ay.killTweensOf(j),ez=!1)},eO={x:0,y:0,inside:!1,seeded:!1},eD={x:0,y:0,amt:0,wake:0},eG=!1,eN=!1,e$=0,eW=()=>{clearTimeout(e$),e$=0,eN=!1},ej=e=>{eG="touch"===e.pointerType,eO.x=e.clientX-eh.left-.5*ec,eO.y=.5*ed-(e.clientY-eh.top),eO.inside=!0,eO.seeded||(eO.seeded=!0,eD.x=eO.x,eD.y=eO.y)},eY=()=>{eO.inside=!1},eX=e=>{if(!eT)return;e.preventDefault();let a=Math.abs(e.deltaX)>Math.abs(e.deltaY)?e.deltaX:e.deltaY;eL(),eR=!1,eS+=a*W.scrollSpeed,eS=Math.max(-W.maxSpeed,Math.min(W.maxSpeed,eS))},eQ=e=>{eE=0,eI=e.clientX,eB=e.clientY,ej(e),eT&&(eL(),eG&&(clearTimeout(e$),e$=setTimeout(()=>{eN=!0},1e3*W.touchHold)),eA=!0,eR=!1,eS=0,ek=eU(e),eC=performance.now(),i.domElement.setPointerCapture?.(e.pointerId))},e_=e=>{if(ej(e),eE+=Math.abs(e.clientX-eI)+Math.abs(e.clientY-eB),eI=e.clientX,eB=e.clientY,eG&&!eN&&eE>W.touchSlop&&eW(),!eA)return;let a=eU(e),t=a-ek;t>Math.PI&&(t-=b),t<-Math.PI&&(t+=b);let i=t*W.dragSpeed;j.spin+=i;let l=performance.now();if("hidden"===document.visibilityState){ad=l;return}X&&eT&&!eA&&!ez&&0===eS&&l-ad<1e3/W.mobileIdleFPS||(eS=i/(Math.max(8,l-eC)/1e3),ek=a,eC=l)},eH=e=>{ej(e),eW(),eA&&(eA=!1,i.domElement.releasePointerCapture?.(e.pointerId))},eV=()=>{!eT||eE>=5||aa<0||(a=>{let t=b/Math.round(W.count),i=eP-W.seed*P-k(a)*t,l=i+Math.round((j.spin-i)/b)*b,r=Math.abs(l-j.spin)/t;if(r<.01){let t=e[eu(k(a))];t?.slug&&m.push("/works/"+t.slug+(t.frame?"#frame-"+t.frame:""));return}eS=0,eR=!1,ez=!0,n.Ay.killTweensOf(j),n.Ay.to(j,{spin:l,duration:W.pickTime*Math.sqrt(Math.max(1,r)),ease:W.pickEase,onComplete:()=>{ez=!1}})})(aa)};G.addEventListener("wheel",eX,{passive:!1}),G.addEventListener("pointerdown",eQ),G.addEventListener("pointermove",e_),G.addEventListener("pointerup",eH),G.addEventListener("pointercancel",eH),G.addEventListener("pointerleave",eY),G.addEventListener("click",eV);let eK={shown:0},eJ=new Float32Array(32),eZ=new Float32Array(32),e0=[],e1=Array.from({length:32},()=>new s.I9Y),e2=new Float32Array(32),e5=new Float32Array(32),e3=new Float32Array(32),e4=new Float32Array(32),e6=new Float32Array(32),e8=new s.I9Y,e9=e=>Math.max(.05,1+W.swell*e2[e]-W.sideScale*e6[e]),e7=-1,ae=-1,aa=-1,at=!1,ai=-1,al=0,ar=0,as=0;ea.build(),ea.load(()=>{$||ea.build()}),ey();let ao=null,an=()=>{$||ao||(ee.build(),ea.build(),ey(),ao?.kill(),ao=(()=>{eT=!1,ae=-1,eS=0,eA=!1,eR=!1,ai=-1,al=0,ar=0,K.uFocusParticles.value.x=0,eL();let e=++as;N&&n.Ay.set(N,{opacity:+!er});let a=n.Ay.timeline({delay:.25,onComplete:()=>{eT=!0}}),t=W.assemble&&ec>W.assembleFrom&&!V.matches;a.fromTo(j,{progress:0,launch:0,spread:0,spin:0,shift:0},{progress:1,duration:t?W.assembleTime:.65,ease:t?W.assembleEase:"power1.out"}),a.addPause(">",()=>{let t;t=()=>{n.Ay.delayedCall(W.holdAfter,()=>{!$&&e===as&&(a.resume(),N&&n.Ay.to(N,{opacity:0,duration:W.loaderOut,ease:"power2.in"}))})},er?t():es.push(t)}),a.to(j,{launch:1,duration:W.launchTime,ease:"power2.inOut"});let i=a.duration()-.15;a.to(j,{spread:1,duration:W.spreadTime,ease:W.spreadEase},i);let l=i+W.stageAt*W.spreadTime;a.to(j,{spin:W.spinTurns*b,duration:W.spinTime,ease:W.spinEase},l+W.spinDelay),a.to(j,{shift:1,duration:W.moveTime,ease:W.moveEase},l+W.moveDelay);let r=i+W.textAt*W.spreadTime;if(ee.chars.length&&a.fromTo(ee.chars,{value:0},{value:1,duration:W.textTime,ease:W.textEase,stagger:W.textStagger},r),W.textOut&&ee.fades.length){let e=Math.max(l+W.spinDelay+W.spinTime,l+W.moveDelay+W.moveTime);a.fromTo(ee.fades,{value:1},{value:0,duration:W.textOutTime,ease:W.textOutEase,stagger:W.textStagger},Math.max(0,e+W.textOutAt))}return a})())},au=setTimeout(an,3e3);Promise.all([document.fonts?.ready??Promise.resolve(),eo.first]).then(an).catch(an);let ac=performance.now(),ad=ac;return i.setAnimationLoop(()=>{let e,a,t,l=performance.now(),r=Math.min(.05,(l-ad)/1e3);if(ad=l,K.uTime.value=(l-ac)*.001,eT&&!eA&&!ez){j.spin+=eS*r,eS*=Math.pow(W.damping,60*r);let e=0;if(W.snap){let a=b/Math.round(W.count),t=Math.max(.01,-(60*Math.log(W.damping))),i=Math.max(W.snapFrom,t*a*.5),l=4.8/Math.max(.05,W.snapTime);if(!eR&&Math.abs(eS)<i){let e=j.spin+eS/t,i=W.seed*P-eP;eF=Math.round((e+i)/a)*a-i,eq=Math.max(Math.abs(eS),.5*a*l),eR=!0}if(eR){e=eF-j.spin;let a=Math.max(-eq,Math.min(eq,e*l));eS+=(a-eS)*T(l*r)}}else eR=!1;.0015>Math.abs(eS)&&8e-4>Math.abs(e)&&(eS=0,j.spin+=e)}let s=Math.min(el,T(j.progress));eK.shown+=(s-eK.shown)*C(r,W.loaderChase);let o=Math.min(100,Math.max(1,Math.round(100*eK.shown)));if(N&&(N.textContent=String(o).padStart(3,"0")),!er&&o>=100){for(let e of(er=!0,es))e();es.length=0}e=W.hover&&(eG?eN:eO.inside)&&eO.seeded&&eT,eD.amt+=(!!e-eD.amt)*C(r,.12),a=C(r,W.lag),eD.x+=(eO.x-eD.x)*a,eD.y+=(eO.y-eD.y)*a,t=Math.hypot(eO.x-eD.x,eO.y-eD.y),eD.wake=Math.max(eD.wake*Math.pow(.94,60*r),T(t/(2600*Math.max(r,.001)))),K.uMouse.value.set(eD.x,eD.y,eD.amt,W.melt*ef),K.uMelt.value.set(W.meltReach*ef,W.wave*ef*eD.wake*eD.amt,W.waveFreq,W.waveSpeed),(e=>{let a,t=Math.round(W.count);K.uCount.value=t;let i=b/t,l=T(j.spread),r=ev?W.narrowEndScale:W.endScale,s=ex?W.tightPosX:ev?W.narrowPosX:W.posX,o=T(j.shift),n=(1+(r-1)*o)*ef,u=s*ec*.5*o,c=W.posY*ed*.5*o,d=W.assemble&&ec>W.assembleFrom&&!V.matches,h=d?1+(W.assembleCardScale-1)*(1-A(.05,.82,j.launch)):1;eM.x=.5*ec+u,eM.y=.5*ed-c,eP=0!==u||0!==c?Math.atan2(-c,-u):0;let f=W.planeSize*ep*n*h,p=f/1.5;K.uSize.value.set(f,p),K.uRadius.value=W.radius*ep*n;let m=W.radial?p:f,g=W.radial?f:p,v=W.ringRadius*em*n,x=2*v*Math.sin(i/2)-m;Y.restingGap=Math.round(x/n*10)/10;let y=Math.max(1,x),w=Math.max(1,Math.abs(k(t-1))),R=Math.max(.1,.94-W.stagger);eZ[0]=0;for(let e=1;e<=w;e++){let a=T((l-(.06+(e-1)/w*W.stagger))/R),t=a*a*(3-2*a);eJ[e]=t,eZ[e]=eZ[e-1]+t}let F=W.seed*P,q=(a=T(j.launch))<.5?4*a*a*a:1-Math.pow(-2*a+2,3)/2,z=v*q;e0.length=0;let E=eD.amt>.001,I=Math.max(1,W.reach*f),B=Math.max(1,W.sideReach*f),U=C(e,W.grab),L=C(e,W.release),O=-1,D=1e9,N=0,$=Math.round(W.imageOffset),X=eO.inside&&eO.seeded&&eT,Q=-1,_=E?aa:-1;for(let e=0;e<t;e++){let a=k(e),t=Math.abs(a),l=0===e?T(j.progress):eJ[t],r=eu(a,$),s=F+Math.sign(a)*i*eZ[t]+j.spin,o=Math.cos(s)*z+u,n=Math.sin(s)*z+c;e1[e].set(o,n);let h=s-eP,m=Math.abs(Math.atan2(Math.sin(h),Math.cos(h)));m<D&&(D=m,O=e,N=r);let g=0,v=0,x=0;if(E){let e=eD.x-o,a=eD.y-n,t=Math.hypot(e,a);if((g=A(I,.22*I,t)*eD.amt*l)>1e-4&&t>1e-4){let i=W.pull*ef*g/t;v=e*i,x=a*i}}let y=g>e2[e]?U:L;e2[e]+=(g-e2[e])*y,e5[e]+=(v-e5[e])*y,e3[e]+=(x-e3[e])*y;let w=0;_>=0&&e!==_&&(w=A(B,.2*B,Math.hypot(e8.x-o,e8.y-n))*l),e6[e]+=(w-e6[e])*(w>e6[e]?U:L);let b=0,P=0;if(e6[e]>1e-4){let a=o-e8.x,t=n-e8.y,i=Math.hypot(a,t);if(i>1e-4){let l=W.sidePush*ef*e6[e]/i;b=a*l,P=t*l}}K.uPos.value[e].set(o+e5[e]+b,n+e3[e]+P),K.uRot.value[e]=(W.radial?s:s+M)*q;let C=0===e?S(T(d?(l-.5)/.46:l/.7)):S(T(l/.34)),R=0===e?S(T(d?(l-.58)/.38:(l-.18)/.74)):S(T((l-.06)/.36)),G=e9(e);if(K.uScale.value[e].set(C*G,R*G,1-W.sideDim*e6[e],r),X&&Q<0){let a=K.uRot.value[e],t=eD.x-(o+e5[e]+b),i=eD.y-(n+e3[e]+P),l=Math.cos(a),r=Math.sin(a);Math.abs(t*l+i*r)<=.5*f*C*G&&Math.abs(-t*r+i*l)<=.5*p*R*G&&(Q=e)}e0.push(e)}for(let e=t;e<32;e++)K.uScale.value[e].set(0,0,1,0),e2[e]=0,e5[e]=0,e3[e]=0,e6[e]=0;aa=Q;let H=Q>=0?"true":"false";G.dataset.cardHovered!==H&&(G.dataset.cardHovered=H);let J=W.focusParticles&&ec>W.focusParticleFrom&&!eG&&eT&&l>.995?aa:-1;ai<0&&J>=0&&(ai=J,ar=0);let Z=ai>=0&&ai===J,ee=Z?W.focusParticleEnter:W.focusParticleExit;if(al+=(!!Z-al)*C(e,ee),!V.matches&&ai>=0&&(ar+=e*(Z?W.focusParticleDrift:-W.focusParticleOut)),!Z&&al<.015&&(ai=J,al=0,ar=0),ai>=0){let e=K.uPos.value[ai],a=K.uScale.value[ai],t=.5*f*a.x,i=.5*p*a.y,l=Math.min(t,i),r=A(.3,1,Math.min(a.x,a.y)),s=Math.min(l,l+(K.uRadius.value-l)*r);K.uFocusParticlePos.value.copy(e),K.uFocusParticleBox.value.set(t,i,s,K.uRot.value[ai])}K.uFocusParticles.value.set(al,W.focusParticleReach*ef,Math.max(6,W.focusParticleCell*ef),W.focusParticleOpacity),K.uFocusParticleMotion.value.set(ar,+!V.matches);let et=aa>=0&&!eG&&ec>W.tagFrom;et!==at&&(at=et,ea.show(et)),aa>=0&&e8.copy(e1[aa]),K.uTag.value.set(eD.x+W.tagX,eD.y+W.tagY,ea.box.sx,ea.box.sy),K.uTagP.value.set(52,20,20,W.tagRefract),K.uTagQ.value.set(W.tagFrost,W.tagRim,0,0),O>=0&&en>0&&N!==e7&&(e7=N),e0.sort((e,a)=>k(e)-k(a));let el=.5*g*W.thread,er=Math.min(l>.995&&t>2?t:t-1,32);for(let e=0;e<er;e++){let a=e0[e],i=e0[(e+1)%t],l=K.uPos.value[a],r=K.uPos.value[i],s=K.uScale.value[a],o=K.uScale.value[i],u=(W.radial?s.y:s.x)/e9(a),c=(W.radial?o.y:o.x)/e9(i),d=T((e1[a].distanceTo(e1[i])-.5*m*(u+c))/y),h=0;if(E&&W.web>1e-4){let e=(l.x+r.x)*.5,a=(l.y+r.y)*.5,t=Math.max(1,W.webReach*f);h=A(t,.15*t,Math.hypot(eD.x-e,eD.y-a))*eD.amt}e4[e]+=(h-e4[e])*(h>e4[e]?U:L);let p=el*Math.max(Math.pow(1-d,W.thin),W.web*e4[e])-W.dissolve,g=p*(1-(1-W.pinch)*A(0,.7,d));K.uLinkA.value[e].copy(l),K.uLinkB.value[e].copy(r),K.uLinkPar.value[e].set(p,g,W.sag*n*Math.pow(d,1.5),Math.min(W.fillet*n*A(0,.35,d),1.5*Math.max(g,0)))}for(let e=er;e<32;e++)K.uLinkPar.value[e].set(-100,-100,0,0);K.uLinkCount.value=er,K.uK.value=W.goo*ep*ef,K.uWobble.value=W.wobble*ef*(1-A(.2,.95,j.progress)),K.uTextured.value=W.textured&&ei?1:0,K.uBlend.value=Math.max(.5,W.blend*ep*n),K.uIntro.value.set(d?T(j.progress):1,W.assembleSpread,Math.max(7,W.assembleCell*ef),d?W.assembleOpacity:0),K.uCardParticles.value.set(T(j.launch),W.assembleHaloReach*ef,Math.max(7,W.assembleCell*ef),d?W.assembleHaloOpacity:0);let es=W.glass;K.uBandTop.value=es?W.bandTop*ed:0,K.uBandBottom.value=es?W.bandBottom*ed:0,K.uGlass.value.set(W.refract,W.squeeze,W.ripple,W.rippleFreq),K.uFringe.value=es?W.fringe:0,K.uSheen.value=es?W.sheen:0})(r),eT&&!eA&&!ez&&0===eS&&e7>=0&&e7!==ae&&(ae=e7,et.show(e7)),i.render(Q,_)}),()=>{$=!0,clearTimeout(e$),clearTimeout(au),i.setAnimationLoop(null),delete G.dataset.cardHovered,window.removeEventListener("resize",eb),G.removeEventListener("wheel",eX),G.removeEventListener("pointerdown",eQ),G.removeEventListener("pointermove",e_),G.removeEventListener("pointerup",eH),G.removeEventListener("pointercancel",eH),G.removeEventListener("pointerleave",eY),G.removeEventListener("click",eV),ao?.kill(),n.Ay.killTweensOf(ee.chars),n.Ay.killTweensOf(ee.fades),et.dispose(),ea.dispose(),ee.dispose(),l?.destroy(),J.geometry.dispose(),J.material.dispose(),K.uAtlas.value?.dispose(),K.uAsciiTex.value?.dispose(),K.uTagTex.value?.dispose(),i.dispose(),i.forceContextLoss(),i.domElement.remove()}},[a,e,m,t]),(0,i.jsxs)(i.Fragment,{children:[(0,i.jsx)("div",{ref:g,className:"fixed inset-0 touch-none"}),[{side:"left",justify:"flex-start"},{side:"right",justify:"flex-end"}].map(({side:e,justify:a})=>{let t=(0,i.jsxs)("span",{className:"flex items-baseline whitespace-nowrap",children:[(0,i.jsx)("span",{}),(0,i.jsx)("span",{})]});return(0,i.jsxs)("div",{ref:a=>{E.current[e].box=a},"aria-hidden":"true",className:"pointer-events-none fixed top-1/2 z-10 -translate-y-1/2 tracking-[-0.01em] text-[#0a0a0a]",children:[(0,i.jsx)("span",{ref:a=>{E.current[e].goo=a},className:"absolute inset-0",style:{willChange:"filter"},children:[0,1].map(l=>(0,i.jsx)("span",{ref:a=>{E.current[e].layers[l]=a},className:"absolute inset-0 flex items-center",style:{justifyContent:a},children:t},l))}),(0,i.jsx)("span",{ref:a=>{E.current[e].plain=a},className:"absolute inset-0 flex items-center",style:{justifyContent:a},children:t})]},e)}),(0,i.jsx)("div",{ref:F,"aria-hidden":"true",className:"pointer-events-none fixed left-1/2 z-10 -translate-x-1/2 tracking-[-0.01em] text-[#0a0a0a]"}),(0,i.jsx)("div",{ref:q,"aria-live":"polite",className:"sr-only"}),(0,i.jsx)("svg",{"aria-hidden":"true",className:"pointer-events-none absolute h-0 w-0",focusable:"false",children:(0,i.jsx)("defs",{children:(0,i.jsx)("filter",{id:"name-goo",x:"-20%",y:"-100%",width:"140%",height:"300%",colorInterpolationFilters:"sRGB",children:(0,i.jsx)("feColorMatrix",{ref:z,in:"SourceGraphic",type:"matrix",values:"1 0 0 0 0\n                      0 1 0 0 0\n                      0 0 1 0 0\n                      0 0 0 255 -140"})})})})]})}}}]);