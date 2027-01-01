/* ---------- 主角：蓝色卫衣 + 瓜子脸 + 整齐侧分短发的清爽男生（右手挥手 / 左手插兜） ---------- */
function buildAvatar(K, cfg) {
  const { T, at, grp } = K;
  cfg = Object.assign({ skin: "#F0C9AC", hair: "#2E2622", bottom: "#3A4A6B", style: "pants", accessory: "none", shoes: "#F2F2EF" }, cfg || {});
  const root = grp(), body = grp(); root.add(body);
  const C = {
    skin: cfg.skin, hair: cfg.hair, hairHi: "#3E342E", brow: "#2B211C",
    blue: "#3B6FE0", blueDark: "#2B57BF", blueLight: "#6E9BFF", inner: "#F7FBFF",
    jeans: cfg.bottom, cuff: "#5A6E93", shoes: cfg.shoes, black: "#23262E", accent: "#3B6FE0", watch: "#9AA3B2",
  };
  const skinM = K.M(C.skin, {}), hairM = K.M(C.hair, {});

  /* 腿：深蓝牛仔裤 + 卷边 + 白黑蓝运动鞋 */
  const legs = [-1, 1].map(sd => {
    const leg = grp();
    leg.add(at(K.cyl(.1, .08, 1.02, C.jeans, 16), 0, -.51, 0));
    leg.add(at(K.cyl(.107, .107, .065, C.cuff, 16), 0, -1.03, 0));
    leg.add(at(K.rbox(.19, .1, .33, C.shoes, .045), 0, -1.1, .06));
    leg.add(at(K.rbox(.195, .035, .335, C.black, .017), 0, -1.14, .06));
    leg.add(at(K.box(.196, .022, .07, C.accent), 0, -1.1, .13));
    leg.add(at(K.rbox(.17, .075, .09, C.black, .035), 0, -1.08, .21));
    at(leg, sd * .12, 1.16, 0);
    body.add(leg);
    return leg;
  });
  body.add(at(K.cyl(.24, .25, .16, C.jeans, 24), 0, 1.25, 0));
  body.add(at(K.cyl(.243, .243, .04, C.black, 24), 0, 1.345, 0));
  body.add(at(K.box(.05, .03, .015, C.watch), 0, 1.345, .246));

  /* 上衣：一件利落的蓝色连帽卫衣（单色、无叠穿），下摆与领口深蓝罗纹 */
  body.add(at(K.cyl(.255, .257, .055, C.blueDark, 28), 0, 1.37, 0));
  body.add(at(K.cyl(.243, .256, .58, C.blue, 28), 0, 1.66, 0));
  /* 白色内搭领口：小小的 V 形，从卫衣领口露出一截 */
  const neckline = K.cone(.075, .1, C.inner, 12); neckline.rotation.x = Math.PI; at(neckline, 0, 1.86, .235); body.add(neckline);
  /* 胸前「Xiaoye」白色小字 + 浅蓝下划线 */
  const logo = K.plane(.155, .077, K.tex(256, 128, (x, w, h) => {
    x.clearRect(0, 0, w, h);
    x.font = "italic 800 58px 'Times New Roman', Georgia, serif";
    x.textAlign = "center";
    x.textBaseline = "middle";
    x.fillStyle = "#F7FBFF";
    x.fillText("Xiaoye", w / 2, h / 2 - 8);
    x.fillStyle = "#A9C6FF";
    x.fillRect(w / 2 - 66, h / 2 + 32, 132, 7);
  }), true);
  at(logo, 0, 1.64, .262); logo.castShadow = false; body.add(logo);
  /* 白色抽绳 + 绳结 */
  [-1, 1].forEach(sd => {
    body.add(at(K.cyl(.009, .009, .19, C.inner, 6), sd * .055, 1.79, .255));
    body.add(at(K.sph(.015, C.inner, 8), sd * .055, 1.69, .255));
  });
  /* 蓝色帽兜堆在脖子后面 + 领口翻边 */
  const hood = K.sph(.27, C.blue, 20); hood.scale.set(1.08, .5, .8); at(hood, 0, 2.05, -.1); body.add(hood);
  const hoodShade = K.sph(.16, C.blueDark, 14); hoodShade.scale.set(1.2, .4, .8); at(hoodShade, 0, 1.99, -.04); body.add(hoodShade);
  const collar = K.tor(.17, .045, C.blue, Math.PI); collar.rotation.x = Math.PI / 2; collar.rotation.z = Math.PI; at(collar, 0, 1.99, .03); body.add(collar);
  /* 肩线 */
  const shoulders = K.sph(.285, C.blue, 22); shoulders.scale.set(1.2, .5, .85); at(shoulders, 0, 1.9, 0); body.add(shoulders);

  /* 手臂：外层是肩关节（idle / walk.js 只动 rotation.x），内层 pose 固定姿态 */
  const arms = [-1, 1].map(sd => {
    const a = grp(), pose = grp();
    pose.add(at(K.sph(.1, C.blue, 14), 0, -.02, 0));
    pose.add(at(K.cyl(.094, .082, .44, C.blue, 14), 0, -.26, 0));
    pose.add(at(K.cyl(.084, .082, .05, C.blueDark, 14), 0, -.49, 0));
    pose.add(at(K.cyl(.08, .076, .035, C.blueDark, 14), 0, -.535, 0));
    if (sd < 0) {
      /* 右手举起挥手：五指张开 */
      const palm = K.sph(.068, skinM, 12); palm.scale.set(1.05, .85, .5); at(palm, 0, -.62, .01); pose.add(palm);
      [-.038, -.013, .013, .038].forEach((fx, i) => {
        const finger = K.cyl(.011, .009, .07, C.skin, 6); at(finger, fx, -.695, .01); finger.rotation.z = (i - 1.5) * .16; pose.add(finger);
      });
      const thumb = K.cyl(.012, .01, .055, C.skin, 6); at(thumb, -.055, -.615, .02); thumb.rotation.z = -.75; pose.add(thumb);
      pose.rotation.z = -2.45;
      pose.rotation.x = -.12;
    } else {
      /* 左手插兜：袖口略上提，露出左腕上的黑色手表 */
      pose.children[pose.children.length - 1].position.y = -.52;
      pose.add(at(K.sph(.062, skinM, 12), 0, -.6, .01));
      pose.add(at(K.cyl(.07, .07, .04, C.black, 14), 0, -.56, 0));
      const dial = K.sph(.032, C.watch, 10); dial.scale.set(.5, .9, .9); at(dial, .07, -.56, 0); pose.add(dial);
      pose.rotation.z = -.12;
      pose.rotation.x = -.42;
    }
    a.add(pose);
    at(a, sd * .33, 1.88, 0);
    body.add(a);
    return a;
  });

  body.add(at(K.cyl(.08, .095, .16, C.skin, 10), 0, 2.02, 0));

  /* 头：瓜子脸 —— 颧骨保留宽度、下颌快速收窄、下巴略尖，脸型偏窄长 */
  const head = grp(); at(head, 0, 2.34, 0); head.scale.setScalar(.84); body.add(head);
  const faceGeo = new T.SphereGeometry(.32, 36, 30);
  {
    const pos = faceGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      const lower = Math.max(0, Math.min(1, (.04 - y) / .38));
      // 0.9 次幂：先缓后急，脸颊处保持宽度，下颌迅速收成尖下巴
      const taper = 1 - .56 * Math.pow(lower, .92);
      pos.setX(i, x * taper);
      pos.setZ(i, z * (.68 + .32 * taper));
      if (y < -.1) pos.setY(i, y - .04 * Math.pow((-.1 - y) / .22, 1.15));
    }
    faceGeo.computeVertexNormals();
  }
  const face = new T.Mesh(faceGeo, skinM); face.castShadow = true; face.receiveShadow = true; face.scale.set(.92, 1.08, .9); head.add(face);
  [-1, 1].forEach(sd => head.add(at(K.sph(.042, skinM, 10), sd * .285, -.01, .015)));

  /* 头发：整齐的侧分短发 —— 服帖发盖 + 统一方向的顶发片 + 顺滑斜刘海 + 干净短鬓角，没有乱翘尖刺 */
  const back = new T.Mesh(new T.SphereGeometry(.332, 28, 20, Math.PI / 2 + .72, Math.PI * 2 - 1.44, 0, 1.05), hairM);
  back.castShadow = true; head.add(back);
  const cap = new T.Mesh(new T.SphereGeometry(.33, 32, 20, 0, Math.PI * 2, 0, .94), hairM);
  cap.scale.set(1.0, .82, 1.0); at(cap, 0, .1, -.005); head.add(cap);
  /* 顶部发片：一片压一片、全部朝同一方向（发流向后） */
  [[-.19, .265, .1, .95, .42, .9, -.14], [-.06, .29, .08, 1.0, .44, .95, -.12], [.08, .285, .07, .95, .42, .9, -.1], [.2, .26, .04, .8, .38, .8, -.08]].forEach(([x, y, z, sx, sy, sz, rz]) => {
    const layer = K.sph(.14, hairM, 14); layer.scale.set(sx, sy, sz); at(layer, x, y, z); layer.rotation.z = rz; head.add(layer);
  });
  const shine = K.sph(.12, K.M(C.hairHi, {}), 12); shine.scale.set(.85, .16, .9); at(shine, .0, .32, .1); shine.rotation.z = -.16; head.add(shine);
  /* 侧分斜刘海：从右侧分缝整齐梳向左侧，末端停在眉毛上方，不遮眼 */
  [[.12, .235, .285, .58, .9, .38, .42], [.03, .245, .295, .58, .95, .38, .34], [-.06, .24, .295, .56, .9, .36, .28], [-.15, .225, .28, .54, .86, .34, .24]].forEach(([x, y, z, sx, sy, sz, rz]) => {
    const fr = K.sph(.08, hairM, 12); fr.scale.set(sx, sy, sz); at(fr, x, y, z); fr.rotation.z = rz; head.add(fr);
  });
  /* 分缝：右侧一条细窄的深色线，强调侧分 */
  const part = K.box(.012, .14, .02, "#1F1815"); at(part, .145, .27, .29); part.rotation.z = .1; head.add(part);
  /* 鬓角：短而整齐，贴住耳前 */
  [-1, 1].forEach(sd => { const side = K.sph(.055, hairM, 10); side.scale.set(.42, 1.05, .55); at(side, sd * .285, -.01, .05); side.rotation.z = sd * .04; head.add(side); });
  const nape = K.sph(.14, hairM, 12); nape.scale.set(1.02, .5, .5); at(nape, 0, -.075, -.2); head.add(nape);

  /* 五官：眉尾微扬、棕色眼睛（双眼神光）、小鼻、浅笑露上牙 */
  [-1, 1].forEach(sd => { const b = K.box(.095, .02, .02, C.brow); at(b, sd * .1, .12, .288); b.rotation.z = sd * .09; head.add(b); });
  const eyes = [-1, 1].map(sd => {
    const eye = grp();
    const white = K.sph(.044, "#FFFDF9", 16); white.scale.set(1.15, .75, .35); eye.add(white);
    const iris = K.sph(.028, "#5C3A24", 14); iris.scale.set(1, 1.12, .4); at(iris, 0, -.002, .014); eye.add(iris);
    const pupil = K.sph(.014, "#241710", 10); pupil.scale.set(1, 1.15, .4); at(pupil, 0, -.004, .026); eye.add(pupil);
    const lash = K.tor(.046, .006, "#2B211C", Math.PI); lash.scale.set(1.12, .72, 1); at(lash, 0, .004, .012); eye.add(lash);
    const spark = new T.Mesh(new T.SphereGeometry(.0085, 6, 6), new T.MeshBasicMaterial({ color: "#FFFFFF" }));
    at(spark, sd * -.008, .012, .038); eye.add(spark);
    const spark2 = new T.Mesh(new T.SphereGeometry(.004, 6, 6), new T.MeshBasicMaterial({ color: "#FFFFFF" }));
    at(spark2, sd * .011, -.013, .038); eye.add(spark2);
    at(eye, sd * .1, .03, .278);
    head.add(eye);
    return eye;
  });
  const nose = K.sph(.017, "#E4B393", 10); nose.scale.set(.8, .75, .8); at(nose, 0, -.035, .29); head.add(nose);
  const mouth = K.sph(.044, "#8A3A36", 12); mouth.scale.set(1.2, .7, .45); at(mouth, 0, -.135, .276); head.add(mouth);
  head.add(at(K.box(.06, .016, .02, "#FFFFFF"), 0, -.111, .292));
  const tongue = K.sph(.019, "#D9706B", 8); tongue.scale.set(1.2, .5, .5); at(tongue, 0, -.153, .286); head.add(tongue);
  [-1, 1].forEach(sd => {
    const blush = new T.Mesh(new T.CircleGeometry(.04, 16), new T.MeshBasicMaterial({ color: "#F2A08A", transparent: true, opacity: .38 }));
    at(blush, sd * .19, -.05, .235); blush.rotation.y = sd * .62; head.add(blush);
  });

  if (cfg.accessory === "glasses") {
    [-1, 1].forEach(sd => head.add(at(K.tor(.056, .004, "#1F3A5F"), sd * .1, .03, .292)));
    head.add(at(K.box(.05, .006, .006, "#1F3A5F"), 0, .03, .296));
  }
  if (cfg.accessory === "cap") { const c = new T.Mesh(new T.SphereGeometry(.36, 30, 12, 0, Math.PI * 2, 0, 1.05), K.M(cfg.capColor || "#3B6FE0")); at(c, 0, .1, 0); head.add(c); const brim = K.cyl(.21, .21, .028, cfg.capColor || "#3B6FE0", 20); brim.scale.z = .72; at(brim, 0, .22, .3); brim.rotation.x = .22; head.add(brim); }
  root.userData = { body, head, arms, eyes, legs, bubbleY: 2.97 };
  return root;
}