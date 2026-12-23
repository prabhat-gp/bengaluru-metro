// Shader code that every material starts with: light, haze, tone and cheap noise.
export const COMMON = `
  #define UNDER if(uCam.y<0.)gl_Position=vec4(2.,2.,2.,1.); // what is painted on the ground is not seen from below it
  uniform vec3 uSun,uSunC,uSky,uFog,uCam;uniform float uNight,uDen,uTime,uSh,uMap,uEye;uniform sampler2D tN;
  float h21(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
  float n1(vec2 p){return texture2D(tN,p*.03125).r;}
  float nf(vec2 p){return texture2D(tN,p*.125).g;}
  vec3 skyAt(vec3 v){float y=max(v.y,0.);vec3 c=mix(uFog,uSky,pow(min(y*1.9,1.),.6));float s=max(dot(v,uSun),0.);return c+uSunC*(pow(s,10.)*.07+pow(s,90.)*.22);}
  vec3 lit(vec3 a,vec3 n,float ao,float sun){float d=max(dot(n,uSun),0.)*sun;vec3 amb=mix(vec3(.25,.235,.21)*(uFog*1.05+uSunC*.05),mix(uSky,vec3(dot(uSky,vec3(.33,.45,.22))),.45)*.62+uFog*.34,n.y*.5+.5);return a*(uSunC*d+amb*ao)*uEye;}
  vec3 tone(vec3 c){c*=.80;c=(c*(2.51*c+.03))/(c*(2.43*c+.59)+.14);c=pow(clamp(c,0.,1.),vec3(.4545));float day=1.-uNight,l=dot(c,vec3(.3,.56,.14));c=max(mix(vec3(l),c,1.+.26*day),0.);return mix(c,c*c*(3.-2.*c),.22*day);} // by day a little more colour and contrast
  vec3 done(vec3 c,vec3 wp){vec3 v=wp-uCam;float d=length(v);v/=d;float f=1.-exp(-pow(d*uDen/mix(17000.,10500.,uNight),1.3));float s=max(dot(v,uSun),0.);c=mix(c,uFog*mix(.97,1.,f)+uSunC*pow(s,8.)*.08,f*(.94+.06*smoothstep(15000.,60000.,d)));return tone(c);}  // from high up by day the city is a drawn map: ink is the colour on paper, as seen on the screen. real: the finished colour of the 3D view
  vec3 paper(vec3 real,vec3 ink,vec3 wp){float d=distance(wp,uCam)*uDen;vec3 c=mix(ink,vec3(.835,.885,.925),(1.-exp(-pow(d/15000.,1.6)))*.62);c*=mix(vec3(1.),vec3(.95,.87,.81),smoothstep(0.,.25,uNight))*mix(vec3(1.),vec3(.50,.53,.68),smoothstep(.12,.6,uNight));return mix(real,c,uMap);} // towards the evening the paper gets warmer, then blue
`;
