// AI assistant orb: iridescent glass sphere with aura and travelling light. States: idle, listen, think, respond. set("state", name), set("tone", 0..3).
// It shows processing status only; it never represents model reasoning.
import { fragmentProgram, type SceneFactory } from "../runtime";

const FRAG = `precision mediump float;
uniform vec2 res;uniform float t,energy,swirl,pulse,dark,tone;uniform vec3 ca,cb,cc;
float h(vec2 p){return fract(sin(dot(p,vec2(41.3,289.1)))*43758.5453);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);}
float fbm(vec2 p){return n(p)*.55+n(p*2.1)*.3+n(p*4.3)*.15;}
void main(){
  vec2 p=(gl_FragCoord.xy-.5*res)/min(res.x,res.y)*2.6;
  float r=length(p),ang=atan(p.y,p.x);
  float R=.78+pulse*.035*sin(t*9.)+energy*.012*sin(ang*5.+t*3.);
  vec3 col=vec3(0.);float a=0.;
  float aura=exp(-max(r-R,0.)*(5.5-energy*2.5))*(.28+energy*.4)*(.75+.25*fbm(vec2(ang*2.+t,r*3.-t)));
  vec3 auraCol=mix(ca,mix(cb,cc,step(1.5,tone)),.5+.5*sin(ang+t*.4+tone));
  if(r<R){
    vec2 q=p/R;float z=sqrt(max(0.,1.-dot(q,q)));
    float s=swirl*z*2.2+t*.12;
    mat2 m=mat2(cos(s),-sin(s),sin(s),cos(s));
    vec2 w=m*q*(1.6-z*.4);
    float f=fbm(w*2.2+vec2(t*.22,-t*.15)+fbm(w*3.-t*.2)*1.4);
    float fres=pow(1.-z,2.2);
    vec3 iris=.5+.5*cos(6.283*(f*.9+fres*.6+vec3(.0,.33,.67))+t*.5+tone);
    vec3 base=mix(vec3(.07,.05,.22),ca,.35+f*.5);
    col=mix(base,mix(cb,cc,smoothstep(.45,.8,f)),smoothstep(.35,.85,f)*(.55+energy*.45));
    col=mix(col,iris,fres*.55);
    vec2 lp=vec2(cos(t*(.5+energy)),sin(t*(.5+energy)))*.55;
    col+=vec3(1.)*exp(-dot(q-lp,q-lp)*18.)*(.18+energy*.5);
    col+=vec3(1.)*pow(max(0.,dot(vec3(q,z),normalize(vec3(-.5,.6,.62)))),28.)*.7;
    col+=auraCol*fres*.6;
    a=smoothstep(R,R-.012,r);
  }
  float halo=aura*(dark>.5?.9:.6)*smoothstep(1.28,.9,r);
  float alpha=a+halo*(1.-a);
  gl_FragColor=vec4(col*a+auraCol*halo*(1.-a),alpha);
}`;

const STATES = { idle: [0.18, 0.25, 0], listen: [0.7, 0.35, 1], think: [0.55, 1.4, 0], respond: [0.9, 0.6, 0.45] } as const;

export const orb: SceneFactory = ({ canvas, palette }) => {
  const prog = fragmentProgram(canvas, FRAG, ["res", "t", "energy", "swirl", "pulse", "dark", "tone", "ca", "cb", "cc"]);
  if (!prog) return null;
  const { gl, u } = prog;
  let target: readonly [number, number, number] = STATES.idle, energy = 0.18, swirl = 0.25, pulse = 0, tone = 0, toneNow = 0;
  const colour = (loc: WebGLUniformLocation | null, c: readonly number[]) => gl.uniform3f(loc, c[0]! / 255, c[1]! / 255, c[2]! / 255);
  return {
    set(k, v) {
      if (k === "state" && typeof v === "string" && v in STATES) target = STATES[v as keyof typeof STATES];
      if (k === "tone") tone = Number(v) || 0;
    },
    frame({ t, dt, still }) {
      const k = still ? 1 : Math.min(1, dt * 4);
      energy += (target[0] - energy) * k; swirl += (target[1] - swirl) * k; pulse += (target[2] - pulse) * k; toneNow += (tone - toneNow) * k;
      const p = palette();
      gl.uniform2f(u.res!, canvas.width, canvas.height);
      gl.uniform1f(u.t!, t); gl.uniform1f(u.energy!, energy); gl.uniform1f(u.swirl!, swirl); gl.uniform1f(u.pulse!, still ? 0 : pulse);
      gl.uniform1f(u.dark!, p.dark ? 1 : 0); gl.uniform1f(u.tone!, toneNow);
      colour(u.ca!, p.a); colour(u.cb!, p.b); colour(u.cc!, p.c);
      prog.draw();
    },
    dispose: prog.dispose,
  };
};
