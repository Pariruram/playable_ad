uniform sampler2D viewMask,viewDepth;uniform vec2 nearFar;varying vec4 inView;
     float viewDistance(float d){return nearFar.x*nearFar.y/(nearFar.y-(nearFar.y-nearFar.x)*d);}
     void main(){vec3 p=(inView.xyz/inView.w)*.5+.5;if(inView.w<=0.||any(lessThan(p.xy,vec2(0.)))||any(greaterThan(p.xy,vec2(1.)))) discard;
      bool visible=false;for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){vec2 q=clamp(p.xy+vec2(float(i),float(j))/float(N),vec2(0.),vec2(1.));
        float depth=viewDistance(texture2D(viewDepth,q).x); if(texture2D(viewMask,q).g>.5&&abs(depth-inView.w)<.115)visible=true;}
      if(!visible)discard;gl_FragColor=vec4(0.,0.,0.,1.);}