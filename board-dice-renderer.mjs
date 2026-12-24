// Shared offscreen renderer. Matches the approved gold die materials without mounting or editing the logo.
export function createBoardDieRenderer({rounded=false,square=false,corner=.16,atlas=false}={}) {
  const canvas = document.createElement('canvas');
  const size = 160;
  const tile=atlas?128:size,cols=atlas?4:1,rows=atlas?3:1;
  canvas.width=tile*cols;canvas.height=tile*rows;
  const gl = canvas.getContext('webgl',{alpha:true,antialias:true, premultipliedAlpha:true});
  if (!gl) return null;
  const vertexSource = `
    attribute vec3 point, normal;
    attribute vec2 markPosition;
    attribute float faceNumber;
    uniform mat4 orientation;
    uniform float lift;
    varying vec3 surface, position;
    varying vec2 mark;
    varying float number;
    void main() {
      position = (orientation * vec4(point, 1.)).xyz;
      surface = (orientation * vec4(normal, 0.)).xyz;
      mark = markPosition;
      number = faceNumber;
      float depth = 1. - position.z / 8.64;
      gl_Position = vec4(position.x, -position.y + lift * depth, -position.z * .7, depth);
    }
  `;
  const fragmentSource = `
    precision mediump float;
    varying vec3 surface, position;
    varying vec2 mark;
    varying float number;
    uniform bool customMaterial, metallic, woodGrain, glassLike, rubyGlass, emeraldGlass, amethystGlass, specialOne, backSurface;
    uniform vec3 singlePip;
    uniform vec3 customLight,customDark,customPip;

    float pip(vec2 center) {
      return 1. - smoothstep(.073, .086, distance(mark, center));
    }
    float band(float value, float center, float width) {
      float offset = (value - center) / width;
      return exp(-offset * offset);
    }
    void main() {
      vec3 n = normalize(surface);
      vec3 viewer=normalize(vec3(0.,0.,8.64)-position);
      float facing=dot(n,viewer);
      if(rubyGlass&&((backSurface&&facing>=0.)||(!backSurface&&facing<0.)))discard;
      vec3 reflected = reflect(-viewer,n);
      float light = dot(reflected, normalize(vec3(-.55,-.73,.68)));
      float strip = reflected.x * .75 + reflected.y * .51 + position.y * .74;
      float brightPanel = band(strip, -.36, .29);
      float shine = band(strip, -.48, .070);
      float fill = band(reflected.x - .31 * reflected.y, .69, .22);
      float darkPanel = band(reflected.y + reflected.x * .25, .67, .25);
      float darkSeam = band(reflected.x - reflected.y * .69, -.87, .15);
      vec3 base = mix(vec3(.42,.27,.10), vec3(.98,.76,.39),
                      clamp(.61 + .20 * light + .16 * brightPanel,0.,1.));
      float darkReflection = clamp(.83 * darkPanel + .44 * darkSeam,0.,.93);
      vec3 gold = mix(base,vec3(.068,.044,.027),darkReflection);
      gold = mix(gold,vec3(1.,.956,.79), clamp(.68 * brightPanel + .43 * shine + .25 * fill,0.,.98));
      float value = floor(number + .5);
      float ink = 0.;
      if (value == 1. || value == 3. || value == 5.) ink = pip(vec2(0.));
      if (value > 1.) ink = max(ink, max(pip(vec2(-.204)), pip(vec2(.204))));
      if (value >= 4.) ink = max(ink, max(pip(vec2(.204,-.204)), pip(vec2(-.204,.204))));
      if (value == 6.) ink = max(ink, max(pip(vec2(-.204,0.)), pip(vec2(.204,0.))));
      float gemAngle = atan(mark.y,mark.x);
      float facets = .5 + .5 * cos(gemAngle * 6. + .33);
      float gemLight = .15 + .36 * facets + .16 * shine;
      float gemFlash = band(mark.x + mark.y * .54, -.021, .014) * (.35 + .60 * shine);
      vec3 ruby = mix(vec3(.24,.007,.030),vec3(.81,.031,.113),gemLight);
      ruby = mix(ruby, vec3(1.,.48,.51), .30 * gemFlash);
      vec3 pigment = value == 1. ? ruby
                                : vec3(.039,.023,.014) + vec3(.12,.09,.06) * (.45 * shine + .204 * fill);
      vec3 matte=mix(customDark,customLight,clamp(.48+.30*light+.20*brightPanel-.14*darkPanel,0.,1.));
      vec3 silver=mix(customDark,customLight,clamp(.65+.28*light+.25*brightPanel-.58*darkPanel,0.,1.));
      silver=mix(silver,vec3(.98,.99,1.),clamp(.69*shine+.29*fill,0.,.94));
      float grain=.5+.5*sin(101.*mark.y+4.5*sin(18.*mark.x+5.*mark.y)+2.*sin(mark.y*61.));
      if(woodGrain)matte=mix(matte,customDark,.24*grain);
      vec3 glass=mix(matte,vec3(.99,.79,.58),clamp(.62*brightPanel+.68*shine,0.,.9));
      float rubyRim=pow(1.-clamp(abs(n.z),0.,1.),1.8);
      float refraction=band(mark.x - mark.y*.38,.26,.145);
      vec3 gemBody=mix(customDark,customLight,clamp(.34+.34*light+.29*brightPanel+.29*refraction,0.,1.));
      vec3 jewelFlash=amethystGlass?vec3(.92,.79,1.):emeraldGlass?vec3(.70,1.,.84):vec3(1.,.73,.69);
      vec3 innerGlow=amethystGlass?vec3(.71,.28,1.):emeraldGlass?vec3(.045,.91,.65):vec3(.96,.096,.23);
      vec2 coreUV=mark - vec2(-.12 + .11*n.x,.10 + .10*n.y);
      float core=exp(-15.*dot(coreUV,coreUV));
      float caustic=band(mark.x+.64*mark.y,-.05,.064)*band(mark.y,.09,.34);
      gemBody=mix(gemBody,innerGlow,clamp(.22*refraction+.16*fill+.63*core+.20*caustic,0.,.84));
      gemBody=mix(gemBody,jewelFlash,clamp(.32*brightPanel+.62*shine+.23*rubyRim+.29*core*core,0.,.88));
      vec3 markColor=(value==1. && specialOne)?singlePip:customPip;
      if(rubyGlass){
        if(backSurface){
          float behind=mix(.11,.29,max(.72*rubyRim,ink));
          vec3 farTint=mix(mix(customDark,customLight,.55),mix(customLight,markColor,.58),max(.58*rubyRim,ink));
          gl_FragColor=vec4(farTint*behind,behind);
        }else{
          float transparentBody=mix(.26,.77,clamp(.66*rubyRim+.51*shine+.24*core,0.,1.));
          float alpha=mix(transparentBody,1.,ink);
          gl_FragColor=vec4(mix(gemBody,markColor,ink)*alpha,alpha);
        }
      }else{
        gl_FragColor=vec4(customMaterial?mix(glassLike?glass:metallic?silver:matte,markColor,ink):mix(gold,pigment,ink),glassLike?mix(.80,1.,ink):1.);
      }
    }
  `;
  const program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, vertexSource], [gl.FRAGMENT_SHADER, fragmentSource]]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) return null;
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  gl.useProgram(program);

  // Sample a single smooth rounded cube. The shared curve avoids a shoulder at the corners.
  const across = Array.from({length:25}, (_,index) => index / 24 - .5);
  const sides = [
    [1,(u,v)=>[u,v,.5]], [6,(u,v)=>[-u,v,-.5]],
    [2,(u,v)=>[.5,v,-u]], [5,(u,v)=>[-.5,v,u]],
    [3,(u,v)=>[u,-.5,v]], [4,(u,v)=>[u,.5,-v]],
  ];
  const vertices = [];
  const indices = [];
  const row = across.length;
  for (const [number, map] of sides) {
    const start = vertices.length / 9;
    for (const v of across) {
      for (const u of across) {
        const point = map(u,v);
        const distance = Math.pow(point.reduce((sum,c) => sum + c ** 6, 0), 1 / 6);
        const surface = point.map(c => c * .5 / distance);
        const gradient = point.map(c => c ** 5);
        const length = Math.hypot(...gradient);
        if(square){vertices.push(...point,...map(0,0).map(c=>2*c),u,v,number);}
        else if(rounded){
          const inset=.5-corner;
          const core=point.map(c=>Math.min(inset,Math.max(-inset,c)));
          const delta=point.map((c,i)=>c-core[i]),mag=Math.hypot(...delta)||1;
          const normals=delta.map(c=>c/mag);
          vertices.push(...core.map((c,i)=>c+corner*normals[i]),...normals,u,v,number);
        }else vertices.push(...surface, ...gradient.map(c => c / length), u, v, number);
      }
    }
    for (let y=0; y<row-1; y++) {
      for (let x=0; x<row-1; x++) {
        const a=start+y*row+x, b=a+1, c=a+row, d=c+1;
        indices.push(a,b,c,b,d,c);
      }
    }
  }
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(vertices), gl.STATIC_DRAW);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(indices), gl.STATIC_DRAW);
  for (const [name, size, offset] of [['point',3,0],['normal',3,3],['markPosition',2,6],['faceNumber',1,8]]) {
    const location = gl.getAttribLocation(program, name);
    gl.enableVertexAttribArray(location);
    gl.vertexAttribPointer(location, size, gl.FLOAT, false, 36, offset*4);
  }
  const rotation = gl.getUniformLocation(program, 'orientation');
  const lift = gl.getUniformLocation(program, 'lift');
  gl.enable(gl.DEPTH_TEST);
  gl.viewport(0,0,canvas.width,canvas.height);
  gl.clearColor(0,0,0,0);
  const custom=gl.getUniformLocation(program,'customMaterial');
  const colorsAt=['customLight','customDark','customPip'].map(name=>gl.getUniformLocation(program,name));
  const metal=gl.getUniformLocation(program,'metallic'),grain=gl.getUniformLocation(program,'woodGrain');
  const glass=gl.getUniformLocation(program,'glassLike'),ruby=gl.getUniformLocation(program,'rubyGlass'),emerald=gl.getUniformLocation(program,'emeraldGlass'),amethyst=gl.getUniformLocation(program,'amethystGlass'),one=gl.getUniformLocation(program,'specialOne'),pip=gl.getUniformLocation(program,'singlePip');
  const rear=gl.getUniformLocation(program,'backSurface');
  function drawMesh(matrix,colors,material,onePip){
    gl.uniformMatrix4fv(rotation,false,matrix);
    gl.uniform1f(lift,0);
    gl.uniform1i(custom,colors?1:0);
    gl.uniform1i(metal,material==='metal'?1:0);
    gl.uniform1i(grain,material==='wood'?1:0);
    const jewel=material==='ruby'||material==='emerald'||material==='amethyst';
    gl.uniform1i(glass,material==='glass'||jewel?1:0);gl.uniform1i(ruby,jewel?1:0);gl.uniform1i(emerald,material==='emerald'?1:0);gl.uniform1i(amethyst,material==='amethyst'?1:0);gl.uniform1i(one,onePip?1:0);
    if(onePip)gl.uniform3fv(pip,onePip);
    if(colors)colors.forEach((color,i)=>gl.uniform3fv(colorsAt[i],color));
    if(jewel){
      // Two composited surfaces, not just a lower opacity on the front.
      gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
      gl.uniform1i(rear,1);
      gl.drawElements(gl.TRIANGLES,indices.length,gl.UNSIGNED_SHORT,0);
      gl.uniform1i(rear,0);
      gl.drawElements(gl.TRIANGLES,indices.length,gl.UNSIGNED_SHORT,0);
      gl.disable(gl.BLEND);
    }else{
      gl.uniform1i(rear,0);
      gl.drawElements(gl.TRIANGLES,indices.length,gl.UNSIGNED_SHORT,0);
    }
  }
  function render(ctx,matrix,colors,material,onePip){
    if(gl.isContextLost())return false;
    gl.viewport(0,0,tile,tile);
    gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    drawMesh(matrix,colors,material,onePip);
    ctx.clearRect(0,0,size,size);
    ctx.drawImage(canvas,0,0,tile,tile,0,0,size,size);
    return true;
  }
  if(atlas){
    // One offscreen surface for all twelve identical meshes; only color differs.
    const copy=document.createElement('canvas');copy.width=canvas.width;copy.height=canvas.height;
    const flat=copy.getContext('2d');
    render.batch=jobs=>{
      if(!flat||gl.isContextLost()||jobs.length>cols*rows)return false;
      gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
      for(let i=0;i<jobs.length;i++){
        const {matrix,colors,material,onePip}=jobs[i];
        gl.viewport((i%cols)*tile,(rows-1-Math.floor(i/cols))*tile,tile,tile);
        drawMesh(matrix,colors,material,onePip);
      }
      flat.clearRect(0,0,copy.width,copy.height);flat.drawImage(canvas,0,0);
      for(let i=0;i<jobs.length;i++){
        const ctx=jobs[i].ctx;
        ctx.clearRect(0,0,size,size);
        ctx.drawImage(copy,(i%cols)*tile,Math.floor(i/cols)*tile,tile,tile,0,0,size,size);
      }
      return true;
    };
  }
  return render;
}
