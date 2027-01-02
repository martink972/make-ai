// The northern lights, used on the front page and on How it works: drawn by the graphics card. Without WebGL the plain glow in the CSS is left.
// paint() draws them once; step(now) moves them on, and is called only while they are on the screen
const aurora=sky=>{
const gl=sky.getContext('webgl',{antialias:false,powerPreference:'low-power'});let paint=()=>{},clock=14,last=0;
if(gl){const sh=(t,c)=>{const o=gl.createShader(t);gl.shaderSource(o,c);gl.compileShader(o);return o},pr=gl.createProgram();
gl.attachShader(pr,sh(gl.VERTEX_SHADER,'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}'));
gl.attachShader(pr,sh(gl.FRAGMENT_SHADER,`precision highp float;uniform vec2 r;uniform float t;
float h(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);}
float fb(vec2 p){return n(p)*.5+n(p*2.1+7.)*.27+n(p*4.3+3.)*.15+n(p*8.7)*.08;}
void main(){vec2 u=gl_FragCoord.xy/r;float x=u.x*max(r.x/r.y,.9);
vec3 c=mix(vec3(.02,.085,.075),vec3(.008,.022,.045),u.y);
vec2 sp=floor(gl_FragCoord.xy/1.5);float s=h(sp);c+=step(.9988,s)*(.15+.6*h(sp+9.))*smoothstep(.45,.85,u.y);
for(int i=0;i<3;i++){float k=float(i),w=x*(1.05+k*.35)+k*4.7;
float y=.36+k*.13+.17*sin(w*1.7+t*.11+k)+.13*(fb(vec2(w*1.6-t*.05,k*9.+t*.03))-.5);
float d=u.y-y,ray=.35+.95*fb(vec2(w*9.+d*1.2+t*.12,t*.1+k*5.))*(.5+n(vec2(w*38.,t*.25+k)));
float a=smoothstep(-.035,.03,d)*exp(-max(d,0.)*(5.2-k*.9))*ray*smoothstep(.12,.62,fb(vec2(w*1.1+t*.04,k*3.+2.)))*(1.05-k*.2);
vec3 q=mix(vec3(.2,1.,.5),vec3(.08,.62,.75),smoothstep(.02,.24,d));q=mix(q,vec3(.5,.24,.95),smoothstep(.16,.5,d));c+=q*a*.92;}
c*=r.x>r.y?mix(.36,1.,smoothstep(.22,.62,u.x)):mix(1.,.45,smoothstep(.55,.75,u.y));
float m1=.17+.16*fb(vec2(x*2.3+3.,1.))+.02*n(vec2(x*26.,2.)),m2=.05+.17*fb(vec2(x*3.1+11.,5.))+.014*n(vec2(x*40.,8.));
c=mix(c,vec3(.018,.095,.078)+c*.12,smoothstep(.003,-.003,u.y-m1));c=mix(c,mix(vec3(.0196,.0588,.0431),vec3(.014,.062,.05),smoothstep(0.,.2,u.y)),smoothstep(.003,-.003,u.y-m2));
c+=(h(gl_FragCoord.xy+t)-.5)/160.;gl_FragColor=vec4(c,1.);}`));gl.linkProgram(pr);
if(gl.getProgramParameter(pr,gl.LINK_STATUS)){gl.useProgram(pr);gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);const ap=gl.getAttribLocation(pr,'p');gl.enableVertexAttribArray(ap);gl.vertexAttribPointer(ap,2,gl.FLOAT,false,0,0);
const ur=gl.getUniformLocation(pr,'r'),ut=gl.getUniformLocation(pr,'t');
paint=()=>{gl.uniform2f(ur,sky.width,sky.height);gl.uniform1f(ut,clock);gl.drawArrays(gl.TRIANGLES,0,3)};
new ResizeObserver(()=>{const k=Math.min(1,1400/sky.clientWidth);sky.width=Math.round(sky.clientWidth*k);sky.height=Math.round(sky.clientHeight*k);gl.viewport(0,0,sky.width,sky.height);paint()}).observe(sky)}else sky.remove();
sky.addEventListener('webglcontextlost',()=>{sky.remove();paint=()=>{}})}
return{paint:()=>paint(),step:now=>{if(now-last>30){clock+=Math.min(now-last,60)/1000*2;last=now;paint()}}}};
