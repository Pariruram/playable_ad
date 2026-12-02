uniform vec3 uHitPoint[BATCH];uniform int uBrushCount;uniform float uBrushRadius,uBrushHardness;varying vec3 vLocalPos;
    void main(){float d=1.e5;for(int i=0;i<BATCH;i++){if(i>=uBrushCount)break;d=min(d,distance(vLocalPos,uHitPoint[i]));}if(d>=uBrushRadius)discard;
    float m=smoothstep(uBrushRadius*uBrushHardness,uBrushRadius,d);gl_FragColor=vec4(m,0.,0.,1.);}