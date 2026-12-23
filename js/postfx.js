// 胖胖群岛电影级后处理与四档自适应画质管线（对标《胖胖点灯》美学，100% 兼容 iOS / Android / 桌面 WebGL）
// 包含：多级降采样柔光泛光 (Mip-Chain Bloom)、海面落日丁达尔暖阳辉光、保护真猫白毛的胶片微调色与自适应帧率守护

import * as T from './vendor/three.module.min.js';

export const QUALITY_ORDER = ['low', 'mid', 'high', 'ultra'];

export const QUALITY_TIERS = {
  low: {
    id: 'low',
    name: '流畅',
    note: '省电稳帧',
    dprCap: 1.3,
    shadows: false,
    softShadow: false,
    shadowSize: 1024,
    post: false,
    bloom: 0,
    sunGlow: 0,
    msaa: 0,
    grassCount: 650,
  },
  mid: {
    id: 'mid',
    name: '标准',
    note: '均衡清晰',
    dprCap: 1.65,
    shadows: true,
    softShadow: false,
    shadowSize: 1024,
    post: true,
    bloom: 0.42,
    sunGlow: 0.22,
    msaa: 0,
    grassCount: 1500,
  },
  high: {
    id: 'high',
    name: '精细',
    note: '柔光电影感',
    dprCap: 2.0,
    shadows: true,
    softShadow: true,
    shadowSize: 2048,
    post: true,
    bloom: 0.56,
    sunGlow: 0.36,
    msaa: 4,
    grassCount: 2800,
  },
  ultra: {
    id: 'ultra',
    name: '极致',
    note: '满血毛发与光影',
    dprCap: 2.35,
    shadows: true,
    softShadow: true,
    shadowSize: 2048,
    post: true,
    bloom: 0.66,
    sunGlow: 0.45,
    msaa: 4,
    grassCount: 4200,
  },
};

export function isMobileDevice() {
  if (typeof window === 'undefined') return false;
  const coarse = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
  const narrow = Math.min(window.innerWidth || 9999, window.innerHeight || 9999) <= 820;
  const ua = (typeof navigator !== 'undefined' && navigator.userAgent) || '';
  return Boolean(coarse || (narrow && /Android|iPhone|iPad|iPod|Mobile|MicroMessenger/i.test(ua)));
}

export function detectOptimalQuality(renderer) {
  const mobile = isMobileDevice();
  let gpu = '';
  try {
    const gl = renderer?.getContext?.();
    const ext = gl?.getExtension?.('WEBGL_debug_renderer_info');
    if (ext) gpu = String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || '');
  } catch (_) {}

  if (/swiftshader|llvmpipe|basic render|software/i.test(gpu)) {
    return 'low';
  }

  if (mobile) {
    const mem = (typeof navigator !== 'undefined' && navigator.deviceMemory) || 4;
    const isModernApple = /Apple GPU/i.test(gpu) && (window.screen?.height || 0) >= 812;
    if (mem < 4 && !isModernApple) return 'low';
    return 'mid';
  }

  if (/RTX|RX\s?[6-9]\d{3}|Radeon Pro|Apple M[1-9]/i.test(gpu)) {
    return 'ultra';
  }
  if (/Intel|UHD|HD Graphics/i.test(gpu) && !/Iris Xe|Arc/i.test(gpu)) {
    return 'mid';
  }
  return 'high';
}

const QUAD_VS = `
  precision highp float;
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

export class IslandPostPipeline {
  constructor(renderer) {
    this.renderer = renderer;
    this.supported = true;
    this.enabled = true;
    this.width = 4;
    this.height = 4;
    this.sunScreen = new T.Vector2(0.25, 0.78);
    this.sunVisible = 1.0;
    this.nightLevel = 0.0;
    this.bloomStrength = 0.5;
    this.sunGlowStrength = 0.32;

    try {
      const isGL2 = Boolean(renderer.capabilities?.isWebGL2);
      const gl = renderer.getContext();
      const canHalfFloat =
        isGL2 &&
        Boolean(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'));

      if (!canHalfFloat) {
        this.supported = false;
        return;
      }

      this.rtType = T.HalfFloatType;
      this.mobile = isMobileDevice();

      this.mainRT = new T.WebGLRenderTarget(4, 4, {
        type: this.rtType,
        depthBuffer: true,
        stencilBuffer: false,
        samples: !this.mobile && isGL2 && canHalfFloat ? 4 : 0,
      });

      const makeMip = () =>
        new T.WebGLRenderTarget(4, 4, {
          type: this.rtType,
          depthBuffer: false,
          stencilBuffer: false,
          minFilter: T.LinearFilter,
          magFilter: T.LinearFilter,
        });

      this.mipA = [makeMip(), makeMip(), makeMip()];
      this.mipB = [makeMip(), makeMip(), makeMip()];

      this.orthoScene = new T.Scene();
      this.orthoCam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
      this.quad = new T.Mesh(new T.PlaneGeometry(2, 2));
      this.quad.frustumCulled = false;
      this.orthoScene.add(this.quad);

      // Pass 1: 高阈值高光提取（严格保护真猫奶白毛发漫反射 <=0.86 不泛白，仅提取阳光波光/灯塔/窗户/月光罐头）
      this.brightMat = new T.ShaderMaterial({
        depthTest: false,
        depthWrite: false,
        uniforms: {
          tDiffuse: { value: null },
          texel: { value: new T.Vector2(1 / 512, 1 / 512) },
          threshold: { value: 0.85 },
        },
        vertexShader: QUAD_VS,
        fragmentShader: `
          precision highp float;
          varying vec2 vUv;
          uniform sampler2D tDiffuse;
          uniform vec2 texel;
          uniform float threshold;
          void main() {
            vec3 acc = vec3(0.0);
            vec3 s0 = texture2D(tDiffuse, vUv + vec2(-0.75, -0.75) * texel).rgb;
            vec3 s1 = texture2D(tDiffuse, vUv + vec2( 0.75, -0.75) * texel).rgb;
            vec3 s2 = texture2D(tDiffuse, vUv + vec2(-0.75,  0.75) * texel).rgb;
            vec3 s3 = texture2D(tDiffuse, vUv + vec2( 0.75,  0.75) * texel).rgb;
            vec3 c = min((s0 + s1 + s2 + s3) * 0.25, vec3(3.5));
            float lum = max(c.r, max(c.g, c.b));
            float knee = smoothstep(threshold, threshold + 0.42, lum);
            acc = c * knee;
            gl_FragColor = vec4(acc, 1.0);
          }
        `,
      });

      // Pass 2: 5-tap 高效率可分离高斯模糊
      this.blurMat = new T.ShaderMaterial({
        depthTest: false,
        depthWrite: false,
        uniforms: {
          tDiffuse: { value: null },
          stepDir: { value: new T.Vector2(1 / 512, 0) },
        },
        vertexShader: QUAD_VS,
        fragmentShader: `
          precision highp float;
          varying vec2 vUv;
          uniform sampler2D tDiffuse;
          uniform vec2 stepDir;
          void main() {
            vec4 c = texture2D(tDiffuse, vUv) * 0.227027;
            c += (texture2D(tDiffuse, vUv + stepDir * 1.384615) + texture2D(tDiffuse, vUv - stepDir * 1.384615)) * 0.316216;
            c += (texture2D(tDiffuse, vUv + stepDir * 3.230769) + texture2D(tDiffuse, vUv - stepDir * 3.230769)) * 0.070270;
            gl_FragColor = c;
          }
        `,
      });

      // Pass 3: 多尺度柔光合成 + 太阳方向丁达尔体积暖辉 + 海岛通透暖调色 + 轻柔镜头暗角
      this.compMat = new T.ShaderMaterial({
        depthTest: false,
        depthWrite: false,
        uniforms: {
          tScene: { value: this.mainRT.texture },
          tBloom0: { value: this.mipA[0].texture },
          tBloom1: { value: this.mipA[1].texture },
          tBloom2: { value: this.mipA[2].texture },
          bloomStrength: { value: 0.5 },
          sunPos: { value: new T.Vector2(0.25, 0.78) },
          sunGlow: { value: 0.32 },
          night: { value: 0.0 },
          aspect: { value: 1.0 },
        },
        vertexShader: QUAD_VS,
        fragmentShader: `
          precision highp float;
          varying vec2 vUv;
          uniform sampler2D tScene;
          uniform sampler2D tBloom0;
          uniform sampler2D tBloom1;
          uniform sampler2D tBloom2;
          uniform float bloomStrength;
          uniform vec2 sunPos;
          uniform float sunGlow;
          uniform float night;
          uniform float aspect;

          void main() {
            vec3 base = texture2D(tScene, vUv).rgb;

            // 三级金字塔柔光叠加（近处清透光边 + 远处梦幻柔雾光晕）
            vec3 bloom = texture2D(tBloom0, vUv).rgb * 0.38
                       + texture2D(tBloom1, vUv).rgb * 0.48
                       + texture2D(tBloom2, vUv).rgb * 0.58;
            vec3 col = base + bloom * bloomStrength * mix(0.75, 1.22, night);

            // 屏幕空间暖阳/月光丁达尔大气散射辉光
            vec2 delta = (vUv - sunPos) * vec2(aspect, 1.0);
            float dist = length(delta);
            vec3 rayTint = mix(vec3(1.0, 0.88, 0.62), vec3(0.58, 0.74, 1.0), night);
            float scatter = exp(-dist * 2.85) * 0.24 + exp(-dist * 7.5) * 0.16;
            col += rayTint * scatter * sunGlow;

            // 柔和肩部高光防过曝压缩（仅对 >0.82 强光平滑收敛，保持胖胖毛色原汁原味）
            float peak = max(col.r, max(col.g, col.b));
            col = mix(col, 1.0 - exp(-col * 1.18), smoothstep(0.78, 1.45, peak));

            // 自然通透色彩微润色 (+5% 鲜活度)
            float luma = dot(col, vec3(0.299, 0.587, 0.114));
            col = mix(vec3(luma), col, 1.055);

            // 极轻柔电影画框边缘暗角
            vec2 vigUv = vUv - 0.5;
            col *= 1.0 - dot(vigUv, vigUv) * mix(0.18, 0.32, night);

            col = clamp(col, 0.0, 1.0);
            // 线性转 sRGB 输出（mainRT 渲染时线性存储，最终输出精准还原 sRGB）
            vec3 srgb = mix(
              col * 12.92,
              1.055 * pow(col, vec3(0.4166667)) - 0.055,
              step(0.0031308, col)
            );
            gl_FragColor = vec4(srgb, 1.0);
          }
        `,
      });
    } catch (err) {
      console.warn('后处理管线自动降级为原生直出渲染：', err);
      this.supported = false;
    }
  }

  configure(tierConfig) {
    if (!this.supported) return;
    this.enabled = Boolean(tierConfig.post);
    this.bloomStrength = tierConfig.bloom || 0;
    this.sunGlowStrength = tierConfig.sunGlow || 0;

    const isGL2 = Boolean(this.renderer.capabilities?.isWebGL2);
    const targetSamples = !this.mobile && isGL2 && this.rtType === T.HalfFloatType ? tierConfig.msaa || 0 : 0;
    if (this.mainRT && this.mainRT.samples !== targetSamples) {
      this.mainRT.samples = targetSamples;
      this.mainRT.dispose();
    }
  }

  setSize(pixelW, pixelH) {
    if (!this.supported) return;
    const w = Math.max(4, Math.floor(pixelW));
    const h = Math.max(4, Math.floor(pixelH));
    if (w === this.width && h === this.height) return;
    this.width = w;
    this.height = h;

    this.mainRT.setSize(w, h);
    for (let i = 0; i < 3; i++) {
      const div = 2 << i; // 1/2, 1/4, 1/8
      const mw = Math.max(2, Math.floor(w / div));
      const mh = Math.max(2, Math.floor(h / div));
      this.mipA[i].setSize(mw, mh);
      this.mipB[i].setSize(mw, mh);
    }
  }

  // 更新太阳/月亮世界坐标在屏幕上的投影，用于驱动自然丁达尔辉光
  updateAtmosphere(camera, sunWorldPos, nightLevel = 0) {
    this.nightLevel = nightLevel;
    if (!sunWorldPos || !camera) return;
    const projected = sunWorldPos.clone().project(camera);
    if (projected.z < 1.0) {
      this.sunScreen.set(projected.x * 0.5 + 0.5, projected.y * 0.5 + 0.5);
      const offscreenFade =
        1 -
        T.MathUtils.smoothstep(
          Math.max(Math.abs(projected.x), Math.abs(projected.y)),
          0.95,
          1.65
        );
      this.sunVisible = offscreenFade;
    } else {
      this.sunVisible = 0;
    }
  }

  render(scene, camera) {
    if (!this.supported || !this.enabled) {
      this.renderer.setRenderTarget(null);
      this.renderer.render(scene, camera);
      return;
    }

    // 1. 将 3D 场景渲染至线性 HalfFloat 主缓冲
    this.renderer.setRenderTarget(this.mainRT);
    this.renderer.render(scene, camera);

    // 2. 提取高光并逐级高斯模糊
    this.brightMat.uniforms.tDiffuse.value = this.mainRT.texture;
    this.brightMat.uniforms.texel.value.set(1 / this.width, 1 / this.height);
    this.brightMat.uniforms.threshold.value = 0.86 - this.nightLevel * 0.16;
    this._blit(this.brightMat, this.mipA[0]);

    for (let i = 0; i < 3; i++) {
      const src = i === 0 ? this.mipA[0] : this.mipA[i - 1];
      const w = this.mipA[i].width;
      const h = this.mipA[i].height;

      if (i > 0) {
        this.blurMat.uniforms.tDiffuse.value = src.texture;
        this.blurMat.uniforms.stepDir.value.set(1 / w, 0);
        this._blit(this.blurMat, this.mipB[i]);
      } else {
        this.blurMat.uniforms.tDiffuse.value = this.mipA[0].texture;
        this.blurMat.uniforms.stepDir.value.set(1 / w, 0);
        this._blit(this.blurMat, this.mipB[0]);
      }

      this.blurMat.uniforms.tDiffuse.value = this.mipB[i].texture;
      this.blurMat.uniforms.stepDir.value.set(0, 1 / h);
      this._blit(this.blurMat, this.mipA[i]);
    }

    // 3. 合成输出至屏幕画布
    this.compMat.uniforms.tScene.value = this.mainRT.texture;
    this.compMat.uniforms.bloomStrength.value = this.bloomStrength;
    this.compMat.uniforms.sunPos.value.copy(this.sunScreen);
    this.compMat.uniforms.sunGlow.value = this.sunGlowStrength * this.sunVisible;
    this.compMat.uniforms.night.value = this.nightLevel;
    this.compMat.uniforms.aspect.value = this.width / Math.max(1, this.height);

    this.renderer.setRenderTarget(null);
    this.quad.material = this.compMat;
    this.renderer.render(this.orthoScene, this.orthoCam);
  }

  _blit(material, target) {
    this.renderer.setRenderTarget(target);
    this.quad.material = material;
    this.renderer.render(this.orthoScene, this.orthoCam);
  }
}
