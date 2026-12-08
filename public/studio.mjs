const svg = document.querySelector("#plan"), target = document.querySelector("#model"),
  form = document.querySelector("#brief"), status = document.querySelector("#status"),
  alternatives = document.querySelector("#alternatives"), validation = document.querySelector("#validation");
const colors = {room: "#bcceae", parking: "#ddad83", passage: "#f0d58b", outdoor: "#d6e2d5"};
const fills = s => s.name === "Kitchen" ? "#e9ab88" : s.name.startsWith("Bedroom") ? "#b2c5de" : colors[s.kind];
const NS = "http://www.w3.org/2000/svg";
function node(name, attrs, content) {
  const el = document.createElementNS(NS, name);
  for (const [key, value] of Object.entries(attrs)) el.setAttribute(key, value);
  if (content) el.textContent = content;
  return el;
}
function svgRender(p) {
  const inFeet = form.elements.units.value === "ft";
  const labelDim = m => `${Number((inFeet ? m / .3048 : m).toFixed(2))} ${inFeet ? "ft" : "m"}`;
  const north = {North:"↑",South:"↓",West:"→",East:"←"}[p.road];
  const a = "middle";
  svg.replaceChildren();
  svg.setAttribute("viewBox", [-1.1, -1.3, p.width + 2.2, p.depth + 2.6].join(" "));
  svg.append(node("rect", {x:0,y:-1,width:p.width,height:0.76,fill:"#153732",rx:0.11}),
             node("text", {x:p.width/2,y:-0.50,fill:"white","font-size":0.33,"text-anchor":a}, p.road + " road"),
             node("text", {x:p.width/2,y:p.depth+0.64,fill:"#153732","font-size":0.34,"text-anchor":a}, labelDim(p.width) + " frontage · " + labelDim(p.depth) + " deep · N " + north));
  for (const s of p.spaces) {
    svg.append(node("rect", {x:s.x,y:s.y,width:s.w,height:s.h,fill:fills(s),stroke:"#36544d","stroke-width":0.045}));
    const tag = {"font-size":Math.min(0.32, s.w / (s.name.length * .64), s.h / 2.8), "text-anchor":a, fill:"#153732", "font-weight":650};
    svg.append(node("text", {...tag,x:s.x+s.w/2,y:s.y+s.h/2+0.11},s.name));
    if (s.door) {
      const x = s.door === "west" ? s.x : s.x + s.w;
      const y = s.y+s.h/2;
      const half = Math.min(.4,s.h*.34);
      svg.append(node("line", {x1:x,y1:y-half,x2:x,y2:y+half,stroke:"#fff","stroke-width":.1}));
    }
  }
}

let scenePromise;
async function init3D() {
  const THREE = await import("three");
  const {OrbitControls} = await import("/vendor/three/examples/jsm/controls/OrbitControls.js");
  const renderer = new THREE.WebGLRenderer({antialias:true});
  renderer.setPixelRatio(Math.min(window.devicePixelRatio,2));
  target.replaceChildren(renderer.domElement);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color("#e8eee6");
  const camera = new THREE.PerspectiveCamera(45,1,.1,150);
  const controls = new OrbitControls(camera,renderer.domElement);
  controls.maxPolarAngle = Math.PI / 2.05;
  controls.minDistance = 2;
  controls.maxDistance = 70;
  const sun = new THREE.DirectionalLight("#fff4e1",2);
  sun.position.set(8,18,2);
  scene.add(sun,new THREE.HemisphereLight("#fffdf0","#667b6f",3));
  const group = new THREE.Group();
  scene.add(group);
  function render() {
    const width=target.clientWidth, height=target.clientHeight;
    if(width>0 && height>0) {
      renderer.setSize(width,height,false);
      camera.aspect=width/height;
      camera.updateProjectionMatrix();
      renderer.render(scene,camera);
    }
  }
  new ResizeObserver(render).observe(target);
  controls.addEventListener("change",render);
  const box = (x,y,z,w,h,d,col) => {
    if (w < .001 || h < .001 || d < .001) return;
    const m = new THREE.Mesh(new THREE.BoxGeometry(w,h,d),new THREE.MeshStandardMaterial({color:col}));
    m.position.set(x+w/2,y+h/2,z+d/2); group.add(m);
  };
  return p => {
    for(const mesh of [...group.children]) { mesh.geometry.dispose();mesh.material.dispose();group.remove(mesh); }
    box(-.25,-.18,-.25,p.width+.5,.16,p.depth+.5,"#94a699");
    box(0,-.05,-1.2,p.width,.06,.9,"#53645a");
    for(const s of p.spaces) {
      const {x,y,w,h} = s;
      box(x,0,y,w,.05,h,fills(s));
      if(s.kind !== "room") continue;
      const t=.08, elevation=.66, c="#527166";
      for (const z of [y,y+h-t]) box(x,.05,z,w,elevation,t,c);
      for (const [dir, sx] of [["west",x],["east",x+w-t]]) {
        if (s.door===dir) {
          const offset=h/2-Math.min(.4,h*.34);
          box(sx,.05,y,t,elevation,offset,c);
          box(sx,.05,y+h-offset,t,elevation,offset,c);
        } else box(sx,.05,y,t,elevation,h,c);
      }
    }
    const span=Math.max(p.width,p.depth);
    camera.position.set(p.width/2+span*.88,span*1.15,p.depth/2-span*.88);
    controls.target.set(p.width/2,0,p.depth/2);
    controls.update();
    render();
  };
}

let activeRequest = 0, displayToken = 0;
function show(p) {
  const token = ++displayToken;
  svgRender(p);
  validation.replaceChildren();
  for(const {label,pass} of p.checks) {
    const li = document.createElement("li"); li.className=pass?"":"warn";
    li.textContent = (pass?"✓ ":"⚠ ")+label; validation.append(li);
  }
  for(const msg of p.cautions) {
    const li = document.createElement("li"); li.className="warn"; li.textContent=msg; validation.append(li);
  }
  scenePromise ??= init3D();
  scenePromise.then(render => {
    if(token === displayToken) render(p);
  }).catch(() => {
    if(token !== displayToken) return;
    const p = document.createElement("p");
    p.textContent="3D preview unavailable in this browser. The scale drawing still works.";
    target.replaceChildren(p);
  });
}
async function generate() {
  const sequence=++activeRequest, data=new FormData(form);
  const brief=Object.fromEntries(data);
  for(const k of ["width","depth","bedrooms","bathrooms"]) brief[k]=Number(brief[k]);
  if(brief.units==="ft") for(const k of ["width","depth"]) brief[k]=Number((brief[k]*.3048).toFixed(4));
  delete brief.units;
  for(const k of ["parking","puja","wash"]) brief[k]=data.has(k);
  status.textContent="Generating layouts…";
  try {
    const res=await fetch("/api/plans",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(brief)});
    if(!res.ok) throw new Error(res.status===422?"Check the plot sizes and room counts.":"Could not generate a layout.");
    const {plans}=await res.json();
    if(sequence!==activeRequest) return;
    const buttons=plans.map((p,i)=>{
      const b=document.createElement("button");b.type="button";b.textContent=p.name;b.setAttribute("aria-pressed",String(i===0));
      b.addEventListener("click",()=>{
        for(const el of alternatives.children) el.setAttribute("aria-pressed",String(el===b));
        show(p);
      });
      return b;
    });
    alternatives.replaceChildren(...buttons);show(plans[0]);status.textContent="Two layouts ready.";
  } catch(e) {if(sequence===activeRequest) status.textContent=e.message;}
}
form.addEventListener("submit",e=>{ e.preventDefault();generate(); });
form.elements.units.addEventListener("change",()=>{
  const feet=form.elements.units.value==="ft";
  for (const key of ["width","depth"]) {
    const el=form.elements[key], [min,max]=key==="width"?[8,20]:[8,22];
    const unit=feet ? 1/.3048 : 1;
    el.min=(Math.ceil(min*unit*100)/100).toFixed(2);
    el.max=(Math.floor(max*unit*100)/100).toFixed(2);
    const value=Number(el.value)*(feet?1/.3048:.3048);
    el.value=Math.min(Number(el.max),Math.max(Number(el.min), Number(value.toFixed(2))));
  }
});

generate();
