# 🐾 胖胖海滨跑酷 & 晴空飞跃 · Punpun 3D Arcade

<p align="center">
  <a href="https://arcade.punpunmaau.com/">
    <img src="./assets/sticker.jpg" alt="胖胖海滨跑酷 & 晴空飞跃" width="210" />
  </a>
</p>

> **真猫「胖胖 (punpunmaau)」实拍三维毛发雕塑模型 × 胖胖群岛海滨灯塔世界！**  
> 囊括 **海滨灯塔跑酷**（慢速起步、随分渐进提速、叮叮车木栈登顶）与 **晴空海湾飞跃**（竹蜻蜓穿越灯塔航标）双模式，Cloudflare 全球边缘加速，手机与电脑浏览器全屏秒开即玩。

<p align="center">
  <a href="https://arcade.punpunmaau.com/?mode=run">
    <img src="https://img.shields.io/badge/%F0%9F%8F%83_%E7%8E%A9%E3%80%8C%E6%B5%B7%E6%BB%A8%E8%83%96%E8%83%96%E8%B7%91%E9%85%B7%E3%80%8D-arcade.punpunmaau.com-dc3f22?style=for-the-badge" alt="海滨跑酷直达" />
  </a>
  <a href="https://arcade.punpunmaau.com/?mode=flap">
    <img src="https://img.shields.io/badge/%F0%9F%9A%81_%E7%8E%A9%E3%80%8C%E6%99%B4%E7%A9%BA%E9%A3%9E%E5%A4%A9%E8%83%96%E8%83%96%E3%80%8D-Bay_Flappy-2468a0?style=for-the-badge" alt="晴空飞跃直达" />
  </a>
</p>

> 备用 GitHub Pages 镜像：[海滨跑酷](https://hicojuxy.github.io/punpun-arcade/?mode=run) · [晴空飞跃](https://hicojuxy.github.io/punpun-arcade/?mode=flap)

---

## ✨ 精品重制亮点

- **🐱 实拍重建真猫胖胖三维毛发模型 (`js/realcat/`)**：
  - 直接复用基于实拍照片与深度估计重建的 480×292 头部网格、`markings.js` 实拍色彩虹膜采样、`body.bin` 连续蒙皮躯干、十万根锥度针毛与 `fleece.js` 各向异性底绒着色器，并内置胖胖真实录音叫声 `call.wav`。
  - 主菜单近景肖像支持鼠标视线追踪与摸头真猫喵叫；跑酷中实时驱动四足猫科连续蒙皮步态、翘尾摆动与收腿伏地钻栏动作。
- **🌊 四档电影级自适应画质与后处理管线 (`js/postfx.js`, `js/islandArt.js`)**：
  - 支持「流畅 / 标准 / 精细 / 极致」四档一键切换（首次启动按 GPU 与设备智能选档，移动端启用轻量毛发 LOD 与防显存溢出守护，桌面极致档解锁 20 万根满血立体毛发与 4x MSAA）；
  - 内置 16-bit HDR 多级柔光泛光（Mip-Chain Bloom）、暖阳丁达尔散射光晕、三维顶点涌浪菲涅尔反射大海、单 DrawCall 随风摇曳立体青草海与盘旋海鸥群；
  - 随得分从**正午碧海晴空**平滑过渡至**落日橘海**与**灯塔旋转光束、小屋窗户亮灯的繁星海湾之夜**。
- **🏃 舒适渐进速度曲线**：
  - 跑酷从 `10.5 m/s` 轻快慢跑起步（配速 `1.00x`），严格随着分数增加平滑加速至高分冲刺，步频与地面位移精确同步不滑步。
- **🐟 接着跑、签到与双倍鱼干**：
  - 撞倒后可以花 60 条鱼干原地接着来，每趟一次，头两秒撞不倒；两个模式都能用。
  - 开屏页每天签到领鱼干，连着七天依次是 10、15、20、25、30、40、60 条（按本机日期算，存在浏览器里）。
  - 跑酷新增双倍鱼干道具：吃到后 10 秒内每条算两条。
  - 衣橱新增红绳铃铛、圣诞帽、星星巫师帽；「勋章」里新增航海日志，记下一共跑了几趟、吃了多少鱼干。
- **⏸️ 暂停更稳**：切到别的应用会自动暂停，暂停时按方向键不会偷跑。

## 🧪 测试

`npm test`（只用 Node 自带的测试工具，不用装任何包）：检查签到和存档规则、脚本版本号，并在没有画面的情况下跑两个玩法的世界。
