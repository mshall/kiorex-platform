// Provider hero lighting: a soft light from above, drifting fog, a lit dot grid, dust and a horizon arc, tuned for light paper and for dark.
import { fragmentProgram, type SceneFactory } from "../runtime";

const FRAG = `precision mediump float;
uniform vec2 res,ptr;uniform float t,dark;uniform vec3 ca,cb;
float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);}
void main(){
  vec2 uv=gl_FragCoord.xy/res;vec2 p=(gl_FragCoord.xy-vec2(res.x*.5,res.y))/res.y;
  float cone=exp(-pow(p.x/(.28+(-p.y)*.55),2.)*1.6)*exp(p.y*1.5);
  float fog=n(p*3.+vec2(t*.07,t*.03))*.6+n(p*7.-vec2(t*.05,0.))*.4;
  float beam=cone*(.62+.38*fog);
  vec2 g=fract(gl_FragCoord.xy/(res.y*.045))-.5;
  float lit=exp(-length((gl_FragCoord.xy-ptr)/res.y)*5.)+cone*.7;
  float dots=smoothstep(.11,.05,length(g))*lit;
  vec2 hc=vec2(0.,-2.25);float d=length(p-hc)-1.4;
  float arc=exp(-abs(d)*60.)+exp(-max(d,0.)*9.)*.35;
  arc*=smoothstep(.9,.2,abs(p.x));
  float dust=0.;
  for(int i=0;i<3;i++){float s=float(i+1)*.032*res.y;vec2 c=(gl_FragCoord.xy+vec2(sin(t*.1+float(i))*20.,t*(6.+float(i)*4.)))/s;vec2 id=floor(c);
    dust+=smoothstep(.07,.0,length(fract(c)-.5-(vec2(h(id),h(id+7.))-.5)*.7))*step(.86,h(id+3.))*cone;}
  vec3 tint=mix(ca,cb,clamp(p.x+.5,0.,1.)*.55);
  float amt=beam*(dark>.5?.62:.3)+dots*(dark>.5?.5:.45)+arc*(dark>.5?.7:.5)+dust*.9;
  vec3 col=mix(tint,vec3(1.),dark>.5?arc*.45+dust*.5:0.);
  float a=clamp(amt,0.,.92)*smoothstep(0.,.12,uv.y);
  gl_FragColor=vec4(col*a,a);
}`;

export const light: SceneFactory = ({ canvas, palette }) => {
  const prog = fragmentProgram(canvas, FRAG, ["res", "ptr", "t", "dark", "ca", "cb"]);
  if (!prog) return null;
  const { gl, u } = prog;
  let px = -1e4, py = -1e4, acc = 1;
  return {
    pointer(x, y, inside) { px = inside ? x : -1e4; py = inside ? y : -1e4; },
    frame({ t, dt, h, dpr, still }) {
      acc += dt;
      if (!still && acc < 1 / 30) return; // ambient light: 30 fps is enough
      acc = 0;
      const p = palette(), a = p.dark ? [140, 125, 255] : p.a;
      gl.uniform2f(u.res!, canvas.width, canvas.height);
      gl.uniform2f(u.ptr!, px * dpr, (h - py) * dpr);
      gl.uniform1f(u.t!, t); gl.uniform1f(u.dark!, p.dark ? 1 : 0);
      gl.uniform3f(u.ca!, a[0]! / 255, a[1]! / 255, a[2]! / 255);
      gl.uniform3f(u.cb!, p.b[0] / 255, p.b[1] / 255, p.b[2] / 255);
      prog.draw();
    },
    dispose: prog.dispose,
  };
};
